import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BoxSelect,
  Check,
  CheckSquare,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crosshair,
  Edit3,
  Grid3X3,
  Group,
  Lock,
  Maximize2,
  Move,
  Play,
  RotateCcw,
  RotateCw,
  Ruler,
  Trash2,
  Undo2,
  Unlock,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  ensureAllDocumentImagesLoaded,
  fitTextLayerHeight,
  getCachedCanvasOrImage,
  invalidateCanvasCaches,
  measureTextLayerHeight,
  renderBrushStroke,
  renderDocumentToCanvas,
  softRefreshDocumentImages,
} from '../engine/canvasRenderer';
import {
  estimateSlideTimelineDurationMs,
  renderAnimatedSlideToCanvas,
} from '../engine/presentationEngine';
import {
  collectDocumentVideoLayers,
  getCachedVideoSource,
} from '../engine/videoCache';
import { computeFrameCellRect } from '../engine/framesData';
import {
  BoundsRect,
  getLayerRotatedBounds,
  getMultiLayerBounds,
  scaleLayerChildren,
} from '../engine/groupUtils';
import {
  collectSnapContext,
  computeDragSnap,
  computeProportionalCornerSnap,
  computeSingleResizeSnap,
  EMPTY_SNAP_VISUAL_STATE,
  SnapVisualState,
} from '../engine/snapEngine';
import { loadSessionView, saveSessionView } from '../services/sessionState';
import { useBackHandler } from '../utils/backStack';
import {
  applyInteractiveGradientToBuffer,
  applyMagicWandSelection,
  applyShapeSelection,
  applyStrokeStabilizer,
  beginPixelBrushStroke,
  beginSmudgeStroke,
  blurRasterSegment,
  cloneOrHealSegment,
  constrainPointToRuler,
  createBlankRasterLayer,
  createEmptySelection,
  createLiquifyField,
  cropCanvasToNonTransparentBounds,
  docPointToLayerLocal,
  expandPointWithSymmetry,
  extractLiquifyChangedBlobCanvas,
  floodFillRasterBucket,
  isBleedModeActiveForTool,
  LiquifyField,
  paintPixelBrushSegment,
  paintSelectionStroke,
  peekLiveBufferCanvas,
  PixelBrushStrokeSession,
  PixelSelectionState,
  renderLiquifiedCanvas,
  renderSelectionOverlayCanvas,
  smudgeRasterSegment,
  SmudgeStrokeSession,
  strokeLiquifyField,
} from '../engine/expertPixelEngine';
import {
  BrushKind,
  BrushLayer,
  BrushPoint,
  BrushStroke,
  CanvasGuide,
  ChannelVisibilityState,
  CustomBrushConfig,
  DesignDocument,
  ExpertBrushSettings,
  ExpertToolId,
  FrameLayer,
  GroupLayer,
  LayerItem,
  PerspectiveCornerOffsets,
  RasterLayer,
  StudioMode,
  SymmetryRulerConfig,
  TextLayer,
} from '../types/studio';

export interface DrawToolSettings {
  active: boolean;
  brushKind: BrushKind;
  color: string;
  size: number;
  opacity: number;
  customConfig?: CustomBrushConfig;
}

export type GridOverlayMode = 'none' | 'thirds' | 'grid4' | 'grid8' | 'safezone';

export interface LayerPatchItem {
  id: string;
  patch: Partial<LayerItem>;
}

export interface CroppedBleedLayerPayload {
  tool: ExpertToolId;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  canvas: HTMLCanvasElement;
  replaceLayerId?: string | null;
}

interface CanvasViewportProps {
  doc: DesignDocument;
  selectedLayerIds: string[];
  multiSelectMode: boolean;
  snapEnabled?: boolean;
  hasClipboard?: boolean;
  onSelectLayers: (ids: string[], multiMode?: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerItem>, commitHistory?: boolean) => void;
  onUpdateLayers: (updates: LayerPatchItem[], commitHistory?: boolean) => void;
  onCommitBrushStroke: (stroke: BrushStroke) => void;
  onDropFiles: (files: FileList) => void;
  drawSettings: DrawToolSettings;
  eyedropperActive: boolean;
  onPickEyedropperColor: (hex: string) => void;
  onLongPressMultiSelect?: (count: number) => void;
  onGroupSelected?: () => void;
  onCopyLayers?: (ids: string[]) => void;
  onPasteAt?: (docPos?: { x: number; y: number }) => void;
  onDuplicateLayers?: (ids: string[]) => void;
  onDeleteLayers?: (ids: string[]) => void;
  onBringForward?: (id: string) => void;
  onSendBackward?: (id: string) => void;
  onToggleLockLayer?: (id: string) => void;
  onOpenNudge?: () => void;
  onEditLayer?: (id: string) => void;
  onRasterizeLayers?: (ids: string[]) => void;
  onUpdateGuides?: (guides: CanvasGuide[], commit?: boolean) => void;
  onFrameCellDoubleTap?: (frameId: string, cellId: string) => void;
  onTextDoubleTap?: (layerId: string) => void;
  onShapeDoubleTap?: (layerId: string) => void;
  hasBottomOverlay?: boolean;
  studioMode?: StudioMode;
  expertTool?: ExpertToolId;
  expertBrush?: ExpertBrushSettings;
  onChangeExpertBrush?: (patch: Partial<ExpertBrushSettings>) => void;
  expertRuler?: SymmetryRulerConfig;
  onUpdateExpertRuler?: (patch: Partial<SymmetryRulerConfig>) => void;
  editingMaskLayerId?: string | null;
  channelVisibility?: ChannelVisibilityState;
  pixelSelection?: PixelSelectionState | null;
  onChangePixelSelection?: (sel: PixelSelectionState) => void;
  onPickExpertColor?: (hex: string) => void;
  onEnsureExpertPaintTarget?: () => {
    layer: RasterLayer;
    isMask: boolean;
    bufferKey: string;
    bufferCanvas: HTMLCanvasElement;
  } | null;
  onCommitExpertBuffer?: (layerId: string, isMask: boolean, dataUrl: string) => void;
  onAbortEmptyExpertTarget?: (layerId: string) => void;
  onCommitExpertBleedLayer?: (payload: CroppedBleedLayerPayload) => string | null;
  onExpertCreateTextOrShape?: (kind: 'text' | 'shape', docX: number, docY: number) => void;
  onExportCanvasRef?: (canvas: HTMLCanvasElement | null) => void;
  onRenderTickChange?: (tick: number) => void;
  slidePreviewRunId?: number | null;
  onReplaySlidePreview?: () => void;
  onStopSlidePreview?: () => void;
}

type HandleDirection = 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w';

type InteractionMode =
  | { kind: 'idle' }
  | { kind: 'pan'; startX: number; startY: number; origPanX: number; origPanY: number; moved: boolean }
  | {
      kind: 'pinch';
      startDist: number;
      startZoom: number;
      startMidX: number;
      startMidY: number;
      origPanX: number;
      origPanY: number;
      prevAngle: number;
      accumAngleRad: number;
      origRotation: number;
    }
  | {
      kind: 'canvas-rotate';
      startX: number;
      startY: number;
      centerScreenX: number;
      centerScreenY: number;
      prevAngle: number;
      accumAngleRad: number;
      startRadius: number;
      origRotation: number;
      moved: boolean;
    }
  | {
      kind: 'drag';
      items: Array<{ id: string; origX: number; origY: number }>;
      origBounds: BoundsRect;
      startDocX: number;
      startDocY: number;
      moved: boolean;
      pendingSingleClickId?: string;
      toggleOnTapId?: string;
      hitEmptyFrameCell?: { frameId: string; cellId: string };
    }
  | {
      kind: 'resize';
      layerId: string;
      layerType: LayerItem['type'];
      origChildren?: LayerItem[];
      origStrokes?: BrushStroke[];
      origTextLayer?: TextLayer;
      handle: HandleDirection;
      startDocX: number;
      startDocY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      origRotation: number;
      origFontSize?: number;
      preserveAspect: boolean;
      moved: boolean;
    }
  | {
      kind: 'multi-resize';
      handle: HandleDirection;
      startDocX: number;
      startDocY: number;
      origBounds: BoundsRect;
      origItems: LayerItem[];
      moved: boolean;
    }
  | {
      kind: 'rotate';
      layerId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRotation: number;
      moved: boolean;
    }
  | {
      kind: 'draw';
      points: BrushPoint[];
    }
  | {
      kind: 'marquee';
      startDocX: number;
      startDocY: number;
      curDocX: number;
      curDocY: number;
      additive: boolean;
      baseIds: string[];
      lastMatchedKey: string;
      dragged: boolean;
    }
  | {
      kind: 'guide-drag';
      guideId: string;
      axis: 'x' | 'y';
      moved: boolean;
    }
  | {
      kind: 'eyedropper-loupe';
      source: 'design' | 'expert';
      hex: string;
    }
  | {
      kind: 'expert-stroke';
      tool: 'brush' | 'eraser' | 'smudge' | 'blur' | 'clone' | 'heal' | 'quick-mask';
      targetLayer?: RasterLayer;
      isMask: boolean;
      bleedMode?: boolean;
      replaceLayerId?: string | null;
      bufferCanvas?: HTMLCanvasElement;
      sampleCanvas?: HTMLCanvasElement;
      brushSession?: PixelBrushStrokeSession | null;
      smudgeSession?: SmudgeStrokeSession | null;
      lastSmoothedDoc: { x: number; y: number };
      anchorDoc: { x: number; y: number };
      cloneOffset: { dx: number; dy: number };
      stepsDrawn: number;
      startedAt: number;
      preStrokeSnapshot?: ImageData;
    }
  | {
      kind: 'expert-gradient';
      targetLayer: RasterLayer;
      bufferCanvas: HTMLCanvasElement;
      bleedMode?: boolean;
      startDoc: { x: number; y: number };
      curDoc: { x: number; y: number };
    }
  | {
      kind: 'expert-select';
      tool: 'marquee-rect' | 'marquee-ellipse' | 'lasso-free' | 'lasso-poly';
      startDoc: { x: number; y: number };
      curDoc: { x: number; y: number };
      points: Array<{ x: number; y: number }>;
    }
  | {
      kind: 'expert-liquify';
      targetLayer: RasterLayer;
      bufferCanvas: HTMLCanvasElement;
      lastDoc: { x: number; y: number };
    }
  | {
      kind: 'expert-ruler-center';
    }
  | {
      kind: 'expert-clone-source';
      origX: number;
      origY: number;
      startDocX: number;
      startDocY: number;
    }
  | {
      kind: 'expert-perspective-corner';
      layerId: string;
      corner: 'tl' | 'tr' | 'br' | 'bl';
      startDocX: number;
      startDocY: number;
      origOffsets: PerspectiveCornerOffsets;
      moved: boolean;
    };

function pointInLayer(docX: number, docY: number, layer: LayerItem): boolean {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const rad = (-layer.rotation * Math.PI) / 180;
  const dx = docX - cx;
  const dy = docY - cy;
  const localX = dx * Math.cos(rad) - dy * Math.sin(rad) + layer.width / 2;
  const localY = dx * Math.sin(rad) + dy * Math.cos(rad) + layer.height / 2;
  return localX >= -10 && localX <= layer.width + 10 && localY >= -10 && localY <= layer.height + 10;
}

function getCornerResizeCursor(corner: 'nw' | 'ne' | 'se' | 'sw', rotation = 0): string {
  const baseDeg = corner === 'nw' || corner === 'se' ? -45 : 45;
  const ang = (((baseDeg + rotation) % 180) + 180) % 180;
  if (ang >= 22.5 && ang < 67.5) return 'cursor-nesw-resize';
  if (ang >= 112.5 && ang < 157.5) return 'cursor-nwse-resize';
  if (ang >= 67.5 && ang < 112.5) return 'cursor-ns-resize';
  return 'cursor-ew-resize';
}

function shortestAngleDeltaRad(cur: number, prev: number): number {
  let d = cur - prev;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function normalizeAngleDeg(deg: number): number {
  let a = (((deg + 180) % 360) + 360) % 360 - 180;
  if (a === -180) a = 180;
  return Math.round(a * 10) / 10;
}

function snapCanvasAngleDeg(deg: number, allowSnap: boolean): number {
  const norm = normalizeAngleDeg(deg);
  if (!allowSnap) return norm;
  for (const target of [-180, -90, 0, 90, 180]) {
    if (Math.abs(norm - target) <= 2.2) return target === -180 ? 180 : target;
  }
  return norm;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  doc,
  selectedLayerIds,
  multiSelectMode,
  snapEnabled = true,
  hasClipboard = false,
  onSelectLayers,
  onUpdateLayer,
  onUpdateLayers,
  onCommitBrushStroke,
  onDropFiles,
  drawSettings,
  eyedropperActive,
  onPickEyedropperColor,
  onLongPressMultiSelect,
  onGroupSelected,
  onCopyLayers,
  onPasteAt,
  onDuplicateLayers,
  onDeleteLayers,
  onBringForward,
  onSendBackward,
  onToggleLockLayer,
  onOpenNudge,
  onEditLayer,
  onRasterizeLayers,
  onUpdateGuides,
  onFrameCellDoubleTap,
  onTextDoubleTap,
  onShapeDoubleTap,
  hasBottomOverlay = false,
  studioMode = 'design',
  expertTool = 'brush',
  expertBrush,
  onChangeExpertBrush,
  expertRuler,
  onUpdateExpertRuler,
  editingMaskLayerId = null,
  channelVisibility,
  pixelSelection,
  onChangePixelSelection,
  onPickExpertColor,
  onEnsureExpertPaintTarget,
  onCommitExpertBuffer,
  onAbortEmptyExpertTarget,
  onCommitExpertBleedLayer,
  onExpertCreateTextOrShape,
  onExportCanvasRef,
  onRenderTickChange,
  slidePreviewRunId,
  onReplaySlidePreview,
  onStopSlidePreview,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const selectionCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const antsPhaseRef = useRef(0);
  const pixelSelectionRef = useRef(pixelSelection);
  pixelSelectionRef.current = pixelSelection;
  const fontsCheckedRef = useRef(false);
  const strokeUiRafRef = useRef<number | null>(null);
  const pendingBrushCursorRef = useRef<{ x: number; y: number } | null>(null);
  const pendingLiquifyFlushRef = useRef(false);
  const drawOverlayRafRef = useRef<number | null>(null);
  const bleedToolSessionRef = useRef<{ tool: ExpertToolId; layerId: string } | null>(null);
  const bleedLivePreviewRef = useRef<{
    replaceLayerId: string | null;
    scratchCanvas: HTMLCanvasElement;
  } | null>(null);
  const pendingOverlayClearRef = useRef(false);
  const [cloneSourceDoc, setCloneSourceDoc] = useState<{ x: number; y: number }>(() => ({
    x: Math.round(doc.width * 0.4),
    y: Math.round(doc.height * 0.4),
  }));
  const [clonePickArmed, setClonePickArmed] = useState(false);
  const [eyedropperLoupe, setEyedropperLoupe] = useState<{
    clientX: number;
    clientY: number;
    hex: string;
    pixels: string[];
  } | null>(null);
  const [brushCursorDoc, setBrushCursorDoc] = useState<{ x: number; y: number } | null>(null);
  const [expertPreviewShape, setExpertPreviewShape] = useState<
    | { kind: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number }
    | { kind: 'lasso'; points: Array<{ x: number; y: number }> }
    | { kind: 'gradient'; x1: number; y1: number; x2: number; y2: number }
    | null
  >(null);
  const [liquifySession, setLiquifySession] = useState<{
    bleedMode: boolean;
    layerId: string;
    targetLayer: RasterLayer;
    sourceCanvas: HTMLCanvasElement;
    bufferCanvas: HTMLCanvasElement;
    field: LiquifyField;
    dirty: boolean;
  } | null>(null);
  const liquifySessionRef = useRef(liquifySession);
  liquifySessionRef.current = liquifySession;
  const polyPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const lastPolyTapRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const [polyPreviewPoints, setPolyPreviewPoints] = useState<Array<{ x: number; y: number }>>([]);

  const initialRestoredViewRef = useRef(
    (() => {
      const saved = loadSessionView();
      if (
        saved &&
        saved.docId === doc.id &&
        saved.width === doc.width &&
        saved.height === doc.height
      ) {
        return saved;
      }
      return null;
    })()
  );

  const [zoom, setZoom] = useState(initialRestoredViewRef.current?.zoom ?? 0.32);
  const [pan, setPan] = useState(initialRestoredViewRef.current?.pan ?? { x: 0, y: 0 });
  const [canvasRotation, setCanvasRotation] = useState<number>(
    initialRestoredViewRef.current?.canvasRotation ?? 0
  );
  const [lastCanvasRotation, setLastCanvasRotation] = useState<number>(
    initialRestoredViewRef.current?.lastCanvasRotation ?? 0
  );
  const [canvasRotationEnabled, setCanvasRotationEnabled] = useState<boolean>(
    initialRestoredViewRef.current?.canvasRotationEnabled ?? false
  );
  const [isRotatingCanvas, setIsRotatingCanvas] = useState(false);

  const zoomPanRef = useRef({
    zoom: initialRestoredViewRef.current?.zoom ?? 0.32,
    pan: initialRestoredViewRef.current?.pan ?? { x: 0, y: 0 },
    rotation: initialRestoredViewRef.current?.canvasRotation ?? 0,
  });
  zoomPanRef.current = { zoom, pan, rotation: canvasRotation };

  const canvasRotationEnabledRef = useRef(canvasRotationEnabled);
  canvasRotationEnabledRef.current = canvasRotationEnabled;
  const lastCanvasRotationRef = useRef(lastCanvasRotation);
  lastCanvasRotationRef.current = lastCanvasRotation;

  const [gridMode, setGridMode] = useState<GridOverlayMode>(
    initialRestoredViewRef.current?.gridMode ?? 'none'
  );
  const [showRulers, setShowRulers] = useState(
    initialRestoredViewRef.current?.showRulers ?? false
  );
  const [containerSize, setContainerSize] = useState({ w: 800, h: 600 });
  const [snapGuides, setSnapGuides] = useState<SnapVisualState>(EMPTY_SNAP_VISUAL_STATE);
  const [marqueeArmed, setMarqueeArmed] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    kind: 'element' | 'canvas';
    screenX: number;
    screenY: number;
    docX: number;
    docY: number;
    layerId?: string;
  } | null>(null);

  useEffect(() => {
    if (!snapEnabled) {
      setSnapGuides(EMPTY_SNAP_VISUAL_STATE);
    }
  }, [snapEnabled]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [marqueeBox, setMarqueeBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    waitingDrag: boolean;
  } | null>(null);

  useBackHandler(editingTextId !== null, () => setEditingTextId(null), 40);
  useBackHandler(contextMenu !== null, () => setContextMenu(null), 50);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const modeRef = useRef<InteractionMode>({ kind: 'idle' });
  const lastTapRef = useRef<{ id: string; time: number } | null>(null);
  const hasFittedDocRef = useRef<string | null>(
    initialRestoredViewRef.current
      ? `${initialRestoredViewRef.current.docId}-${initialRestoredViewRef.current.width}x${initialRestoredViewRef.current.height}`
      : null
  );
  const lastObservedBoxRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  // Tap-and-hold (long press) state refs
  const longPressTimerRef = useRef<number | null>(null);
  const longPressDownRef = useRef<{
    clientX: number;
    clientY: number;
    layerId?: string;
    prevIds: string[];
  } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const selectionStateRef = useRef({ selectedLayerIds, multiSelectMode });
  selectionStateRef.current = { selectedLayerIds, multiSelectMode };

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressDownRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearLongPress();
  }, [clearLongPress]);

  const applyAnchoredViewTransform = useCallback(
    (
      nextZoomRaw: number,
      nextRotDeg: number,
      startRelX: number,
      startRelY: number,
      endRelX: number,
      endRelY: number,
      baseZoom: number,
      basePanX: number,
      basePanY: number,
      baseRotDeg: number
    ) => {
      const safeBaseZ = Math.max(0.08, baseZoom);
      const nextZoom = Math.max(0.08, Math.min(5.0, nextZoomRaw));
      const ratio = nextZoom / safeBaseZ;
      const deltaRad = ((nextRotDeg - baseRotDeg) * Math.PI) / 180;
      const cos = Math.cos(deltaRad);
      const sin = Math.sin(deltaRad);
      const dx0 = startRelX - basePanX;
      const dy0 = startRelY - basePanY;
      const nextPan = {
        x: endRelX - ratio * (dx0 * cos - dy0 * sin),
        y: endRelY - ratio * (dx0 * sin + dy0 * cos),
      };
      zoomPanRef.current = { zoom: nextZoom, pan: nextPan, rotation: nextRotDeg };
      setZoom(nextZoom);
      setPan(nextPan);
      setCanvasRotation(nextRotDeg);
    },
    []
  );

  const handleToggleCanvasRotation = useCallback(() => {
    if (canvasRotationEnabledRef.current) {
      const curRot = zoomPanRef.current.rotation;
      if (Math.abs(curRot) >= 0.5) {
        lastCanvasRotationRef.current = curRot;
        setLastCanvasRotation(curRot);
      }
      zoomPanRef.current.rotation = 0;
      setCanvasRotation(0);
      canvasRotationEnabledRef.current = false;
      setCanvasRotationEnabled(false);
      setIsRotatingCanvas(false);
    } else {
      const targetRot = lastCanvasRotationRef.current;
      zoomPanRef.current.rotation = targetRot;
      setCanvasRotation(targetRot);
      canvasRotationEnabledRef.current = true;
      setCanvasRotationEnabled(true);
    }
  }, []);

  const fitToViewport = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    const padX = rect.width < 640 ? 32 : 80;
    const padY = rect.height < 640 ? 48 : 80;
    const fitZoom = Math.min(
      (rect.width - padX) / doc.width,
      (rect.height - padY) / doc.height,
      1.2
    );
    const nextZ = Math.max(0.08, Math.round(fitZoom * 100) / 100);
    zoomPanRef.current = {
      zoom: nextZ,
      pan: { x: 0, y: 0 },
      rotation: zoomPanRef.current.rotation,
    };
    setZoom(nextZ);
    setPan({ x: 0, y: 0 });
  }, [doc.width, doc.height]);

  useEffect(() => {
    const key = `${doc.id}-${doc.width}x${doc.height}`;
    if (hasFittedDocRef.current === key) return;
    fitToViewport();
    hasFittedDocRef.current = key;
  }, [doc.id, doc.width, doc.height, fitToViewport]);

  const lastResumeTsRef = useRef<number>(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const nextW = Math.max(1, rect.width);
      const nextH = Math.max(1, rect.height);
      const prev = lastObservedBoxRef.current;
      const significantResize =
        prev.w > 0 && (Math.abs(prev.w - nextW) > 24 || Math.abs(prev.h - nextH) > 24);
      lastObservedBoxRef.current = { w: nextW, h: nextH };
      setContainerSize({ w: nextW, h: nextH });
      const resumingRecently = Date.now() - lastResumeTsRef.current < 1500;
      if (hasFittedDocRef.current !== `${doc.id}-${doc.width}x${doc.height}`) {
        fitToViewport();
        hasFittedDocRef.current = `${doc.id}-${doc.width}x${doc.height}`;
      } else if (significantResize && !resumingRecently && modeRef.current.kind === 'idle') {
        fitToViewport();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [doc.id, doc.width, doc.height, fitToViewport]);

  const docSnapshotRef = useRef(doc);
  docSnapshotRef.current = doc;
  const viewSnapshotRef = useRef({
    docId: doc.id,
    width: doc.width,
    height: doc.height,
    zoom,
    pan,
    gridMode,
    showRulers,
    canvasRotation,
    lastCanvasRotation,
    canvasRotationEnabled,
  });
  viewSnapshotRef.current = {
    docId: doc.id,
    width: doc.width,
    height: doc.height,
    zoom,
    pan,
    gridMode,
    showRulers,
    canvasRotation,
    lastCanvasRotation,
    canvasRotationEnabled,
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSessionView(viewSnapshotRef.current);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [
    doc.id,
    doc.width,
    doc.height,
    zoom,
    pan,
    gridMode,
    showRulers,
    canvasRotation,
    lastCanvasRotation,
    canvasRotationEnabled,
  ]);

  // Fast, zero-flicker non-destructive resume across browser tab switch & Android Capacitor APK backgrounding
  useEffect(() => {
    let active = true;
    let wasHidden = document.visibilityState === 'hidden';
    let refreshingPromise: Promise<void> | null = null;

    const softVerifyImages = () => {
      if (!active || refreshingPromise) return;
      lastResumeTsRef.current = Date.now();
      refreshingPromise = softRefreshDocumentImages(docSnapshotRef.current)
        .then(() => {
          if (!active) return;
          setRenderTick((t) => t + 1);
          // Second rAF repaint ensures WebView Skia/GPU bitmap backing flushes cleanly
          window.requestAnimationFrame(() => {
            if (active) setRenderTick((t) => t + 1);
          });
        })
        .catch(() => {})
        .finally(() => {
          refreshingPromise = null;
        });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        wasHidden = true;
        saveSessionView(viewSnapshotRef.current);
      } else if (document.visibilityState === 'visible') {
        if (wasHidden) {
          wasHidden = false;
          softVerifyImages();
        }
      }
    };

    const onWindowFocus = () => {
      if (wasHidden) {
        wasHidden = false;
      }
      softVerifyImages();
    };

    const onPageHide = () => {
      wasHidden = true;
      saveSessionView(viewSnapshotRef.current);
    };

    const onPageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted || wasHidden) {
        wasHidden = false;
        softVerifyImages();
      }
    };

    const canvas = canvasRef.current;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    const onContextRestored = () => {
      if (!active) return;
      softVerifyImages();
    };

    let capAppStateHandle: { remove: () => Promise<void> } | null = null;
    let capResumeHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      try {
        Promise.resolve(
          CapacitorApp.addListener('appStateChange', (state) => {
            if (!active) return;
            if (!state.isActive) {
              wasHidden = true;
              saveSessionView(viewSnapshotRef.current);
            } else {
              wasHidden = false;
              softVerifyImages();
            }
          })
        )
          .then((h) => {
            if (active) capAppStateHandle = h;
            else h.remove().catch(() => {});
          })
          .catch(() => {});

        Promise.resolve(
          CapacitorApp.addListener('resume', () => {
            if (!active) return;
            wasHidden = false;
            softVerifyImages();
          })
        )
          .then((h) => {
            if (active) capResumeHandle = h;
            else h.remove().catch(() => {});
          })
          .catch(() => {});
      } catch {
        // Ignore if Capacitor App plugin isn't bound
      }
    }

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onWindowFocus);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    canvas?.addEventListener('contextlost', onContextLost);
    canvas?.addEventListener('contextrestored', onContextRestored);

    return () => {
      active = false;
      if (strokeUiRafRef.current !== null) {
        window.cancelAnimationFrame(strokeUiRafRef.current);
        strokeUiRafRef.current = null;
      }
      if (drawOverlayRafRef.current !== null) {
        window.cancelAnimationFrame(drawOverlayRafRef.current);
        drawOverlayRafRef.current = null;
      }
      capAppStateHandle?.remove().catch(() => {});
      capResumeHandle?.remove().catch(() => {});
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      canvas?.removeEventListener('contextlost', onContextLost);
      canvas?.removeEventListener('contextrestored', onContextRestored);
    };
  }, []);

  useEffect(() => {
    if (slidePreviewRunId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== doc.width) canvas.width = doc.width;
    if (canvas.height !== doc.height) canvas.height = doc.height;
    onExportCanvasRef?.(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const activeVideos = collectDocumentVideoLayers({
      ...doc,
      layers: doc.layers.filter((l) => l.visible && l.opacity > 0.01),
    });
    activeVideos.forEach((vl) => {
      const el = getCachedVideoSource(vl, () => setRenderTick((t) => t + 1));
      if (!el) return;
      el.muted = vl.muted;
      el.loop = vl.loop;
      el.volume = Math.max(0, Math.min(1, vl.volume));
      if (vl.playing !== false) {
        if (el.paused) {
          el.play().catch(() => {});
        }
      } else if (!el.paused) {
        el.pause();
      }
    });

    const hasAnimatedClipart = (items: LayerItem[]): boolean =>
      items.some(
        (l) =>
          l.visible &&
          l.opacity > 0.01 &&
          ((l.type === 'svg' && l.clipartAnim && l.clipartAnim.kind !== 'none') ||
            (l.type === 'group' && hasAnimatedClipart(l.children)))
      );

    const needsLiveTicker =
      studioMode === 'design' &&
      (hasAnimatedClipart(doc.layers) || activeVideos.some((v) => v.playing !== false));

    let cancelled = false;
    let liveRafId: number | null = null;
    const startTs = performance.now();

    const draw = (animTimeMs = 0) => {
      if (cancelled) return;
      const curLiquify = liquifySessionRef.current;
      const liveBleed = bleedLivePreviewRef.current;
      let renderDoc = doc;
      if (curLiquify?.bleedMode && curLiquify.dirty) {
        renderDoc = { ...doc, layers: [] };
      } else if (liveBleed?.replaceLayerId) {
        renderDoc = {
          ...doc,
          layers: doc.layers.filter((l) => l.id !== liveBleed.replaceLayerId),
        };
      }
      renderDocumentToCanvas(
        ctx,
        renderDoc,
        () => setRenderTick((t) => t + 1),
        studioMode === 'expert' ? channelVisibility : undefined,
        animTimeMs
      );
      if (
        pendingOverlayClearRef.current &&
        !bleedLivePreviewRef.current &&
        !(curLiquify?.bleedMode && curLiquify.dirty)
      ) {
        pendingOverlayClearRef.current = false;
        const ov = strokeOverlayRef.current;
        ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
      }
    };

    if (needsLiveTicker) {
      const step = (now: number) => {
        if (cancelled) return;
        draw(Math.max(1, now - startTs));
        liveRafId = window.requestAnimationFrame(step);
      };
      liveRafId = window.requestAnimationFrame(step);
    } else {
      draw(0);
    }

    if (!fontsCheckedRef.current && typeof document !== 'undefined' && document.fonts?.status !== 'loaded') {
      document.fonts.ready.then(() => {
        fontsCheckedRef.current = true;
        if (!needsLiveTicker) draw(0);
      });
    } else {
      fontsCheckedRef.current = true;
    }
    return () => {
      cancelled = true;
      if (liveRafId !== null) window.cancelAnimationFrame(liveRafId);
    };
  }, [doc, renderTick, studioMode, channelVisibility, onExportCanvasRef, slidePreviewRunId]);

  useEffect(() => {
    if (!slidePreviewRunId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== doc.width) canvas.width = doc.width;
    if (canvas.height !== doc.height) canvas.height = doc.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const totalMs = Math.max(1400, estimateSlideTimelineDurationMs(doc.layers) + 800);
    const startTs = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTs;
      renderAnimatedSlideToCanvas(ctx, {
        docWidth: doc.width,
        docHeight: doc.height,
        page: {
          id: 'preview',
          title: doc.title,
          background: doc.background,
          transparentBackground: doc.transparentBackground,
          layers: doc.layers,
        },
        elapsedMs: elapsed,
        interactiveClickBuilds: false,
      });
      if (elapsed < totalMs) {
        rafId = window.requestAnimationFrame(step);
      } else {
        onStopSlidePreview?.();
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [slidePreviewRunId, doc, onStopSlidePreview]);

  useEffect(() => {
    onRenderTickChange?.(renderTick);
  }, [renderTick, onRenderTickChange]);

  useEffect(() => {
    if (studioMode !== 'expert' || !pixelSelection || (!pixelSelection.hasSelection && !pixelSelection.quickMask)) {
      const sc = selectionCanvasRef.current;
      sc?.getContext('2d')?.clearRect(0, 0, sc.width, sc.height);
      return;
    }
    const sc = selectionCanvasRef.current;
    if (sc) {
      renderSelectionOverlayCanvas(pixelSelection, sc, antsPhaseRef.current);
    }
  }, [studioMode, pixelSelection]);

  useEffect(() => {
    if (studioMode !== 'expert' || !pixelSelection?.hasSelection || pixelSelection.quickMask) return;
    const id = window.setInterval(() => {
      antsPhaseRef.current = (antsPhaseRef.current + 1) & 15;
      const sc = selectionCanvasRef.current;
      const sel = pixelSelectionRef.current;
      if (sc && sel && sel.hasSelection && !sel.quickMask) {
        renderSelectionOverlayCanvas(sel, sc, antsPhaseRef.current);
      }
    }, 220);
    return () => window.clearInterval(id);
  }, [studioMode, pixelSelection?.hasSelection, pixelSelection?.quickMask]);

  useEffect(() => {
    if (studioMode !== 'expert' || expertTool !== 'lasso-poly') {
      polyPointsRef.current = [];
      lastPolyTapRef.current = null;
      setPolyPreviewPoints([]);
    }
    if (studioMode !== 'expert' || (expertTool !== 'clone' && expertTool !== 'heal')) {
      setClonePickArmed(false);
    }
    if (studioMode !== 'expert' || expertTool !== 'liquify') {
      const cur = liquifySessionRef.current;
      if (cur) {
        if (cur.bleedMode) {
          const ov = strokeOverlayRef.current;
          ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
          setLiquifySession(null);
          setRenderTick((t) => t + 1);
        } else {
          if (cur.dirty) {
            const ctx = cur.bufferCanvas.getContext('2d');
            if (ctx) {
              ctx.clearRect(0, 0, cur.bufferCanvas.width, cur.bufferCanvas.height);
              ctx.drawImage(cur.sourceCanvas, 0, 0);
              setRenderTick((t) => t + 1);
            }
          }
          setLiquifySession(null);
        }
      }
    }
    if (
      studioMode !== 'expert' ||
      editingMaskLayerId ||
      !isBleedModeActiveForTool(expertTool, expertBrush)
    ) {
      bleedToolSessionRef.current = null;
    } else if (
      bleedToolSessionRef.current &&
      bleedToolSessionRef.current.tool !== expertTool
    ) {
      bleedToolSessionRef.current = null;
    }
  }, [studioMode, expertTool, editingMaskLayerId, expertBrush]);

  useEffect(() => {
    const ov = strokeOverlayRef.current;
    if (!ov) return;
    if (ov.width !== doc.width) ov.width = doc.width;
    if (ov.height !== doc.height) ov.height = doc.height;
  }, [doc.width, doc.height]);

  const selectedLayers = useMemo(() => {
    const idSet = new Set(selectedLayerIds);
    return doc.layers.filter((l) => idSet.has(l.id) && l.visible);
  }, [doc.layers, selectedLayerIds]);

  const multiBounds = useMemo(() => {
    if (selectedLayers.length < 2) return null;
    return getMultiLayerBounds(selectedLayers);
  }, [selectedLayers]);

  const clientToDoc = (clientX: number, clientY: number): { x: number; y: number } => {
    const container = containerRef.current;
    if (!container) return { x: 0, y: 0 };
    const rect = container.getBoundingClientRect();
    const { zoom: z, pan: p, rotation: rot } = zoomPanRef.current;
    const relX = clientX - (rect.left + rect.width / 2) - p.x;
    const relY = clientY - (rect.top + rect.height / 2) - p.y;
    const safeZ = Math.max(0.08, z);
    const vx = relX / safeZ;
    const vy = relY / safeZ;
    const rad = (rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: vx * cos + vy * sin + doc.width / 2,
      y: -vx * sin + vy * cos + doc.height / 2,
    };
  };

  const getLayersInMarquee = useCallback(
    (bx: number, by: number, bw: number, bh: number, baseIds: string[], additive: boolean) => {
      const matched = doc.layers
        .filter((l) => {
          if (!l.visible || l.locked) return false;
          const b = getLayerRotatedBounds(l);
          return b.maxX >= bx && b.minX <= bx + bw && b.maxY >= by && b.minY <= by + bh;
        })
        .map((l) => l.id);
      if (!additive) return matched;
      const set = new Set(baseIds);
      for (const id of matched) set.add(id);
      return doc.layers.filter((l) => set.has(l.id)).map((l) => l.id);
    },
    [doc.layers]
  );

  const buildLayersCompositeCanvas = (options?: {
    includeBackground?: boolean;
    onlyLayer?: LayerItem | null;
    excludeLayerId?: string;
  }): HTMLCanvasElement | null => {
    const sc = document.createElement('canvas');
    sc.width = doc.width;
    sc.height = doc.height;
    const sctx = sc.getContext('2d');
    if (!sctx) return null;
    if (options?.onlyLayer) {
      renderDocumentToCanvas(sctx, {
        ...doc,
        transparentBackground: true,
        layers: [options.onlyLayer],
      });
      return sc;
    }
    const filteredLayers = options?.excludeLayerId
      ? doc.layers.filter((l) => l.id !== options.excludeLayerId)
      : doc.layers;
    renderDocumentToCanvas(sctx, {
      ...doc,
      transparentBackground: options?.includeBackground ? doc.transparentBackground : true,
      layers: filteredLayers,
    });
    return sc;
  };

  const readEyedropperLoupeAt = (clientX: number, clientY: number): string => {
    let canvas: HTMLCanvasElement | null = canvasRef.current;
    if (studioMode === 'expert' && expertBrush && expertBrush.eyedropperSampleAll === false) {
      const targetLayer =
        selectedLayers[0] ??
        [...doc.layers].reverse().find((l) => l.visible && l.type !== 'adjustment') ??
        null;
      if (targetLayer) {
        canvas = buildLayersCompositeCanvas({ onlyLayer: targetLayer }) ?? canvas;
      }
    }
    if (!canvas) return '#000000';
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#000000';
    const pt = clientToDoc(clientX, clientY);
    const px = Math.max(0, Math.min(doc.width - 1, Math.round(pt.x)));
    const py = Math.max(0, Math.min(doc.height - 1, Math.round(pt.y)));
    const x0 = Math.max(0, Math.min(doc.width - 7, px - 3));
    const y0 = Math.max(0, Math.min(doc.height - 7, py - 3));
    const sw = Math.min(7, doc.width);
    const sh = Math.min(7, doc.height);
    const block = ctx.getImageData(x0, y0, sw, sh).data;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    const pixels: string[] = [];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 7; gx++) {
        const sx = Math.max(0, Math.min(sw - 1, px - 3 + gx - x0));
        const sy = Math.max(0, Math.min(sh - 1, py - 3 + gy - y0));
        const idx = (sy * sw + sx) * 4;
        const a = block[idx + 3];
        if (a < 16) {
          pixels.push('transparent');
        } else {
          pixels.push(`#${toHex(block[idx])}${toHex(block[idx + 1])}${toHex(block[idx + 2])}`);
        }
      }
    }
    const center = ctx.getImageData(px, py, 1, 1).data;
    const hex = `#${toHex(center[0])}${toHex(center[1])}${toHex(center[2])}`.toUpperCase();
    setEyedropperLoupe({ clientX, clientY, hex, pixels });
    return hex;
  };

  const startHandleInteraction = (
    e: React.PointerEvent,
    handleType: 'resize' | 'rotate' | 'drag',
    layer: LayerItem,
    handle?: HandleDirection
  ) => {
    e.stopPropagation();
    clearLongPress();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = clientToDoc(e.clientX, e.clientY);
    if (handleType === 'drag') {
      if (layer.locked) return;
      modeRef.current = {
        kind: 'drag',
        items: [{ id: layer.id, origX: layer.x, origY: layer.y }],
        origBounds: getMultiLayerBounds([layer]),
        startDocX: pt.x,
        startDocY: pt.y,
        moved: false,
      };
      return;
    }
    if (handleType === 'resize' && handle) {
      const isCorner = handle.length === 2;
      const isCurvedText = layer.type === 'text' && (layer.curveAngle ?? 0) !== 0;
      const preserveAspect =
        isCorner &&
        (layer.type === 'svg' ||
          layer.type === 'image' ||
          layer.type === 'video' ||
          layer.type === 'group' ||
          isCurvedText);
      modeRef.current = {
        kind: 'resize',
        layerId: layer.id,
        layerType: layer.type,
        origChildren:
          layer.type === 'group'
            ? (structuredClone((layer as GroupLayer).children) as LayerItem[])
            : undefined,
        origStrokes:
          layer.type === 'brush'
            ? (structuredClone((layer as BrushLayer).strokes) as BrushStroke[])
            : undefined,
        origTextLayer:
          layer.type === 'text'
            ? (structuredClone(layer) as TextLayer)
            : undefined,
        handle,
        startDocX: pt.x,
        startDocY: pt.y,
        origX: layer.x,
        origY: layer.y,
        origW: layer.width,
        origH: layer.height,
        origRotation: layer.rotation,
        origFontSize: layer.type === 'text' ? layer.fontSize : undefined,
        preserveAspect,
        moved: false,
      };
    } else if (handleType === 'rotate') {
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      modeRef.current = {
        kind: 'rotate',
        layerId: layer.id,
        centerX: cx,
        centerY: cy,
        startAngle: Math.atan2(pt.y - cy, pt.x - cx),
        origRotation: layer.rotation,
        moved: false,
      };
    }
  };

  const startMultiResizeInteraction = (e: React.PointerEvent, handle: HandleDirection) => {
    if (!multiBounds || selectedLayers.length < 2) return;
    e.stopPropagation();
    clearLongPress();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = clientToDoc(e.clientX, e.clientY);
    modeRef.current = {
      kind: 'multi-resize',
      handle,
      startDocX: pt.x,
      startDocY: pt.y,
      origBounds: { ...multiBounds },
      origItems: structuredClone(selectedLayers) as LayerItem[],
      moved: false,
    };
  };

  const openContextMenuAt = useCallback(
    (clientX: number, clientY: number, explicitLayer?: LayerItem | null) => {
      const container = containerRef.current;
      const rect = container?.getBoundingClientRect();
      const screenX = rect ? clientX - rect.left : clientX;
      const screenY = rect ? clientY - rect.top : clientY;
      const docPt = clientToDoc(clientX, clientY);

      let target = explicitLayer ?? null;
      if (target === null && explicitLayer !== null) {
        for (let i = doc.layers.length - 1; i >= 0; i--) {
          const l = doc.layers[i];
          if (!l.visible || l.locked) continue;
          if (pointInLayer(docPt.x, docPt.y, l)) {
            target = l;
            break;
          }
        }
      }

      if (target) {
        const prevIds = selectionStateRef.current.selectedLayerIds;
        if (!prevIds.includes(target.id)) {
          onSelectLayers([target.id], false);
        }
        setContextMenu({
          kind: 'element',
          screenX,
          screenY,
          docX: docPt.x,
          docY: docPt.y,
          layerId: target.id,
        });
      } else {
        setContextMenu({
          kind: 'canvas',
          screenX,
          screenY,
          docX: docPt.x,
          docY: docPt.y,
        });
      }
    },
    [doc.layers, onSelectLayers]
  );

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editingTextId) return;
    if (e.button === 2) return; // handled by onContextMenu
    if (contextMenu) {
      setContextMenu(null);
    }
    clearLongPress();
    longPressTriggeredRef.current = false;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      if (modeRef.current.kind === 'draw') {
        const ov = strokeOverlayRef.current;
        ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
      } else if (
        modeRef.current.kind === 'expert-stroke' &&
        modeRef.current.bleedMode &&
        Date.now() - modeRef.current.startedAt < 280 &&
        modeRef.current.stepsDrawn <= 3
      ) {
        bleedLivePreviewRef.current = null;
        pendingOverlayClearRef.current = false;
        const ov = strokeOverlayRef.current;
        ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
        setRenderTick((t) => t + 1);
      } else if (
        modeRef.current.kind === 'expert-stroke' &&
        modeRef.current.bufferCanvas &&
        modeRef.current.preStrokeSnapshot &&
        Date.now() - modeRef.current.startedAt < 280 &&
        modeRef.current.stepsDrawn <= 3
      ) {
        const bctx = modeRef.current.bufferCanvas.getContext('2d');
        if (bctx) {
          bctx.putImageData(modeRef.current.preStrokeSnapshot, 0, 0);
          setRenderTick((t) => t + 1);
        }
        if (modeRef.current.targetLayer && !modeRef.current.bleedMode) {
          onAbortEmptyExpertTarget?.(modeRef.current.targetLayer.id);
        }
      } else if (modeRef.current.kind === 'expert-gradient') {
        if (!modeRef.current.bleedMode) {
          onAbortEmptyExpertTarget?.(modeRef.current.targetLayer.id);
        }
        setExpertPreviewShape(null);
      }
      setMarqueeBox(null);
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      modeRef.current = {
        kind: 'pinch',
        startDist: Math.max(10, dist),
        startZoom: zoomPanRef.current.zoom,
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        origPanX: zoomPanRef.current.pan.x,
        origPanY: zoomPanRef.current.pan.y,
        prevAngle: angle,
        accumAngleRad: 0,
        origRotation: zoomPanRef.current.rotation,
      };
      return;
    }

    if (eyedropperActive) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const hex = readEyedropperLoupeAt(e.clientX, e.clientY);
      modeRef.current = { kind: 'eyedropper-loupe', source: 'design', hex };
      return;
    }

    const docPt = clientToDoc(e.clientX, e.clientY);

    /* ---------- EXPERT MODE SINGLE-POINTER ROUTING ---------- */
    if (studioMode === 'expert' && expertBrush) {
      if (expertTool === 'eyedropper') {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const hex = readEyedropperLoupeAt(e.clientX, e.clientY);
        modeRef.current = { kind: 'eyedropper-loupe', source: 'expert', hex };
        return;
      }

      if (expertTool === 'text' || expertTool === 'shape') {
        onExpertCreateTextOrShape?.(expertTool, docPt.x, docPt.y);
        return;
      }

      if (expertTool === 'lasso-poly') {
        const pts = polyPointsRef.current;
        const now = Date.now();
        const prevTap = lastPolyTapRef.current;
        const tapSnapRadius = 18 / Math.max(0.2, zoom);
        const isDoubleTap =
          Boolean(prevTap) &&
          now - (prevTap?.time ?? 0) <= 340 &&
          Math.hypot(docPt.x - (prevTap?.x ?? 0), docPt.y - (prevTap?.y ?? 0)) <= 22 / Math.max(0.2, zoom);
        const nearStart =
          pts.length >= 3 && Math.hypot(docPt.x - pts[0].x, docPt.y - pts[0].y) <= tapSnapRadius;

        if (pts.length >= 3 && (nearStart || isDoubleTap)) {
          const baseSel = pixelSelection ?? createEmptySelection(doc.width, doc.height);
          const nextSel = applyShapeSelection(
            baseSel,
            'lasso',
            pts,
            expertBrush.selectionMode,
            expertBrush.selectionFeather
          );
          onChangePixelSelection?.(nextSel);
          polyPointsRef.current = [];
          lastPolyTapRef.current = null;
          setPolyPreviewPoints([]);
        } else {
          lastPolyTapRef.current = { x: docPt.x, y: docPt.y, time: now };
          const nextPts = [...pts, docPt];
          polyPointsRef.current = nextPts;
          setPolyPreviewPoints(nextPts);
        }
        return;
      }

      if (expertTool === 'wand') {
        const baseSel = pixelSelection ?? createEmptySelection(doc.width, doc.height);
        let sampleCanvas = canvasRef.current;
        if (!expertBrush.wandSampleAll) {
          const target = onEnsureExpertPaintTarget?.();
          if (target) {
            const full = document.createElement('canvas');
            full.width = doc.width;
            full.height = doc.height;
            const fctx = full.getContext('2d');
            if (fctx) {
              const cx = target.layer.x + target.layer.width / 2;
              const cy = target.layer.y + target.layer.height / 2;
              fctx.translate(cx, cy);
              fctx.rotate((target.layer.rotation * Math.PI) / 180);
              fctx.scale(target.layer.flipX ? -1 : 1, target.layer.flipY ? -1 : 1);
              fctx.drawImage(target.bufferCanvas, -target.layer.width / 2, -target.layer.height / 2, target.layer.width, target.layer.height);
              sampleCanvas = full;
            }
            onAbortEmptyExpertTarget?.(target.layer.id);
          }
        }
        if (sampleCanvas) {
          const nextSel = applyMagicWandSelection(
            baseSel,
            sampleCanvas,
            docPt.x,
            docPt.y,
            expertBrush.wandTolerance,
            expertBrush.wandContiguous,
            expertBrush.selectionMode,
            expertBrush.selectionFeather
          );
          onChangePixelSelection?.(nextSel);
        }
        return;
      }

      if (expertTool === 'marquee-rect' || expertTool === 'marquee-ellipse' || expertTool === 'lasso-free') {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        modeRef.current = {
          kind: 'expert-select',
          tool: expertTool,
          startDoc: docPt,
          curDoc: docPt,
          points: [docPt],
        };
        if (expertTool === 'lasso-free') {
          setExpertPreviewShape({ kind: 'lasso', points: [docPt] });
        } else {
          setExpertPreviewShape({
            kind: expertTool === 'marquee-rect' ? 'rect' : 'ellipse',
            x: docPt.x,
            y: docPt.y,
            w: 0,
            h: 0,
          });
        }
        return;
      }

      if (expertTool === 'quick-mask') {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        const baseSel = pixelSelection ?? createEmptySelection(doc.width, doc.height);
        const qmSel = baseSel.quickMask ? baseSel : { ...baseSel, quickMask: true };
        const nextSel = paintSelectionStroke(
          qmSel,
          docPt,
          docPt,
          expertBrush.size / 2,
          expertBrush.hardness,
          Boolean(expertBrush.quickMaskErase)
        );
        onChangePixelSelection?.(nextSel);
        modeRef.current = {
          kind: 'expert-stroke',
          tool: 'quick-mask',
          isMask: false,
          lastSmoothedDoc: docPt,
          anchorDoc: docPt,
          cloneOffset: { dx: 0, dy: 0 },
          stepsDrawn: 1,
          startedAt: Date.now(),
        };
        return;
      }

      const isCroppedBleedMode = (tool: ExpertToolId): boolean =>
        tool !== 'eraser' &&
        !editingMaskLayerId &&
        Boolean(onCommitExpertBleedLayer) &&
        isBleedModeActiveForTool(tool, expertBrush);

      const syncOverlayFromCanvas = (srcCanvas: HTMLCanvasElement) => {
        const ov = strokeOverlayRef.current;
        const octx = ov?.getContext('2d');
        if (ov && octx) {
          octx.clearRect(0, 0, ov.width, ov.height);
          octx.drawImage(srcCanvas, 0, 0);
        }
      };

      if (expertTool === 'bucket') {
        if (isCroppedBleedMode('bucket')) {
          const work = document.createElement('canvas');
          work.width = doc.width;
          work.height = doc.height;
          const identityLayer = createBlankRasterLayer(doc.width, doc.height, 'Bucket Fill');
          const sampleRef =
            canvasRef.current ??
            buildLayersCompositeCanvas({ includeBackground: !doc.transparentBackground });
          const changed = floodFillRasterBucket(
            work,
            sampleRef,
            identityLayer,
            docPt.x,
            docPt.y,
            expertBrush.color,
            expertBrush.opacity,
            expertBrush.bucketTolerance,
            expertBrush.bucketContiguous,
            false,
            pixelSelection ?? null
          );
          if (changed) {
            const cropped = cropCanvasToNonTransparentBounds(work, 1);
            if (cropped) {
              onCommitExpertBleedLayer?.({
                tool: 'bucket',
                x: cropped.x,
                y: cropped.y,
                width: cropped.width,
                height: cropped.height,
                dataUrl: cropped.dataUrl,
                canvas: cropped.canvas,
              });
            }
          }
          return;
        }
        const target = onEnsureExpertPaintTarget?.();
        if (!target) return;
        const local = docPointToLayerLocal(docPt.x, docPt.y, target.layer);
        const changed = floodFillRasterBucket(
          target.bufferCanvas,
          expertBrush.bucketSampleAll ? canvasRef.current : null,
          target.layer,
          local.x,
          local.y,
          expertBrush.color,
          expertBrush.opacity,
          expertBrush.bucketTolerance,
          expertBrush.bucketContiguous,
          !target.isMask && target.layer.alphaLock,
          pixelSelection ?? null
        );
        if (changed) {
          setRenderTick((t) => t + 1);
          onCommitExpertBuffer?.(
            target.layer.id,
            target.isMask,
            target.bufferCanvas.toDataURL('image/png')
          );
        } else if (!target.isMask) {
          onAbortEmptyExpertTarget?.(target.layer.id);
        }
        return;
      }

      if (expertTool === 'gradient') {
        if (isCroppedBleedMode('gradient')) {
          const work = document.createElement('canvas');
          work.width = doc.width;
          work.height = doc.height;
          const identityLayer = createBlankRasterLayer(doc.width, doc.height, 'Gradient Bleed');
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          modeRef.current = {
            kind: 'expert-gradient',
            targetLayer: identityLayer,
            bufferCanvas: work,
            bleedMode: true,
            startDoc: docPt,
            curDoc: docPt,
          };
          setExpertPreviewShape({
            kind: 'gradient',
            x1: docPt.x,
            y1: docPt.y,
            x2: docPt.x,
            y2: docPt.y,
          });
          return;
        }
        const target = onEnsureExpertPaintTarget?.();
        if (!target) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        modeRef.current = {
          kind: 'expert-gradient',
          targetLayer: target.layer,
          bufferCanvas: target.bufferCanvas,
          bleedMode: false,
          startDoc: docPt,
          curDoc: docPt,
        };
        setExpertPreviewShape({
          kind: 'gradient',
          x1: docPt.x,
          y1: docPt.y,
          x2: docPt.x,
          y2: docPt.y,
        });
        return;
      }

      if (expertTool === 'liquify') {
        if (isCroppedBleedMode('liquify')) {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          let session = liquifySessionRef.current;
          if (!session || !session.bleedMode) {
            const srcCopy =
              buildLayersCompositeCanvas({ includeBackground: false }) ??
              (() => {
                const blank = document.createElement('canvas');
                blank.width = doc.width;
                blank.height = doc.height;
                return blank;
              })();
            const bufCopy = document.createElement('canvas');
            bufCopy.width = doc.width;
            bufCopy.height = doc.height;
            bufCopy.getContext('2d')?.drawImage(srcCopy, 0, 0);
            const identityLayer = createBlankRasterLayer(doc.width, doc.height, 'Liquify Warp');
            session = {
              bleedMode: true,
              layerId: '__bleed_liquify__',
              targetLayer: identityLayer,
              sourceCanvas: srcCopy,
              bufferCanvas: bufCopy,
              field: createLiquifyField(doc.width, doc.height),
              dirty: false,
            };
            liquifySessionRef.current = session;
            setLiquifySession(session);
          }
          if (expertBrush.liquifyMode !== 'push') {
            const loc = docPointToLayerLocal(docPt.x, docPt.y, session.targetLayer);
            strokeLiquifyField(
              session.field,
              loc.x,
              loc.y,
              loc.x,
              loc.y,
              expertBrush.liquifyMode,
              expertBrush.size / 2,
              expertBrush.liquifyStrength,
              pixelSelection ?? null,
              session.targetLayer
            );
            const wasDirty = session.dirty;
            session.dirty = true;
            renderLiquifiedCanvas(session.sourceCanvas, session.bufferCanvas, session.field);
            syncOverlayFromCanvas(session.bufferCanvas);
            if (!wasDirty) {
              setLiquifySession({ ...session });
            }
            setRenderTick((t) => t + 1);
          }
          modeRef.current = {
            kind: 'expert-liquify',
            targetLayer: session.targetLayer,
            bufferCanvas: session.bufferCanvas,
            lastDoc: docPt,
          };
          setBrushCursorDoc(docPt);
          return;
        }
        const target = onEnsureExpertPaintTarget?.();
        if (!target || target.isMask) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        let session = liquifySessionRef.current;
        if (!session || session.bleedMode || session.layerId !== target.layer.id) {
          const srcCopy = document.createElement('canvas');
          srcCopy.width = target.bufferCanvas.width;
          srcCopy.height = target.bufferCanvas.height;
          const sctx = srcCopy.getContext('2d');
          sctx?.drawImage(target.bufferCanvas, 0, 0);
          session = {
            bleedMode: false,
            layerId: target.layer.id,
            targetLayer: target.layer,
            sourceCanvas: srcCopy,
            bufferCanvas: target.bufferCanvas,
            field: createLiquifyField(target.bufferCanvas.width, target.bufferCanvas.height),
            dirty: false,
          };
          liquifySessionRef.current = session;
          setLiquifySession(session);
        }
        if (expertBrush.liquifyMode !== 'push') {
          const loc = docPointToLayerLocal(docPt.x, docPt.y, target.layer);
          strokeLiquifyField(
            session.field,
            loc.x,
            loc.y,
            loc.x,
            loc.y,
            expertBrush.liquifyMode,
            expertBrush.size / 2,
            expertBrush.liquifyStrength,
            pixelSelection ?? null,
            target.layer
          );
          const wasDirty = session.dirty;
          session.dirty = true;
          renderLiquifiedCanvas(session.sourceCanvas, session.bufferCanvas, session.field);
          if (!wasDirty) {
            setLiquifySession({ ...session });
          }
          setRenderTick((t) => t + 1);
        }
        modeRef.current = {
          kind: 'expert-liquify',
          targetLayer: target.layer,
          bufferCanvas: target.bufferCanvas,
          lastDoc: docPt,
        };
        setBrushCursorDoc(docPt);
        return;
      }

      if (
        expertTool === 'brush' ||
        expertTool === 'eraser' ||
        expertTool === 'smudge' ||
        expertTool === 'blur' ||
        expertTool === 'clone' ||
        expertTool === 'heal'
      ) {
        if ((expertTool === 'clone' || expertTool === 'heal') && (e.altKey || clonePickArmed)) {
          setCloneSourceDoc(docPt);
          setClonePickArmed(false);
          return;
        }

        const useBleedScratch = isCroppedBleedMode(expertTool);
        let targetLayer: RasterLayer;
        let isMask = false;
        let bufferCanvas: HTMLCanvasElement;
        let replaceLayerId: string | null = null;

        if (useBleedScratch) {
          const curSess = bleedToolSessionRef.current;
          const existingLayer =
            curSess && curSess.tool === expertTool
              ? doc.layers.find(
                  (l): l is RasterLayer =>
                    l.id === curSess.layerId &&
                    l.type === 'raster' &&
                    l.visible &&
                    !l.locked &&
                    l.rotation === 0 &&
                    !l.flipX &&
                    !l.flipY
                )
              : undefined;
          replaceLayerId = existingLayer?.id ?? null;
          targetLayer = createBlankRasterLayer(doc.width, doc.height, 'Bleed Scratch');
          bufferCanvas = document.createElement('canvas');
          bufferCanvas.width = doc.width;
          bufferCanvas.height = doc.height;
          if (existingLayer) {
            const bctx = bufferCanvas.getContext('2d');
            const srcEl =
              peekLiveBufferCanvas(`raster:${existingLayer.id}`) ??
              getCachedCanvasOrImage(existingLayer.srcDataUrl);
            if (bctx && srcEl) {
              bctx.drawImage(
                srcEl,
                existingLayer.x,
                existingLayer.y,
                existingLayer.width,
                existingLayer.height
              );
            }
          }
          bleedLivePreviewRef.current = { replaceLayerId, scratchCanvas: bufferCanvas };
          pendingOverlayClearRef.current = false;
          syncOverlayFromCanvas(bufferCanvas);
          if (replaceLayerId) {
            setRenderTick((t) => t + 1);
          }
        } else {
          const target = onEnsureExpertPaintTarget?.();
          if (!target) return;
          targetLayer = target.layer;
          isMask = target.isMask;
          bufferCanvas = target.bufferCanvas;
        }

        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

        let sampleCanvas: HTMLCanvasElement | undefined;
        if (expertTool === 'clone' || expertTool === 'heal') {
          if (expertBrush.cloneSampleAll) {
            sampleCanvas =
              buildLayersCompositeCanvas({
                includeBackground: false,
                excludeLayerId: replaceLayerId ?? undefined,
              }) ?? undefined;
          } else {
            sampleCanvas = document.createElement('canvas');
            sampleCanvas.width = doc.width;
            sampleCanvas.height = doc.height;
            const sctx = sampleCanvas.getContext('2d');
            if (sctx) {
              const cx = targetLayer.x + targetLayer.width / 2;
              const cy = targetLayer.y + targetLayer.height / 2;
              sctx.translate(cx, cy);
              sctx.rotate((targetLayer.rotation * Math.PI) / 180);
              sctx.scale(targetLayer.flipX ? -1 : 1, targetLayer.flipY ? -1 : 1);
              sctx.drawImage(
                bufferCanvas,
                -targetLayer.width / 2,
                -targetLayer.height / 2,
                targetLayer.width,
                targetLayer.height
              );
            }
          }
        } else if (!isMask) {
          const wantsCrossLayer =
            (expertTool === 'brush' && Boolean(expertBrush.brushBleedLayers)) ||
            (expertTool === 'eraser' && Boolean(expertBrush.eraserBleedLayers)) ||
            (expertTool === 'smudge' && Boolean(expertBrush.smudgeSampleAll)) ||
            (expertTool === 'blur' && Boolean(expertBrush.blurSampleAll));
          if (wantsCrossLayer) {
            sampleCanvas =
              buildLayersCompositeCanvas({
                includeBackground: false,
                excludeLayerId: replaceLayerId ?? targetLayer.id,
              }) ?? undefined;
          }
        }

        const brushSession =
          expertTool === 'brush' || expertTool === 'eraser'
            ? beginPixelBrushStroke(bufferCanvas)
            : undefined;
        const smudgeSession = expertTool === 'smudge' ? beginSmudgeStroke() : undefined;

        const cloneOffset = {
          dx: cloneSourceDoc.x - docPt.x,
          dy: cloneSourceDoc.y - docPt.y,
        };
        const rulerCfg = expertRuler ?? {
          kind: 'none',
          centerX: 0.5,
          centerY: 0.5,
          angleDeg: 0,
          radialCount: 6,
          radialMirror: true,
          guideRadius: 260,
        };
        const preStrokeSnapshot = useBleedScratch
          ? undefined
          : bufferCanvas
              .getContext('2d')
              ?.getImageData(0, 0, bufferCanvas.width, bufferCanvas.height);

        const startPt = constrainPointToRuler(docPt, docPt, rulerCfg, doc.width, doc.height);

        if (expertTool === 'brush' || expertTool === 'eraser') {
          const bleedOn =
            expertTool === 'eraser'
              ? Boolean(expertBrush.eraserBleedLayers)
              : Boolean(expertBrush.brushBleedLayers);
          const symPts = expandPointWithSymmetry(startPt, rulerCfg, doc.width, doc.height);
          for (let i = 0; i < symPts.length; i++) {
            const loc = docPointToLayerLocal(symPts[i].x, symPts[i].y, targetLayer);
            paintPixelBrushSegment(bufferCanvas, targetLayer, loc, loc, expertBrush, {
              erase: expertTool === 'eraser',
              maskMode: isMask,
              alphaLock: !useBleedScratch && targetLayer.alphaLock,
              selection: pixelSelection ?? null,
              session: brushSession,
              branchIndex: i,
              bleedOtherLayers: bleedOn,
              sampleCanvas: sampleCanvas ?? null,
            });
          }
          if (useBleedScratch) syncOverlayFromCanvas(bufferCanvas);
          else setRenderTick((t) => t + 1);
        } else if (expertTool === 'blur') {
          const symPts = expandPointWithSymmetry(startPt, rulerCfg, doc.width, doc.height);
          for (let i = 0; i < symPts.length; i++) {
            const loc = docPointToLayerLocal(symPts[i].x, symPts[i].y, targetLayer);
            blurRasterSegment(
              bufferCanvas,
              targetLayer,
              loc,
              loc,
              expertBrush.size,
              expertBrush.blurStrength,
              !useBleedScratch && targetLayer.alphaLock,
              pixelSelection ?? null,
              sampleCanvas ?? null
            );
          }
          if (useBleedScratch) syncOverlayFromCanvas(bufferCanvas);
          else setRenderTick((t) => t + 1);
        } else if ((expertTool === 'clone' || expertTool === 'heal') && sampleCanvas) {
          const loc = docPointToLayerLocal(startPt.x, startPt.y, targetLayer);
          cloneOrHealSegment(
            bufferCanvas,
            sampleCanvas,
            targetLayer,
            loc,
            loc,
            cloneOffset,
            expertBrush.size,
            expertBrush.opacity,
            expertBrush.hardness,
            expertTool === 'heal',
            !useBleedScratch && targetLayer.alphaLock,
            pixelSelection ?? null
          );
          if (useBleedScratch) syncOverlayFromCanvas(bufferCanvas);
          else setRenderTick((t) => t + 1);
        }

        setBrushCursorDoc(startPt);
        modeRef.current = {
          kind: 'expert-stroke',
          tool: expertTool,
          targetLayer,
          isMask,
          bleedMode: useBleedScratch,
          replaceLayerId,
          bufferCanvas,
          sampleCanvas,
          brushSession,
          smudgeSession,
          lastSmoothedDoc: startPt,
          anchorDoc: startPt,
          cloneOffset,
          stepsDrawn: 1,
          startedAt: Date.now(),
          preStrokeSnapshot,
        };
        return;
      }
      // 'transform' & 'perspective' fall through cleanly to standard layer selection / drag / pan
    }

    if (marqueeArmed) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const baseIds = [...selectedLayerIds];
      modeRef.current = {
        kind: 'marquee',
        startDocX: docPt.x,
        startDocY: docPt.y,
        curDocX: docPt.x,
        curDocY: docPt.y,
        additive: multiSelectMode,
        baseIds: multiSelectMode ? baseIds : [],
        lastMatchedKey: multiSelectMode ? baseIds.join(',') : '',
        dragged: false,
      };
      setMarqueeBox({
        x: docPt.x,
        y: docPt.y,
        width: 0,
        height: 0,
        waitingDrag: false,
      });
      setMarqueeArmed(false);
      return;
    }

    if (drawSettings.active) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      modeRef.current = { kind: 'draw', points: [docPt] };
      const ov = strokeOverlayRef.current;
      const ctx = ov?.getContext('2d');
      if (ov && ctx) {
        ctx.clearRect(0, 0, ov.width, ov.height);
        renderBrushStroke(ctx, {
          id: 'live',
          points: [docPt],
          color: drawSettings.color,
          size: drawSettings.size,
          opacity: drawSettings.opacity,
          brushKind: drawSettings.brushKind,
          customConfig: drawSettings.customConfig,
        });
      }
      return;
    }

    // Check draggable guide lines when rulers are visible
    if (showRulers && onUpdateGuides && (doc.guides?.length ?? 0) > 0) {
      const guideThreshold = 10 / Math.max(0.1, zoom);
      const hitGuide = doc.guides?.find((g) =>
        g.axis === 'x'
          ? Math.abs(docPt.x - g.pos) <= guideThreshold
          : Math.abs(docPt.y - g.pos) <= guideThreshold
      );
      if (hitGuide) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        modeRef.current = {
          kind: 'guide-drag',
          guideId: hitGuide.id,
          axis: hitGuide.axis,
          moved: false,
        };
        return;
      }
    }

    let hitLayer: LayerItem | null = null;
    for (let i = doc.layers.length - 1; i >= 0; i--) {
      const l = doc.layers[i];
      if (!l.visible || l.locked) continue;
      if (pointInLayer(docPt.x, docPt.y, l)) {
        hitLayer = l;
        break;
      }
    }

    // Also allow tapping locked layers during long-press so they can be unlocked from the context menu
    let hitLockedLayer: LayerItem | null = null;
    if (!hitLayer) {
      for (let i = doc.layers.length - 1; i >= 0; i--) {
        const l = doc.layers[i];
        if (!l.visible || !l.locked) continue;
        if (pointInLayer(docPt.x, docPt.y, l)) {
          hitLockedLayer = l;
          break;
        }
      }
    }

    // If user tapped inside the combined multi-select bounding box (between layers), allow dragging the selection
    if (
      !hitLayer &&
      multiBounds &&
      selectedLayers.length > 1 &&
      docPt.x >= multiBounds.x &&
      docPt.x <= multiBounds.x + multiBounds.width &&
      docPt.y >= multiBounds.y &&
      docPt.y <= multiBounds.y + multiBounds.height
    ) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      modeRef.current = {
        kind: 'drag',
        items: selectedLayers.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
        origBounds: multiBounds,
        startDocX: docPt.x,
        startDocY: docPt.y,
        moved: false,
      };
      return;
    }

    if (hitLayer) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const hitId = hitLayer.id;
      const prevIds = [...selectedLayerIds];
      const capturedClientX = e.clientX;
      const capturedClientY = e.clientY;
      const capturedLayer = hitLayer;

      // Start tap-and-hold (long-press) timer for Canva-style element Context Menu
      if (!e.shiftKey) {
        longPressDownRef.current = {
          clientX: capturedClientX,
          clientY: capturedClientY,
          layerId: hitId,
          prevIds,
        };
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          longPressDownRef.current = null;
          longPressTriggeredRef.current = true;
          modeRef.current = { kind: 'idle' };
          try {
            navigator.vibrate?.(18);
          } catch {
            // ignore unsupported vibration
          }
          openContextMenuAt(capturedClientX, capturedClientY, capturedLayer);
        }, 380);
      }

      // Desktop Shift+Click toggles selection
      if (e.shiftKey) {
        const exists = prevIds.includes(hitId);
        const nextIds = exists
          ? prevIds.filter((id) => id !== hitId)
          : [...prevIds, hitId];
        onSelectLayers(nextIds, nextIds.length > 1);
        const activeList = doc.layers.filter((l) => nextIds.includes(l.id));
        if (activeList.length > 0) {
          modeRef.current = {
            kind: 'drag',
            items: activeList.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
            origBounds: getMultiLayerBounds(activeList),
            startDocX: docPt.x,
            startDocY: docPt.y,
            moved: false,
          };
        }
        return;
      }

      // Active Multi-Select Mode (after Select Multiple in context menu or Shift-drag)
      if (multiSelectMode) {
        const alreadySelected = prevIds.includes(hitId);
        if (!alreadySelected) {
          const nextIds = [...prevIds, hitId];
          onSelectLayers(nextIds, true);
          const activeList = doc.layers.filter((l) => nextIds.includes(l.id));
          modeRef.current = {
            kind: 'drag',
            items: activeList.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
            origBounds: getMultiLayerBounds(activeList),
            startDocX: docPt.x,
            startDocY: docPt.y,
            moved: false,
          };
        } else {
          modeRef.current = {
            kind: 'drag',
            items: selectedLayers.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
            origBounds: getMultiLayerBounds(selectedLayers),
            startDocX: docPt.x,
            startDocY: docPt.y,
            moved: false,
            toggleOnTapId: hitId,
          };
        }
        return;
      }

      // If multiple layers are already selected and user grabs one of them, drag them together
      if (prevIds.length > 1 && prevIds.includes(hitId)) {
        modeRef.current = {
          kind: 'drag',
          items: selectedLayers.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
          origBounds: getMultiLayerBounds(selectedLayers),
          startDocX: docPt.x,
          startDocY: docPt.y,
          moved: false,
          pendingSingleClickId: hitId,
        };
        return;
      }

      // Single layer tap/drag
      const wasAlreadySelected = prevIds.length === 1 && prevIds[0] === hitId;
      onSelectLayers([hitId], false);

      const now = Date.now();
      const isDoubleTap =
        !!lastTapRef.current &&
        lastTapRef.current.id === hitLayer.id &&
        now - lastTapRef.current.time < 320;

      if (hitLayer.type === 'text' && isDoubleTap) {
        clearLongPress();
        lastTapRef.current = null;
        if (onTextDoubleTap) {
          onTextDoubleTap(hitLayer.id);
        } else {
          setEditingTextId(hitLayer.id);
        }
        return;
      }

      if (hitLayer.type === 'shape' && isDoubleTap && onShapeDoubleTap) {
        clearLongPress();
        lastTapRef.current = null;
        onShapeDoubleTap(hitLayer.id);
        return;
      }

      let hitFrameCell: { frameId: string; cellId: string; hasPhoto: boolean } | null = null;
      if (hitLayer.type === 'frame') {
        const frame = hitLayer as FrameLayer;
        const cx = frame.x + frame.width / 2;
        const cy = frame.y + frame.height / 2;
        const rad = (-frame.rotation * Math.PI) / 180;
        const dx = docPt.x - cx;
        const dy = docPt.y - cy;
        let lx = dx * Math.cos(rad) - dy * Math.sin(rad) + frame.width / 2;
        let ly = dx * Math.sin(rad) + dy * Math.cos(rad) + frame.height / 2;
        if (frame.flipX) lx = frame.width - lx;
        if (frame.flipY) ly = frame.height - ly;
        for (const cell of frame.cells) {
          const rect = computeFrameCellRect(frame, cell);
          if (lx >= rect.x && lx <= rect.x + rect.w && ly >= rect.y && ly <= rect.y + rect.h) {
            hitFrameCell = { frameId: frame.id, cellId: cell.id, hasPhoto: !!cell.srcDataUrl };
            break;
          }
        }
        if (isDoubleTap && hitFrameCell && onFrameCellDoubleTap) {
          clearLongPress();
          lastTapRef.current = null;
          onFrameCellDoubleTap(hitFrameCell.frameId, hitFrameCell.cellId);
          return;
        }
      }

      lastTapRef.current = { id: hitLayer.id, time: now };

      modeRef.current = {
        kind: 'drag',
        items: [{ id: hitLayer.id, origX: hitLayer.x, origY: hitLayer.y }],
        origBounds: { x: hitLayer.x, y: hitLayer.y, width: hitLayer.width, height: hitLayer.height },
        startDocX: docPt.x,
        startDocY: docPt.y,
        moved: false,
        hitEmptyFrameCell:
          wasAlreadySelected && hitFrameCell && !hitFrameCell.hasPhoto
            ? { frameId: hitFrameCell.frameId, cellId: hitFrameCell.cellId }
            : undefined,
      };
    } else {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

      // Shift+drag on desktop immediately opens a marquee selection box
      if (e.shiftKey) {
        const baseIds = [...selectedLayerIds];
        modeRef.current = {
          kind: 'marquee',
          startDocX: docPt.x,
          startDocY: docPt.y,
          curDocX: docPt.x,
          curDocY: docPt.y,
          additive: true,
          baseIds,
          lastMatchedKey: baseIds.join(','),
          dragged: false,
        };
        setMarqueeBox({
          x: docPt.x,
          y: docPt.y,
          width: 0,
          height: 0,
          waitingDrag: false,
        });
        return;
      }

      const prevIds = [...selectedLayerIds];
      const capturedClientX = e.clientX;
      const capturedClientY = e.clientY;
      const capturedLocked = hitLockedLayer;

      // Touch-hold on empty canvas (or locked layer) opens Canva-style context menu
      longPressDownRef.current = {
        clientX: capturedClientX,
        clientY: capturedClientY,
        layerId: capturedLocked?.id,
        prevIds,
      };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressDownRef.current = null;
        longPressTriggeredRef.current = true;
        modeRef.current = { kind: 'idle' };
        try {
          navigator.vibrate?.(18);
        } catch {
          // ignore unsupported vibration
        }
        openContextMenuAt(capturedClientX, capturedClientY, capturedLocked);
      }, 380);

      if (canvasRotationEnabledRef.current) {
        const rect = containerRef.current?.getBoundingClientRect();
        const centerScreenX = rect
          ? rect.left + rect.width / 2 + zoomPanRef.current.pan.x
          : e.clientX;
        const centerScreenY = rect
          ? rect.top + rect.height / 2 + zoomPanRef.current.pan.y
          : e.clientY;
        const dx = e.clientX - centerScreenX;
        const dy = e.clientY - centerScreenY;
        modeRef.current = {
          kind: 'canvas-rotate',
          startX: e.clientX,
          startY: e.clientY,
          centerScreenX,
          centerScreenY,
          prevAngle: Math.atan2(dy, dx),
          accumAngleRad: 0,
          startRadius: Math.hypot(dx, dy),
          origRotation: zoomPanRef.current.rotation,
          moved: false,
        };
      } else {
        modeRef.current = {
          kind: 'pan',
          startX: e.clientX,
          startY: e.clientY,
          origPanX: zoomPanRef.current.pan.x,
          origPanY: zoomPanRef.current.pan.y,
          moved: false,
        };
      }
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Cancel tap-and-hold if finger moves > 8px
    if (longPressDownRef.current) {
      const dist = Math.hypot(
        e.clientX - longPressDownRef.current.clientX,
        e.clientY - longPressDownRef.current.clientY
      );
      if (dist > 8) {
        clearLongPress();
      }
    }

    const mode = modeRef.current;
    if (mode.kind === 'idle') return;

    if (mode.kind === 'eyedropper-loupe') {
      mode.hex = readEyedropperLoupeAt(e.clientX, e.clientY);
      return;
    }

    if (mode.kind === 'pinch' && pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = mode.startZoom * (dist / mode.startDist);
      let nextRotDeg = mode.origRotation;

      if (canvasRotationEnabledRef.current) {
        const curAngle = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
        mode.accumAngleRad += shortestAngleDeltaRad(curAngle, mode.prevAngle);
        mode.prevAngle = curAngle;
        const accumDeg = (mode.accumAngleRad * 180) / Math.PI;
        if (Math.abs(mode.origRotation) < 0.1 && Math.abs(accumDeg) < 2.5) {
          nextRotDeg = 0;
        } else {
          nextRotDeg = snapCanvasAngleDeg(
            mode.origRotation + accumDeg,
            snapEnabled && !e.altKey
          );
          if (Math.abs(nextRotDeg) >= 0.5) {
            setIsRotatingCanvas(true);
          }
        }
      }

      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        const startRelX = mode.startMidX - rect.left - rect.width / 2;
        const startRelY = mode.startMidY - rect.top - rect.height / 2;
        const curRelX = midX - rect.left - rect.width / 2;
        const curRelY = midY - rect.top - rect.height / 2;
        applyAnchoredViewTransform(
          nextZoom,
          nextRotDeg,
          startRelX,
          startRelY,
          curRelX,
          curRelY,
          mode.startZoom,
          mode.origPanX,
          mode.origPanY,
          mode.origRotation
        );
      } else {
        const clamped = Math.max(0.08, Math.min(5.0, nextZoom));
        setZoom(clamped);
        setCanvasRotation(nextRotDeg);
      }
      return;
    }

    if (mode.kind === 'canvas-rotate') {
      const dxStart = e.clientX - mode.startX;
      const dyStart = e.clientY - mode.startY;
      if (!mode.moved && Math.hypot(dxStart, dyStart) > 4) {
        mode.moved = true;
      }
      if (!mode.moved) return;
      let deltaDeg: number;
      if (mode.startRadius >= 24) {
        const curAngle = Math.atan2(
          e.clientY - mode.centerScreenY,
          e.clientX - mode.centerScreenX
        );
        mode.accumAngleRad += shortestAngleDeltaRad(curAngle, mode.prevAngle);
        mode.prevAngle = curAngle;
        deltaDeg = (mode.accumAngleRad * 180) / Math.PI;
      } else {
        deltaDeg = dxStart * 0.4;
      }
      const nextDeg = snapCanvasAngleDeg(
        mode.origRotation + deltaDeg,
        snapEnabled && !e.altKey
      );
      zoomPanRef.current.rotation = nextDeg;
      setCanvasRotation(nextDeg);
      setIsRotatingCanvas(true);
      return;
    }

    if (mode.kind === 'pan') {
      const dx = e.clientX - mode.startX;
      const dy = e.clientY - mode.startY;
      if (!mode.moved && Math.hypot(dx, dy) > 4) {
        mode.moved = true;
      }
      setPan({
        x: mode.origPanX + dx,
        y: mode.origPanY + dy,
      });
      return;
    }

    const docPt = clientToDoc(e.clientX, e.clientY);

    if (mode.kind === 'expert-ruler-center') {
      onUpdateExpertRuler?.({
        centerX: Math.max(0.05, Math.min(0.95, docPt.x / Math.max(1, doc.width))),
        centerY: Math.max(0.05, Math.min(0.95, docPt.y / Math.max(1, doc.height))),
      });
      return;
    }

    if (mode.kind === 'expert-clone-source') {
      setCloneSourceDoc({
        x: mode.origX + (docPt.x - mode.startDocX),
        y: mode.origY + (docPt.y - mode.startDocY),
      });
      return;
    }

    if (mode.kind === 'expert-perspective-corner') {
      const dx = docPt.x - mode.startDocX;
      const dy = docPt.y - mode.startDocY;
      const nextOffsets: PerspectiveCornerOffsets = {
        ...mode.origOffsets,
        [mode.corner]: {
          dx: Math.round(mode.origOffsets[mode.corner].dx + dx),
          dy: Math.round(mode.origOffsets[mode.corner].dy + dy),
        },
      };
      const firstCommit = !mode.moved;
      mode.moved = true;
      onUpdateLayer(
        mode.layerId,
        { perspectiveOffsets: nextOffsets } as Partial<RasterLayer>,
        firstCommit
      );
      return;
    }

    if (mode.kind === 'expert-gradient') {
      mode.curDoc = docPt;
      setExpertPreviewShape({
        kind: 'gradient',
        x1: mode.startDoc.x,
        y1: mode.startDoc.y,
        x2: docPt.x,
        y2: docPt.y,
      });
      return;
    }

    if (mode.kind === 'expert-select') {
      mode.curDoc = docPt;
      if (mode.tool === 'lasso-free') {
        const last = mode.points[mode.points.length - 1];
        if (!last || Math.hypot(docPt.x - last.x, docPt.y - last.y) >= 3) {
          mode.points.push(docPt);
        }
        setExpertPreviewShape({ kind: 'lasso', points: [...mode.points] });
      } else {
        setExpertPreviewShape({
          kind: mode.tool === 'marquee-rect' ? 'rect' : 'ellipse',
          x: Math.min(mode.startDoc.x, docPt.x),
          y: Math.min(mode.startDoc.y, docPt.y),
          w: Math.abs(docPt.x - mode.startDoc.x),
          h: Math.abs(docPt.y - mode.startDoc.y),
        });
      }
      return;
    }

    if (mode.kind === 'expert-liquify' && expertBrush) {
      const sess = liquifySessionRef.current;
      if (!sess) return;
      const fromLoc = docPointToLayerLocal(mode.lastDoc.x, mode.lastDoc.y, mode.targetLayer);
      const toLoc = docPointToLayerLocal(docPt.x, docPt.y, mode.targetLayer);
      strokeLiquifyField(
        sess.field,
        fromLoc.x,
        fromLoc.y,
        toLoc.x,
        toLoc.y,
        expertBrush.liquifyMode,
        expertBrush.size / 2,
        expertBrush.liquifyStrength,
        pixelSelection ?? null,
        mode.targetLayer
      );
      const becameDirty = !sess.dirty;
      sess.dirty = true;
      mode.lastDoc = docPt;
      pendingBrushCursorRef.current = docPt;
      pendingLiquifyFlushRef.current = true;
      if (becameDirty) {
        setLiquifySession({ ...sess });
      }
      if (strokeUiRafRef.current === null) {
        strokeUiRafRef.current = window.requestAnimationFrame(() => {
          strokeUiRafRef.current = null;
          if (pendingLiquifyFlushRef.current) {
            pendingLiquifyFlushRef.current = false;
            const cur = liquifySessionRef.current;
            if (cur) {
              renderLiquifiedCanvas(cur.sourceCanvas, cur.bufferCanvas, cur.field);
              if (cur.bleedMode) {
                const ov = strokeOverlayRef.current;
                const octx = ov?.getContext('2d');
                if (ov && octx) {
                  octx.clearRect(0, 0, ov.width, ov.height);
                  octx.drawImage(cur.bufferCanvas, 0, 0);
                }
              }
            }
          }
          if (pendingBrushCursorRef.current) {
            setBrushCursorDoc(pendingBrushCursorRef.current);
          }
          if (!liquifySessionRef.current?.bleedMode || becameDirty) {
            setRenderTick((t) => t + 1);
          }
        });
      }
      return;
    }

    if (mode.kind === 'expert-stroke' && expertBrush) {
      const rulerCfg = expertRuler ?? {
        kind: 'none',
        centerX: 0.5,
        centerY: 0.5,
        angleDeg: 0,
        radialCount: 6,
        radialMirror: true,
        guideRadius: 260,
      };
      const smoothed = applyStrokeStabilizer(docPt, mode.lastSmoothedDoc, expertBrush.stabilizer);
      const nextPt = constrainPointToRuler(smoothed, mode.anchorDoc, rulerCfg, doc.width, doc.height);
      const prevPt = mode.lastSmoothedDoc;
      pendingBrushCursorRef.current = nextPt;

      if (mode.tool === 'quick-mask') {
        if (pixelSelection) {
          const nextSel = paintSelectionStroke(
            pixelSelection,
            prevPt,
            nextPt,
            expertBrush.size / 2,
            expertBrush.hardness,
            Boolean(expertBrush.quickMaskErase)
          );
          onChangePixelSelection?.(nextSel);
        }
        setBrushCursorDoc(nextPt);
        mode.lastSmoothedDoc = nextPt;
        mode.stepsDrawn++;
        return;
      }

      if (!mode.targetLayer || !mode.bufferCanvas) return;
      const symPrev = expandPointWithSymmetry(prevPt, rulerCfg, doc.width, doc.height);
      const symNext = expandPointWithSymmetry(nextPt, rulerCfg, doc.width, doc.height);
      const alphaLocked = !mode.bleedMode && mode.targetLayer.alphaLock;

      for (let i = 0; i < symNext.length; i++) {
        const l0 = docPointToLayerLocal(symPrev[i]?.x ?? prevPt.x, symPrev[i]?.y ?? prevPt.y, mode.targetLayer);
        const l1 = docPointToLayerLocal(symNext[i].x, symNext[i].y, mode.targetLayer);
        if (mode.tool === 'brush' || mode.tool === 'eraser') {
          const bleedOn =
            mode.tool === 'eraser'
              ? Boolean(expertBrush.eraserBleedLayers)
              : Boolean(expertBrush.brushBleedLayers);
          paintPixelBrushSegment(mode.bufferCanvas, mode.targetLayer, l0, l1, expertBrush, {
            erase: mode.tool === 'eraser',
            maskMode: mode.isMask,
            alphaLock: alphaLocked,
            selection: pixelSelection ?? null,
            session: mode.brushSession,
            branchIndex: i,
            bleedOtherLayers: bleedOn,
            sampleCanvas: mode.sampleCanvas ?? null,
          });
        } else if (mode.tool === 'smudge') {
          smudgeRasterSegment(
            mode.bufferCanvas,
            mode.targetLayer,
            l0,
            l1,
            expertBrush.size,
            expertBrush.smudgeStrength,
            alphaLocked,
            pixelSelection ?? null,
            mode.smudgeSession,
            i,
            mode.sampleCanvas ?? null
          );
        } else if (mode.tool === 'blur') {
          blurRasterSegment(
            mode.bufferCanvas,
            mode.targetLayer,
            l0,
            l1,
            expertBrush.size,
            expertBrush.blurStrength,
            alphaLocked,
            pixelSelection ?? null,
            mode.sampleCanvas ?? null
          );
        } else if ((mode.tool === 'clone' || mode.tool === 'heal') && mode.sampleCanvas) {
          cloneOrHealSegment(
            mode.bufferCanvas,
            mode.sampleCanvas,
            mode.targetLayer,
            l0,
            l1,
            mode.cloneOffset,
            expertBrush.size,
            expertBrush.opacity,
            expertBrush.hardness,
            mode.tool === 'heal',
            alphaLocked,
            pixelSelection ?? null
          );
        }
      }

      if ((mode.tool === 'clone' || mode.tool === 'heal') && expertBrush.cloneAligned) {
        setCloneSourceDoc({
          x: nextPt.x + mode.cloneOffset.dx,
          y: nextPt.y + mode.cloneOffset.dy,
        });
      }

      mode.lastSmoothedDoc = nextPt;
      mode.stepsDrawn++;
      if (strokeUiRafRef.current === null) {
        strokeUiRafRef.current = window.requestAnimationFrame(() => {
          strokeUiRafRef.current = null;
          if (pendingBrushCursorRef.current) {
            setBrushCursorDoc(pendingBrushCursorRef.current);
          }
          const curMode = modeRef.current;
          if (curMode.kind === 'expert-stroke' && curMode.bleedMode && curMode.bufferCanvas) {
            const ov = strokeOverlayRef.current;
            const octx = ov?.getContext('2d');
            if (ov && octx) {
              octx.clearRect(0, 0, ov.width, ov.height);
              octx.drawImage(curMode.bufferCanvas, 0, 0);
            }
          } else {
            setRenderTick((t) => t + 1);
          }
        });
      }
      return;
    }

    if (mode.kind === 'marquee') {
      mode.curDocX = docPt.x;
      mode.curDocY = docPt.y;
      const bx = Math.min(mode.startDocX, docPt.x);
      const by = Math.min(mode.startDocY, docPt.y);
      const bw = Math.abs(docPt.x - mode.startDocX);
      const bh = Math.abs(docPt.y - mode.startDocY);
      if (!mode.dragged && Math.hypot(bw * zoom, bh * zoom) > 4) {
        mode.dragged = true;
      }
      setMarqueeBox({
        x: bx,
        y: by,
        width: bw,
        height: bh,
        waitingDrag: !mode.dragged,
      });
      if (mode.dragged) {
        const nextIds = getLayersInMarquee(bx, by, bw, bh, mode.baseIds, mode.additive);
        const key = nextIds.join(',');
        if (key !== mode.lastMatchedKey) {
          mode.lastMatchedKey = key;
          onSelectLayers(nextIds, nextIds.length >= 2 || mode.additive);
        }
      }
      return;
    }

    if (mode.kind === 'draw') {
      mode.points.push(docPt);
      if (drawOverlayRafRef.current === null) {
        drawOverlayRafRef.current = window.requestAnimationFrame(() => {
          drawOverlayRafRef.current = null;
          const activeMode = modeRef.current;
          if (activeMode.kind !== 'draw') return;
          const ov = strokeOverlayRef.current;
          const ctx = ov?.getContext('2d');
          if (ov && ctx) {
            ctx.clearRect(0, 0, ov.width, ov.height);
            renderBrushStroke(ctx, {
              id: 'live',
              points: activeMode.points,
              color: drawSettings.color,
              size: drawSettings.size,
              opacity: drawSettings.opacity,
              brushKind: drawSettings.brushKind,
              customConfig: drawSettings.customConfig,
            });
          }
        });
      }
      return;
    }

    if (mode.kind === 'guide-drag') {
      if (onUpdateGuides) {
        const nextPos = Math.round(mode.axis === 'x' ? docPt.x : docPt.y);
        const firstCommit = !mode.moved;
        mode.moved = true;
        const nextGuides = (doc.guides ?? []).map((g) =>
          g.id === mode.guideId ? { ...g, pos: nextPos } : g
        );
        onUpdateGuides(nextGuides, firstCommit);
      }
      return;
    }

    if (mode.kind === 'drag') {
      const rawDx = docPt.x - mode.startDocX;
      const rawDy = docPt.y - mode.startDocY;
      if (!mode.moved && Math.hypot(rawDx * zoom, rawDy * zoom) <= 4) {
        return;
      }
      const isFirstCommit = !mode.moved;
      mode.moved = true;

      const rawBounds: BoundsRect = {
        x: mode.origBounds.x + rawDx,
        y: mode.origBounds.y + rawDy,
        width: mode.origBounds.width,
        height: mode.origBounds.height,
      };
      const draggedIds = new Set(mode.items.map((it) => it.id));
      const threshold = 9 / Math.max(0.1, zoom);
      const snapCtx = collectSnapContext(doc, draggedIds, gridMode);
      const snapRes = computeDragSnap(rawBounds, snapCtx, threshold, snapEnabled && !e.altKey);

      const snappedDx = Math.round(snapRes.x - mode.origBounds.x);
      const snappedDy = Math.round(snapRes.y - mode.origBounds.y);
      setSnapGuides(snapRes.visual);

      onUpdateLayers(
        mode.items.map((it) => ({
          id: it.id,
          patch: { x: Math.round(it.origX + snappedDx), y: Math.round(it.origY + snappedDy) },
        })),
        isFirstCommit
      );
      return;
    }

    if (mode.kind === 'resize') {
      const dx = docPt.x - mode.startDocX;
      const dy = docPt.y - mode.startDocY;
      const threshold = 9 / Math.max(0.1, zoom);
      const canSnap = snapEnabled && !e.altKey;
      const axisAligned = Math.abs(mode.origRotation % 360) < 0.5;
      const snapCtx = collectSnapContext(doc, new Set([mode.layerId]), gridMode);
      const origRect: BoundsRect = {
        x: mode.origX,
        y: mode.origY,
        width: mode.origW,
        height: mode.origH,
      };

      let newX: number;
      let newY: number;
      let newW: number;
      let newH: number;
      let visualState: SnapVisualState;

      const isFlatText =
        mode.layerType === 'text' &&
        !!mode.origTextLayer &&
        (mode.origTextLayer.curveAngle ?? 0) === 0;

      if (isFlatText && mode.origTextLayer) {
        const rad = (mode.origRotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const isCorner = mode.handle.length === 2;
        const minW = 48;

        if (isCorner) {
          const ldx = dx * cos + dy * sin;
          const ldy = -dx * sin + dy * cos;
          let targetW = mode.origW;
          let targetH = mode.origH;
          if (mode.handle.includes('e')) targetW = mode.origW + ldx;
          else if (mode.handle.includes('w')) targetW = mode.origW - ldx;
          if (mode.handle.includes('s')) targetH = mode.origH + ldy;
          else if (mode.handle.includes('n')) targetH = mode.origH - ldy;

          const minScale = minW / Math.max(1, mode.origW);
          const sxRatio = targetW / Math.max(1, mode.origW);
          const syRatio = targetH / Math.max(1, mode.origH);
          const dominantScale = Math.abs(ldx) >= Math.abs(ldy) ? sxRatio : syRatio;
          const clampedScale = Math.max(minScale, dominantScale);
          newW = Math.max(minW, mode.origW * clampedScale);
          const nextFontSize = Math.max(10, Math.round(mode.origTextLayer.fontSize * (newW / Math.max(1, mode.origW))));
          newH = measureTextLayerHeight({
            ...mode.origTextLayer,
            width: Math.round(newW),
            fontSize: nextFontSize,
          });
          const dw = newW - mode.origW;
          const dh = newH - mode.origH;
          const dcxLocal = mode.handle.includes('e') ? dw / 2 : -dw / 2;
          const dcyLocal = mode.handle.includes('s') ? dh / 2 : -dh / 2;
          const newCx = mode.origX + mode.origW / 2 + dcxLocal * cos - dcyLocal * sin;
          const newCy = mode.origY + mode.origH / 2 + dcxLocal * sin + dcyLocal * cos;
          newX = newCx - newW / 2;
          newY = newCy - newH / 2;
          visualState = EMPTY_SNAP_VISUAL_STATE;

          const roundedBox: BoundsRect = {
            x: Math.round(newX),
            y: Math.round(newY),
            width: Math.round(newW),
            height: Math.round(newH),
          };
          setSnapGuides({ ...visualState, resizeBox: roundedBox });
          const isFirstCommit = !mode.moved;
          mode.moved = true;
          onUpdateLayer(
            mode.layerId,
            { ...roundedBox, fontSize: nextFontSize } as Partial<TextLayer>,
            isFirstCommit
          );
          return;
        }

        // Width-only edge handles (e / w): reflow lines and refit height keeping local top edge stationary
        if (axisAligned) {
          const res = computeSingleResizeSnap(
            origRect,
            mode.handle,
            dx,
            dy,
            minW,
            snapCtx,
            threshold,
            canSnap,
            true
          );
          newW = Math.max(minW, res.width);
          newX = res.x;
          newH = measureTextLayerHeight({
            ...mode.origTextLayer,
            width: Math.round(newW),
          });
          newY = mode.origY;
          visualState = res.visual;
        } else {
          const ldx = dx * cos + dy * sin;
          const targetW = mode.handle.includes('e') ? mode.origW + ldx : mode.origW - ldx;
          newW = Math.max(minW, targetW);
          newH = measureTextLayerHeight({
            ...mode.origTextLayer,
            width: Math.round(newW),
          });
          const dw = newW - mode.origW;
          const dh = newH - mode.origH;
          const dcxLocal = mode.handle.includes('e') ? dw / 2 : mode.handle.includes('w') ? -dw / 2 : 0;
          const dcyLocal = dh / 2;
          const newCx = mode.origX + mode.origW / 2 + dcxLocal * cos - dcyLocal * sin;
          const newCy = mode.origY + mode.origH / 2 + dcxLocal * sin + dcyLocal * cos;
          newX = newCx - newW / 2;
          newY = newCy - newH / 2;
          visualState = EMPTY_SNAP_VISUAL_STATE;
        }

        const roundedBox: BoundsRect = {
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        };
        setSnapGuides({ ...visualState, resizeBox: roundedBox });
        const isFirstCommit = !mode.moved;
        mode.moved = true;
        onUpdateLayer(mode.layerId, roundedBox, isFirstCommit);
        return;
      }

      if (axisAligned) {
        const res = mode.preserveAspect
          ? computeProportionalCornerSnap(
              origRect,
              mode.handle,
              dx,
              dy,
              24,
              snapCtx,
              threshold,
              canSnap,
              true
            )
          : computeSingleResizeSnap(
              origRect,
              mode.handle,
              dx,
              dy,
              24,
              snapCtx,
              threshold,
              canSnap,
              true
            );
        newX = res.x;
        newY = res.y;
        newW = res.width;
        newH = res.height;
        visualState = res.visual;
      } else {
        // Exact rotated-space resize keeping the opposite edge/corner stationary in world space
        const rad = (mode.origRotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const ldx = dx * cos + dy * sin;
        const ldy = -dx * sin + dy * cos;
        const minSize = 24;

        let targetW = mode.origW;
        let targetH = mode.origH;
        if (mode.handle.includes('e')) targetW = mode.origW + ldx;
        else if (mode.handle.includes('w')) targetW = mode.origW - ldx;

        if (mode.handle.includes('s')) targetH = mode.origH + ldy;
        else if (mode.handle.includes('n')) targetH = mode.origH - ldy;

        if (mode.preserveAspect) {
          const minScale = Math.max(minSize / Math.max(1, mode.origW), minSize / Math.max(1, mode.origH));
          const sxRatio = targetW / Math.max(1, mode.origW);
          const syRatio = targetH / Math.max(1, mode.origH);
          const dominantScale = Math.abs(ldx) >= Math.abs(ldy) ? sxRatio : syRatio;
          const clampedScale = Math.max(minScale, dominantScale);
          newW = mode.origW * clampedScale;
          newH = mode.origH * clampedScale;
        } else {
          newW = Math.max(minSize, targetW);
          newH = Math.max(minSize, targetH);
        }

        const dw = newW - mode.origW;
        const dh = newH - mode.origH;
        const dcxLocal = mode.handle.includes('e') ? dw / 2 : mode.handle.includes('w') ? -dw / 2 : 0;
        const dcyLocal = mode.handle.includes('s') ? dh / 2 : mode.handle.includes('n') ? -dh / 2 : 0;

        const dcxWorld = dcxLocal * cos - dcyLocal * sin;
        const dcyWorld = dcxLocal * sin + dcyLocal * cos;
        const newCx = mode.origX + mode.origW / 2 + dcxWorld;
        const newCy = mode.origY + mode.origH / 2 + dcyWorld;
        newX = newCx - newW / 2;
        newY = newCy - newH / 2;
        visualState = EMPTY_SNAP_VISUAL_STATE;
      }

      const roundedBox: BoundsRect = {
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newW),
        height: Math.round(newH),
      };
      setSnapGuides({ ...visualState, resizeBox: roundedBox });

      const patch: Partial<LayerItem> = roundedBox;
      if (mode.origFontSize && mode.handle.length === 2) {
        const scale = newW / Math.max(1, mode.origW);
        (patch as Partial<TextLayer>).fontSize = Math.max(
          10,
          Math.round(mode.origFontSize * scale)
        );
      }
      if (mode.layerType === 'group' && mode.origChildren) {
        const scaleX = newW / Math.max(1, mode.origW);
        const scaleY = newH / Math.max(1, mode.origH);
        (patch as Partial<GroupLayer>).children = scaleLayerChildren(
          mode.origChildren,
          scaleX,
          scaleY
        );
      }
      if (mode.layerType === 'brush' && mode.origStrokes) {
        const scaleX = roundedBox.width / Math.max(1, mode.origW);
        const scaleY = roundedBox.height / Math.max(1, mode.origH);
        const avgScale = (scaleX + scaleY) / 2;
        (patch as Partial<BrushLayer>).strokes = mode.origStrokes.map((st) => ({
          ...st,
          size: Math.max(1, Math.round(st.size * avgScale * 10) / 10),
          points: st.points.map((pt) => ({
            x: pt.x * scaleX,
            y: pt.y * scaleY,
          })),
        }));
      }
      const isFirstCommit = !mode.moved;
      mode.moved = true;
      onUpdateLayer(mode.layerId, patch, isFirstCommit);
      return;
    }

    if (mode.kind === 'multi-resize') {
      const dx = docPt.x - mode.startDocX;
      const dy = docPt.y - mode.startDocY;
      const ob = mode.origBounds;
      const threshold = 9 / Math.max(0.1, zoom);
      const excludeIds = new Set(mode.origItems.map((it) => it.id));
      const snapCtx = collectSnapContext(doc, excludeIds, gridMode);

      const isCorner = mode.handle.length === 2;
      const res = isCorner
        ? computeProportionalCornerSnap(
            ob,
            mode.handle,
            dx,
            dy,
            32,
            snapCtx,
            threshold,
            snapEnabled && !e.altKey,
            true
          )
        : computeSingleResizeSnap(
            ob,
            mode.handle,
            dx,
            dy,
            32,
            snapCtx,
            threshold,
            snapEnabled && !e.altKey,
            true
          );
      const newX = res.x;
      const newY = res.y;
      const newW = res.width;
      const newH = res.height;

      setSnapGuides({
        ...res.visual,
        resizeBox: {
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        },
      });

      const scaleX = newW / Math.max(1, ob.width);
      const scaleY = newH / Math.max(1, ob.height);
      const avgScale = (scaleX + scaleY) / 2;

      const updates: LayerPatchItem[] = mode.origItems.map((orig) => {
        const relX = orig.x - ob.x;
        const relY = orig.y - ob.y;
        const patchW = Math.max(12, Math.round(orig.width * scaleX));
        const patchH = Math.max(12, Math.round(orig.height * scaleY));
        const patch: Partial<LayerItem> = {
          x: Math.round(newX + relX * scaleX),
          y: Math.round(newY + relY * scaleY),
          width: patchW,
          height: patchH,
        };
        if (orig.type === 'text') {
          const scaleForFont = isCorner
            ? avgScale
            : mode.handle === 'n' || mode.handle === 's'
            ? scaleY
            : 1;
          const nextFontSize = Math.max(8, Math.round(orig.fontSize * scaleForFont));
          (patch as Partial<TextLayer>).fontSize = nextFontSize;
          if ((orig.curveAngle ?? 0) === 0) {
            patch.height = measureTextLayerHeight({
              ...orig,
              width: patchW,
              fontSize: nextFontSize,
            });
          }
        } else if (orig.type === 'brush') {
          const origBrush = orig as BrushLayer;
          const bScaleX = patchW / Math.max(1, origBrush.width);
          const bScaleY = patchH / Math.max(1, origBrush.height);
          const bAvg = (bScaleX + bScaleY) / 2;
          (patch as Partial<BrushLayer>).strokes = origBrush.strokes.map((st) => ({
            ...st,
            size: Math.max(1, Math.round(st.size * bAvg * 10) / 10),
            points: st.points.map((pt) => ({
              x: pt.x * bScaleX,
              y: pt.y * bScaleY,
            })),
          }));
        } else if (orig.type === 'group') {
          (patch as Partial<GroupLayer>).children = scaleLayerChildren(orig.children, scaleX, scaleY);
        }
        return { id: orig.id, patch };
      });

      const isFirstCommit = !mode.moved;
      mode.moved = true;
      onUpdateLayers(updates, isFirstCommit);
      return;
    }

    if (mode.kind === 'rotate') {
      const angle = Math.atan2(docPt.y - mode.centerY, docPt.x - mode.centerX);
      let deg = mode.origRotation + ((angle - mode.startAngle) * 180) / Math.PI;
      if (snapEnabled && !e.altKey) {
        for (const snap of [-180, -90, 0, 90, 180, 270, 360]) {
          if (Math.abs(deg - snap) < 4) deg = snap;
        }
      }
      const isFirstCommit = !mode.moved;
      mode.moved = true;
      onUpdateLayer(mode.layerId, { rotation: Math.round(deg) }, isFirstCommit);
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPress();
    pointersRef.current.delete(e.pointerId);
    const mode = modeRef.current;
    modeRef.current = { kind: 'idle' };
    setSnapGuides(EMPTY_SNAP_VISUAL_STATE);
    setMarqueeBox(null);
    setIsRotatingCanvas(false);
    setBrushCursorDoc(null);

    if (mode.kind === 'eyedropper-loupe') {
      setEyedropperLoupe(null);
      if (mode.source === 'design') {
        onPickEyedropperColor(mode.hex);
      } else {
        onPickExpertColor?.(mode.hex);
      }
      return;
    }

    if (mode.kind === 'expert-ruler-center' || mode.kind === 'expert-clone-source' || mode.kind === 'expert-perspective-corner') {
      return;
    }

    if (mode.kind === 'expert-gradient' && expertBrush) {
      setExpertPreviewShape(null);
      if (Math.hypot(mode.curDoc.x - mode.startDoc.x, mode.curDoc.y - mode.startDoc.y) < 3) {
        if (!mode.bleedMode) {
          onAbortEmptyExpertTarget?.(mode.targetLayer.id);
        }
        return;
      }
      const l0 = docPointToLayerLocal(mode.startDoc.x, mode.startDoc.y, mode.targetLayer);
      const l1 = docPointToLayerLocal(mode.curDoc.x, mode.curDoc.y, mode.targetLayer);
      const gradSampleCanvas = expertBrush.gradientBleedLayers
        ? buildLayersCompositeCanvas({
            includeBackground: false,
            excludeLayerId: mode.bleedMode ? undefined : mode.targetLayer.id,
          })
        : null;
      applyInteractiveGradientToBuffer(
        mode.bufferCanvas,
        mode.targetLayer,
        l0,
        l1,
        expertBrush.color,
        expertBrush.secondaryColor,
        expertBrush.gradientKind,
        expertBrush.opacity,
        !mode.bleedMode && mode.targetLayer.alphaLock,
        pixelSelection ?? null,
        Boolean(expertBrush.gradientFadeToTransparent),
        gradSampleCanvas,
        expertBrush.bleedMix ?? 55
      );
      if (mode.bleedMode) {
        const cropped = cropCanvasToNonTransparentBounds(mode.bufferCanvas, 1);
        if (cropped) {
          onCommitExpertBleedLayer?.({
            tool: 'gradient',
            x: cropped.x,
            y: cropped.y,
            width: cropped.width,
            height: cropped.height,
            dataUrl: cropped.dataUrl,
            canvas: cropped.canvas,
          });
        }
      } else {
        setRenderTick((t) => t + 1);
        onCommitExpertBuffer?.(
          mode.targetLayer.id,
          false,
          mode.bufferCanvas.toDataURL('image/png')
        );
      }
      return;
    }

    if (mode.kind === 'expert-select' && expertBrush) {
      setExpertPreviewShape(null);
      const baseSel = pixelSelection ?? createEmptySelection(doc.width, doc.height);
      if (mode.tool === 'lasso-free') {
        if (mode.points.length >= 3) {
          const nextSel = applyShapeSelection(
            baseSel,
            'lasso',
            mode.points,
            expertBrush.selectionMode,
            expertBrush.selectionFeather
          );
          onChangePixelSelection?.(nextSel);
        }
      } else {
        const bx = Math.min(mode.startDoc.x, mode.curDoc.x);
        const by = Math.min(mode.startDoc.y, mode.curDoc.y);
        const bw = Math.abs(mode.curDoc.x - mode.startDoc.x);
        const bh = Math.abs(mode.curDoc.y - mode.startDoc.y);
        if (bw >= 3 && bh >= 3) {
          const nextSel = applyShapeSelection(
            baseSel,
            mode.tool === 'marquee-rect' ? 'rect' : 'ellipse',
            { x: bx, y: by, w: bw, h: bh },
            expertBrush.selectionMode,
            expertBrush.selectionFeather
          );
          onChangePixelSelection?.(nextSel);
        }
      }
      return;
    }

    if (strokeUiRafRef.current !== null) {
      window.cancelAnimationFrame(strokeUiRafRef.current);
      strokeUiRafRef.current = null;
    }
    pendingBrushCursorRef.current = null;

    if (mode.kind === 'expert-liquify') {
      if (pendingLiquifyFlushRef.current) {
        pendingLiquifyFlushRef.current = false;
        const cur = liquifySessionRef.current;
        if (cur) {
          renderLiquifiedCanvas(cur.sourceCanvas, cur.bufferCanvas, cur.field);
          if (cur.bleedMode) {
            const ov = strokeOverlayRef.current;
            const octx = ov?.getContext('2d');
            if (ov && octx) {
              octx.clearRect(0, 0, ov.width, ov.height);
              octx.drawImage(cur.bufferCanvas, 0, 0);
            }
          } else {
            setRenderTick((t) => t + 1);
          }
        }
      }
      const curSess = liquifySessionRef.current;
      if (curSess && !curSess.bleedMode && !curSess.dirty) {
        onAbortEmptyExpertTarget?.(curSess.layerId);
      }
      return;
    }

    if (mode.kind === 'expert-stroke') {
      if (mode.bleedMode && mode.tool !== 'quick-mask' && mode.bufferCanvas) {
        const cropped =
          mode.stepsDrawn > 0 ? cropCanvasToNonTransparentBounds(mode.bufferCanvas, 2) : null;
        bleedLivePreviewRef.current = null;
        pendingOverlayClearRef.current = true;
        if (cropped) {
          const committedId = onCommitExpertBleedLayer?.({
            tool: mode.tool,
            x: cropped.x,
            y: cropped.y,
            width: cropped.width,
            height: cropped.height,
            dataUrl: cropped.dataUrl,
            canvas: cropped.canvas,
            replaceLayerId: mode.replaceLayerId,
          });
          if (committedId) {
            bleedToolSessionRef.current = { tool: mode.tool, layerId: committedId };
          }
        }
        setRenderTick((t) => t + 1);
      } else if (mode.tool !== 'quick-mask' && mode.targetLayer && mode.bufferCanvas && mode.stepsDrawn > 0) {
        setRenderTick((t) => t + 1);
        onCommitExpertBuffer?.(
          mode.targetLayer.id,
          mode.isMask,
          mode.bufferCanvas.toDataURL('image/png')
        );
      } else if (!mode.bleedMode && mode.targetLayer && !mode.isMask && mode.stepsDrawn === 0) {
        onAbortEmptyExpertTarget?.(mode.targetLayer.id);
      }
      return;
    }

    if (mode.kind === 'pinch') {
      if (canvasRotationEnabledRef.current) {
        const rot = zoomPanRef.current.rotation;
        lastCanvasRotationRef.current = rot;
        setLastCanvasRotation(rot);
      }
      return;
    }

    if (mode.kind === 'canvas-rotate') {
      if (!mode.moved) {
        onSelectLayers([], false);
      } else {
        const rot = zoomPanRef.current.rotation;
        lastCanvasRotationRef.current = rot;
        setLastCanvasRotation(rot);
      }
      return;
    }

    if (mode.kind === 'guide-drag') {
      if (onUpdateGuides) {
        const g = (doc.guides ?? []).find((item) => item.id === mode.guideId);
        if (g) {
          const maxBound = mode.axis === 'x' ? doc.width : doc.height;
          if (g.pos < 0 || g.pos > maxBound) {
            onUpdateGuides(
              (doc.guides ?? []).filter((item) => item.id !== mode.guideId),
              true
            );
          }
        }
      }
      return;
    }

    if (mode.kind === 'marquee') {
      if (mode.dragged) {
        const bx = Math.min(mode.startDocX, mode.curDocX);
        const by = Math.min(mode.startDocY, mode.curDocY);
        const bw = Math.abs(mode.curDocX - mode.startDocX);
        const bh = Math.abs(mode.curDocY - mode.startDocY);
        const finalIds = getLayersInMarquee(bx, by, bw, bh, mode.baseIds, mode.additive);
        onSelectLayers(finalIds, finalIds.length >= 2);
        if (finalIds.length >= 2) {
          onLongPressMultiSelect?.(finalIds.length);
        }
      } else if (!mode.additive) {
        onSelectLayers([], false);
      }
      return;
    }

    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    if (mode.kind === 'draw' && mode.points.length > 0) {
      if (drawOverlayRafRef.current !== null) {
        window.cancelAnimationFrame(drawOverlayRafRef.current);
        drawOverlayRafRef.current = null;
      }
      const ov = strokeOverlayRef.current;
      ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
      onCommitBrushStroke({
        id: `stroke-${Date.now()}`,
        points: mode.points,
        color: drawSettings.color,
        size: drawSettings.size,
        opacity: drawSettings.opacity,
        brushKind: drawSettings.brushKind,
        customConfig: drawSettings.customConfig,
      });
      return;
    }

    if (mode.kind === 'pan' && !mode.moved) {
      // Plain tap on empty canvas clears selection & exits multi-select mode
      onSelectLayers([], false);
      return;
    }

    if (mode.kind === 'drag' && !mode.moved) {
      if (mode.toggleOnTapId) {
        const nextIds = selectedLayerIds.filter((id) => id !== mode.toggleOnTapId);
        onSelectLayers(nextIds, nextIds.length > 0);
      } else if (mode.pendingSingleClickId) {
        onSelectLayers([mode.pendingSingleClickId], false);
      } else if (mode.hitEmptyFrameCell && onFrameCellDoubleTap) {
        onFrameCellDoubleTap(mode.hitEmptyFrameCell.frameId, mode.hitEmptyFrameCell.cellId);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const { zoom: curZ, pan: curP, rotation: curRot } = zoomPanRef.current;
      const rect = containerRef.current?.getBoundingClientRect();
      const rawFactor = Math.exp(-e.deltaY * 0.0025);
      const factor = Math.max(0.82, Math.min(1.22, rawFactor));
      const nextZ = curZ * factor;
      if (rect) {
        const relX = e.clientX - rect.left - rect.width / 2;
        const relY = e.clientY - rect.top - rect.height / 2;
        applyAnchoredViewTransform(
          nextZ,
          curRot,
          relX,
          relY,
          relX,
          relY,
          curZ,
          curP.x,
          curP.y,
          curRot
        );
      } else {
        setZoom(Math.max(0.08, Math.min(5.0, nextZ)));
      }
    } else if (canvasRotationEnabledRef.current && e.altKey) {
      e.preventDefault();
      const nextRot = snapCanvasAngleDeg(
        zoomPanRef.current.rotation - e.deltaY * 0.18,
        snapEnabled
      );
      zoomPanRef.current.rotation = nextRot;
      setCanvasRotation(nextRot);
      lastCanvasRotationRef.current = nextRot;
      setLastCanvasRotation(nextRot);
    } else {
      const nextPan = {
        x: zoomPanRef.current.pan.x - e.deltaX * 0.65,
        y: zoomPanRef.current.pan.y - e.deltaY * 0.65,
      };
      zoomPanRef.current.pan = nextPan;
      setPan(nextPan);
    }
  };

  const cycleGridMode = () => {
    const order: GridOverlayMode[] = ['none', 'thirds', 'grid4', 'grid8', 'safezone'];
    setGridMode((prev) => order[(order.indexOf(prev) + 1) % order.length]);
  };

  const gridLabel: Record<GridOverlayMode, string> = {
    none: 'Off',
    thirds: '3×3',
    grid4: '4×4',
    grid8: '8×8',
    safezone: 'Safe',
  };

  const invScale = 1 / Math.max(0.08, zoom);
  const singleSelectedLayer = selectedLayers.length === 1 ? selectedLayers[0] : null;
  const editingTextLayer =
    (doc.layers.find((l) => l.id === editingTextId && l.type === 'text') as TextLayer | undefined) ??
    null;

  const contextLayer = contextMenu?.layerId
    ? doc.layers.find((l) => l.id === contextMenu.layerId) ?? null
    : null;
  const contextLayerIndex = contextLayer
    ? doc.layers.findIndex((l) => l.id === contextLayer.id)
    : -1;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        if (drawSettings.active || eyedropperActive || editingTextId) return;
        clearLongPress();
        modeRef.current = { kind: 'idle' };
        const docPt = clientToDoc(e.clientX, e.clientY);
        let hit: LayerItem | null = null;
        for (let i = doc.layers.length - 1; i >= 0; i--) {
          const l = doc.layers[i];
          if (!l.visible) continue;
          if (pointInLayer(docPt.x, docPt.y, l)) {
            hit = l;
            break;
          }
        }
        openContextMenuAt(e.clientX, e.clientY, hit);
      }}
      onWheel={handleWheel}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) onDropFiles(e.dataTransfer.files);
      }}
      className={`relative flex-1 min-h-0 w-full overflow-hidden studio-dot-grid select-none touch-none flex items-center justify-center ${
        eyedropperActive || (studioMode === 'expert' && expertTool !== 'transform')
          ? 'cursor-crosshair'
          : drawSettings.active
          ? 'cursor-crosshair'
          : marqueeBox || marqueeArmed
          ? 'cursor-crosshair'
          : 'cursor-default'
      }`}
    >
      {/* Transformed Artboard Wrapper (shrink-0 prevents Flexbox from squishing dimensions on phones!) */}
      <div
        className="relative shrink-0 shadow-lg ring-1 ring-slate-300/80 dark:ring-slate-700/80"
        style={{
          width: doc.width,
          height: doc.height,
          minWidth: doc.width,
          minHeight: doc.height,
          flexShrink: 0,
          transform: `translate(${pan.x}px, ${pan.y}px) rotate(${canvasRotation}deg) scale(${zoom})`,
          transformOrigin: 'center center',
        }}
      >
        <div
          className={`w-full h-full relative ${doc.transparentBackground ? 'checkerboard-bg' : 'bg-white'}`}
          style={
            doc.transparentBackground
              ? { backgroundSize: `${20 * invScale}px ${20 * invScale}px` }
              : undefined
          }
        >
          <canvas ref={canvasRef} className="w-full h-full block" />
          <canvas
            ref={strokeOverlayRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
          <canvas
            ref={selectionCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
        </div>

        {/* Zoom-Proof SVG Grid, Safe-Zone, Custom Guides & Canva Snap Guides */}
        {(gridMode !== 'none' ||
          snapGuides.lines.length > 0 ||
          snapGuides.distances.length > 0 ||
          snapGuides.targetRects.length > 0 ||
          !!snapGuides.matchSize?.refRect ||
          (showRulers && (doc.guides?.length ?? 0) > 0)) && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            preserveAspectRatio="none"
          >
            {gridMode === 'thirds' && (
              <g stroke="rgba(37, 99, 235, 0.5)" strokeWidth={1.25 * invScale}>
                <line x1={doc.width / 3} y1={0} x2={doc.width / 3} y2={doc.height} />
                <line x1={(doc.width * 2) / 3} y1={0} x2={(doc.width * 2) / 3} y2={doc.height} />
                <line x1={0} y1={doc.height / 3} x2={doc.width} y2={doc.height / 3} />
                <line x1={0} y1={(doc.height * 2) / 3} x2={doc.width} y2={(doc.height * 2) / 3} />
              </g>
            )}
            {gridMode === 'grid4' && (
              <g stroke="rgba(37, 99, 235, 0.42)" strokeWidth={1.25 * invScale}>
                {[0.25, 0.5, 0.75].map((f) => (
                  <React.Fragment key={f}>
                    <line x1={doc.width * f} y1={0} x2={doc.width * f} y2={doc.height} />
                    <line x1={0} y1={doc.height * f} x2={doc.width} y2={doc.height * f} />
                  </React.Fragment>
                ))}
              </g>
            )}
            {gridMode === 'grid8' && (
              <g stroke="rgba(37, 99, 235, 0.34)" strokeWidth={1.1 * invScale}>
                {[0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map((f) => (
                  <React.Fragment key={f}>
                    <line x1={doc.width * f} y1={0} x2={doc.width * f} y2={doc.height} />
                    <line x1={0} y1={doc.height * f} x2={doc.width} y2={doc.height * f} />
                  </React.Fragment>
                ))}
              </g>
            )}
            {gridMode === 'safezone' && (
              <rect
                x={doc.width * 0.08}
                y={doc.height * 0.08}
                width={doc.width * 0.84}
                height={doc.height * 0.84}
                fill="none"
                stroke="rgba(5, 150, 105, 0.7)"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${7 * invScale} ${5 * invScale}`}
              />
            )}

            {/* Canva Magenta Target Bounding Outlines */}
            {snapGuides.targetRects.map((r, idx) => (
              <rect
                key={`target-${idx}`}
                x={r.x}
                y={r.y}
                width={r.width}
                height={r.height}
                fill="rgba(217, 70, 239, 0.06)"
                stroke="#D946EF"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${5 * invScale} ${3.5 * invScale}`}
              />
            ))}

            {/* Emerald Size-Match Target Highlight */}
            {snapGuides.matchSize?.refRect && (
              <rect
                x={snapGuides.matchSize.refRect.x}
                y={snapGuides.matchSize.refRect.y}
                width={snapGuides.matchSize.refRect.width}
                height={snapGuides.matchSize.refRect.height}
                fill="rgba(16, 185, 129, 0.08)"
                stroke="#10B981"
                strokeWidth={1.75 * invScale}
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              />
            )}

            {/* Canva Magenta Alignment Guides + End Ticks */}
            {snapGuides.lines.map((line, idx) =>
              line.axis === 'x' ? (
                <g key={`line-x-${idx}`} stroke="#D946EF" strokeWidth={1.6 * invScale}>
                  <line
                    x1={line.coord}
                    y1={line.spanStart}
                    x2={line.coord}
                    y2={line.spanEnd}
                    strokeDasharray={
                      line.kind === 'layer' ? undefined : `${6 * invScale} ${4 * invScale}`
                    }
                  />
                  {line.kind === 'layer' && (
                    <>
                      <line
                        x1={line.coord - 4.5 * invScale}
                        y1={line.spanStart}
                        x2={line.coord + 4.5 * invScale}
                        y2={line.spanStart}
                      />
                      <line
                        x1={line.coord - 4.5 * invScale}
                        y1={line.spanEnd}
                        x2={line.coord + 4.5 * invScale}
                        y2={line.spanEnd}
                      />
                    </>
                  )}
                </g>
              ) : (
                <g key={`line-y-${idx}`} stroke="#D946EF" strokeWidth={1.6 * invScale}>
                  <line
                    x1={line.spanStart}
                    y1={line.coord}
                    x2={line.spanEnd}
                    y2={line.coord}
                    strokeDasharray={
                      line.kind === 'layer' ? undefined : `${6 * invScale} ${4 * invScale}`
                    }
                  />
                  {line.kind === 'layer' && (
                    <>
                      <line
                        x1={line.spanStart}
                        y1={line.coord - 4.5 * invScale}
                        x2={line.spanStart}
                        y2={line.coord + 4.5 * invScale}
                      />
                      <line
                        x1={line.spanEnd}
                        y1={line.coord - 4.5 * invScale}
                        x2={line.spanEnd}
                        y2={line.coord + 4.5 * invScale}
                      />
                    </>
                  )}
                </g>
              )
            )}

            {/* Canva Magenta Distance & Equal-Spacing Measurement Lines */}
            {snapGuides.distances.map((d, idx) =>
              d.axis === 'x' ? (
                <g key={`dist-x-${idx}`} stroke="#D946EF" strokeWidth={1.6 * invScale}>
                  <line x1={d.start} y1={d.crossPos} x2={d.end} y2={d.crossPos} />
                  <line
                    x1={d.start}
                    y1={d.crossPos - 5 * invScale}
                    x2={d.start}
                    y2={d.crossPos + 5 * invScale}
                  />
                  <line
                    x1={d.end}
                    y1={d.crossPos - 5 * invScale}
                    x2={d.end}
                    y2={d.crossPos + 5 * invScale}
                  />
                </g>
              ) : (
                <g key={`dist-y-${idx}`} stroke="#D946EF" strokeWidth={1.6 * invScale}>
                  <line x1={d.crossPos} y1={d.start} x2={d.crossPos} y2={d.end} />
                  <line
                    x1={d.crossPos - 5 * invScale}
                    y1={d.start}
                    x2={d.crossPos + 5 * invScale}
                    y2={d.start}
                  />
                  <line
                    x1={d.crossPos - 5 * invScale}
                    y1={d.end}
                    x2={d.crossPos + 5 * invScale}
                    y2={d.end}
                  />
                </g>
              )
            )}

            {showRulers &&
              (doc.guides ?? []).map((g) =>
                g.axis === 'x' ? (
                  <line
                    key={g.id}
                    x1={g.pos}
                    y1={0}
                    x2={g.pos}
                    y2={doc.height}
                    stroke="#EC4899"
                    strokeWidth={1.6 * invScale}
                  />
                ) : (
                  <line
                    key={g.id}
                    x1={0}
                    y1={g.pos}
                    x2={doc.width}
                    y2={g.pos}
                    stroke="#EC4899"
                    strokeWidth={1.6 * invScale}
                  />
                )
              )}
          </svg>
        )}

        {/* Pixel Distance & Equal-Spacing Callout Badges */}
        {snapGuides.distances.map((d, idx) => {
          const midX = d.axis === 'x' ? (d.start + d.end) / 2 : d.crossPos;
          const midY = d.axis === 'x' ? d.crossPos : (d.start + d.end) / 2;
          return (
            <div
              key={`dist-badge-${idx}`}
              className="absolute pointer-events-none z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-mono font-semibold tabular-nums shadow-sm text-white"
              style={{
                left: midX,
                top: midY,
                fontSize: 10.5 * invScale,
                lineHeight: 1.2,
                padding: `${2 * invScale}px ${6 * invScale}px`,
                borderRadius: 5 * invScale,
                backgroundColor: d.isEqualSpacing ? '#C026D3' : '#D946EF',
                border: `${1 * invScale}px solid rgba(255, 255, 255, 0.9)`,
              }}
            >
              {d.isEqualSpacing ? `↔ ${d.distance}px` : `${d.distance}px`}
            </div>
          );
        })}

        {/* Live Resize Dimensions & Snap Match Pill */}
        {snapGuides.resizeBox && (
          <div
            className="absolute pointer-events-none z-20 -translate-x-1/2 whitespace-nowrap font-mono font-semibold tabular-nums shadow-md"
            style={{
              left: snapGuides.resizeBox.x + snapGuides.resizeBox.width / 2,
              top: snapGuides.resizeBox.y + snapGuides.resizeBox.height + 10 * invScale,
              fontSize: 11 * invScale,
              padding: `${3 * invScale}px ${8 * invScale}px`,
              borderRadius: 6 * invScale,
              backgroundColor:
                snapGuides.matchSize ||
                snapGuides.lines.length > 0 ||
                snapGuides.distances.length > 0
                  ? '#0F172A'
                  : 'rgba(15, 23, 42, 0.85)',
              color: '#FFFFFF',
            }}
          >
            {snapGuides.resizeBox.width} × {snapGuides.resizeBox.height}
            {snapGuides.matchSize ? ` · ${snapGuides.matchSize.label}` : ''}
          </div>
        )}

        {/* Expert Mode Overlays: Symmetry Rulers, Selection Previews, Gradient Line & Brush Ring */}
        {studioMode === 'expert' && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-10"
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            preserveAspectRatio="none"
          >
            {expertRuler && expertRuler.kind !== 'none' && (() => {
              const cx = expertRuler.centerX * doc.width;
              const cy = expertRuler.centerY * doc.height;
              const diag = Math.hypot(doc.width, doc.height);
              const rad = (expertRuler.angleDeg * Math.PI) / 180;
              return (
                <g stroke="#38BDF8" strokeWidth={1.6 * invScale} strokeDasharray={`${6 * invScale} ${4 * invScale}`}>
                  {expertRuler.kind === 'mirror-v' && <line x1={cx} y1={0} x2={cx} y2={doc.height} />}
                  {expertRuler.kind === 'mirror-h' && <line x1={0} y1={cy} x2={doc.width} y2={cy} />}
                  {(expertRuler.kind === 'mirror-angle' || expertRuler.kind === 'straight') && (
                    <line
                      x1={cx - Math.cos(rad) * diag}
                      y1={cy - Math.sin(rad) * diag}
                      x2={cx + Math.cos(rad) * diag}
                      y2={cy + Math.sin(rad) * diag}
                    />
                  )}
                  {expertRuler.kind === 'ellipse' && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={Math.max(24, expertRuler.guideRadius)}
                      fill="none"
                    />
                  )}
                  {expertRuler.kind === 'radial' &&
                    Array.from({ length: Math.max(2, expertRuler.radialCount) }).map((_, i) => {
                      const a = (Math.PI * 2 * i) / Math.max(2, expertRuler.radialCount);
                      return (
                        <line
                          key={i}
                          x1={cx}
                          y1={cy}
                          x2={cx + Math.cos(a) * diag}
                          y2={cy + Math.sin(a) * diag}
                        />
                      );
                    })}
                </g>
              );
            })()}

            {expertPreviewShape?.kind === 'rect' && (
              <rect
                x={expertPreviewShape.x}
                y={expertPreviewShape.y}
                width={expertPreviewShape.w}
                height={expertPreviewShape.h}
                fill="rgba(59, 130, 246, 0.14)"
                stroke="#60A5FA"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              />
            )}
            {expertPreviewShape?.kind === 'ellipse' && (
              <ellipse
                cx={expertPreviewShape.x + expertPreviewShape.w / 2}
                cy={expertPreviewShape.y + expertPreviewShape.h / 2}
                rx={Math.max(1, expertPreviewShape.w / 2)}
                ry={Math.max(1, expertPreviewShape.h / 2)}
                fill="rgba(59, 130, 246, 0.14)"
                stroke="#60A5FA"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              />
            )}
            {expertPreviewShape?.kind === 'lasso' && expertPreviewShape.points.length >= 2 && (
              <polyline
                fill="rgba(59, 130, 246, 0.12)"
                stroke="#60A5FA"
                strokeWidth={1.6 * invScale}
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
                points={expertPreviewShape.points.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            )}
            {polyPreviewPoints.length >= 1 && (
              <>
                <polyline
                  fill="rgba(59, 130, 246, 0.12)"
                  stroke="#60A5FA"
                  strokeWidth={1.6 * invScale}
                  points={polyPreviewPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
                {polyPreviewPoints.map((p, idx) => (
                  <circle
                    key={idx}
                    cx={p.x}
                    cy={p.y}
                    r={(idx === 0 ? 6 : 3.5) * invScale}
                    fill={idx === 0 ? '#3B82F6' : '#FFFFFF'}
                    stroke="#0F172A"
                    strokeWidth={1.5 * invScale}
                  />
                ))}
              </>
            )}
            {expertPreviewShape?.kind === 'gradient' && (
              <g stroke="#F8FAFC" strokeWidth={2 * invScale}>
                <line
                  x1={expertPreviewShape.x1}
                  y1={expertPreviewShape.y1}
                  x2={expertPreviewShape.x2}
                  y2={expertPreviewShape.y2}
                />
                <circle cx={expertPreviewShape.x1} cy={expertPreviewShape.y1} r={5 * invScale} fill="#3B82F6" />
                <circle cx={expertPreviewShape.x2} cy={expertPreviewShape.y2} r={5 * invScale} fill="#F59E0B" />
              </g>
            )}
            {brushCursorDoc && expertBrush && (
              <circle
                cx={brushCursorDoc.x}
                cy={brushCursorDoc.y}
                r={Math.max(1.5, expertBrush.size / 2)}
                fill="none"
                stroke="rgba(255,255,255,0.85)"
                strokeWidth={1.5 * invScale}
              />
            )}
          </svg>
        )}

        {/* Draggable Symmetry Ruler Center Pivot */}
        {studioMode === 'expert' && expertRuler && expertRuler.kind !== 'none' && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              modeRef.current = { kind: 'expert-ruler-center' };
            }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-move flex items-center justify-center touch-none"
            style={{
              left: expertRuler.centerX * doc.width,
              top: expertRuler.centerY * doc.height,
              width: 38 * invScale,
              height: 38 * invScale,
            }}
            title="Drag to move symmetry axis center"
          >
            <div
              className="rounded-full bg-sky-400 border-2 border-slate-950 shadow-md"
              style={{ width: 14 * invScale, height: 14 * invScale }}
            />
          </div>
        )}

        {/* Draggable Clone Stamp / Healing Source Crosshair */}
        {studioMode === 'expert' && (expertTool === 'clone' || expertTool === 'heal') && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              const docPt = clientToDoc(e.clientX, e.clientY);
              modeRef.current = {
                kind: 'expert-clone-source',
                origX: cloneSourceDoc.x,
                origY: cloneSourceDoc.y,
                startDocX: docPt.x,
                startDocY: docPt.y,
              };
            }}
            className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-move flex items-center justify-center touch-none"
            style={{
              left: cloneSourceDoc.x,
              top: cloneSourceDoc.y,
              width: 44 * invScale,
              height: 44 * invScale,
            }}
            title="Drag to move clone sample source"
          >
            <div
              className="rounded-full border-2 border-amber-400 bg-amber-400/20 shadow-md flex items-center justify-center"
              style={{ width: 24 * invScale, height: 24 * invScale }}
            >
              <div
                className="rounded-full bg-amber-400"
                style={{ width: 6 * invScale, height: 6 * invScale }}
              />
            </div>
          </div>
        )}

        {/* 4-Corner Perspective Warp Mesh Handles */}
        {studioMode === 'expert' &&
          expertTool === 'perspective' &&
          singleSelectedLayer?.type === 'raster' &&
          (() => {
            const rl = singleSelectedLayer as RasterLayer;
            const offs: PerspectiveCornerOffsets = rl.perspectiveOffsets ?? {
              tl: { dx: 0, dy: 0 },
              tr: { dx: 0, dy: 0 },
              br: { dx: 0, dy: 0 },
              bl: { dx: 0, dy: 0 },
            };
            const corners: Array<{ key: 'tl' | 'tr' | 'br' | 'bl'; bx: number; by: number }> = [
              { key: 'tl', bx: rl.x + offs.tl.dx, by: rl.y + offs.tl.dy },
              { key: 'tr', bx: rl.x + rl.width + offs.tr.dx, by: rl.y + offs.tr.dy },
              { key: 'br', bx: rl.x + rl.width + offs.br.dx, by: rl.y + rl.height + offs.br.dy },
              { key: 'bl', bx: rl.x + offs.bl.dx, by: rl.y + rl.height + offs.bl.dy },
            ];
            return (
              <>
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none overflow-visible z-20"
                  viewBox={`0 0 ${doc.width} ${doc.height}`}
                  preserveAspectRatio="none"
                >
                  <polygon
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={1.8 * invScale}
                    points={corners.map((c) => `${c.bx},${c.by}`).join(' ')}
                  />
                </svg>
                {corners.map((c) => (
                  <div
                    key={c.key}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      const docPt = clientToDoc(e.clientX, e.clientY);
                      modeRef.current = {
                        kind: 'expert-perspective-corner',
                        layerId: rl.id,
                        corner: c.key,
                        startDocX: docPt.x,
                        startDocY: docPt.y,
                        origOffsets: JSON.parse(JSON.stringify(offs)) as PerspectiveCornerOffsets,
                        moved: false,
                      };
                    }}
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-grab touch-none flex items-center justify-center"
                    style={{
                      left: c.bx,
                      top: c.by,
                      width: 44 * invScale,
                      height: 44 * invScale,
                    }}
                  >
                    <div
                      className="rounded-full bg-sky-400 border-2 border-slate-950 shadow-md"
                      style={{ width: 18 * invScale, height: 18 * invScale }}
                    />
                  </div>
                ))}
              </>
            );
          })()}

        {/* Single Selection Bounding Box & Touch Handles */}
        {singleSelectedLayer &&
          !drawSettings.active &&
          !eyedropperActive &&
          !editingTextId &&
          (studioMode !== 'expert' || expertTool === 'transform') && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: singleSelectedLayer.x,
              top: singleSelectedLayer.y,
              width: singleSelectedLayer.width,
              height: singleSelectedLayer.height,
              transform: `rotate(${singleSelectedLayer.rotation}deg)`,
              transformOrigin: 'center center',
            }}
          >
            <div
              className="w-full h-full border-solid border-blue-600"
              style={{ borderWidth: Math.max(1.5, 2 / zoom) }}
            />

            {singleSelectedLayer.type === 'group' && (
              <div
                className="absolute left-0 px-2 py-0.5 rounded-md bg-blue-600 text-white font-semibold shadow-sm whitespace-nowrap"
                style={{
                  top: -26 / zoom,
                  fontSize: 11 / zoom,
                  lineHeight: 1.3,
                  borderRadius: 6 / zoom,
                  paddingLeft: 7 / zoom,
                  paddingRight: 7 / zoom,
                  paddingTop: 2 / zoom,
                  paddingBottom: 2 / zoom,
                }}
              >
                Group · {(singleSelectedLayer as GroupLayer).children.length}
              </div>
            )}

            {/* Corner Resize Handles (adaptive hit zone on small elements so center & side handles stay usable) */}
            {(['nw', 'ne', 'se', 'sw'] as const).map((corner) => {
              const handlePx = 22 / zoom;
              const minScreenDim = Math.min(
                singleSelectedLayer.width * zoom,
                singleSelectedLayer.height * zoom
              );
              const hitScreenPx =
                minScreenDim < 92 ? Math.max(18, Math.min(44, minScreenDim * 0.36)) : 44;
              const hitPx = hitScreenPx / zoom;
              const posStyle: React.CSSProperties = {
                width: hitPx,
                height: hitPx,
                left: corner.includes('w') ? -hitPx / 2 : undefined,
                right: corner.includes('e') ? -hitPx / 2 : undefined,
                top: corner.includes('n') ? -hitPx / 2 : undefined,
                bottom: corner.includes('s') ? -hitPx / 2 : undefined,
              };
              return (
                <div
                  key={corner}
                  onPointerDown={(e) =>
                    startHandleInteraction(e, 'resize', singleSelectedLayer, corner)
                  }
                  className={`absolute pointer-events-auto flex items-center justify-center touch-none ${getCornerResizeCursor(
                    corner,
                    singleSelectedLayer.rotation + canvasRotation
                  )}`}
                  style={posStyle}
                >
                  <div
                    className="rounded-full bg-white border-2 border-blue-600 shadow-sm"
                    style={{ width: handlePx, height: handlePx }}
                  />
                </div>
              );
            })}

            {/* Universal Side Edge Resize Handles for Width & Height (only n/s omitted on flat auto-height text and sub-20px edges) */}
            {(['n', 'e', 's', 'w'] as const).map((edge) => {
              if (
                singleSelectedLayer.type === 'text' &&
                (singleSelectedLayer.curveAngle ?? 0) === 0 &&
                (edge === 'n' || edge === 's')
              ) {
                return null;
              }
              const isHoriz = edge === 'n' || edge === 's';
              const screenEdgeLen =
                (isHoriz ? singleSelectedLayer.width : singleSelectedLayer.height) * zoom;
              if (screenEdgeLen < 20) return null;
              const minScreenDim = Math.min(
                singleSelectedLayer.width * zoom,
                singleSelectedLayer.height * zoom
              );
              const cornerHitScreenPx =
                minScreenDim < 92 ? Math.max(18, Math.min(44, minScreenDim * 0.36)) : 44;
              const hitScreenPx = Math.min(38, Math.max(16, screenEdgeLen - cornerHitScreenPx));
              const hitPx = hitScreenPx / zoom;
              const pillMain = Math.max(10, Math.min(28, screenEdgeLen * 0.32)) / zoom;
              const pillThick = Math.max(8, Math.min(10, screenEdgeLen * 0.22)) / zoom;
              const pillW = isHoriz ? pillMain : pillThick;
              const pillH = isHoriz ? pillThick : pillMain;
              const posStyle: React.CSSProperties = {
                width: hitPx,
                height: hitPx,
                left: isHoriz ? '50%' : edge === 'w' ? -hitPx / 2 : undefined,
                right: edge === 'e' ? -hitPx / 2 : undefined,
                top: !isHoriz ? '50%' : edge === 'n' ? -hitPx / 2 : undefined,
                bottom: edge === 's' ? -hitPx / 2 : undefined,
                transform: isHoriz ? 'translateX(-50%)' : 'translateY(-50%)',
              };
              return (
                <div
                  key={edge}
                  onPointerDown={(e) =>
                    startHandleInteraction(e, 'resize', singleSelectedLayer, edge)
                  }
                  className={`absolute pointer-events-auto flex items-center justify-center touch-none ${
                    isHoriz ? 'cursor-ns-resize' : 'cursor-ew-resize'
                  }`}
                  style={posStyle}
                >
                  <div
                    className="rounded-full bg-white border-2 border-blue-600 shadow-xs"
                    style={{ width: pillW, height: pillH }}
                  />
                </div>
              );
            })}

            {/* Rotate Handle */}
            <div
              onPointerDown={(e) => startHandleInteraction(e, 'rotate', singleSelectedLayer)}
              className="absolute pointer-events-auto flex items-center justify-center cursor-grab touch-none"
              style={{
                width: 46 / zoom,
                height: 46 / zoom,
                left: '50%',
                top: -46 / zoom,
                transform: 'translateX(-50%)',
              }}
            >
              <div
                className="rounded-full bg-white border-2 border-blue-600 shadow-sm flex items-center justify-center text-blue-600"
                style={{ width: 26 / zoom, height: 26 / zoom }}
              >
                <RotateCw style={{ width: 14 / zoom, height: 14 / zoom }} />
              </div>
            </div>

            {/* Canva-style Drag Handle on Small Elements */}
            {!singleSelectedLayer.locked &&
              Math.min(singleSelectedLayer.width * zoom, singleSelectedLayer.height * zoom) < 78 && (
                <div
                  onPointerDown={(e) => startHandleInteraction(e, 'drag', singleSelectedLayer)}
                  className="absolute pointer-events-auto flex items-center justify-center cursor-move touch-none"
                  style={{
                    width: 48 / zoom,
                    height: 48 / zoom,
                    left: '50%',
                    bottom: -46 / zoom,
                    transform: 'translateX(-50%)',
                  }}
                  title="Drag small element"
                  aria-label="Drag selected element"
                >
                  <div
                    className="rounded-full bg-white border-2 border-blue-600 shadow-md flex items-center justify-center text-blue-600"
                    style={{ width: 28 / zoom, height: 28 / zoom }}
                  >
                    <Move style={{ width: 14 / zoom, height: 14 / zoom }} />
                  </div>
                </div>
              )}
          </div>
        )}

        {/* Multi-Selection Individual Outlines + Combined Bounding Box */}
        {selectedLayers.length > 1 &&
          multiBounds &&
          !drawSettings.active &&
          !eyedropperActive &&
          !editingTextId &&
          (studioMode !== 'expert' || expertTool === 'transform') && (
            <>
              {selectedLayers.map((sl) => (
                <div
                  key={sl.id}
                  className="absolute pointer-events-none border-blue-500/70 border-dashed"
                  style={{
                    left: sl.x,
                    top: sl.y,
                    width: sl.width,
                    height: sl.height,
                    transform: `rotate(${sl.rotation}deg)`,
                    transformOrigin: 'center center',
                    borderWidth: Math.max(1, 1.5 / zoom),
                  }}
                />
              ))}

              <div
                className="absolute pointer-events-none"
                style={{
                  left: multiBounds.x,
                  top: multiBounds.y,
                  width: multiBounds.width,
                  height: multiBounds.height,
                }}
              >
                <div
                  className="w-full h-full border-solid border-blue-600"
                  style={{ borderWidth: Math.max(1.5, 2.25 / zoom) }}
                />

                {(['nw', 'ne', 'se', 'sw'] as const).map((corner) => {
                  const handlePx = 22 / zoom;
                  const minScreenDim = Math.min(
                    multiBounds.width * zoom,
                    multiBounds.height * zoom
                  );
                  const hitScreenPx =
                    minScreenDim < 92 ? Math.max(18, Math.min(44, minScreenDim * 0.36)) : 44;
                  const hitPx = hitScreenPx / zoom;
                  const posStyle: React.CSSProperties = {
                    width: hitPx,
                    height: hitPx,
                    left: corner.includes('w') ? -hitPx / 2 : undefined,
                    right: corner.includes('e') ? -hitPx / 2 : undefined,
                    top: corner.includes('n') ? -hitPx / 2 : undefined,
                    bottom: corner.includes('s') ? -hitPx / 2 : undefined,
                  };
                  return (
                    <div
                      key={corner}
                      onPointerDown={(e) => startMultiResizeInteraction(e, corner)}
                      className={`absolute pointer-events-auto flex items-center justify-center touch-none ${getCornerResizeCursor(
                        corner,
                        canvasRotation
                      )}`}
                      style={posStyle}
                    >
                      <div
                        className="rounded-full bg-white border-2 border-blue-600 shadow-sm"
                        style={{ width: handlePx, height: handlePx }}
                      />
                    </div>
                  );
                })}

                {(['n', 'e', 's', 'w'] as const).map((edge) => {
                  const isHoriz = edge === 'n' || edge === 's';
                  const screenEdgeLen = (isHoriz ? multiBounds.width : multiBounds.height) * zoom;
                  if (screenEdgeLen < 20) return null;
                  const minScreenDim = Math.min(
                    multiBounds.width * zoom,
                    multiBounds.height * zoom
                  );
                  const cornerHitScreenPx =
                    minScreenDim < 92 ? Math.max(18, Math.min(44, minScreenDim * 0.36)) : 44;
                  const hitScreenPx = Math.min(38, Math.max(16, screenEdgeLen - cornerHitScreenPx));
                  const hitPx = hitScreenPx / zoom;
                  const pillMain = Math.max(10, Math.min(28, screenEdgeLen * 0.32)) / zoom;
                  const pillThick = Math.max(8, Math.min(10, screenEdgeLen * 0.22)) / zoom;
                  const pillW = isHoriz ? pillMain : pillThick;
                  const pillH = isHoriz ? pillThick : pillMain;
                  const posStyle: React.CSSProperties = {
                    width: hitPx,
                    height: hitPx,
                    left: isHoriz ? '50%' : edge === 'w' ? -hitPx / 2 : undefined,
                    right: edge === 'e' ? -hitPx / 2 : undefined,
                    top: !isHoriz ? '50%' : edge === 'n' ? -hitPx / 2 : undefined,
                    bottom: edge === 's' ? -hitPx / 2 : undefined,
                    transform: isHoriz ? 'translateX(-50%)' : 'translateY(-50%)',
                  };
                  return (
                    <div
                      key={edge}
                      onPointerDown={(e) => startMultiResizeInteraction(e, edge)}
                      className={`absolute pointer-events-auto flex items-center justify-center touch-none ${
                        isHoriz ? 'cursor-ns-resize' : 'cursor-ew-resize'
                      }`}
                      style={posStyle}
                    >
                      <div
                        className="rounded-full bg-white border-2 border-blue-600 shadow-xs"
                        style={{ width: pillW, height: pillH }}
                      />
                    </div>
                  );
                })}

                {selectedLayers.every((l) => !l.locked) &&
                  Math.min(multiBounds.width * zoom, multiBounds.height * zoom) < 78 && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        clearLongPress();
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        const pt = clientToDoc(e.clientX, e.clientY);
                        modeRef.current = {
                          kind: 'drag',
                          items: selectedLayers.map((l) => ({ id: l.id, origX: l.x, origY: l.y })),
                          origBounds: multiBounds,
                          startDocX: pt.x,
                          startDocY: pt.y,
                          moved: false,
                        };
                      }}
                      className="absolute pointer-events-auto flex items-center justify-center cursor-move touch-none"
                      style={{
                        width: 48 / zoom,
                        height: 48 / zoom,
                        left: '50%',
                        bottom: -46 / zoom,
                        transform: 'translateX(-50%)',
                      }}
                      title="Drag selected elements"
                      aria-label="Drag selected elements"
                    >
                      <div
                        className="rounded-full bg-white border-2 border-blue-600 shadow-md flex items-center justify-center text-blue-600"
                        style={{ width: 28 / zoom, height: 28 / zoom }}
                      >
                        <Move style={{ width: 14 / zoom, height: 14 / zoom }} />
                      </div>
                    </div>
                  )}
              </div>
            </>
          )}

        {/* Touch-Hold & Drag Selection Box (Marquee) Overlay */}
        {marqueeBox && !drawSettings.active && !eyedropperActive && !editingTextId && (
          marqueeBox.waitingDrag ? (
            <div
              className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
              style={{
                left: marqueeBox.x,
                top: marqueeBox.y,
                width: 56 / zoom,
                height: 56 / zoom,
              }}
            >
              <div
                className="w-full h-full rounded-full border-blue-600 bg-blue-500/20 animate-ping"
                style={{ borderWidth: Math.max(1.5, 2 / zoom) }}
              />
              <div
                className="absolute border-blue-600 border-dashed bg-blue-500/15"
                style={{
                  width: 30 / zoom,
                  height: 30 / zoom,
                  borderWidth: Math.max(1.5, 2 / zoom),
                  borderRadius: 6 / zoom,
                }}
              />
            </div>
          ) : (
            <div
              className="absolute pointer-events-none bg-blue-500/15 border-blue-600 border-dashed"
              style={{
                left: marqueeBox.x,
                top: marqueeBox.y,
                width: marqueeBox.width,
                height: marqueeBox.height,
                borderWidth: Math.max(1.5, 2 / zoom),
                borderRadius: 4 / zoom,
              }}
            />
          )
        )}
      </div>

      {/* Always-Visible Discrete Canvas Rotation Toggle (right under Export) */}
      <div
        className={`absolute right-2.5 z-30 flex items-center gap-1.5 transition-all ${
          showRulers ? 'top-8' : 'top-2.5'
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {isRotatingCanvas && (
          <span className="px-2 py-0.5 rounded-md bg-slate-900/85 text-white font-mono text-[11px] font-semibold tabular-nums shadow-xs pointer-events-none">
            {Math.round(canvasRotation)}°
          </span>
        )}
        <button
          type="button"
          onClick={handleToggleCanvasRotation}
          aria-pressed={canvasRotationEnabled}
          aria-label={
            canvasRotationEnabled
              ? 'Reset canvas rotation to 0 degrees'
              : Math.abs(lastCanvasRotation) >= 0.5
              ? `Restore canvas rotation to ${Math.round(lastCanvasRotation)} degrees`
              : 'Enable canvas rotation'
          }
          title={
            canvasRotationEnabled
              ? `Canvas rotation ON (${Math.round(canvasRotation)}°) — Tap to reset to 0°`
              : Math.abs(lastCanvasRotation) >= 0.5
              ? `Canvas rotation OFF — Tap to restore ${Math.round(lastCanvasRotation)}°`
              : 'Rotate canvas (pinch-twist or drag background)'
          }
          className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all active:scale-95 backdrop-blur-sm ${
            canvasRotationEnabled
              ? 'bg-blue-600/95 border-blue-600 text-white shadow-sm'
              : 'bg-white/80 dark:bg-[#121826]/90 hover:bg-white dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white shadow-xs'
          }`}
        >
          <RotateCw className="w-4 h-4" />
        </button>
      </div>

      {/* Expert Mode Liquify Live Toolbar Banner */}
      {studioMode === 'expert' && expertTool === 'liquify' && expertBrush && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1 bg-[#121826]/95 border border-slate-700 text-white rounded-xl px-2 py-1.5 shadow-xl max-w-[94vw]"
        >
          {(
            [
              { id: 'push', label: 'Push' },
              { id: 'pinch', label: 'Pinch' },
              { id: 'bloat', label: 'Bloat' },
              { id: 'twirl-cw', label: 'Twirl' },
              { id: 'reconstruct', label: 'Restore' },
            ] as const
          ).map((lm) => (
            <button
              key={lm.id}
              type="button"
              onClick={() => onChangeExpertBrush?.({ liquifyMode: lm.id })}
              className={`min-h-[30px] px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                expertBrush.liquifyMode === lm.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {lm.label}
            </button>
          ))}
          {liquifySession?.dirty && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (liquifySession.bleedMode) {
                    const ov = strokeOverlayRef.current;
                    ov?.getContext('2d')?.clearRect(0, 0, ov.width, ov.height);
                    liquifySessionRef.current = null;
                    setLiquifySession(null);
                    setRenderTick((t) => t + 1);
                  } else {
                    const ctx = liquifySession.bufferCanvas.getContext('2d');
                    if (ctx) {
                      ctx.clearRect(0, 0, liquifySession.bufferCanvas.width, liquifySession.bufferCanvas.height);
                      ctx.drawImage(liquifySession.sourceCanvas, 0, 0);
                      setRenderTick((t) => t + 1);
                    }
                    liquifySessionRef.current = null;
                    setLiquifySession(null);
                  }
                }}
                className="min-h-[30px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (liquifySession.bleedMode) {
                    const blobCanvas = extractLiquifyChangedBlobCanvas(
                      liquifySession.sourceCanvas,
                      liquifySession.bufferCanvas,
                      liquifySession.field,
                      pixelSelection ?? null
                    );
                    const cropped = cropCanvasToNonTransparentBounds(blobCanvas, 2);
                    pendingOverlayClearRef.current = true;
                    liquifySessionRef.current = null;
                    setLiquifySession(null);
                    if (cropped) {
                      onCommitExpertBleedLayer?.({
                        tool: 'liquify',
                        x: cropped.x,
                        y: cropped.y,
                        width: cropped.width,
                        height: cropped.height,
                        dataUrl: cropped.dataUrl,
                        canvas: cropped.canvas,
                      });
                    }
                    setRenderTick((t) => t + 1);
                  } else {
                    onCommitExpertBuffer?.(
                      liquifySession.layerId,
                      false,
                      liquifySession.bufferCanvas.toDataURL('image/png')
                    );
                    liquifySessionRef.current = null;
                    setLiquifySession(null);
                  }
                }}
                className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold"
              >
                Apply Warp
              </button>
            </>
          )}
        </div>
      )}

      {/* Expert Mode Clone / Healing Source Pick Banner */}
      {studioMode === 'expert' && (expertTool === 'clone' || expertTool === 'heal') && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#121826]/95 border border-slate-700 text-white rounded-xl px-2.5 py-1.5 shadow-xl max-w-[92vw]"
        >
          <span className="text-[11px] font-medium text-slate-300 whitespace-nowrap">
            {clonePickArmed
              ? 'Tap canvas to place sample reticle'
              : expertTool === 'heal'
              ? 'Frequency Healing'
              : 'Clone Stamp'}
          </span>
          <button
            type="button"
            onClick={() => setClonePickArmed((v) => !v)}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
              clonePickArmed ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-amber-300'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            {clonePickArmed ? 'Picking...' : 'Pick Source'}
          </button>
        </div>
      )}

      {/* Expert Mode Perspective Warp Rasterize Helper on non-raster layers */}
      {studioMode === 'expert' &&
        expertTool === 'perspective' &&
        singleSelectedLayer &&
        singleSelectedLayer.type !== 'raster' &&
        singleSelectedLayer.type !== 'adjustment' &&
        onRasterizeLayers && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#121826]/95 border border-slate-700 text-white rounded-xl px-3 py-1.5 shadow-xl max-w-[92vw]"
          >
            <span className="text-[11px] font-medium text-slate-300 whitespace-nowrap">
              Rasterize layer to unlock 4-corner warp
            </span>
            <button
              type="button"
              onClick={() => onRasterizeLayers([singleSelectedLayer.id])}
              className="min-h-[30px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-semibold whitespace-nowrap"
            >
              Rasterize to Warp
            </button>
          </div>
        )}

      {/* Expert Mode Polygonal Lasso Close Helper */}
      {studioMode === 'expert' && expertTool === 'lasso-poly' && polyPreviewPoints.length >= 1 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-[#121826]/95 border border-slate-700 text-white rounded-xl px-2.5 py-1.5 shadow-xl"
        >
          <span className="text-xs font-medium whitespace-nowrap">
            {polyPreviewPoints.length} pt{polyPreviewPoints.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = polyPointsRef.current.slice(0, -1);
              polyPointsRef.current = next;
              setPolyPreviewPoints(next);
            }}
            className="min-h-[32px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1"
            title="Undo last point"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo Pt
          </button>
          {polyPreviewPoints.length >= 3 && (
            <button
              type="button"
              onClick={() => {
                if (!expertBrush) return;
                const baseSel = pixelSelection ?? createEmptySelection(doc.width, doc.height);
                onChangePixelSelection?.(
                  applyShapeSelection(
                    baseSel,
                    'lasso',
                    polyPointsRef.current,
                    expertBrush.selectionMode,
                    expertBrush.selectionFeather
                  )
                );
                polyPointsRef.current = [];
                lastPolyTapRef.current = null;
                setPolyPreviewPoints([]);
              }}
              className="min-h-[32px] px-2.5 rounded-lg bg-blue-600 text-xs font-semibold"
            >
              Close Path
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              polyPointsRef.current = [];
              lastPolyTapRef.current = null;
              setPolyPreviewPoints([]);
            }}
            className="min-h-[32px] px-2 rounded-lg bg-slate-800 text-xs font-semibold"
          >
            Clear
          </button>
        </div>
      )}

      {/* Top-Left Paste Button whenever Clipboard has copied elements */}
      {hasClipboard && !drawSettings.active && !eyedropperActive && !editingTextId && onPasteAt && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onPasteAt()}
          className={`absolute z-20 min-h-[44px] px-3 rounded-xl bg-white/95 backdrop-blur-md border border-slate-200 shadow-md hover:border-blue-600 hover:bg-blue-50/40 text-slate-900 text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 whitespace-nowrap ${
            showRulers ? 'top-8 left-8' : 'top-3 left-3'
          }`}
          title="Paste copied element"
        >
          <ClipboardPaste className="w-4 h-4 text-blue-600" />
          Paste
        </button>
      )}

      {/* Canva-Style Touch-and-Hold Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute z-40 w-[236px] max-h-[calc(100%-24px)] overflow-y-auto bg-white/95 dark:bg-[#1A2233]/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl text-slate-900 dark:text-slate-100"
          style={{
            left: Math.max(12, Math.min(containerSize.w - 248, contextMenu.screenX - 118)),
            top: Math.max(
              12,
              Math.min(
                Math.max(12, containerSize.h - (contextMenu.kind === 'element' ? 290 : 185)),
                contextMenu.screenY + 12
              )
            ),
          }}
        >
          {contextMenu.kind === 'element' && contextLayer ? (
            <>
              {/* Quick Icon Action Row (Canva top pill strip) */}
              <div className="p-1.5 border-b border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-[#121826]/80 grid grid-cols-5 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const targetIds = selectedLayerIds.includes(contextLayer.id)
                      ? selectedLayerIds
                      : [contextLayer.id];
                    onCopyLayers?.(targetIds);
                    setContextMenu(null);
                  }}
                  className="min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-indigo-300"
                  title="Copy"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetIds = selectedLayerIds.includes(contextLayer.id)
                      ? selectedLayerIds
                      : [contextLayer.id];
                    onDuplicateLayers?.(targetIds);
                    setContextMenu(null);
                  }}
                  className="min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-indigo-300"
                  title="Duplicate"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  Dupe
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedLayerIds.includes(contextLayer.id)) {
                      onSelectLayers([contextLayer.id], false);
                    }
                    onOpenNudge?.();
                    setContextMenu(null);
                  }}
                  className="min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-indigo-300"
                  title="Nudge position"
                >
                  <Move className="w-3.5 h-3.5" />
                  Nudge
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleLockLayer?.(contextLayer.id);
                    setContextMenu(null);
                  }}
                  className="min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-indigo-300"
                  title={contextLayer.locked ? 'Unlock' : 'Lock'}
                >
                  {contextLayer.locked ? (
                    <Unlock className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  {contextLayer.locked ? 'Unlock' : 'Lock'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetIds = selectedLayerIds.includes(contextLayer.id)
                      ? selectedLayerIds
                      : [contextLayer.id];
                    onDeleteLayers?.(targetIds);
                    setContextMenu(null);
                  }}
                  className="min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>

              <div className="p-1.5 space-y-0.5">
                {onEditLayer &&
                  (contextLayer.type === 'text' ||
                    contextLayer.type === 'image' ||
                    contextLayer.type === 'svg' ||
                    contextLayer.type === 'frame' ||
                    contextLayer.type === 'shape') && (
                    <button
                      type="button"
                      onClick={() => {
                        onEditLayer(contextLayer.id);
                        setContextMenu(null);
                      }}
                      className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-4 h-4 text-blue-600 dark:text-indigo-400" />
                      Edit{' '}
                      {contextLayer.type === 'text'
                        ? 'Text'
                        : contextLayer.type === 'image'
                        ? 'Photo'
                        : contextLayer.type === 'svg'
                        ? 'Vector'
                        : contextLayer.type === 'shape'
                        ? 'Shape'
                        : 'Frame'}
                    </button>
                  )}

                {studioMode === 'expert' &&
                  onRasterizeLayers &&
                  (() => {
                    const targetLayers =
                      selectedLayerIds.includes(contextLayer.id) && selectedLayerIds.length > 1
                        ? doc.layers.filter(
                            (l) =>
                              selectedLayerIds.includes(l.id) &&
                              l.type !== 'raster' &&
                              l.type !== 'adjustment'
                          )
                        : contextLayer.type !== 'raster' && contextLayer.type !== 'adjustment'
                        ? [contextLayer]
                        : [];
                    if (targetLayers.length === 0) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          onRasterizeLayers(targetLayers.map((l) => l.id));
                          setContextMenu(null);
                        }}
                        className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-slate-800"
                      >
                        <Wand2 className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                        {targetLayers.length > 1
                          ? `Rasterize ${targetLayers.length} Layers`
                          : 'Rasterize to Pixel Layer'}
                      </button>
                    );
                  })()}

                {hasClipboard && onPasteAt && (
                  <button
                    type="button"
                    onClick={() => {
                      onPasteAt({ x: contextMenu.docX, y: contextMenu.docY });
                      setContextMenu(null);
                    }}
                    className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ClipboardPaste className="w-4 h-4 text-blue-600 dark:text-indigo-400" />
                    Paste Here
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const baseIds = selectedLayerIds.filter((id) =>
                      doc.layers.some((l) => l.id === id)
                    );
                    const nextIds = baseIds.includes(contextLayer.id)
                      ? baseIds
                      : [...baseIds, contextLayer.id];
                    onSelectLayers(nextIds, true);
                    onLongPressMultiSelect?.(nextIds.length);
                    setContextMenu(null);
                  }}
                  className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <CheckSquare className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                  Select Multiple
                </button>

                <div className="grid grid-cols-2 gap-1 pt-1 border-t border-slate-100 dark:border-slate-700/80">
                  <button
                    type="button"
                    disabled={contextLayerIndex === -1 || contextLayerIndex >= doc.layers.length - 1}
                    onClick={() => {
                      onBringForward?.(contextLayer.id);
                    }}
                    className="min-h-[38px] px-2 rounded-xl flex items-center justify-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    Forward
                  </button>
                  <button
                    type="button"
                    disabled={contextLayerIndex <= 0}
                    onClick={() => {
                      onSendBackward?.(contextLayer.id);
                    }}
                    className="min-h-[38px] px-2 rounded-xl flex items-center justify-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    Backward
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-1.5 space-y-0.5">
              <button
                type="button"
                disabled={!hasClipboard}
                onClick={() => {
                  onPasteAt?.({ x: contextMenu.docX, y: contextMenu.docY });
                  setContextMenu(null);
                }}
                className={`w-full min-h-[42px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold ${
                  hasClipboard
                    ? 'text-slate-900 dark:text-slate-100 hover:bg-blue-50/70 dark:hover:bg-slate-800'
                    : 'text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <ClipboardPaste className={`w-4 h-4 ${hasClipboard ? 'text-blue-600 dark:text-indigo-400' : 'text-slate-300 dark:text-slate-600'}`} />
                {hasClipboard ? 'Paste Here' : 'Paste (Nothing Copied)'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMarqueeArmed(true);
                  setContextMenu(null);
                }}
                className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <BoxSelect className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                Box Select Elements
              </button>

              <button
                type="button"
                onClick={() => {
                  const selectable = doc.layers
                    .filter((l) => l.visible && !l.locked)
                    .map((l) => l.id);
                  onSelectLayers(selectable, selectable.length >= 2);
                  setContextMenu(null);
                }}
                className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <CheckSquare className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                Select All Layers
              </button>

              <button
                type="button"
                onClick={() => {
                  cycleGridMode();
                  setContextMenu(null);
                }}
                className="w-full min-h-[40px] px-2.5 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Grid3X3 className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                Grid ({gridLabel[gridMode]})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Live Slide Animation Preview Banner */}
      {Boolean(slidePreviewRunId) && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-3 py-1.5 shadow-xl border border-slate-700 max-w-[92vw]"
        >
          <Play className="w-3.5 h-3.5 text-blue-400 fill-current shrink-0" />
          <span className="text-xs font-semibold whitespace-nowrap">Previewing Animations</span>
          {onReplaySlidePreview && (
            <button
              type="button"
              onClick={onReplaySlidePreview}
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Replay
            </button>
          )}
          {onStopSlidePreview && (
            <button
              type="button"
              onClick={onStopSlidePreview}
              className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <X className="w-3 h-3" />
              Stop
            </button>
          )}
        </div>
      )}

      {/* Armed Marquee Box Helper Banner */}
      {marqueeArmed && !marqueeBox && !drawSettings.active && !eyedropperActive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-xl bg-slate-900/95 text-white text-xs font-semibold shadow-md flex items-center gap-2 whitespace-nowrap"
        >
          <span>Drag across elements to select</span>
          <button
            type="button"
            onClick={() => setMarqueeArmed(false)}
            className="px-2 py-0.5 rounded-md bg-white/20 hover:bg-white/30 text-[11px]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Marquee Selection Box Helper Banner */}
      {marqueeBox && !drawSettings.active && !eyedropperActive && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-xl bg-slate-900/95 text-white text-xs font-semibold shadow-md pointer-events-none whitespace-nowrap">
          {marqueeBox.waitingDrag
            ? 'Selection box active — drag across assets'
            : `Selecting · ${selectedLayers.length} matched`}
        </div>
      )}

      {/* Multi-Select Mode Floating Banner */}
      {multiSelectMode && !marqueeBox && !drawSettings.active && !eyedropperActive && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-slate-900/95 backdrop-blur-md text-white rounded-2xl px-3 py-1.5 shadow-lg max-w-[94vw]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="text-[11px] font-semibold whitespace-nowrap">
            {selectedLayers.length} selected
            {selectedLayers.length < 2 ? ' · Tap more items' : ''}
          </span>
          {selectedLayers.length >= 2 && onGroupSelected && (
            <button
              type="button"
              onClick={onGroupSelected}
              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            >
              <Group className="w-3.5 h-3.5" />
              Group
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const selectable = doc.layers
                .filter((l) => l.visible && !l.locked)
                .map((l) => l.id);
              onSelectLayers(selectable, true);
            }}
            className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium whitespace-nowrap"
          >
            All
          </button>
          <button
            type="button"
            onClick={() => onSelectLayers(selectedLayerIds, false)}
            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Check className="w-3 h-3" />
            Done
          </button>
        </div>
      )}

      {/* Inline Text Editing Modal Overlay */}
      {editingTextLayer && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/35 backdrop-blur-xs p-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Edit Text Content</span>
              <button
                type="button"
                onClick={() => setEditingTextId(null)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium"
              >
                Done
              </button>
            </div>
            <textarea
              autoFocus
              rows={4}
              value={editingTextLayer.content}
              onChange={(e) => {
                const nextContent = e.target.value;
                const fitted = fitTextLayerHeight({
                  ...editingTextLayer,
                  content: nextContent,
                });
                onUpdateLayer(
                  editingTextLayer.id,
                  {
                    content: nextContent,
                    height: fitted.height,
                    x: fitted.x,
                    y: fitted.y,
                  },
                  true
                );
              }}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-base text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      )}

      {(eyedropperActive || (studioMode === 'expert' && expertTool === 'eyedropper')) && !eyedropperLoupe && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-slate-900/95 border border-slate-700 text-white text-xs font-medium shadow-md pointer-events-none whitespace-nowrap">
          Tap & drag to magnify and sample color
        </div>
      )}

      {/* Floating 7x7 Eyedropper Pixel Magnifier Loupe */}
      {eyedropperLoupe && (
        <div
          className="fixed z-50 -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center gap-1.5"
          style={{
            left: Math.max(56, Math.min(window.innerWidth - 56, eyedropperLoupe.clientX)),
            top: Math.max(96, eyedropperLoupe.clientY - 26),
          }}
        >
          <div className="rounded-2xl bg-[#121826]/95 border-2 border-white/90 shadow-2xl p-1.5 flex flex-col items-center gap-1.5">
            <div className="relative grid grid-cols-7 w-[70px] h-[70px] rounded-xl overflow-hidden border border-slate-700 checkerboard-bg">
              {eyedropperLoupe.pixels.map((c, idx) => (
                <div
                  key={idx}
                  className={idx === 24 ? 'ring-2 ring-white ring-inset z-10' : ''}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg bg-slate-900/90 border border-slate-700">
              <span
                className="w-3.5 h-3.5 rounded border border-white/60 shrink-0"
                style={{ backgroundColor: eyedropperLoupe.hex }}
              />
              <span className="font-mono text-[11px] font-semibold text-white tabular-nums">
                {eyedropperLoupe.hex}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Draggable Edge Rulers & Guide Spawners */}
      {showRulers && (
        <>
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-0 left-0 w-6 h-[22px] bg-slate-100 border-r border-b border-slate-300 z-20 flex items-center justify-center text-[9px] font-mono text-slate-500"
            title="Rulers (drag from top or left edge to add guides)"
          >
            px
          </div>
          {/* Horizontal Top Ruler (drag down to spawn Y guide) */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!onUpdateGuides) return;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              const docPt = clientToDoc(e.clientX, e.clientY);
              const id = `guide-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
              const nextPos = Math.max(0, Math.min(doc.height, Math.round(docPt.y)));
              onUpdateGuides([...(doc.guides ?? []), { id, axis: 'y', pos: nextPos }], true);
              modeRef.current = { kind: 'guide-drag', guideId: id, axis: 'y', moved: true };
            }}
            className="absolute top-0 left-6 right-0 h-[22px] bg-white/95 border-b border-slate-300 z-20 overflow-hidden cursor-ns-resize select-none"
            title="Drag down to add horizontal guide"
          >
            {(() => {
              const artLeft = containerSize.w / 2 + pan.x - (doc.width * zoom) / 2 - 24;
              const step = zoom < 0.25 ? 250 : zoom < 0.5 ? 200 : 100;
              const ticks: number[] = [];
              for (let x = 0; x <= doc.width; x += step) ticks.push(x);
              return ticks.map((x) => {
                const px = artLeft + x * zoom;
                if (px < -30 || px > containerSize.w) return null;
                return (
                  <div
                    key={x}
                    className="absolute bottom-0 border-l border-slate-400 h-2.5 pl-0.5 text-[9px] font-mono tabular-nums text-slate-500 leading-none pointer-events-none"
                    style={{ left: px }}
                  >
                    {x}
                  </div>
                );
              });
            })()}
          </div>
          {/* Vertical Left Ruler (drag right to spawn X guide) */}
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!onUpdateGuides) return;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              const docPt = clientToDoc(e.clientX, e.clientY);
              const id = `guide-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
              const nextPos = Math.max(0, Math.min(doc.width, Math.round(docPt.x)));
              onUpdateGuides([...(doc.guides ?? []), { id, axis: 'x', pos: nextPos }], true);
              modeRef.current = { kind: 'guide-drag', guideId: id, axis: 'x', moved: true };
            }}
            className="absolute top-[22px] left-0 bottom-0 w-6 bg-white/95 border-r border-slate-300 z-20 overflow-hidden cursor-ew-resize select-none"
            title="Drag right to add vertical guide"
          >
            {(() => {
              const artTop = containerSize.h / 2 + pan.y - (doc.height * zoom) / 2 - 22;
              const step = zoom < 0.25 ? 250 : zoom < 0.5 ? 200 : 100;
              const ticks: number[] = [];
              for (let y = 0; y <= doc.height; y += step) ticks.push(y);
              return ticks.map((y) => {
                const py = artTop + y * zoom;
                if (py < -30 || py > containerSize.h) return null;
                return (
                  <div
                    key={y}
                    className="absolute right-0 border-t border-slate-400 w-2.5 text-[8px] font-mono tabular-nums text-slate-500 leading-none pointer-events-none"
                    style={{ top: py }}
                  >
                    <span className="block -translate-x-3.5 translate-y-0.5">{y}</span>
                  </div>
                );
              });
            })()}
          </div>
        </>
      )}

      {/* Floating Grid, Rulers & Zoom Controls */}
      <div
        className={`absolute right-3 z-10 flex items-center gap-0.5 sm:gap-1 bg-white/95 dark:bg-[#121826]/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700/80 rounded-xl p-1 shadow-sm transition-all ${
          hasBottomOverlay ? 'bottom-16 md:bottom-3' : 'bottom-3'
        }`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showRulers && (doc.guides?.length ?? 0) > 0 && onUpdateGuides && (
          <button
            type="button"
            onClick={() => onUpdateGuides([], true)}
            className="min-h-[36px] px-2 rounded-lg text-[11px] font-semibold text-pink-600 hover:bg-pink-50 dark:hover:bg-pink-950/50 whitespace-nowrap"
            title="Clear custom guides"
          >
            Clear ({doc.guides?.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowRulers((v) => !v)}
          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-xs font-medium ${
            showRulers
              ? 'bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Toggle draggable rulers & guides"
          aria-label="Toggle rulers and guides"
        >
          <Ruler className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={cycleGridMode}
          className={`min-h-[36px] min-w-[36px] px-2 flex items-center justify-center gap-1 rounded-lg text-xs font-medium ${
            gridMode !== 'none'
              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Toggle grid & safe zone guides"
          aria-label="Toggle grid overlay"
        >
          <Grid3X3 className="w-4 h-4" />
          {gridMode !== 'none' && (
            <span className="text-[10px] font-mono tabular-nums">{gridLabel[gridMode]}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            const { zoom: curZ, pan: curP, rotation: curRot } = zoomPanRef.current;
            applyAnchoredViewTransform(
              curZ / 1.25,
              curRot,
              0,
              0,
              0,
              0,
              curZ,
              curP.x,
              curP.y,
              curRot
            );
          }}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-200 px-1 min-w-[42px] text-center tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => {
            const { zoom: curZ, pan: curP, rotation: curRot } = zoomPanRef.current;
            applyAnchoredViewTransform(
              curZ * 1.25,
              curRot,
              0,
              0,
              0,
              0,
              curZ,
              curP.x,
              curP.y,
              curRot
            );
          }}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={fitToViewport}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Fit canvas to screen"
          aria-label="Fit to screen"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
