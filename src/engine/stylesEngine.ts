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

function applyStyleToLayer(
  layer: LayerItem,
  style: StudioStylePreset,
  palettePool: string[],
  idxRef: { value: number },
  applyFonts: boolean
): LayerItem {
  const pickColor = (offset = 0) => palettePool[(idxRef.value + offset) % palettePool.length];
  idxRef.value += 1;

  if (layer.type === 'group') {
    return {
      ...layer,
      children: layer.children.map((child) =>
        applyStyleToLayer(child, style, palettePool, idxRef, applyFonts)
      ),
    };
  }

  if (layer.type === 'text') {
    const isHeading = layer.fontSize >= 44 || layer.fontWeight >= 700;
    const useAccent = idxRef.value % 4 === 0;
    return {
      ...layer,
      fontFamily: applyFonts ? (isHeading ? style.displayFont : style.bodyFont) : layer.fontFamily,
      fill: { type: 'solid', color: useAccent ? style.accents[0] : style.ink },
      textEffect: layer.textEffect
        ? { ...layer.textEffect, accentColor: style.accents[1] }
        : layer.textEffect,
    };
  }

  if (layer.type === 'shape') {
    return {
      ...layer,
      fill: { type: 'solid', color: pickColor(0) },
      strokeColor: style.ink,
    };
  }

  if (layer.type === 'svg') {
    const origColors = extractSvgColors(layer.originalSvgMarkup);
    if (origColors.length > 0) {
      const nextMap: Record<string, string> = {};
      origColors.forEach((orig, i) => {
        nextMap[orig] = i === 0 ? style.ink : palettePool[(idxRef.value + i) % palettePool.length];
      });
      return {
        ...layer,
        colorMap: nextMap,
        monochromeTint: null,
        svgMarkup: applySvgRecoloring(layer.originalSvgMarkup, nextMap, null),
      };
    }
    return {
      ...layer,
      monochromeTint: pickColor(0),
      svgMarkup: applySvgRecoloring(layer.originalSvgMarkup, layer.colorMap, pickColor(0)),
    };
  }

  if (layer.type === 'frame') {
    return {
      ...layer,
      backgroundColor: style.background === '#FFFFFF' ? '#F1F5F9' : '#FFFFFF',
    };
  }

  if (layer.type === 'chart') {
    return {
      ...layer,
      fontFamily: applyFonts ? style.bodyFont : layer.fontFamily,
      textColor: style.ink,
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
        st.brushKind === 'eraser' ? st : { ...st, color: palettePool[(idxRef.value + i) % palettePool.length] }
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

  // On shuffleSeed > 0, rotate background through soft palette variants cleanly
  const bgChoices = [style.background, style.accents[3], style.accents[0], style.ink];
  const nextBg = shuffleSeed === 0 ? style.background : bgChoices[shuffleSeed % bgChoices.length];

  // Ensure ink contrasts with nextBg if background became dark ink
  const effectiveStyle: StudioStylePreset =
    nextBg === style.ink
      ? { ...style, ink: style.background }
      : nextBg === style.accents[0]
      ? { ...style, ink: '#FFFFFF' }
      : style;

  const idxRef = { value: shuffleSeed };

  return {
    ...doc,
    transparentBackground: false,
    background: { type: 'solid', color: nextBg },
    layers: doc.layers.map((layer) =>
      applyStyleToLayer(layer, effectiveStyle, palettePool, idxRef, applyFonts)
    ),
  };
}
