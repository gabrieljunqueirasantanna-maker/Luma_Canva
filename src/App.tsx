import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Group,
  Home,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Magnet,
  Move,
  Paintbrush,
  Palette,
  Play,
  Plus,
  Presentation,
  Redo2,
  Scan,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Wand2,
  X,
} from 'lucide-react';
import { AnimationEditorModal } from './components/AnimationEditorModal';
import {
  CanvasViewport,
  CroppedBleedLayerPayload,
  DrawToolSettings,
  LayerPatchItem,
} from './components/CanvasViewport';
import { CropModal } from './components/CropModal';
import { CutoutModal } from './components/CutoutModal';
import { ExpertAdjustmentsPanel } from './components/ExpertAdjustmentsPanel';
import { ExpertColorWheelPanel } from './components/ExpertColorWheelPanel';
import { ExpertLayersPanel } from './components/ExpertLayersPanel';
import {
  EXPERT_TOOL_META,
  ExpertBrushStudioPanel,
  ExpertEdgeQuickRail,
  ExpertReferenceWindow,
  ExpertRulersPanel,
  ExpertToolGridPanel,
} from './components/ExpertStudioPanels';
import { ExportModal } from './components/ExportModal';
import { FrameEditorModal } from './components/FrameEditorModal';
import { HomeScreen } from './components/HomeScreen';
import { ImageEditorModal } from './components/ImageEditorModal';
import { CopiedStylePayload, LayerInspector, MultiSelectionInspector } from './components/LayerInspector';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ONBOARDING_STORAGE_KEY, OnboardingScreen } from './components/OnboardingScreen';
import { PresentationModal } from './components/PresentationModal';
import { ShapeEditorModal } from './components/ShapeEditorModal';
import { SvgEditorModal } from './components/SvgEditorModal';
import { TemplateMetaFormValues, TemplateMetaModal } from './components/TemplateMetaModal';
import { TextEditorModal } from './components/TextEditorModal';
import {
  AssetsPanel,
  CanvasPanel,
  DrawPanel,
  LayersPanel,
  TemplatesPanel,
  TextPanel,
} from './components/ToolPanels';
import { AttributionProvider } from './context/AttributionContext';
import { AssetAttributionInfo } from './data/attributions';
import { fileToDataUrl, registerFontFace } from './data/fonts';
import { DEFAULT_PALETTES, extractDocumentPalette } from './data/palettes';
import { cloneTemplateLayers } from './data/templates';
import {
  drawLayer,
  ensureAllDocumentImagesLoaded,
  fitTextLayerHeight,
  measureTextLayerHeight,
  primeCanvasDataUrlCache,
  renderDocumentThumbnail,
} from './engine/canvasRenderer';
import { createChartLayer } from './engine/chartsData';
import {
  applyDestructiveFilter,
  clearLiveBufferKey,
  createBlankMaskDataUrl,
  createBlankRasterLayer,
  createDefaultAdjustmentLayer,
  createEmptySelection,
  DEFAULT_EXPERT_BRUSH_SETTINGS,
  DEFAULT_EXPERT_RULER,
  DestructivePixelFilterKind,
  ensureLiveBufferLoaded,
  featherSelection,
  getLiveBufferCanvas,
  invertSelection,
  peekLiveBufferCanvas,
  PixelSelectionState,
  setLiveBufferCanvas,
} from './engine/expertPixelEngine';
import { createFrameLayer, FramePresetDefinition } from './engine/framesData';
import {
  appendDocStrokeToBrushLayer,
  cloneLayerWithFreshIds,
  fitNewBrushLayerToStroke,
  getMultiLayerBounds,
  groupLayersInList,
  ungroupLayerInList,
} from './engine/groupUtils';
import { inferAssetKind } from './utils/pickAssets';
import {
  applyPageAnimationCombination,
  DEFAULT_PAGE_TRANSITION,
  PAGE_COMBINATION_PRESETS,
} from './engine/presentationEngine';
import { smartReflowDocument } from './engine/smartReflowEngine';
import { applyStudioStyleToDocument, StudioStylePreset } from './engine/stylesEngine';
import { getSvgDimensions } from './engine/svgUtils';
import { probeAndStoreVideoFile } from './engine/videoCache';
import { colorsEqual } from './utils/color';
import {
  AttributionPlacement,
  buildProjectAttributionEntry,
  createMagicAttributionTextLayer,
} from './utils/magicAttribution';
import {
  ActiveEditorKind,
  loadSessionDocument,
  loadSessionUi,
  saveSessionDocument,
  saveSessionUi,
  SessionUiState,
} from './services/sessionState';
import {
  deleteCustomBrush,
  deleteCustomFont,
  deleteCustomTemplate,
  deleteProject,
  listCustomBrushes,
  listCustomFonts,
  listCustomTemplates,
  listPalettes,
  listProjects,
  saveCustomBrush,
  saveCustomFont,
  saveCustomTemplate,
  savePalette,
  saveProject,
} from './services/storage';
import {
  AdjustmentKind,
  AdjustmentLayer,
  AdjustmentParams,
  BrushLayer,
  BrushStroke,
  CanvasGuide,
  ChannelVisibilityState,
  ChartKind,
  ClipartAnimationSpec,
  CustomBrushPreset,
  CustomFontRecord,
  DEFAULT_FILTERS,
  DesignDocument,
  DesignPage,
  ExpertBrushSettings,
  ExpertReferenceState,
  ExpertToolId,
  FrameLayer,
  GradientSpec,
  ImageLayer,
  LayerAnimationSpec,
  LayerItem,
  PageAnimationPresetId,
  PageTransitionSpec,
  RasterLayer,
  SavedPalette,
  ShapeKind,
  ShapeLayer,
  StudioMode,
  StudioTab,
  SvgAssetLayer,
  SymmetryRulerConfig,
  TemplatePreset,
  TextLayer,
  VideoLayer,
} from './types/studio';
import { useBackHandler } from './utils/backStack';

function createDocFromTemplate(tpl: TemplatePreset): DesignDocument {
  const bg = JSON.parse(JSON.stringify(tpl.background));
  const layers = cloneTemplateLayers(tpl.layers);
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: tpl.title,
    width: tpl.width,
    height: tpl.height,
    background: bg,
    transparentBackground: false,
    layers,
    pages: [
      {
        id: 'page-1',
        title: 'Page 1',
        background: JSON.parse(JSON.stringify(bg)),
        transparentBackground: false,
        layers: cloneTemplateLayers(layers),
      },
    ],
    activePageIndex: 0,
    updatedAt: Date.now(),
  };
}

function createBlankDoc(width: number, height: number, title: string): DesignDocument {
  const bg = { type: 'solid' as const, color: '#FFFFFF' };
  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    width,
    height,
    background: bg,
    transparentBackground: false,
    layers: [],
    pages: [
      {
        id: 'page-1',
        title: 'Page 1',
        background: { ...bg },
        transparentBackground: false,
        layers: [],
      },
    ],
    activePageIndex: 0,
    updatedAt: Date.now(),
  };
}

const TOOL_TABS: Array<{ id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'assets', label: 'Assets', icon: ImagePlus },
  { id: 'draw', label: 'Draw', icon: Paintbrush },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'canvas', label: 'Canvas', icon: Palette },
];

export default function App() {
  const initialSessionDocRef = useRef<DesignDocument | null | undefined>(undefined);
  if (initialSessionDocRef.current === undefined) {
    initialSessionDocRef.current = loadSessionDocument();
  }
  const initialSessionUiRef = useRef<SessionUiState | null | undefined>(undefined);
  if (initialSessionUiRef.current === undefined) {
    initialSessionUiRef.current = loadSessionUi();
  }

  const isFirstTimeLaunch = !initialSessionDocRef.current && !initialSessionUiRef.current;

  const [doc, setDoc] = useState<DesignDocument>(() =>
    initialSessionDocRef.current ?? createBlankDoc(1080, 1080, 'Untitled Design')
  );
  const restoredUi =
    initialSessionUiRef.current && initialSessionUiRef.current.docId === doc.id
      ? initialSessionUiRef.current
      : null;

  const [viewScreen, setViewScreen] = useState<'home' | 'editor'>(() => {
    if (isFirstTimeLaunch) return 'home';
    return initialSessionUiRef.current?.viewScreen ?? 'editor';
  });
  const [hasOpenedEditor, setHasOpenedEditor] = useState<boolean>(() => {
    if (isFirstTimeLaunch) return false;
    if (typeof initialSessionUiRef.current?.hasOpenedEditor === 'boolean') {
      return initialSessionUiRef.current.hasOpenedEditor;
    }
    return Boolean(initialSessionDocRef.current);
  });
  const hasOpenedEditorRef = useRef(hasOpenedEditor);
  hasOpenedEditorRef.current = hasOpenedEditor;

  const validRestoredLayerId = (id: string | undefined | null, kind?: LayerItem['type']) => {
    if (!id) return null;
    const found = doc.layers.find((l) => l.id === id);
    if (!found) return null;
    if (kind && found.type !== kind) return null;
    return id;
  };

  const [past, setPast] = useState<DesignDocument[]>([]);
  const [future, setFuture] = useState<DesignDocument[]>([]);
  const docRef = useRef(doc);
  docRef.current = doc;

  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(() =>
    restoredUi
      ? restoredUi.selectedLayerIds.filter((id) => doc.layers.some((l) => l.id === id))
      : []
  );
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(() =>
    restoredUi ? !!restoredUi.multiSelectMode : false
  );
  const selectedLayerId = selectedLayerIds.length === 1 ? selectedLayerIds[0] : null;
  const setSelectedLayerId = useCallback((id: string | null) => {
    setSelectedLayerIds(id ? [id] : []);
    setMultiSelectMode(false);
  }, []);
  const [activeTab, setActiveTab] = useState<StudioTab | null>(() =>
    restoredUi ? restoredUi.activeTab : 'templates'
  );
  const [mobileSheet, setMobileSheet] = useState<StudioTab | 'inspector' | null>(() =>
    restoredUi ? restoredUi.mobileSheet : null
  );

  const [projects, setProjects] = useState<DesignDocument[]>([]);
  const [customTemplates, setCustomTemplates] = useState<TemplatePreset[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [customBrushes, setCustomBrushes] = useState<CustomBrushPreset[]>([]);
  const [palettes, setPalettes] = useState<SavedPalette[]>(DEFAULT_PALETTES);

  const [showExport, setShowExport] = useState<boolean>(() =>
    restoredUi ? !!restoredUi.showExport : false
  );
  const [templateMetaModal, setTemplateMetaModal] = useState<
    | { mode: 'create' }
    | { mode: 'edit'; template: TemplatePreset }
    | null
  >(null);
  const [showPresentation, setShowPresentation] = useState<boolean>(false);
  const [slidePreviewRunId, setSlidePreviewRunId] = useState<number | null>(null);
  const [inspectorTabRequest, setInspectorTabRequest] = useState<
    'style' | 'effects' | 'animate' | 'arrange' | undefined
  >(undefined);
  const [imageEditorLayerId, setImageEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'image'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'image')
      : null
  );
  const [svgEditorLayerId, setSvgEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'svg'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'svg')
      : null
  );
  const [frameEditorLayerId, setFrameEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'frame'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'frame')
      : null
  );
  const [textEditorLayerId, setTextEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'text'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'text')
      : null
  );
  const [shapeEditorLayerId, setShapeEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'shape'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'shape')
      : null
  );
  const [cropLayerId, setCropLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'crop'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'image')
      : null
  );
  const [cutoutLayerId, setCutoutLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'cutout'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId, 'image')
      : null
  );
  const [animationEditorLayerId, setAnimationEditorLayerId] = useState<string | null>(() =>
    restoredUi?.activeEditor?.kind === 'animate'
      ? validRestoredLayerId(restoredUi.activeEditor.layerId)
      : null
  );
  const inspectorSnapshotRef = useRef<LayerItem | null>(null);
  const framePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFrameCellRef = useRef<{ frameId: string; cellId: string } | null>(null);
  const [copiedStyle, setCopiedStyle] = useState<CopiedStylePayload | null>(null);
  const [layerClipboard, setLayerClipboard] = useState<LayerItem[]>([]);
  const [activeBrushLayerId, setActiveBrushLayerId] = useState<string | null>(() =>
    restoredUi?.activeBrushLayerId
      ? validRestoredLayerId(restoredUi.activeBrushLayerId, 'brush')
      : null
  );
  const activeBrushLayerIdRef = useRef<string | null>(null);
  activeBrushLayerIdRef.current = activeBrushLayerId;
  const [nudgeOpen, setNudgeOpen] = useState<boolean>(() =>
    restoredUi ? !!restoredUi.nudgeOpen : false
  );
  const [nudgeStep, setNudgeStep] = useState<1 | 10>(() =>
    restoredUi?.nudgeStep === 10 ? 10 : 1
  );
  const [eyedropperCallback, setEyedropperCallback] = useState<((hex: string) => void) | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('lumacanvas_snap_enabled') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleSnapping = useCallback(() => {
    setSnapEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('lumacanvas_snap_enabled', String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  const [drawSettings, setDrawSettings] = useState<DrawToolSettings>(
    () =>
      restoredUi?.drawSettings ?? {
        active: false,
        brushKind: 'pen',
        color: '#2563EB',
        size: 16,
        opacity: 1,
      }
  );

  /* ---- EXPERT STUDIO MODE STATE ---- */
  const [studioMode, setStudioMode] = useState<StudioMode>(
    () => restoredUi?.studioMode ?? 'design'
  );
  const [expertTool, setExpertTool] = useState<ExpertToolId>(
    () => restoredUi?.expertTool ?? 'brush'
  );
  const [expertBrush, setExpertBrush] = useState<ExpertBrushSettings>(() => ({
    ...DEFAULT_EXPERT_BRUSH_SETTINGS,
    ...(restoredUi?.expertBrush ?? {}),
  }));
  const [expertRuler, setExpertRuler] = useState<SymmetryRulerConfig>(
    () => restoredUi?.expertRuler ?? DEFAULT_EXPERT_RULER
  );
  const [expertPanel, setExpertPanel] = useState<
    'none' | 'tools' | 'brush' | 'color' | 'layers' | 'adjust' | 'rulers'
  >(() => restoredUi?.expertPanel ?? 'none');
  const [expertControlsHidden, setExpertControlsHidden] = useState(false);
  const autoCreatedEmptyRasterIdsRef = useRef<Set<string>>(new Set());
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== 'true';
    } catch {
      return false;
    }
  });
  const handleCompleteOnboarding = useCallback(() => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setShowOnboarding(false);
  }, []);
  const [editingMaskLayerId, setEditingMaskLayerId] = useState<string | null>(null);
  const [channelVisibility, setChannelVisibility] = useState<ChannelVisibilityState>({
    r: true,
    g: true,
    b: true,
    a: true,
  });
  const [pixelSelection, setPixelSelection] = useState<PixelSelectionState>(() =>
    createEmptySelection(doc.width, doc.height)
  );
  const [referenceState, setReferenceState] = useState<ExpertReferenceState>({
    visible: false,
    mode: 'canvas',
    imageDataUrl: null,
    x: 52,
    y: 16,
    width: 176,
    height: 140,
  });
  const [recentColors, setRecentColors] = useState<string[]>([
    '#3B82F6',
    '#EC4899',
    '#10B981',
    '#F59E0B',
    '#0F172A',
    '#FFFFFF',
  ]);
  const [expertRenderTick, setExpertRenderTick] = useState(0);
  const viewportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const getViewportCanvas = useCallback(() => viewportCanvasRef.current, []);
  const handleExportCanvasRef = useCallback((c: HTMLCanvasElement | null) => {
    viewportCanvasRef.current = c;
  }, []);

  // Automatically sync dark studio theme when Expert Mode is active inside editor
  useEffect(() => {
    const isDark = viewScreen === 'editor' && studioMode === 'expert';
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [viewScreen, studioMode]);

  // Reset pixel selection mask cleanly when artboard dimensions change
  useEffect(() => {
    setPixelSelection((prev) =>
      prev.width === doc.width && prev.height === doc.height
        ? prev
        : createEmptySelection(doc.width, doc.height)
    );
  }, [doc.id, doc.width, doc.height]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const storageReadyRef = useRef(false);
  const customFontsRef = useRef<CustomFontRecord[]>(customFonts);
  customFontsRef.current = customFonts;

  // Populate inspector snapshot on mount if mobile inspector sheet was restored open
  useEffect(() => {
    if (mobileSheet === 'inspector' && selectedLayerIds.length === 1 && !inspectorSnapshotRef.current) {
      const found = docRef.current.layers.find((l) => l.id === selectedLayerIds[0]);
      if (found) {
        inspectorSnapshotRef.current = JSON.parse(JSON.stringify(found)) as LayerItem;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load saved offline data from IndexedDB on mount without clobbering restored session doc
  useEffect(() => {
    (async () => {
      const [savedProjs, savedTpls, savedFonts, savedPals, savedBrushes] = await Promise.all([
        listProjects(),
        listCustomTemplates(),
        listCustomFonts(),
        listPalettes(),
        listCustomBrushes(),
      ]);

      for (const f of savedFonts) {
        await registerFontFace(f);
      }

      setCustomFonts(savedFonts);
      setCustomTemplates(savedTpls);
      setPalettes(savedPals);
      setCustomBrushes(savedBrushes);

      const sessionRestored = initialSessionDocRef.current;
      if (sessionRestored) {
        const currentDoc = docRef.current;
        const dbMatch = savedProjs.find((p) => p.id === currentDoc.id);
        let mergedProjects: DesignDocument[];
        if (dbMatch && (dbMatch.updatedAt ?? 0) > (currentDoc.updatedAt ?? 0)) {
          setDoc(dbMatch);
          mergedProjects = savedProjs;
        } else if (hasOpenedEditorRef.current) {
          if (!dbMatch || (currentDoc.updatedAt ?? 0) > (dbMatch.updatedAt ?? 0)) {
            saveProject(currentDoc);
          }
          mergedProjects = dbMatch
            ? savedProjs.map((p) => (p.id === currentDoc.id ? currentDoc : p))
            : [currentDoc, ...savedProjs];
        } else {
          mergedProjects = savedProjs;
        }
        setProjects(mergedProjects.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)));
      } else if (savedProjs.length > 0) {
        setProjects(savedProjs);
        setDoc(savedProjs[0]);
        setHasOpenedEditor(true);
      } else {
        setProjects([]);
      }
      storageReadyRef.current = true;
    })();
  }, []);

  // Refit flat TextLayer bounding boxes once bundled/custom fonts finish decoding (silent update, no undo entry)
  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    const refitLayers = (items: LayerItem[]): [LayerItem[], boolean] => {
      let changed = false;
      const next = items.map((l) => {
        if (l.type === 'text' && (l.curveAngle ?? 0) === 0) {
          const fitted = fitTextLayerHeight(l);
          if (fitted !== l) {
            changed = true;
            return fitted;
          }
          return l;
        }
        if (l.type === 'group') {
          const [children, cChanged] = refitLayers(l.children);
          if (cChanged) {
            changed = true;
            return { ...l, children };
          }
        }
        return l;
      });
      return [next, changed];
    };
    const runRefit = () => {
      if (!active) return;
      setDoc((prev) => {
        const [nextLayers, changed] = refitLayers(prev.layers);
        return changed ? { ...prev, layers: nextLayers } : prev;
      });
    };
    document.fonts.ready.then(runRefit);
    document.fonts.addEventListener?.('loadingdone', runRefit);
    return () => {
      active = false;
      document.fonts.removeEventListener?.('loadingdone', runRefit);
    };
  }, []);

  const activeEditor: { kind: ActiveEditorKind; layerId: string } | null = imageEditorLayerId
    ? { kind: 'image', layerId: imageEditorLayerId }
    : svgEditorLayerId
    ? { kind: 'svg', layerId: svgEditorLayerId }
    : frameEditorLayerId
    ? { kind: 'frame', layerId: frameEditorLayerId }
    : textEditorLayerId
    ? { kind: 'text', layerId: textEditorLayerId }
    : shapeEditorLayerId
    ? { kind: 'shape', layerId: shapeEditorLayerId }
    : cropLayerId
    ? { kind: 'crop', layerId: cropLayerId }
    : cutoutLayerId
    ? { kind: 'cutout', layerId: cutoutLayerId }
    : animationEditorLayerId
    ? { kind: 'animate', layerId: animationEditorLayerId }
    : null;

  const viewScreenRef = useRef(viewScreen);
  viewScreenRef.current = viewScreen;
  const activeEditorRef = useRef(activeEditor);
  activeEditorRef.current = activeEditor;
  const studioModeRef = useRef(studioMode);
  studioModeRef.current = studioMode;
  const channelVisibilityRef = useRef(channelVisibility);
  channelVisibilityRef.current = channelVisibility;

  const captureFastThumbnail = useCallback(
    async (current: DesignDocument, maxDim: number): Promise<string | undefined> => {
      const srcCanvas = viewportCanvasRef.current;
      if (
        srcCanvas &&
        viewScreenRef.current === 'editor' &&
        !activeEditorRef.current &&
        srcCanvas.width === current.width &&
        srcCanvas.height === current.height &&
        (studioModeRef.current !== 'expert' ||
          (channelVisibilityRef.current.r &&
            channelVisibilityRef.current.g &&
            channelVisibilityRef.current.b))
      ) {
        const scale = Math.min(maxDim / current.width, maxDim / current.height, 1);
        const w = Math.max(1, Math.round(current.width * scale));
        const h = Math.max(1, Math.round(current.height * scale));
        let thumbCanvas = thumbCanvasRef.current;
        if (!thumbCanvas) {
          thumbCanvas = document.createElement('canvas');
          thumbCanvasRef.current = thumbCanvas;
        }
        if (thumbCanvas.width !== w) thumbCanvas.width = w;
        if (thumbCanvas.height !== h) thumbCanvas.height = h;
        const tctx = thumbCanvas.getContext('2d');
        if (tctx) {
          tctx.clearRect(0, 0, w, h);
          tctx.imageSmoothingEnabled = true;
          tctx.imageSmoothingQuality = 'high';
          tctx.drawImage(srcCanvas, 0, 0, w, h);
          return current.transparentBackground
            ? thumbCanvas.toDataURL('image/png')
            : thumbCanvas.toDataURL('image/jpeg', 0.86);
        }
      }
      return renderDocumentThumbnail(current, maxDim);
    },
    []
  );

  // Auto-save current project to IndexedDB with debounced thumbnail generation
  useEffect(() => {
    if (!storageReadyRef.current || !hasOpenedEditor) return;
    const timer = setTimeout(async () => {
      const current = docRef.current;
      let thumb = current.thumbnailDataUrl;
      try {
        thumb = await captureFastThumbnail(current, 300);
      } catch {
        // ignore thumbnail error
      }
      const updated: DesignDocument = { ...current, thumbnailDataUrl: thumb };
      await saveProject(updated);
      setProjects((prev) => {
        const idx = prev.findIndex((p) => p.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const copy = [...prev];
        copy[idx] = updated;
        return copy.sort((a, b) => b.updatedAt - a.updatedAt);
      });
    }, 1100);
    return () => clearTimeout(timer);
  }, [doc, hasOpenedEditor, captureFastThumbnail]);

  const sessionUiState: SessionUiState = useMemo(
    () => ({
      docId: doc.id,
      viewScreen,
      hasOpenedEditor,
      studioMode,
      expertTool,
      expertBrush,
      expertRuler,
      expertPanel,
      activeTab,
      mobileSheet,
      selectedLayerIds,
      multiSelectMode,
      activeEditor,
      showExport,
      showProjectsHub: false,
      nudgeOpen,
      nudgeStep,
      drawSettings,
      activeBrushLayerId,
    }),
    [
      doc.id,
      viewScreen,
      hasOpenedEditor,
      studioMode,
      expertTool,
      expertBrush,
      expertRuler,
      expertPanel,
      activeTab,
      mobileSheet,
      selectedLayerIds,
      multiSelectMode,
      activeEditor,
      showExport,
      nudgeOpen,
      nudgeStep,
      drawSettings,
      activeBrushLayerId,
    ]
  );
  const sessionUiRef = useRef<SessionUiState>(sessionUiState);
  sessionUiRef.current = sessionUiState;

  // Persist current document and UI state on short debounce (with synchronous flush on hide/pagehide)
  useEffect(() => {
    if (!hasOpenedEditor) return;
    const timer = setTimeout(() => {
      saveSessionDocument(docRef.current);
    }, 450);
    return () => clearTimeout(timer);
  }, [doc, hasOpenedEditor]);

  useEffect(() => {
    const timer = setTimeout(() => {
      saveSessionUi(sessionUiRef.current);
    }, 120);
    return () => clearTimeout(timer);
  }, [sessionUiState]);

  // Flush IndexedDB + session state immediately when switching away, and skip already-loaded fonts on return
  useEffect(() => {
    const flushSave = () => {
      if (hasOpenedEditorRef.current) {
        saveSessionDocument(docRef.current);
      }
      saveSessionUi(sessionUiRef.current);
      if (storageReadyRef.current && hasOpenedEditorRef.current) {
        saveProject(docRef.current);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushSave();
      } else if (document.visibilityState === 'visible') {
        for (const f of customFontsRef.current) {
          const alreadyLoaded =
            typeof document !== 'undefined' &&
            'fonts' in document &&
            Array.from(document.fonts).some(
              (df) => df.family.replace(/['"]/g, '') === f.family
            );
          if (!alreadyLoaded) {
            registerFontFace(f);
          }
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushSave);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushSave);
    };
  }, []);

  const commitDocChange = useCallback(
    (
      updater: (prev: DesignDocument) => DesignDocument,
      recordHistory = true,
      syncActivePage = true
    ) => {
      setDoc((prev) => {
        const rawNext = updater(prev);
        const basePages: DesignPage[] =
          rawNext.pages && rawNext.pages.length > 0
            ? rawNext.pages
            : [
                {
                  id: 'page-1',
                  title: 'Page 1',
                  background: structuredClone(rawNext.background),
                  transparentBackground: rawNext.transparentBackground,
                  layers: rawNext.layers,
                },
              ];
        const activeIdx = Math.max(
          0,
          Math.min(basePages.length - 1, rawNext.activePageIndex ?? 0)
        );
        const syncedPages = syncActivePage
          ? basePages.map((pg, i) =>
              i === activeIdx
                ? {
                    ...pg,
                    background: rawNext.background,
                    transparentBackground: rawNext.transparentBackground,
                    layers: rawNext.layers,
                    guides: rawNext.guides,
                  }
                : pg
            )
          : basePages;
        const next: DesignDocument = {
          ...rawNext,
          pages: syncedPages,
          activePageIndex: activeIdx,
          updatedAt: Date.now(),
        };
        if (recordHistory) {
          const snapshot = prev.thumbnailDataUrl ? { ...prev, thumbnailDataUrl: undefined } : prev;
          setPast((p) => [...p.slice(-49), snapshot]);
          setFuture([]);
        }
        return next;
      });
    },
    []
  );

  const clearBuffersForDoc = useCallback((d: DesignDocument) => {
    for (const l of d.layers) {
      clearLiveBufferKey(`raster:${l.id}`);
      clearLiveBufferKey(`mask:${l.id}`);
    }
  }, []);

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1];
      clearBuffersForDoc(docRef.current);
      clearBuffersForDoc(previous);
      setFuture((f) => [docRef.current, ...f.slice(0, 49)]);
      setDoc(previous);
      return p.slice(0, -1);
    });
  }, [clearBuffersForDoc]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      clearBuffersForDoc(docRef.current);
      clearBuffersForDoc(next);
      setPast((p) => [...p.slice(-49), docRef.current]);
      setDoc(next);
      return f.slice(1);
    });
  }, [clearBuffersForDoc]);

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<LayerItem>, commitHistory = true) => {
      commitDocChange(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as LayerItem) : l)),
        }),
        commitHistory
      );
    },
    [commitDocChange]
  );

  const handleUpdateLayers = useCallback(
    (updates: LayerPatchItem[], commitHistory = true) => {
      commitDocChange((prev) => {
        if (updates.length === 0) return prev;
        const patchMap = new Map(updates.map((u) => [u.id, u.patch]));
        return {
          ...prev,
          layers: prev.layers.map((l) => {
            const p = patchMap.get(l.id);
            return p ? ({ ...l, ...p } as LayerItem) : l;
          }),
        };
      }, commitHistory);
    },
    [commitDocChange]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const orig = doc.layers.find((l) => l.id === id);
      if (!orig) return;
      const clone = cloneLayerWithFreshIds(orig, 28);
      clone.name = `${orig.name} Copy`;
      commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, clone] }));
      setSelectedLayerId(clone.id);
    },
    [doc.layers, commitDocChange, setSelectedLayerId]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      commitDocChange((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => l.id !== id),
      }));
      setSelectedLayerIds((prev) => prev.filter((item) => item !== id));
      if (selectedLayerId === id) {
        setMobileSheet(null);
      }
    },
    [commitDocChange, selectedLayerId]
  );

  const handleDuplicateSelected = useCallback(() => {
    const idSet = new Set(selectedLayerIds);
    const targets = doc.layers.filter((l) => idSet.has(l.id));
    if (targets.length === 0) return;
    const clones = targets.map((orig) => {
      const c = cloneLayerWithFreshIds(orig, 28);
      c.name = `${orig.name} Copy`;
      return c;
    });
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, ...clones] }));
    setSelectedLayerIds(clones.map((c) => c.id));
    setMultiSelectMode(false);
    showToast(`Duplicated ${clones.length} items`);
  }, [doc.layers, selectedLayerIds, commitDocChange, showToast]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedLayerIds.length === 0) return;
    const idSet = new Set(selectedLayerIds);
    const count = selectedLayerIds.length;
    commitDocChange((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => !idSet.has(l.id)),
    }));
    setSelectedLayerIds([]);
    setMultiSelectMode(false);
    setMobileSheet(null);
    showToast(count > 1 ? `Deleted ${count} items` : 'Deleted layer');
  }, [selectedLayerIds, commitDocChange, showToast]);

  const handleGroupSelected = useCallback(() => {
    const res = groupLayersInList(docRef.current.layers, selectedLayerIds);
    if (!res) return;
    commitDocChange((prev) => {
      const grouped = groupLayersInList(prev.layers, selectedLayerIds);
      return grouped ? { ...prev, layers: grouped.nextLayers } : prev;
    });
    setSelectedLayerIds([res.groupId]);
    setMultiSelectMode(false);
    showToast('Grouped layers');
  }, [selectedLayerIds, commitDocChange, showToast]);

  const handleUngroupLayer = useCallback(
    (groupId: string) => {
      const res = ungroupLayerInList(docRef.current.layers, groupId);
      if (!res) return;
      commitDocChange((prev) => {
        const ungrouped = ungroupLayerInList(prev.layers, groupId);
        return ungrouped ? { ...prev, layers: ungrouped.nextLayers } : prev;
      });
      setSelectedLayerIds(res.childIds);
      setMultiSelectMode(false);
      showToast('Ungrouped layers');
    },
    [commitDocChange, showToast]
  );

  const handleCopyLayers = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = docRef.current.layers.filter((l) => idSet.has(l.id));
      if (targets.length === 0) return;
      const snapshot = targets.map((l) => JSON.parse(JSON.stringify(l)) as LayerItem);
      setLayerClipboard(snapshot);
      showToast(snapshot.length > 1 ? `Copied ${snapshot.length} elements` : `Copied "${snapshot[0].name}"`);
    },
    [showToast]
  );

  const handlePasteLayers = useCallback(
    (docPos?: { x: number; y: number }) => {
      if (layerClipboard.length === 0) return;
      const bounds = getMultiLayerBounds(layerClipboard);
      const dx = docPos ? Math.round(docPos.x - (bounds.x + bounds.width / 2)) : 28;
      const dy = docPos ? Math.round(docPos.y - (bounds.y + bounds.height / 2)) : 28;
      const pasted = layerClipboard.map((orig) => {
        const clone = cloneLayerWithFreshIds(orig, 0);
        clone.x = Math.round(clone.x + dx);
        clone.y = Math.round(clone.y + dy);
        clone.name = orig.name.endsWith('Copy') ? orig.name : `${orig.name} Copy`;
        return clone;
      });
      commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, ...pasted] }));
      setSelectedLayerIds(pasted.map((l) => l.id));
      setMultiSelectMode(pasted.length > 1);
      setDrawSettings((s) => ({ ...s, active: false }));
      showToast(pasted.length > 1 ? `Pasted ${pasted.length} elements` : `Pasted "${pasted[0].name}"`);
    },
    [layerClipboard, commitDocChange, showToast]
  );

  const handleDuplicateLayersById = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = docRef.current.layers.filter((l) => idSet.has(l.id));
      if (targets.length === 0) return;
      const clones = targets.map((orig) => {
        const c = cloneLayerWithFreshIds(orig, 28);
        c.name = `${orig.name} Copy`;
        return c;
      });
      commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, ...clones] }));
      setSelectedLayerIds(clones.map((c) => c.id));
      setMultiSelectMode(clones.length > 1);
      showToast(clones.length > 1 ? `Duplicated ${clones.length} elements` : 'Duplicated layer');
    },
    [commitDocChange, showToast]
  );

  const handleDeleteLayersById = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      commitDocChange((prev) => ({
        ...prev,
        layers: prev.layers.filter((l) => !idSet.has(l.id)),
      }));
      setSelectedLayerIds((prev) => prev.filter((id) => !idSet.has(id)));
      setMultiSelectMode(false);
      setMobileSheet(null);
      setNudgeOpen(false);
      showToast(ids.length > 1 ? `Deleted ${ids.length} elements` : 'Deleted layer');
    },
    [commitDocChange, showToast]
  );

  const handleToggleLockLayer = useCallback(
    (id: string) => {
      const target = docRef.current.layers.find((l) => l.id === id);
      if (!target) return;
      const nextLocked = !target.locked;
      handleUpdateLayer(id, { locked: nextLocked }, true);
      showToast(nextLocked ? 'Layer locked' : 'Layer unlocked');
    },
    [handleUpdateLayer, showToast]
  );

  const handleOpenLayerEditor = useCallback(
    (id: string) => {
      const target = docRef.current.layers.find((l) => l.id === id);
      if (!target) return;
      setSelectedLayerIds([id]);
      setMultiSelectMode(false);
      if (target.type === 'image') setImageEditorLayerId(id);
      else if (target.type === 'svg') setSvgEditorLayerId(id);
      else if (target.type === 'frame') setFrameEditorLayerId(id);
      else if (target.type === 'text') setTextEditorLayerId(id);
      else if (target.type === 'shape') setShapeEditorLayerId(id);
      else {
        inspectorSnapshotRef.current = JSON.parse(JSON.stringify(target)) as LayerItem;
        setMobileSheet('inspector');
      }
    },
    []
  );

  const handleResizeArtboard = useCallback(
    (width: number, height: number, smartReflow: boolean) => {
      commitDocChange(
        (prev) => smartReflowDocument(prev, width, height, smartReflow),
        true,
        false
      );
      showToast(
        smartReflow
          ? `Resized to ${width}×${height} with smart reflow`
          : `Resized canvas to ${width}×${height}`
      );
    },
    [commitDocChange, showToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          if (selectedLayerId) {
            const target = docRef.current.layers.find((l) => l.id === selectedLayerId);
            if (target?.type === 'group') handleUngroupLayer(target.id);
          }
        } else if (selectedLayerIds.length >= 2) {
          handleGroupSelected();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && selectedLayerIds.length > 0) {
        e.preventDefault();
        handleCopyLayers(selectedLayerIds);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v' && layerClipboard.length > 0) {
        e.preventDefault();
        handlePasteLayers();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (e.key === 'Escape' && (selectedLayerIds.length > 0 || multiSelectMode || nudgeOpen)) {
        setSelectedLayerIds([]);
        setMultiSelectMode(false);
        setNudgeOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    selectedLayerId,
    selectedLayerIds,
    multiSelectMode,
    nudgeOpen,
    layerClipboard,
    handleCopyLayers,
    handlePasteLayers,
    handleGroupSelected,
    handleUngroupLayer,
    handleDeleteSelected,
  ]);

  const handleMoveLayer = useCallback(
    (id: string, dir: 'up' | 'down') => {
      commitDocChange((prev) => {
        const idx = prev.layers.findIndex((l) => l.id === id);
        if (idx === -1) return prev;
        const target = dir === 'up' ? idx + 1 : idx - 1;
        if (target < 0 || target >= prev.layers.length) return prev;
        const next = [...prev.layers];
        const [item] = next.splice(idx, 1);
        next.splice(target, 0, item);
        return { ...prev, layers: next };
      });
    },
    [commitDocChange]
  );

  const handleReorderLayer = useCallback(
    (fromIdx: number, toIdx: number) => {
      commitDocChange((prev) => {
        const next = [...prev.layers];
        const [item] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, item);
        return { ...prev, layers: next };
      });
    },
    [commitDocChange]
  );

  /* ---- LAYER CREATORS ---- */
  const addTextLayer = (
    preset: 'heading' | 'subheading' | 'body' | 'curved',
    fontFamily = 'Plus Jakarta Sans'
  ) => {
    const size =
      preset === 'heading' ? 84 : preset === 'subheading' ? 52 : preset === 'curved' ? 56 : 34;
    const w = preset === 'curved' ? Math.round(doc.width * 0.56) : Math.round(doc.width * 0.72);
    const layer: TextLayer = {
      id: `layer-${Date.now()}`,
      name:
        preset === 'heading'
          ? 'Heading'
          : preset === 'subheading'
          ? 'Subheading'
          : preset === 'curved'
          ? 'Curved Text'
          : 'Body Text',
      type: 'text',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - w) / 2),
      width: w,
      height: w,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      content:
        preset === 'heading'
          ? 'Your Headline'
          : preset === 'subheading'
          ? 'Add a clean subheading'
          : preset === 'curved'
          ? 'CIRCULAR STUDIO DESIGN'
          : 'Double-tap to edit your paragraph text.',
      fontFamily,
      fontSize: size,
      fontWeight: preset === 'body' ? 400 : 700,
      fontStyle: 'normal',
      underline: false,
      uppercase: preset === 'curved',
      textAlign: 'center',
      lineHeight: 1.2,
      letterSpacing: preset === 'curved' ? 4 : 0,
      fill: { type: 'solid', color: '#0F172A' },
      strokeColor: '#FFFFFF',
      strokeWidth: 0,
      shadowColor: 'rgba(15,23,42,0.25)',
      shadowBlur: 0,
      backgroundColor: 'transparent',
      backgroundPadding: 16,
      curveAngle: preset === 'curved' ? 180 : 0,
      curveStartAngle: 0,
    };
    if (preset !== 'curved') {
      layer.height = measureTextLayerHeight(layer);
      layer.y = Math.round((doc.height - layer.height) / 2);
    }
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addShapeLayer = (shapeKind: ShapeKind) => {
    const base = Math.round(Math.min(doc.width, doc.height) * 0.3);
    const w = shapeKind === 'line' ? Math.round(doc.width * 0.5) : shapeKind === 'badge' ? Math.round(base * 1.4) : base;
    const h = shapeKind === 'line' ? 24 : shapeKind === 'badge' ? Math.round(base * 0.45) : base;
    const layer: ShapeLayer = {
      id: `layer-${Date.now()}`,
      name: shapeKind.charAt(0).toUpperCase() + shapeKind.slice(1),
      type: 'shape',
      shapeKind,
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      fill: { type: 'solid', color: '#2563EB' },
      strokeColor: '#0F172A',
      strokeWidth: 0,
      cornerRadius: 20,
      filters: { ...DEFAULT_FILTERS },
    };
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addSvgLayer = (svgMarkup: string, title: string, clipartAnim?: ClipartAnimationSpec) => {
    const dims = getSvgDimensions(svgMarkup);
    const targetMax = Math.round(Math.min(doc.width, doc.height) * 0.34);
    const scale = targetMax / Math.max(dims.width, dims.height, 1);
    const w = Math.max(80, Math.round(dims.width * scale));
    const h = Math.max(80, Math.round(dims.height * scale));
    const layer: SvgAssetLayer = {
      id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: title,
      type: 'svg',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      svgMarkup,
      originalSvgMarkup: svgMarkup,
      colorMap: {},
      monochromeTint: null,
      filters: { ...DEFAULT_FILTERS },
      ...(clipartAnim && clipartAnim.kind !== 'none' ? { clipartAnim } : {}),
    };
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addImageLayer = (dataUrl: string, natW: number, natH: number, title: string) => {
    const targetMax = Math.round(Math.min(doc.width, doc.height) * 0.56);
    const scale = targetMax / Math.max(natW, natH, 1);
    const w = Math.max(80, Math.round(natW * scale));
    const h = Math.max(80, Math.round(natH * scale));
    const layer: ImageLayer = {
      id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: title,
      type: 'image',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      srcDataUrl: dataUrl,
      originalSrcDataUrl: dataUrl,
      naturalWidth: natW,
      naturalHeight: natH,
      filters: { ...DEFAULT_FILTERS },
      cornerRadius: 0,
      crop: { x: 0, y: 0, w: 1, h: 1 },
    };
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addVideoLayer = (
    payload: {
      mediaId: string;
      durationSec: number;
      naturalWidth: number;
      naturalHeight: number;
      posterDataUrl: string;
    },
    title: string
  ) => {
    const targetMax = Math.round(Math.min(doc.width, doc.height) * 0.64);
    const scale = targetMax / Math.max(payload.naturalWidth, payload.naturalHeight, 1);
    const w = Math.max(120, Math.round(payload.naturalWidth * scale));
    const h = Math.max(90, Math.round(payload.naturalHeight * scale));
    const layer: VideoLayer = {
      id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: title,
      type: 'video',
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      mediaId: payload.mediaId,
      posterDataUrl: payload.posterDataUrl,
      naturalWidth: payload.naturalWidth,
      naturalHeight: payload.naturalHeight,
      durationSec: payload.durationSec,
      trimStartSec: 0,
      trimEndSec: payload.durationSec,
      volume: 1,
      muted: true,
      loop: true,
      playing: true,
      cornerRadius: 0,
      filters: { ...DEFAULT_FILTERS },
    };
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addFrameLayer = (preset: FramePresetDefinition) => {
    const layer = createFrameLayer(preset, doc.width, doc.height);
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const addChartLayer = (kind: ChartKind) => {
    const layer = createChartLayer(kind, doc.width, doc.height);
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, layer] }));
    setSelectedLayerId(layer.id);
    setDrawSettings((s) => ({ ...s, active: false }));
    setMobileSheet(null);
  };

  const handleApplyStyle = useCallback(
    (style: StudioStylePreset, shuffleSeed: number, applyFonts: boolean) => {
      commitDocChange(
        (prev) => applyStudioStyleToDocument(prev, style, shuffleSeed, { applyFonts }),
        true
      );
      showToast(`Applied "${style.name}" style`);
    },
    [commitDocChange, showToast]
  );

  const handlePickFrameCellPhoto = useCallback((frameId: string, cellId: string) => {
    pendingFrameCellRef.current = { frameId, cellId };
    framePhotoInputRef.current?.click();
  }, []);

  const handleFramePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pendingFrameCellRef.current;
    pendingFrameCellRef.current = null;
    if (!file || !target) return;
    if (!file.type.startsWith('image/')) return;
    const dataUrl = await fileToDataUrl(file);
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 800 });
      img.onerror = () => resolve({ w: 800, h: 800 });
      img.src = dataUrl;
    });
    commitDocChange((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === target.frameId && l.type === 'frame'
          ? {
              ...l,
              cells: (l as FrameLayer).cells.map((c) =>
                c.id === target.cellId
                  ? {
                      ...c,
                      srcDataUrl: dataUrl,
                      naturalWidth: dims.w,
                      naturalHeight: dims.h,
                      offsetX: 0,
                      offsetY: 0,
                      zoom: 1,
                    }
                  : c
              ),
            }
          : l
      ),
    }));
    showToast('Inserted photo into frame');
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    for (const file of fileList) {
      const kind = inferAssetKind(file);
      const baseTitle = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Asset';

      if (kind === 'svg') {
        try {
          const text = await file.text();
          if (text.includes('<svg')) {
            addSvgLayer(text, baseTitle);
            showToast('SVG added to canvas');
          } else {
            showToast('Selected SVG file was invalid');
          }
        } catch {
          showToast('Could not read SVG file');
        }
      } else if (kind === 'video') {
        try {
          const payload = await probeAndStoreVideoFile(file);
          addVideoLayer(payload, baseTitle);
          showToast('Video added to canvas');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Could not load video file');
        }
      } else if (kind === 'image') {
        try {
          const dataUrl = await fileToDataUrl(file);
          const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
            const img = new Image();
            img.onload = () =>
              resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 800 });
            img.onerror = () => reject(new Error('decode_failed'));
            img.src = dataUrl;
          });
          addImageLayer(dataUrl, dims.w, dims.h, baseTitle);
          showToast('Image added to canvas');
        } catch {
          showToast(`Could not load "${file.name}"`);
        }
      } else {
        // Android providers occasionally omit both MIME type and extension; probe SVG then image
        try {
          const headText = await file.slice(0, 4096).text();
          if (headText.includes('<svg')) {
            const fullText = await file.text();
            addSvgLayer(fullText, baseTitle);
            showToast('SVG added to canvas');
            continue;
          }
          const dataUrl = await fileToDataUrl(file);
          const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
            const img = new Image();
            img.onload = () =>
              resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 800 });
            img.onerror = () => reject(new Error('unsupported'));
            img.src = dataUrl;
          });
          addImageLayer(dataUrl, dims.w, dims.h, baseTitle);
          showToast('Image added to canvas');
        } catch {
          showToast(`Unsupported file: "${file.name || 'asset'}"`);
        }
      }
    }
  };

  const handleCommitBrushStroke = (stroke: BrushStroke) => {
    commitDocChange((prev) => {
      const targetId = activeBrushLayerIdRef.current;
      const targetLayer = targetId
        ? (prev.layers.find(
            (l) => l.id === targetId && l.type === 'brush' && l.visible && !l.locked
          ) as BrushLayer | undefined)
        : undefined;

      if (targetLayer) {
        return {
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === targetLayer.id && l.type === 'brush'
              ? appendDocStrokeToBrushLayer(l, stroke)
              : l
          ),
        };
      }

      const brushCount = prev.layers.filter((l) => l.type === 'brush').length + 1;
      const fitted = fitNewBrushLayerToStroke(stroke);
      const newBrushLayer: BrushLayer = {
        id: `layer-brush-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: `Drawing ${brushCount}`,
        type: 'brush',
        x: fitted.x,
        y: fitted.y,
        width: fitted.width,
        height: fitted.height,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        blendMode: 'source-over',
        visible: true,
        locked: false,
        mask: 'none',
        strokes: [fitted.stroke],
        filters: { ...DEFAULT_FILTERS },
      };
      activeBrushLayerIdRef.current = newBrushLayer.id;
      setActiveBrushLayerId(newBrushLayer.id);
      return { ...prev, layers: [...prev.layers, newBrushLayer] };
    });
  };

  const handleNewBrushLayer = () => {
    const newBrushLayer: BrushLayer = {
      id: `layer-brush-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: `Drawing ${doc.layers.filter((l) => l.type === 'brush').length + 1}`,
      type: 'brush',
      x: 0,
      y: 0,
      width: doc.width,
      height: doc.height,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      blendMode: 'source-over',
      visible: true,
      locked: false,
      mask: 'none',
      strokes: [],
      filters: { ...DEFAULT_FILTERS },
    };
    activeBrushLayerIdRef.current = newBrushLayer.id;
    setActiveBrushLayerId(newBrushLayer.id);
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, newBrushLayer] }));
    setDrawSettings((s) => ({ ...s, active: true }));
    setMobileSheet(null);
    showToast(`Started ${newBrushLayer.name}`);
  };

  const allPalettes: SavedPalette[] = useMemo(() => {
    const extracted = extractDocumentPalette(doc);
    if (extracted.colors.length === 0 && extracted.gradients.length === 0) {
      return palettes;
    }
    const docPal: SavedPalette = {
      id: 'palette-document',
      name: 'Document Colors',
      colors: extracted.colors,
      gradients: extracted.gradients,
    };
    return [docPal, ...palettes.filter((p) => p.id !== 'palette-document')];
  }, [doc, palettes]);

  const handleSaveToPalette = async (item: string | GradientSpec) => {
    const customPal =
      palettes.find((p) => p.id === 'palette-user') ?? {
        id: 'palette-user',
        name: 'My Brand Palette',
        colors: [],
        gradients: [],
      };
    const nextPal: SavedPalette =
      typeof item === 'string'
        ? {
            ...customPal,
            colors: customPal.colors.some((c) => colorsEqual(c, item))
              ? customPal.colors
              : [item, ...customPal.colors],
          }
        : {
            ...customPal,
            gradients: [item, ...customPal.gradients.slice(0, 7)],
          };
    await savePalette(nextPal);
    setPalettes((prev) => {
      const exists = prev.some((p) => p.id === nextPal.id);
      return exists ? prev.map((p) => (p.id === nextPal.id ? nextPal : p)) : [nextPal, ...prev];
    });
    showToast('Saved to My Brand Palette');
  };

  const handleRemoveFromPalette = useCallback(
    async (paletteId: string, hex: string) => {
      if (paletteId !== 'palette-user' && paletteId !== 'palette-custom') return;
      const existing = palettes.find((p) => p.id === paletteId);
      if (!existing) return;
      const nextPal: SavedPalette = {
        ...existing,
        colors: existing.colors.filter((c) => !colorsEqual(c, hex)),
      };
      await savePalette(nextPal);
      setPalettes((prev) => prev.map((p) => (p.id === paletteId ? nextPal : p)));
      showToast('Removed color from My Brand Palette');
    },
    [palettes, showToast]
  );

  const handleApplyTemplate = (tpl: TemplatePreset) => {
    const next = createDocFromTemplate(tpl);
    commitDocChange(() => next, true);
    setHasOpenedEditor(true);
    setActiveBrushLayerId(null);
    setSelectedLayerId(null);
    setMobileSheet(null);
    showToast(`Loaded "${tpl.title}"`);
  };

  const handleGoHome = useCallback(() => {
    const current = docRef.current;
    let fastThumbPromise: Promise<string | undefined> | null = null;
    if (hasOpenedEditorRef.current) {
      saveSessionDocument(current);
      fastThumbPromise = captureFastThumbnail(current, 320).catch(() => current.thumbnailDataUrl);
    }

    setMobileSheet(null);
    setShowExport(false);
    setNudgeOpen(false);
    setExpertControlsHidden(false);
    setViewScreen('home');

    if (!hasOpenedEditorRef.current || !fastThumbPromise) return;
    (async () => {
      const thumb = (await fastThumbPromise) ?? current.thumbnailDataUrl;
      const updated: DesignDocument = { ...current, thumbnailDataUrl: thumb };
      setDoc((prev) => (prev.id === updated.id ? { ...prev, thumbnailDataUrl: thumb } : prev));
      await saveProject(updated);
      setProjects((prev) => {
        const idx = prev.findIndex((p) => p.id === updated.id);
        if (idx === -1) return [updated, ...prev];
        const copy = [...prev];
        copy[idx] = updated;
        return copy.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
      });
    })();
  }, [captureFastThumbnail]);

  const handleOpenProjectFromHome = useCallback(
    (proj: DesignDocument) => {
      setDoc(proj);
      setPast([]);
      setFuture([]);
      setSelectedLayerId(null);
      setActiveBrushLayerId(null);
      setMobileSheet(null);
      setDrawSettings((s) => ({ ...s, active: false }));
      setHasOpenedEditor(true);
      setViewScreen('editor');
    },
    [setSelectedLayerId]
  );

  const handleCreateBlankFromHome = useCallback(
    (width: number, height: number, title: string) => {
      const bg = { type: 'solid' as const, color: '#FFFFFF' };
      const blank: DesignDocument = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        width,
        height,
        background: bg,
        transparentBackground: false,
        layers: [],
        pages: [
          {
            id: 'page-1',
            title: 'Page 1',
            background: { type: 'solid', color: '#FFFFFF' },
            transparentBackground: false,
            layers: [],
          },
        ],
        activePageIndex: 0,
        updatedAt: Date.now(),
      };
      setDoc(blank);
      setPast([]);
      setFuture([]);
      setSelectedLayerId(null);
      setActiveBrushLayerId(null);
      setMobileSheet(null);
      setDrawSettings((s) => ({ ...s, active: false }));
      setHasOpenedEditor(true);
      setViewScreen('editor');
      saveProject(blank);
      setProjects((prev) => [blank, ...prev]);
    },
    [setSelectedLayerId]
  );

  const handleApplyTemplateFromHome = useCallback(
    (tpl: TemplatePreset) => {
      const next = createDocFromTemplate(tpl);
      setDoc(next);
      setPast([]);
      setFuture([]);
      setSelectedLayerId(null);
      setActiveBrushLayerId(null);
      setMobileSheet(null);
      setDrawSettings((s) => ({ ...s, active: false }));
      setHasOpenedEditor(true);
      setViewScreen('editor');
      saveProject(next);
      setProjects((prev) => [next, ...prev]);
      showToast(`Loaded "${tpl.title}"`);
    },
    [setSelectedLayerId, showToast]
  );

  const handleDuplicateProjectFromHome = useCallback(
    async (proj: DesignDocument) => {
      const clonedPages = proj.pages?.map((pg, idx) => ({
        ...pg,
        id: `page-${Date.now()}-${idx}`,
        background: JSON.parse(JSON.stringify(pg.background)),
        layers: cloneTemplateLayers(pg.layers),
      }));
      const copyDoc: DesignDocument = {
        ...proj,
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `${proj.title || 'Untitled Design'} Copy`,
        background: JSON.parse(JSON.stringify(proj.background)),
        layers: cloneTemplateLayers(proj.layers),
        pages: clonedPages,
        updatedAt: Date.now(),
      };
      await saveProject(copyDoc);
      setProjects((prev) => [copyDoc, ...prev]);
      showToast(`Duplicated "${proj.title || 'Untitled Design'}"`);
    },
    [showToast]
  );

  const handleDeleteProjectFromHome = useCallback(
    async (id: string) => {
      await deleteProject(id);
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.id !== id);
        if (docRef.current.id === id) {
          if (remaining.length > 0) {
            setDoc(remaining[0]);
          } else {
            setHasOpenedEditor(false);
          }
        }
        return remaining;
      });
      showToast('Deleted project');
    },
    [showToast]
  );

  const handleImportProjectFromHome = useCallback(
    (imported: DesignDocument) => {
      setDoc(imported);
      setPast([]);
      setFuture([]);
      setSelectedLayerId(null);
      setActiveBrushLayerId(null);
      setMobileSheet(null);
      setHasOpenedEditor(true);
      setViewScreen('editor');
      saveProject(imported);
      setProjects((prev) => [imported, ...prev]);
      showToast(`Imported "${imported.title}"`);
    },
    [setSelectedLayerId, showToast]
  );

  const existingTemplateTags = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const tpl of customTemplates) {
      for (const raw of tpl.styleTags ?? []) {
        const clean = raw.trim();
        const key = clean.toLowerCase();
        if (!clean || seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
      }
    }
    return out;
  }, [customTemplates]);

  const handleSaveAsTemplate = () => {
    setTemplateMetaModal({ mode: 'create' });
  };

  const handleSaveTemplateMeta = async (values: TemplateMetaFormValues) => {
    if (!templateMetaModal) return;
    if (templateMetaModal.mode === 'create') {
      const tpl: TemplatePreset = {
        id: `tpl-custom-${Date.now()}`,
        title: values.title,
        description: values.description || undefined,
        category: values.category,
        styleTags: values.styleTags.length > 0 ? values.styleTags : undefined,
        width: doc.width,
        height: doc.height,
        background: JSON.parse(JSON.stringify(doc.background)),
        layers: cloneTemplateLayers(doc.layers),
        isCustom: true,
      };
      await saveCustomTemplate(tpl);
      setCustomTemplates((prev) => [tpl, ...prev]);
      setTemplateMetaModal(null);
      showToast('Saved current design as offline template');
    } else {
      const updated: TemplatePreset = {
        ...templateMetaModal.template,
        title: values.title,
        description: values.description || undefined,
        category: values.category,
        styleTags: values.styleTags.length > 0 ? values.styleTags : undefined,
      };
      await saveCustomTemplate(updated);
      setCustomTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTemplateMetaModal(null);
      showToast('Updated template details');
    }
  };

  const handleCopyStyle = useCallback(
    (layer: LayerItem) => {
      const payload: CopiedStylePayload = {
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        mask: layer.mask,
        outline: layer.outline ? { ...layer.outline } : undefined,
        dropShadow: layer.dropShadow ? { ...layer.dropShadow } : undefined,
      };
      if (layer.type === 'text') {
        payload.fill = JSON.parse(JSON.stringify(layer.fill));
        payload.fontFamily = layer.fontFamily;
        payload.fontSize = layer.fontSize;
        payload.fontWeight = layer.fontWeight;
        payload.textEffect = layer.textEffect ? { ...layer.textEffect } : undefined;
      } else if (layer.type === 'shape') {
        payload.fill = JSON.parse(JSON.stringify(layer.fill));
        payload.filters = { ...layer.filters };
      } else if (layer.type !== 'group' && 'filters' in layer) {
        payload.filters = { ...layer.filters };
      }
      setCopiedStyle(payload);
      showToast('Copied layer style');
    },
    [showToast]
  );

  const handlePasteStyle = useCallback(
    (layer: LayerItem) => {
      if (!copiedStyle) return;
      const patch: Partial<LayerItem> = {
        opacity: copiedStyle.opacity,
        blendMode: copiedStyle.blendMode,
        mask: copiedStyle.mask,
        outline: copiedStyle.outline ? { ...copiedStyle.outline } : undefined,
        dropShadow: copiedStyle.dropShadow ? { ...copiedStyle.dropShadow } : undefined,
      };
      if (layer.type === 'text') {
        if (copiedStyle.fill) {
          (patch as Partial<TextLayer>).fill = JSON.parse(JSON.stringify(copiedStyle.fill));
        }
        if (copiedStyle.fontFamily) {
          (patch as Partial<TextLayer>).fontFamily = copiedStyle.fontFamily;
        }
        if (copiedStyle.fontSize) {
          (patch as Partial<TextLayer>).fontSize = copiedStyle.fontSize;
        }
        if (copiedStyle.fontWeight) {
          (patch as Partial<TextLayer>).fontWeight = copiedStyle.fontWeight;
        }
        if (copiedStyle.textEffect) {
          (patch as Partial<TextLayer>).textEffect = { ...copiedStyle.textEffect };
        }
      } else if (layer.type === 'shape') {
        if (copiedStyle.fill) {
          (patch as Partial<ShapeLayer>).fill = JSON.parse(JSON.stringify(copiedStyle.fill));
        }
        if (copiedStyle.filters) {
          (patch as Partial<ShapeLayer>).filters = { ...copiedStyle.filters };
        }
      } else if (layer.type !== 'group' && layer.type !== 'chart' && copiedStyle.filters) {
        (patch as Partial<ImageLayer | SvgAssetLayer | BrushLayer | FrameLayer>).filters = {
          ...copiedStyle.filters,
        };
      }
      handleUpdateLayer(layer.id, patch, true);
      showToast('Applied copied style');
    },
    [copiedStyle, handleUpdateLayer, showToast]
  );

  /* ---- MULTI-PAGE & PRESENTATION MANAGEMENT ---- */
  const docPages: DesignPage[] =
    doc.pages && doc.pages.length > 0
      ? doc.pages
      : [
          {
            id: 'page-1',
            title: 'Page 1',
            background: doc.background,
            transparentBackground: doc.transparentBackground,
            layers: doc.layers,
            guides: doc.guides,
            transition: doc.activeTransition,
            durationSec: doc.pageDurationSec,
            notes: doc.pageNotes,
            animationPresetId: doc.pageAnimationPresetId,
          },
        ];
  const activePageIndex = Math.max(0, Math.min(docPages.length - 1, doc.activePageIndex ?? 0));

  const getSyncedPages = (d: DesignDocument): DesignPage[] => {
    const base =
      d.pages && d.pages.length > 0
        ? d.pages
        : [
            {
              id: 'page-1',
              title: 'Page 1',
              background: d.background,
              transparentBackground: d.transparentBackground,
              layers: d.layers,
              guides: d.guides,
              transition: d.activeTransition,
              durationSec: d.pageDurationSec,
              notes: d.pageNotes,
              animationPresetId: d.pageAnimationPresetId,
            },
          ];
    const idx = Math.max(0, Math.min(base.length - 1, d.activePageIndex ?? 0));
    return base.map((pg, i) =>
      i === idx
        ? {
            ...pg,
            background: d.background,
            transparentBackground: d.transparentBackground,
            layers: d.layers,
            guides: d.guides,
            transition: d.activeTransition ?? pg.transition,
            durationSec: d.pageDurationSec ?? pg.durationSec,
            notes: d.pageNotes ?? pg.notes,
            animationPresetId: d.pageAnimationPresetId ?? pg.animationPresetId,
          }
        : pg
    );
  };

  const handleSwitchPage = (targetIdx: number) => {
    setSlidePreviewRunId(null);
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const idx = Math.max(0, Math.min(synced.length - 1, targetIdx));
        const target = synced[idx];
        return {
          ...prev,
          pages: synced,
          activePageIndex: idx,
          background: JSON.parse(JSON.stringify(target.background)),
          transparentBackground: target.transparentBackground,
          layers: target.layers,
          guides: target.guides ?? [],
          activeTransition: target.transition,
          pageDurationSec: target.durationSec ?? 5,
          pageNotes: target.notes ?? '',
          pageAnimationPresetId: target.animationPresetId ?? 'none',
        };
      },
      false,
      false
    );
    setSelectedLayerId(null);
  };

  const handleAddPage = () => {
    setSlidePreviewRunId(null);
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const newPage: DesignPage = {
          id: `page-${Date.now()}`,
          title: `Page ${synced.length + 1}`,
          background: { type: 'solid', color: '#FFFFFF' },
          transparentBackground: false,
          layers: [],
          guides: [],
          transition: prev.activeTransition,
          durationSec: prev.pageDurationSec ?? 5,
          notes: '',
          animationPresetId: 'none',
        };
        const nextPages = [...synced, newPage];
        return {
          ...prev,
          pages: nextPages,
          activePageIndex: nextPages.length - 1,
          background: newPage.background,
          transparentBackground: newPage.transparentBackground,
          layers: [],
          guides: [],
          activeTransition: newPage.transition,
          pageDurationSec: newPage.durationSec,
          pageNotes: '',
          pageAnimationPresetId: 'none',
        };
      },
      true,
      false
    );
    setSelectedLayerId(null);
    showToast('Added new slide');
  };

  const handleDuplicatePage = (idx: number) => {
    setSlidePreviewRunId(null);
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const source = synced[idx];
        if (!source) return prev;
        const clonedPage: DesignPage = {
          id: `page-${Date.now()}`,
          title: `${source.title} Copy`,
          background: JSON.parse(JSON.stringify(source.background)),
          transparentBackground: source.transparentBackground,
          layers: cloneTemplateLayers(source.layers),
          guides: source.guides ? (JSON.parse(JSON.stringify(source.guides)) as CanvasGuide[]) : [],
          transition: source.transition ? { ...source.transition } : undefined,
          durationSec: source.durationSec ?? 5,
          notes: source.notes ?? '',
          animationPresetId: source.animationPresetId ?? 'none',
        };
        const nextPages = [...synced];
        nextPages.splice(idx + 1, 0, clonedPage);
        return {
          ...prev,
          pages: nextPages,
          activePageIndex: idx + 1,
          background: clonedPage.background,
          transparentBackground: clonedPage.transparentBackground,
          layers: clonedPage.layers,
          guides: clonedPage.guides ?? [],
          activeTransition: clonedPage.transition,
          pageDurationSec: clonedPage.durationSec ?? 5,
          pageNotes: clonedPage.notes ?? '',
          pageAnimationPresetId: clonedPage.animationPresetId ?? 'none',
        };
      },
      true,
      false
    );
    setSelectedLayerId(null);
    showToast('Duplicated slide');
  };

  const handleDeletePage = (idx: number) => {
    setSlidePreviewRunId(null);
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        if (synced.length <= 1) return prev;
        const nextPages = synced.filter((_, i) => i !== idx);
        const nextIdx = Math.max(0, Math.min(nextPages.length - 1, idx));
        const active = nextPages[nextIdx];
        return {
          ...prev,
          pages: nextPages,
          activePageIndex: nextIdx,
          background: active.background,
          transparentBackground: active.transparentBackground,
          layers: active.layers,
          guides: active.guides ?? [],
          activeTransition: active.transition,
          pageDurationSec: active.durationSec ?? 5,
          pageNotes: active.notes ?? '',
          pageAnimationPresetId: active.animationPresetId ?? 'none',
        };
      },
      true,
      false
    );
    setSelectedLayerId(null);
  };

  const handleMovePage = (idx: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? idx - 1 : idx + 1;
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        if (target < 0 || target >= synced.length) return prev;
        const nextPages = [...synced];
        const [moved] = nextPages.splice(idx, 1);
        nextPages.splice(target, 0, moved);
        const curActive = Math.max(0, Math.min(synced.length - 1, prev.activePageIndex ?? 0));
        let nextActive = curActive;
        if (curActive === idx) nextActive = target;
        else if (curActive === target) nextActive = idx;
        return {
          ...prev,
          pages: nextPages,
          activePageIndex: nextActive,
        };
      },
      true,
      false
    );
  };

  const triggerSlidePreview = useCallback(() => {
    setSelectedLayerId(null);
    setMobileSheet(null);
    setSlidePreviewRunId((n) => (n ? n + 1 : 1));
  }, [setSelectedLayerId]);

  const handleUpdatePresentationPageLayers = useCallback(
    (pageId: string, nextLayers: LayerItem[]) => {
      commitDocChange(
        (prev) => {
          const synced = getSyncedPages(prev);
          const activeIdx = Math.max(0, Math.min(synced.length - 1, prev.activePageIndex ?? 0));
          const nextPages = synced.map((pg) =>
            pg.id === pageId ? { ...pg, layers: nextLayers } : pg
          );
          const targetIsActive = synced[activeIdx]?.id === pageId;
          return {
            ...prev,
            pages: nextPages,
            ...(targetIsActive ? { layers: nextLayers } : {}),
          };
        },
        true,
        false
      );
    },
    [commitDocChange]
  );

  const handleApplyCombinationPreset = (
    presetId: PageAnimationPresetId,
    applyToAllPages: boolean,
    pairRecommendedTransition: boolean,
    targetPageId?: string
  ) => {
    const presetMeta = PAGE_COMBINATION_PRESETS.find((p) => p.id === presetId);
    const pairedTransition: PageTransitionSpec | undefined = pairRecommendedTransition
      ? {
          ...(docRef.current.activeTransition ?? DEFAULT_PAGE_TRANSITION),
          kind: presetMeta?.recommendedTransition ?? 'none',
        }
      : undefined;

    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const activeIdx = Math.max(0, Math.min(synced.length - 1, prev.activePageIndex ?? 0));
        const targetIdx = targetPageId
          ? Math.max(
              0,
              synced.findIndex((p) => p.id === targetPageId)
            )
          : activeIdx;
        const resolvedIdx = targetIdx >= 0 ? targetIdx : activeIdx;
        const nextPages = synced.map((pg, i) => {
          if (!applyToAllPages && i !== resolvedIdx) return pg;
          return {
            ...pg,
            layers: applyPageAnimationCombination(pg.layers, presetId),
            animationPresetId: presetId,
            ...(pairedTransition ? { transition: { ...pairedTransition } } : {}),
          };
        });
        const nextActive = nextPages[activeIdx];
        return {
          ...prev,
          pages: nextPages,
          layers: nextActive.layers,
          pageAnimationPresetId: nextActive.animationPresetId ?? presetId,
          ...(pairedTransition && (applyToAllPages || resolvedIdx === activeIdx)
            ? { activeTransition: pairedTransition }
            : {}),
        };
      },
      true,
      false
    );
    triggerSlidePreview();
    showToast(
      applyToAllPages
        ? `Applied "${presetMeta?.label ?? 'Preset'}" to all slides`
        : `Applied "${presetMeta?.label ?? 'Preset'}" to slide`
    );
  };

  const handleUpdatePageTransition = (
    transition: PageTransitionSpec,
    applyToAllPages = false,
    targetPageId?: string
  ) => {
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const activeIdx = Math.max(0, Math.min(synced.length - 1, prev.activePageIndex ?? 0));
        const targetIdx = targetPageId
          ? synced.findIndex((p) => p.id === targetPageId)
          : activeIdx;
        const resolvedIdx = targetIdx >= 0 ? targetIdx : activeIdx;
        const nextPages = synced.map((pg, i) =>
          applyToAllPages || i === resolvedIdx ? { ...pg, transition: { ...transition } } : pg
        );
        return {
          ...prev,
          pages: nextPages,
          ...(applyToAllPages || resolvedIdx === activeIdx
            ? { activeTransition: { ...transition } }
            : {}),
        };
      },
      true,
      false
    );
    if (applyToAllPages) {
      showToast('Applied transition to all slides');
    }
  };

  const handleUpdatePageDuration = (sec: number, applyToAllPages = false) => {
    commitDocChange(
      (prev) => {
        const synced = getSyncedPages(prev);
        const activeIdx = Math.max(0, Math.min(synced.length - 1, prev.activePageIndex ?? 0));
        const nextPages = synced.map((pg, i) =>
          applyToAllPages || i === activeIdx ? { ...pg, durationSec: sec } : pg
        );
        return {
          ...prev,
          pages: nextPages,
          pageDurationSec: sec,
        };
      },
      true,
      false
    );
    if (applyToAllPages) {
      showToast(`Set ${sec}s timing across all slides`);
    }
  };

  const handleUpdatePageNotes = (notes: string) => {
    commitDocChange(
      (prev) => ({
        ...prev,
        pageNotes: notes,
      }),
      false,
      false
    );
  };

  const handleApplyAnimationToAllOnSlide = (anim: LayerAnimationSpec) => {
    commitDocChange(
      (prev) => ({
        ...prev,
        layers: prev.layers.map((l, idx) =>
          l.type === 'adjustment'
            ? l
            : {
                ...l,
                animation: {
                  ...anim,
                  delayMs: anim.enter === 'none' ? 0 : idx * 140,
                },
              }
        ),
      }),
      true,
      false
    );
    triggerSlidePreview();
    showToast('Applied animation across slide elements');
  };

  const selectedLayers = doc.layers.filter((l) => selectedLayerIds.includes(l.id));
  const selectedLayer = selectedLayers.length === 1 ? selectedLayers[0] : null;
  const imageEditorLayer =
    (doc.layers.find((l) => l.id === imageEditorLayerId && l.type === 'image') as
      | ImageLayer
      | undefined) ?? null;
  const svgEditorLayer =
    (doc.layers.find((l) => l.id === svgEditorLayerId && l.type === 'svg') as
      | SvgAssetLayer
      | undefined) ?? null;
  const frameEditorLayer =
    (doc.layers.find((l) => l.id === frameEditorLayerId && l.type === 'frame') as
      | FrameLayer
      | undefined) ?? null;
  const textEditorLayer =
    (doc.layers.find((l) => l.id === textEditorLayerId && l.type === 'text') as
      | TextLayer
      | undefined) ?? null;
  const shapeEditorLayer =
    (doc.layers.find((l) => l.id === shapeEditorLayerId && l.type === 'shape') as
      | ShapeLayer
      | undefined) ?? null;
  const cropLayer =
    (doc.layers.find((l) => l.id === cropLayerId && l.type === 'image') as ImageLayer | undefined) ??
    null;
  const cutoutLayer =
    (doc.layers.find((l) => l.id === cutoutLayerId && l.type === 'image') as ImageLayer | undefined) ??
    null;
  const animationEditorLayer =
    doc.layers.find((l) => l.id === animationEditorLayerId) ?? null;

  const openMobileInspector = useCallback(
    (requestedTab: 'style' | 'effects' | 'animate' | 'arrange' = 'style') => {
      if (selectedLayer) {
        inspectorSnapshotRef.current = JSON.parse(JSON.stringify(selectedLayer)) as LayerItem;
      }
      setInspectorTabRequest(requestedTab);
      setMobileSheet('inspector');
    },
    [selectedLayer]
  );

  const confirmMobileInspector = useCallback(() => {
    inspectorSnapshotRef.current = null;
    setMobileSheet(null);
  }, []);

  const cancelMobileInspector = useCallback(() => {
    const snap = inspectorSnapshotRef.current;
    if (snap) {
      handleUpdateLayer(snap.id, snap, true);
    }
    inspectorSnapshotRef.current = null;
    setMobileSheet(null);
  }, [handleUpdateLayer]);

  const startPresentation = useCallback(() => {
    setMobileSheet(null);
    setSlidePreviewRunId(null);
    setShowPresentation(true);
  }, []);

  const closePresentation = useCallback(() => {
    setShowPresentation(false);
  }, []);

  // Hardware/Browser Back Button Stack: editor modals handle their own Back-to-Confirm at priority 52
  useBackHandler(showExport, () => setShowExport(false), 55);
  useBackHandler(!!cropLayer, () => setCropLayerId(null), 50);
  useBackHandler(!!cutoutLayer, () => setCutoutLayerId(null), 50);
  useBackHandler(
    mobileSheet !== null,
    () => {
      if (mobileSheet === 'inspector') {
        confirmMobileInspector();
      } else {
        setMobileSheet(null);
      }
    },
    30
  );
  useBackHandler(showOnboarding, handleCompleteOnboarding, 60);
  useBackHandler(
    studioMode === 'expert' && expertControlsHidden,
    () => setExpertControlsHidden(false),
    35
  );
  useBackHandler(
    studioMode === 'expert' && expertPanel !== 'none',
    () => setExpertPanel('none'),
    30
  );
  useBackHandler(nudgeOpen, () => setNudgeOpen(false), 30);
  useBackHandler(
    drawSettings.active,
    () => setDrawSettings((s) => ({ ...s, active: false })),
    25
  );
  useBackHandler(!!eyedropperCallback, () => setEyedropperCallback(null), 25);
  useBackHandler(multiSelectMode, () => setMultiSelectMode(false), 20);
  useBackHandler(selectedLayerIds.length > 0, () => setSelectedLayerId(null), 15);
  useBackHandler(
    viewScreen === 'editor' && studioMode === 'expert',
    () => {
      setStudioMode('design');
      setExpertPanel('none');
      setExpertControlsHidden(false);
    },
    12
  );
  useBackHandler(viewScreen === 'editor', handleGoHome, 10);

  useEffect(() => {
    if (selectedLayers.length === 0 && nudgeOpen) {
      setNudgeOpen(false);
    }
  }, [selectedLayers.length, nudgeOpen]);

  const activeBrushLayerName = useMemo(() => {
    if (!activeBrushLayerId) return null;
    const found = doc.layers.find((l) => l.id === activeBrushLayerId && l.type === 'brush');
    return found ? found.name : null;
  }, [activeBrushLayerId, doc.layers]);

  const nudgeSelectedLayers = useCallback(
    (dx: number, dy: number) => {
      if (selectedLayers.length === 0) return;
      const updates: LayerPatchItem[] = selectedLayers
        .filter((l) => !l.locked)
        .map((l) => ({
          id: l.id,
          patch: { x: Math.round(l.x + dx), y: Math.round(l.y + dy) },
        }));
      if (updates.length > 0) {
        handleUpdateLayers(updates, true);
      }
    },
    [selectedLayers, handleUpdateLayers]
  );

  /* ---- EXPERT STUDIO HANDLERS ---- */
  const pushRecentColor = useCallback((hex: string) => {
    const up = hex.toUpperCase();
    setRecentColors((prev) => [up, ...prev.filter((c) => c !== up)].slice(0, 12));
  }, []);

  const handleSetExpertColor = useCallback(
    (hex: string) => {
      const up = hex.toUpperCase();
      setExpertBrush((b) => ({ ...b, color: up }));
      pushRecentColor(up);
    },
    [pushRecentColor]
  );

  const handleSwapExpertColors = useCallback(() => {
    setExpertBrush((b) => ({
      ...b,
      color: b.secondaryColor,
      secondaryColor: b.color,
    }));
  }, []);

  const convertLayerToRasterSync = useCallback((layer: LayerItem): RasterLayer => {
    const pad =
      layer.type === 'shape' && layer.strokeWidth > 0 ? Math.ceil(layer.strokeWidth / 2) : 0;
    const baseW = Math.max(1, Math.round(layer.width));
    const baseH = Math.max(1, Math.round(layer.height));
    const w = baseW + pad * 2;
    const h = baseH + pad * 2;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (octx) {
      const localCopy = {
        ...structuredClone(layer),
        x: pad,
        y: pad,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        blendMode: 'source-over',
        layerMask: undefined,
        outline: undefined,
        dropShadow: undefined,
      } as LayerItem;
      drawLayer(octx, localCopy);
    }
    const dataUrl = off.toDataURL('image/png');
    const newId =
      layer.type === 'raster'
        ? layer.id
        : `layer-raster-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setLiveBufferCanvas(`raster:${newId}`, off, dataUrl, false);
    return {
      id: newId,
      name: layer.type === 'raster' ? layer.name : `${layer.name} (Pixel)`,
      type: 'raster',
      x: layer.x - pad,
      y: layer.y - pad,
      width: w,
      height: h,
      rotation: layer.rotation,
      flipX: layer.flipX,
      flipY: layer.flipY,
      opacity: layer.opacity,
      blendMode: layer.blendMode,
      visible: layer.visible,
      locked: layer.locked,
      mask: 'none',
      outline: layer.outline ? structuredClone(layer.outline) : undefined,
      dropShadow: layer.dropShadow ? structuredClone(layer.dropShadow) : undefined,
      clippedToPrevious: layer.clippedToPrevious,
      layerMask: layer.layerMask ? structuredClone(layer.layerMask) : undefined,
      srcDataUrl: dataUrl,
      naturalWidth: w,
      naturalHeight: h,
      alphaLock: false,
      filters: { ...DEFAULT_FILTERS },
    };
  }, []);

  const handleAddPixelLayer = useCallback(() => {
    const count = docRef.current.layers.filter((l) => l.type === 'raster').length + 1;
    const nl = createBlankRasterLayer(docRef.current.width, docRef.current.height, `Pixel Layer ${count}`);
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, nl] }));
    setSelectedLayerIds([nl.id]);
    setEditingMaskLayerId(null);
    showToast(`Added ${nl.name}`);
  }, [commitDocChange, showToast]);

  const handleAddAdjustmentLayer = useCallback(
    (kind: AdjustmentKind, clipped = false) => {
      const curDoc = docRef.current;
      const adj = createDefaultAdjustmentLayer(kind, curDoc.width, curDoc.height, clipped);
      commitDocChange((prev) => {
        const idx = selectedLayerId ? prev.layers.findIndex((l) => l.id === selectedLayerId) : -1;
        if (idx >= 0) {
          const next = [...prev.layers];
          next.splice(idx + 1, 0, adj);
          return { ...prev, layers: next };
        }
        return { ...prev, layers: [...prev.layers, adj] };
      });
      setSelectedLayerIds([adj.id]);
      setEditingMaskLayerId(null);
      setExpertPanel('adjust');
      showToast(`Added ${adj.name} adjustment`);
    },
    [commitDocChange, selectedLayerId, showToast]
  );

  const handleToggleLayerMask = useCallback(
    (id: string) => {
      const layer = docRef.current.layers.find((l) => l.id === id);
      if (!layer) return;
      if (layer.layerMask) {
        const nextEnabled = !layer.layerMask.enabled;
        handleUpdateLayer(id, { layerMask: { ...layer.layerMask, enabled: nextEnabled } }, true);
        return;
      }
      const fillWhite = !(pixelSelection.hasSelection);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(layer.width));
      c.height = Math.max(1, Math.round(layer.height));
      const mctx = c.getContext('2d');
      if (mctx) {
        if (pixelSelection.hasSelection) {
          mctx.fillStyle = '#000000';
          mctx.fillRect(0, 0, c.width, c.height);
          const selImg = mctx.createImageData(c.width, c.height);
          for (let y = 0; y < c.height; y++) {
            for (let x = 0; x < c.width; x++) {
              const dx = Math.round(layer.x + x);
              const dy = Math.round(layer.y + y);
              const v =
                dx >= 0 && dy >= 0 && dx < pixelSelection.width && dy < pixelSelection.height
                  ? pixelSelection.mask[dy * pixelSelection.width + dx]
                  : 0;
              const i4 = (y * c.width + x) * 4;
              selImg.data[i4] = v;
              selImg.data[i4 + 1] = v;
              selImg.data[i4 + 2] = v;
              selImg.data[i4 + 3] = 255;
            }
          }
          mctx.putImageData(selImg, 0, 0);
        } else {
          mctx.fillStyle = fillWhite ? '#FFFFFF' : '#000000';
          mctx.fillRect(0, 0, c.width, c.height);
        }
      }
      const dataUrl = pixelSelection.hasSelection
        ? c.toDataURL('image/png')
        : createBlankMaskDataUrl(c.width, c.height, true);
      handleUpdateLayer(
        id,
        {
          layerMask: {
            dataUrl,
            enabled: true,
            inverted: false,
            linked: true,
          },
        },
        true
      );
      setEditingMaskLayerId(id);
      showToast('Added layer mask');
    },
    [handleUpdateLayer, pixelSelection, showToast]
  );

  const handleInvertLayerMask = useCallback(
    (id: string) => {
      const layer = docRef.current.layers.find((l) => l.id === id);
      if (!layer?.layerMask) return;
      handleUpdateLayer(
        id,
        { layerMask: { ...layer.layerMask, inverted: !layer.layerMask.inverted } },
        true
      );
    },
    [handleUpdateLayer]
  );

  const handleRemoveLayerMask = useCallback(
    (id: string) => {
      clearLiveBufferKey(`mask:${id}`);
      handleUpdateLayer(id, { layerMask: undefined }, true);
      if (editingMaskLayerId === id) setEditingMaskLayerId(null);
      showToast('Removed layer mask');
    },
    [editingMaskLayerId, handleUpdateLayer, showToast]
  );

  const handleRasterizeLayers = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = docRef.current.layers.filter(
        (l) => idSet.has(l.id) && l.type !== 'raster' && l.type !== 'adjustment'
      );
      if (targets.length === 0) return;
      try {
        await ensureAllDocumentImagesLoaded({
          ...docRef.current,
          layers: targets,
        });
      } catch {
        // proceed with cached assets
      }
      const convertedMap = new Map<string, RasterLayer>();
      for (const target of targets) {
        convertedMap.set(target.id, convertLayerToRasterSync(target));
      }
      commitDocChange((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => convertedMap.get(l.id) ?? l),
      }));
      const newIds = targets.map((t) => convertedMap.get(t.id)!.id);
      setSelectedLayerIds(newIds);
      if (editingMaskLayerId && convertedMap.has(editingMaskLayerId)) {
        setEditingMaskLayerId(convertedMap.get(editingMaskLayerId)!.id);
      }
      showToast(
        targets.length === 1
          ? `Rasterized "${targets[0].name}"`
          : `Rasterized ${targets.length} layers`
      );
    },
    [commitDocChange, convertLayerToRasterSync, editingMaskLayerId, showToast]
  );

  const handleRasterizeLayer = useCallback(
    (id: string) => {
      void handleRasterizeLayers([id]);
    },
    [handleRasterizeLayers]
  );

  const handleMergeDownLayer = useCallback(
    (id: string) => {
      const layers = docRef.current.layers;
      const idx = layers.findIndex((l) => l.id === id);
      if (idx <= 0) return;
      const upper = layers[idx];
      const lower = layers[idx - 1];
      if (upper.type === 'adjustment' || lower.type === 'adjustment') {
        showToast('Convert or apply adjustment before merging');
        return;
      }
      const c = document.createElement('canvas');
      c.width = docRef.current.width;
      c.height = docRef.current.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      drawLayer(ctx, lower);
      drawLayer(ctx, upper);
      const dataUrl = c.toDataURL('image/png');
      const merged: RasterLayer = {
        id: `layer-raster-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: lower.name,
        type: 'raster',
        x: 0,
        y: 0,
        width: docRef.current.width,
        height: docRef.current.height,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        blendMode: lower.blendMode,
        visible: true,
        locked: false,
        mask: 'none',
        srcDataUrl: dataUrl,
        naturalWidth: docRef.current.width,
        naturalHeight: docRef.current.height,
        alphaLock: false,
        filters: { ...DEFAULT_FILTERS },
      };
      setLiveBufferCanvas(`raster:${merged.id}`, c, dataUrl, false);
      commitDocChange((prev) => {
        const next = [...prev.layers];
        next.splice(idx - 1, 2, merged);
        return { ...prev, layers: next };
      });
      setSelectedLayerIds([merged.id]);
      setEditingMaskLayerId(null);
      showToast('Merged layers down');
    },
    [commitDocChange, showToast]
  );

  const handleMergeSelectedLayers = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      const targets = docRef.current.layers.filter(
        (l) => idSet.has(l.id) && l.type !== 'adjustment'
      );
      if (targets.length < 2) {
        showToast('Select at least 2 layers to merge');
        return;
      }
      try {
        await ensureAllDocumentImagesLoaded({
          ...docRef.current,
          layers: targets,
        });
      } catch {
        // proceed with cached assets
      }
      const c = document.createElement('canvas');
      c.width = docRef.current.width;
      c.height = docRef.current.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      for (const layer of targets) {
        drawLayer(ctx, layer);
      }
      const dataUrl = c.toDataURL('image/png');
      const topTarget = targets[targets.length - 1];
      const merged: RasterLayer = {
        id: `layer-raster-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: `${topTarget.name} (Merged)`,
        type: 'raster',
        x: 0,
        y: 0,
        width: docRef.current.width,
        height: docRef.current.height,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        blendMode: topTarget.blendMode,
        visible: true,
        locked: false,
        mask: 'none',
        srcDataUrl: dataUrl,
        naturalWidth: docRef.current.width,
        naturalHeight: docRef.current.height,
        alphaLock: false,
        filters: { ...DEFAULT_FILTERS },
      };
      setLiveBufferCanvas(`raster:${merged.id}`, c, dataUrl, false);
      const mergedIdSet = new Set(targets.map((t) => t.id));
      commitDocChange((prev) => {
        const lastIdx = prev.layers.reduce(
          (acc, l, idx) => (mergedIdSet.has(l.id) ? idx : acc),
          -1
        );
        const remaining = prev.layers.filter((l) => !mergedIdSet.has(l.id));
        const insertAt = Math.max(0, lastIdx - (targets.length - 1));
        remaining.splice(insertAt, 0, merged);
        return { ...prev, layers: remaining };
      });
      setSelectedLayerIds([merged.id]);
      setMultiSelectMode(false);
      setEditingMaskLayerId(null);
      showToast(`Merged ${targets.length} layers`);
    },
    [commitDocChange, showToast]
  );

  const handleEnsureExpertPaintTarget = useCallback((): {
    layer: RasterLayer;
    isMask: boolean;
    bufferKey: string;
    bufferCanvas: HTMLCanvasElement;
  } | null => {
    const curDoc = docRef.current;
    if (editingMaskLayerId) {
      const maskedLayer = curDoc.layers.find((l) => l.id === editingMaskLayerId && l.layerMask);
      if (maskedLayer?.layerMask && !maskedLayer.locked) {
        const key = `mask:${maskedLayer.id}`;
        const buf = getLiveBufferCanvas(
          key,
          Math.max(1, Math.round(maskedLayer.width)),
          Math.max(1, Math.round(maskedLayer.height)),
          maskedLayer.layerMask.dataUrl
        );
        return {
          layer: maskedLayer as unknown as RasterLayer,
          isMask: true,
          bufferKey: key,
          bufferCanvas: buf,
        };
      }
    }

    const activeSel = selectedLayerId
      ? curDoc.layers.find((l) => l.id === selectedLayerId)
      : [...curDoc.layers]
          .reverse()
          .find(
            (l) =>
              selectedLayerIds.includes(l.id) &&
              (l.type === 'raster' || l.type === 'image') &&
              l.visible &&
              !l.locked
          );

    if (activeSel?.type === 'raster' && activeSel.visible && !activeSel.locked) {
      const key = `raster:${activeSel.id}`;
      const buf = getLiveBufferCanvas(
        key,
        activeSel.naturalWidth || activeSel.width,
        activeSel.naturalHeight || activeSel.height,
        activeSel.srcDataUrl
      );
      return { layer: activeSel, isMask: false, bufferKey: key, bufferCanvas: buf };
    }

    // If user selected a photo layer and tries to paint/liquify/retouch, rasterize it cleanly in place
    if (activeSel?.type === 'image' && activeSel.visible && !activeSel.locked) {
      const converted = convertLayerToRasterSync(activeSel);
      commitDocChange((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === activeSel.id ? converted : l)),
      }));
      setSelectedLayerIds([converted.id]);
      const key = `raster:${converted.id}`;
      const buf = getLiveBufferCanvas(key, converted.width, converted.height, converted.srcDataUrl);
      return { layer: converted, isMask: false, bufferKey: key, bufferCanvas: buf };
    }

    // Otherwise reuse topmost unlocked visible raster layer or spawn a new full-canvas pixel layer
    const topRaster = [...curDoc.layers]
      .reverse()
      .find((l): l is RasterLayer => l.type === 'raster' && l.visible && !l.locked);
    if (topRaster && !activeSel) {
      setSelectedLayerIds([topRaster.id]);
      const key = `raster:${topRaster.id}`;
      const buf = getLiveBufferCanvas(
        key,
        topRaster.naturalWidth || topRaster.width,
        topRaster.naturalHeight || topRaster.height,
        topRaster.srcDataUrl
      );
      return { layer: topRaster, isMask: false, bufferKey: key, bufferCanvas: buf };
    }

    const count = curDoc.layers.filter((l) => l.type === 'raster').length + 1;
    const fresh = createBlankRasterLayer(curDoc.width, curDoc.height, `Pixel Layer ${count}`);
    autoCreatedEmptyRasterIdsRef.current.add(fresh.id);
    commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, fresh] }), false);
    setSelectedLayerIds([fresh.id]);
    const key = `raster:${fresh.id}`;
    const buf = getLiveBufferCanvas(key, fresh.width, fresh.height, fresh.srcDataUrl);
    return { layer: fresh, isMask: false, bufferKey: key, bufferCanvas: buf };
  }, [commitDocChange, convertLayerToRasterSync, editingMaskLayerId, selectedLayerId, selectedLayerIds]);

  const pruneEmptyAutoRasterLayers = useCallback(() => {
    const ids = autoCreatedEmptyRasterIdsRef.current;
    if (ids.size === 0) return;
    const dropSet = new Set(ids);
    ids.clear();
    setDoc((prev) => {
      const filtered = prev.layers.filter((l) => !dropSet.has(l.id));
      if (filtered.length === prev.layers.length) return prev;
      return { ...prev, layers: filtered };
    });
    setSelectedLayerIds((prev) => prev.filter((id) => !dropSet.has(id)));
  }, []);

  const handleAbortEmptyExpertTarget = useCallback((layerId: string) => {
    if (!autoCreatedEmptyRasterIdsRef.current.has(layerId)) return;
    autoCreatedEmptyRasterIdsRef.current.delete(layerId);
    setDoc((prev) => {
      const filtered = prev.layers.filter((l) => l.id !== layerId);
      if (filtered.length === prev.layers.length) return prev;
      return { ...prev, layers: filtered };
    });
    setSelectedLayerIds((prev) => prev.filter((id) => id !== layerId));
  }, []);

  useEffect(() => {
    if (studioMode !== 'expert') {
      pruneEmptyAutoRasterLayers();
      setExpertControlsHidden(false);
    }
  }, [studioMode, pruneEmptyAutoRasterLayers]);

  const handleCommitExpertBuffer = useCallback(
    (layerId: string, isMask: boolean, dataUrl: string) => {
      if (isMask) {
        const layer = docRef.current.layers.find((l) => l.id === layerId);
        if (!layer?.layerMask) return;
        const key = `mask:${layerId}`;
        const curBuf =
          peekLiveBufferCanvas(key) ??
          getLiveBufferCanvas(key, Math.round(layer.width), Math.round(layer.height), dataUrl);
        primeCanvasDataUrlCache(dataUrl, curBuf);
        setLiveBufferCanvas(key, curBuf, dataUrl, false);
        handleUpdateLayer(
          layerId,
          { layerMask: { ...layer.layerMask, dataUrl } },
          true
        );
      } else {
        autoCreatedEmptyRasterIdsRef.current.delete(layerId);
        const layer = docRef.current.layers.find((l) => l.id === layerId);
        if (layer?.type === 'raster') {
          const key = `raster:${layerId}`;
          const curBuf =
            peekLiveBufferCanvas(key) ??
            getLiveBufferCanvas(
              key,
              layer.naturalWidth || layer.width,
              layer.naturalHeight || layer.height,
              dataUrl
            );
          primeCanvasDataUrlCache(dataUrl, curBuf);
          setLiveBufferCanvas(key, curBuf, dataUrl, false);
          handleUpdateLayer(layerId, { srcDataUrl: dataUrl } as Partial<RasterLayer>, true);
        }
      }
    },
    [handleUpdateLayer]
  );

  const handleCommitExpertBleedLayer = useCallback(
    (payload: CroppedBleedLayerPayload): string | null => {
      const safeW = Math.max(1, Math.round(payload.width));
      const safeH = Math.max(1, Math.round(payload.height));
      const curDoc = docRef.current;

      if (payload.replaceLayerId) {
        const existing = curDoc.layers.find(
          (l): l is RasterLayer => l.id === payload.replaceLayerId && l.type === 'raster'
        );
        if (existing) {
          const key = `raster:${existing.id}`;
          primeCanvasDataUrlCache(payload.dataUrl, payload.canvas);
          setLiveBufferCanvas(key, payload.canvas, payload.dataUrl, false);
          commitDocChange(
            (prev) => ({
              ...prev,
              layers: prev.layers.map((l) =>
                l.id === existing.id
                  ? ({
                      ...l,
                      x: payload.x,
                      y: payload.y,
                      width: safeW,
                      height: safeH,
                      naturalWidth: safeW,
                      naturalHeight: safeH,
                      rotation: 0,
                      flipX: false,
                      flipY: false,
                      perspectiveOffsets: undefined,
                      srcDataUrl: payload.dataUrl,
                    } as RasterLayer)
                  : l
              ),
            }),
            true
          );
          return existing.id;
        }
      }

      const BLEED_TOOL_LABELS: Record<string, string> = {
        brush: 'Brush Bleed',
        smudge: 'Smudge Bleed',
        blur: 'Blur Bleed',
        clone: 'Clone Stamp',
        heal: 'Healing Patch',
        bucket: 'Bucket Fill',
        gradient: 'Gradient Bleed',
        liquify: 'Liquify Warp',
      };
      const baseLabel = BLEED_TOOL_LABELS[payload.tool] ?? 'Pixel Bleed';
      const existingCount = curDoc.layers.filter(
        (l) => l.name === baseLabel || l.name.startsWith(`${baseLabel} `)
      ).length;
      const layerName = existingCount > 0 ? `${baseLabel} ${existingCount + 1}` : baseLabel;

      const newLayer: RasterLayer = {
        ...createBlankRasterLayer(safeW, safeH, layerName),
        x: payload.x,
        y: payload.y,
        width: safeW,
        height: safeH,
        naturalWidth: safeW,
        naturalHeight: safeH,
        srcDataUrl: payload.dataUrl,
      };
      const key = `raster:${newLayer.id}`;
      primeCanvasDataUrlCache(payload.dataUrl, payload.canvas);
      setLiveBufferCanvas(key, payload.canvas, payload.dataUrl, false);
      commitDocChange(
        (prev) => ({
          ...prev,
          layers: [...prev.layers, newLayer],
        }),
        true
      );
      setSelectedLayerIds([newLayer.id]);
      return newLayer.id;
    },
    [commitDocChange]
  );

  const handleApplyDestructivePixelFilter = useCallback(
    async (kind: DestructivePixelFilterKind, amount: number) => {
      const target = docRef.current.layers.find((l) => l.id === selectedLayerId);
      if (!target) return;
      let raster: RasterLayer;
      if (target.type === 'raster') {
        raster = target;
      } else if (target.type === 'image') {
        raster = convertLayerToRasterSync(target);
      } else {
        return;
      }
      const buf = await ensureLiveBufferLoaded(
        `raster:${raster.id}`,
        raster.naturalWidth || raster.width,
        raster.naturalHeight || raster.height,
        raster.srcDataUrl
      );
      applyDestructiveFilter(buf, kind, amount);
      const nextUrl = buf.toDataURL('image/png');
      setLiveBufferCanvas(`raster:${raster.id}`, buf, nextUrl, false);
      const updatedRaster: RasterLayer = { ...raster, srcDataUrl: nextUrl };
      commitDocChange((prev) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === target.id ? updatedRaster : l)),
      }));
      setSelectedLayerIds([updatedRaster.id]);
      showToast('Applied pixel filter');
    },
    [commitDocChange, convertLayerToRasterSync, selectedLayerId, showToast]
  );

  const handleSelectionAction = useCallback(
    async (action: 'deselect' | 'invert' | 'feather' | 'fill' | 'clear' | 'copy' | 'cut' | 'to-mask' | 'toggle-quick-mask') => {
      if (action === 'deselect') {
        setPixelSelection(createEmptySelection(docRef.current.width, docRef.current.height));
        return;
      }
      if (action === 'invert') {
        setPixelSelection((prev) => invertSelection(prev));
        return;
      }
      if (action === 'feather') {
        setPixelSelection((prev) => featherSelection(prev, Math.max(4, expertBrush.selectionFeather || 8)));
        showToast('Feathered selection');
        return;
      }
      if (action === 'toggle-quick-mask') {
        setPixelSelection((prev) => ({ ...prev, quickMask: !prev.quickMask }));
        return;
      }
      if (action === 'to-mask') {
        const target = docRef.current.layers.find((l) => l.id === selectedLayerId);
        if (target) {
          handleToggleLayerMask(target.id);
          setPixelSelection(createEmptySelection(docRef.current.width, docRef.current.height));
        }
        return;
      }
      if (!pixelSelection.hasSelection) return;
      const target = handleEnsureExpertPaintTarget();
      if (!target) return;
      const buf = await ensureLiveBufferLoaded(
        target.bufferKey,
        target.bufferCanvas.width,
        target.bufferCanvas.height,
        target.layer.srcDataUrl
      );
      const bctx = buf.getContext('2d');
      if (!bctx) return;

      if (action === 'fill') {
        const w = buf.width;
        const h = buf.height;
        const img = bctx.getImageData(0, 0, w, h);
        const d = img.data;
        const hex = expertBrush.color.replace('#', '');
        const r = parseInt(hex.slice(0, 2), 16) || 0;
        const g = parseInt(hex.slice(2, 4), 16) || 0;
        const b = parseInt(hex.slice(4, 6), 16) || 0;
        const op = expertBrush.opacity;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const dx = Math.round(target.layer.x + x);
            const dy = Math.round(target.layer.y + y);
            const s =
              dx >= 0 && dy >= 0 && dx < pixelSelection.width && dy < pixelSelection.height
                ? pixelSelection.mask[dy * pixelSelection.width + dx] / 255
                : 0;
            if (s <= 0.01) continue;
            const i = (y * w + x) * 4;
            const a = s * op;
            d[i] = Math.round(d[i] * (1 - a) + r * a);
            d[i + 1] = Math.round(d[i + 1] * (1 - a) + g * a);
            d[i + 2] = Math.round(d[i + 2] * (1 - a) + b * a);
            d[i + 3] = Math.min(255, Math.round(d[i + 3] + (255 - d[i + 3]) * a));
          }
        }
        bctx.putImageData(img, 0, 0);
        handleCommitExpertBuffer(target.layer.id, target.isMask, buf.toDataURL('image/png'));
        showToast('Filled selection');
      } else if (action === 'clear' || action === 'cut' || action === 'copy') {
        const w = buf.width;
        const h = buf.height;
        const img = bctx.getImageData(0, 0, w, h);
        const d = img.data;
        if (action === 'copy' || action === 'cut') {
          const ext = document.createElement('canvas');
          ext.width = w;
          ext.height = h;
          const ectx = ext.getContext('2d');
          if (ectx) {
            const extImg = ectx.createImageData(w, h);
            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const dx = Math.round(target.layer.x + x);
                const dy = Math.round(target.layer.y + y);
                const s =
                  dx >= 0 && dy >= 0 && dx < pixelSelection.width && dy < pixelSelection.height
                    ? pixelSelection.mask[dy * pixelSelection.width + dx] / 255
                    : 0;
                if (s <= 0.01) continue;
                const i = (y * w + x) * 4;
                extImg.data[i] = d[i];
                extImg.data[i + 1] = d[i + 1];
                extImg.data[i + 2] = d[i + 2];
                extImg.data[i + 3] = Math.round(d[i + 3] * s);
                if (action === 'cut') {
                  d[i + 3] = Math.round(d[i + 3] * (1 - s));
                }
              }
            }
            ectx.putImageData(extImg, 0, 0);
            if (action === 'cut') {
              bctx.putImageData(img, 0, 0);
              handleCommitExpertBuffer(target.layer.id, target.isMask, buf.toDataURL('image/png'));
            }
            const extUrl = ext.toDataURL('image/png');
            const extracted: RasterLayer = {
              ...createBlankRasterLayer(w, h, `${target.layer.name} Selection`),
              x: target.layer.x,
              y: target.layer.y,
              srcDataUrl: extUrl,
            };
            setLiveBufferCanvas(`raster:${extracted.id}`, ext, extUrl, false);
            commitDocChange((prev) => ({ ...prev, layers: [...prev.layers, extracted] }));
            setSelectedLayerIds([extracted.id]);
            showToast(action === 'cut' ? 'Cut selection to layer' : 'Copied selection to layer');
          }
        } else {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dx = Math.round(target.layer.x + x);
              const dy = Math.round(target.layer.y + y);
              const s =
                dx >= 0 && dy >= 0 && dx < pixelSelection.width && dy < pixelSelection.height
                  ? pixelSelection.mask[dy * pixelSelection.width + dx] / 255
                  : 0;
              if (s <= 0.01) continue;
              const i = (y * w + x) * 4;
              d[i + 3] = Math.round(d[i + 3] * (1 - s));
            }
          }
          bctx.putImageData(img, 0, 0);
          handleCommitExpertBuffer(target.layer.id, target.isMask, buf.toDataURL('image/png'));
          showToast('Cleared selection');
        }
      }
    },
    [
      commitDocChange,
      expertBrush.color,
      expertBrush.opacity,
      expertBrush.selectionFeather,
      handleCommitExpertBuffer,
      handleEnsureExpertPaintTarget,
      handleToggleLayerMask,
      pixelSelection,
      selectedLayerId,
      showToast,
    ]
  );

  const renderToolContent = (tab: StudioTab) => {
    switch (tab) {
      case 'templates':
        return (
          <TemplatesPanel
            customTemplates={customTemplates}
            onApplyTemplate={handleApplyTemplate}
            onSaveAsTemplate={handleSaveAsTemplate}
            onEditCustomTemplate={(tpl) => setTemplateMetaModal({ mode: 'edit', template: tpl })}
            onApplyStyle={handleApplyStyle}
            onDeleteCustomTemplate={async (id) => {
              await deleteCustomTemplate(id);
              setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
            }}
          />
        );
      case 'text':
        return (
          <TextPanel
            customFonts={customFonts}
            onAddText={addTextLayer}
            onUploadFont={async (rec) => {
              await registerFontFace(rec);
              await saveCustomFont(rec);
              setCustomFonts((prev) => [rec, ...prev]);
              showToast(`Installed font "${rec.family}"`);
            }}
            onDeleteCustomFont={async (id) => {
              await deleteCustomFont(id);
              setCustomFonts((prev) => prev.filter((f) => f.id !== id));
            }}
            selectedTextFont={selectedLayer?.type === 'text' ? selectedLayer.fontFamily : null}
            onApplyFontToSelected={(family) => {
              if (selectedLayer?.type === 'text') {
                const fitted = fitTextLayerHeight({ ...selectedLayer, fontFamily: family });
                handleUpdateLayer(
                  selectedLayer.id,
                  { fontFamily: family, x: fitted.x, y: fitted.y, height: fitted.height },
                  true
                );
              }
            }}
          />
        );
      case 'assets':
        return (
          <AssetsPanel
            onAddShape={addShapeLayer}
            onAddSvg={addSvgLayer}
            onAddImage={addImageLayer}
            onAddFrame={addFrameLayer}
            onAddChart={addChartLayer}
            onUploadFiles={handleUploadFiles}
          />
        );
      case 'draw':
        return (
          <DrawPanel
            settings={drawSettings}
            customBrushes={customBrushes}
            palettes={allPalettes}
            activeBrushLayerName={activeBrushLayerName}
            onChange={(next) => {
              setDrawSettings(next);
              if (next.active) setSelectedLayerId(null);
            }}
            onSaveCustomBrush={async (preset) => {
              await saveCustomBrush(preset);
              setCustomBrushes((prev) => [preset, ...prev]);
              showToast(`Saved brush "${preset.name}"`);
            }}
            onDeleteCustomBrush={async (id) => {
              await deleteCustomBrush(id);
              setCustomBrushes((prev) => prev.filter((b) => b.id !== id));
            }}
            onNewBrushLayer={handleNewBrushLayer}
            onSaveToPalette={(hex) => handleSaveToPalette(hex)}
            onRemoveFromPalette={handleRemoveFromPalette}
          />
        );
      case 'layers':
        return (
          <LayersPanel
            layers={doc.layers}
            selectedLayerIds={selectedLayerIds}
            multiSelectMode={multiSelectMode}
            onToggleMultiSelectMode={() => setMultiSelectMode((v) => !v)}
            onSelectLayer={(id, additive) => {
              if (additive) {
                setSelectedLayerIds((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                );
              } else {
                setSelectedLayerIds([id]);
              }
              setDrawSettings((s) => ({ ...s, active: false }));
            }}
            onUpdateLayer={handleUpdateLayer}
            onMoveLayer={handleMoveLayer}
            onReorderLayer={handleReorderLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onDeleteLayer={handleDeleteLayer}
            onGroupSelected={handleGroupSelected}
            onUngroupLayer={handleUngroupLayer}
            onDeleteSelected={handleDeleteSelected}
          />
        );
      case 'canvas':
        return (
          <CanvasPanel
            doc={doc}
            pages={docPages}
            activePageIndex={activePageIndex}
            onSwitchPage={handleSwitchPage}
            onAddPage={handleAddPage}
            onDuplicatePage={handleDuplicatePage}
            onDeletePage={handleDeletePage}
            onMovePage={handleMovePage}
            palettes={allPalettes}
            onSaveToPalette={handleSaveToPalette}
            onRemoveFromPalette={handleRemoveFromPalette}
            onApplyStyle={handleApplyStyle}
            onResizeArtboard={handleResizeArtboard}
            onUpdateDoc={(patch, commit = true) =>
              commitDocChange((prev) => ({ ...prev, ...patch }), commit)
            }
            onStartEyedropper={(cb) => {
              setEyedropperCallback(() => cb);
              setMobileSheet(null);
            }}
            onApplyCombinationPreset={handleApplyCombinationPreset}
            onUpdatePageTransition={handleUpdatePageTransition}
            onUpdatePageDuration={handleUpdatePageDuration}
            onUpdatePageNotes={handleUpdatePageNotes}
            onPreviewSlide={triggerSlidePreview}
            onStartPresentation={startPresentation}
          />
        );
    }
  };

  const applyMagicAttribution = useCallback(
    (
      info: AssetAttributionInfo,
      placement: AttributionPlacement,
      updateMetadata: boolean
    ) => {
      if (viewScreen !== 'editor') {
        return { added: false, metadataUpdated: false };
      }
      const currentDoc = docRef.current;
      const textLayer = createMagicAttributionTextLayer(currentDoc, info, placement);
      const entry = buildProjectAttributionEntry(info);
      commitDocChange((prev) => {
        const existingAttrs = prev.attributions ?? [];
        const mergedAttrs = updateMetadata
          ? existingAttrs.some((a) => a.id === entry.id || a.creditLine === entry.creditLine)
            ? existingAttrs
            : [...existingAttrs, entry]
          : existingAttrs;
        return {
          ...prev,
          layers: [...prev.layers, textLayer],
          attributions: mergedAttrs,
        };
      }, true);
      setSelectedLayerId(textLayer.id);
      showToast(
        updateMetadata
          ? 'Attribution placed & added to file metadata'
          : 'Attribution placed on canvas'
      );
      return { added: true, metadataUpdated: updateMetadata };
    },
    [commitDocChange, setSelectedLayerId, showToast, viewScreen]
  );

  const attributionContextValue = useMemo(
    () => ({
      applyMagicAttribution,
      hasProjectCanvas: viewScreen === 'editor',
    }),
    [applyMagicAttribution, viewScreen]
  );

  return (
    <AttributionProvider value={attributionContextValue}>
      {showOnboarding && <OnboardingScreen onComplete={handleCompleteOnboarding} />}
      {viewScreen === 'home' ? (
        <HomeScreen
          projects={projects}
          customTemplates={customTemplates}
          currentDoc={doc}
          canResumeEditor={hasOpenedEditor}
          onResumeEditor={() => {
            setHasOpenedEditor(true);
            setViewScreen('editor');
          }}
          onSelectProject={handleOpenProjectFromHome}
          onDuplicateProject={handleDuplicateProjectFromHome}
          onDeleteProject={handleDeleteProjectFromHome}
          onCreateBlank={handleCreateBlankFromHome}
          onApplyTemplate={handleApplyTemplateFromHome}
          onEditCustomTemplate={(tpl) => setTemplateMetaModal({ mode: 'edit', template: tpl })}
          onDeleteCustomTemplate={async (id) => {
            await deleteCustomTemplate(id);
            setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
          }}
          onImportProjectJson={handleImportProjectFromHome}
          onOpenOnboarding={() => setShowOnboarding(true)}
        />
      ) : (
    <div className="h-[100dvh] w-full flex flex-col bg-slate-100 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Always-visible-on-top Expert Controls Toggle when all controls are hidden */}
      {studioMode === 'expert' && expertControlsHidden && (
        <div className="fixed top-0 right-0 pt-safe pr-2.5 z-[60] pointer-events-none flex items-center h-13">
          <button
            type="button"
            onClick={() => setExpertControlsHidden(false)}
            className="pointer-events-auto h-9 px-3 rounded-xl bg-[#121826]/90 backdrop-blur-md border border-slate-700/90 text-slate-100 hover:bg-slate-800 shadow-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            title="Show all Expert controls"
            aria-label="Show all Expert controls"
          >
            <Eye className="w-4 h-4 text-blue-400" />
            <span>Show UI</span>
          </button>
        </div>
      )}

      {/* Compact Sticky Top Studio Header (safe-area aware outer shell encloses inner bar) */}
      {!(studioMode === 'expert' && expertControlsHidden) && (
      <header className="pt-safe bg-white dark:bg-[#121826] border-b border-slate-200 dark:border-slate-800 shrink-0 z-30">
        <div className="h-13 px-1.5 sm:px-4 flex items-center justify-between gap-1 sm:gap-2">
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleGoHome}
            className="h-9 w-9 sm:min-h-[40px] sm:w-auto sm:px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
            title="My Projects & Home"
            aria-label="My Projects & Home"
          >
            <Home className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="hidden sm:inline">Home</span>
          </button>
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 shrink-0">
            <button
              type="button"
              onClick={() => {
                setStudioMode('design');
                setExpertPanel('none');
                setExpertControlsHidden(false);
              }}
              className={`px-1.5 sm:px-2.5 h-8 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                studioMode === 'design'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Design
            </button>
            <button
              type="button"
              onClick={() => {
                setStudioMode('expert');
                setDrawSettings((s) => ({ ...s, active: false }));
                setMobileSheet(null);
              }}
              className={`px-1.5 sm:px-2.5 h-8 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap flex items-center gap-1 ${
                studioMode === 'expert'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3 h-3 hidden sm:inline" />
              Expert
            </button>
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={handleUndo}
            className="h-9 w-8 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
            title="Undo"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={handleRedo}
            className="h-9 w-8 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
            title="Redo"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />
          {studioMode === 'design' ? (
            <button
              type="button"
              onClick={toggleSnapping}
              aria-pressed={snapEnabled}
              className={`h-9 w-9 sm:h-10 sm:w-auto sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                snapEnabled
                  ? 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-700 hover:bg-fuchsia-100'
                  : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-700'
              }`}
              title={
                snapEnabled
                  ? 'Snapping ON — Tap to disable resize & alignment snapping (or hold Alt)'
                  : 'Snapping OFF — Tap to enable resize & alignment snapping'
              }
              aria-label={snapEnabled ? 'Turn snapping off' : 'Turn snapping on'}
            >
              <Magnet className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{snapEnabled ? 'Snap' : 'Off'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setReferenceState((r) => ({ ...r, visible: !r.visible }))}
              aria-pressed={referenceState.visible}
              className={`h-9 w-9 sm:h-10 sm:w-auto sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                referenceState.visible
                  ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
              title="Toggle movable corner Reference Window"
              aria-label="Toggle Reference Window"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Ref</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div className="hidden sm:flex">
            <PWAInstallButton />
          </div>
          {studioMode === 'design' && (
            <button
              type="button"
              onClick={startPresentation}
              className="h-9 sm:min-h-[40px] px-2 sm:px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Present slides with animations & transitions"
              aria-label="Present"
            >
              <Presentation className="w-4 h-4" />
              <span className="hidden sm:inline">Present</span>
            </button>
          )}
          {studioMode === 'expert' && (
            <button
              type="button"
              onClick={() => setExpertControlsHidden(true)}
              className="h-9 sm:min-h-[40px] px-2 sm:px-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Hide all Expert controls"
              aria-label="Hide all Expert controls"
            >
              <EyeOff className="w-4 h-4" />
              <span className="hidden min-[400px]:inline">Hide UI</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowExport(true)}
            className="h-9 sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span className="hidden min-[360px]:inline">Export</span>
          </button>
        </div>
        </div>
      </header>
      )}

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Desktop / Tablet Left Icon Rail (Design Mode only) */}
        {studioMode === 'design' && (
          <aside className="hidden md:flex flex-col w-18 bg-white border-r border-slate-200 py-2 items-center gap-1 shrink-0 z-20">
            {TOOL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab((prev) => (prev === tab.id ? null : tab.id))}
                  className={`w-14 py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px] font-medium whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
          </aside>
        )}

        {/* Desktop / Tablet Left Tool Drawer (Design Mode only) */}
        {studioMode === 'design' && activeTab && (
          <aside className="hidden md:flex flex-col w-80 bg-white border-r border-slate-200 shrink-0 z-10">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 capitalize">{activeTab}</h2>
              <button
                type="button"
                onClick={() => setActiveTab(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{renderToolContent(activeTab)}</div>
          </aside>
        )}

        {/* Interactive Canvas Viewport & Docked Mobile Drawer Split */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          <div className="flex-1 min-h-0 flex flex-col relative">
          <CanvasViewport
            doc={doc}
            selectedLayerIds={selectedLayerIds}
            multiSelectMode={multiSelectMode}
            snapEnabled={snapEnabled}
            hasClipboard={layerClipboard.length > 0}
            onSelectLayers={(ids, multiMode) => {
              setSelectedLayerIds(ids);
              if (typeof multiMode === 'boolean') {
                setMultiSelectMode(multiMode);
              }
              if (ids.length === 0 && mobileSheet === 'inspector') {
                setMobileSheet(null);
              }
            }}
            onUpdateLayer={handleUpdateLayer}
            onUpdateLayers={handleUpdateLayers}
            onCommitBrushStroke={handleCommitBrushStroke}
            onDropFiles={handleUploadFiles}
            drawSettings={drawSettings}
            eyedropperActive={!!eyedropperCallback}
            onPickEyedropperColor={(hex) => {
              eyedropperCallback?.(hex);
              setEyedropperCallback(null);
              showToast(`Sampled ${hex}`);
            }}
            onLongPressMultiSelect={(count) =>
              showToast(
                count >= 2
                  ? `Multi-select active (${count} selected)`
                  : 'Multi-select active — tap more assets to group'
              )
            }
            onGroupSelected={handleGroupSelected}
            onCopyLayers={handleCopyLayers}
            onPasteAt={handlePasteLayers}
            onDuplicateLayers={handleDuplicateLayersById}
            onDeleteLayers={handleDeleteLayersById}
            onBringForward={(id) => handleMoveLayer(id, 'up')}
            onSendBackward={(id) => handleMoveLayer(id, 'down')}
            onToggleLockLayer={handleToggleLockLayer}
            onOpenNudge={() => {
              setMobileSheet(null);
              setNudgeOpen(true);
            }}
            onEditLayer={handleOpenLayerEditor}
            onRasterizeLayers={handleRasterizeLayers}
            onUpdateGuides={(guides, commit = true) =>
              commitDocChange((prev) => ({ ...prev, guides }), commit)
            }
            onFrameCellDoubleTap={handlePickFrameCellPhoto}
            onTextDoubleTap={(id) => setTextEditorLayerId(id)}
            onShapeDoubleTap={(id) => setShapeEditorLayerId(id)}
            hasBottomOverlay={
              (studioMode === 'expert' && !expertControlsHidden) ||
              ((selectedLayers.length > 0 || nudgeOpen) && !mobileSheet && !drawSettings.active)
            }
            studioMode={studioMode}
            expertTool={expertTool}
            expertBrush={expertBrush}
            onChangeExpertBrush={(patch) => setExpertBrush((b) => ({ ...b, ...patch }))}
            expertRuler={expertRuler}
            onUpdateExpertRuler={(patch) => setExpertRuler((prev) => ({ ...prev, ...patch }))}
            editingMaskLayerId={editingMaskLayerId}
            channelVisibility={channelVisibility}
            pixelSelection={pixelSelection}
            onChangePixelSelection={setPixelSelection}
            onPickExpertColor={(hex) => {
              handleSetExpertColor(hex);
              showToast(`Sampled ${hex}`);
            }}
            onEnsureExpertPaintTarget={handleEnsureExpertPaintTarget}
            onCommitExpertBuffer={handleCommitExpertBuffer}
            onAbortEmptyExpertTarget={handleAbortEmptyExpertTarget}
            onCommitExpertBleedLayer={handleCommitExpertBleedLayer}
            onExpertCreateTextOrShape={(kind, docX, docY) => {
              if (kind === 'text') {
                addTextLayer('heading');
                showToast('Added text layer');
              } else {
                addShapeLayer('rect');
                showToast('Added shape layer');
              }
              void docX;
              void docY;
              setExpertTool('transform');
            }}
            onExportCanvasRef={handleExportCanvasRef}
            onRenderTickChange={setExpertRenderTick}
            slidePreviewRunId={slidePreviewRunId}
            onReplaySlidePreview={triggerSlidePreview}
            onStopSlidePreview={() => setSlidePreviewRunId(null)}
          />

          {/* Expert Mode Left Edge Quick Rail (Size/Opacity + Swatches + Eyedropper + Mask Toggle) */}
          {studioMode === 'expert' && !expertControlsHidden && (
            <ExpertEdgeQuickRail
              size={expertBrush.size}
              opacity={expertBrush.opacity}
              color={expertBrush.color}
              secondaryColor={expertBrush.secondaryColor}
              activeTool={expertTool}
              editingMask={Boolean(editingMaskLayerId && selectedLayer?.id === editingMaskLayerId)}
              hasMaskOnSelected={Boolean(selectedLayer?.layerMask)}
              onChangeSize={(size) => setExpertBrush((b) => ({ ...b, size }))}
              onChangeOpacity={(opacity) => setExpertBrush((b) => ({ ...b, opacity }))}
              onSwapColors={handleSwapExpertColors}
              onActivateEyedropper={() => setExpertTool('eyedropper')}
              onToggleMaskTarget={() => {
                if (!selectedLayer?.layerMask) return;
                setEditingMaskLayerId((cur) =>
                  cur === selectedLayer.id ? null : selectedLayer.id
                );
              }}
            />
          )}

          {/* Expert Mode Movable Reference Window */}
          {studioMode === 'expert' && !expertControlsHidden && (
            <ExpertReferenceWindow
              doc={doc}
              state={referenceState}
              renderTick={expertRenderTick}
              getSourceCanvas={getViewportCanvas}
              onChangeState={(patch) => setReferenceState((r) => ({ ...r, ...patch }))}
              onPickColor={(hex) => {
                handleSetExpertColor(hex);
                showToast(`Sampled ${hex} from Reference`);
              }}
            />
          )}

          {/* Expert Mode Contextual Selection / Quick Mask Action Bar */}
          {studioMode === 'expert' && !expertControlsHidden && (pixelSelection.hasSelection || pixelSelection.quickMask) && (
            <div className="absolute bottom-3 md:bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-[#121826]/95 backdrop-blur-md border border-slate-700/90 rounded-2xl px-2 py-1 shadow-xl max-w-[94vw] overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => handleSelectionAction('toggle-quick-mask')}
                className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap ${
                  pixelSelection.quickMask ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-200'
                }`}
              >
                {pixelSelection.quickMask ? 'Exit Quick Mask' : 'Quick Mask'}
              </button>
              {pixelSelection.hasSelection && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('invert')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Invert
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('feather')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Feather
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('fill')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Fill
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('copy')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Copy Layer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('cut')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Cut Layer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectionAction('clear')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-rose-300 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Erase
                  </button>
                  {selectedLayer && (
                    <button
                      type="button"
                      onClick={() => handleSelectionAction('to-mask')}
                      className="min-h-[36px] px-2.5 rounded-xl bg-blue-600/30 border border-blue-500 text-[11px] font-semibold text-blue-200 whitespace-nowrap"
                    >
                      To Mask
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => handleSelectionAction('deselect')}
                className="min-h-[36px] px-2.5 rounded-xl bg-blue-600 text-[11px] font-semibold text-white whitespace-nowrap"
              >
                Deselect
              </button>
            </div>
          )}

          {/* Expert Mode Perspective Reset Quick Button */}
          {studioMode === 'expert' &&
            !expertControlsHidden &&
            expertTool === 'perspective' &&
            selectedLayer?.type === 'raster' &&
            selectedLayer.perspectiveOffsets && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-[#121826]/95 border border-slate-700 text-white rounded-xl px-3 py-1.5 shadow-xl">
                <span className="text-xs font-semibold">Perspective Warp</span>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateLayer(selectedLayer.id, { perspectiveOffsets: undefined } as Partial<RasterLayer>, true)
                  }
                  className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  Reset Corners
                </button>
              </div>
            )}

          {/* Expert Mode Floating Studio Panel */}
          {studioMode === 'expert' && !expertControlsHidden && expertPanel !== 'none' && (
            <div className="absolute inset-x-2 bottom-2 md:inset-x-auto md:right-4 md:bottom-3 md:w-[340px] z-40 rounded-3xl bg-[#1A2233]/95 backdrop-blur-xl border border-slate-700/90 shadow-2xl max-h-[64dvh] flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-700/80 flex items-center justify-between shrink-0">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  {expertPanel === 'tools'
                    ? 'Pro Tools'
                    : expertPanel === 'brush'
                    ? `${EXPERT_TOOL_META.find((t) => t.id === expertTool)?.label ?? 'Brush'} Settings`
                    : expertPanel === 'color'
                    ? 'Color Wheel'
                    : expertPanel === 'layers'
                    ? 'Layers & Channels'
                    : expertPanel === 'adjust'
                    ? 'Adjustments & Filters'
                    : 'Symmetry & Stabilizer'}
                </span>
                <button
                  type="button"
                  onClick={() => setExpertPanel('none')}
                  className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
                  aria-label="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                {expertPanel === 'tools' && (
                  <ExpertToolGridPanel
                    activeTool={expertTool}
                    onSelectTool={(t) => {
                      setExpertTool(t);
                      setExpertPanel('none');
                    }}
                  />
                )}
                {expertPanel === 'brush' && (
                  <ExpertBrushStudioPanel
                    activeTool={expertTool}
                    brush={expertBrush}
                    onChange={(patch) => setExpertBrush((b) => ({ ...b, ...patch }))}
                  />
                )}
                {expertPanel === 'color' && (
                  <ExpertColorWheelPanel
                    color={expertBrush.color}
                    secondaryColor={expertBrush.secondaryColor}
                    palettes={allPalettes}
                    recentColors={recentColors}
                    onChangeColor={handleSetExpertColor}
                    onSwapColors={handleSwapExpertColors}
                    onSaveToPalette={(hex) => handleSaveToPalette(hex)}
                    onClose={() => setExpertPanel('none')}
                  />
                )}
                {expertPanel === 'layers' && (
                  <ExpertLayersPanel
                    layers={doc.layers}
                    selectedLayerId={selectedLayerId}
                    selectedLayerIds={selectedLayerIds}
                    multiSelectMode={multiSelectMode}
                    editingMaskLayerId={editingMaskLayerId}
                    channelVisibility={channelVisibility}
                    onSelectLayer={(id) => setSelectedLayerId(id)}
                    onSelectLayers={(ids, multiMode) => {
                      setSelectedLayerIds(ids);
                      if (typeof multiMode === 'boolean') {
                        setMultiSelectMode(multiMode);
                      }
                    }}
                    onToggleMultiSelectMode={() => setMultiSelectMode((v) => !v)}
                    onSetEditingMaskLayerId={setEditingMaskLayerId}
                    onUpdateLayer={handleUpdateLayer}
                    onUpdateLayers={handleUpdateLayers}
                    onMoveLayer={handleMoveLayer}
                    onDuplicateLayer={handleDuplicateLayer}
                    onDuplicateLayers={handleDuplicateLayersById}
                    onDeleteLayer={handleDeleteLayer}
                    onDeleteLayers={handleDeleteLayersById}
                    onAddPixelLayer={handleAddPixelLayer}
                    onAddAdjustmentLayer={handleAddAdjustmentLayer}
                    onToggleLayerMask={handleToggleLayerMask}
                    onInvertLayerMask={handleInvertLayerMask}
                    onRemoveLayerMask={handleRemoveLayerMask}
                    onRasterizeLayer={handleRasterizeLayer}
                    onRasterizeLayers={handleRasterizeLayers}
                    onMergeDownLayer={handleMergeDownLayer}
                    onMergeSelectedLayers={handleMergeSelectedLayers}
                    onGroupSelected={handleGroupSelected}
                    onChangeChannelVisibility={setChannelVisibility}
                    onClose={() => setExpertPanel('none')}
                  />
                )}
                {expertPanel === 'adjust' && (
                  <ExpertAdjustmentsPanel
                    doc={doc}
                    layers={doc.layers}
                    selectedLayer={selectedLayer}
                    onSelectLayer={(id) => setSelectedLayerId(id)}
                    onAddAdjustmentLayer={handleAddAdjustmentLayer}
                    onUpdateAdjustmentLayer={(id, params, commit = true) =>
                      handleUpdateLayer(id, { params } as Partial<AdjustmentLayer>, commit)
                    }
                    onApplyPixelFilter={handleApplyDestructivePixelFilter}
                    onRasterizeSelected={() => {
                      if (selectedLayer) handleRasterizeLayer(selectedLayer.id);
                    }}
                  />
                )}
                {expertPanel === 'rulers' && (
                  <ExpertRulersPanel
                    ruler={expertRuler}
                    stabilizer={expertBrush.stabilizer}
                    onChangeRuler={(patch) => setExpertRuler((prev) => ({ ...prev, ...patch }))}
                    onChangeStabilizer={(v) => setExpertBrush((b) => ({ ...b, stabilizer: v }))}
                  />
                )}
              </div>
            </div>
          )}

          {/* Multi-page & Slide Animation Quick Switcher Strip (shifts right when top-left Paste button is visible) */}
          {studioMode === 'design' &&
            (docPages.length > 1 ||
              doc.layers.some((l) => l.animation && l.animation.enter !== 'none')) &&
            !drawSettings.active &&
            !slidePreviewRunId && (
              <div
                className={`absolute top-3 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-1 shadow-sm max-w-[70vw] overflow-x-auto no-scrollbar transition-all ${
                  layerClipboard.length > 0 ? 'left-28' : 'left-3'
                }`}
              >
                {docPages.length > 1 &&
                  docPages.map((pg, idx) => (
                    <button
                      key={pg.id}
                      type="button"
                      onClick={() => handleSwitchPage(idx)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        idx === activePageIndex
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      P{idx + 1}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={triggerSlidePreview}
                  className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                  title="Preview animations on this slide"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Preview</span>
                </button>
              </div>
            )}

          {/* Draw Mode Top Floating Done + New Brush Layer Bar */}
          {drawSettings.active && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-md max-w-[95vw]">
              <span className="text-xs font-semibold text-slate-800 capitalize whitespace-nowrap pl-1">
                {drawSettings.brushKind} · {drawSettings.size}px
              </span>
              <button
                type="button"
                onClick={handleNewBrushLayer}
                className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-blue-600 bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                title="Start a separate drawing layer"
              >
                <Plus className="w-3.5 h-3.5 text-blue-600" />
                New Layer
              </button>
              <button
                type="button"
                onClick={() => setDrawSettings((s) => ({ ...s, active: false }))}
                className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold whitespace-nowrap"
              >
                Done
              </button>
            </div>
          )}

          {/* Dedicated Ultra-Compact Bottom Nudge Menu */}
          {nudgeOpen && selectedLayers.length > 0 && !drawSettings.active && (
            <div className="absolute bottom-3 md:bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl px-2 py-1 shadow-lg max-w-[96vw]">
              <button
                type="button"
                onClick={() => setNudgeStep((s) => (s === 1 ? 10 : 1))}
                className="min-h-[38px] px-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-mono text-[11px] font-bold text-slate-800 tabular-nums whitespace-nowrap"
                title="Toggle nudge step size"
              >
                {nudgeStep}px
              </button>
              <button
                type="button"
                onClick={() => nudgeSelectedLayers(-nudgeStep, 0)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-800"
                aria-label="Nudge left"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelectedLayers(0, -nudgeStep)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-800"
                aria-label="Nudge up"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelectedLayers(0, nudgeStep)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-800"
                aria-label="Nudge down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => nudgeSelectedLayers(nudgeStep, 0)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-800"
                aria-label="Nudge right"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="hidden sm:inline font-mono text-[10px] text-slate-500 px-1.5 tabular-nums whitespace-nowrap">
                {Math.round(selectedLayers[0].x)},{Math.round(selectedLayers[0].y)}
              </span>
              <button
                type="button"
                onClick={() => setNudgeOpen(false)}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-900 text-white text-[11px] font-semibold whitespace-nowrap"
              >
                Done
              </button>
            </div>
          )}

          {/* Mobile Contextual Floating Action Dock for Multi-Select */}
          {selectedLayers.length >= 2 &&
            !mobileSheet &&
            !drawSettings.active &&
            !nudgeOpen &&
            (studioMode === 'design' ||
              (!expertControlsHidden && expertTool === 'transform' && !pixelSelection.hasSelection && !pixelSelection.quickMask)) && (
            <div className="md:hidden absolute bottom-3 left-3 right-3 z-20 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1 bg-white/95 dark:bg-[#1A2233]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl px-2 py-1.5 shadow-lg overflow-x-auto no-scrollbar max-w-full">
                {studioMode === 'expert' &&
                  selectedLayers.some((l) => l.type !== 'raster' && l.type !== 'adjustment') && (
                    <button
                      type="button"
                      onClick={() => handleRasterizeLayers(selectedLayers.map((l) => l.id))}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Rasterize ({selectedLayers.filter((l) => l.type !== 'raster' && l.type !== 'adjustment').length})
                    </button>
                  )}
                <button
                  type="button"
                  onClick={handleGroupSelected}
                  className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Group className="w-3.5 h-3.5" />
                  Group ({selectedLayers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMobileSheet('inspector')}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Align & Edit
                </button>
                <button
                  type="button"
                  onClick={() => setNudgeOpen(true)}
                  className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Move className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Nudge
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="min-h-[40px] px-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 shrink-0"
                  aria-label="Delete selected layers"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLayerId(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  aria-label="Clear multi-selection"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Mobile Contextual Floating Action Dock when Single Layer Selected */}
          {selectedLayer &&
            !mobileSheet &&
            !drawSettings.active &&
            !nudgeOpen &&
            (studioMode === 'design' ||
              (!expertControlsHidden && expertTool === 'transform' && !pixelSelection.hasSelection && !pixelSelection.quickMask)) && (
            <div className="md:hidden absolute bottom-3 left-3 right-3 z-20 flex items-center justify-center pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1 bg-white/95 dark:bg-[#1A2233]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl px-2 py-1.5 shadow-lg overflow-x-auto no-scrollbar max-w-full">
                {studioMode === 'expert' &&
                  selectedLayer.type !== 'raster' &&
                  selectedLayer.type !== 'adjustment' && (
                    <button
                      type="button"
                      onClick={() => handleRasterizeLayer(selectedLayer.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Rasterize
                    </button>
                  )}
                {selectedLayer.type === 'group' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleUngroupLayer(selectedLayer.id)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Ungroup className="w-3.5 h-3.5" />
                      Ungroup
                    </button>
                    <button
                      type="button"
                      onClick={() => openMobileInspector('style')}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Position
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedLayer.type === 'image') {
                        setImageEditorLayerId(selectedLayer.id);
                      } else if (selectedLayer.type === 'svg') {
                        setSvgEditorLayerId(selectedLayer.id);
                      } else if (selectedLayer.type === 'frame') {
                        setFrameEditorLayerId(selectedLayer.id);
                      } else if (selectedLayer.type === 'text') {
                        setTextEditorLayerId(selectedLayer.id);
                      } else if (selectedLayer.type === 'shape') {
                        setShapeEditorLayerId(selectedLayer.id);
                      } else if (studioMode === 'expert') {
                        setExpertPanel(selectedLayer.type === 'adjustment' ? 'adjust' : 'layers');
                      } else {
                        openMobileInspector('style');
                      }
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Edit {selectedLayer.type}
                  </button>
                )}
                {studioMode === 'design' && (
                  <button
                    type="button"
                    onClick={() => setAnimationEditorLayerId(selectedLayer.id)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      selectedLayer.animation?.enter && selectedLayer.animation.enter !== 'none'
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    Animate
                  </button>
                )}
                {selectedLayer.type === 'image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCropLayerId(selectedLayer.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Crop className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Crop
                    </button>
                    <button
                      type="button"
                      onClick={() => setCutoutLayerId(selectedLayer.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Scissors className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Cutout
                    </button>
                    {studioMode === 'design' && (
                      <button
                        type="button"
                        onClick={() => openMobileInspector('arrange')}
                        className="min-h-[40px] px-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0"
                      >
                        Position
                      </button>
                    )}
                  </>
                )}
                {studioMode === 'design' &&
                  (selectedLayer.type === 'svg' ||
                    selectedLayer.type === 'frame' ||
                    selectedLayer.type === 'text' ||
                    selectedLayer.type === 'shape') && (
                    <button
                      type="button"
                      onClick={() => openMobileInspector('arrange')}
                      className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Position
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setNudgeOpen(true)}
                  className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Move className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Nudge</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX }, true)
                  }
                  className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    selectedLayer.flipX
                      ? 'bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                  title="Flip Horizontal"
                  aria-label="Flip horizontally"
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateLayer(selectedLayer.id, { flipY: !selectedLayer.flipY }, true)
                  }
                  className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    selectedLayer.flipY
                      ? 'bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/40'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                  title="Flip Vertical"
                  aria-label="Flip vertically"
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>Flip V</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicateLayer(selectedLayer.id)}
                  className="min-h-[40px] px-2.5 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLayer(selectedLayer.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/50 shrink-0"
                  aria-label="Delete selected layer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          </div>

          {/* Docked Mobile / Tablet Bottom Split Drawer (keeps full artwork live & visible above) */}
          {studioMode === 'design' && mobileSheet && (
            <div className="lg:hidden shrink-0 h-[44dvh] max-h-[46dvh] bg-white border-t border-slate-200 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] flex flex-col z-20 md:pb-safe">
              <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-900 capitalize truncate">
                  {mobileSheet === 'inspector'
                    ? selectedLayers.length >= 2
                      ? `${selectedLayers.length} Selected`
                      : selectedLayer?.name || 'Edit Layer'
                    : mobileSheet}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    mobileSheet === 'inspector' ? confirmMobileInspector() : setMobileSheet(null)
                  }
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
                  aria-label={mobileSheet === 'inspector' ? 'Confirm and close' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
                {mobileSheet === 'inspector' && selectedLayers.length >= 2 ? (
                  <MultiSelectionInspector
                    layers={selectedLayers}
                    onGroup={() => {
                      handleGroupSelected();
                      setMobileSheet(null);
                    }}
                    onUpdateBatch={(updates) => handleUpdateLayers(updates, true)}
                    onDuplicateAll={() => {
                      handleDuplicateSelected();
                      setMobileSheet(null);
                    }}
                    onDeleteAll={() => {
                      handleDeleteSelected();
                      setMobileSheet(null);
                    }}
                    onPreviewSlide={triggerSlidePreview}
                  />
                ) : mobileSheet === 'inspector' && selectedLayer ? (
                  <LayerInspector
                    layer={selectedLayer}
                    canvasWidth={doc.width}
                    canvasHeight={doc.height}
                    customFonts={customFonts}
                    palettes={allPalettes}
                    copiedStyle={copiedStyle}
                    onCopyStyle={handleCopyStyle}
                    onPasteStyle={handlePasteStyle}
                    onSaveToPalette={handleSaveToPalette}
                    onRemoveFromPalette={handleRemoveFromPalette}
                    onUpdate={(patch, commit) => handleUpdateLayer(selectedLayer.id, patch, commit)}
                    onDuplicate={() => handleDuplicateLayer(selectedLayer.id)}
                    onDelete={() => handleDeleteLayer(selectedLayer.id)}
                    onMoveOrder={(dir) => handleMoveLayer(selectedLayer.id, dir)}
                    canMoveForward={doc.layers.findIndex((l) => l.id === selectedLayer.id) < doc.layers.length - 1}
                    canMoveBackward={doc.layers.findIndex((l) => l.id === selectedLayer.id) > 0}
                    onOpenCrop={() => {
                      setMobileSheet(null);
                      setCropLayerId(selectedLayer.id);
                    }}
                    onOpenCutout={() => {
                      setMobileSheet(null);
                      setCutoutLayerId(selectedLayer.id);
                    }}
                    onOpenImageEditor={() => {
                      setMobileSheet(null);
                      setImageEditorLayerId(selectedLayer.id);
                    }}
                    onOpenSvgEditor={() => {
                      setMobileSheet(null);
                      setSvgEditorLayerId(selectedLayer.id);
                    }}
                    onOpenFrameEditor={() => {
                      setMobileSheet(null);
                      setFrameEditorLayerId(selectedLayer.id);
                    }}
                    onOpenTextEditor={() => {
                      setMobileSheet(null);
                      setTextEditorLayerId(selectedLayer.id);
                    }}
                    onOpenShapeEditor={() => {
                      setMobileSheet(null);
                      setShapeEditorLayerId(selectedLayer.id);
                    }}
                    onOpenNudge={() => {
                      setMobileSheet(null);
                      setNudgeOpen(true);
                    }}
                    onPickFrameCellPhoto={handlePickFrameCellPhoto}
                    onUngroup={
                      selectedLayer.type === 'group'
                        ? () => {
                            handleUngroupLayer(selectedLayer.id);
                            setMobileSheet(null);
                          }
                        : undefined
                    }
                    onEnterDrawMode={() => {
                      setMobileSheet(null);
                      setDrawSettings((s) => ({ ...s, active: true }));
                    }}
                    onStartEyedropper={(cb) => {
                      setEyedropperCallback(() => cb);
                      setMobileSheet(null);
                    }}
                    initialTab={inspectorTabRequest}
                    onPreviewSlide={triggerSlidePreview}
                    onApplyAnimationToAllOnSlide={handleApplyAnimationToAllOnSlide}
                    onOpenAnimationViewer={() => {
                      setMobileSheet(null);
                      setAnimationEditorLayerId(selectedLayer.id);
                    }}
                  />
                ) : (
                  mobileSheet !== 'inspector' && renderToolContent(mobileSheet)
                )}
              </div>

              {mobileSheet === 'inspector' && (
                <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={cancelMobileInspector}
                    className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      inspectorSnapshotRef.current = null;
                      setMobileSheet(null);
                    }}
                    className="flex-1 min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Done
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Desktop / Tablet Right Contextual Layer Inspector (Design Mode) */}
        {studioMode === 'design' && (selectedLayer || selectedLayers.length >= 2) && (
          <aside className="hidden lg:flex flex-col w-80 bg-white border-l border-slate-200 shrink-0 z-10">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  {selectedLayers.length >= 2
                    ? `${selectedLayers.length} Selected`
                    : selectedLayer?.name}
                </h2>
                <p className="text-[11px] text-slate-500 capitalize">
                  {selectedLayers.length >= 2
                    ? 'Multi-selection · Ctrl+G to Group'
                    : `${selectedLayer?.type} layer`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLayerId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Deselect"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {selectedLayers.length >= 2 ? (
                <MultiSelectionInspector
                  layers={selectedLayers}
                  onGroup={handleGroupSelected}
                  onUpdateBatch={(updates) => handleUpdateLayers(updates, true)}
                  onDuplicateAll={handleDuplicateSelected}
                  onDeleteAll={handleDeleteSelected}
                  onPreviewSlide={triggerSlidePreview}
                />
              ) : (
                selectedLayer && (
                  <LayerInspector
                    layer={selectedLayer}
                    canvasWidth={doc.width}
                    canvasHeight={doc.height}
                    customFonts={customFonts}
                    palettes={allPalettes}
                    copiedStyle={copiedStyle}
                    onCopyStyle={handleCopyStyle}
                    onPasteStyle={handlePasteStyle}
                    onSaveToPalette={handleSaveToPalette}
                    onRemoveFromPalette={handleRemoveFromPalette}
                    onUpdate={(patch, commit) => handleUpdateLayer(selectedLayer.id, patch, commit)}
                    onDuplicate={() => handleDuplicateLayer(selectedLayer.id)}
                    onDelete={() => handleDeleteLayer(selectedLayer.id)}
                    onMoveOrder={(dir) => handleMoveLayer(selectedLayer.id, dir)}
                    canMoveForward={doc.layers.findIndex((l) => l.id === selectedLayer.id) < doc.layers.length - 1}
                    canMoveBackward={doc.layers.findIndex((l) => l.id === selectedLayer.id) > 0}
                    onOpenCrop={() => setCropLayerId(selectedLayer.id)}
                    onOpenCutout={() => setCutoutLayerId(selectedLayer.id)}
                    onOpenImageEditor={() => setImageEditorLayerId(selectedLayer.id)}
                    onOpenSvgEditor={() => setSvgEditorLayerId(selectedLayer.id)}
                    onOpenFrameEditor={() => setFrameEditorLayerId(selectedLayer.id)}
                    onOpenTextEditor={() => setTextEditorLayerId(selectedLayer.id)}
                    onOpenShapeEditor={() => setShapeEditorLayerId(selectedLayer.id)}
                    onOpenNudge={() => setNudgeOpen(true)}
                    onPickFrameCellPhoto={handlePickFrameCellPhoto}
                    onUngroup={
                      selectedLayer.type === 'group'
                        ? () => handleUngroupLayer(selectedLayer.id)
                        : undefined
                    }
                    onEnterDrawMode={() => setDrawSettings((s) => ({ ...s, active: true }))}
                    onStartEyedropper={(cb) => setEyedropperCallback(() => cb)}
                    initialTab={inspectorTabRequest}
                    onPreviewSlide={triggerSlidePreview}
                    onApplyAnimationToAllOnSlide={handleApplyAnimationToAllOnSlide}
                    onOpenAnimationViewer={() => setAnimationEditorLayerId(selectedLayer.id)}
                  />
                )
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Tablet md-to-lg Compact Inspector Sheet Trigger (Design Mode) */}
      {studioMode === 'design' && !mobileSheet && (selectedLayers.length >= 2 ? (
        <div className="hidden md:flex lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-20 gap-2">
          <button
            type="button"
            onClick={handleGroupSelected}
            className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
          >
            <Group className="w-4 h-4" />
            Group ({selectedLayers.length})
          </button>
          <button
            type="button"
            onClick={() => setMobileSheet('inspector')}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Align & Edit
          </button>
        </div>
      ) : (
        selectedLayer && (
          <div className="hidden md:flex lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-20 gap-2">
            {selectedLayer.type === 'group' && (
              <button
                type="button"
                onClick={() => handleUngroupLayer(selectedLayer.id)}
                className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
              >
                <Ungroup className="w-4 h-4" />
                Ungroup
              </button>
            )}
            <button
              type="button"
              onClick={() => setAnimationEditorLayerId(selectedLayer.id)}
              className="min-h-[44px] px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Animate
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedLayer.type === 'image') {
                  setImageEditorLayerId(selectedLayer.id);
                } else if (selectedLayer.type === 'svg') {
                  setSvgEditorLayerId(selectedLayer.id);
                } else if (selectedLayer.type === 'frame') {
                  setFrameEditorLayerId(selectedLayer.id);
                } else if (selectedLayer.type === 'text') {
                  setTextEditorLayerId(selectedLayer.id);
                } else if (selectedLayer.type === 'shape') {
                  setShapeEditorLayerId(selectedLayer.id);
                } else {
                  openMobileInspector('style');
                }
              }}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg flex items-center gap-2"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Edit {selectedLayer.name}
            </button>
          </div>
        )
      ))}

      {/* Design Mode Mobile Fixed Thumb Toolbar */}
      {studioMode === 'design' ? (
        <nav
          aria-label="Design Tools"
          className="md:hidden pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 shrink-0 z-30"
        >
          <div className="h-14.5 grid grid-cols-6 items-center">
          {TOOL_TABS.map((tab) => {
            const Icon = tab.icon;
            const isOpen = mobileSheet === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMobileSheet((prev) => (prev === tab.id ? null : tab.id))}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isOpen ? 'text-blue-600' : 'text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
          </div>
        </nav>
      ) : !expertControlsHidden ? (
        /* Expert Mode Compact Bottom Studio Dock */
        <nav
          aria-label="Expert Studio Tools"
          className="pb-safe bg-[#121826]/95 backdrop-blur-md border-t border-slate-800 shrink-0 z-30 md:w-full md:max-w-xl md:mx-auto md:mb-2 md:rounded-2xl md:border md:shadow-2xl"
        >
          <div className="h-14 grid grid-cols-6 items-center">
          {(() => {
            const activeMeta = EXPERT_TOOL_META.find((t) => t.id === expertTool);
            const ToolIcon = activeMeta?.icon ?? Paintbrush;
            return (
              <button
                type="button"
                onClick={() => setExpertPanel((p) => (p === 'tools' ? 'none' : 'tools'))}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  expertPanel === 'tools' ? 'text-blue-400' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ToolIcon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap truncate max-w-[60px]">
                  {activeMeta?.label ?? 'Tool'}
                </span>
              </button>
            );
          })()}
          <button
            type="button"
            onClick={() => setExpertPanel((p) => (p === 'brush' ? 'none' : 'brush'))}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
              expertPanel === 'brush' ? 'text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">Brush</span>
          </button>
          <button
            type="button"
            onClick={() => setExpertPanel((p) => (p === 'color' ? 'none' : 'color'))}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
              expertPanel === 'color' ? 'text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <span
              className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
              style={{ backgroundColor: expertBrush.color }}
            />
            <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">Color</span>
          </button>
          <button
            type="button"
            onClick={() => setExpertPanel((p) => (p === 'layers' ? 'none' : 'layers'))}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
              expertPanel === 'layers' ? 'text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
              Layers
            </span>
          </button>
          <button
            type="button"
            onClick={() => setExpertPanel((p) => (p === 'adjust' ? 'none' : 'adjust'))}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
              expertPanel === 'adjust' ? 'text-blue-400' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wand2 className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
              Adjust
            </span>
          </button>
          <button
            type="button"
            onClick={() => setExpertPanel((p) => (p === 'rulers' ? 'none' : 'rulers'))}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
              expertPanel === 'rulers' || expertRuler.kind !== 'none'
                ? 'text-sky-400'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
              Ruler
            </span>
          </button>
          </div>
        </nav>
      ) : null}

      {/* Modals & Offline Indicator */}
      {imageEditorLayer && (
        <ImageEditorModal
          layer={imageEditorLayer}
          doc={doc}
          palettes={allPalettes}
          onSaveToPalette={handleSaveToPalette}
          onRemoveFromPalette={handleRemoveFromPalette}
          onApply={(patch) => {
            handleUpdateLayer(imageEditorLayer.id, patch, true);
            setImageEditorLayerId(null);
            showToast('Applied photo edits');
          }}
          onSwitchToCrop={(patch) => {
            handleUpdateLayer(imageEditorLayer.id, patch, true);
            setImageEditorLayerId(null);
            setCropLayerId(imageEditorLayer.id);
          }}
          onSwitchToCutout={(patch) => {
            handleUpdateLayer(imageEditorLayer.id, patch, true);
            setImageEditorLayerId(null);
            setCutoutLayerId(imageEditorLayer.id);
          }}
          onClose={() => setImageEditorLayerId(null)}
        />
      )}

      {svgEditorLayer && (
        <SvgEditorModal
          layer={svgEditorLayer}
          doc={doc}
          palettes={allPalettes}
          onSaveToPalette={handleSaveToPalette}
          onRemoveFromPalette={handleRemoveFromPalette}
          onApply={(patch) => {
            handleUpdateLayer(svgEditorLayer.id, patch, true);
            setSvgEditorLayerId(null);
            showToast('Applied vector edits');
          }}
          onClose={() => setSvgEditorLayerId(null)}
        />
      )}

      {frameEditorLayer && (
        <FrameEditorModal
          layer={frameEditorLayer}
          doc={doc}
          palettes={allPalettes}
          onSaveToPalette={handleSaveToPalette}
          onRemoveFromPalette={handleRemoveFromPalette}
          onApply={(patch) => {
            handleUpdateLayer(frameEditorLayer.id, patch, true);
            setFrameEditorLayerId(null);
            showToast('Applied frame edits');
          }}
          onClose={() => setFrameEditorLayerId(null)}
        />
      )}

      {textEditorLayer && (
        <TextEditorModal
          layer={textEditorLayer}
          doc={doc}
          customFonts={customFonts}
          palettes={allPalettes}
          onSaveToPalette={handleSaveToPalette}
          onRemoveFromPalette={handleRemoveFromPalette}
          onApply={(patch) => {
            handleUpdateLayer(textEditorLayer.id, patch, true);
            setTextEditorLayerId(null);
            showToast('Applied text edits');
          }}
          onClose={() => setTextEditorLayerId(null)}
        />
      )}

      {shapeEditorLayer && (
        <ShapeEditorModal
          layer={shapeEditorLayer}
          doc={doc}
          palettes={allPalettes}
          onSaveToPalette={handleSaveToPalette}
          onRemoveFromPalette={handleRemoveFromPalette}
          onApply={(patch) => {
            handleUpdateLayer(shapeEditorLayer.id, patch, true);
            setShapeEditorLayerId(null);
            showToast('Applied shape edits');
          }}
          onClose={() => setShapeEditorLayerId(null)}
        />
      )}

      {cropLayer && (
        <CropModal
          layer={cropLayer}
          onApply={(crop, newWidth, newHeight) => {
            handleUpdateLayer(cropLayer.id, { crop, width: newWidth, height: newHeight }, true);
            setCropLayerId(null);
            showToast('Cropped image');
          }}
          onClose={() => setCropLayerId(null)}
        />
      )}

      {cutoutLayer && (
        <CutoutModal
          layer={cutoutLayer}
          onApply={(newDataUrl) => {
            handleUpdateLayer(cutoutLayer.id, { srcDataUrl: newDataUrl }, true);
            setCutoutLayerId(null);
            showToast('Background removed locally');
          }}
          onRestoreOriginal={() => {
            handleUpdateLayer(
              cutoutLayer.id,
              { srcDataUrl: cutoutLayer.originalSrcDataUrl },
              true
            );
            showToast('Restored original image');
          }}
          onClose={() => setCutoutLayerId(null)}
        />
      )}

      {animationEditorLayer && (
        <AnimationEditorModal
          layer={animationEditorLayer}
          doc={doc}
          onApply={(animation) => {
            handleUpdateLayer(animationEditorLayer.id, { animation }, true);
            setAnimationEditorLayerId(null);
            showToast('Applied animation');
          }}
          onApplyToAllOnSlide={(animation) => {
            handleApplyAnimationToAllOnSlide(animation);
            setAnimationEditorLayerId(null);
          }}
          onPreviewSlide={triggerSlidePreview}
          onClose={() => setAnimationEditorLayerId(null)}
        />
      )}

      {showExport && <ExportModal doc={doc} onClose={() => setShowExport(false)} />}

      {showPresentation && (
        <PresentationModal
          doc={doc}
          pages={getSyncedPages(doc)}
          initialPageIndex={activePageIndex}
          onClose={closePresentation}
          onUpdatePageLayers={handleUpdatePresentationPageLayers}
          onApplyCombinationPreset={handleApplyCombinationPreset}
          onUpdatePageTransition={handleUpdatePageTransition}
        />
      )}

      <input
        ref={framePhotoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFramePhotoFileChange}
      />
    </div>
      )}

      <OfflineIndicator />

      {templateMetaModal && (
        <TemplateMetaModal
          mode={templateMetaModal.mode}
          initialTitle={
            templateMetaModal.mode === 'create'
              ? doc.title || 'Custom Template'
              : templateMetaModal.template.title
          }
          initialDescription={
            templateMetaModal.mode === 'edit' ? templateMetaModal.template.description ?? '' : ''
          }
          initialCategory={
            templateMetaModal.mode === 'edit' ? templateMetaModal.template.category : 'Social'
          }
          initialTags={
            templateMetaModal.mode === 'edit' ? templateMetaModal.template.styleTags ?? [] : []
          }
          existingTags={existingTemplateTags}
          dimensionsLabel={
            templateMetaModal.mode === 'create'
              ? `${doc.width} × ${doc.height} px`
              : `${templateMetaModal.template.width} × ${templateMetaModal.template.height} px`
          }
          onSave={handleSaveTemplateMeta}
          onDelete={
            templateMetaModal.mode === 'edit'
              ? async () => {
                  const idToDelete = templateMetaModal.template.id;
                  await deleteCustomTemplate(idToDelete);
                  setCustomTemplates((prev) => prev.filter((t) => t.id !== idToDelete));
                  setTemplateMetaModal(null);
                  showToast('Deleted saved template');
                }
              : undefined
          }
          onClose={() => setTemplateMetaModal(null)}
        />
      )}

      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg pointer-events-none">
          {toastMsg}
        </div>
      )}
    </AttributionProvider>
  );
}
