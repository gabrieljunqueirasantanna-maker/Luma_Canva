import {
  AdjustmentKind,
  AdjustmentLayer,
  AdjustmentParams,
  CurvePoint,
  DEFAULT_FILTERS,
  ExpertBrushPresetId,
  ExpertBrushSettings,
  ExpertToolId,
  LayerItem,
  PerspectiveCornerOffsets,
  RasterLayer,
  SymmetryRulerConfig,
} from '../types/studio';

/* -------------------- DEFAULTS & PRESETS -------------------- */

export const DEFAULT_EXPERT_BRUSH_SETTINGS: ExpertBrushSettings = {
  presetId: 'soft-ink',
  color: '#3B82F6',
  secondaryColor: '#FFFFFF',
  size: 24,
  opacity: 1,
  flow: 0.92,
  hardness: 82,
  spacing: 0.14,
  taper: 35,
  jitter: 0,
  stabilizer: 3,
  smudgeStrength: 62,
  blurStrength: 55,
  bucketTolerance: 28,
  bucketSampleAll: true,
  bucketContiguous: true,
  gradientKind: 'linear',
  gradientFadeToTransparent: false,
  wandTolerance: 26,
  wandContiguous: true,
  wandSampleAll: true,
  selectionMode: 'add',
  selectionFeather: 0,
  quickMaskErase: false,
  cloneAligned: true,
  cloneSampleAll: true,
  liquifyMode: 'push',
  liquifyStrength: 58,
  brushBleedLayers: false,
  bleedMix: 55,
  smudgeSampleAll: false,
  blurSampleAll: false,
  eraserBleedLayers: false,
  eyedropperSampleAll: true,
  liquifySampleAll: false,
  gradientBleedLayers: false,
};

export const DEFAULT_EXPERT_RULER: SymmetryRulerConfig = {
  kind: 'none',
  centerX: 0.5,
  centerY: 0.5,
  angleDeg: 0,
  radialCount: 6,
  radialMirror: true,
  guideRadius: 260,
};

export interface ExpertBrushPresetDef {
  id: ExpertBrushPresetId;
  name: string;
  desc: string;
  patch: Partial<ExpertBrushSettings>;
}

export const EXPERT_BRUSH_PRESETS: ExpertBrushPresetDef[] = [
  {
    id: 'hard-pen',
    name: 'G-Pen Ink',
    desc: 'Crisp anime lineart',
    patch: { hardness: 96, flow: 1, spacing: 0.08, taper: 65, jitter: 0 },
  },
  {
    id: 'soft-ink',
    name: 'Studio Round',
    desc: 'Balanced smooth stroke',
    patch: { hardness: 82, flow: 0.92, spacing: 0.14, taper: 35, jitter: 0 },
  },
  {
    id: 'airbrush',
    name: 'Soft Airbrush',
    desc: 'Feathered shading mist',
    patch: { hardness: 12, flow: 0.32, spacing: 0.12, taper: 0, jitter: 4 },
  },
  {
    id: 'watercolor',
    name: 'Wet Watercolor',
    desc: 'Translucent layered wash',
    patch: { hardness: 38, flow: 0.44, spacing: 0.18, taper: 20, jitter: 8 },
  },
  {
    id: 'bristle-oil',
    name: 'Oil Bristle',
    desc: 'Textured painter strokes',
    patch: { hardness: 76, flow: 0.85, spacing: 0.16, taper: 25, jitter: 18 },
  },
  {
    id: 'charcoal',
    name: 'Dry Charcoal',
    desc: 'Grainy sketch texture',
    patch: { hardness: 58, flow: 0.68, spacing: 0.22, taper: 30, jitter: 34 },
  },
  {
    id: 'calligraphy',
    name: 'Flat Nib',
    desc: 'Chiseled ink calligraphy',
    patch: { hardness: 92, flow: 0.96, spacing: 0.07, taper: 45, jitter: 0 },
  },
  {
    id: 'marker',
    name: 'Alcohol Marker',
    desc: 'Smooth chisel blend',
    patch: { hardness: 88, flow: 0.72, spacing: 0.1, taper: 10, jitter: 0 },
  },
  {
    id: 'neon-glow',
    name: 'Neon Glow',
    desc: 'Luminous outer halo',
    patch: { hardness: 65, flow: 0.95, spacing: 0.1, taper: 15, jitter: 0 },
  },
  {
    id: 'pixel-square',
    name: 'Pixel Crisp',
    desc: 'Sharp pixel art block',
    patch: { hardness: 100, flow: 1, spacing: 0.12, taper: 0, jitter: 0 },
  },
];

/* -------------------- LIVE BUFFER POOL -------------------- */

const liveBufferPool = new Map<
  string,
  { canvas: HTMLCanvasElement; sig: string; dirty: boolean }
>();

export function getLiveBufferCanvas(
  bufferKey: string,
  width: number,
  height: number,
  srcDataUrl?: string
): HTMLCanvasElement {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const existing = liveBufferPool.get(bufferKey);
  if (existing && existing.canvas.width === safeW && existing.canvas.height === safeH) {
    if (existing.dirty || !srcDataUrl || existing.sig === srcDataUrl) {
      return existing.canvas;
    }
    const existingCtx = existing.canvas.getContext('2d');
    if (existingCtx) {
      const img = new Image();
      img.onload = () => {
        const entry = liveBufferPool.get(bufferKey);
        if (!entry || entry.dirty || entry.sig !== srcDataUrl) return;
        const c2 = entry.canvas.getContext('2d');
        if (c2) {
          c2.clearRect(0, 0, safeW, safeH);
          c2.drawImage(img, 0, 0, safeW, safeH);
        }
      };
      img.src = srcDataUrl;
      if (img.complete && img.naturalWidth > 0) {
        existingCtx.clearRect(0, 0, safeW, safeH);
        existingCtx.drawImage(img, 0, 0, safeW, safeH);
      }
      existing.sig = srcDataUrl;
      return existing.canvas;
    }
  }
  const canvas = existing?.canvas ?? document.createElement('canvas');
  canvas.width = safeW;
  canvas.height = safeH;
  const ctx = canvas.getContext('2d');
  if (ctx && srcDataUrl) {
    const img = new Image();
    img.onload = () => {
      const entry = liveBufferPool.get(bufferKey);
      if (!entry || entry.dirty) return;
      const c2 = entry.canvas.getContext('2d');
      if (c2) {
        c2.clearRect(0, 0, safeW, safeH);
        c2.drawImage(img, 0, 0, safeW, safeH);
      }
    };
    img.src = srcDataUrl;
    if (img.complete && img.naturalWidth > 0 && ctx) {
      ctx.clearRect(0, 0, safeW, safeH);
      ctx.drawImage(img, 0, 0, safeW, safeH);
    }
  }
  liveBufferPool.set(bufferKey, { canvas, sig: srcDataUrl ?? '', dirty: false });
  return canvas;
}

export function peekLiveBufferCanvas(bufferKey: string): HTMLCanvasElement | null {
  return liveBufferPool.get(bufferKey)?.canvas ?? null;
}

export function setLiveBufferCanvas(
  bufferKey: string,
  canvas: HTMLCanvasElement,
  sig = '',
  dirty = true
): void {
  liveBufferPool.set(bufferKey, { canvas, sig, dirty });
}

export function markLiveBufferDirty(bufferKey: string, dirty = true): void {
  const entry = liveBufferPool.get(bufferKey);
  if (entry) entry.dirty = dirty;
}

export function clearLiveBufferKey(bufferKey: string): void {
  liveBufferPool.delete(bufferKey);
}

export async function ensureLiveBufferLoaded(
  bufferKey: string,
  width: number,
  height: number,
  srcDataUrl: string
): Promise<HTMLCanvasElement> {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const existing = liveBufferPool.get(bufferKey);
  if (
    existing &&
    existing.canvas.width === safeW &&
    existing.canvas.height === safeH &&
    (existing.dirty || existing.sig === srcDataUrl)
  ) {
    return existing.canvas;
  }
  const canvas = document.createElement('canvas');
  canvas.width = safeW;
  canvas.height = safeH;
  if (srcDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, safeW, safeH);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = srcDataUrl;
    });
  }
  liveBufferPool.set(bufferKey, { canvas, sig: srcDataUrl, dirty: false });
  return canvas;
}

/* -------------------- FACTORIES -------------------- */

export function createBlankRasterLayer(
  width: number,
  height: number,
  name = 'Pixel Layer'
): RasterLayer {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const c = document.createElement('canvas');
  c.width = safeW;
  c.height = safeH;
  const srcDataUrl = c.toDataURL('image/png');
  const id = `layer-raster-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  setLiveBufferCanvas(`raster:${id}`, c, srcDataUrl, false);
  return {
    id,
    name,
    type: 'raster',
    x: 0,
    y: 0,
    width: safeW,
    height: safeH,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    srcDataUrl,
    naturalWidth: safeW,
    naturalHeight: safeH,
    alphaLock: false,
    filters: { ...DEFAULT_FILTERS },
  };
}

export function createBlankMaskDataUrl(
  width: number,
  height: number,
  fillWhite = true
): string {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const c = document.createElement('canvas');
  c.width = safeW;
  c.height = safeH;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = fillWhite ? '#FFFFFF' : '#000000';
    ctx.fillRect(0, 0, safeW, safeH);
  }
  return c.toDataURL('image/png');
}

const DEFAULT_CURVE_POINTS: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

export function getDefaultAdjustmentParams(kind: AdjustmentKind): AdjustmentParams {
  switch (kind) {
    case 'curves':
      return {
        curves: {
          master: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
          red: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
          green: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
          blue: DEFAULT_CURVE_POINTS.map((p) => ({ ...p })),
        },
      };
    case 'levels':
      return {
        levels: {
          channel: 'rgb',
          inBlack: 0,
          gamma: 1,
          inWhite: 255,
          outBlack: 0,
          outWhite: 255,
        },
      };
    case 'hsl':
      return {
        hsl: { hue: 0, saturation: 0, lightness: 0, colorize: false },
      };
    case 'color-balance':
      return {
        colorBalance: {
          shadows: [0, 0, 0],
          midtones: [0, 0, 0],
          highlights: [0, 0, 0],
        },
      };
    case 'exposure':
      return {
        exposure: { exposure: 0, contrast: 0, highlights: 0, shadows: 0 },
      };
    case 'gradient-map':
      return {
        gradientMap: {
          stops: [
            { id: 'gm-1', offset: 0, color: '#0F172A' },
            { id: 'gm-2', offset: 0.5, color: '#3B82F6' },
            { id: 'gm-3', offset: 1, color: '#F8FAFC' },
          ],
        },
      };
    case 'posterize':
      return { posterizeLevels: 6 };
    case 'threshold':
      return { thresholdLevel: 128 };
    case 'invert':
      return {};
  }
}

export const ADJUSTMENT_LABELS: Record<AdjustmentKind, string> = {
  curves: 'Curves',
  levels: 'Levels',
  hsl: 'Hue / Saturation',
  'color-balance': 'Color Balance',
  exposure: 'Exposure & Tone',
  'gradient-map': 'Gradient Map',
  posterize: 'Posterize',
  threshold: 'Threshold',
  invert: 'Invert',
};

export function createDefaultAdjustmentLayer(
  kind: AdjustmentKind,
  docWidth: number,
  docHeight: number,
  clippedToPrevious = false
): AdjustmentLayer {
  return {
    id: `layer-adj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: ADJUSTMENT_LABELS[kind],
    type: 'adjustment',
    adjustmentKind: kind,
    params: getDefaultAdjustmentParams(kind),
    x: 0,
    y: 0,
    width: docWidth,
    height: docHeight,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    clippedToPrevious,
  };
}

/* -------------------- COORDINATE TRANSFORMS -------------------- */

export function docPointToLayerLocal(
  docX: number,
  docY: number,
  layer: LayerItem
): { x: number; y: number } {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const rad = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = docX - cx;
  const dy = docY - cy;
  let lx = dx * cos - dy * sin;
  let ly = dx * sin + dy * cos;
  if (layer.flipX) lx = -lx;
  if (layer.flipY) ly = -ly;
  return {
    x: lx + layer.width / 2,
    y: ly + layer.height / 2,
  };
}

export function layerLocalToDocPoint(
  localX: number,
  localY: number,
  layer: LayerItem
): { x: number; y: number } {
  let lx = localX - layer.width / 2;
  let ly = localY - layer.height / 2;
  if (layer.flipX) lx = -lx;
  if (layer.flipY) ly = -ly;
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: layer.x + layer.width / 2 + lx * cos - ly * sin,
    y: layer.y + layer.height / 2 + lx * sin + ly * cos,
  };
}

/* -------------------- STABILIZER & SYMMETRY RULERS -------------------- */

export function applyStrokeStabilizer(
  rawPt: { x: number; y: number },
  prevSmoothed: { x: number; y: number } | null,
  level: number
): { x: number; y: number } {
  if (!prevSmoothed || level <= 0) return rawPt;
  const clamped = Math.max(0, Math.min(10, level));
  // Higher stabilizer -> lower alpha -> smoother spring drag
  const alpha = 1 - (clamped / 11.2);
  return {
    x: prevSmoothed.x + (rawPt.x - prevSmoothed.x) * alpha,
    y: prevSmoothed.y + (rawPt.y - prevSmoothed.y) * alpha,
  };
}

export function constrainPointToRuler(
  pt: { x: number; y: number },
  anchorPt: { x: number; y: number } | null,
  ruler: SymmetryRulerConfig,
  docW: number,
  docH: number
): { x: number; y: number } {
  const cx = ruler.centerX * docW;
  const cy = ruler.centerY * docH;
  if (ruler.kind === 'straight') {
    const ref = anchorPt ?? { x: cx, y: cy };
    const rad = (ruler.angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    const t = (pt.x - ref.x) * ux + (pt.y - ref.y) * uy;
    return { x: ref.x + t * ux, y: ref.y + t * uy };
  }
  if (ruler.kind === 'ellipse') {
    const r = Math.max(24, ruler.guideRadius);
    const ang = Math.atan2(pt.y - cy, pt.x - cx);
    return {
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
    };
  }
  return pt;
}

export function expandPointWithSymmetry(
  pt: { x: number; y: number },
  ruler: SymmetryRulerConfig,
  docW: number,
  docH: number
): Array<{ x: number; y: number }> {
  const cx = ruler.centerX * docW;
  const cy = ruler.centerY * docH;
  if (ruler.kind === 'none' || ruler.kind === 'straight' || ruler.kind === 'ellipse') {
    return [pt];
  }
  if (ruler.kind === 'mirror-v') {
    return [pt, { x: 2 * cx - pt.x, y: pt.y }];
  }
  if (ruler.kind === 'mirror-h') {
    return [pt, { x: pt.x, y: 2 * cy - pt.y }];
  }
  if (ruler.kind === 'mirror-angle') {
    const rad = (ruler.angleDeg * Math.PI) / 180;
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const cos2 = Math.cos(2 * rad);
    const sin2 = Math.sin(2 * rad);
    return [
      pt,
      {
        x: cx + dx * cos2 + dy * sin2,
        y: cy + dx * sin2 - dy * cos2,
      },
    ];
  }
  if (ruler.kind === 'radial') {
    const count = Math.max(2, Math.min(16, Math.round(ruler.radialCount)));
    const dx = pt.x - cx;
    const dy = pt.y - cy;
    const results: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      results.push({
        x: cx + dx * cos - dy * sin,
        y: cy + dx * sin + dy * cos,
      });
      if (ruler.radialMirror) {
        const mx = -dx;
        const my = dy;
        results.push({
          x: cx + mx * cos - my * sin,
          y: cy + mx * sin + my * cos,
        });
      }
    }
    return results;
  }
  return [pt];
}

/* -------------------- SELECTION BUFFER ENGINE -------------------- */

export interface PixelSelectionState {
  width: number;
  height: number;
  mask: Uint8Array; // 0..255
  hasSelection: boolean;
  quickMask: boolean;
  bounds: { x: number; y: number; width: number; height: number } | null;
}

export function createEmptySelection(width: number, height: number): PixelSelectionState {
  return {
    width,
    height,
    mask: new Uint8Array(Math.max(1, width * height)),
    hasSelection: false,
    quickMask: false,
    bounds: null,
  };
}

export function recomputeSelectionBounds(sel: PixelSelectionState): PixelSelectionState {
  const { width, height, mask } = sel;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[rowOff + x] > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { ...sel, hasSelection: false, bounds: null };
  }
  return {
    ...sel,
    hasSelection: true,
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
  };
}

function combineSelectionMask(
  target: Uint8Array,
  incoming: Uint8Array,
  mode: 'replace' | 'add' | 'subtract'
): Uint8Array {
  const out = new Uint8Array(target.length);
  if (mode === 'replace') {
    out.set(incoming);
    return out;
  }
  if (mode === 'add') {
    for (let i = 0; i < target.length; i++) {
      out[i] = Math.max(target[i], incoming[i]);
    }
    return out;
  }
  for (let i = 0; i < target.length; i++) {
    out[i] = Math.max(0, target[i] - incoming[i]);
  }
  return out;
}

export function applyShapeSelection(
  prev: PixelSelectionState,
  kind: 'rect' | 'ellipse' | 'lasso',
  payload: { x: number; y: number; w: number; h: number } | Array<{ x: number; y: number }>,
  mode: 'replace' | 'add' | 'subtract',
  featherPx = 0
): PixelSelectionState {
  const { width, height } = prev;
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return prev;

  ctx.fillStyle = '#FFFFFF';
  if (kind === 'rect' && !Array.isArray(payload)) {
    ctx.fillRect(payload.x, payload.y, payload.w, payload.h);
  } else if (kind === 'ellipse' && !Array.isArray(payload)) {
    ctx.beginPath();
    ctx.ellipse(
      payload.x + payload.w / 2,
      payload.y + payload.h / 2,
      Math.max(1, Math.abs(payload.w) / 2),
      Math.max(1, Math.abs(payload.h) / 2),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  } else if (kind === 'lasso' && Array.isArray(payload) && payload.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(payload[0].x, payload[0].y);
    for (let i = 1; i < payload.length; i++) ctx.lineTo(payload[i].x, payload[i].y);
    ctx.closePath();
    ctx.fill();
  }

  const imgData = ctx.getImageData(0, 0, width, height).data;
  let incoming: Uint8Array = new Uint8Array(width * height);
  for (let i = 0; i < incoming.length; i++) {
    incoming[i] = imgData[i * 4 + 3];
  }
  if (featherPx > 0) {
    incoming = boxBlurGrayscale(incoming, width, height, Math.round(featherPx));
  }
  const merged = combineSelectionMask(prev.mask, incoming, mode);
  return recomputeSelectionBounds({
    ...prev,
    mask: merged,
  });
}

export function applyMagicWandSelection(
  prev: PixelSelectionState,
  sampleCanvas: HTMLCanvasElement,
  docX: number,
  docY: number,
  tolerance: number,
  contiguous: boolean,
  mode: 'replace' | 'add' | 'subtract',
  featherPx = 0
): PixelSelectionState {
  const width = sampleCanvas.width;
  const height = sampleCanvas.height;
  const ctx = sampleCanvas.getContext('2d');
  if (!ctx) return prev;
  const px = Math.max(0, Math.min(width - 1, Math.round(docX)));
  const py = Math.max(0, Math.min(height - 1, Math.round(docY)));
  const data = ctx.getImageData(0, 0, width, height).data;
  const seedIdx4 = (py * width + px) * 4;
  const sr = data[seedIdx4];
  const sg = data[seedIdx4 + 1];
  const sb = data[seedIdx4 + 2];
  const sa = data[seedIdx4 + 3];
  const tolDist = Math.max(2, tolerance * 2.55);
  const softInner = tolDist * 0.85;
  const softOuter = tolDist * 1.15;
  const softOuterSq = softOuter * softOuter;

  const incoming = new Uint8Array(width * height);
  const scoreAt = (idx4: number): number => {
    const dr = data[idx4] - sr;
    const dg = data[idx4 + 1] - sg;
    const db = data[idx4 + 2] - sb;
    const da = data[idx4 + 3] - sa;
    const distSq = (dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11) + da * da * 0.65;
    if (distSq > softOuterSq) return 0;
    const dist = Math.sqrt(distSq);
    if (dist <= softInner) return 255;
    return Math.max(0, Math.min(255, Math.round(((softOuter - dist) / Math.max(0.5, softOuter - softInner)) * 255)));
  };

  if (!contiguous) {
    for (let i = 0; i < incoming.length; i++) {
      const sc = scoreAt(i * 4);
      if (sc > 0) incoming[i] = sc;
    }
  } else {
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;
    const start = py * width + px;
    visited[start] = 1;
    incoming[start] = 255;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++];
      const x = cur % width;
      const y = (cur - x) / width;
      const tryPush = (ni: number) => {
        if (visited[ni]) return;
        visited[ni] = 1;
        const sc = scoreAt(ni * 4);
        if (sc > 0) {
          incoming[ni] = sc;
          if (sc >= 96) {
            queue[tail++] = ni;
          }
        }
      };
      if (x > 0) tryPush(cur - 1);
      if (x < width - 1) tryPush(cur + 1);
      if (y > 0) tryPush(cur - width);
      if (y < height - 1) tryPush(cur + width);
    }
  }

  const finalIncoming =
    featherPx > 0 ? boxBlurGrayscale(incoming, width, height, Math.round(featherPx)) : incoming;
  const merged = combineSelectionMask(prev.mask, finalIncoming, mode);
  return recomputeSelectionBounds({ ...prev, mask: merged });
}

export function paintSelectionStroke(
  prev: PixelSelectionState,
  fromPt: { x: number; y: number },
  toPt: { x: number; y: number },
  radius: number,
  hardness: number,
  erase: boolean
): PixelSelectionState {
  const { width, height } = prev;
  const nextMask = new Uint8Array(prev.mask);
  const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
  const step = Math.max(1, radius * 0.25);
  const steps = Math.max(1, Math.ceil(dist / step));
  const r = Math.max(1, radius);
  const rSq = r * r;
  const innerFrac = Math.max(0, Math.min(0.98, hardness / 100));

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 0 : s / steps;
    const cx = fromPt.x + (toPt.x - fromPt.x) * t;
    const cy = fromPt.y + (toPt.y - fromPt.y) * t;
    const minX = Math.max(0, Math.floor(cx - r));
    const maxX = Math.min(width - 1, Math.ceil(cx + r));
    const minY = Math.max(0, Math.floor(cy - r));
    const maxY = Math.min(height - 1, Math.ceil(cy + r));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dSq = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (dSq > rSq) continue;
        const norm = Math.sqrt(dSq) / r;
        const falloff = norm <= innerFrac ? 1 : 1 - (norm - innerFrac) / Math.max(0.02, 1 - innerFrac);
        const val = Math.round(falloff * 255);
        const idx = y * width + x;
        if (erase) {
          nextMask[idx] = Math.max(0, nextMask[idx] - val);
        } else {
          nextMask[idx] = Math.max(nextMask[idx], val);
        }
      }
    }
  }
  return recomputeSelectionBounds({ ...prev, mask: nextMask });
}

export function invertSelection(prev: PixelSelectionState): PixelSelectionState {
  const next = new Uint8Array(prev.mask.length);
  for (let i = 0; i < prev.mask.length; i++) {
    next[i] = 255 - prev.mask[i];
  }
  return recomputeSelectionBounds({ ...prev, mask: next });
}

export function featherSelection(prev: PixelSelectionState, radius: number): PixelSelectionState {
  if (!prev.hasSelection || radius <= 0) return prev;
  const blurred = boxBlurGrayscale(prev.mask, prev.width, prev.height, Math.round(radius));
  return recomputeSelectionBounds({ ...prev, mask: blurred });
}

function boxBlurGrayscale(
  src: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  if (radius <= 0) return new Uint8Array(src);
  const r = Math.min(32, Math.max(1, radius));
  const temp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  const windowSize = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += src[row + Math.max(0, Math.min(width - 1, k))];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = Math.round(sum / windowSize);
      const addIdx = Math.min(width - 1, x + r + 1);
      const remIdx = Math.max(0, x - r);
      sum += src[row + addIdx] - src[row + remIdx];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += temp[Math.max(0, Math.min(height - 1, k)) * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = Math.round(sum / windowSize);
      const addRow = Math.min(height - 1, y + r + 1);
      const remRow = Math.max(0, y - r);
      sum += temp[addRow * width + x] - temp[remRow * width + x];
    }
  }
  return out;
}

const selBoundaryCache = new WeakMap<Uint8Array, { width: number; height: number; edges: Int32Array }>();
let selScratchImg: ImageData | null = null;

export function renderSelectionOverlayCanvas(
  sel: PixelSelectionState,
  targetCanvas: HTMLCanvasElement,
  phase = 0
): void {
  if (targetCanvas.width !== sel.width) targetCanvas.width = sel.width;
  if (targetCanvas.height !== sel.height) targetCanvas.height = sel.height;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;
  if (!sel.hasSelection && !sel.quickMask) {
    ctx.clearRect(0, 0, sel.width, sel.height);
    return;
  }

  const { width, height, mask } = sel;
  if (!selScratchImg || selScratchImg.width !== width || selScratchImg.height !== height) {
    selScratchImg = ctx.createImageData(width, height);
  }
  const d = selScratchImg.data;
  d.fill(0);

  if (sel.quickMask) {
    // Classic Photoshop / ibisPaint Ruby Quick Mask on unselected areas
    for (let i = 0; i < mask.length; i++) {
      const unselected = 255 - mask[i];
      if (unselected > 4) {
        const i4 = i * 4;
        d[i4] = 239;
        d[i4 + 1] = 48;
        d[i4 + 2] = 68;
        d[i4 + 3] = Math.round((unselected / 255) * 118);
      }
    }
    ctx.putImageData(selScratchImg, 0, 0);
    return;
  }

  // Marching ants boundary pixels cached per mask Uint8Array
  let cached = selBoundaryCache.get(mask);
  if (!cached || cached.width !== width || cached.height !== height) {
    const b = sel.bounds;
    const edgeList: number[] = [];
    if (b) {
      const minX = Math.max(0, b.x - 1);
      const minY = Math.max(0, b.y - 1);
      const maxX = Math.min(width - 1, b.x + b.width + 1);
      const maxY = Math.min(height - 1, b.y + b.height + 1);
      for (let y = minY; y <= maxY; y++) {
        const row = y * width;
        for (let x = minX; x <= maxX; x++) {
          const idx = row + x;
          if (mask[idx] < 128) continue;
          const edge =
            x === 0 ||
            x === width - 1 ||
            y === 0 ||
            y === height - 1 ||
            mask[idx - 1] < 128 ||
            mask[idx + 1] < 128 ||
            mask[idx - width] < 128 ||
            mask[idx + width] < 128;
          if (edge) edgeList.push(idx);
        }
      }
    }
    cached = { width, height, edges: Int32Array.from(edgeList) };
    selBoundaryCache.set(mask, cached);
  }

  const edges = cached.edges;
  for (let i = 0; i < edges.length; i++) {
    const idx = edges[i];
    const x = idx % width;
    const y = (idx - x) / width;
    const i4 = idx * 4;
    if (((x + y + phase) & 7) < 4) {
      d[i4] = 255;
      d[i4 + 1] = 255;
      d[i4 + 2] = 255;
      d[i4 + 3] = 245;
    } else {
      d[i4] = 15;
      d[i4 + 1] = 23;
      d[i4 + 2] = 42;
      d[i4 + 3] = 245;
    }
  }
  ctx.putImageData(selScratchImg, 0, 0);
}

/* -------------------- PIXEL BRUSH, SMUDGE, BLUR, CLONE, HEAL -------------------- */

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function getSelectionFactorAtLayerPixel(
  lx: number,
  ly: number,
  layer: LayerItem,
  selection: PixelSelectionState | null
): number {
  if (!selection || !selection.hasSelection) return 1;
  const docPt = layerLocalToDocPoint(lx, ly, layer);
  const dx = Math.round(docPt.x);
  const dy = Math.round(docPt.y);
  if (dx < 0 || dy < 0 || dx >= selection.width || dy >= selection.height) return 0;
  return selection.mask[dy * selection.width + dx] / 255;
}

let paintWorkCanvas: HTMLCanvasElement | null = null;
function getPaintWorkCanvas(bw: number, bh: number): HTMLCanvasElement {
  if (!paintWorkCanvas) {
    paintWorkCanvas = document.createElement('canvas');
  }
  if (paintWorkCanvas.width !== bw) paintWorkCanvas.width = bw;
  if (paintWorkCanvas.height !== bh) paintWorkCanvas.height = bh;
  return paintWorkCanvas;
}

const cloneSampleCache = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();

function getCachedSampleData(sampleCanvas: HTMLCanvasElement): Uint8ClampedArray | null {
  const sw = sampleCanvas.width;
  const sh = sampleCanvas.height;
  if (sw <= 0 || sh <= 0) return null;
  let data = cloneSampleCache.get(sampleCanvas);
  if (!data || data.length !== sw * sh * 4) {
    const sctx = sampleCanvas.getContext('2d');
    if (!sctx) return null;
    data = sctx.getImageData(0, 0, sw, sh).data;
    cloneSampleCache.set(sampleCanvas, data);
  }
  return data;
}

function sampleBilinearRgba(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number
): [number, number, number, number] {
  const cx = Math.max(0, Math.min(w - 1, x));
  const cy = Math.max(0, Math.min(h - 1, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  const a00 = data[i00 + 3];
  const a10 = data[i10 + 3];
  const a01 = data[i01 + 3];
  const a11 = data[i11 + 3];
  const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  if (outA <= 0.01) return [0, 0, 0, 0];
  // Premultiplied RGB interpolation prevents dark fringes along transparent edges
  const r =
    (data[i00] * a00 * w00 +
      data[i10] * a10 * w10 +
      data[i01] * a01 * w01 +
      data[i11] * a11 * w11) /
    outA;
  const g =
    (data[i00 + 1] * a00 * w00 +
      data[i10 + 1] * a10 * w10 +
      data[i01 + 1] * a01 * w01 +
      data[i11 + 1] * a11 * w11) /
    outA;
  const b =
    (data[i00 + 2] * a00 * w00 +
      data[i10 + 2] * a10 * w10 +
      data[i01 + 2] * a01 * w01 +
      data[i11 + 2] * a11 * w11) /
    outA;
  return [r, g, b, outA];
}

function paperToothHash(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export interface PixelBrushStrokeSession {
  width: number;
  height: number;
  preData: Uint8ClampedArray;
  accumAlpha: Float32Array;
  distByBranch: Map<number, number>;
  bleedCarryByBranch: Map<number, { r: number; g: number; b: number; weight: number }>;
}

export function beginPixelBrushStroke(
  bufferCanvas: HTMLCanvasElement
): PixelBrushStrokeSession | null {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return null;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const pre = ctx.getImageData(0, 0, w, h).data;
  return {
    width: w,
    height: h,
    preData: new Uint8ClampedArray(pre),
    accumAlpha: new Float32Array(w * h),
    distByBranch: new Map<number, number>(),
    bleedCarryByBranch: new Map<number, { r: number; g: number; b: number; weight: number }>(),
  };
}

export function paintPixelBrushSegment(
  bufferCanvas: HTMLCanvasElement,
  layer: LayerItem,
  fromLocal: { x: number; y: number },
  toLocal: { x: number; y: number },
  settings: ExpertBrushSettings,
  options: {
    erase?: boolean;
    maskMode?: boolean;
    alphaLock?: boolean;
    selection: PixelSelectionState | null;
    progressT?: number;
    session?: PixelBrushStrokeSession | null;
    branchIndex?: number;
    bleedOtherLayers?: boolean;
    sampleCanvas?: HTMLCanvasElement | null;
  }
): void {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;

  const baseRadius = Math.max(0.76, settings.size / 2);
  const spacingPx = Math.max(0.9, baseRadius * 2 * Math.max(0.04, settings.spacing));
  const dxSeg = toLocal.x - fromLocal.x;
  const dySeg = toLocal.y - fromLocal.y;
  const dist = Math.hypot(dxSeg, dySeg);
  const steps = Math.max(1, Math.ceil(dist / spacingPx));
  const strokeAngle = dist > 0.2 ? Math.atan2(dySeg, dxSeg) : -0.58;

  const [rCol, gCol, bCol] = hexToRgbTuple(settings.color);
  const targetOpacity = Math.max(0.01, Math.min(1, settings.opacity));
  const flow = Math.max(0.04, Math.min(1, settings.flow));
  const hardness = Math.max(0, Math.min(100, settings.hardness)) / 100;
  const preset = settings.presetId;
  const isPixel = preset === 'pixel-square';
  const isCalligraphy = preset === 'calligraphy';
  const isMarker = preset === 'marker';
  const isBristle = preset === 'bristle-oil';
  const isCharcoal = preset === 'charcoal';
  const isWatercolor = preset === 'watercolor';
  const isAirbrush = preset === 'airbrush';
  const isNeon = preset === 'neon-glow';
  const hasSel = Boolean(options.selection && options.selection.hasSelection);

  const session =
    options.session && options.session.width === w && options.session.height === h
      ? options.session
      : null;
  const branchIdx = options.branchIndex ?? 0;
  const startDist = session ? session.distByBranch.get(branchIdx) ?? 0 : 0;
  if (session) {
    session.distByBranch.set(branchIdx, startDist + dist);
  }

  const maxJitterPad = settings.jitter > 0 ? baseRadius * (settings.jitter / 45) : 0;
  const pad = Math.ceil(baseRadius * (isNeon ? 1.55 : 1.15) + maxJitterPad + 4);
  const minX = Math.max(0, Math.floor(Math.min(fromLocal.x, toLocal.x) - pad));
  const minY = Math.max(0, Math.floor(Math.min(fromLocal.y, toLocal.y) - pad));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(fromLocal.x, toLocal.x) + pad));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(fromLocal.y, toLocal.y) + pad));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return;

  const roiImg = ctx.getImageData(minX, minY, bw, bh);
  const rd = roiImg.data;
  const preData = session ? session.preData : null;
  const accumAlpha = session ? session.accumAlpha : null;

  const nibAngleRad = isCalligraphy
    ? strokeAngle * 0.35 - (38 * Math.PI) / 180
    : (-30 * Math.PI) / 180;
  const nibCos = Math.cos(-nibAngleRad);
  const nibSin = Math.sin(-nibAngleRad);
  const brCos = Math.cos(-strokeAngle);
  const brSin = Math.sin(-strokeAngle);
  const taperRatio = Math.max(0, Math.min(1, settings.taper / 100));
  const taperRampDist = Math.max(10, baseRadius * 2.2 * taperRatio + 8);
  const paintTargetR = options.maskMode ? (options.erase ? 0 : 255) : rCol;
  const paintTargetG = options.maskMode ? (options.erase ? 0 : 255) : gCol;
  const paintTargetB = options.maskMode ? (options.erase ? 0 : 255) : bCol;

  const sampleCanvas = options.bleedOtherLayers ? options.sampleCanvas ?? null : null;
  const sampleData = sampleCanvas ? getCachedSampleData(sampleCanvas) : null;
  const sw = sampleCanvas?.width ?? 0;
  const sh = sampleCanvas?.height ?? 0;
  const bleedMixFrac = Math.max(0.15, Math.min(0.94, (settings.bleedMix ?? 55) / 100));

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 1 : s / steps;
    const sx = fromLocal.x + dxSeg * t;
    const sy = fromLocal.y + dySeg * t;

    let taperScale = 1;
    if (taperRatio > 0) {
      if (typeof options.progressT === 'number') {
        const edgeDist = Math.min(options.progressT, 1 - options.progressT) * 2;
        const smooth = edgeDist * edgeDist * (3 - 2 * edgeDist);
        taperScale = 1 - taperRatio * 0.72 * (1 - smooth);
      } else if (session) {
        const curDist = startDist + dist * t;
        const ramp = Math.min(1, curDist / taperRampDist);
        const smooth = ramp * ramp * (3 - 2 * ramp);
        // Also gently thin slightly on fast strokes
        const speedThin = Math.min(0.22, (dist / Math.max(24, baseRadius * 6)) * taperRatio * 0.35);
        taperScale = Math.max(0.2, (1 - taperRatio * 0.72 * (1 - smooth)) * (1 - speedThin));
      }
    }

    const jitterR =
      settings.jitter > 0 ? (Math.random() - 0.5) * baseRadius * (settings.jitter / 52) : 0;
    const effR = Math.max(0.76, (baseRadius + jitterR) * taperScale);
    const jx =
      settings.jitter > 0 ? (Math.random() - 0.5) * effR * (settings.jitter / 68) : 0;
    const jy =
      settings.jitter > 0 ? (Math.random() - 0.5) * effR * (settings.jitter / 68) : 0;
    const cx = sx + jx;
    const cy = sy + jy;

    let dabR = paintTargetR;
    let dabG = paintTargetG;
    let dabB = paintTargetB;
    if (sampleData && !options.erase && !options.maskMode && sw > 0 && sh > 0) {
      const docPt = layerLocalToDocPoint(cx, cy, layer);
      const probeR = Math.max(0, effR * 0.42);
      const offsets =
        probeR >= 2
          ? [
              [0, 0],
              [-probeR, 0],
              [probeR, 0],
              [0, -probeR],
              [0, probeR],
            ]
          : [[0, 0]];
      let srSum = 0;
      let sgSum = 0;
      let sbSum = 0;
      let saSum = 0;
      for (const [ox, oy] of offsets) {
        const px = docPt.x + ox;
        const py = docPt.y + oy;
        if (px < 0 || py < 0 || px >= sw || py >= sh) continue;
        const [sr, sg, sb, sa] = sampleBilinearRgba(sampleData, sw, sh, px, py);
        if (sa > 8) {
          srSum += sr * sa;
          sgSum += sg * sa;
          sbSum += sb * sa;
          saSum += sa;
        }
      }
      let carry = session?.bleedCarryByBranch.get(branchIdx);
      if (saSum > 10) {
        const pickR = srSum / saSum;
        const pickG = sgSum / saSum;
        const pickB = sbSum / saSum;
        if (!carry) {
          carry = { r: pickR, g: pickG, b: pickB, weight: 0.88 };
        } else {
          carry.r = carry.r * 0.45 + pickR * 0.55;
          carry.g = carry.g * 0.45 + pickG * 0.55;
          carry.b = carry.b * 0.45 + pickB * 0.55;
          carry.weight = Math.min(1, carry.weight * 0.45 + 0.55);
        }
        session?.bleedCarryByBranch.set(branchIdx, carry);
      } else if (carry) {
        carry.weight *= 0.91;
        if (carry.weight < 0.02) {
          session?.bleedCarryByBranch.delete(branchIdx);
          carry = undefined;
        }
      }
      if (carry) {
        const m = carry.weight * bleedMixFrac;
        dabR = Math.round(paintTargetR * (1 - m) + carry.r * m);
        dabG = Math.round(paintTargetG * (1 - m) + carry.g * m);
        dabB = Math.round(paintTargetB * (1 - m) + carry.b * m);
      }
    }

    const boundR = isNeon ? effR * 1.48 : effR + 1.2;
    const x0 = Math.max(minX, Math.floor(cx - boundR));
    const x1 = Math.min(maxX, Math.ceil(cx + boundR));
    const y0 = Math.max(minY, Math.floor(cy - boundR));
    const y1 = Math.min(maxY, Math.ceil(cy + boundR));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        let dabMask = 0;
        let coreGlow = 0;

        if (isPixel) {
          if (Math.abs(dx) <= effR && Math.abs(dy) <= effR) {
            dabMask = 1;
          }
        } else if (isCalligraphy || isMarker) {
          const rx = dx * nibCos - dy * nibSin;
          const ry = dx * nibSin + dy * nibCos;
          const aspectY = isCalligraphy ? 0.27 : 0.46;
          const ell = Math.hypot(rx / effR, ry / Math.max(0.9, effR * aspectY));
          if (ell <= 1) {
            const aa = Math.max(0.06, (1 - hardness) * 0.55 + 0.08);
            dabMask = ell <= 1 - aa ? 1 : (1 - ell) / aa;
          }
        } else {
          const d = Math.hypot(dx, dy);
          const norm = d / effR;
          if (isNeon && !options.maskMode && !options.erase) {
            if (norm <= 1.45) {
              const u = norm / 1.45;
              const f = 1 - u;
              dabMask = f * f * (1.25 - 0.25 * u);
              if (norm <= 0.45) {
                coreGlow = Math.pow(1 - norm / 0.45, 1.3);
              }
            }
          } else if (norm <= 1) {
            if (isAirbrush) {
              const q = 1 - norm * norm;
              dabMask = q * q;
            } else if (isWatercolor) {
              const edgeBoost = norm > 0.65 && norm < 0.96 ? 1 + (norm - 0.65) * 0.72 : 1;
              const fade = norm <= 0.78 ? 0.78 : Math.max(0, (1 - norm) / 0.22);
              dabMask = Math.min(1, fade * edgeBoost);
            } else if (isBristle) {
              const bx = dx * brCos - dy * brSin;
              const by = dx * brSin + dy * brCos;
              const envelope = Math.max(0, 1 - norm);
              const bristleWave =
                0.55 + 0.45 * Math.cos((by / Math.max(1.5, effR * 0.14)) * Math.PI + Math.sin(bx * 0.18) * 1.4);
              const tooth = 0.75 + 0.25 * paperToothHash(x * 0.7, y * 0.7);
              dabMask = Math.min(1, Math.pow(envelope, 0.75) * bristleWave * tooth);
            } else if (isCharcoal) {
              const smoothR = norm <= hardness * 0.7 ? 1 : Math.max(0, (1 - norm) / Math.max(0.08, 1 - hardness * 0.7));
              const grain = paperToothHash(x, y);
              const paperMask = grain < 0.22 + smoothR * 0.78 ? Math.min(1, smoothR * (0.48 + grain * 0.72)) : 0;
              dabMask = paperMask;
            } else {
              // Studio Round / G-Pen Ink with crisp 1px AA at 100% hardness or smooth curve
              const innerR = effR * hardness;
              if (d <= innerR) {
                dabMask = 1;
              } else {
                const rimSpan = Math.max(1.15, effR - innerR);
                const frac = Math.max(0, Math.min(1, (d - innerR) / rimSpan));
                dabMask = 1 - frac * frac * (3 - 2 * frac);
              }
            }
          }
        }

        if (dabMask <= 0.002) continue;

        const selF = hasSel ? getSelectionFactorAtLayerPixel(x, y, layer, options.selection) : 1;
        if (selF <= 0.002) continue;

        const docIdx = y * w + x;
        const roiIdx4 = ((y - minY) * bw + (x - minX)) * 4;
        const preIdx4 = docIdx * 4;

        let nextCov: number;
        if (accumAlpha && preData) {
          const prevCov = accumAlpha[docIdx];
          if (flow >= 0.99) {
            nextCov = Math.max(prevCov, dabMask);
          } else {
            nextCov = Math.min(1, 1 - (1 - prevCov) * (1 - dabMask * flow));
          }
          if (nextCov <= prevCov + 0.0005) continue;
          accumAlpha[docIdx] = nextCov;
        } else {
          nextCov = Math.min(1, dabMask * flow);
        }

        const baseR = preData ? preData[preIdx4] : rd[roiIdx4];
        const baseG = preData ? preData[preIdx4 + 1] : rd[roiIdx4 + 1];
        const baseB = preData ? preData[preIdx4 + 2] : rd[roiIdx4 + 2];
        const baseA = preData ? preData[preIdx4 + 3] : rd[roiIdx4 + 3];
        let effAlpha = Math.max(0, Math.min(1, nextCov * targetOpacity * selF));

        if (options.erase && !options.maskMode) {
          if (options.alphaLock) continue;
          if (sampleData && sw > 0 && sh > 0) {
            // Soft bleed-erase blends edges naturally into underlying composited layer colors
            const dp = layerLocalToDocPoint(x, y, layer);
            const sx = Math.max(0, Math.min(sw - 1, Math.round(dp.x)));
            const sy = Math.max(0, Math.min(sh - 1, Math.round(dp.y)));
            const si4 = (sy * sw + sx) * 4;
            const underA = sampleData[si4 + 3] / 255;
            if (underA > 0.05) {
              const bleedEdge = bleedMixFrac * 0.48 * underA;
              effAlpha = Math.max(0, effAlpha * (1 - bleedEdge * (1 - dabMask)));
              rd[roiIdx4] = Math.round(baseR * (1 - bleedEdge * 0.35) + sampleData[si4] * (bleedEdge * 0.35));
              rd[roiIdx4 + 1] = Math.round(baseG * (1 - bleedEdge * 0.35) + sampleData[si4 + 1] * (bleedEdge * 0.35));
              rd[roiIdx4 + 2] = Math.round(baseB * (1 - bleedEdge * 0.35) + sampleData[si4 + 2] * (bleedEdge * 0.35));
            } else {
              rd[roiIdx4] = baseR;
              rd[roiIdx4 + 1] = baseG;
              rd[roiIdx4 + 2] = baseB;
            }
          } else {
            rd[roiIdx4] = baseR;
            rd[roiIdx4 + 1] = baseG;
            rd[roiIdx4 + 2] = baseB;
          }
          rd[roiIdx4 + 3] = Math.round(baseA * (1 - effAlpha));
          continue;
        }

        const srcR =
          coreGlow > 0
            ? Math.round(dabR + (255 - dabR) * coreGlow * 0.85)
            : dabR;
        const srcG =
          coreGlow > 0
            ? Math.round(dabG + (255 - dabG) * coreGlow * 0.85)
            : dabG;
        const srcB =
          coreGlow > 0
            ? Math.round(dabB + (255 - dabB) * coreGlow * 0.85)
            : dabB;

        if (options.alphaLock && !options.maskMode) {
          if (baseA === 0) continue;
          rd[roiIdx4] = Math.round(baseR * (1 - effAlpha) + srcR * effAlpha);
          rd[roiIdx4 + 1] = Math.round(baseG * (1 - effAlpha) + srcG * effAlpha);
          rd[roiIdx4 + 2] = Math.round(baseB * (1 - effAlpha) + srcB * effAlpha);
          rd[roiIdx4 + 3] = baseA;
        } else {
          const baseAF = baseA / 255;
          const outAF = effAlpha + baseAF * (1 - effAlpha);
          if (outAF <= 0.001) {
            rd[roiIdx4 + 3] = 0;
          } else {
            rd[roiIdx4] = Math.round((srcR * effAlpha + baseR * baseAF * (1 - effAlpha)) / outAF);
            rd[roiIdx4 + 1] = Math.round((srcG * effAlpha + baseG * baseAF * (1 - effAlpha)) / outAF);
            rd[roiIdx4 + 2] = Math.round((srcB * effAlpha + baseB * baseAF * (1 - effAlpha)) / outAF);
            rd[roiIdx4 + 3] = Math.round(outAF * 255);
          }
        }
      }
    }
  }

  ctx.putImageData(roiImg, minX, minY);
}

export interface SmudgeBranchBuffer {
  radius: number;
  dim: number;
  data: Float32Array;
  initialized: boolean;
}

export interface SmudgeStrokeSession {
  branches: Map<number, SmudgeBranchBuffer>;
}

export function beginSmudgeStroke(): SmudgeStrokeSession {
  return { branches: new Map<number, SmudgeBranchBuffer>() };
}

export function smudgeRasterSegment(
  bufferCanvas: HTMLCanvasElement,
  layer: LayerItem,
  fromLocal: { x: number; y: number },
  toLocal: { x: number; y: number },
  size: number,
  strengthPct: number,
  alphaLock: boolean,
  selection: PixelSelectionState | null,
  smudgeSession?: SmudgeStrokeSession | null,
  branchIndex = 0,
  sampleCanvas?: HTMLCanvasElement | null
): void {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const r = Math.max(2, Math.round(size / 2));
  const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.y - fromLocal.y);
  if (dist < 0.05) return;

  const strength = Math.max(0.05, Math.min(0.96, strengthPct / 100));
  const steps = Math.max(1, Math.ceil(dist / Math.max(0.8, r * 0.22)));
  const dxStep = (toLocal.x - fromLocal.x) / steps;
  const dyStep = (toLocal.y - fromLocal.y) / steps;

  const pad = r + 5;
  const minX = Math.max(0, Math.floor(Math.min(fromLocal.x, toLocal.x) - pad));
  const minY = Math.max(0, Math.floor(Math.min(fromLocal.y, toLocal.y) - pad));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(fromLocal.x, toLocal.x) + pad));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(fromLocal.y, toLocal.y) + pad));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return;

  const img = ctx.getImageData(minX, minY, bw, bh);
  const d = img.data;
  const hasSel = Boolean(selection && selection.hasSelection);
  const rSq = r * r;

  const sampleData = sampleCanvas ? getCachedSampleData(sampleCanvas) : null;
  const sw = sampleCanvas?.width ?? 0;
  const sh = sampleCanvas?.height ?? 0;

  let branchBuf = smudgeSession?.branches.get(branchIndex);
  const dim = r * 2 + 1;
  if (!branchBuf || branchBuf.radius !== r) {
    branchBuf = {
      radius: r,
      dim,
      data: new Float32Array(dim * dim * 4),
      initialized: false,
    };
    smudgeSession?.branches.set(branchIndex, branchBuf);
  }

  if (!branchBuf.initialized) {
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        const bi = ((oy + r) * dim + (ox + r)) * 4;
        let sr = 0, sg = 0, sb = 0, sa = 0;
        if (sampleData && sw > 0 && sh > 0) {
          const dp = layerLocalToDocPoint(fromLocal.x + ox, fromLocal.y + oy, layer);
          if (dp.x >= 0 && dp.y >= 0 && dp.x < sw && dp.y < sh) {
            [sr, sg, sb, sa] = sampleBilinearRgba(sampleData, sw, sh, dp.x, dp.y);
          }
        } else {
          [sr, sg, sb, sa] = sampleBilinearRgba(
            d,
            bw,
            bh,
            fromLocal.x + ox - minX,
            fromLocal.y + oy - minY
          );
        }
        branchBuf.data[bi] = sr;
        branchBuf.data[bi + 1] = sg;
        branchBuf.data[bi + 2] = sb;
        branchBuf.data[bi + 3] = sa;
      }
    }
    branchBuf.initialized = true;
  }

  const pData = branchBuf.data;
  const pickupReload = 1 - strength * 0.72;

  for (let s = 1; s <= steps; s++) {
    const cx = fromLocal.x + dxStep * s;
    const cy = fromLocal.y + dyStep * s;
    const y0 = Math.max(minY, Math.floor(cy - r));
    const y1 = Math.min(maxY, Math.ceil(cy + r));
    const x0 = Math.max(minX, Math.floor(cx - r));
    const x1 = Math.min(maxX, Math.ceil(cx + r));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dySq = dy * dy;
      const oy = Math.max(-r, Math.min(r, Math.round(dy)));
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dySq;
        if (dSq > rSq) continue;
        const distR = Math.sqrt(dSq);
        const falloff = Math.pow(1 - distR / r, 1.35);
        const selF = hasSel ? getSelectionFactorAtLayerPixel(x, y, layer, selection) : 1;
        const k = falloff * strength * selF;
        if (k <= 0.004) continue;

        const ox = Math.max(-r, Math.min(r, Math.round(dx)));
        const bi = ((oy + r) * dim + (ox + r)) * 4;
        const dstIdx = ((y - minY) * bw + (x - minX)) * 4;

        const curR = d[dstIdx];
        const curG = d[dstIdx + 1];
        const curB = d[dstIdx + 2];
        const curA = d[dstIdx + 3];

        const pR = pData[bi];
        const pG = pData[bi + 1];
        const pB = pData[bi + 2];
        const pA = pData[bi + 3];

        // Premultiplied blend between underlying canvas and smudge pickup buffer
        const curAf = curA / 255;
        const pAf = pA / 255;
        const outAf = curAf + (pAf - curAf) * k;
        if (outAf > 0.002) {
          const outPr = (curR * curAf * (1 - k) + pR * pAf * k) / outAf;
          const outPg = (curG * curAf * (1 - k) + pG * pAf * k) / outAf;
          const outPb = (curB * curAf * (1 - k) + pB * pAf * k) / outAf;
          d[dstIdx] = Math.max(0, Math.min(255, Math.round(outPr)));
          d[dstIdx + 1] = Math.max(0, Math.min(255, Math.round(outPg)));
          d[dstIdx + 2] = Math.max(0, Math.min(255, Math.round(outPb)));
        }
        if (!alphaLock) {
          d[dstIdx + 3] = Math.max(0, Math.min(255, Math.round(outAf * 255)));
        }

        // Reload pickup buffer from active layer or composite other layers when Sample All is enabled
        let feedR = curR;
        let feedG = curG;
        let feedB = curB;
        let feedAf = curAf;
        if (sampleData && sw > 0 && sh > 0) {
          const dp = layerLocalToDocPoint(x, y, layer);
          if (dp.x >= 0 && dp.y >= 0 && dp.x < sw && dp.y < sh) {
            const [sr, sg, sb, sa] = sampleBilinearRgba(sampleData, sw, sh, dp.x, dp.y);
            const sAf = sa / 255;
            if (curAf <= 0.05) {
              feedR = sr;
              feedG = sg;
              feedB = sb;
              feedAf = sAf;
            } else if (sAf > 0.05) {
              const mixS = 0.55;
              const mixAf = curAf * (1 - mixS) + sAf * mixS;
              if (mixAf > 0.002) {
                feedR = (curR * curAf * (1 - mixS) + sr * sAf * mixS) / mixAf;
                feedG = (curG * curAf * (1 - mixS) + sg * sAf * mixS) / mixAf;
                feedB = (curB * curAf * (1 - mixS) + sb * sAf * mixS) / mixAf;
                feedAf = mixAf;
              }
            }
          }
        }
        const rk = Math.min(0.85, pickupReload * falloff);
        const nextPAf = pAf + (feedAf - pAf) * rk;
        if (nextPAf > 0.002) {
          pData[bi] = (pR * pAf * (1 - rk) + feedR * feedAf * rk) / nextPAf;
          pData[bi + 1] = (pG * pAf * (1 - rk) + feedG * feedAf * rk) / nextPAf;
          pData[bi + 2] = (pB * pAf * (1 - rk) + feedB * feedAf * rk) / nextPAf;
        }
        pData[bi + 3] = nextPAf * 255;
      }
    }
  }
  ctx.putImageData(img, minX, minY);
}

export function blurRasterSegment(
  bufferCanvas: HTMLCanvasElement,
  layer: LayerItem,
  fromLocal: { x: number; y: number },
  toLocal: { x: number; y: number },
  size: number,
  strengthPct: number,
  alphaLock: boolean,
  selection: PixelSelectionState | null,
  sampleCanvas?: HTMLCanvasElement | null
): void {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const r = Math.max(3, Math.round(size / 2));
  const rSq = r * r;
  const strength = Math.max(0.1, Math.min(1, strengthPct / 100));
  const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.y - fromLocal.y);
  const steps = Math.max(1, Math.ceil(dist / Math.max(2, r * 0.4)));
  const kRad = Math.max(1, Math.min(4, Math.round(1 + (size / 65) * strength * 3)));

  const pad = r + kRad + 2;
  const minX = Math.max(0, Math.floor(Math.min(fromLocal.x, toLocal.x) - pad));
  const minY = Math.max(0, Math.floor(Math.min(fromLocal.y, toLocal.y) - pad));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(fromLocal.x, toLocal.x) + pad));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(fromLocal.y, toLocal.y) + pad));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 2 || bh <= 2) return;

  const img = ctx.getImageData(minX, minY, bw, bh);
  const d = img.data;
  const src = new Uint8ClampedArray(d.length);
  const sampleData = sampleCanvas ? getCachedSampleData(sampleCanvas) : null;
  const sw = sampleCanvas?.width ?? 0;
  const sh = sampleCanvas?.height ?? 0;

  if (sampleData && sw > 0 && sh > 0) {
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++) {
        const dp = layerLocalToDocPoint(minX + bx, minY + by, layer);
        const bi = (by * bw + bx) * 4;
        if (dp.x >= 0 && dp.y >= 0 && dp.x < sw && dp.y < sh) {
          const [sr, sg, sb, sa] = sampleBilinearRgba(sampleData, sw, sh, dp.x, dp.y);
          src[bi] = Math.round(sr);
          src[bi + 1] = Math.round(sg);
          src[bi + 2] = Math.round(sb);
          src[bi + 3] = Math.round(sa);
        }
      }
    }
  } else {
    src.set(d);
  }

  const hasSel = Boolean(selection && selection.hasSelection);

  // Precompute premultiplied Gaussian blurred ROI once per segment
  const premulTmp = new Float32Array(bw * bh * 4);
  const blurredRoi = new Float32Array(bw * bh * 4);
  const kWeights = new Float32Array(kRad * 2 + 1);
  const sigma = Math.max(0.8, kRad * 0.58);
  let wSum = 0;
  for (let k = -kRad; k <= kRad; k++) {
    const wt = Math.exp(-(k * k) / (2 * sigma * sigma));
    kWeights[k + kRad] = wt;
    wSum += wt;
  }
  for (let i = 0; i < kWeights.length; i++) kWeights[i] /= wSum;

  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let k = -kRad; k <= kRad; k++) {
        const sx = Math.max(0, Math.min(bw - 1, x + k));
        const si = (y * bw + sx) * 4;
        const a = src[si + 3];
        const wt = kWeights[k + kRad];
        ar += src[si] * a * wt;
        ag += src[si + 1] * a * wt;
        ab += src[si + 2] * a * wt;
        aa += a * wt;
      }
      const ti = (y * bw + x) * 4;
      premulTmp[ti] = ar;
      premulTmp[ti + 1] = ag;
      premulTmp[ti + 2] = ab;
      premulTmp[ti + 3] = aa;
    }
  }
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let k = -kRad; k <= kRad; k++) {
        const sy = Math.max(0, Math.min(bh - 1, y + k));
        const ti = (sy * bw + x) * 4;
        const wt = kWeights[k + kRad];
        ar += premulTmp[ti] * wt;
        ag += premulTmp[ti + 1] * wt;
        ab += premulTmp[ti + 2] * wt;
        aa += premulTmp[ti + 3] * wt;
      }
      const bi = (y * bw + x) * 4;
      blurredRoi[bi] = aa > 0.5 ? ar / aa : 0;
      blurredRoi[bi + 1] = aa > 0.5 ? ag / aa : 0;
      blurredRoi[bi + 2] = aa > 0.5 ? ab / aa : 0;
      blurredRoi[bi + 3] = aa;
    }
  }

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 1 : s / steps;
    const cx = fromLocal.x + (toLocal.x - fromLocal.x) * t;
    const cy = fromLocal.y + (toLocal.y - fromLocal.y) * t;
    const y0 = Math.max(minY, Math.floor(cy - r));
    const y1 = Math.min(maxY, Math.ceil(cy + r));
    const x0 = Math.max(minX, Math.floor(cx - r));
    const x1 = Math.min(maxX, Math.ceil(cx + r));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dySq = dy * dy;
      const ly = y - minY;
      const rowOff = ly * bw;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dySq;
        if (dSq > rSq) continue;
        const distR = Math.sqrt(dSq);
        const selF = hasSel ? getSelectionFactorAtLayerPixel(x, y, layer, selection) : 1;
        const falloff = Math.pow(1 - distR / r, 1.15);
        const k = falloff * strength * 0.72 * selF;
        if (k <= 0.008) continue;
        const idx = (rowOff + (x - minX)) * 4;
        const curAf = d[idx + 3] / 255;
        const blurAf = blurredRoi[idx + 3] / 255;
        const outAf = curAf + (blurAf - curAf) * k;
        if (outAf > 0.002) {
          d[idx] = Math.round((d[idx] * curAf * (1 - k) + blurredRoi[idx] * blurAf * k) / outAf);
          d[idx + 1] = Math.round((d[idx + 1] * curAf * (1 - k) + blurredRoi[idx + 1] * blurAf * k) / outAf);
          d[idx + 2] = Math.round((d[idx + 2] * curAf * (1 - k) + blurredRoi[idx + 2] * blurAf * k) / outAf);
        }
        if (!alphaLock) {
          d[idx + 3] = Math.round(outAf * 255);
        }
      }
    }
  }
  ctx.putImageData(img, minX, minY);
}

function sampleLocalLowFreqRgb(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rad: number
): [number, number, number] {
  const step = Math.max(1, Math.floor(rad / 2));
  let sr = 0, sg = 0, sb = 0, wSum = 0;
  for (let oy = -rad; oy <= rad; oy += step) {
    const sy = Math.max(0, Math.min(h - 1, Math.round(cy + oy)));
    for (let ox = -rad; ox <= rad; ox += step) {
      const sx = Math.max(0, Math.min(w - 1, Math.round(cx + ox)));
      const i = (sy * w + sx) * 4;
      const a = data[i + 3];
      if (a > 12) {
        sr += data[i] * a;
        sg += data[i + 1] * a;
        sb += data[i + 2] * a;
        wSum += a;
      }
    }
  }
  if (wSum <= 0) return [128, 128, 128];
  return [sr / wSum, sg / wSum, sb / wSum];
}

export function cloneOrHealSegment(
  bufferCanvas: HTMLCanvasElement,
  sampleCanvas: HTMLCanvasElement,
  layer: LayerItem,
  fromLocal: { x: number; y: number },
  toLocal: { x: number; y: number },
  docSourceOffset: { dx: number; dy: number },
  size: number,
  opacity: number,
  hardness: number,
  healMode: boolean,
  alphaLock: boolean,
  selection: PixelSelectionState | null
): void {
  const ctx = bufferCanvas.getContext('2d');
  const sctx = sampleCanvas.getContext('2d');
  if (!ctx || !sctx) return;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const sw = sampleCanvas.width;
  const sh = sampleCanvas.height;
  const r = Math.max(2, Math.round(size / 2));
  const dist = Math.hypot(toLocal.x - fromLocal.x, toLocal.y - fromLocal.y);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1.2, r * 0.22)));

  const pad = r + 4;
  const minX = Math.max(0, Math.floor(Math.min(fromLocal.x, toLocal.x) - pad));
  const minY = Math.max(0, Math.floor(Math.min(fromLocal.y, toLocal.y) - pad));
  const maxX = Math.min(w - 1, Math.ceil(Math.max(fromLocal.x, toLocal.x) + pad));
  const maxY = Math.min(h - 1, Math.ceil(Math.max(fromLocal.y, toLocal.y) + pad));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return;

  const targetData = ctx.getImageData(minX, minY, bw, bh);
  const preTarget = new Uint8ClampedArray(targetData.data);
  const td = targetData.data;
  let sampleData = cloneSampleCache.get(sampleCanvas);
  if (!sampleData || sampleData.length !== sw * sh * 4) {
    sampleData = sctx.getImageData(0, 0, sw, sh).data;
    cloneSampleCache.set(sampleCanvas, sampleData);
  }
  const hasSel = Boolean(selection && selection.hasSelection);
  const hardFrac = Math.max(0, Math.min(0.96, hardness / 100));
  const rSq = r * r;
  const freqRad = Math.max(3, Math.min(10, Math.round(r * 0.42)));

  for (let s = 0; s <= steps; s++) {
    const t = steps === 0 ? 1 : s / steps;
    const cx = fromLocal.x + (toLocal.x - fromLocal.x) * t;
    const cy = fromLocal.y + (toLocal.y - fromLocal.y) * t;
    const y0 = Math.max(minY, Math.floor(cy - r));
    const y1 = Math.min(maxY, Math.ceil(cy + r));
    const x0 = Math.max(minX, Math.floor(cx - r));
    const x1 = Math.min(maxX, Math.ceil(cx + r));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dySq = dy * dy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dySq;
        if (dSq > rSq) continue;
        const norm = Math.sqrt(dSq) / r;
        const falloff =
          norm <= hardFrac
            ? 1
            : 1 - Math.pow((norm - hardFrac) / Math.max(0.04, 1 - hardFrac), 1.3);
        const selF = hasSel ? getSelectionFactorAtLayerPixel(x, y, layer, selection) : 1;
        const k = Math.max(0, Math.min(1, falloff * opacity * selF));
        if (k <= 0.005) continue;

        const docPt = layerLocalToDocPoint(x, y, layer);
        const sx = docPt.x + docSourceOffset.dx;
        const sy = docPt.y + docSourceOffset.dy;
        if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;

        const [srRaw, sgRaw, sbRaw, saRaw] = sampleBilinearRgba(sampleData, sw, sh, sx, sy);
        if (saRaw <= 2) continue;

        const di = ((y - minY) * bw + (x - minX)) * 4;
        let nr = srRaw;
        let ng = sgRaw;
        let nb = sbRaw;

        const dstDocPt = layerLocalToDocPoint(x, y, layer);
        const hasDstOnTarget = preTarget[di + 3] > 8;
        const canHealFromSample =
          healMode &&
          !hasDstOnTarget &&
          dstDocPt.x >= 0 &&
          dstDocPt.y >= 0 &&
          dstDocPt.x < sw &&
          dstDocPt.y < sh &&
          sampleBilinearRgba(sampleData, sw, sh, dstDocPt.x, dstDocPt.y)[3] > 8;

        if (healMode && (hasDstOnTarget || canHealFromSample)) {
          // Frequency Separation Healing: lowFreq(dst) + highFreq(src)
          const [lowSrcR, lowSrcG, lowSrcB] = sampleLocalLowFreqRgb(sampleData, sw, sh, sx, sy, freqRad);
          const [lowDstR, lowDstG, lowDstB] = hasDstOnTarget
            ? sampleLocalLowFreqRgb(preTarget, bw, bh, x - minX, y - minY, freqRad)
            : sampleLocalLowFreqRgb(sampleData, sw, sh, dstDocPt.x, dstDocPt.y, freqRad);
          nr = Math.max(0, Math.min(255, lowDstR + (srRaw - lowSrcR)));
          ng = Math.max(0, Math.min(255, lowDstG + (sgRaw - lowSrcG)));
          nb = Math.max(0, Math.min(255, lowDstB + (sbRaw - lowSrcB)));
        }

        td[di] = Math.round(td[di] + (nr - td[di]) * k);
        td[di + 1] = Math.round(td[di + 1] + (ng - td[di + 1]) * k);
        td[di + 2] = Math.round(td[di + 2] + (nb - td[di + 2]) * k);
        if (!alphaLock && !healMode) {
          td[di + 3] = Math.round(td[di + 3] + (saRaw - td[di + 3]) * k);
        } else if (!alphaLock && healMode && td[di + 3] < saRaw) {
          td[di + 3] = Math.round(td[di + 3] + (saRaw - td[di + 3]) * k);
        }
      }
    }
  }
  ctx.putImageData(targetData, minX, minY);
}

export function floodFillRasterBucket(
  bufferCanvas: HTMLCanvasElement,
  sampleCanvas: HTMLCanvasElement | null,
  layer: LayerItem,
  localX: number,
  localY: number,
  fillHex: string,
  opacity: number,
  tolerance: number,
  contiguous: boolean,
  alphaLock: boolean,
  selection: PixelSelectionState | null
): boolean {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return false;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const px = Math.max(0, Math.min(w - 1, Math.round(localX)));
  const py = Math.max(0, Math.min(h - 1, Math.round(localY)));

  const target = ctx.getImageData(0, 0, w, h);
  const td = target.data;

  // Sample either merged doc canvas or target buffer
  let refData = td;
  let refW = w;
  let refH = h;
  const useSample = Boolean(sampleCanvas);
  if (sampleCanvas) {
    const sctx = sampleCanvas.getContext('2d');
    if (sctx) {
      refW = sampleCanvas.width;
      refH = sampleCanvas.height;
      refData = sctx.getImageData(0, 0, refW, refH).data;
    }
  }

  const startDoc = layerLocalToDocPoint(px, py, layer);
  const spx = useSample ? Math.max(0, Math.min(refW - 1, Math.round(startDoc.x))) : px;
  const spy = useSample ? Math.max(0, Math.min(refH - 1, Math.round(startDoc.y))) : py;
  const sIdx4 = (spy * refW + spx) * 4;
  const sr = refData[sIdx4];
  const sg = refData[sIdx4 + 1];
  const sb = refData[sIdx4 + 2];
  const sa = refData[sIdx4 + 3];
  const tolDist = Math.max(2, tolerance * 2.55);
  const softInner = tolDist * 0.88;
  const softOuter = tolDist * 1.18;
  const softOuterSq = softOuter * softOuter;
  const [fr, fg, fb] = hexToRgbTuple(fillHex);
  const fa = Math.max(0, Math.min(1, opacity));
  const hasSel = Boolean(selection && selection.hasSelection);

  const matchStrength = (lx: number, ly: number): number => {
    let rx = lx;
    let ry = ly;
    if (useSample) {
      const dp = layerLocalToDocPoint(lx, ly, layer);
      rx = Math.round(dp.x);
      ry = Math.round(dp.y);
      if (rx < 0 || ry < 0 || rx >= refW || ry >= refH) return 0;
    }
    const i4 = (ry * refW + rx) * 4;
    const dr = refData[i4] - sr;
    const dg = refData[i4 + 1] - sg;
    const db = refData[i4 + 2] - sb;
    const da = refData[i4 + 3] - sa;
    const distSq = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11 + da * da * 0.65;
    if (distSq > softOuterSq) return 0;
    const dist = Math.sqrt(distSq);
    if (dist <= softInner) return 1;
    return Math.max(0, Math.min(1, (softOuter - dist) / Math.max(0.5, softOuter - softInner)));
  };

  const paintPixel = (lx: number, ly: number, edgeWeight: number) => {
    const selF = hasSel ? getSelectionFactorAtLayerPixel(lx, ly, layer, selection) : 1;
    if (selF <= 0.01) return;
    const i4 = (ly * w + lx) * 4;
    const a = fa * selF * edgeWeight;
    if (a <= 0.004) return;
    if (alphaLock) {
      if (td[i4 + 3] === 0) return;
      td[i4] = Math.round(td[i4] * (1 - a) + fr * a);
      td[i4 + 1] = Math.round(td[i4 + 1] * (1 - a) + fg * a);
      td[i4 + 2] = Math.round(td[i4 + 2] * (1 - a) + fb * a);
      return;
    }
    const baseA = td[i4 + 3] / 255;
    const outA = a + baseA * (1 - a);
    if (outA <= 0.001) return;
    td[i4] = Math.round((fr * a + td[i4] * baseA * (1 - a)) / outA);
    td[i4 + 1] = Math.round((fg * a + td[i4 + 1] * baseA * (1 - a)) / outA);
    td[i4 + 2] = Math.round((fb * a + td[i4 + 2] * baseA * (1 - a)) / outA);
    td[i4 + 3] = Math.round(outA * 255);
  };

  if (!contiguous) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ms = matchStrength(x, y);
        if (ms > 0) paintPixel(x, y, ms);
      }
    }
  } else {
    const visited = new Uint8Array(w * h);
    const fillMap = new Float32Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;
    const start = py * w + px;
    const startScore = matchStrength(px, py);
    if (startScore <= 0) return false;
    visited[start] = 1;
    fillMap[start] = startScore;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++];
      const x = cur % w;
      const y = (cur - x) / w;
      const tryPush = (nx: number, ny: number) => {
        const ni = ny * w + nx;
        if (visited[ni]) return;
        visited[ni] = 1;
        const sc = matchStrength(nx, ny);
        if (sc > 0) {
          fillMap[ni] = sc;
          if (sc >= 0.35) {
            queue[tail++] = ni;
          }
        } else {
          // 1px subtle anti-aliased fringe tuck to avoid white halo next to lineart
          fillMap[ni] = 0.25;
        }
      };
      if (x > 0) tryPush(x - 1, y);
      if (x < w - 1) tryPush(x + 1, y);
      if (y > 0) tryPush(x, y - 1);
      if (y < h - 1) tryPush(x, y + 1);
    }
    for (let i = 0; i < fillMap.length; i++) {
      if (fillMap[i] > 0) {
        const x = i % w;
        const y = (i - x) / w;
        paintPixel(x, y, fillMap[i]);
      }
    }
  }
  ctx.putImageData(target, 0, 0);
  return true;
}

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

export function applyInteractiveGradientToBuffer(
  bufferCanvas: HTMLCanvasElement,
  layer: LayerItem,
  startLocal: { x: number; y: number },
  endLocal: { x: number; y: number },
  color1: string,
  color2: string,
  kind: 'linear' | 'radial',
  opacity: number,
  alphaLock: boolean,
  selection: PixelSelectionState | null,
  fadeToTransparent = false,
  sampleCanvas?: HTMLCanvasElement | null,
  bleedMix = 45
): void {
  const ctx = bufferCanvas.getContext('2d');
  if (!ctx) return;
  const w = bufferCanvas.width;
  const h = bufferCanvas.height;
  const before = ctx.getImageData(0, 0, w, h);

  const work = getPaintWorkCanvas(w, h);
  const wctx = work.getContext('2d');
  if (!wctx) return;
  wctx.putImageData(before, 0, 0);

  const [r1, g1, b1] = hexToRgbTuple(color1);
  const [r2, g2, b2] = hexToRgbTuple(color2);
  wctx.save();
  wctx.globalAlpha = Math.max(0.01, Math.min(1, opacity));
  let grad: CanvasGradient;
  if (kind === 'radial') {
    const r = Math.max(4, Math.hypot(endLocal.x - startLocal.x, endLocal.y - startLocal.y));
    grad = wctx.createRadialGradient(startLocal.x, startLocal.y, 0, startLocal.x, startLocal.y, r);
  } else {
    grad = wctx.createLinearGradient(startLocal.x, startLocal.y, endLocal.x, endLocal.y);
  }
  grad.addColorStop(0, `rgba(${r1},${g1},${b1},1)`);
  grad.addColorStop(1, fadeToTransparent ? `rgba(${r1},${g1},${b1},0)` : `rgba(${r2},${g2},${b2},1)`);
  wctx.fillStyle = grad;
  wctx.fillRect(0, 0, w, h);
  wctx.restore();

  const after = wctx.getImageData(0, 0, w, h);
  const bd = before.data;
  const ad = after.data;
  const hasSel = Boolean(selection && selection.hasSelection);
  const sampleData = sampleCanvas ? getCachedSampleData(sampleCanvas) : null;
  const sw = sampleCanvas?.width ?? 0;
  const sh = sampleCanvas?.height ?? 0;
  const mixRatio = Math.max(0.1, Math.min(0.85, bleedMix / 100));

  for (let y = 0; y < h; y++) {
    const bayerRow = (y & 3) * 4;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (sampleData && sw > 0 && sh > 0 && ad[i + 3] > 8) {
        const dp = layerLocalToDocPoint(x, y, layer);
        if (dp.x >= 0 && dp.y >= 0 && dp.x < sw && dp.y < sh) {
          const sx = Math.round(dp.x);
          const sy = Math.round(dp.y);
          const si4 = (sy * sw + sx) * 4;
          const sa = sampleData[si4 + 3] / 255;
          if (sa > 0.05) {
            const m = sa * mixRatio * 0.6;
            ad[i] = Math.round(ad[i] * (1 - m) + sampleData[si4] * m);
            ad[i + 1] = Math.round(ad[i + 1] * (1 - m) + sampleData[si4 + 1] * m);
            ad[i + 2] = Math.round(ad[i + 2] * (1 - m) + sampleData[si4 + 2] * m);
          }
        }
      }
      const selF = hasSel ? getSelectionFactorAtLayerPixel(x, y, layer, selection) : 1;
      if (selF < 1) {
        ad[i] = Math.round(bd[i] + (ad[i] - bd[i]) * selF);
        ad[i + 1] = Math.round(bd[i + 1] + (ad[i + 1] - bd[i + 1]) * selF);
        ad[i + 2] = Math.round(bd[i + 2] + (ad[i + 2] - bd[i + 2]) * selF);
        ad[i + 3] = Math.round(bd[i + 3] + (ad[i + 3] - bd[i + 3]) * selF);
      }
      if (alphaLock) {
        ad[i + 3] = bd[i + 3];
      }
      // Subtle 4x4 ordered dither to eliminate gradient banding on smooth sky/tonal sweeps
      if (ad[i + 3] > 8) {
        const dither = (BAYER_4X4[bayerRow + (x & 3)] / 16 - 0.5) * 1.6;
        ad[i] = Math.max(0, Math.min(255, Math.round(ad[i] + dither)));
        ad[i + 1] = Math.max(0, Math.min(255, Math.round(ad[i + 1] + dither)));
        ad[i + 2] = Math.max(0, Math.min(255, Math.round(ad[i + 2] + dither)));
      }
    }
  }
  ctx.putImageData(after, 0, 0);
}

/* -------------------- CURVES, LEVELS, ADJUSTMENT LUTs & HISTOGRAM -------------------- */

export function buildCurveLut(rawPoints: CurvePoint[] | undefined): Uint8Array {
  const lut = new Uint8Array(256);
  const pts =
    rawPoints && rawPoints.length >= 2
      ? [...rawPoints].sort((a, b) => a.x - b.x)
      : [
          { x: 0, y: 0 },
          { x: 255, y: 255 },
        ];

  // Monotone piecewise cubic interpolation (Fritsch-Carlson) for smooth Photoshop-like curves
  const n = pts.length;
  const d = new Array<number>(n - 1);
  const m = new Array<number>(n);

  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-3, pts[i + 1].x - pts[i].x);
    d[i] = (pts[i + 1].y - pts[i].y) / dx;
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else m[i] = (d[i - 1] + d[i]) / 2;
  }

  for (let x = 0; x < 256; x++) {
    if (x <= pts[0].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(pts[0].y)));
      continue;
    }
    if (x >= pts[n - 1].x) {
      lut[x] = Math.max(0, Math.min(255, Math.round(pts[n - 1].y)));
      continue;
    }
    let seg = 0;
    for (let i = 0; i < n - 1; i++) {
      if (x >= pts[i].x && x <= pts[i + 1].x) {
        seg = i;
        break;
      }
    }
    const x0 = pts[seg].x;
    const x1 = pts[seg + 1].x;
    const h = Math.max(1e-3, x1 - x0);
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y =
      h00 * pts[seg].y + h10 * h * m[seg] + h01 * pts[seg + 1].y + h11 * h * m[seg + 1];
    lut[x] = Math.max(0, Math.min(255, Math.round(y)));
  }
  return lut;
}

export function applyAdjustmentLayerToContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  adj: AdjustmentLayer,
  maskCanvas?: HTMLCanvasElement | null
): void {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const imgData = ctx.getImageData(0, 0, safeW, safeH);
  const d = imgData.data;
  const total = safeW * safeH;
  const opacity = Math.max(0, Math.min(1, adj.opacity));
  if (opacity <= 0) return;

  let maskData: Uint8ClampedArray | null = null;
  if (maskCanvas) {
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      maskData = mctx.getImageData(0, 0, safeW, safeH).data;
    }
  }
  const maskInverted = Boolean(adj.layerMask?.inverted);

  const kind = adj.adjustmentKind;
  const p = adj.params;

  if (kind === 'curves' && p.curves) {
    const lutM = buildCurveLut(p.curves.master);
    const lutR = buildCurveLut(p.curves.red);
    const lutG = buildCurveLut(p.curves.green);
    const lutB = buildCurveLut(p.curves.blue);
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const nr = lutM[lutR[d[i4]]];
      const ng = lutM[lutG[d[i4 + 1]]];
      const nb = lutM[lutB[d[i4 + 2]]];
      d[i4] = Math.round(d[i4] + (nr - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (ng - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (nb - d[i4 + 2]) * k);
    }
  } else if (kind === 'levels' && p.levels) {
    const lv = p.levels;
    const span = Math.max(1, lv.inWhite - lv.inBlack);
    const outSpan = lv.outWhite - lv.outBlack;
    const invGamma = 1 / Math.max(0.1, lv.gamma);
    const lut = new Uint8Array(256);
    for (let x = 0; x < 256; x++) {
      const norm = Math.max(0, Math.min(1, (x - lv.inBlack) / span));
      const g = Math.pow(norm, invGamma);
      lut[x] = Math.max(0, Math.min(255, Math.round(lv.outBlack + g * outSpan)));
    }
    const ch = lv.channel;
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const nr = ch === 'rgb' || ch === 'r' ? lut[d[i4]] : d[i4];
      const ng = ch === 'rgb' || ch === 'g' ? lut[d[i4 + 1]] : d[i4 + 1];
      const nb = ch === 'rgb' || ch === 'b' ? lut[d[i4 + 2]] : d[i4 + 2];
      d[i4] = Math.round(d[i4] + (nr - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (ng - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (nb - d[i4 + 2]) * k);
    }
  } else if (kind === 'hsl' && p.hsl) {
    const { hue, saturation, lightness, colorize } = p.hsl;
    const lAdj = lightness / 100;
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const [h0, s0, l0] = rgbToHsl(d[i4], d[i4 + 1], d[i4 + 2]);
      const nh = colorize ? (((hue % 360) + 360) % 360) / 360 : (((h0 * 360 + hue) % 360) + 360) % 360 / 360;
      const ns = colorize
        ? Math.max(0, Math.min(1, (50 + saturation * 0.5) / 100))
        : Math.max(0, Math.min(1, s0 * (1 + saturation / 100) + (saturation > 0 && s0 > 0.02 ? (saturation / 100) * 0.12 : 0)));
      const nl =
        lAdj >= 0
          ? Math.max(0, Math.min(1, l0 + (1 - l0) * lAdj))
          : Math.max(0, Math.min(1, l0 * (1 + lAdj)));
      const [nr, ng, nb] = hslToRgb(nh, ns, nl);
      d[i4] = Math.round(d[i4] + (nr - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (ng - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (nb - d[i4 + 2]) * k);
    }
  } else if (kind === 'color-balance' && p.colorBalance) {
    const { shadows, midtones, highlights } = p.colorBalance;
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const lum = (0.299 * d[i4] + 0.587 * d[i4 + 1] + 0.114 * d[i4 + 2]) / 255;
      const wSh = Math.max(0, 1 - lum * 2);
      const wHi = Math.max(0, (lum - 0.5) * 2);
      const wMid = Math.max(0, 1 - Math.abs(lum - 0.5) * 2);
      const dr = (shadows[0] * wSh + midtones[0] * wMid + highlights[0] * wHi) * 1.15;
      const dg = (shadows[1] * wSh + midtones[1] * wMid + highlights[1] * wHi) * 1.15;
      const db = (shadows[2] * wSh + midtones[2] * wMid + highlights[2] * wHi) * 1.15;
      d[i4] = Math.max(0, Math.min(255, Math.round(d[i4] + dr * k)));
      d[i4 + 1] = Math.max(0, Math.min(255, Math.round(d[i4 + 1] + dg * k)));
      d[i4 + 2] = Math.max(0, Math.min(255, Math.round(d[i4 + 2] + db * k)));
    }
  } else if (kind === 'exposure' && p.exposure) {
    const expMul = Math.pow(2, p.exposure.exposure);
    const conFactor = (100 + p.exposure.contrast) / 100;
    const hiShift = p.exposure.highlights * 0.65;
    const shShift = p.exposure.shadows * 0.65;
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const lum = (0.299 * d[i4] + 0.587 * d[i4 + 1] + 0.114 * d[i4 + 2]) / 255;
      const toneShift = hiShift * Math.max(0, lum - 0.45) + shShift * Math.max(0, 0.55 - lum);
      const calc = (v: number) => {
        const ev = v * expMul + toneShift;
        return Math.max(0, Math.min(255, (ev - 128) * conFactor + 128));
      };
      const nr = calc(d[i4]);
      const ng = calc(d[i4 + 1]);
      const nb = calc(d[i4 + 2]);
      d[i4] = Math.round(d[i4] + (nr - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (ng - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (nb - d[i4 + 2]) * k);
    }
  } else if (kind === 'gradient-map' && p.gradientMap) {
    const stops = [...p.gradientMap.stops].sort((a, b) => a.offset - b.offset);
    const rgbStops = stops.map((s) => ({ offset: s.offset, rgb: hexToRgbTuple(s.color) }));
    const lutR = new Uint8Array(256);
    const lutG = new Uint8Array(256);
    const lutB = new Uint8Array(256);
    for (let x = 0; x < 256; x++) {
      const t = x / 255;
      let left = rgbStops[0];
      let right = rgbStops[rgbStops.length - 1];
      for (let s = 0; s < rgbStops.length - 1; s++) {
        if (t >= rgbStops[s].offset && t <= rgbStops[s + 1].offset) {
          left = rgbStops[s];
          right = rgbStops[s + 1];
          break;
        }
      }
      const span = Math.max(1e-4, right.offset - left.offset);
      const f = Math.max(0, Math.min(1, (t - left.offset) / span));
      lutR[x] = Math.round(left.rgb[0] + (right.rgb[0] - left.rgb[0]) * f);
      lutG[x] = Math.round(left.rgb[1] + (right.rgb[1] - left.rgb[1]) * f);
      lutB[x] = Math.round(left.rgb[2] + (right.rgb[2] - left.rgb[2]) * f);
    }
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const lum = Math.max(0, Math.min(255, Math.round(0.299 * d[i4] + 0.587 * d[i4 + 1] + 0.114 * d[i4 + 2])));
      d[i4] = Math.round(d[i4] + (lutR[lum] - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (lutG[lum] - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (lutB[lum] - d[i4 + 2]) * k);
    }
  } else if (kind === 'posterize') {
    const levels = Math.max(2, Math.min(24, Math.round(p.posterizeLevels ?? 6)));
    const step = 255 / (levels - 1);
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const nr = Math.round(Math.round(d[i4] / step) * step);
      const ng = Math.round(Math.round(d[i4 + 1] / step) * step);
      const nb = Math.round(Math.round(d[i4 + 2] / step) * step);
      d[i4] = Math.round(d[i4] + (nr - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (ng - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (nb - d[i4 + 2]) * k);
    }
  } else if (kind === 'threshold') {
    const th = p.thresholdLevel ?? 128;
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      const lum = 0.299 * d[i4] + 0.587 * d[i4 + 1] + 0.114 * d[i4 + 2];
      const v = lum >= th ? 255 : 0;
      d[i4] = Math.round(d[i4] + (v - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (v - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (v - d[i4 + 2]) * k);
    }
  } else if (kind === 'invert') {
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (d[i4 + 3] === 0) continue;
      let k = opacity;
      if (maskData) {
        const mv = maskData[i4] / 255;
        k *= maskInverted ? 1 - mv : mv;
      }
      if (k <= 0.002) continue;
      d[i4] = Math.round(d[i4] + (255 - d[i4] - d[i4]) * k);
      d[i4 + 1] = Math.round(d[i4 + 1] + (255 - d[i4 + 1] - d[i4 + 1]) * k);
      d[i4 + 2] = Math.round(d[i4 + 2] + (255 - d[i4 + 2] - d[i4 + 2]) * k);
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

export function computeHistogram(canvas: HTMLCanvasElement): {
  r: number[];
  g: number[];
  b: number[];
  lum: number[];
} {
  const r = new Array<number>(256).fill(0);
  const g = new Array<number>(256).fill(0);
  const b = new Array<number>(256).fill(0);
  const lum = new Array<number>(256).fill(0);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { r, g, b, lum };
  // Subsample large canvases for instant UI feedback
  const step = Math.max(1, Math.floor(Math.max(canvas.width, canvas.height) / 160));
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      const i4 = (y * canvas.width + x) * 4;
      if (data[i4 + 3] < 8) continue;
      r[data[i4]]++;
      g[data[i4 + 1]]++;
      b[data[i4 + 2]]++;
      const l = Math.min(255, Math.round(0.299 * data[i4] + 0.587 * data[i4 + 1] + 0.114 * data[i4 + 2]));
      lum[l]++;
    }
  }
  const normalize = (arr: number[]) => {
    const max = Math.max(1, ...arr);
    return arr.map((v) => v / max);
  };
  return { r: normalize(r), g: normalize(g), b: normalize(b), lum: normalize(lum) };
}

/* -------------------- DESTRUCTIVE PIXEL FILTERS -------------------- */

export type DestructivePixelFilterKind =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'sharpen'
  | 'noise'
  | 'extract-lineart'
  | 'vignette'
  | 'emboss';

export function applyDestructiveFilter(
  canvas: HTMLCanvasElement,
  kind: DestructivePixelFilterKind,
  amount: number
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (kind === 'gaussian-blur') {
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext('2d');
    if (!tctx) return;
    tctx.filter = `blur(${Math.max(0.5, amount * 0.35)}px)`;
    tctx.drawImage(canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(tmp, 0, 0);
    return;
  }

  if (kind === 'motion-blur') {
    const dist = Math.max(2, Math.round(amount * 0.6));
    const img = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(img.data);
    const d = img.data;
    const samples = 21;
    const half = (samples - 1) / 2;
    const inv = 1 / samples;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let ar = 0, ag = 0, ab = 0, aa = 0;
        for (let s = 0; s < samples; s++) {
          const sx = Math.max(0, Math.min(w - 1, Math.round(x + ((s - half) / half) * (dist * 0.5))));
          const si = (row + sx) * 4;
          const a = src[si + 3];
          ar += src[si] * a;
          ag += src[si + 1] * a;
          ab += src[si + 2] * a;
          aa += a;
        }
        const di = (row + x) * 4;
        if (aa > 0.5) {
          d[di] = Math.round(ar / aa);
          d[di + 1] = Math.round(ag / aa);
          d[di + 2] = Math.round(ab / aa);
        }
        d[di + 3] = Math.round(aa * inv);
      }
    }
    ctx.putImageData(img, 0, 0);
    return;
  }

  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const d = img.data;

  if (kind === 'sharpen') {
    // True Unsharp Mask with luminance noise threshold
    const strength = Math.max(0.25, amount / 28);
    const tmp = new Float32Array(w * h * 3);
    const blurred = new Float32Array(w * h * 3);
    const weights = [0.12, 0.22, 0.32, 0.22, 0.12];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let rr = 0, gg = 0, bb = 0;
        for (let k = -2; k <= 2; k++) {
          const sx = Math.max(0, Math.min(w - 1, x + k));
          const si = (y * w + sx) * 4;
          const wt = weights[k + 2];
          rr += src[si] * wt;
          gg += src[si + 1] * wt;
          bb += src[si + 2] * wt;
        }
        const ti = (y * w + x) * 3;
        tmp[ti] = rr;
        tmp[ti + 1] = gg;
        tmp[ti + 2] = bb;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let rr = 0, gg = 0, bb = 0;
        for (let k = -2; k <= 2; k++) {
          const sy = Math.max(0, Math.min(h - 1, y + k));
          const ti = (sy * w + x) * 3;
          const wt = weights[k + 2];
          rr += tmp[ti] * wt;
          gg += tmp[ti + 1] * wt;
          bb += tmp[ti + 2] * wt;
        }
        const bi = (y * w + x) * 3;
        blurred[bi] = rr;
        blurred[bi + 1] = gg;
        blurred[bi + 2] = bb;
      }
    }
    for (let i = 0; i < w * h; i++) {
      const i4 = i * 4;
      const i3 = i * 3;
      if (src[i4 + 3] === 0) continue;
      for (let c = 0; c < 3; c++) {
        const diff = src[i4 + c] - blurred[i3 + c];
        if (Math.abs(diff) < 3) continue;
        d[i4 + c] = Math.max(0, Math.min(255, Math.round(src[i4 + c] + diff * strength)));
      }
    }
  } else if (kind === 'noise') {
    const amp = amount * 1.15;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      // Approximate Gaussian film grain
      const gauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const midWeight = 0.6 + 0.4 * (1 - Math.abs(lum - 0.5) * 2);
      const n = gauss * amp * midWeight;
      d[i] = Math.max(0, Math.min(255, Math.round(d[i] + n)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] + n)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] + n)));
    }
  } else if (kind === 'extract-lineart') {
    // ibisPaint signature tool: turns bright paper transparent and preserves ink lines!
    const threshold = Math.max(120, Math.min(248, 255 - amount * 1.1));
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const inkAlpha = lum >= threshold ? 0 : Math.min(255, Math.round(((threshold - lum) / threshold) * 255 * 1.35));
      d[i] = 15;
      d[i + 1] = 23;
      d[i + 2] = 42;
      d[i + 3] = Math.min(d[i + 3], inkAlpha);
    }
  } else if (kind === 'vignette') {
    const str = Math.max(0.1, Math.min(1, amount / 100));
    const cx = w / 2;
    const cy = h / 2;
    const maxD = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const norm = Math.hypot(x - cx, y - cy) / maxD;
        const factor = 1 - Math.pow(Math.max(0, norm - 0.35) / 0.65, 1.8) * str * 0.85;
        d[i] = Math.round(d[i] * factor);
        d[i + 1] = Math.round(d[i + 1] * factor);
        d[i + 2] = Math.round(d[i + 2] * factor);
      }
    }
  } else if (kind === 'emboss') {
    const str = Math.max(0.4, amount / 50);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        const tl = ((y - 1) * w + x - 1) * 4;
        const br = ((y + 1) * w + x + 1) * 4;
        for (let c = 0; c < 3; c++) {
          d[i + c] = Math.max(0, Math.min(255, Math.round(128 + (src[br + c] - src[tl + c]) * str)));
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

/* -------------------- LIQUIFY DISPLACEMENT GRID ENGINE -------------------- */

export interface LiquifyField {
  cols: number;
  rows: number;
  width: number;
  height: number;
  dx: Float32Array; // inverse sample offset in px
  dy: Float32Array;
}

export function createLiquifyField(width: number, height: number): LiquifyField {
  const maxDim = Math.max(width, height);
  const res = Math.max(96, Math.min(160, Math.round(maxDim / 7)));
  const cols = res;
  const rows = res;
  return {
    cols,
    rows,
    width,
    height,
    dx: new Float32Array(cols * rows),
    dy: new Float32Array(cols * rows),
  };
}

export function strokeLiquifyField(
  field: LiquifyField,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  mode: 'push' | 'pinch' | 'bloat' | 'twirl-cw' | 'twirl-ccw' | 'reconstruct',
  radius: number,
  strengthPct: number,
  selection?: PixelSelectionState | null,
  layer?: LayerItem
): void {
  const { cols, rows, width, height, dx, dy } = field;
  const totalMoveX = toX - fromX;
  const totalMoveY = toY - fromY;
  const moveDist = Math.hypot(totalMoveX, totalMoveY);
  const r = Math.max(12, radius);
  const steps = Math.max(1, Math.ceil(moveDist / Math.max(2, r * 0.22)));
  const stepMoveX = totalMoveX / steps;
  const stepMoveY = totalMoveY / steps;
  const strength = Math.max(0.05, Math.min(1, strengthPct / 100));
  const cellW = width / Math.max(1, cols - 1);
  const cellH = height / Math.max(1, rows - 1);
  const hasSel = Boolean(selection && selection.hasSelection && layer);

  for (let s = 1; s <= steps; s++) {
    const cx = fromX + stepMoveX * s;
    const cy = fromY + stepMoveY * s;
    const minC = Math.max(0, Math.floor((cx - r) / cellW));
    const maxC = Math.min(cols - 1, Math.ceil((cx + r) / cellW));
    const minR = Math.max(0, Math.floor((cy - r) / cellH));
    const maxR = Math.min(rows - 1, Math.ceil((cy + r) / cellH));

    for (let row = minR; row <= maxR; row++) {
      const py = row * cellH;
      for (let col = minC; col <= maxC; col++) {
        const px = col * cellW;
        const vx = px - cx;
        const vy = py - cy;
        const dist = Math.hypot(vx, vy);
        if (dist >= r) continue;
        const selF = hasSel ? getSelectionFactorAtLayerPixel(px, py, layer!, selection!) : 1;
        if (selF <= 0.01) continue;
        const u = dist / r;
        const falloff = (1 - u * u) * (1 - u * u) * selF;
        const idx = row * cols + col;

        if (mode === 'push') {
          dx[idx] -= stepMoveX * falloff * strength * 0.92;
          dy[idx] -= stepMoveY * falloff * strength * 0.92;
        } else if (mode === 'pinch') {
          dx[idx] += vx * falloff * strength * (0.14 / steps);
          dy[idx] += vy * falloff * strength * (0.14 / steps);
        } else if (mode === 'bloat') {
          dx[idx] -= vx * falloff * strength * (0.14 / steps);
          dy[idx] -= vy * falloff * strength * (0.14 / steps);
        } else if (mode === 'twirl-cw' || mode === 'twirl-ccw') {
          const dir = mode === 'twirl-cw' ? -1 : 1;
          const angle = dir * falloff * strength * (0.18 / steps);
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const rx = vx * cos - vy * sin - vx;
          const ry = vx * sin + vy * cos - vy;
          dx[idx] += rx;
          dy[idx] += ry;
        } else if (mode === 'reconstruct') {
          const decay = 1 - falloff * strength * (0.35 / steps);
          dx[idx] *= decay;
          dy[idx] *= decay;
        }
      }
    }
  }
}

export function renderLiquifiedCanvas(
  sourceCanvas: HTMLCanvasElement,
  destCanvas: HTMLCanvasElement,
  field: LiquifyField
): void {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  destCanvas.width = w;
  destCanvas.height = h;
  const sctx = sourceCanvas.getContext('2d');
  const dctx = destCanvas.getContext('2d');
  if (!sctx || !dctx) return;

  const srcData = sctx.getImageData(0, 0, w, h).data;
  const dstImg = dctx.createImageData(w, h);
  const dst = dstImg.data;
  const { cols, rows, dx, dy } = field;
  const scaleX = (cols - 1) / Math.max(1, w);
  const scaleY = (rows - 1) / Math.max(1, h);

  for (let y = 0; y < h; y++) {
    const gy = y * scaleY;
    const r0 = Math.min(rows - 2, Math.floor(gy));
    const fy = gy - r0;
    for (let x = 0; x < w; x++) {
      const gx = x * scaleX;
      const c0 = Math.min(cols - 2, Math.floor(gx));
      const fx = gx - c0;

      const i00 = r0 * cols + c0;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;

      const offX =
        (dx[i00] * (1 - fx) + dx[i10] * fx) * (1 - fy) +
        (dx[i01] * (1 - fx) + dx[i11] * fx) * fy;
      const offY =
        (dy[i00] * (1 - fx) + dy[i10] * fx) * (1 - fy) +
        (dy[i01] * (1 - fx) + dy[i11] * fx) * fy;

      const di = (y * w + x) * 4;
      if (Math.abs(offX) < 0.002 && Math.abs(offY) < 0.002) {
        const si = (y * w + x) * 4;
        dst[di] = srcData[si];
        dst[di + 1] = srcData[si + 1];
        dst[di + 2] = srcData[si + 2];
        dst[di + 3] = srcData[si + 3];
        continue;
      }

      const [r, g, b, a] = sampleBilinearRgba(srcData, w, h, x + offX, y + offY);
      dst[di] = Math.round(r);
      dst[di + 1] = Math.round(g);
      dst[di + 2] = Math.round(b);
      dst[di + 3] = Math.round(a);
    }
  }
  dctx.putImageData(dstImg, 0, 0);
}

export interface CroppedCanvasBoundsResult {
  x: number;
  y: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  dataUrl: string;
}

export function isBleedModeActiveForTool(
  tool: ExpertToolId,
  brush?: ExpertBrushSettings | null
): boolean {
  if (!brush) return false;
  switch (tool) {
    case 'brush':
      return Boolean(brush.brushBleedLayers);
    case 'eraser':
      return Boolean(brush.eraserBleedLayers);
    case 'smudge':
      return Boolean(brush.smudgeSampleAll);
    case 'blur':
      return Boolean(brush.blurSampleAll);
    case 'clone':
    case 'heal':
      return Boolean(brush.cloneSampleAll);
    case 'bucket':
      return Boolean(brush.bucketSampleAll);
    case 'gradient':
      return Boolean(brush.gradientBleedLayers);
    case 'liquify':
      return Boolean(brush.liquifySampleAll);
    default:
      return false;
  }
}

export function cropCanvasToNonTransparentBounds(
  canvas: HTMLCanvasElement,
  padding = 2
): CroppedCanvasBoundsResult | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const w = canvas.width;
  const h = canvas.height;
  if (w <= 0 || h <= 0) return null;

  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const cx0 = Math.max(0, minX - padding);
  const cy0 = Math.max(0, minY - padding);
  const cx1 = Math.min(w - 1, maxX + padding);
  const cy1 = Math.min(h - 1, maxY + padding);
  const cw = Math.max(1, cx1 - cx0 + 1);
  const ch = Math.max(1, cy1 - cy0 + 1);

  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cctx = cropped.getContext('2d');
  if (!cctx) return null;
  cctx.drawImage(canvas, cx0, cy0, cw, ch, 0, 0, cw, ch);

  return {
    x: cx0,
    y: cy0,
    width: cw,
    height: ch,
    canvas: cropped,
    dataUrl: cropped.toDataURL('image/png'),
  };
}

export function extractLiquifyChangedBlobCanvas(
  sourceCanvas: HTMLCanvasElement,
  warpedCanvas: HTMLCanvasElement,
  field: LiquifyField,
  selection?: PixelSelectionState | null
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const sctx = sourceCanvas.getContext('2d');
  const wctx = warpedCanvas.getContext('2d');
  const octx = out.getContext('2d');
  if (!sctx || !wctx || !octx || w <= 0 || h <= 0) return out;

  const srcData = sctx.getImageData(0, 0, w, h).data;
  const warpData = wctx.getImageData(0, 0, w, h).data;
  const outImg = octx.createImageData(w, h);
  const dst = outImg.data;

  const { cols, rows, dx, dy } = field;
  const scaleX = (cols - 1) / Math.max(1, w);
  const scaleY = (rows - 1) / Math.max(1, h);
  const hasSel = Boolean(selection && selection.hasSelection);
  const identityLayer = {
    x: 0,
    y: 0,
    width: w,
    height: h,
    rotation: 0,
    flipX: false,
    flipY: false,
  } as LayerItem;

  for (let y = 0; y < h; y++) {
    const gy = y * scaleY;
    const r0 = Math.min(rows - 2, Math.floor(gy));
    const fy = gy - r0;
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const i = rowOff + x * 4;
      const wa = warpData[i + 3];
      if (wa === 0) continue;

      const gx = x * scaleX;
      const c0 = Math.min(cols - 2, Math.floor(gx));
      const fx = gx - c0;

      const i00 = r0 * cols + c0;
      const i10 = i00 + 1;
      const i01 = i00 + cols;
      const i11 = i01 + 1;

      const offX =
        (dx[i00] * (1 - fx) + dx[i10] * fx) * (1 - fy) +
        (dx[i01] * (1 - fx) + dx[i11] * fx) * fy;
      const offY =
        (dy[i00] * (1 - fx) + dy[i10] * fx) * (1 - fy) +
        (dy[i01] * (1 - fx) + dy[i11] * fx) * fy;

      const disp = Math.hypot(offX, offY);
      const rgbaDiff =
        Math.abs(warpData[i] - srcData[i]) +
        Math.abs(warpData[i + 1] - srcData[i + 1]) +
        Math.abs(warpData[i + 2] - srcData[i + 2]) +
        Math.abs(wa - srcData[i + 3]);

      if (disp < 0.2 && rgbaDiff < 8) continue;

      const tDisp = Math.max(0, Math.min(1, (disp - 0.2) / 1.15));
      const dispWeight = tDisp * tDisp * (3 - 2 * tDisp);
      const tDiff = Math.max(0, Math.min(1, (rgbaDiff - 8) / 28));
      const diffWeight = tDiff * tDiff * (3 - 2 * tDiff);

      let keep = Math.max(dispWeight, diffWeight);
      if (hasSel) {
        keep *= getSelectionFactorAtLayerPixel(x, y, identityLayer, selection ?? null);
      }
      if (keep <= 0.004) continue;

      const outA = Math.round(wa * keep);
      if (outA <= 0) continue;

      dst[i] = warpData[i];
      dst[i + 1] = warpData[i + 1];
      dst[i + 2] = warpData[i + 2];
      dst[i + 3] = outA;
    }
  }

  octx.putImageData(outImg, 0, 0);
  return out;
}

/* -------------------- PERSPECTIVE QUADRILATERAL HOMOGRAPHY WARP -------------------- */

function computeUnitSquareToQuadMatrix(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number }
): [number, number, number, number, number, number, number, number, number] {
  // Maps unit square (0,0)->p0, (1,0)->p1, (1,1)->p2, (0,1)->p3
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sy = p0.y - p1.y + p2.y - p3.y;

  const denom = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denom) < 1e-6) {
    return [p1.x - p0.x, p3.x - p0.x, p0.x, p1.y - p0.y, p3.y - p0.y, p0.y, 0, 0, 1];
  }
  const g = (sx * dy2 - sy * dx2) / denom;
  const h = (dx1 * sy - dy1 * sx) / denom;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;
  return [a, b, c, d, e, f, g, h, 1];
}

function invert3x3Matrix(
  m: [number, number, number, number, number, number, number, number, number]
): [number, number, number, number, number, number, number, number, number] | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const D = -(b * i - c * h);
  const E = a * i - c * g;
  const F = -(a * h - b * g);
  const G = b * f - c * e;
  const H = -(a * f - c * d);
  const I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-9) return null;
  const invDet = 1 / det;
  return [
    A * invDet,
    D * invDet,
    G * invDet,
    B * invDet,
    E * invDet,
    H * invDet,
    C * invDet,
    F * invDet,
    I * invDet,
  ];
}

const perspectiveCache = new Map<string, HTMLCanvasElement>();
const perspectiveSourceIds = new WeakMap<object, number>();
let nextPerspectiveSourceId = 1;
const MAX_PERSPECTIVE_CACHE = 24;

export function drawPerspectiveQuadImage(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  offsets: PerspectiveCornerOffsets
): void {
  const tl = { x: offsets.tl.dx, y: offsets.tl.dy };
  const tr = { x: dstW + offsets.tr.dx, y: offsets.tr.dy };
  const br = { x: dstW + offsets.br.dx, y: dstH + offsets.br.dy };
  const bl = { x: offsets.bl.dx, y: dstH + offsets.bl.dy };

  const minX = Math.floor(Math.min(tl.x, tr.x, br.x, bl.x));
  const minY = Math.floor(Math.min(tl.y, tr.y, br.y, bl.y));
  const maxX = Math.ceil(Math.max(tl.x, tr.x, br.x, bl.x));
  const maxY = Math.ceil(Math.max(tl.y, tr.y, br.y, bl.y));
  const outW = maxX - minX;
  const outH = maxY - minY;
  if (outW <= 1 || outH <= 1 || srcW <= 0 || srcH <= 0) return;

  let sid = perspectiveSourceIds.get(img as object);
  if (!sid) {
    sid = nextPerspectiveSourceId++;
    perspectiveSourceIds.set(img as object, sid);
  }
  const cacheKey = `${sid}:${srcW}x${srcH}:${dstW}x${dstH}:${tl.x},${tl.y},${tr.x},${tr.y},${br.x},${br.y},${bl.x},${bl.y}`;
  const cached = perspectiveCache.get(cacheKey);
  if (cached) {
    ctx.drawImage(cached, minX, minY, outW, outH);
    return;
  }

  // Cap internal homography rasterization at 1200px max dimension for smooth real-time dragging
  const renderScale = Math.min(1, 1200 / Math.max(outW, outH));
  const rw = Math.max(2, Math.round(outW * renderScale));
  const rh = Math.max(2, Math.round(outH * renderScale));

  const srcCanvas = getPaintWorkCanvas(Math.round(srcW), Math.round(srcH));
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) return;
  sctx.clearRect(0, 0, srcCanvas.width, srcCanvas.height);
  sctx.drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);
  const sData = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height).data;
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;

  const fwd = computeUnitSquareToQuadMatrix(
    { x: (tl.x - minX) * renderScale, y: (tl.y - minY) * renderScale },
    { x: (tr.x - minX) * renderScale, y: (tr.y - minY) * renderScale },
    { x: (br.x - minX) * renderScale, y: (br.y - minY) * renderScale },
    { x: (bl.x - minX) * renderScale, y: (bl.y - minY) * renderScale }
  );
  const inv = invert3x3Matrix(fwd);
  if (!inv) return;
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = inv;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = rw;
  outCanvas.height = rh;
  const octx = outCanvas.getContext('2d');
  if (!octx) return;
  const outImg = octx.createImageData(rw, rh);
  const od = outImg.data;
  const edgeAaU = 1 / Math.max(4, rw);
  const edgeAaV = 1 / Math.max(4, rh);

  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const denom = m6 * x + m7 * y + m8;
      if (Math.abs(denom) < 1e-6) continue;
      const u = (m0 * x + m1 * y + m2) / denom;
      const v = (m3 * x + m4 * y + m5) / denom;
      if (u < -edgeAaU || u > 1 + edgeAaU || v < -edgeAaV || v > 1 + edgeAaV) continue;

      const edgeX = u < 0 ? 1 + u / edgeAaU : u > 1 ? 1 - (u - 1) / edgeAaU : 1;
      const edgeY = v < 0 ? 1 + v / edgeAaV : v > 1 ? 1 - (v - 1) / edgeAaV : 1;
      const edgeF = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));
      if (edgeF <= 0.01) continue;

      const sx = Math.max(0, Math.min(sw - 1, u * (sw - 1)));
      const sy = Math.max(0, Math.min(sh - 1, v * (sh - 1)));
      const [r, g, b, a] = sampleBilinearRgba(sData, sw, sh, sx, sy);
      const di = (y * rw + x) * 4;
      od[di] = Math.round(r);
      od[di + 1] = Math.round(g);
      od[di + 2] = Math.round(b);
      od[di + 3] = Math.round(a * edgeF);
    }
  }
  octx.putImageData(outImg, 0, 0);

  if (perspectiveCache.size >= MAX_PERSPECTIVE_CACHE) {
    const oldest = perspectiveCache.keys().next().value;
    if (oldest) perspectiveCache.delete(oldest);
  }
  perspectiveCache.set(cacheKey, outCanvas);
  ctx.drawImage(outCanvas, minX, minY, outW, outH);
}

/* -------------------- COLOR MATH HELPERS -------------------- */

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(v * 100)];
}

export function hsvToHex(hDeg: number, sPct: number, vPct: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const v = Math.max(0, Math.min(1, vPct / 100));
  const c = v * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h >= 0 && h < 1) [r, g, b] = [c, x, 0];
  else if (h < 2) [r, g, b] = [x, c, 0];
  else if (h < 3) [r, g, b] = [0, c, x];
  else if (h < 4) [r, g, b] = [0, x, c];
  else if (h < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}
