import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eraser,
  Layers,
  Minus,
  Paintbrush,
  Plus,
  RotateCcw,
  Scissors,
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
  refineCutoutEdgesLocally,
  removeBackgroundLocally,
} from '../engine/imageProcessing';
import {
  SuperpixelGraph,
  buildSuperpixelGraph,
  decontaminateEdgesRgb,
  refineSuperpixelMaskToFullAlpha,
  runQuickSelectSuperpixels,
  runSmartGrabCutAuto,
} from '../engine/graphCutEngine';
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

type CutoutTool =
  | 'quick-select'
  | 'wand-select'
  | 'magic-erase'
  | 'manual-erase'
  | 'restore-brush';
type QuickBrushMode = 'add' | 'sub';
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
  const lastStrokeActionRef = useRef<
    'none' | 'brush' | 'quick' | 'wand' | 'magic-erase' | 'pin-keep' | 'pin-remove'
  >('none');
  const previewRafRef = useRef<number | null>(null);
  const antsPhaseRef = useRef(0);
  const autoHasRunRef = useRef<boolean>(false);
  const autoSliderSnapshotTakenRef = useRef<boolean>(false);

  // Superpixel Graph Cut refs (cached once per photo for instant Quick Select & Smart Auto Cut)
  const superpixelGraphRef = useRef<SuperpixelGraph | null>(null);
  const quickHardLabelsRef = useRef<Int8Array | null>(null);
  const quickSpMaskRef = useRef<Uint8Array | null>(null);
  const quickLastRunTsRef = useRef<number>(0);
  const quickDirtyRef = useRef<boolean>(false);
  const quickPreStrokeRef = useRef<{
    labels: Int8Array | null;
    spMask: Uint8Array | null;
    wandMask: Uint8Array | null;
    hadSelection: boolean;
  } | null>(null);

  // Magic wand state refs (base mask + latest seed lets tolerance/feather sliders live-update the last tap)
  const wandMaskRef = useRef<Uint8Array | null>(null);
  const wandPreTapMaskRef = useRef<Uint8Array | null>(null);
  const lastWandTapRef = useRef<{ x: number; y: number; mode: WandCombineMode } | null>(null);
  const wandPreStrokeRef = useRef<{
    mask: Uint8Array | null;
    preTapMask: Uint8Array | null;
    lastTap: { x: number; y: number; mode: WandCombineMode } | null;
    hadSelection: boolean;
    tapCount: number;
  } | null>(null);

  // Magic brush locked color during a stroke
  const lockedBrushColorRef = useRef<RGB | null>(null);
  const lastReportedSwatchRef = useRef<RGB | null>(null);

  const draftKey = `cutout:${layer.id}`;
  const draftRef = useRef<{
    tolerance?: number;
    feather?: number;
    autoMode?: AutoCutoutMode;
    tool?: CutoutTool;
    quickBrushSize?: number;
    quickBrushMode?: QuickBrushMode;
    quickExpandBias?: number;
    quickSmoothness?: number;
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
  const [tool, setTool] = useState<CutoutTool>(draft?.tool ?? 'quick-select');

  // Quick Select (SLIC + GMM + Dinic Min-Cut Graph Cut) settings
  const [quickBrushMode, setQuickBrushMode] = useState<QuickBrushMode>(
    draft?.quickBrushMode ?? 'add'
  );
  const [quickBrushSize, setQuickBrushSize] = useState<number>(draft?.quickBrushSize ?? 28);
  const [quickExpandBias, setQuickExpandBias] = useState<number>(draft?.quickExpandBias ?? 0);
  const [quickSmoothness, setQuickSmoothness] = useState<number>(draft?.quickSmoothness ?? 14);
  const [hasQuickSelection, setHasQuickSelection] = useState(false);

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
        quickBrushSize,
        quickBrushMode,
        quickExpandBias,
        quickSmoothness,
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
    quickBrushSize,
    quickBrushMode,
    quickExpandBias,
    quickSmoothness,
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
    quickHardLabelsRef.current = null;
    quickSpMaskRef.current = null;
    quickDirtyRef.current = false;
    setHasWandSelection(false);
    setHasQuickSelection(false);
    setWandTapCount(0);
    flushSelectionOverlay();
  };

  const ensureSuperpixelGraph = (): SuperpixelGraph | null => {
    if (!originalDataRef.current) return null;
    if (!superpixelGraphRef.current) {
      superpixelGraphRef.current = buildSuperpixelGraph(originalDataRef.current, 920, 264);
    }
    return superpixelGraphRef.current;
  };

  const rasterizeSpMaskToPreview = (graph: SuperpixelGraph, spMask: Uint8Array): Uint8Array => {
    const work = workingDataRef.current ?? originalDataRef.current!;
    const w = work.width;
    const h = work.height;
    const out = new Uint8Array(w * h);
    const { gw, gh, pixelLabels } = graph;
    const sx = gw / Math.max(1, w);
    const sy = gh / Math.max(1, h);
    for (let y = 0; y < h; y++) {
      const gy = Math.min(gh - 1, Math.floor(y * sy));
      const gRow = gy * gw;
      const oRow = y * w;
      for (let x = 0; x < w; x++) {
        const gx = Math.min(gw - 1, Math.floor(x * sx));
        out[oRow + x] = spMask[pixelLabels[gRow + gx]] ? 255 : 0;
      }
    }
    return out;
  };

  const stampQuickSelectAt = (pt: { x: number; y: number }, mode: QuickBrushMode): boolean => {
    const graph = ensureSuperpixelGraph();
    if (!graph || !originalDataRef.current) return false;
    if (!quickHardLabelsRef.current || quickHardLabelsRef.current.length !== graph.count) {
      quickHardLabelsRef.current = new Int8Array(graph.count);
    }
    const labels = quickHardLabelsRef.current;
    const val: 1 | -1 = mode === 'add' ? 1 : -1;
    const { origWidth, origHeight, gw, gh, pixelLabels } = graph;
    const cx = (pt.x / Math.max(1, origWidth)) * gw;
    const cy = (pt.y / Math.max(1, origHeight)) * gh;
    const rg = Math.max(1.5, (quickBrushSize / Math.max(1, origWidth)) * gw);
    const rSq = rg * rg;
    const minX = Math.max(0, Math.floor(cx - rg));
    const maxX = Math.min(gw - 1, Math.ceil(cx + rg));
    const minY = Math.max(0, Math.floor(cy - rg));
    const maxY = Math.min(gh - 1, Math.ceil(cy + rg));

    let changed = false;
    for (let gy = minY; gy <= maxY; gy++) {
      const dy = gy - cy;
      const dySq = dy * dy;
      const gRow = gy * gw;
      for (let gx = minX; gx <= maxX; gx++) {
        const dx = gx - cx;
        if (dx * dx + dySq > rSq) continue;
        const sp = pixelLabels[gRow + gx];
        if (labels[sp] !== val) {
          labels[sp] = val;
          changed = true;
        }
      }
    }
    // Always stamp center pixel so tiny taps still catch a superpixel
    const gx0 = Math.max(0, Math.min(gw - 1, Math.round(cx)));
    const gy0 = Math.max(0, Math.min(gh - 1, Math.round(cy)));
    const centerSp = pixelLabels[gy0 * gw + gx0];
    if (labels[centerSp] !== val) {
      labels[centerSp] = val;
      changed = true;
    }
    return changed;
  };

  const solveQuickSelect = (force = false) => {
    const graph = ensureSuperpixelGraph();
    const labels = quickHardLabelsRef.current;
    if (!graph || !labels) return;
    const now = performance.now();
    if (!force && now - quickLastRunTsRef.current < 55) return;
    quickLastRunTsRef.current = now;
    quickDirtyRef.current = false;

    const spMask = runQuickSelectSuperpixels(graph, labels, {
      smoothness: quickSmoothness,
      expandBias: quickExpandBias,
    });
    quickSpMaskRef.current = spMask;

    let anySelected = false;
    for (let i = 0; i < spMask.length; i++) {
      if (spMask[i]) {
        anySelected = true;
        break;
      }
    }
    wandMaskRef.current = anySelected ? rasterizeSpMaskToPreview(graph, spMask) : null;
    setHasQuickSelection(anySelected);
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
        superpixelGraphRef.current = null;
        quickHardLabelsRef.current = null;
        quickSpMaskRef.current = null;
        edgeMapRef.current = computeEdgeMap(orig);

        // Preserve prior cutout edits when re-opening; otherwise keep full or run auto pass
        if (layer.srcDataUrl !== layer.originalSrcDataUrl) {
          const curImg = await loadImageElement(layer.srcDataUrl);
          if (!active) return;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(curImg, 0, 0, w, h);
          workingDataRef.current = ctx.getImageData(0, 0, w, h);
        } else if ((draft?.tool ?? 'quick-select') === 'magic-erase') {
          autoHasRunRef.current = true;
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
    if ((!hasWandSelection && !hasQuickSelection) || showOriginal) return;
    const timer = window.setInterval(() => {
      antsPhaseRef.current = (antsPhaseRef.current + 1) & 7;
      flushSelectionOverlay(antsPhaseRef.current);
    }, 140);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasWandSelection, hasQuickSelection, showOriginal]);

  // Live-update Quick Select graph cut when Expand/Tighten or Edge Snap sliders move
  useEffect(() => {
    if (!ready || !hasQuickSelection || !quickHardLabelsRef.current) return;
    solveQuickSelect(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickExpandBias, quickSmoothness]);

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
    nextRemoveSeeds = removeSeeds,
    shouldPushUndo = true
  ) => {
    if (!originalDataRef.current) return;
    if (shouldPushUndo) pushUndoSnapshot();
    clearWandSelection();
    autoHasRunRef.current = true;
    if (nextMode === 'smart') {
      const graph = ensureSuperpixelGraph();
      workingDataRef.current = runSmartGrabCutAuto(originalDataRef.current, graph, {
        tolerance: nextTol,
        feather: nextFeather,
        keepPoints: nextKeepSeeds,
        removePoints: nextRemoveSeeds,
      });
    } else {
      workingDataRef.current = removeBackgroundLocally(originalDataRef.current, {
        tolerance: nextTol,
        feather: nextFeather,
        mode: nextMode,
        extraSeeds: nextRemoveSeeds,
        protectedPoints: nextKeepSeeds,
      });
    }
    flushPreview();
  };

  // Live-update Auto cutout smoothly when Tolerance or Edge Feather sliders move after Auto has run
  useEffect(() => {
    if (!ready || tool !== 'magic-erase' || !autoHasRunRef.current) return;
    const timer = window.setTimeout(() => {
      runAutoPass(tolerance, feather, autoMode, keepSeeds, removeSeeds, false);
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tolerance, feather]);

  const resetToFullPhoto = () => {
    if (!originalDataRef.current) return;
    pushUndoSnapshot();
    clearWandSelection();
    autoHasRunRef.current = false;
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

  const handleRefineEdges = () => {
    if (!workingDataRef.current || !originalDataRef.current) return;
    pushUndoSnapshot();
    clearWandSelection();
    workingDataRef.current = refineCutoutEdgesLocally(
      workingDataRef.current,
      originalDataRef.current,
      { radius: Math.max(3, Math.min(10, 3 + Math.round(feather * 0.3))), crispness: 6.8, defringe: true }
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
    if (!workingDataRef.current) return;
    if (hasQuickSelection && quickSpMaskRef.current && superpixelGraphRef.current) {
      pushUndoSnapshot();
      const work = workingDataRef.current;
      const alphaMask = refineSuperpixelMaskToFullAlpha(
        superpixelGraphRef.current,
        quickSpMaskRef.current,
        work,
        { feather: 1 }
      );
      const out = new Uint8ClampedArray(work.data);
      const total = work.width * work.height;
      const finalAlpha = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        const i4 = i * 4;
        if (out[i4 + 3] === 0) continue;
        const m = alphaMask[i] / 255;
        const a =
          action === 'erase'
            ? Math.round(out[i4 + 3] * (1 - m))
            : Math.round(out[i4 + 3] * m);
        out[i4 + 3] = a;
        finalAlpha[i] = a;
      }
      if (action === 'keep-only') {
        decontaminateEdgesRgb(out, finalAlpha, work.width, work.height, 5);
      }
      workingDataRef.current = new ImageData(out, work.width, work.height);
      clearWandSelection();
      flushPreview();
      return;
    }

    if (!wandMaskRef.current) return;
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

    if (tool === 'quick-select') {
      quickPreStrokeRef.current = {
        labels: quickHardLabelsRef.current ? new Int8Array(quickHardLabelsRef.current) : null,
        spMask: quickSpMaskRef.current ? new Uint8Array(quickSpMaskRef.current) : null,
        wandMask: wandMaskRef.current ? new Uint8Array(wandMaskRef.current) : null,
        hadSelection: hasQuickSelection,
      };
      lastStrokeActionRef.current = 'quick';
      isDrawingRef.current = true;
      strokeLastPtRef.current = pt;
      setBrushCursor(pt);
      const changed = stampQuickSelectAt(pt, quickBrushMode);
      if (changed) {
        solveQuickSelect(true);
      }
      return;
    }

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
        lastStrokeActionRef.current = 'magic-erase';
        workingDataRef.current = applyCutoutWandMask(
          workingDataRef.current,
          incomingMask,
          'erase'
        );
        clearWandSelection();
        flushPreview();
        return;
      }

      wandPreStrokeRef.current = {
        mask: wandMaskRef.current ? new Uint8Array(wandMaskRef.current) : null,
        preTapMask: wandPreTapMaskRef.current ? new Uint8Array(wandPreTapMaskRef.current) : null,
        lastTap: lastWandTapRef.current ? { ...lastWandTapRef.current } : null,
        hadSelection: hasWandSelection,
        tapCount: wandTapCount,
      };
      lastStrokeActionRef.current = 'wand';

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
        lastStrokeActionRef.current = 'pin-keep';
        const nextKeep = [...keepSeeds, pt];
        setKeepSeeds(nextKeep);
        runAutoPass(tolerance, feather, autoMode, nextKeep, removeSeeds);
        return;
      }
      if (autoPinMode === 'remove') {
        lastStrokeActionRef.current = 'pin-remove';
        const nextRemove = [...removeSeeds, pt];
        setRemoveSeeds(nextRemove);
        runAutoPass(tolerance, feather, autoMode, keepSeeds, nextRemove);
        return;
      }
      pushUndoSnapshot();
      lastStrokeActionRef.current = 'magic-erase';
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
    lastStrokeActionRef.current = 'brush';

    isDrawingRef.current = true;
    lockedBrushColorRef.current = null;
    strokeLastPtRef.current = pt;
    setBrushCursor(pt);
    applyDabAt(pt);
    flushPreview();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (
      (tool === 'quick-select' || tool === 'manual-erase' || tool === 'restore-brush') &&
      (isDrawingRef.current || e.pointerType === 'mouse')
    ) {
      setBrushCursor(pt);
    } else if (brushCursor) {
      setBrushCursor(null);
    }

    if (!isDrawingRef.current || !workingDataRef.current || !originalDataRef.current) return;

    if (tool === 'quick-select') {
      const prev = strokeLastPtRef.current ?? pt;
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(4, quickBrushSize * 0.4)));
      let anyChanged = false;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (
          stampQuickSelectAt(
            {
              x: prev.x + (pt.x - prev.x) * t,
              y: prev.y + (pt.y - prev.y) * t,
            },
            quickBrushMode
          )
        ) {
          anyChanged = true;
        }
      }
      strokeLastPtRef.current = pt;
      if (anyChanged) {
        quickDirtyRef.current = true;
        solveQuickSelect(false);
      }
      return;
    }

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
    lastStrokeActionRef.current = 'none';
    quickPreStrokeRef.current = null;
    wandPreStrokeRef.current = null;
    setBrushCursor(null);
    if (tool === 'quick-select') {
      if (wasDrawing && quickDirtyRef.current) {
        solveQuickSelect(true);
      }
      return;
    }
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
            <h2 className="text-sm font-semibold text-slate-900 truncate">Cutout & Quick Select</h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              Superpixel Quick Select, GrabCut Auto Cut, Magic Wand & RGB edge refinement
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
            setShowOriginal(false);
            isDrawingRef.current = false;
            strokeLastPtRef.current = null;
            lockedBrushColorRef.current = null;
            setBrushCursor(null);

            const action = lastStrokeActionRef.current;
            const elapsed = Date.now() - lastStrokeStartRef.current;
            lastStrokeActionRef.current = 'none';
            lastStrokeStartRef.current = 0;

            // Only roll back the accidental first-finger touch of THIS pinch gesture.
            // Never pop a previous completed cut or clear an active selection.
            if (elapsed < 450 && action !== 'none') {
              if (action === 'quick' && quickPreStrokeRef.current) {
                const snap = quickPreStrokeRef.current;
                quickHardLabelsRef.current = snap.labels;
                quickSpMaskRef.current = snap.spMask;
                wandMaskRef.current = snap.wandMask;
                quickDirtyRef.current = false;
                setHasQuickSelection(snap.hadSelection);
                flushSelectionOverlay();
              } else if (action === 'wand' && wandPreStrokeRef.current) {
                const snap = wandPreStrokeRef.current;
                wandMaskRef.current = snap.mask;
                wandPreTapMaskRef.current = snap.preTapMask;
                lastWandTapRef.current = snap.lastTap;
                setHasWandSelection(snap.hadSelection);
                setWandTapCount(snap.tapCount);
                flushSelectionOverlay();
              } else if (
                (action === 'brush' || action === 'magic-erase' || action === 'pin-keep' || action === 'pin-remove') &&
                undoStackRef.current.length > 0 &&
                workingDataRef.current
              ) {
                const prev = undoStackRef.current.pop()!;
                workingDataRef.current = new ImageData(
                  new Uint8ClampedArray(prev),
                  workingDataRef.current.width,
                  workingDataRef.current.height
                );
                setUndoCount(undoStackRef.current.length);
                if (action === 'pin-keep') {
                  setKeepSeeds((seeds) => seeds.slice(0, -1));
                } else if (action === 'pin-remove') {
                  setRemoveSeeds((seeds) => seeds.slice(0, -1));
                }
                flushPreview();
              }
            }
            quickPreStrokeRef.current = null;
            wandPreStrokeRef.current = null;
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
                  (tool === 'quick-select' ||
                    tool === 'manual-erase' ||
                    tool === 'restore-brush') &&
                  !showOriginal && (
                    <div
                      className={`absolute pointer-events-none rounded-full border-2 shadow-[0_0_0_1px_rgba(15,23,42,0.55)] -translate-x-1/2 -translate-y-1/2 ${
                        tool === 'quick-select'
                          ? quickBrushMode === 'add'
                            ? 'border-blue-500 bg-blue-500/15'
                            : 'border-rose-500 bg-rose-500/15'
                          : tool === 'manual-erase' && magicBrush
                          ? 'border-sky-400 bg-sky-400/10'
                          : tool === 'restore-brush'
                          ? 'border-emerald-400 bg-emerald-400/10'
                          : 'border-white bg-white/10'
                      }`}
                      style={{
                        left: brushCursor.x * scaleFactor,
                        top: brushCursor.y * scaleFactor,
                        width: Math.max(
                          8,
                          (tool === 'quick-select' ? quickBrushSize : brushSize) *
                            2 *
                            scaleFactor
                        ),
                        height: Math.max(
                          8,
                          (tool === 'quick-select' ? quickBrushSize : brushSize) *
                            2 *
                            scaleFactor
                        ),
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

        {/* Active Quick Select / Wand Selection Action Strip */}
        {(hasWandSelection || hasQuickSelection) && (
          <div className="px-3 py-2 bg-blue-50 border-t border-blue-200/80 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-blue-900 flex items-center gap-1.5 truncate">
              {hasQuickSelection ? (
                <Scissors className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              ) : (
                <Wand2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              )}
              {hasQuickSelection
                ? 'Subject Selected'
                : wandTapCount > 1
                ? `Area Selected (${wandTapCount} regions)`
                : 'Area Selected'}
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
                title="Keep selected region with color-guided edge refinement & halo removal"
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
          <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                if (tool !== 'quick-select' && hasWandSelection) clearWandSelection();
                setTool('quick-select');
              }}
              className={`py-2 px-0.5 rounded-lg text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'quick-select' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span>Quick</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('magic-erase')}
              className={`py-2 px-0.5 rounded-lg text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'magic-erase' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Auto</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (tool !== 'wand-select' && hasQuickSelection) clearWandSelection();
                setTool('wand-select');
              }}
              className={`py-2 px-0.5 rounded-lg text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'wand-select' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span>Wand</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('manual-erase')}
              className={`py-2 px-0.5 rounded-lg text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'manual-erase' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Eraser className="w-3.5 h-3.5 shrink-0" />
              <span>Eraser</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('restore-brush')}
              className={`py-2 px-0.5 rounded-lg text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                tool === 'restore-brush' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>Restore</span>
            </button>
          </div>

          {tool === 'quick-select' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setQuickBrushMode('add')}
                    className={`px-3 py-1.5 text-[11px] font-semibold rounded-md flex items-center gap-1 ${
                      quickBrushMode === 'add'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    Select
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickBrushMode('sub')}
                    className={`px-3 py-1.5 text-[11px] font-semibold rounded-md flex items-center gap-1 ${
                      quickBrushMode === 'sub'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <Minus className="w-3 h-3" />
                    Remove
                  </button>
                </div>

                {hasQuickSelection && (
                  <button
                    type="button"
                    onClick={clearWandSelection}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Reset Selection
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Brush</span>
                    <span className="font-mono font-semibold">{quickBrushSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    value={quickBrushSize}
                    onChange={(e) => setQuickBrushSize(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Expand</span>
                    <span className="font-mono font-semibold">
                      {quickExpandBias > 0 ? `+${quickExpandBias}` : quickExpandBias}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={4}
                    step={0.5}
                    value={quickExpandBias}
                    onChange={(e) => setQuickExpandBias(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Edge Snap</span>
                    <span className="font-mono font-semibold">{quickSmoothness}</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={28}
                    value={quickSmoothness}
                    onChange={(e) => setQuickSmoothness(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                {quickBrushMode === 'add'
                  ? 'Drag across your subject—superpixel Graph Cut snaps around edges live. Switch to − Remove to exclude areas, then tap Keep Only.'
                  : 'Drag over background areas that slipped in to push the cut boundary cleanly back.'}
              </p>
            </div>
          )}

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
                    <span>Tolerance</span>
                    <span className="font-mono">{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={tolerance}
                    onPointerDown={() => {
                      if (autoHasRunRef.current && !autoSliderSnapshotTakenRef.current) {
                        autoSliderSnapshotTakenRef.current = true;
                        pushUndoSnapshot();
                      }
                    }}
                    onPointerUp={() => {
                      autoSliderSnapshotTakenRef.current = false;
                    }}
                    onPointerCancel={() => {
                      autoSliderSnapshotTakenRef.current = false;
                    }}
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
                    onPointerDown={() => {
                      if (autoHasRunRef.current && !autoSliderSnapshotTakenRef.current) {
                        autoSliderSnapshotTakenRef.current = true;
                        pushUndoSnapshot();
                      }
                    }}
                    onPointerUp={() => {
                      autoSliderSnapshotTakenRef.current = false;
                    }}
                    onPointerCancel={() => {
                      autoSliderSnapshotTakenRef.current = false;
                    }}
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
                disabled={!ready || processing}
                onClick={handleRefineEdges}
                className="min-h-[42px] px-2.5 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-50 disabled:opacity-40 text-xs font-semibold text-blue-700 flex items-center gap-1"
                title="Snap matte onto fine hair/edges and remove colored halos"
              >
                <Sparkles className="w-3.5 h-3.5" /> Refine Edges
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
