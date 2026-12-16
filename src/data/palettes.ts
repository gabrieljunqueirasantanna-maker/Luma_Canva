import {
  AnyPaint,
  DesignDocument,
  GradientSpec,
  LayerItem,
  PaintFill,
  SavedPalette,
  TextureFillSpec,
} from '../types/studio';
import { colorToHex6, normalizeColorCompare, parseColorString } from '../utils/color';

export const DEFAULT_SWATCHES: string[] = [
  '#0F172A',
  '#334155',
  '#64748B',
  '#CBD5E1',
  '#FFFFFF',
  '#2563EB',
  '#0284C7',
  '#0D9488',
  '#16A34A',
  '#CA8A04',
  '#EA580C',
  '#DC2626',
  '#DB2777',
  '#7C3AED',
  '#FDE047',
  '#BAE6FD',
];

export const PRESET_GRADIENTS: Array<{ name: string; gradient: GradientSpec }> = [
  {
    name: 'Cobalt Sky',
    gradient: {
      kind: 'linear',
      angle: 135,
      stops: [
        { id: 's1', offset: 0, color: '#2563EB' },
        { id: 's2', offset: 1, color: '#38BDF8' },
      ],
    },
  },
  {
    name: 'Warm Sunset',
    gradient: {
      kind: 'linear',
      angle: 120,
      stops: [
        { id: 's1', offset: 0, color: '#EA580C' },
        { id: 's2', offset: 0.55, color: '#F59E0B' },
        { id: 's3', offset: 1, color: '#FDE047' },
      ],
    },
  },
  {
    name: 'Mint Glacier',
    gradient: {
      kind: 'linear',
      angle: 145,
      stops: [
        { id: 's1', offset: 0, color: '#0D9488' },
        { id: 's2', offset: 1, color: '#A7F3D0' },
      ],
    },
  },
  {
    name: 'Editorial Ink',
    gradient: {
      kind: 'linear',
      angle: 160,
      stops: [
        { id: 's1', offset: 0, color: '#0F172A' },
        { id: 's2', offset: 1, color: '#334155' },
      ],
    },
  },
  {
    name: 'Coral Berry',
    gradient: {
      kind: 'linear',
      angle: 135,
      stops: [
        { id: 's1', offset: 0, color: '#DC2626' },
        { id: 's2', offset: 1, color: '#EC4899' },
      ],
    },
  },
  {
    name: 'Soft Daylight',
    gradient: {
      kind: 'radial',
      angle: 0,
      stops: [
        { id: 's1', offset: 0, color: '#FFFFFF' },
        { id: 's2', offset: 1, color: '#E2E8F0' },
      ],
    },
  },
  {
    name: 'Riot Gold',
    gradient: {
      kind: 'linear',
      angle: 135,
      stops: [
        { id: 's1', offset: 0, color: '#B91C1C' },
        { id: 's2', offset: 0.5, color: '#F97316' },
        { id: 's3', offset: 1, color: '#FACC15' },
      ],
    },
  },
  {
    name: 'Prism Night',
    gradient: {
      kind: 'linear',
      angle: 140,
      stops: [
        { id: 's1', offset: 0, color: '#4F46E5' },
        { id: 's2', offset: 0.55, color: '#9333EA' },
        { id: 's3', offset: 1, color: '#EC4899' },
      ],
    },
  },
];

export const DEFAULT_PALETTES: SavedPalette[] = [
  {
    id: 'palette-studio',
    name: 'Studio Essentials',
    colors: ['#0F172A', '#2563EB', '#0D9488', '#F59E0B', '#F8FAFC'],
    gradients: [PRESET_GRADIENTS[0].gradient, PRESET_GRADIENTS[3].gradient],
  },
  {
    id: 'palette-editorial',
    name: 'Warm Editorial',
    colors: ['#1C1917', '#B45309', '#D97706', '#FEF3C7', '#FAFAF9'],
    gradients: [PRESET_GRADIENTS[1].gradient],
  },
  {
    id: 'palette-fresh',
    name: 'Botanical Crisp',
    colors: ['#064E3B', '#059669', '#6EE7B7', '#ECFDF5', '#FFFFFF'],
    gradients: [PRESET_GRADIENTS[2].gradient],
  },
];

export function isTransparentPaint(val: AnyPaint | null | undefined): boolean {
  if (!val) return true;
  if (typeof val === 'string') {
    return normalizeColorCompare(val) === 'transparent' || val.trim() === '';
  }
  if (val.type === 'solid') {
    return normalizeColorCompare(val.color) === 'transparent' || val.color.trim() === '';
  }
  if (val.type === 'texture') {
    return !val.texture.srcDataUrl || (val.texture.opacity ?? 1) <= 0;
  }
  return false;
}

export function toPaintFill(val: AnyPaint | null | undefined, fallback = '#0F172A'): PaintFill {
  if (!val) return { type: 'solid', color: fallback };
  if (typeof val === 'string') {
    return { type: 'solid', color: val === 'transparent' ? fallback : val };
  }
  return val;
}

export function paintFillFallbackColor(val: AnyPaint | null | undefined, fallback = '#0F172A'): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val === 'transparent' ? fallback : val;
  if (val.type === 'solid') return val.color === 'transparent' ? fallback : val.color;
  if (val.type === 'gradient') return val.gradient.stops[0]?.color || fallback;
  return val.texture.tintColor || fallback;
}

export function paintFillToCss(fill: AnyPaint): string {
  if (typeof fill === 'string') return fill;
  if (fill.type === 'solid') {
    return fill.color;
  }
  if (fill.type === 'texture') {
    const t = fill.texture;
    if (!t.srcDataUrl) return t.tintColor || '#CBD5E1';
    const safeUrl = t.srcDataUrl.replace(/"/g, '%22');
    if (t.fit === 'cover') {
      return `url("${safeUrl}") center / cover no-repeat`;
    }
    const tilePx = Math.max(18, Math.round(72 * (t.scale || 1)));
    return `url("${safeUrl}") ${Math.round(t.offsetX || 0)}px ${Math.round(t.offsetY || 0)}px / ${tilePx}px ${tilePx}px repeat`;
  }
  const stops = [...fill.gradient.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
    .join(', ');
  if (fill.gradient.kind === 'radial') {
    return `radial-gradient(circle, ${stops})`;
  }
  return `linear-gradient(${fill.gradient.angle}deg, ${stops})`;
}

// Synchronous image + tinted tile cache for texture fills on HTML5 Canvas
const textureImgCache = new Map<string, HTMLImageElement>();
const texturePending = new Map<string, number>();
const textureCanvasCache = new Map<string, HTMLCanvasElement>();

function getTextureImage(src: string, onAsyncLoad?: () => void): HTMLImageElement | null {
  if (!src) return null;
  const cached = textureImgCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) return cached;
  const started = texturePending.get(src);
  const now = Date.now();
  if (!started || now - started > 10000) {
    texturePending.set(src, now);
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      textureImgCache.set(src, img);
      texturePending.delete(src);
      onAsyncLoad?.();
    };
    img.onerror = () => {
      texturePending.delete(src);
    };
    img.src = src;
  }
  return null;
}

function getProcessedTextureSurface(
  img: HTMLImageElement,
  tex: TextureFillSpec,
  boxW: number,
  boxH: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const isCover = tex.fit === 'cover';
  const scale = Math.max(0.2, Math.min(4, tex.scale || 1));
  const opacity = tex.opacity ?? 1;
  const tint = tex.tintColor && tex.tintColor !== 'transparent' ? tex.tintColor : '';
  const targetW = isCover
    ? Math.max(4, Math.min(1800, Math.round(boxW)))
    : Math.max(8, Math.min(900, Math.round(Math.min(280, Math.max(96, img.naturalWidth)) * scale)));
  const targetH = isCover
    ? Math.max(4, Math.min(1800, Math.round(boxH)))
    : Math.max(8, Math.min(900, Math.round(targetW * (img.naturalHeight / Math.max(1, img.naturalWidth)))));

  const key = `${tex.srcDataUrl.slice(-48)}|${targetW}x${targetH}|${opacity.toFixed(2)}|${tint}|${isCover ? 'c' : 't'}`;
  const cached = textureCanvasCache.get(key);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = targetW;
  off.height = targetH;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.globalAlpha = Math.max(0, Math.min(1, opacity));
  if (isCover) {
    const coverScale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight) * Math.max(0.5, scale);
    const dw = img.naturalWidth * coverScale;
    const dh = img.naturalHeight * coverScale;
    const dx = (targetW - dw) / 2 + (tex.offsetX || 0);
    const dy = (targetH - dh) / 2 + (tex.offsetY || 0);
    octx.drawImage(img, dx, dy, dw, dh);
  } else {
    octx.drawImage(img, 0, 0, targetW, targetH);
  }

  if (tint) {
    octx.globalAlpha = 0.45;
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = tint;
    octx.fillRect(0, 0, targetW, targetH);
    octx.globalCompositeOperation = 'source-over';
  }

  if (textureCanvasCache.size > 48) {
    const oldest = textureCanvasCache.keys().next().value;
    if (oldest) textureCanvasCache.delete(oldest);
  }
  textureCanvasCache.set(key, off);
  return off;
}

export function createCanvasFillStyle(
  ctx: CanvasRenderingContext2D,
  fill: AnyPaint,
  x: number,
  y: number,
  w: number,
  h: number,
  onAsyncLoad?: () => void
): string | CanvasGradient | CanvasPattern {
  if (typeof fill === 'string') return fill;
  if (fill.type === 'solid') return fill.color;

  if (fill.type === 'texture') {
    const tex = fill.texture;
    const img = getTextureImage(tex.srcDataUrl, onAsyncLoad);
    if (!img) {
      return tex.tintColor || '#E2E8F0';
    }
    const surface = getProcessedTextureSurface(img, tex, w, h);
    if (!surface) return tex.tintColor || '#E2E8F0';
    const isCover = tex.fit === 'cover';
    const pattern = ctx.createPattern(surface, isCover ? 'no-repeat' : 'repeat');
    if (!pattern) return tex.tintColor || '#E2E8F0';
    if (typeof DOMMatrix !== 'undefined' && typeof pattern.setTransform === 'function') {
      const ox = isCover ? x : x + (tex.offsetX || 0);
      const oy = isCover ? y : y + (tex.offsetY || 0);
      pattern.setTransform(new DOMMatrix().translate(ox, oy));
    }
    return pattern;
  }

  const stops = [...fill.gradient.stops].sort((a, b) => a.offset - b.offset);
  let grad: CanvasGradient;

  if (fill.gradient.kind === 'radial') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const radius = Math.max(w, h) * 0.55;
    grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, radius));
  } else {
    const rad = ((fill.gradient.angle - 90) * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const halfDiag = Math.hypot(w, h) / 2;
    const dx = Math.cos(rad) * halfDiag;
    const dy = Math.sin(rad) * halfDiag;
    grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  }

  for (const s of stops) {
    grad.addColorStop(Math.max(0, Math.min(1, s.offset)), s.color);
  }
  return grad;
}

export function extractDocumentPalette(doc: DesignDocument): {
  colors: string[];
  gradients: GradientSpec[];
  textures: TextureFillSpec[];
} {
  const colorMap = new Map<string, string>();
  const gradientMap = new Map<string, GradientSpec>();
  const textureMap = new Map<string, TextureFillSpec>();

  const pushColor = (raw: string | null | undefined) => {
    if (!raw) return;
    const norm = normalizeColorCompare(raw);
    if (!norm || norm === 'transparent') return;
    const parsed = parseColorString(raw);
    if (!parsed || parsed.a <= 0.02) return;
    const hex6 = colorToHex6(raw, '#0F172A');
    if (!colorMap.has(hex6)) {
      colorMap.set(hex6, hex6);
    }
  };

  const pushPaint = (paint: AnyPaint | null | undefined) => {
    if (!paint) return;
    if (typeof paint === 'string') {
      pushColor(paint);
      return;
    }
    if (paint.type === 'solid') {
      pushColor(paint.color);
    } else if (paint.type === 'gradient') {
      const key = `${paint.gradient.kind}:${paint.gradient.angle}:${paint.gradient.stops.map((s) => `${s.offset}:${s.color}`).join(',')}`;
      if (!gradientMap.has(key)) gradientMap.set(key, paint.gradient);
      paint.gradient.stops.forEach((s) => pushColor(s.color));
    } else if (paint.type === 'texture') {
      const key = `${paint.texture.srcDataUrl.slice(-48)}:${paint.texture.fit ?? 'tile'}:${paint.texture.tintColor ?? ''}`;
      if (!textureMap.has(key) && paint.texture.srcDataUrl) {
        textureMap.set(key, paint.texture);
      }
      if (paint.texture.tintColor) pushColor(paint.texture.tintColor);
    }
  };

  if (!doc.transparentBackground) {
    pushPaint(doc.background);
  }

  const walk = (layers: LayerItem[]) => {
    for (const l of layers) {
      if (l.outline && l.outline.width > 0) pushPaint(l.outline.color);
      if (l.dropShadow?.enabled) pushColor(l.dropShadow.color);

      if (l.type === 'text') {
        pushPaint(l.fill);
        if (l.strokeWidth > 0) pushPaint(l.strokeColor);
        if (!isTransparentPaint(l.backgroundColor)) pushPaint(l.backgroundColor);
        if (l.textEffect && l.textEffect.kind !== 'none') pushPaint(l.textEffect.accentColor);
      } else if (l.type === 'shape') {
        pushPaint(l.fill);
        if (l.strokeWidth > 0) pushPaint(l.strokeColor);
      } else if (l.type === 'svg') {
        Object.values(l.colorMap || {}).forEach((c) => pushColor(c));
        if (l.monochromeTint) pushColor(l.monochromeTint);
        Object.values(l.paintMap || {}).forEach((p) => pushPaint(p));
        if (l.monochromePaint) pushPaint(l.monochromePaint);
      } else if (l.type === 'brush') {
        l.strokes.forEach((st) => {
          if (st.brushKind !== 'eraser') pushColor(st.color);
        });
      } else if (l.type === 'frame') {
        if (!isTransparentPaint(l.backgroundColor)) pushPaint(l.backgroundColor);
      } else if (l.type === 'chart') {
        pushColor(l.textColor);
        if (!isTransparentPaint(l.backgroundColor)) pushPaint(l.backgroundColor);
        l.items.forEach((it) => pushColor(it.color));
      } else if (l.type === 'group') {
        walk(l.children);
      }
    }
  };

  walk(doc.layers);

  return {
    colors: Array.from(colorMap.values()).slice(0, 18),
    gradients: Array.from(gradientMap.values()).slice(0, 8),
    textures: Array.from(textureMap.values()).slice(0, 6),
  };
}
