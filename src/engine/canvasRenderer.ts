import { ensureOpenSourceFontLoaded } from '../data/fonts';
import {
  createCanvasFillStyle,
  isTransparentPaint,
  paintFillFallbackColor,
  toPaintFill,
} from '../data/palettes';
import {
  AdjustmentLayer,
  AnyPaint,
  BrushKind,
  BrushLayer,
  BrushStroke,
  ChannelVisibilityState,
  ChartLayer,
  CustomBrushConfig,
  DesignDocument,
  FrameCell,
  FrameLayer,
  GroupLayer,
  ImageFilters,
  ImageLayer,
  LayerItem,
  LayerMask,
  RasterLayer,
  ShapeLayer,
  SvgAssetLayer,
  TextLayer,
  VideoLayer,
} from '../types/studio';
import { computeClipartAnimTransform } from './clipartAnim';
import {
  applyAdjustmentLayerToContext,
  drawPerspectiveQuadImage,
  peekLiveBufferCanvas,
} from './expertPixelEngine';
import { computeFrameCellRect } from './framesData';
import { buildCssFilterString } from './imageProcessing';
import { svgMarkupToDataUrl } from './svgUtils';
import {
  ensureDocumentVideosLoaded,
  getCachedVideoSource,
  refreshCachedVideosAfterResume,
} from './videoCache';

const imageCache = new Map<string, HTMLImageElement>();
const canvasDataUrlCache = new Map<string, HTMLCanvasElement>();
const pendingLoads = new Map<string, number>();
const stickerCache = new Map<string, HTMLCanvasElement>();
const brushLayerCache = new Map<string, HTMLCanvasElement>();
const maskCanvasCache = new Map<string, HTMLCanvasElement>();
const MAX_STICKER_CACHE = 36;
const MAX_BRUSH_CACHE = 24;
const MAX_MASK_CACHE = 24;
const MAX_CANVAS_DATA_CACHE = 24;

function filterCacheKey(f: ImageFilters): string {
  return `${f.brightness}|${f.contrast}|${f.saturation}|${f.hue}|${f.blur}|${f.sepia}|${f.grayscale}|${f.invert}|${f.tintColor}|${f.tintStrength}`;
}

export function invalidateCanvasCaches(clearImages = false): void {
  stickerCache.clear();
  brushLayerCache.clear();
  maskCanvasCache.clear();
  pendingLoads.clear();
  if (clearImages) {
    imageCache.clear();
    return;
  }
  for (const [key, img] of imageCache.entries()) {
    if (!img.complete || img.naturalWidth <= 0) {
      imageCache.delete(key);
    }
  }
}

export function primeCanvasDataUrlCache(src: string, sourceCanvas: HTMLCanvasElement): void {
  if (!src || !sourceCanvas || sourceCanvas.width <= 0 || sourceCanvas.height <= 0) return;
  const copy = document.createElement('canvas');
  copy.width = sourceCanvas.width;
  copy.height = sourceCanvas.height;
  const cctx = copy.getContext('2d');
  if (!cctx) return;
  cctx.drawImage(sourceCanvas, 0, 0);
  if (canvasDataUrlCache.has(src)) {
    canvasDataUrlCache.delete(src);
  } else if (canvasDataUrlCache.size >= MAX_CANVAS_DATA_CACHE) {
    const oldest = canvasDataUrlCache.keys().next().value;
    if (oldest) canvasDataUrlCache.delete(oldest);
  }
  canvasDataUrlCache.set(src, copy);
}

export function getCachedCanvasOrImage(src: string, onLoad?: () => void): CanvasImageSource | null {
  if (!src) return null;
  const existingImg = imageCache.get(src);
  if (existingImg && existingImg.complete && existingImg.naturalWidth > 0) {
    return existingImg;
  }
  const cachedCanvas = canvasDataUrlCache.get(src);
  if (cachedCanvas) {
    return cachedCanvas;
  }
  return getCachedImage(src, onLoad);
}

export function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  if (!src) return null;
  const existing = imageCache.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return existing;
  }
  const startedAt = pendingLoads.get(src);
  const now = Date.now();
  // Recover automatically if a previous load stalled across mobile app backgrounding
  if (!startedAt || now - startedAt > 12000) {
    pendingLoads.set(src, now);
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      imageCache.set(src, img);
      pendingLoads.delete(src);
      onLoad?.();
    };
    img.onerror = () => {
      pendingLoads.delete(src);
    };
    img.src = src;
  }
  return null;
}

function collectDocumentAssets(doc: DesignDocument): { urls: string[]; fonts: string[] } {
  const urls: string[] = [];
  const fonts: string[] = [];
  const collectPaintTextureUrl = (paint: AnyPaint | null | undefined) => {
    if (paint && typeof paint === 'object' && paint.type === 'texture' && paint.texture.srcDataUrl) {
      urls.push(paint.texture.srcDataUrl);
    }
  };
  collectPaintTextureUrl(doc.background);

  const l_outline = (layer: LayerItem) => layer.outline?.color;
  const collectAssets = (layers: LayerItem[]) => {
    for (const layer of layers) {
      if (!layer.visible) continue;
      if (layer.outline) collectPaintTextureUrl(l_outline(layer));
      if (layer.layerMask?.enabled && layer.layerMask.dataUrl) {
        urls.push(layer.layerMask.dataUrl);
      }
      if (layer.type === 'image') urls.push(layer.srcDataUrl);
      else if (layer.type === 'raster') urls.push(layer.srcDataUrl);
      else if (layer.type === 'video') {
        if (layer.posterDataUrl) urls.push(layer.posterDataUrl);
      } else if (layer.type === 'svg') {
        urls.push(svgMarkupToDataUrl(layer.svgMarkup, true));
        Object.values(layer.paintMap || {}).forEach(collectPaintTextureUrl);
        collectPaintTextureUrl(layer.monochromePaint);
      } else if (layer.type === 'text') {
        fonts.push(layer.fontFamily);
        collectPaintTextureUrl(layer.fill);
        collectPaintTextureUrl(layer.backgroundColor);
        collectPaintTextureUrl(layer.strokeColor);
        if (layer.textEffect) collectPaintTextureUrl(layer.textEffect.accentColor);
      } else if (layer.type === 'shape') {
        collectPaintTextureUrl(layer.fill);
        collectPaintTextureUrl(layer.strokeColor);
      } else if (layer.type === 'chart') {
        fonts.push(layer.fontFamily);
        collectPaintTextureUrl(layer.backgroundColor);
      } else if (layer.type === 'frame') {
        collectPaintTextureUrl(layer.backgroundColor);
        for (const cell of layer.cells) {
          if (cell.srcDataUrl) urls.push(cell.srcDataUrl);
        }
      } else if (layer.type === 'group') collectAssets(layer.children);
    }
  };
  collectAssets(doc.layers);

  return {
    urls: Array.from(new Set(urls.filter(Boolean))),
    fonts: Array.from(new Set(fonts.filter(Boolean))),
  };
}

function loadFreshImage(url: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 8000);
    img.onload = () => {
      const finalize = () => {
        window.clearTimeout(timer);
        if (img.naturalWidth > 0) {
          imageCache.set(url, img);
        }
        finish();
      };
      if (typeof img.decode === 'function') {
        img.decode().then(finalize).catch(finalize);
      } else {
        finalize();
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish();
    };
    img.src = url;
  });
}

export async function ensureAllDocumentImagesLoaded(
  doc: DesignDocument,
  forceRefresh = false
): Promise<void> {
  const { urls: uniqueUrls, fonts: uniqueFonts } = collectDocumentAssets(doc);

  await Promise.all([
    ensureDocumentVideosLoaded(doc),
    ...uniqueFonts.map((f) => ensureOpenSourceFontLoaded(f)),
    ...uniqueUrls.map((url) => {
      const cached = imageCache.get(url);
      if (!forceRefresh && cached && cached.complete && cached.naturalWidth > 0) {
        return Promise.resolve();
      }
      return loadFreshImage(url);
    }),
  ]);
}

/**
 * Seamlessly re-decodes cached bitmaps after mobile/WebView backgrounding WITHOUT
 * clearing imageCache first (preventing any blank frame or flash). Stale offscreen
 * sticker/brush/mask caches are refreshed only once every image finishes decoding.
 */
export async function softRefreshDocumentImages(doc: DesignDocument): Promise<void> {
  const { urls: uniqueUrls, fonts: uniqueFonts } = collectDocumentAssets(doc);

  await Promise.all([
    refreshCachedVideosAfterResume(doc),
    ...uniqueFonts.map((f) => ensureOpenSourceFontLoaded(f)),
    ...uniqueUrls.map(async (url) => {
      const cached = imageCache.get(url);
      if (cached && cached.complete && cached.naturalWidth > 0) {
        if (typeof cached.decode === 'function') {
          try {
            await cached.decode();
            return;
          } catch {
            // Decoded bitmap backing was evicted while hidden — reload offscreen seamlessly
          }
        } else {
          return;
        }
      }
      await loadFreshImage(url);
    }),
  ]);

  pendingLoads.clear();
  stickerCache.clear();
  brushLayerCache.clear();
  maskCanvasCache.clear();
}

export function applyMaskPath(
  ctx: CanvasRenderingContext2D,
  mask: LayerMask,
  w: number,
  h: number,
  customRadius = 0
): void {
  if (mask === 'none' && customRadius <= 0) return;

  ctx.beginPath();
  if (mask === 'circle') {
    ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (mask === 'pill') {
    const r = Math.min(w, h) / 2;
    ctx.roundRect(0, 0, w, h, r);
  } else if (mask === 'rounded') {
    ctx.roundRect(0, 0, w, h, Math.min(w, h) * 0.14);
  } else if (mask === 'diamond') {
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w, h / 2);
    ctx.lineTo(w / 2, h);
    ctx.lineTo(0, h / 2);
    ctx.closePath();
  } else if (mask === 'star') {
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w, h) / 2;
    const innerR = outerR * 0.44;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (mask === 'arch') {
    const r = w / 2;
    ctx.moveTo(0, h);
    ctx.lineTo(0, r);
    ctx.arc(w / 2, r, r, Math.PI, 0, false);
    ctx.lineTo(w, h);
    ctx.closePath();
  } else if (customRadius > 0) {
    ctx.roundRect(0, 0, w, h, Math.min(customRadius, w / 2, h / 2));
  }
  ctx.clip();
}

export function drawShapePath(ctx: CanvasRenderingContext2D, layer: ShapeLayer): void {
  const { width: w, height: h, shapeKind, cornerRadius } = layer;
  ctx.beginPath();

  switch (shapeKind) {
    case 'rect':
      ctx.roundRect(0, 0, w, h, Math.min(cornerRadius, w / 2, h / 2));
      break;
    case 'circle':
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      break;
    case 'diamond':
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w / 2, h);
      ctx.lineTo(0, h / 2);
      ctx.closePath();
      break;
    case 'hexagon': {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const px = w / 2 + (w / 2) * Math.cos(a);
        const py = h / 2 + (h / 2) * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'star': {
      const cx = w / 2;
      const cy = h / 2;
      const outerX = w / 2;
      const outerY = h / 2;
      const innerX = outerX * 0.42;
      const innerY = outerY * 0.42;
      for (let i = 0; i < 10; i++) {
        const rx = i % 2 === 0 ? outerX : innerX;
        const ry = i % 2 === 0 ? outerY : innerY;
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const px = cx + Math.cos(angle) * rx;
        const py = cy + Math.sin(angle) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'arrow': {
      const shaftH = h * 0.42;
      const topY = (h - shaftH) / 2;
      const headX = w * 0.62;
      ctx.moveTo(0, topY);
      ctx.lineTo(headX, topY);
      ctx.lineTo(headX, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(headX, h);
      ctx.lineTo(headX, topY + shaftH);
      ctx.lineTo(0, topY + shaftH);
      ctx.closePath();
      break;
    }
    case 'badge': {
      ctx.roundRect(0, 0, w, h, Math.min(w, h) / 2);
      break;
    }
    case 'blob': {
      ctx.moveTo(w * 0.82, h * 0.56);
      ctx.bezierCurveTo(w * 0.77, h * 0.86, w * 0.52, h * 0.99, w * 0.28, h * 0.91);
      ctx.bezierCurveTo(w * 0.04, h * 0.82, -w * 0.04, h * 0.49, w * 0.09, h * 0.24);
      ctx.bezierCurveTo(w * 0.22, -w * 0.02, w * 0.57, w * 0.02, w * 0.78, h * 0.17);
      ctx.bezierCurveTo(w * 0.99, h * 0.32, w * 0.87, h * 0.26, w * 0.82, h * 0.56);
      ctx.closePath();
      break;
    }
    case 'line': {
      ctx.roundRect(0, h / 2 - Math.max(2, h * 0.1), w, Math.max(4, h * 0.2), 4);
      break;
    }
  }
}

function measureTextLineWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
): number {
  if (!text) return 0;
  if (!letterSpacing) return ctx.measureText(text).width;
  let total = 0;
  let count = 0;
  for (const ch of text) {
    total += ctx.measureText(ch).width;
    count++;
  }
  return total + Math.max(0, count - 1) * letterSpacing;
}

export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (measureTextLineWidth(ctx, test, letterSpacing) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawStyledGlyphRun(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  text: string,
  x: number,
  y: number,
  fillStyle: string | CanvasGradient | CanvasPattern,
  onAsyncImageLoad?: () => void,
  isLetterByLetter = true
): void {
  const fx = layer.textEffect;
  const fxKind = fx?.kind ?? 'none';
  const offset = fx?.offset ?? 6;
  const intensity = fx?.intensity ?? 60;
  const accentPaint = fx?.accentColor || '#38BDF8';
  const accentStyle = createCanvasFillStyle(
    ctx,
    accentPaint,
    0,
    0,
    layer.width,
    layer.height,
    onAsyncImageLoad
  );
  const strokeStyleVal = createCanvasFillStyle(
    ctx,
    layer.strokeColor,
    0,
    0,
    layer.width,
    layer.height,
    onAsyncImageLoad
  );
  const mult = Math.max(0.25, intensity / 75);

  const emitPass = (
    dx: number,
    dy: number,
    passFill: string | CanvasGradient | CanvasPattern | null,
    passStroke: string | CanvasGradient | CanvasPattern | null,
    passStrokeWidth: number,
    alphaMult = 1
  ) => {
    ctx.save();
    if (alphaMult < 1) ctx.globalAlpha *= alphaMult;
    if (passFill) ctx.fillStyle = passFill;
    if (passStroke && passStrokeWidth > 0) {
      ctx.strokeStyle = passStroke;
      ctx.lineWidth = passStrokeWidth;
      ctx.lineJoin = 'round';
    }
    if (isLetterByLetter && layer.letterSpacing !== 0) {
      let cursor = x + dx;
      for (const ch of text) {
        if (passStroke && passStrokeWidth > 0) ctx.strokeText(ch, cursor, y + dy);
        if (passFill) ctx.fillText(ch, cursor, y + dy);
        cursor += ctx.measureText(ch).width + layer.letterSpacing;
      }
    } else {
      if (passStroke && passStrokeWidth > 0) ctx.strokeText(text, x + dx, y + dy);
      if (passFill) ctx.fillText(text, x + dx, y + dy);
    }
    ctx.restore();
  };

  if (fxKind === 'echo') {
    emitPass(offset * 2, offset * 2, accentStyle || fillStyle, null, 0, 0.22 * mult);
    emitPass(offset, offset, accentStyle || fillStyle, null, 0, 0.48 * mult);
  } else if (fxKind === 'splice') {
    emitPass(offset, offset, accentStyle, null, 0, 0.92);
    const hollowWidth = Math.max(1.8, layer.fontSize * 0.042);
    emitPass(0, 0, null, typeof fillStyle === 'string' ? fillStyle : strokeStyleVal, hollowWidth, 1);
    return;
  } else if (fxKind === 'glitch') {
    emitPass(-offset * 0.85, 0, '#06B6D4', null, 0, 0.85);
    emitPass(offset * 0.85, offset * 0.25, '#EC4899', null, 0, 0.85);
  } else if (fxKind === 'neon') {
    ctx.save();
    ctx.shadowColor = paintFillFallbackColor(accentPaint, typeof fillStyle === 'string' ? fillStyle : '#38BDF8');
    ctx.shadowBlur = 12 + intensity * 0.38;
    emitPass(0, 0, fillStyle, null, 0, 1);
    emitPass(0, 0, fillStyle, '#FFFFFF', Math.max(1, layer.fontSize * 0.02), 0.75);
    ctx.restore();
    return;
  } else if (fxKind === 'hollow') {
    const strokeW = Math.max(1.5, layer.strokeWidth || layer.fontSize * (0.03 + intensity * 0.0005));
    const strokeCol = layer.strokeWidth > 0 ? strokeStyleVal : fillStyle;
    emitPass(0, 0, null, strokeCol, strokeW, 1);
    return;
  }

  // Standard / Lift front pass
  ctx.save();
  if (fxKind === 'lift') {
    ctx.shadowColor = `rgba(15, 23, 42, ${(0.22 + intensity * 0.0045).toFixed(2)})`;
    ctx.shadowBlur = 10 + intensity * 0.28;
    ctx.shadowOffsetY = 4 + offset * 0.45;
  } else if (layer.shadowBlur > 0) {
    ctx.shadowColor = layer.shadowColor;
    ctx.shadowBlur = layer.shadowBlur;
    ctx.shadowOffsetY = Math.round(layer.shadowBlur * 0.25);
  }
  emitPass(0, 0, fillStyle, strokeStyleVal, layer.strokeWidth, 1);
  ctx.restore();
}

function drawCurvedText(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  rawText: string,
  fillStyle: string | CanvasGradient | CanvasPattern,
  onAsyncImageLoad?: () => void
): void {
  const text = rawText.replace(/\n+/g, ' ');
  if (!text) return;

  const curveDeg = layer.curveAngle ?? 0;
  const startOffsetDeg = layer.curveStartAngle ?? 0;
  const cx = layer.width / 2;
  const cy = layer.height / 2;
  const radius = Math.max(24, Math.min(layer.width, layer.height) / 2 - layer.fontSize * 0.72);

  const chars = Array.from(text);
  const charWidths = chars.map((ch) => ctx.measureText(ch).width + (layer.letterSpacing || 0));
  const totalTextWidth = Math.max(
    1,
    charWidths.reduce((a, b) => a + b, 0) - (layer.letterSpacing || 0)
  );

  const absCurveRad = (Math.abs(curveDeg) * Math.PI) / 180;
  const naturalArc = totalTextWidth / radius;
  const arcSpan = Math.abs(curveDeg) >= 350 ? Math.max(naturalArc, absCurveRad * 0.92) : absCurveRad;
  const isBottom = curveDeg < 0;

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const baseCenterAngle =
    (isBottom ? Math.PI / 2 : -Math.PI / 2) + (startOffsetDeg * Math.PI) / 180;
  let running = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = charWidths[i];
    const frac = (running + cw / 2) / Math.max(1, totalTextWidth) - 0.5;
    running += cw;

    const angle = isBottom
      ? baseCenterAngle - frac * arcSpan
      : baseCenterAngle + frac * arcSpan;

    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(isBottom ? angle - Math.PI / 2 : angle + Math.PI / 2);
    drawStyledGlyphRun(ctx, layer, ch, 0, 0, fillStyle, onAsyncImageLoad, false);
    ctx.restore();
  }
  ctx.restore();
}

let measureTextCtx: CanvasRenderingContext2D | null = null;

function getMeasureTextCtx(): CanvasRenderingContext2D | null {
  if (measureTextCtx) return measureTextCtx;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 4;
  measureTextCtx = c.getContext('2d');
  return measureTextCtx;
}

function computeTextBlockMetrics(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  lines: string[]
): { ascent: number; descent: number; linePx: number; contentH: number } {
  const linePx = layer.fontSize * layer.lineHeight;
  ctx.textBaseline = 'alphabetic';
  const refM = ctx.measureText('Hg');
  const firstLine = lines[0] ?? '';
  const lastLine = lines[lines.length - 1] ?? '';
  const firstM = firstLine ? ctx.measureText(firstLine) : refM;
  const lastM = lastLine ? ctx.measureText(lastLine) : refM;

  const ascent = Math.max(
    layer.fontSize * 0.72,
    refM.actualBoundingBoxAscent || 0,
    firstM.actualBoundingBoxAscent || 0
  );
  const rawDescent = Math.max(
    layer.fontSize * 0.14,
    lastLine ? lastM.actualBoundingBoxDescent || 0 : refM.actualBoundingBoxDescent || 0
  );
  const descent = layer.underline ? Math.max(layer.fontSize * 0.18, rawDescent) : rawDescent;
  const contentH = Math.max(
    24,
    Math.ceil(ascent + Math.max(0, lines.length - 1) * linePx + descent)
  );
  return { ascent, descent, linePx, contentH };
}

export function measureTextLayerHeight(layer: TextLayer): number {
  if ((layer.curveAngle ?? 0) !== 0) return layer.height;
  const hasBg = !isTransparentPaint(layer.backgroundColor);
  const pad = hasBg ? layer.backgroundPadding : 0;
  const linePx = layer.fontSize * layer.lineHeight;
  const singleLineH = Math.ceil(layer.fontSize * 1.04);
  const ctx = getMeasureTextCtx();
  if (!ctx) {
    return Math.max(24, singleLineH + pad * 2);
  }
  const rawText = layer.uppercase ? layer.content.toUpperCase() : layer.content;
  ctx.font = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  const innerW = Math.max(40, layer.width - pad * 2);
  const lines = wrapTextLines(ctx, rawText, innerW, layer.letterSpacing);
  const { contentH } = computeTextBlockMetrics(ctx, layer, lines);
  return Math.max(24, contentH + pad * 2);
}

export function fitTextLayerHeight(layer: TextLayer): TextLayer {
  if ((layer.curveAngle ?? 0) !== 0) return layer;
  const nextH = measureTextLayerHeight(layer);
  if (nextH === layer.height) return layer;
  if (Math.abs(layer.rotation % 360) < 0.01) {
    return { ...layer, height: nextH };
  }
  const dh = nextH - layer.height;
  const rad = (layer.rotation * Math.PI) / 180;
  return {
    ...layer,
    x: Math.round(layer.x - (dh / 2) * Math.sin(rad)),
    y: Math.round(layer.y + (dh / 2) * (Math.cos(rad) - 1)),
    height: nextH,
  };
}

export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  onAsyncImageLoad?: () => void
): void {
  const rawText = layer.uppercase ? layer.content.toUpperCase() : layer.content;
  const fontSpec = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.font = fontSpec;
  ctx.textAlign = 'left';

  const hasBg = !isTransparentPaint(layer.backgroundColor);
  const pad = hasBg ? layer.backgroundPadding : 0;
  const fillStyle = createCanvasFillStyle(ctx, layer.fill, 0, 0, layer.width, layer.height, onAsyncImageLoad);

  if ((layer.curveAngle ?? 0) !== 0) {
    drawCurvedText(ctx, layer, rawText, fillStyle, onAsyncImageLoad);
    return;
  }

  const innerW = Math.max(40, layer.width - pad * 2);
  const lines = wrapTextLines(ctx, rawText, innerW, layer.letterSpacing);
  const { ascent, linePx, contentH: innerH } = computeTextBlockMetrics(ctx, layer, lines);
  const contentH = innerH + pad * 2;
  const blockH = Math.max(layer.height, contentH);

  if (hasBg) {
    ctx.save();
    ctx.fillStyle = createCanvasFillStyle(
      ctx,
      toPaintFill(layer.backgroundColor),
      0,
      0,
      layer.width,
      blockH,
      onAsyncImageLoad
    );
    ctx.beginPath();
    ctx.roundRect(0, 0, layer.width, blockH, 14);
    ctx.fill();
    ctx.restore();
  }

  ctx.textBaseline = 'alphabetic';
  lines.forEach((line, idx) => {
    const baselineY = pad + ascent + idx * linePx;
    const totalW = measureTextLineWidth(ctx, line, layer.letterSpacing || 0);
    let x = pad;
    if (layer.textAlign === 'center') x = (layer.width - totalW) / 2;
    if (layer.textAlign === 'right') x = layer.width - pad - totalW;

    drawStyledGlyphRun(ctx, layer, line, x, baselineY, fillStyle, onAsyncImageLoad, true);

    if (layer.underline && line.length > 0) {
      const uy = baselineY + Math.max(2, layer.fontSize * 0.08);
      ctx.save();
      ctx.fillStyle = fillStyle;
      ctx.fillRect(x, uy, totalW, Math.max(2, layer.fontSize * 0.06));
      ctx.restore();
    }
  });
}

function interpolateStrokePoints(points: Array<{ x: number; y: number }>, stepDist: number) {
  if (points.length <= 1) return points;
  const out: Array<{ x: number; y: number }> = [points[0]];
  let accum = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist < 0.01) continue;
    let d = stepDist - accum;
    while (d <= dist) {
      const t = d / dist;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      d += stepDist;
    }
    accum = dist - (d - stepDist);
  }
  return out;
}

function seededHash(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const BUILTIN_BRUSH_CONFIGS: Record<
  Exclude<BrushKind, 'custom' | 'eraser'>,
  CustomBrushConfig
> = {
  pen: {
    tipShape: 'round',
    spacing: 0.14,
    scatter: 0,
    nibAngle: 0,
    hardness: 95,
    dashGap: 0,
    flow: 1,
    density: 1,
    taper: 18,
    sizeJitter: 0,
    softness: 4,
    followStrokeAngle: false,
  },
  marker: {
    tipShape: 'chisel',
    spacing: 0.12,
    scatter: 0,
    nibAngle: 25,
    hardness: 88,
    dashGap: 0,
    flow: 0.9,
    density: 1,
    taper: 0,
    sizeJitter: 0,
    softness: 8,
    followStrokeAngle: false,
  },
  highlighter: {
    tipShape: 'chisel',
    spacing: 0.12,
    scatter: 0,
    nibAngle: 15,
    hardness: 85,
    dashGap: 0,
    flow: 0.42,
    density: 1,
    taper: 0,
    sizeJitter: 0,
    softness: 10,
    followStrokeAngle: false,
  },
  calligraphy: {
    tipShape: 'chisel',
    spacing: 0.08,
    scatter: 0,
    nibAngle: -45,
    hardness: 96,
    dashGap: 0,
    flow: 1,
    density: 1,
    taper: 28,
    sizeJitter: 0,
    softness: 2,
    followStrokeAngle: false,
  },
  airbrush: {
    tipShape: 'airbrush',
    spacing: 0.14,
    scatter: 4,
    nibAngle: 0,
    hardness: 12,
    dashGap: 0,
    flow: 0.28,
    density: 6,
    taper: 10,
    sizeJitter: 20,
    softness: 92,
    followStrokeAngle: false,
  },
  charcoal: {
    tipShape: 'charcoal',
    spacing: 0.22,
    scatter: 5,
    nibAngle: 0,
    hardness: 45,
    dashGap: 0,
    flow: 0.72,
    density: 10,
    taper: 12,
    sizeJitter: 35,
    softness: 25,
    followStrokeAngle: true,
  },
  neon: {
    tipShape: 'glow',
    spacing: 0.14,
    scatter: 0,
    nibAngle: 0,
    hardness: 30,
    dashGap: 0,
    flow: 0.95,
    density: 1,
    taper: 0,
    sizeJitter: 0,
    softness: 75,
    followStrokeAngle: false,
  },
  dashed: {
    tipShape: 'round',
    spacing: 0.25,
    scatter: 0,
    nibAngle: 0,
    hardness: 95,
    dashGap: 14,
    flow: 1,
    density: 1,
    taper: 0,
    sizeJitter: 0,
    softness: 2,
    followStrokeAngle: true,
  },
  dotted: {
    tipShape: 'dots',
    spacing: 1.45,
    scatter: 0,
    nibAngle: 0,
    hardness: 96,
    dashGap: 0,
    flow: 1,
    density: 1,
    taper: 0,
    sizeJitter: 0,
    softness: 4,
    followStrokeAngle: false,
  },
};

function renderCustomOrRefinedBrush(
  ctx: CanvasRenderingContext2D,
  stroke: BrushStroke,
  cfg: CustomBrushConfig
): void {
  const step = Math.max(1.5, stroke.size * Math.max(0.06, cfg.spacing || 0.2));
  const sampled = interpolateStrokePoints(stroke.points, step);
  const flow = Math.max(0.05, Math.min(1, cfg.flow ?? 1));
  const density = Math.max(1, Math.min(24, Math.round(cfg.density ?? 8)));
  const taperRatio = Math.max(0, Math.min(1, (cfg.taper ?? 0) / 100));
  const jitterRatio = Math.max(0, Math.min(1, (cfg.sizeJitter ?? 0) / 100));
  const softnessRatio = Math.max(0, Math.min(1, (cfg.softness ?? (100 - cfg.hardness)) / 100));

  const taperFactorAt = (idx: number, total: number) => {
    if (taperRatio <= 0.01 || total <= 2) return 1;
    const t = idx / Math.max(1, total - 1);
    const edge = Math.min(t, 1 - t) * 3.2;
    return 1 - taperRatio * (1 - Math.min(1, edge));
  };

  if (cfg.tipShape === 'glow') {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = stroke.size * (0.4 + softnessRatio * 1.1);
    ctx.lineWidth = stroke.size;
    ctx.globalAlpha = stroke.opacity * flow;
    if (cfg.dashGap > 0) ctx.setLineDash([stroke.size * 1.6, cfg.dashGap]);
    if (stroke.points.length === 1) {
      ctx.beginPath();
      ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, stroke.size * 0.34);
    ctx.stroke();
    return;
  }

  if (cfg.tipShape === 'chisel' || cfg.tipShape === 'ribbon') {
    const baseNibRad = (cfg.nibAngle * Math.PI) / 180;
    ctx.globalAlpha = stroke.opacity * flow;
    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      const half = stroke.size * 0.55;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(baseNibRad);
      ctx.fillRect(-half, -Math.max(1.5, stroke.size * 0.14), half * 2, Math.max(3, stroke.size * 0.28));
      ctx.restore();
      return;
    }
    const pts = cfg.tipShape === 'ribbon' ? interpolateStrokePoints(stroke.points, Math.max(2, stroke.size * 0.15)) : stroke.points;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const segAngle = cfg.followStrokeAngle ? Math.atan2(p1.y - p0.y, p1.x - p0.x) + baseNibRad : baseNibRad;
      const tFactor = taperFactorAt(i, pts.length);
      const half = stroke.size * 0.55 * tFactor;
      const dx = Math.cos(segAngle) * half;
      const dy = Math.sin(segAngle) * half;
      ctx.beginPath();
      ctx.moveTo(p0.x - dx, p0.y - dy);
      ctx.lineTo(p0.x + dx, p0.y + dy);
      ctx.lineTo(p1.x + dx, p1.y + dy);
      ctx.lineTo(p1.x - dx, p1.y - dy);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  sampled.forEach((pt, idx) => {
    const prev = sampled[Math.max(0, idx - 1)];
    const segAngle =
      cfg.followStrokeAngle && idx > 0
        ? Math.atan2(pt.y - prev.y, pt.x - prev.x)
        : (cfg.nibAngle * Math.PI) / 180;

    const jitterX = cfg.scatter > 0 ? (seededHash(idx * 3 + 1) - 0.5) * cfg.scatter * 2 : 0;
    const jitterY = cfg.scatter > 0 ? (seededHash(idx * 3 + 2) - 0.5) * cfg.scatter * 2 : 0;
    const cx = pt.x + jitterX;
    const cy = pt.y + jitterY;
    const sizeMult =
      taperFactorAt(idx, sampled.length) *
      (1 - jitterRatio * 0.65 * seededHash(idx * 11 + 5));
    const dabSize = Math.max(1.5, stroke.size * sizeMult);

    if (cfg.tipShape === 'airbrush' || cfg.tipShape === 'spray') {
      const radius = dabSize * (0.55 + softnessRatio * 0.55);
      const innerStop = Math.max(0.02, 0.55 - softnessRatio * 0.52);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, stroke.color);
      grad.addColorStop(innerStop, stroke.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha = stroke.opacity * flow * 0.42;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle micro-mist dots around airbrush cone when density > 2
      if (density > 2) {
        const mistCount = Math.min(10, Math.ceil(density * 0.6));
        ctx.fillStyle = stroke.color;
        for (let m = 0; m < mistCount; m++) {
          const ang = seededHash(idx * 41 + m) * Math.PI * 2;
          const dist = Math.pow(seededHash(idx * 47 + m), 0.7) * radius * 1.05;
          const r = Math.max(0.7, dabSize * 0.06 * seededHash(idx * 53 + m));
          ctx.globalAlpha = stroke.opacity * flow * 0.35;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (cfg.tipShape === 'bristle') {
      const bristles = Math.max(3, density);
      for (let b = 0; b < bristles; b++) {
        const spread = ((b / Math.max(1, bristles - 1)) - 0.5) * dabSize * 0.9;
        const bx = cx - Math.sin(segAngle) * spread + (seededHash(idx * 13 + b) - 0.5) * 2;
        const by = cy + Math.cos(segAngle) * spread + (seededHash(idx * 19 + b) - 0.5) * 2;
        const r = Math.max(0.9, (dabSize / bristles) * 0.78 * (0.65 + seededHash(idx * 29 + b) * 0.6));
        ctx.globalAlpha = stroke.opacity * flow * (0.4 + 0.55 * seededHash(idx * 7 + b));
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cfg.tipShape === 'splatter') {
      const drops = Math.max(2, Math.ceil(density * 0.55));
      for (let d = 0; d < drops; d++) {
        const ang = seededHash(idx * 31 + d) * Math.PI * 2;
        const dist = seededHash(idx * 37 + d) * (dabSize * 0.95 + cfg.scatter);
        const r = Math.max(1, dabSize * 0.24 * seededHash(idx * 43 + d));
        ctx.globalAlpha = stroke.opacity * flow * (0.5 + 0.5 * seededHash(idx + d));
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cfg.tipShape === 'charcoal') {
      const grains = Math.max(4, density);
      for (let g = 0; g < grains; g++) {
        const ox = (seededHash(idx * 17 + g) - 0.5) * dabSize;
        const oy = (seededHash(idx * 23 + g) - 0.5) * dabSize;
        const r = Math.max(0.9, dabSize * 0.16 * (0.35 + seededHash(idx * 31 + g)));
        ctx.globalAlpha = stroke.opacity * flow * (0.22 + 0.55 * seededHash(idx + g));
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cfg.tipShape === 'square') {
      const s = dabSize * 0.85;
      ctx.save();
      ctx.globalAlpha = stroke.opacity * flow;
      ctx.translate(cx, cy);
      ctx.rotate(segAngle);
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = stroke.opacity * flow;
      if (softnessRatio > 0.2 || cfg.hardness < 85) {
        const blurFactor = Math.max(softnessRatio, (100 - cfg.hardness) / 100);
        ctx.shadowColor = stroke.color;
        ctx.shadowBlur = blurFactor * (dabSize * 0.55);
      }
      ctx.beginPath();
      ctx.arc(cx, cy, dabSize / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

export function renderBrushStroke(ctx: CanvasRenderingContext2D, stroke: BrushStroke): void {
  if (stroke.points.length === 0) return;
  ctx.save();

  if (stroke.brushKind === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = stroke.opacity;
  } else if (stroke.brushKind === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = Math.min(0.45, stroke.opacity);
  } else {
    ctx.globalAlpha = stroke.opacity;
  }

  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = stroke.brushKind === 'calligraphy' ? 'butt' : 'round';
  ctx.lineJoin = 'round';

  if (stroke.brushKind === 'custom' && stroke.customConfig) {
    renderCustomOrRefinedBrush(ctx, stroke, stroke.customConfig);
    ctx.restore();
    return;
  }

  if (stroke.brushKind === 'airbrush') {
    renderCustomOrRefinedBrush(ctx, stroke, BUILTIN_BRUSH_CONFIGS.airbrush);
    ctx.restore();
    return;
  }

  if (stroke.brushKind === 'charcoal') {
    const sampled = interpolateStrokePoints(stroke.points, Math.max(2, stroke.size * 0.22));
    sampled.forEach((pt, idx) => {
      for (let g = 0; g < 9; g++) {
        const ox = (seededHash(idx * 13 + g) - 0.5) * stroke.size;
        const oy = (seededHash(idx * 19 + g) - 0.5) * stroke.size;
        const r = Math.max(1, stroke.size * 0.16 * (0.4 + seededHash(idx * 7 + g)));
        ctx.globalAlpha = stroke.opacity * (0.2 + 0.45 * seededHash(idx + g));
        ctx.beginPath();
        ctx.arc(pt.x + ox, pt.y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
    return;
  }

  if (stroke.brushKind === 'dotted') {
    const sampled = interpolateStrokePoints(stroke.points, Math.max(6, stroke.size * 1.45));
    sampled.forEach((pt) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
    return;
  }

  if (stroke.brushKind === 'calligraphy') {
    const nibAngle = -Math.PI / 4;
    const half = stroke.size * 0.55;
    const dx = Math.cos(nibAngle) * half;
    const dy = Math.sin(nibAngle) * half;
    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(nibAngle);
      ctx.fillRect(-half, -Math.max(1.5, stroke.size * 0.14), half * 2, Math.max(3, stroke.size * 0.28));
      ctx.restore();
      ctx.restore();
      return;
    }
    for (let i = 1; i < stroke.points.length; i++) {
      const p0 = stroke.points[i - 1];
      const p1 = stroke.points[i];
      ctx.beginPath();
      ctx.moveTo(p0.x - dx, p0.y - dy);
      ctx.lineTo(p0.x + dx, p0.y + dy);
      ctx.lineTo(p1.x + dx, p1.y + dy);
      ctx.lineTo(p1.x - dx, p1.y - dy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (stroke.brushKind === 'neon') {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = stroke.size * 1.3;
  }
  if (stroke.brushKind === 'dashed') {
    ctx.setLineDash([stroke.size * 2.2, stroke.size * 1.5]);
  }

  ctx.lineWidth = stroke.size;
  if (stroke.points.length === 1) {
    const p = stroke.points[0];
    ctx.beginPath();
    ctx.arc(p.x, p.y, stroke.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
  for (let i = 1; i < stroke.points.length - 1; i++) {
    const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
    const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
    ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
  }
  const last = stroke.points[stroke.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  if (stroke.brushKind === 'neon') {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, stroke.size * 0.36);
    ctx.stroke();
  }

  ctx.restore();
}

function drawWithTint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  filters: ImageFilters,
  drawSource: (targetCtx: CanvasRenderingContext2D) => void
): void {
  if (filters.tintStrength <= 0) {
    drawSource(ctx);
    return;
  }
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const octx = off.getContext('2d');
  if (!octx) {
    drawSource(ctx);
    return;
  }
  octx.filter = buildCssFilterString(filters);
  drawSource(octx);
  octx.filter = 'none';
  octx.globalCompositeOperation = 'source-atop';
  octx.globalAlpha = filters.tintStrength / 100;
  octx.fillStyle = filters.tintColor;
  octx.fillRect(0, 0, off.width, off.height);
  ctx.drawImage(off, 0, 0, w, h);
}

export function getStickerOutlinedCanvas(
  cacheKey: string,
  w: number,
  h: number,
  outlineWidth: number,
  outlineColor: AnyPaint,
  drawContent: (targetCtx: CanvasRenderingContext2D) => void,
  onAsyncImageLoad?: () => void
): HTMLCanvasElement {
  const colorKey = typeof outlineColor === 'string' ? outlineColor : JSON.stringify(outlineColor);
  const fullKey = `${cacheKey}|${Math.round(w)}x${Math.round(h)}|${outlineWidth}|${colorKey}`;
  const cached = stickerCache.get(fullKey);
  if (cached) return cached;

  const pad = Math.max(2, Math.ceil(outlineWidth));
  const cw = Math.max(1, Math.round(w) + pad * 2);
  const ch = Math.max(1, Math.round(h) + pad * 2);

  // Render original content centered in padded canvas
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = cw;
  srcCanvas.height = ch;
  const sctx = srcCanvas.getContext('2d');
  if (sctx) {
    sctx.save();
    sctx.translate(pad, pad);
    drawContent(sctx);
    sctx.restore();
  }

  // Build tinted solid/gradient/texture silhouette canvas
  const silCanvas = document.createElement('canvas');
  silCanvas.width = cw;
  silCanvas.height = ch;
  const lctx = silCanvas.getContext('2d');
  if (lctx) {
    lctx.drawImage(srcCanvas, 0, 0);
    lctx.globalCompositeOperation = 'source-in';
    lctx.fillStyle = createCanvasFillStyle(lctx, outlineColor, 0, 0, cw, ch, onAsyncImageLoad);
    lctx.fillRect(0, 0, cw, ch);
  }

  // Stamp dilated silhouette in radial rings + crisp source on top
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  const octx = outCanvas.getContext('2d');
  if (octx) {
    const steps = outlineWidth > 10 ? 24 : 16;
    const rings = outlineWidth > 8 ? [outlineWidth * 0.55, outlineWidth] : [outlineWidth];
    for (const r of rings) {
      for (let i = 0; i < steps; i++) {
        const angle = (Math.PI * 2 * i) / steps;
        octx.drawImage(silCanvas, Math.cos(angle) * r, Math.sin(angle) * r);
      }
    }
    octx.drawImage(srcCanvas, 0, 0);
  }

  if (stickerCache.size >= MAX_STICKER_CACHE) {
    const oldest = stickerCache.keys().next().value;
    if (oldest) stickerCache.delete(oldest);
  }
  stickerCache.set(fullKey, outCanvas);
  return outCanvas;
}

export function clearStickerCache(): void {
  stickerCache.clear();
  brushLayerCache.clear();
  maskCanvasCache.clear();
}

function drawBrushLayer(ctx: CanvasRenderingContext2D, layer: BrushLayer): void {
  const bw = Math.max(1, Math.round(layer.width));
  const bh = Math.max(1, Math.round(layer.height));
  let strokeSig = `${layer.strokes.length}`;
  for (let i = 0; i < layer.strokes.length; i++) {
    const s = layer.strokes[i];
    strokeSig += `|${s.id}:${s.points.length}:${s.color}:${s.size}:${s.opacity}:${s.brushKind}`;
  }
  const cacheKey = `${layer.id}|${bw}x${bh}|${strokeSig}|${filterCacheKey(layer.filters)}`;
  let off = brushLayerCache.get(cacheKey);
  if (!off) {
    off = document.createElement('canvas');
    off.width = bw;
    off.height = bh;
    const octx = off.getContext('2d');
    if (!octx) return;
    for (const stroke of layer.strokes) {
      renderBrushStroke(octx, stroke);
    }
    if (brushLayerCache.size >= MAX_BRUSH_CACHE) {
      const oldest = brushLayerCache.keys().next().value;
      if (oldest) brushLayerCache.delete(oldest);
    }
    brushLayerCache.set(cacheKey, off);
  }

  ctx.save();
  ctx.filter = buildCssFilterString(layer.filters);
  ctx.drawImage(off, 0, 0, layer.width, layer.height);
  ctx.restore();
}

export function traceFrameCellPath(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  shape: FrameCell['shape'],
  cornerRadius: number
): void {
  const { x, y, w, h } = rect;
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (shape === 'arch') {
    const r = w / 2;
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + w / 2, y + r, r, Math.PI, 0, false);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else if (shape === 'star') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const outerX = w / 2;
    const outerY = h / 2;
    const innerX = outerX * 0.44;
    const innerY = outerY * 0.44;
    for (let i = 0; i < 10; i++) {
      const rx = i % 2 === 0 ? outerX : innerX;
      const ry = i % 2 === 0 ? outerY : innerY;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const px = cx + Math.cos(angle) * rx;
      const py = cy + Math.sin(angle) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (shape === 'blob') {
    ctx.moveTo(x + w * 0.82, y + h * 0.56);
    ctx.bezierCurveTo(x + w * 0.77, y + h * 0.86, x + w * 0.52, y + h * 0.99, x + w * 0.28, y + h * 0.91);
    ctx.bezierCurveTo(x + w * 0.04, y + h * 0.82, x - w * 0.04, y + h * 0.49, x + w * 0.09, y + h * 0.24);
    ctx.bezierCurveTo(x + w * 0.22, y - h * 0.02, x + w * 0.57, y + h * 0.02, x + w * 0.78, y + h * 0.17);
    ctx.bezierCurveTo(x + w * 0.99, y + h * 0.32, x + w * 0.87, y + h * 0.26, x + w * 0.82, y + h * 0.56);
    ctx.closePath();
  } else if (shape === 'torn') {
    const teeth = 12;
    ctx.moveTo(x + 4, y + 6);
    for (let i = 1; i <= teeth; i++) {
      const px = x + (w * i) / teeth;
      const py = y + (i % 2 === 0 ? 6 : 0);
      ctx.lineTo(px, py);
    }
    for (let i = 1; i <= teeth; i++) {
      const px = x + w - (i % 2 === 0 ? 5 : 0);
      const py = y + (h * i) / teeth;
      ctx.lineTo(px, py);
    }
    for (let i = teeth - 1; i >= 0; i--) {
      const px = x + (w * i) / teeth;
      const py = y + h - (i % 2 === 0 ? 7 : 0);
      ctx.lineTo(px, py);
    }
    for (let i = teeth - 1; i >= 1; i--) {
      const px = x + (i % 2 === 0 ? 5 : 0);
      const py = y + (h * i) / teeth;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.roundRect(x, y, w, h, Math.min(cornerRadius, w / 2, h / 2));
  }
}

export function drawFrameLayer(
  ctx: CanvasRenderingContext2D,
  layer: FrameLayer,
  onAsyncImageLoad?: () => void
): void {
  const { width: w, height: h, frameKind, cornerRadius, backgroundColor, outline } = layer;
  const isSingleShaped =
    frameKind === 'circle' ||
    frameKind === 'arch' ||
    frameKind === 'blob' ||
    frameKind === 'star' ||
    frameKind === 'torn';

  const outlinePaintColor = outline?.color ?? '#FFFFFF';

  // Outer card background for collage grids & decorative card frames
  if (!isSingleShaped) {
    ctx.save();
    const cardRadius = frameKind === 'phone' ? Math.max(20, cornerRadius) : Math.min(cornerRadius + 6, 36);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, Math.min(cardRadius, w / 2, h / 2));
    if (outline && outline.width > 0) {
      ctx.strokeStyle = createCanvasFillStyle(ctx, outlinePaintColor, 0, 0, w, h, onAsyncImageLoad);
      ctx.lineWidth = outline.width * 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    if (!isTransparentPaint(backgroundColor)) {
      ctx.fillStyle = createCanvasFillStyle(ctx, backgroundColor, 0, 0, w, h, onAsyncImageLoad);
      ctx.fill();
    }
    ctx.restore();

    if (frameKind === 'browser') {
      const dotY = Math.max(10, Math.min(20, h * 0.065));
      const dotColors = ['#EF4444', '#F59E0B', '#10B981'];
      dotColors.forEach((c, idx) => {
        ctx.save();
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(16 + idx * 14, dotY, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    } else if (frameKind === 'phone') {
      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(w / 2 - Math.min(34, w * 0.16), 7, Math.min(68, w * 0.32), 4.5, 3);
      ctx.fill();
      ctx.restore();
    }
  } else if (outline && outline.width > 0 && layer.cells[0]) {
    const rect = computeFrameCellRect(layer, layer.cells[0]);
    ctx.save();
    traceFrameCellPath(ctx, rect, layer.cells[0].shape, cornerRadius);
    ctx.strokeStyle = createCanvasFillStyle(ctx, outlinePaintColor, 0, 0, w, h, onAsyncImageLoad);
    ctx.lineWidth = outline.width * 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  for (const cell of layer.cells) {
    const rect = computeFrameCellRect(layer, cell);
    ctx.save();
    traceFrameCellPath(ctx, rect, cell.shape, cornerRadius);
    ctx.clip();

    const img = cell.srcDataUrl ? getCachedImage(cell.srcDataUrl, onAsyncImageLoad) : null;
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const zoom = Math.max(1, cell.zoom ?? 1);
      const scale = Math.max(rect.w / img.naturalWidth, rect.h / img.naturalHeight) * zoom;
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = rect.x + (rect.w - drawW) / 2 + (cell.offsetX ?? 0) * rect.w;
      const dy = rect.y + (rect.h - drawH) / 2 + (cell.offsetY ?? 0) * rect.h;

      if (layer.filters.tintStrength > 0) {
        ctx.save();
        ctx.translate(rect.x, rect.y);
        drawWithTint(ctx, rect.w, rect.h, layer.filters, (tctx) => {
          tctx.drawImage(img, dx - rect.x, dy - rect.y, drawW, drawH);
        });
        ctx.restore();
      } else {
        ctx.filter = buildCssFilterString(layer.filters);
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }
    } else {
      // Classic Canva-inspired landscape placeholder
      const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
      grad.addColorStop(0, '#DBEAFE');
      grad.addColorStop(0.65, '#EFF6FF');
      grad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = grad;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      // Soft sun circle
      const sunR = Math.max(6, Math.min(rect.w, rect.h) * 0.11);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(rect.x + rect.w * 0.72, rect.y + rect.h * 0.28, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Gentle hill silhouettes
      ctx.fillStyle = '#93C5FD';
      ctx.beginPath();
      ctx.moveTo(rect.x, rect.y + rect.h);
      ctx.quadraticCurveTo(rect.x + rect.w * 0.32, rect.y + rect.h * 0.56, rect.x + rect.w * 0.65, rect.y + rect.h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#60A5FA';
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w * 0.32, rect.y + rect.h);
      ctx.quadraticCurveTo(rect.x + rect.w * 0.74, rect.y + rect.h * 0.48, rect.x + rect.w, rect.y + rect.h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawChartLayer(ctx: CanvasRenderingContext2D, layer: ChartLayer): void {
  const { width: w, height: h, items, chartKind, title, showLabels, showValues, showGrid, textColor, fontFamily, backgroundColor, outline } = layer;

  // Card background
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 16);
  if (outline && outline.width > 0) {
    ctx.strokeStyle = createCanvasFillStyle(ctx, outline.color, 0, 0, w, h);
    ctx.lineWidth = outline.width * 2;
    ctx.stroke();
  }
  if (!isTransparentPaint(backgroundColor)) {
    ctx.fillStyle = createCanvasFillStyle(ctx, backgroundColor, 0, 0, w, h);
    ctx.fill();
  }
  ctx.restore();

  const padX = Math.max(18, w * 0.065);
  const titleH = title.trim() ? Math.max(28, h * 0.14) : 12;
  if (title.trim()) {
    ctx.save();
    ctx.font = `700 ${Math.max(13, Math.round(Math.min(w, h) * 0.068))}px "${fontFamily}", sans-serif`;
    ctx.fillStyle = textColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(title, padX, titleH * 0.62, w - padX * 2);
    ctx.restore();
  }

  if (items.length === 0) return;

  if (chartKind === 'donut') {
    const total = Math.max(1, items.reduce((acc, it) => acc + Math.max(0, it.value), 0));
    const hasLegend = showLabels || showValues;
    const availH = h - titleH - 16;
    const availW = hasLegend ? w * 0.56 : w - padX * 2;
    const radius = Math.max(24, Math.min(availW, availH) * 0.44);
    const innerR = radius * 0.56;
    const cx = hasLegend ? padX + availW / 2 : w / 2;
    const cy = titleH + availH / 2;

    let startAngle = -Math.PI / 2;
    for (const item of items) {
      const val = Math.max(0, item.value);
      const slice = (val / total) * Math.PI * 2;
      if (slice <= 0.001) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + slice);
      ctx.arc(cx, cy, innerR, startAngle + slice, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = item.color;
      ctx.fill();
      if (items.length > 1) {
        ctx.strokeStyle = !isTransparentPaint(backgroundColor)
          ? paintFillFallbackColor(backgroundColor, '#FFFFFF')
          : '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
      startAngle += slice;
    }

    if (showValues) {
      ctx.save();
      ctx.fillStyle = textColor;
      ctx.font = `700 ${Math.max(12, Math.round(radius * 0.34))}px "${fontFamily}", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(total * 10) / 10), cx, cy);
      ctx.restore();
    }

    if (hasLegend) {
      const lx = padX + availW + 8;
      const fontSize = Math.max(10, Math.min(14, Math.round(availH / Math.max(6, items.length * 2.2))));
      const rowH = Math.min(28, Math.max(fontSize * 1.65, availH / Math.max(1, items.length)));
      const startY = cy - (items.length * rowH) / 2 + rowH / 2;
      ctx.save();
      ctx.font = `600 ${fontSize}px "${fontFamily}", sans-serif`;
      ctx.textBaseline = 'middle';
      items.forEach((item, idx) => {
        const ry = startY + idx * rowH;
        ctx.fillStyle = item.color;
        ctx.beginPath();
        ctx.roundRect(lx, ry - 5, 10, 10, 3);
        ctx.fill();

        ctx.fillStyle = textColor;
        const textPart = [showLabels ? item.label : '', showValues ? String(item.value) : '']
          .filter(Boolean)
          .join(' · ');
        ctx.fillText(textPart, lx + 16, ry, Math.max(20, w - lx - padX - 8));
      });
      ctx.restore();
    }
    return;
  }

  // Bar & Line chart plot geometry
  const labelH = showLabels ? 26 : 12;
  const topPad = titleH + (showValues ? 22 : 10);
  const plotX = padX;
  const plotY = topPad;
  const plotW = Math.max(40, w - padX * 2);
  const plotH = Math.max(40, h - topPad - labelH);
  const maxVal = Math.max(1, ...items.map((it) => Math.max(0, it.value)));

  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const gy = plotY + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  const labelFontSize = Math.max(10, Math.min(13, Math.round(w * 0.032)));

  if (chartKind === 'bar') {
    const slotW = plotW / items.length;
    const barW = Math.max(10, Math.min(54, slotW * 0.58));
    items.forEach((item, idx) => {
      const val = Math.max(0, item.value);
      const bh = (val / maxVal) * plotH;
      const bx = plotX + slotW * idx + (slotW - barW) / 2;
      const by = plotY + plotH - bh;
      const rad = Math.min(8, barW / 2, bh / 2);

      ctx.save();
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, Math.max(2, bh), [rad, rad, 0, 0]);
      ctx.fill();
      ctx.restore();

      if (showValues) {
        ctx.save();
        ctx.fillStyle = textColor;
        ctx.font = `700 ${labelFontSize}px "${fontFamily}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(item.value), bx + barW / 2, by - 4, slotW);
        ctx.restore();
      }
      if (showLabels) {
        ctx.save();
        ctx.fillStyle = textColor;
        ctx.globalAlpha *= 0.82;
        ctx.font = `600 ${labelFontSize}px "${fontFamily}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(item.label, bx + barW / 2, plotY + plotH + 6, slotW - 4);
        ctx.restore();
      }
    });
  } else {
    // Line chart
    const pts = items.map((item, idx) => {
      const t = items.length === 1 ? 0.5 : idx / (items.length - 1);
      const px = plotX + 12 + t * Math.max(1, plotW - 24);
      const py = plotY + plotH - (Math.max(0, item.value) / maxVal) * plotH;
      return { x: px, y: py, item };
    });

    const primaryColor = items[0]?.color || '#2563EB';
    if (pts.length > 1) {
      ctx.save();
      const areaGrad = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
      areaGrad.addColorStop(0, `${primaryColor}33`);
      areaGrad.addColorStop(1, `${primaryColor}00`);
      ctx.fillStyle = areaGrad;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, plotY + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, plotY + plotH);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.restore();
    }

    pts.forEach((p) => {
      ctx.save();
      ctx.fillStyle = p.item.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (showValues) {
        ctx.save();
        ctx.fillStyle = textColor;
        ctx.font = `700 ${labelFontSize}px "${fontFamily}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(p.item.value), p.x, p.y - 8);
        ctx.restore();
      }
      if (showLabels) {
        ctx.save();
        ctx.fillStyle = textColor;
        ctx.globalAlpha *= 0.82;
        ctx.font = `600 ${labelFontSize}px "${fontFamily}", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(p.item.label, p.x, plotY + plotH + 6);
        ctx.restore();
      }
    });
  }
}

function drawLayerCore(
  ctx: CanvasRenderingContext2D,
  layer: LayerItem,
  onAsyncImageLoad?: () => void,
  animTimeMs = 0
): void {
  const customRad =
    layer.type === 'image' || layer.type === 'video' ? layer.cornerRadius : 0;
  const outlineWidth = Math.max(0, layer.outline?.width ?? 0);
  const outlineColor = paintFillFallbackColor(layer.outline?.color, '#FFFFFF');

  if (layer.type === 'shape') {
    ctx.save();
    applyMaskPath(ctx, layer.mask, layer.width, layer.height, customRad);
    const drawShapeBody = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      drawShapePath(targetCtx, layer);
      targetCtx.fillStyle = createCanvasFillStyle(
        targetCtx,
        layer.fill,
        0,
        0,
        layer.width,
        layer.height,
        onAsyncImageLoad
      );
      targetCtx.fill();
      if (layer.strokeWidth > 0) {
        targetCtx.strokeStyle = createCanvasFillStyle(
          targetCtx,
          layer.strokeColor,
          0,
          0,
          layer.width,
          layer.height,
          onAsyncImageLoad
        );
        targetCtx.lineWidth = layer.strokeWidth;
        targetCtx.stroke();
      }
      targetCtx.restore();
    };

    if (layer.filters.tintStrength > 0) {
      if (outlineWidth > 0) {
        ctx.save();
        drawShapePath(ctx, layer);
        ctx.strokeStyle = createCanvasFillStyle(
          ctx,
          layer.outline?.color || '#FFFFFF',
          0,
          0,
          layer.width,
          layer.height,
          onAsyncImageLoad
        );
        ctx.lineWidth = outlineWidth * 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
      drawWithTint(ctx, layer.width, layer.height, layer.filters, drawShapeBody);
    } else {
      ctx.filter = buildCssFilterString(layer.filters);
      if (outlineWidth > 0) {
        ctx.save();
        drawShapePath(ctx, layer);
        ctx.strokeStyle = createCanvasFillStyle(
          ctx,
          layer.outline?.color || '#FFFFFF',
          0,
          0,
          layer.width,
          layer.height,
          onAsyncImageLoad
        );
        ctx.lineWidth = outlineWidth * 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
      drawShapeBody(ctx);
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'text') {
    ensureOpenSourceFontLoaded(layer.fontFamily, onAsyncImageLoad);
    ctx.save();
    applyMaskPath(ctx, layer.mask, layer.width, layer.height, customRad);
    drawTextLayer(ctx, layer, onAsyncImageLoad);
    ctx.restore();
    return;
  }

  if (layer.type === 'image') {
    const imgLayer = layer as ImageLayer;
    const img = getCachedImage(imgLayer.srcDataUrl, onAsyncImageLoad);
    if (!img) return;
    const sx = imgLayer.crop.x * img.naturalWidth;
    const sy = imgLayer.crop.y * img.naturalHeight;
    const sw = Math.max(1, imgLayer.crop.w * img.naturalWidth);
    const sh = Math.max(1, imgLayer.crop.h * img.naturalHeight);

    const drawImgContent = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      applyMaskPath(targetCtx, imgLayer.mask, imgLayer.width, imgLayer.height, imgLayer.cornerRadius);
      if (imgLayer.filters.tintStrength > 0) {
        drawWithTint(targetCtx, imgLayer.width, imgLayer.height, imgLayer.filters, (tctx) => {
          tctx.drawImage(img, sx, sy, sw, sh, 0, 0, imgLayer.width, imgLayer.height);
        });
      } else {
        targetCtx.filter = buildCssFilterString(imgLayer.filters);
        targetCtx.drawImage(img, sx, sy, sw, sh, 0, 0, imgLayer.width, imgLayer.height);
      }
      targetCtx.restore();
    };

    if (outlineWidth > 0) {
      const cacheKey = `img:${imgLayer.id}:${imgLayer.srcDataUrl.slice(-36)}:${imgLayer.mask}:${imgLayer.cornerRadius}:${sx.toFixed(0)}:${sy.toFixed(0)}:${sw.toFixed(0)}:${sh.toFixed(0)}:${filterCacheKey(imgLayer.filters)}`;
      const pad = Math.max(2, Math.ceil(outlineWidth));
      const sticker = getStickerOutlinedCanvas(
        cacheKey,
        imgLayer.width,
        imgLayer.height,
        outlineWidth,
        outlineColor,
        drawImgContent,
        onAsyncImageLoad
      );
      ctx.drawImage(sticker, -pad, -pad);
    } else {
      drawImgContent(ctx);
    }
    return;
  }

  if (layer.type === 'video') {
    const vLayer = layer as VideoLayer;
    const videoEl = getCachedVideoSource(vLayer, onAsyncImageLoad);
    const fallbackPoster =
      !videoEl && vLayer.posterDataUrl
        ? getCachedImage(vLayer.posterDataUrl, onAsyncImageLoad)
        : null;

    ctx.save();
    applyMaskPath(ctx, vLayer.mask, vLayer.width, vLayer.height, vLayer.cornerRadius);
    if (vLayer.filters.tintStrength > 0) {
      drawWithTint(ctx, vLayer.width, vLayer.height, vLayer.filters, (tctx) => {
        if (videoEl) {
          tctx.drawImage(videoEl, 0, 0, vLayer.width, vLayer.height);
        } else if (fallbackPoster) {
          tctx.drawImage(fallbackPoster, 0, 0, vLayer.width, vLayer.height);
        } else {
          tctx.fillStyle = '#0F172A';
          tctx.fillRect(0, 0, vLayer.width, vLayer.height);
        }
      });
    } else {
      ctx.filter = buildCssFilterString(vLayer.filters);
      if (videoEl) {
        ctx.drawImage(videoEl, 0, 0, vLayer.width, vLayer.height);
      } else if (fallbackPoster) {
        ctx.drawImage(fallbackPoster, 0, 0, vLayer.width, vLayer.height);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 0, vLayer.width, vLayer.height);
      }
    }
    ctx.restore();
    return;
  }

  if (layer.type === 'svg') {
    const svgLayer = layer as SvgAssetLayer;
    const url = svgMarkupToDataUrl(svgLayer.svgMarkup, true);
    const img = getCachedImage(url, onAsyncImageLoad);
    if (!img) return;

    const drawSvgContent = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      applyMaskPath(targetCtx, svgLayer.mask, svgLayer.width, svgLayer.height, 0);
      if (svgLayer.filters.tintStrength > 0) {
        drawWithTint(targetCtx, svgLayer.width, svgLayer.height, svgLayer.filters, (tctx) => {
          tctx.drawImage(img, 0, 0, svgLayer.width, svgLayer.height);
        });
      } else {
        targetCtx.filter = buildCssFilterString(svgLayer.filters);
        targetCtx.drawImage(img, 0, 0, svgLayer.width, svgLayer.height);
      }
      targetCtx.restore();
    };

    if (outlineWidth > 0) {
      const cacheKey = `svg:${svgLayer.id}:${url.length}:${url.slice(-28)}:${svgLayer.mask}:${filterCacheKey(svgLayer.filters)}`;
      const pad = Math.max(2, Math.ceil(outlineWidth));
      const sticker = getStickerOutlinedCanvas(
        cacheKey,
        svgLayer.width,
        svgLayer.height,
        outlineWidth,
        outlineColor,
        drawSvgContent,
        onAsyncImageLoad
      );
      ctx.drawImage(sticker, -pad, -pad);
    } else {
      drawSvgContent(ctx);
    }
    return;
  }

  if (layer.type === 'brush') {
    ctx.save();
    applyMaskPath(ctx, layer.mask, layer.width, layer.height, 0);
    drawBrushLayer(ctx, layer);
    ctx.restore();
    return;
  }

  if (layer.type === 'frame') {
    ctx.save();
    applyMaskPath(ctx, layer.mask, layer.width, layer.height, 0);
    drawFrameLayer(ctx, layer as FrameLayer, onAsyncImageLoad);
    ctx.restore();
    return;
  }

  if (layer.type === 'chart') {
    const chartLayer = layer as ChartLayer;
    ensureOpenSourceFontLoaded(chartLayer.fontFamily, onAsyncImageLoad);
    ctx.save();
    applyMaskPath(ctx, layer.mask, layer.width, layer.height, 0);
    drawChartLayer(ctx, chartLayer);
    ctx.restore();
    return;
  }

  if (layer.type === 'raster') {
    const rLayer = layer as RasterLayer;
    const liveBuf = peekLiveBufferCanvas(`raster:${rLayer.id}`);
    const sourceEl: CanvasImageSource | null =
      liveBuf ?? getCachedCanvasOrImage(rLayer.srcDataUrl, onAsyncImageLoad);
    if (!sourceEl) return;
    const srcW =
      sourceEl instanceof HTMLCanvasElement
        ? sourceEl.width
        : (sourceEl as HTMLImageElement).naturalWidth || rLayer.width;
    const srcH =
      sourceEl instanceof HTMLCanvasElement
        ? sourceEl.height
        : (sourceEl as HTMLImageElement).naturalHeight || rLayer.height;

    const drawRasterContent = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      applyMaskPath(targetCtx, rLayer.mask, rLayer.width, rLayer.height, 0);
      const drawCoreImg = (c2: CanvasRenderingContext2D) => {
        if (rLayer.perspectiveOffsets) {
          drawPerspectiveQuadImage(
            c2,
            sourceEl,
            srcW,
            srcH,
            rLayer.width,
            rLayer.height,
            rLayer.perspectiveOffsets
          );
        } else {
          c2.drawImage(sourceEl, 0, 0, srcW, srcH, 0, 0, rLayer.width, rLayer.height);
        }
      };

      if (rLayer.filters.tintStrength > 0) {
        drawWithTint(targetCtx, rLayer.width, rLayer.height, rLayer.filters, drawCoreImg);
      } else {
        targetCtx.filter = buildCssFilterString(rLayer.filters);
        drawCoreImg(targetCtx);
      }
      targetCtx.restore();
    };

    if (outlineWidth > 0) {
      const cacheKey = `raster:${rLayer.id}:${rLayer.srcDataUrl.slice(-28)}:${rLayer.mask}:${filterCacheKey(rLayer.filters)}`;
      if (liveBuf) {
        drawRasterContent(ctx);
      } else {
        const pad = Math.max(2, Math.ceil(outlineWidth));
        const sticker = getStickerOutlinedCanvas(
          cacheKey,
          rLayer.width,
          rLayer.height,
          outlineWidth,
          outlineColor,
          drawRasterContent,
          onAsyncImageLoad
        );
        ctx.drawImage(sticker, -pad, -pad);
      }
    } else {
      drawRasterContent(ctx);
    }
    return;
  }

  if (layer.type === 'adjustment') {
    return;
  }

  if (layer.type === 'group') {
    const groupLayer = layer as GroupLayer;
    ctx.save();
    applyMaskPath(ctx, groupLayer.mask, groupLayer.width, groupLayer.height, 0);
    if (groupLayer.opacity >= 0.999 && groupLayer.blendMode === 'source-over') {
      for (const child of groupLayer.children) {
        drawLayer(ctx, child, onAsyncImageLoad, animTimeMs);
      }
    } else {
      const m = ctx.getTransform();
      const renderScale = Math.max(1, Math.min(3, Math.hypot(m.a, m.b) || 1));
      const offW = Math.max(1, Math.round(groupLayer.width * renderScale));
      const offH = Math.max(1, Math.round(groupLayer.height * renderScale));
      const off = document.createElement('canvas');
      off.width = offW;
      off.height = offH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.scale(renderScale, renderScale);
        for (const child of groupLayer.children) {
          drawLayer(octx, child, onAsyncImageLoad, animTimeMs);
        }
        ctx.drawImage(off, 0, 0, groupLayer.width, groupLayer.height);
      }
    }
    ctx.restore();
  }
}

function getLayerMaskSourceCanvas(
  layer: LayerItem,
  targetW: number,
  targetH: number,
  onAsyncImageLoad?: () => void
): HTMLCanvasElement | null {
  const spec = layer.layerMask;
  if (!spec || !spec.enabled) return null;
  const liveMask = peekLiveBufferCanvas(`mask:${layer.id}`);
  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));

  let maskCacheKey: string | null = null;
  if (!liveMask) {
    maskCacheKey = `${spec.dataUrl.length}:${spec.dataUrl.slice(-48)}|${spec.inverted ? 1 : 0}|${w}x${h}`;
    const cachedMask = maskCanvasCache.get(maskCacheKey);
    if (cachedMask) return cachedMask;
  }

  const img = liveMask ?? getCachedCanvasOrImage(spec.dataUrl, onAsyncImageLoad);
  if (!img) return null;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mctx = maskCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.drawImage(img, 0, 0, w, h);

  // Convert mask luminance into alpha channel for destination-in compositing
  const data = mctx.getImageData(0, 0, w, h);
  const d = data.data;
  const inv = Boolean(spec.inverted);
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    const a = inv ? 255 - lum : lum;
    d[i] = 255;
    d[i + 1] = 255;
    d[i + 2] = 255;
    d[i + 3] = Math.round((a * d[i + 3]) / 255);
  }
  mctx.putImageData(data, 0, 0);

  if (maskCacheKey) {
    if (maskCanvasCache.size >= MAX_MASK_CACHE) {
      const oldest = maskCanvasCache.keys().next().value;
      if (oldest) maskCanvasCache.delete(oldest);
    }
    maskCanvasCache.set(maskCacheKey, maskCanvas);
  }
  return maskCanvas;
}

export function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: LayerItem,
  onAsyncImageLoad?: () => void,
  animTimeMs = 0
): void {
  if (!layer.visible || layer.opacity <= 0) return;
  if (layer.type === 'adjustment') return;

  const clipartTf =
    layer.type === 'svg' && layer.clipartAnim && layer.clipartAnim.kind !== 'none' && animTimeMs > 0
      ? computeClipartAnimTransform(layer.clipartAnim, animTimeMs, layer.width, layer.height)
      : null;

  ctx.save();
  ctx.globalAlpha = layer.opacity * (clipartTf ? clipartTf.opacityMul : 1);
  ctx.globalCompositeOperation = layer.blendMode;

  const cx = layer.x + layer.width / 2 + (clipartTf ? clipartTf.dx : 0);
  const cy = layer.y + layer.height / 2 + (clipartTf ? clipartTf.dy : 0);
  ctx.translate(cx, cy);
  const totalRot = layer.rotation + (clipartTf ? clipartTf.rotDeg : 0);
  if (totalRot !== 0) {
    ctx.rotate((totalRot * Math.PI) / 180);
  }
  const sx = (layer.flipX ? -1 : 1) * (clipartTf ? clipartTf.scaleX : 1);
  const sy = (layer.flipY ? -1 : 1) * (clipartTf ? clipartTf.scaleY : 1);
  if (sx !== 1 || sy !== 1) {
    ctx.scale(sx, sy);
  }
  ctx.translate(-layer.width / 2, -layer.height / 2);

  const hasLayerMask = Boolean(layer.layerMask?.enabled);

  const drawWithMaskOrDirect = (targetCtx: CanvasRenderingContext2D) => {
    if (layer.dropShadow?.enabled) {
      const outlinePad = Math.max(4, Math.ceil((layer.outline?.width ?? 0) + 6));
      const m = targetCtx.getTransform();
      const renderScale = Math.max(1, Math.min(2.5, Math.hypot(m.a, m.b) || 1));
      const offW = Math.max(1, Math.round((layer.width + outlinePad * 2) * renderScale));
      const offH = Math.max(1, Math.round((layer.height + outlinePad * 2) * renderScale));
      const off = document.createElement('canvas');
      off.width = offW;
      off.height = offH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.scale(renderScale, renderScale);
        octx.translate(outlinePad, outlinePad);
        drawLayerCore(octx, layer, onAsyncImageLoad, animTimeMs);

        const actualZoom = Math.hypot(m.a, m.b) || 1;
        targetCtx.shadowColor = layer.dropShadow.color;
        targetCtx.shadowBlur = layer.dropShadow.blur * actualZoom;
        targetCtx.shadowOffsetX = layer.dropShadow.offsetX;
        targetCtx.shadowOffsetY = layer.dropShadow.offsetY;
        targetCtx.drawImage(
          off,
          -outlinePad,
          -outlinePad,
          layer.width + outlinePad * 2,
          layer.height + outlinePad * 2
        );
        return;
      }
    }
    drawLayerCore(targetCtx, layer, onAsyncImageLoad, animTimeMs);
  };

  if (hasLayerMask) {
    const m = ctx.getTransform();
    const renderScale = Math.max(1, Math.min(2.5, Math.hypot(m.a, m.b) || 1));
    const offW = Math.max(1, Math.round(layer.width * renderScale));
    const offH = Math.max(1, Math.round(layer.height * renderScale));
    const layerOff = document.createElement('canvas');
    layerOff.width = offW;
    layerOff.height = offH;
    const lctx = layerOff.getContext('2d');
    if (lctx) {
      lctx.scale(renderScale, renderScale);
      drawWithMaskOrDirect(lctx);
      const maskAlphaCanvas = getLayerMaskSourceCanvas(layer, offW, offH, onAsyncImageLoad);
      if (maskAlphaCanvas) {
        lctx.save();
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.globalCompositeOperation = 'destination-in';
        lctx.drawImage(maskAlphaCanvas, 0, 0, offW, offH);
        lctx.restore();
      }
      ctx.drawImage(layerOff, 0, 0, layer.width, layer.height);
    }
  } else {
    drawWithMaskOrDirect(ctx);
  }

  ctx.restore();
}

const canvasPool: Record<'comp' | 'clipGroup' | 'clipBase' | 'clipItem', HTMLCanvasElement | null> = {
  comp: null,
  clipGroup: null,
  clipBase: null,
  clipItem: null,
};

function getPooledCanvas(
  slot: keyof typeof canvasPool,
  w: number,
  h: number
): HTMLCanvasElement {
  let c = canvasPool[slot];
  if (!c) {
    c = document.createElement('canvas');
    canvasPool[slot] = c;
  }
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return c;
}

function renderClippingGroup(
  targetCtx: CanvasRenderingContext2D,
  baseLayer: LayerItem,
  clippedLayers: LayerItem[],
  docWidth: number,
  docHeight: number,
  renderScale: number,
  onAsyncImageLoad?: () => void
): void {
  if (!baseLayer.visible || baseLayer.opacity <= 0) return;
  const offW = Math.max(1, Math.round(docWidth * renderScale));
  const offH = Math.max(1, Math.round(docHeight * renderScale));

  const groupCanvas = getPooledCanvas('clipGroup', offW, offH);
  const gctx = groupCanvas.getContext('2d');
  if (!gctx) return;
  gctx.save();
  gctx.setTransform(1, 0, 0, 1, 0, 0);
  gctx.clearRect(0, 0, offW, offH);
  gctx.scale(renderScale, renderScale);
  drawLayer(gctx, baseLayer, onAsyncImageLoad);
  gctx.restore();

  const baseAlphaCanvas = getPooledCanvas('clipBase', offW, offH);
  const bactx = baseAlphaCanvas.getContext('2d');
  if (!bactx) return;
  bactx.setTransform(1, 0, 0, 1, 0, 0);
  bactx.clearRect(0, 0, offW, offH);
  bactx.drawImage(groupCanvas, 0, 0);

  const clipCanvas = getPooledCanvas('clipItem', offW, offH);
  const cctx = clipCanvas.getContext('2d');
  if (!cctx) return;

  for (const clipped of clippedLayers) {
    if (!clipped.visible || clipped.opacity <= 0) continue;
    if (clipped.type === 'adjustment') {
      const adj = clipped as AdjustmentLayer;
      const maskAlpha = adj.layerMask?.enabled
        ? getLayerMaskSourceCanvas(adj, offW, offH, onAsyncImageLoad)
        : null;
      gctx.save();
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      applyAdjustmentLayerToContext(gctx, offW, offH, adj, maskAlpha);
      gctx.restore();
      continue;
    }

    cctx.save();
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, offW, offH);
    cctx.drawImage(groupCanvas, 0, 0);
    cctx.scale(renderScale, renderScale);
    drawLayer(cctx, clipped, onAsyncImageLoad);
    cctx.restore();

    // Preserve base silhouette alpha strictly
    cctx.save();
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.globalCompositeOperation = 'destination-in';
    cctx.drawImage(baseAlphaCanvas, 0, 0);
    cctx.restore();

    gctx.save();
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.clearRect(0, 0, offW, offH);
    gctx.drawImage(clipCanvas, 0, 0);
    gctx.restore();
  }

  targetCtx.save();
  targetCtx.drawImage(groupCanvas, 0, 0, docWidth, docHeight);
  targetCtx.restore();
}

function applyChannelVisibilityPass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  ch: ChannelVisibilityState
): void {
  if (ch.r && ch.g && ch.b && ch.a) return;
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  const enabledCount = (ch.r ? 1 : 0) + (ch.g ? 1 : 0) + (ch.b ? 1 : 0);

  if (ch.a && enabledCount === 0) {
    // Alpha channel solo -> crisp grayscale alpha matte
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      d[i] = a;
      d[i + 1] = a;
      d[i + 2] = a;
      d[i + 3] = 255;
    }
  } else if (enabledCount === 1 && !ch.a) {
    // Single RGB channel solo -> Photoshop grayscale view
    const offset = ch.r ? 0 : ch.g ? 1 : 2;
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i + offset];
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
  } else {
    for (let i = 0; i < d.length; i += 4) {
      if (!ch.r) d[i] = 0;
      if (!ch.g) d[i + 1] = 0;
      if (!ch.b) d[i + 2] = 0;
      if (!ch.a) d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function renderDocumentToCanvas(
  ctx: CanvasRenderingContext2D,
  doc: DesignDocument,
  onAsyncImageLoad?: () => void,
  channelVisibility?: ChannelVisibilityState,
  animTimeMs = 0
): void {
  const needsChannelPass = Boolean(
    channelVisibility &&
      (!channelVisibility.r || !channelVisibility.g || !channelVisibility.b || !channelVisibility.a)
  );
  const needsCompositeBuffer =
    needsChannelPass ||
    doc.layers.some((l) => l.visible && (l.type === 'adjustment' || l.clippedToPrevious));

  const m = ctx.getTransform();
  const renderScale = Math.max(1, Math.min(3, Math.hypot(m.a, m.b) || 1));

  let targetCtx = ctx;
  let compCanvas: HTMLCanvasElement | null = null;
  if (needsCompositeBuffer) {
    const compW = Math.max(1, Math.round(doc.width * renderScale));
    const compH = Math.max(1, Math.round(doc.height * renderScale));
    compCanvas = getPooledCanvas('comp', compW, compH);
    const cctx = compCanvas.getContext('2d');
    if (cctx) {
      cctx.setTransform(1, 0, 0, 1, 0, 0);
      cctx.clearRect(0, 0, compW, compH);
      cctx.scale(renderScale, renderScale);
      targetCtx = cctx;
    } else {
      compCanvas = null;
    }
  } else {
    ctx.clearRect(0, 0, doc.width, doc.height);
  }

  if (!doc.transparentBackground) {
    targetCtx.save();
    targetCtx.fillStyle = createCanvasFillStyle(
      targetCtx,
      doc.background,
      0,
      0,
      doc.width,
      doc.height,
      onAsyncImageLoad
    );
    targetCtx.fillRect(0, 0, doc.width, doc.height);
    targetCtx.restore();
  }

  for (let i = 0; i < doc.layers.length; i++) {
    const layer = doc.layers[i];
    const nextClipped: LayerItem[] = [];
    let j = i + 1;
    while (j < doc.layers.length && doc.layers[j].clippedToPrevious) {
      nextClipped.push(doc.layers[j]);
      j++;
    }

    if (nextClipped.length > 0) {
      renderClippingGroup(
        targetCtx,
        layer,
        nextClipped,
        doc.width,
        doc.height,
        renderScale,
        onAsyncImageLoad
      );
      i = j - 1;
      continue;
    }

    if (layer.type === 'adjustment') {
      if (layer.visible && layer.opacity > 0 && compCanvas) {
        const adj = layer as AdjustmentLayer;
        const maskAlpha = adj.layerMask?.enabled
          ? getLayerMaskSourceCanvas(adj, compCanvas.width, compCanvas.height, onAsyncImageLoad)
          : null;
        const rawCtx = compCanvas.getContext('2d');
        if (rawCtx) {
          rawCtx.save();
          rawCtx.setTransform(1, 0, 0, 1, 0, 0);
          applyAdjustmentLayerToContext(
            rawCtx,
            compCanvas.width,
            compCanvas.height,
            adj,
            maskAlpha
          );
          rawCtx.restore();
        }
      }
      continue;
    }

    drawLayer(targetCtx, layer, onAsyncImageLoad, animTimeMs);
  }

  if (compCanvas) {
    if (needsChannelPass && channelVisibility) {
      const rawCtx = compCanvas.getContext('2d');
      if (rawCtx) {
        rawCtx.save();
        rawCtx.setTransform(1, 0, 0, 1, 0, 0);
        applyChannelVisibilityPass(
          rawCtx,
          compCanvas.width,
          compCanvas.height,
          channelVisibility
        );
        rawCtx.restore();
      }
    }
    ctx.clearRect(0, 0, doc.width, doc.height);
    ctx.drawImage(compCanvas, 0, 0, doc.width, doc.height);
  }
}

export function renderDocumentBackdropForLayer(
  ctx: CanvasRenderingContext2D,
  doc: DesignDocument,
  targetLayerId: string,
  backdropMode: 'canvas' | 'checker',
  onAsyncImageLoad?: () => void
): void {
  ctx.clearRect(0, 0, doc.width, doc.height);
  if (backdropMode === 'checker' || doc.transparentBackground) {
    const cell = 24;
    ctx.save();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, doc.width, doc.height);
    ctx.fillStyle = '#E2E8F0';
    for (let y = 0; y < doc.height; y += cell) {
      for (let x = 0; x < doc.width; x += cell) {
        if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    ctx.restore();
  }

  if (backdropMode === 'canvas') {
    if (!doc.transparentBackground) {
      ctx.save();
      ctx.fillStyle = createCanvasFillStyle(
        ctx,
        doc.background,
        0,
        0,
        doc.width,
        doc.height,
        onAsyncImageLoad
      );
      ctx.fillRect(0, 0, doc.width, doc.height);
      ctx.restore();
    }

    const drawUpToTarget = (layers: LayerItem[]): boolean => {
      for (const layer of layers) {
        if (layer.id === targetLayerId) {
          return true;
        }
        if (layer.type === 'group') {
          const containsTarget = (items: LayerItem[]): boolean =>
            items.some((it) => it.id === targetLayerId || (it.type === 'group' && containsTarget(it.children)));
          if (containsTarget(layer.children)) {
            if (!layer.visible || layer.opacity <= 0) return true;
            ctx.save();
            ctx.globalAlpha = layer.opacity;
            ctx.globalCompositeOperation = layer.blendMode;
            const cx = layer.x + layer.width / 2;
            const cy = layer.y + layer.height / 2;
            ctx.translate(cx, cy);
            if (layer.rotation !== 0) ctx.rotate((layer.rotation * Math.PI) / 180);
            if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
            ctx.translate(-layer.width / 2, -layer.height / 2);
            drawUpToTarget(layer.children);
            ctx.restore();
            return true;
          }
        }
        drawLayer(ctx, layer, onAsyncImageLoad);
      }
      return false;
    };

    drawUpToTarget(doc.layers);
  }
}

export async function renderDocumentThumbnail(doc: DesignDocument, maxDim = 320): Promise<string> {
  await ensureAllDocumentImagesLoaded(doc);
  const scale = Math.min(maxDim / doc.width, maxDim / doc.height, 1);
  const w = Math.max(1, Math.round(doc.width * scale));
  const h = Math.max(1, Math.round(doc.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(scale, scale);
  renderDocumentToCanvas(ctx, doc);
  return canvas.toDataURL('image/png');
}

