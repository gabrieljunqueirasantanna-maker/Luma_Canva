import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Layers,
  Minus,
  Paintbrush,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AutoCutoutMode,
  applyCutoutWandMask,
  combineCutoutMasks,
  computeCutoutWandMask,
  computeEdgeMap,
  loadImageElement,
  paintMagicBrushDab,
  removeBackgroundLocally,
} from '../engine/imageProcessing';
import { clearEditorDraft, loadEditorDraft, saveEditorDraft } from '../services/sessionState';
import { ImageLayer } from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { EditorPreviewStage } from './EditorPreviewStage';

interface CutoutModalProps {
  layer: ImageLayer;
  onApply: (newDataUrl: string) => void;
  onRestoreOriginal: () => void;
  onClose: () => void;
}

type CutoutTool = 'wand-select' | 'magic-erase' | 'manual-erase' | 'restore-brush';
type WandCombineMode = 'replace' | 'add' | 'subtract';
type MagicBrushSampleMode = 'lock' | 'live';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rmean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (
    Math.sqrt(
      (((512 + rmean) * dr * dr) >> 8) + 4 * dg * dg + (((767 - rmean) * db * db) >> 8)
    ) / 3
  );
}

function applyMagicEraserAt(
  imgData: ImageData,
  startX: number,
  startY: number,
  tolerance: number,
  feather: number
): ImageData {
  const { width, height, data } = imgData;
  const out = new Uint8ClampedArray(data);
  const px = Math.max(0, Math.min(width - 1, Math.round(startX)));
  const py = Math.max(0, Math.min(height - 1, Math.round(startY)));
  const startIdx4 = (py * width + px) * 4;
  if (data[startIdx4 + 3] < 8) return new ImageData(out, width, height);

  const tr = data[startIdx4];
  const tg = data[startIdx4 + 1];
  const tb = data[startIdx4 + 2];

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const hardTol = Math.max(6, tolerance);
  const softTol = hardTol + Math.max(4, feather * 1.3);

  const tryVisit = (idx: number) => {
    if (idx < 0 || idx >= total || visited[idx]) return;
    visited[idx] = 1;
    const i4 = idx * 4;
    if (data[i4 + 3] < 8) return;
    const d = colorDist(data[i4], data[i4 + 1], data[i4 + 2], tr, tg, tb);
    if (d <= hardTol) {
      out[i4 + 3] = 0;
      queue[tail++] = idx;
    } else if (d < softTol) {
      const t = (d - hardTol) / Math.max(1, softTol - hardTol);
      out[i4 + 3] = Math.min(out[i4 + 3], Math.round(t * 255));
    }
  };

  tryVisit(py * width + px);
  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur - cx) / width;
    if (cx > 0) tryVisit(cur - 1);
    if (cx < width - 1) tryVisit(cur + 1);
    if (cy > 0) tryVisit(cur - width);
    if (cy < height - 1) tryVisit(cur + width);
  }

  return new ImageData(out, width, height);
}

function paintBrushDab(
  working: ImageData,
  original: ImageData,
  cx: number,
  cy: number,
  radius: number,
  softness: number,
  mode: 'erase' | 'restore'
) {
  const { width, height, data } = working;
  const origData = original.data;
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  const innerR = radius * (1 - softness * 0.75);
  const invOuter = 1 / Math.max(0.5, radius - innerR);

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    const dySq = dy * dy;
    const rowOff = y * width;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;
      const dist = Math.sqrt(dSq);
      const strength = dist <= innerR ? 1 : 1 - (dist - innerR) * invOuter;
      const i4 = (rowOff + x) * 4;
      if (mode === 'erase') {
        data[i4 + 3] = Math.round(data[i4 + 3] * (1 - strength));
      } else {
        const targetA = origData[i4 + 3];
        data[i4] = origData[i4];
        data[i4 + 1] = origData[i4 + 1];
        data[i4 + 2] = origData[i4 + 2];
        data[i4 + 3] = Math.min(
          targetA,
          Math.round(data[i4 + 3] + (targetA - data[i4 + 3]) * strength)
        );
      }
    }
  }
}

interface WandOverlayCacheEntry {
  width: number;
  height: number;
  baseData: Uint8ClampedArray;
  edgeIndices: Int32Array;
}

const wandOverlayCache = new WeakMap<Uint8Array, WandOverlayCacheEntry>();
let wandScratchImageData: ImageData | null = null;

function renderWandOverlayCanvas(
  mask: Uint8Array | null,
  width: number,
  height: number,
  canvas: HTMLCanvasElement | null,
  phase: number
) {
  if (!canvas) return;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (!mask || mask.length !== width * height) {
    ctx.clearRect(0, 0, width, height);
    return;
  }

  let entry = wandOverlayCache.get(mask);
  if (!entry || entry.width !== width || entry.height !== height) {
    const baseData = new Uint8ClampedArray(width * height * 4);
    const edges: number[] = [];

    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        const val = mask[idx];
        if (val < 12) continue;

        const isEdge =
          val >= 128 &&
          (x === 0 ||
            x === width - 1 ||
            y === 0 ||
            y === height - 1 ||
            mask[idx - 1] < 128 ||
            mask[idx + 1] < 128 ||
            mask[idx - width] < 128 ||
            mask[idx + width] < 128);

        if (isEdge) {
          edges.push(idx);
        } else {
          const i4 = idx * 4;
          baseData[i4] = 37;
          baseData[i4 + 1] = 99;
          baseData[i4 + 2] = 235;
          baseData[i4 + 3] = Math.round((val / 255) * 96);
        }
      }
    }
    entry = {
      width,
      height,
      baseData,
      edgeIndices: Int32Array.from(edges),
    };
    wandOverlayCache.set(mask, entry);
  }

  if (
    !wandScratchImageData ||
    wandScratchImageData.width !== width ||
    wandScratchImageData.height !== height
  ) {
    wandScratchImageData = ctx.createImageData(width, height);
  }
  const d = wandScratchImageData.data;
  d.set(entry.baseData);

  const edgeArr = entry.edgeIndices;
  for (let i = 0; i < edgeArr.length; i++) {
    const idx = edgeArr[i];
    const x = idx % width;
    const y = (idx - x) / width;
    const i4 = idx * 4;
    if (((x + y + phase) & 7) < 4) {
      d[i4] = 255;
      d[i4 + 1] = 255;
      d[i4 + 2] = 255;
      d[i4 + 3] = 240;
    } else {
      d[i4] = 15;
      d[i4 + 1] = 23;
      d[i4 + 2] = 42;
      d[i4 + 3] = 235;
    }
  }

  ctx.putImageData(wandScratchImageData, 0, 0);
}

export const CutoutModal: React.FC<CutoutModalProps> = ({
  layer,
  onApply,
  onRestoreOriginal,
  onClose,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalDataRef = useRef<ImageData | null>(null);
  const workingDataRef = useRef<ImageData | null>(null);
  const edgeMapRef = useRef<Uint8Array | null>(null);
  const undoStackRef = useRef<Uint8ClampedArray[]>([]);
  const strokeLastPtRef = useRef<{ x: number; y: number } | null>(null);
  const isDrawingRef = useRef(false);
  const lastStrokeStartRef = useRef<number>(0);
  const previewRafRef = useRef<number | null>(null);
  const antsPhaseRef = useRef(0);

  // Magic wand state refs (base mask + latest seed lets tolerance/feather sliders live-update the last tap)
  const wandMaskRef = useRef<Uint8Array | null>(null);
  const wandPreTapMaskRef = useRef<Uint8Array | null>(null);
  const lastWandTapRef = useRef<{ x: number; y: number; mode: WandCombineMode } | null>(null);

  // Magic brush locked color during a stroke
  const lockedBrushColorRef = useRef<RGB | null>(null);
  const lastReportedSwatchRef = useRef<RGB | null>(null);

  const draftKey = `cutout:${layer.id}`;
  const draftRef = useRef<{
    tolerance?: number;
    feather?: number;
    autoMode?: AutoCutoutMode;
    tool?: CutoutTool;
    brushSize?: number;
    brushSoftness?: number;
    previewZoom?: number;
    wandTolerance?: number;
    wandFeather?: number;
    wandEdgeProtect?: number;
    wandContiguous?: boolean;
    wandCombineMode?: WandCombineMode;
    wandAutoErase?: boolean;
    magicBrush?: boolean;
    magicBrushTolerance?: number;
    magicBrushEdge?: number;
    magicBrushSampleMode?: MagicBrushSampleMode;
  } | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const [tolerance, setTolerance] = useState<number>(draft?.tolerance ?? 35);
  const [feather, setFeather] = useState<number>(draft?.feather ?? 5);
  const [autoMode, setAutoMode] = useState<AutoCutoutMode>(
    draft?.autoMode ?? 'smart'
  );
  const [autoPinMode, setAutoPinMode] = useState<'off' | 'keep' | 'remove'>('off');
  const [keepSeeds, setKeepSeeds] = useState<Array<{ x: number; y: number }>>([]);
  const [removeSeeds, setRemoveSeeds] = useState<Array<{ x: number; y: number }>>([]);
  const [tool, setTool] = useState<CutoutTool>(draft?.tool ?? 'wand-select');

  // Magic Wand settings (defaults to multi-selection '+ Add' mode before Erase)
  const [wandTolerance, setWandTolerance] = useState<number>(draft?.wandTolerance ?? 28);
  const [wandFeather, setWandFeather] = useState<number>(draft?.wandFeather ?? 3);
  const [wandEdgeProtect, setWandEdgeProtect] = useState<number>(draft?.wandEdgeProtect ?? 55);
  const [wandContiguous, setWandContiguous] = useState<boolean>(draft?.wandContiguous ?? true);
  const [wandCombineMode, setWandCombineMode] = useState<WandCombineMode>(
    draft?.wandCombineMode ?? 'add'
  );
  const [wandAutoErase, setWandAutoErase] = useState<boolean>(draft?.wandAutoErase ?? false);
  const [hasWandSelection, setHasWandSelection] = useState(false);
  const [wandTapCount, setWandTapCount] = useState(0);

  // Brush & Magic Brush settings
  const [brushSize, setBrushSize] = useState<number>(draft?.brushSize ?? 28);
  const [brushSoftness, setBrushSoftness] = useState<number>(draft?.brushSoftness ?? 35);
  const [magicBrush, setMagicBrush] = useState<boolean>(draft?.magicBrush ?? true);
  const [magicBrushTolerance, setMagicBrushTolerance] = useState<number>(
    draft?.magicBrushTolerance ?? 32
  );
  const [magicBrushEdge, setMagicBrushEdge] = useState<number>(draft?.magicBrushEdge ?? 65);
  const [magicBrushSampleMode, setMagicBrushSampleMode] =
    useState<MagicBrushSampleMode>(draft?.magicBrushSampleMode ?? 'lock');
  const [sampledSwatch, setSampledSwatch] = useState<RGB | null>(null);
  const [brushCursor, setBrushCursor] = useState<{ x: number; y: number } | null>(null);

  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [stageDims, setStageDims] = useState<{ w: number; h: number }>({
    w: layer.width || 800,
    h: layer.height || 800,
  });
  const [undoCount, setUndoCount] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [ready, setReady] = useState(false);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveEditorDraft(draftKey, {
        tolerance,
        feather,
        autoMode,
        tool,
        brushSize,
        brushSoftness,
        previewZoom,
        wandTolerance,
        wandFeather,
        wandEdgeProtect,
        wandContiguous,
        wandCombineMode,
        wandAutoErase,
        magicBrush,
        magicBrushTolerance,
        magicBrushEdge,
        magicBrushSampleMode,
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [
    draftKey,
    tolerance,
    feather,
    autoMode,
    tool,
    brushSize,
    brushSoftness,
    previewZoom,
    wandTolerance,
    wandFeather,
    wandEdgeProtect,
    wandContiguous,
    wandCombineMode,
    wandAutoErase,
    magicBrush,
    magicBrushTolerance,
    magicBrushEdge,
    magicBrushSampleMode,
  ]);

  const flushPreview = () => {
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
    const canvas = previewCanvasRef.current;
    const data = showOriginal ? originalDataRef.current : workingDataRef.current;
    if (!canvas || !data) return;
    if (canvas.width !== data.width) canvas.width = data.width;
    if (canvas.height !== data.height) canvas.height = data.height;
    const ctx = canvas.getContext('2d');
    ctx?.putImageData(data, 0, 0);
  };

  const schedulePreviewFlush = () => {
    if (previewRafRef.current !== null) return;
    previewRafRef.current = requestAnimationFrame(() => {
      previewRafRef.current = null;
      flushPreview();
    });
  };

  const flushSelectionOverlay = (phase = antsPhaseRef.current) => {
    const data = workingDataRef.current;
    if (!data) return;
    renderWandOverlayCanvas(
      showOriginal ? null : wandMaskRef.current,
      data.width,
      data.height,
      selectionCanvasRef.current,
      phase
    );
  };

  const clearWandSelection = () => {
    wandMaskRef.current = null;
    wandPreTapMaskRef.current = null;
    lastWandTapRef.current = null;
    setHasWandSelection(false);
    setWandTapCount(0);
    flushSelectionOverlay();
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const origImg = await loadImageElement(layer.originalSrcDataUrl);
        if (!active) return;
        const maxSide = 1100;
        const scale = Math.min(1, maxSide / Math.max(origImg.naturalWidth, origImg.naturalHeight));
        const w = Math.max(1, Math.round(origImg.naturalWidth * scale));
        const h = Math.max(1, Math.round(origImg.naturalHeight * scale));
        setStageDims({ w, h });

        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(origImg, 0, 0, w, h);
        const orig = ctx.getImageData(0, 0, w, h);
        originalDataRef.current = orig;
        edgeMapRef.current = computeEdgeMap(orig);

        // Preserve prior cutout edits when re-opening; otherwise keep full or run auto pass
        if (layer.srcDataUrl !== layer.originalSrcDataUrl) {
          const curImg = await loadImageElement(layer.srcDataUrl);
          if (!active) return;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(curImg, 0, 0, w, h);
          workingDataRef.current = ctx.getImageData(0, 0, w, h);
        } else if ((draft?.tool ?? 'wand-select') === 'magic-erase') {
          workingDataRef.current = removeBackgroundLocally(orig, {
            tolerance: draft?.tolerance ?? 35,
            feather: draft?.feather ?? 5,
            mode: draft?.autoMode ?? 'smart',
            extraSeeds: [],
            protectedPoints: [],
          });
        } else {
          // When opening on fresh photo in Wand / Magic Brush mode, start with full image ready to tap/erase
          workingDataRef.current = new ImageData(new Uint8ClampedArray(orig.data), w, h);
        }
        setReady(true);
      } catch (err) {
        console.warn('Cutout load failed', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [layer.originalSrcDataUrl, layer.srcDataUrl]);

  useEffect(() => {
    if (ready) {
      flushPreview();
      flushSelectionOverlay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, showOriginal]);

  // Animate marching ants directly on overlay canvas without triggering React re-renders
  useEffect(() => {
    if (!hasWandSelection || showOriginal) return;
    const timer = window.setInterval(() => {
      antsPhaseRef.current = (antsPhaseRef.current + 1) & 7;
      flushSelectionOverlay(antsPhaseRef.current);
    }, 140);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasWandSelection, showOriginal]);

  // Live-update last wand tap when user adjusts wand tolerance / feather / edge protect / contiguous
  useEffect(() => {
    if (!ready || !hasWandSelection || !lastWandTapRef.current || !workingDataRef.current) return;
    const tap = lastWandTapRef.current;
    const freshMask = computeCutoutWandMask(
      workingDataRef.current,
      { x: tap.x, y: tap.y },
      {
        tolerance: wandTolerance,
        feather: wandFeather,
        contiguous: wandContiguous,
        edgeProtect: wandEdgeProtect,
      },
      edgeMapRef.current ?? undefined
    );
    const combined = combineCutoutMasks(wandPreTapMaskRef.current, freshMask, tap.mode);
    wandMaskRef.current = combined;
    flushSelectionOverlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wandTolerance, wandFeather, wandEdgeProtect, wandContiguous]);

  const pushUndoSnapshot = () => {
    if (!workingDataRef.current) return;
    undoStackRef.current = [
      ...undoStackRef.current.slice(-24),
      new Uint8ClampedArray(workingDataRef.current.data),
    ];
    setUndoCount(undoStackRef.current.length);
  };

  const runAutoPass = (
    nextTol = tolerance,
    nextFeather = feather,
    nextMode: AutoCutoutMode = autoMode,
    nextKeepSeeds = keepSeeds,
    nextRemoveSeeds = removeSeeds
  ) => {
    if (!originalDataRef.current) return;
    pushUndoSnapshot();
    clearWandSelection();
    workingDataRef.current = removeBackgroundLocally(originalDataRef.current, {
      tolerance: nextTol,
      feather: nextFeather,
      mode: nextMode,
      extraSeeds: nextRemoveSeeds,
      protectedPoints: nextKeepSeeds,
    });
    flushPreview();
  };

  const resetToFullPhoto = () => {
    if (!originalDataRef.current) return;
    pushUndoSnapshot();
    clearWandSelection();
    setKeepSeeds([]);
    setRemoveSeeds([]);
    setAutoPinMode('off');
    const orig = originalDataRef.current;
    workingDataRef.current = new ImageData(
      new Uint8ClampedArray(orig.data),
      orig.width,
      orig.height
    );
    flushPreview();
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    if (!prev || !workingDataRef.current) return;
    workingDataRef.current = new ImageData(
      new Uint8ClampedArray(prev),
      workingDataRef.current.width,
      workingDataRef.current.height
    );
    setUndoCount(undoStackRef.current.length);
    clearWandSelection();
    flushPreview();
  };

  const handleApplyWandAction = (action: 'erase' | 'keep-only') => {
    if (!workingDataRef.current || !wandMaskRef.current) return;
    pushUndoSnapshot();
    workingDataRef.current = applyCutoutWandMask(
      workingDataRef.current,
      wandMaskRef.current,
      action
    );
    clearWandSelection();
    flushPreview();
  };

  const applyDabAt = (pt: { x: number; y: number }) => {
    if (!workingDataRef.current || !originalDataRef.current) return;
    if (tool === 'manual-erase' && magicBrush && edgeMapRef.current) {
      const res = paintMagicBrushDab(
        workingDataRef.current,
        originalDataRef.current,
        edgeMapRef.current,
        pt.x,
        pt.y,
        {
          radius: brushSize,
          softness: brushSoftness / 100,
          tolerance: magicBrushTolerance,
          edgeSensitivity: magicBrushEdge,
          lockedTargetColor:
            magicBrushSampleMode === 'lock' ? lockedBrushColorRef.current : null,
        }
      );
      if (res.sampledColor) {
        if (magicBrushSampleMode === 'lock' && !lockedBrushColorRef.current) {
          lockedBrushColorRef.current = res.sampledColor;
        }
        const prevSw = lastReportedSwatchRef.current;
        if (
          !prevSw ||
          Math.abs(prevSw.r - res.sampledColor.r) +
            Math.abs(prevSw.g - res.sampledColor.g) +
            Math.abs(prevSw.b - res.sampledColor.b) >
            6
        ) {
          lastReportedSwatchRef.current = res.sampledColor;
          setSampledSwatch(res.sampledColor);
        }
      }
    } else {
      paintBrushDab(
        workingDataRef.current,
        originalDataRef.current,
        pt.x,
        pt.y,
        brushSize,
        brushSoftness / 100,
        tool === 'manual-erase' ? 'erase' : 'restore'
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    if (!workingDataRef.current || !originalDataRef.current || showOriginal) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    lastStrokeStartRef.current = Date.now();

    if (tool === 'wand-select') {
      const incomingMask = computeCutoutWandMask(
        workingDataRef.current,
        pt,
        {
          tolerance: wandTolerance,
          feather: wandFeather,
          contiguous: wandContiguous,
          edgeProtect: wandEdgeProtect,
        },
        edgeMapRef.current ?? undefined
      );

      if (wandAutoErase) {
        pushUndoSnapshot();
        workingDataRef.current = applyCutoutWandMask(
          workingDataRef.current,
          incomingMask,
          'erase'
        );
        clearWandSelection();
        flushPreview();
        return;
      }

      wandPreTapMaskRef.current = wandMaskRef.current
        ? new Uint8Array(wandMaskRef.current)
        : null;
      lastWandTapRef.current = { x: pt.x, y: pt.y, mode: wandCombineMode };
      const combined = combineCutoutMasks(
        wandPreTapMaskRef.current,
        incomingMask,
        wandCombineMode
      );
      let anySelected = false;
      for (let i = 0; i < combined.length; i++) {
        if (combined[i] > 12) {
          anySelected = true;
          break;
        }
      }
      wandMaskRef.current = anySelected ? combined : null;
      setHasWandSelection(anySelected);
      if (anySelected) {
        setWandTapCount((c) => (wandCombineMode === 'replace' ? 1 : c + 1));
      } else {
        setWandTapCount(0);
      }
      flushSelectionOverlay();
      return;
    }

    if (tool === 'magic-erase') {
      if (autoPinMode === 'keep') {
        const nextKeep = [...keepSeeds, pt];
        setKeepSeeds(nextKeep);
        runAutoPass(tolerance, feather, autoMode, nextKeep, removeSeeds);
        return;
      }
      if (autoPinMode === 'remove') {
        const nextRemove = [...removeSeeds, pt];
        setRemoveSeeds(nextRemove);
        runAutoPass(tolerance, feather, autoMode, keepSeeds, nextRemove);
        return;
      }
      pushUndoSnapshot();
      workingDataRef.current = applyMagicEraserAt(
        workingDataRef.current,
        pt.x,
        pt.y,
        tolerance,
        feather
      );
      flushPreview();
      return;
    }

    pushUndoSnapshot();

    isDrawingRef.current = true;
    lockedBrushColorRef.current = null;
    strokeLastPtRef.current = pt;
    setBrushCursor(pt);
    applyDabAt(pt);
    flushPreview();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if ((tool === 'manual-erase' || tool === 'restore-brush') && (isDrawingRef.current || e.pointerType === 'mouse')) {
      setBrushCursor(pt);
    } else if (brushCursor) {
      setBrushCursor(null);
    }

    if (!isDrawingRef.current || !workingDataRef.current || !originalDataRef.current) return;
    const prev = strokeLastPtRef.current ?? pt;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, brushSize * 0.25)));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      applyDabAt({
        x: prev.x + (pt.x - prev.x) * t,
        y: prev.y + (pt.y - prev.y) * t,
      });
    }
    strokeLastPtRef.current = pt;
    schedulePreviewFlush();
  };

  const handlePointerUp = () => {
    const wasDrawing = isDrawingRef.current;
    isDrawingRef.current = false;
    strokeLastPtRef.current = null;
    lockedBrushColorRef.current = null;
    setBrushCursor(null);
    if (wasDrawing) {
      flushPreview();
    }
  };

  const handleApplyFinal = async () => {
    if (!workingDataRef.current) return;
    setProcessing(true);
    try {
      const work = workingDataRef.current;
      const off = document.createElement('canvas');
      off.width = work.width;
      off.height = work.height;
      const ctx = off.getContext('2d');
      if (!ctx) return;
      ctx.putImageData(work, 0, 0);
      clearEditorDraft(draftKey);
      onApply(off.toDataURL('image/png'));
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  useBackHandler(
    true,
    () => {
      if (ready && !processing) {
        void handleApplyFinal();
      } else {
        handleCancel();
      }
    },
    52
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full md:max-w-2xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden">
        <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 gap-1.5">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">Cutout & Magic Eraser</h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              Magic Wand tap-to-select, edge-aware Magic Brush, and Auto Cutout
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={undoCount === 0}
              onClick={handleUndo}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 disabled:opacity-30"
              title="Undo cutout step"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewZoom((z) => (Math.abs(z - 1) < 0.03 ? 2 : 1))}
              className={`min-h-[40px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium ${
                Math.abs(previewZoom - 1) >= 0.03
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
              title="Toggle 2x / Fit preview zoom"
            >
              <ZoomIn className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {Math.abs(previewZoom - 1) < 0.03 ? 'Fit' : `${Math.round(previewZoom * 100)}%`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (ready && !processing) {
                  void handleApplyFinal();
                } else {
                  onClose();
                }
              }}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Apply cutout and close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Stage */}
        <EditorPreviewStage
          canvasWidth={stageDims.w}
          canvasHeight={stageDims.h}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          confirmOnlyOnBackdrop={true}
          ready={ready}
          loadingLabel="Analyzing edges & pixels..."
          onPinchStart={() => {
            isDrawingRef.current = false;
            strokeLastPtRef.current = null;
            lockedBrushColorRef.current = null;
            setBrushCursor(null);
            if (Date.now() - lastStrokeStartRef.current < 260 && undoStackRef.current.length > 0) {
              lastStrokeStartRef.current = 0;
              handleUndo();
            }
          }}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[42dvh] min-h-[min(210px,42dvh)] sm:min-h-[min(280px,44dvh)] max-h-[520px] shrink-0"
        >
          {({ width, height }) => {
            const scaleFactor = width / Math.max(1, stageDims.w);
            return (
              <div className="relative rounded-lg overflow-hidden shadow-sm" style={{ width, height }}>
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onPointerLeave={() => setBrushCursor(null)}
                  style={{ width, height }}
                  className="block cursor-crosshair touch-none"
                />
                <canvas
                  ref={selectionCanvasRef}
                  style={{ width, height }}
                  className="absolute inset-0 pointer-events-none"
                />
                {brushCursor &&
                  (tool === 'manual-erase' || tool === 'restore-brush') &&
                  !showOriginal && (
                    <div
                      className={`absolute pointer-events-none rounded-full border-2 shadow-[0_0_0_1px_rgba(15,23,42,0.55)] -translate-x-1/2 -translate-y-1/2 ${
                        tool === 'manual-erase' && magicBrush
                          ? 'border-sky-400 bg-sky-400/10'
                          : tool === 'restore-brush'
                          ? 'border-emerald-400 bg-emerald-400/10'
                          : 'border-white bg-white/10'
                      }`}
                      style={{
                        left: brushCursor.x * scaleFactor,
                        top: brushCursor.y * scaleFactor,
                        width: Math.max(8, brushSize * 2 * scaleFactor),
                        height: Math.max(8, brushSize * 2 * scaleFactor),
                      }}
                    />
                  )}
                {tool === 'magic-erase' && !showOriginal && (
                  <>
                    {keepSeeds.map((seed, idx) => (
                      <div
                        key={`keep-${idx}`}
                        className="absolute pointer-events-none w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500 border-2 border-white shadow-md flex items-center justify-center text-white"
                        style={{
                          left: seed.x * scaleFactor,
                          top: seed.y * scaleFactor,
                        }}
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                      </div>
                    ))}
                    {removeSeeds.map((seed, idx) => (
                      <div
                        key={`rm-${idx}`}
                        className="absolute pointer-events-none w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 border-2 border-white shadow-md flex items-center justify-center text-white"
                        style={{
                          left: seed.x * scaleFactor,
                          top: seed.y * scaleFactor,
                        }}
                      >
                        <Minus className="w-3 h-3 stroke-[3]" />
                      </div>
                    ))}
                  </>
                )}
              </div>
            );
          }}
        </EditorPreviewStage>

        {/* Active Wand Selection Action Strip */}
        {hasWandSelection && (
          <div className="px-3 py-2 bg-blue-50 border-t border-blue-200/80 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-blue-900 flex items-center gap-1.5 truncate">
              <Wand2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              {wandTapCount > 1 ? `Area Selected (${wandTapCount} regions)` : 'Area Selected'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleApplyWandAction('erase')}
                className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1 shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Erase
              </button>
              <button
                type="button"
                onClick={() => handleApplyWandAction('keep-only')}
                className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 shadow-xs"
                title="Keep selected region and erase everything else"
              >
                <Layers className="w-3.5 h-3.5" />
                Keep Only
              </button>
              <button
                type="button"
                onClick={clearWandSelection}
                className="min-h-[34px] px-2 rounded-lg bg-white border border-blue-200 text-slate-700 hover:bg-slate-50 text-xs font-medium flex items-center gap-1"
                title="Clear selection"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          {/* Tool Switcher */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTool('wand-select')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'wand-select' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Wand</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('manual-erase')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'manual-erase' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span>Eraser</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('magic-erase')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'magic-erase' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Auto Cut</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('restore-brush')}
              className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'restore-brush' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>Restore</span>
            </button>
          </div>

          {tool === 'wand-select' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  {(['replace', 'add', 'subtract'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWandCombineMode(mode)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-md capitalize ${
                        wandCombineMode === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {mode === 'replace' ? 'New' : mode === 'add' ? '+ Add' : '- Sub'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWandContiguous((c) => !c)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      wandContiguous
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                    title="Connected stops at edges; All Matching selects same color everywhere"
                  >
                    {wandContiguous ? 'Connected' : 'All Colors'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWandAutoErase((v) => !v)}
                    aria-pressed={wandAutoErase}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                      wandAutoErase
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                    title="When ON, every tap immediately erases the wand selection"
                  >
                    <Trash2 className="w-3 h-3" />
                    Tap-Erase
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Tolerance</span>
                    <span className="font-mono font-semibold">{wandTolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={95}
                    value={wandTolerance}
                    onChange={(e) => setWandTolerance(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Feather</span>
                    <span className="font-mono font-semibold">{wandFeather}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={wandFeather}
                    onChange={(e) => setWandFeather(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Edge Lock</span>
                    <span className="font-mono font-semibold">{wandEdgeProtect}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={wandEdgeProtect}
                    onChange={(e) => setWandEdgeProtect(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                {wandAutoErase
                  ? 'Tap anywhere to immediately magic-wand erase matching pixels.'
                  : 'Tap any region to select it with the wand, adjust sliders live, then tap Erase or Keep Only.'}
              </p>
            </div>
          )}

          {tool === 'magic-erase' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoMode('smart');
                      runAutoPass(tolerance, feather, 'smart');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md ${
                      autoMode === 'smart' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Smart Subject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoMode('auto-edge');
                      runAutoPass(tolerance, feather, 'auto-edge');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                      autoMode === 'auto-edge' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Edge Flood
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoMode('global');
                      runAutoPass(tolerance, feather, 'global');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                      autoMode === 'global' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Global Color
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => runAutoPass(tolerance, feather, autoMode)}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white flex items-center gap-1 shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Auto Remove BG
                </button>
              </div>

              {/* Interactive Refinement Pins for Smart Subject */}
              <div className="flex items-center justify-between gap-2 flex-wrap p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setAutoPinMode((m) => (m === 'keep' ? 'off' : 'keep'))}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                      autoPinMode === 'keep'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-200 text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    Keep Subject
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoPinMode((m) => (m === 'remove' ? 'off' : 'remove'))}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                      autoPinMode === 'remove'
                        ? 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-white border-slate-200 text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    <Minus className="w-3 h-3" />
                    Remove BG
                  </button>
                  {autoPinMode !== 'off' && (
                    <button
                      type="button"
                      onClick={() => setAutoPinMode('off')}
                      className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:bg-slate-200/60"
                    >
                      Tap Done
                    </button>
                  )}
                </div>
                {(keepSeeds.length > 0 || removeSeeds.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      setKeepSeeds([]);
                      setRemoveSeeds([]);
                      runAutoPass(tolerance, feather, autoMode, [], []);
                    }}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline"
                  >
                    Reset Pins ({keepSeeds.length + removeSeeds.length})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>{autoMode === 'smart' ? 'Cutoff Tightness' : 'Magic Tolerance'}</span>
                    <span className="font-mono">{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Edge Feather</span>
                    <span className="font-mono">{feather}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                {autoPinMode === 'keep'
                  ? 'Tap parts of the subject that were removed to keep them intact.'
                  : autoPinMode === 'remove'
                  ? 'Tap leftover background areas to erase them with smart edge detection.'
                  : autoMode === 'smart'
                  ? 'Tap Auto Remove BG for smart subject detection, or use Keep/Remove pins to refine.'
                  : 'Runs border/color removal, or tap background pockets directly to clear them.'}
              </p>
            </div>
          )}

          {tool === 'manual-erase' && (
            <div className="space-y-2.5">
              {/* Magic Edge Toggle Row */}
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 border border-slate-200/80">
                <button
                  type="button"
                  role="switch"
                  aria-checked={magicBrush}
                  onClick={() => setMagicBrush((v) => !v)}
                  className="flex items-center gap-2 text-left min-w-0"
                >
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      magicBrush ? 'bg-blue-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1">
                      <Sparkles className={`w-3.5 h-3.5 ${magicBrush ? 'text-blue-600' : 'text-slate-400'}`} />
                      Magic Edge Eraser
                    </div>
                    <p className="text-[10px] text-slate-500 truncate">
                      {magicBrush
                        ? 'Detects object edges & erases only matching colors'
                        : 'Standard manual brush eraser'}
                    </p>
                  </div>
                </button>

                {magicBrush && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {sampledSwatch && (
                      <span
                        className="w-5 h-5 rounded-md border border-slate-300 shadow-inner shrink-0"
                        style={{
                          backgroundColor: `rgb(${sampledSwatch.r}, ${sampledSwatch.g}, ${sampledSwatch.b})`,
                        }}
                        title="Last sampled background color"
                      />
                    )}
                    <div className="flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setMagicBrushSampleMode('lock')}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md ${
                          magicBrushSampleMode === 'lock'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600'
                        }`}
                        title="Lock color at stroke start so edges stay protected"
                      >
                        Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => setMagicBrushSampleMode('live')}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md ${
                          magicBrushSampleMode === 'live'
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600'
                        }`}
                        title="Adapt color continuously for gradients"
                      >
                        Live
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Eraser Size</span>
                    <span className="font-mono">{brushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={90}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Brush Softness</span>
                    <span className="font-mono">{brushSoftness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={brushSoftness}
                    onChange={(e) => setBrushSoftness(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>

                {magicBrush && (
                  <>
                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Color Tolerance</span>
                        <span className="font-mono">{magicBrushTolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={85}
                        value={magicBrushTolerance}
                        onChange={(e) => setMagicBrushTolerance(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Edge Detect</span>
                        <span className="font-mono">{magicBrushEdge}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={magicBrushEdge}
                        onChange={(e) => setMagicBrushEdge(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {tool === 'restore-brush' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Restore Size</span>
                  <span className="font-mono">{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={90}
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Softness</span>
                  <span className="font-mono">{brushSoftness}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={brushSoftness}
                  onChange={(e) => setBrushSoftness(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1 pb-safe">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={resetToFullPhoto}
                className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                title="Restore full un-cutout photo inside editor"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Full Photo
              </button>
              {layer.srcDataUrl !== layer.originalSrcDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    clearEditorDraft(draftKey);
                    onRestoreOriginal();
                    onClose();
                  }}
                  className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Revert Layer
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!ready || processing}
              onClick={handleApplyFinal}
              className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 shrink-0"
            >
              {processing ? (
                <>
                  <Sparkles className="w-4 h-4" /> Applying...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" /> Apply
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
