import { applySvgRecoloring, extractSvgColors } from './svgUtils';
import { DesignDocument, LayerItem } from '../types/studio';

export interface StudioStylePreset {
  id: string;
  name: string;
  displayFont: string;
  bodyFont: string;
  background: string;
  ink: string;
  accents: [string, string, string, string];
}

export const CURATED_STUDIO_STYLES: StudioStylePreset[] = [
  {
    id: 'style-cobalt-editorial',
    name: 'Cobalt Editorial',
    displayFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
    background: '#F8FAFC',
    ink: '#0F172A',
    accents: ['#2563EB', '#0EA5E9', '#1E293B', '#DBEAFE'],
  },
  {
    id: 'style-warm-terracotta',
    name: 'Terracotta Studio',
    displayFont: 'Fraunces',
    bodyFont: 'DM Sans',
    background: '#FFFBF5',
    ink: '#292524',
    accents: ['#EA580C', '#D97706', '#0D9488', '#FED7AA'],
  },
  {
    id: 'style-midnight-gold',
    name: 'Midnight Luxe',
    displayFont: 'Playfair Display',
    bodyFont: 'Manrope',
    background: '#0F172A',
    ink: '#F8FAFC',
    accents: ['#F59E0B', '#38BDF8', '#E2E8F0', '#1E293B'],
  },
  {
    id: 'style-botanical-sage',
    name: 'Botanical Sage',
    displayFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
    background: '#F2F7F4',
    ink: '#064E3B',
    accents: ['#059669', '#10B981', '#F59E0B', '#D1FAE5'],
  },
  {
    id: 'style-pop-acid',
    name: 'Poster Pop',
    displayFont: 'Bebas Neue',
    bodyFont: 'Space Grotesk',
    background: '#FEFCE8',
    ink: '#18181B',
    accents: ['#EC4899', '#2563EB', '#FACC15', '#8B5CF6'],
  },
  {
    id: 'style-retro-candy',
    name: 'Retro Mint',
    displayFont: 'Bricolage Grotesque',
    bodyFont: 'Outfit',
    background: '#FFF1F2',
    ink: '#1E1B4B',
    accents: ['#E11D48', '#14B8A6', '#F97316', '#FBCFE8'],
  },
  {
    id: 'style-mono-minimal',
    name: 'Swiss Mono',
    displayFont: 'Syne',
    bodyFont: 'IBM Plex Mono',
    background: '#FFFFFF',
    ink: '#09090B',
    accents: ['#EF4444', '#18181B', '#71717A', '#E4E4E7'],
  },
  {
    id: 'style-ocean-calm',
    name: 'Deep Lagoon',
    displayFont: 'Outfit',
    bodyFont: 'Nunito',
    background: '#ECFEFF',
    ink: '#083344',
    accents: ['#0284C7', '#0D9488', '#F59E0B', '#BAE6FD'],
  },
];

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

function wcagContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function ensureReadableColor(
  candidate: string,
  background: string,
  preferredInk: string,
  minRatio: number
): string {
  if (wcagContrastRatio(candidate, background) >= minRatio) {
    return candidate;
  }
  if (wcagContrastRatio(preferredInk, background) >= minRatio) {
    return preferredInk;
  }
  return wcagContrastRatio('#0F172A', background) >= wcagContrastRatio('#FFFFFF', background)
    ? '#0F172A'
    : '#FFFFFF';
}

function collectTextSizes(layers: LayerItem[], out: number[] = []): number[] {
  for (const layer of layers) {
    if (layer.type === 'group') {
      collectTextSizes(layer.children, out);
    } else if (layer.type === 'text') {
      out.push(layer.fontSize);
    }
  }
  return out;
}

function applyStyleToLayer(
  layer: LayerItem,
  style: StudioStylePreset,
  effectiveBg: string,
  palettePool: string[],
  idxRef: { value: number },
  applyFonts: boolean,
  displayThreshold: number
): LayerItem {
  const pickColor = (offset = 0) => palettePool[(idxRef.value + offset) % palettePool.length];
  idxRef.value += 1;

  if (layer.type === 'group') {
    return {
      ...layer,
      children: layer.children.map((child) =>
        applyStyleToLayer(child, style, effectiveBg, palettePool, idxRef, applyFonts, displayThreshold)
      ),
    };
  }

  if (layer.type === 'text') {
    const isDisplay = layer.fontSize >= displayThreshold || layer.fontWeight >= 700;
    const minContrast = layer.fontSize >= 32 ? 3.0 : 4.5;
    // Allow accent color on select headlines only if it actually passes WCAG contrast
    const tryAccent = isDisplay && idxRef.value % 3 === 1;
    const candidateColor = tryAccent ? style.accents[0] : style.ink;
    const textColor = ensureReadableColor(candidateColor, effectiveBg, style.ink, minContrast);
    const accentEffectColor = ensureReadableColor(style.accents[1], effectiveBg, style.accents[0], 2.2);

    return {
      ...layer,
      fontFamily: applyFonts ? (isDisplay ? style.displayFont : style.bodyFont) : layer.fontFamily,
      fill: { type: 'solid', color: textColor },
      textEffect: layer.textEffect
        ? { ...layer.textEffect, accentColor: accentEffectColor }
        : layer.textEffect,
    };
  }

  if (layer.type === 'shape') {
    // Avoid picking a shape color that vanishes into the background
    let fillCandidate = pickColor(0);
    if (wcagContrastRatio(fillCandidate, effectiveBg) < 1.25) {
      fillCandidate =
        palettePool.find((c) => wcagContrastRatio(c, effectiveBg) >= 1.35) ?? style.ink;
    }
    return {
      ...layer,
      fill: { type: 'solid', color: fillCandidate },
      strokeColor: ensureReadableColor(style.ink, effectiveBg, style.ink, 2.0),
    };
  }

  if (layer.type === 'svg') {
    const origColors = extractSvgColors(layer.originalSvgMarkup);
    if (origColors.length > 0) {
      const nextMap: Record<string, string> = {};
      origColors.forEach((orig, i) => {
        nextMap[orig] =
          i === 0
            ? ensureReadableColor(style.ink, effectiveBg, style.ink, 3.0)
            : palettePool[(idxRef.value + i) % palettePool.length];
      });
      return {
        ...layer,
        colorMap: nextMap,
        monochromeTint: null,
        svgMarkup: applySvgRecoloring(layer.originalSvgMarkup, nextMap, null),
      };
    }
    const tint = ensureReadableColor(pickColor(0), effectiveBg, style.ink, 2.0);
    return {
      ...layer,
      monochromeTint: tint,
      svgMarkup: applySvgRecoloring(layer.originalSvgMarkup, layer.colorMap, tint),
    };
  }

  if (layer.type === 'frame') {
    const isLightBg = relativeLuminance(effectiveBg) > 0.5;
    return {
      ...layer,
      backgroundColor: isLightBg ? '#FFFFFF' : '#1E293B',
    };
  }

  if (layer.type === 'chart') {
    return {
      ...layer,
      fontFamily: applyFonts ? style.bodyFont : layer.fontFamily,
      textColor: ensureReadableColor(style.ink, effectiveBg, style.ink, 4.5),
      items: layer.items.map((it, i) => ({
        ...it,
        color: palettePool[(idxRef.value + i) % palettePool.length],
      })),
    };
  }

  if (layer.type === 'brush') {
    return {
      ...layer,
      strokes: layer.strokes.map((st, i) =>
        st.brushKind === 'eraser'
          ? st
          : { ...st, color: palettePool[(idxRef.value + i) % palettePool.length] }
      ),
    };
  }

  return layer;
}

export function applyStudioStyleToDocument(
  doc: DesignDocument,
  style: StudioStylePreset,
  shuffleSeed = 0,
  options: { applyFonts?: boolean } = {}
): DesignDocument {
  const applyFonts = options.applyFonts ?? true;
  const rawPool = [...style.accents, style.ink];
  const shift = ((shuffleSeed % rawPool.length) + rawPool.length) % rawPool.length;
  const palettePool = [...rawPool.slice(shift), ...rawPool.slice(0, shift)];

  // Rotate background cleanly through harmonious light, tinted, accent, and dark variants
  const bgChoices = [style.background, style.accents[3], style.accents[0], style.ink];
  const nextBg = shuffleSeed === 0 ? style.background : bgChoices[shuffleSeed % bgChoices.length];

  // Guarantee primary ink achieves strong WCAG contrast against the chosen background
  const guaranteedInk = ensureReadableColor(style.ink, nextBg, style.background, 4.5);
  const effectiveStyle: StudioStylePreset = {
    ...style,
    ink: guaranteedInk,
  };

  // Derive optical display-font threshold from the actual sizes present in this design
  const sizes = collectTextSizes(doc.layers).sort((a, b) => b - a);
  const displayThreshold =
    sizes.length >= 2
      ? Math.max(24, Math.min(sizes[0], (sizes[0] + sizes[sizes.length - 1]) * 0.56))
      : 36;

  const idxRef = { value: shuffleSeed };

  return {
    ...doc,
    transparentBackground: false,
    background: { type: 'solid', color: nextBg },
    layers: doc.layers.map((layer) =>
      applyStyleToLayer(
        layer,
        effectiveStyle,
        nextBg,
        palettePool,
        idxRef,
        applyFonts,
        displayThreshold
      )
    ),
  };
}
