import { generateSurfaceTextureDataUrl, OfflineSurfaceTextureId } from '../engine/proceduralTextures';
import { getSvgDimensions } from '../engine/svgUtils';
import {
  DEFAULT_FILTERS,
  GradientSpec,
  LayerItem,
  PaintFill,
  ShapeLayer,
  SvgAssetLayer,
  TextLayer,
} from '../types/studio';
import { OFFLINE_VECTOR_ASSETS } from './vectors';

export const vec = (id: string): string =>
  OFFLINE_VECTOR_ASSETS.find((v) => v.id === id)?.svgMarkup ?? '';

export function texFill(
  id: OfflineSurfaceTextureId,
  label: string,
  opts?: { scale?: number; opacity?: number; tintColor?: string; fit?: 'tile' | 'cover' }
): PaintFill {
  return {
    type: 'texture',
    texture: {
      srcDataUrl: generateSurfaceTextureDataUrl(id),
      label,
      scale: opts?.scale ?? 1,
      offsetX: 0,
      offsetY: 0,
      opacity: opts?.opacity ?? 1,
      tintColor: opts?.tintColor,
      fit: opts?.fit ?? 'tile',
    },
  };
}

export function gradFill(
  kind: 'linear' | 'radial',
  angle: number,
  stops: Array<[number, string]>
): PaintFill {
  const gradient: GradientSpec = {
    kind,
    angle,
    stops: stops.map(([offset, color], idx) => ({
      id: `st-${idx}`,
      offset,
      color,
    })),
  };
  return { type: 'gradient', gradient };
}

export function solidFill(color: string): PaintFill {
  return { type: 'solid', color };
}

export function makeText(
  id: string,
  name: string,
  opts: Partial<TextLayer>
): TextLayer {
  return {
    id,
    name,
    type: 'text',
    x: 100,
    y: 100,
    width: 600,
    height: 120,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    content: 'Headline',
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 72,
    fontWeight: 700,
    fontStyle: 'normal',
    underline: false,
    uppercase: false,
    textAlign: 'left',
    lineHeight: 1.12,
    letterSpacing: 0,
    fill: { type: 'solid', color: '#0F172A' },
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    shadowColor: 'rgba(15, 23, 42, 0.25)',
    shadowBlur: 0,
    backgroundColor: 'transparent',
    backgroundPadding: 14,
    ...opts,
  };
}

export function makeShape(
  id: string,
  name: string,
  opts: Partial<ShapeLayer>
): ShapeLayer {
  return {
    id,
    name,
    type: 'shape',
    shapeKind: 'rect',
    x: 100,
    y: 100,
    width: 300,
    height: 300,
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
    cornerRadius: 24,
    filters: { ...DEFAULT_FILTERS },
    ...opts,
  };
}

export function makeSvg(
  id: string,
  name: string,
  svgMarkup: string,
  opts: Partial<SvgAssetLayer> = {}
): SvgAssetLayer {
  const targetX = opts.x ?? 100;
  const targetY = opts.y ?? 100;
  const targetW = opts.width ?? 240;
  const targetH = opts.height ?? 240;
  const svgDims = getSvgDimensions(svgMarkup);
  const fitScale = Math.min(
    targetW / Math.max(1, svgDims.width),
    targetH / Math.max(1, svgDims.height)
  );
  const fittedW = Math.max(12, Math.round(svgDims.width * fitScale));
  const fittedH = Math.max(12, Math.round(svgDims.height * fitScale));
  const fittedX = Math.round(targetX + (targetW - fittedW) / 2);
  const fittedY = Math.round(targetY + (targetH - fittedH) / 2);

  return {
    id,
    name,
    type: 'svg',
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
    ...opts,
    x: fittedX,
    y: fittedY,
    width: fittedW,
    height: fittedH,
  };
}

/**
 * Bespoke offline SVG emblems crafted for activism, zines, housing, mutual aid & editorial posters
 */
export const CUSTOM_TPL_SVGS = {
  fist: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260" fill="none">
    <path d="M84 244V162L56 140V92C56 80 65 72 76 72C80 72 83 73 86 75V58C86 48 94 40 104 40C109 40 113 42 116 45V36C116 26 124 18 134 18C144 18 152 26 152 36V48C155 46 159 44 164 44C174 44 182 52 182 62V148L162 178V244H84Z" fill="#DC2626" stroke="#111827" stroke-width="8" stroke-linejoin="round"/>
    <path d="M84 114H158M96 142H144" stroke="#111827" stroke-width="8" stroke-linecap="round"/>
    <path d="M58 106L96 106C106 106 112 114 112 124C112 134 104 140 94 140H66" fill="#EF4444" stroke="#111827" stroke-width="8" stroke-linejoin="round"/>
  </svg>`,
  dove: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M36 144C54 112 88 94 128 96C146 66 172 46 206 38C194 64 186 86 184 106C198 112 208 124 210 140C192 138 176 144 166 156C148 180 112 194 74 184C52 178 38 164 36 144Z" fill="#FFFFFF" stroke="#0F172A" stroke-width="6" stroke-linejoin="round"/>
    <path d="M82 112C54 84 42 52 48 24C74 42 96 68 106 98" fill="#E0F2FE" stroke="#0F172A" stroke-width="6" stroke-linejoin="round"/>
    <path d="M188 128L216 148M198 136C204 124 214 118 224 120M192 146C184 156 184 168 192 176" stroke="#16A34A" stroke-width="6" stroke-linecap="round"/>
    <circle cx="176" cy="116" r="4" fill="#0F172A"/>
  </svg>`,
  houseSolidarity: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M26 114L120 32L214 114" stroke="#0F172A" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M52 104V206H188V104L120 44L52 104Z" fill="#FEF3C7" stroke="#0F172A" stroke-width="8" stroke-linejoin="round"/>
    <path d="M120 170C120 170 86 148 86 124C86 111 96 102 107 102C114 102 118 106 120 110C122 106 126 102 133 102C144 102 154 111 154 124C154 148 120 170 120 170Z" fill="#DC2626"/>
  </svg>`,
  heartHands: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M120 114C120 114 78 88 78 58C78 44 89 34 102 34C110 34 117 38 120 45C123 38 130 34 138 34C151 34 162 44 162 58C162 88 120 114 120 114Z" fill="#E11D48"/>
    <path d="M36 164L74 130L106 144L120 158L134 144L166 130L204 164L176 206H64L36 164Z" fill="#FDE047" stroke="#0F172A" stroke-width="7" stroke-linejoin="round"/>
  </svg>`,
  megaphoneSolid: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 220" fill="none">
    <path d="M40 94L166 38V166L40 122V94Z" fill="#FACC15" stroke="#0F172A" stroke-width="8" stroke-linejoin="round"/>
    <rect x="24" y="88" width="22" height="40" rx="6" fill="#0F172A"/>
    <path d="M62 128L80 188H56L42 126" fill="#EF4444" stroke="#0F172A" stroke-width="7" stroke-linejoin="round"/>
    <path d="M184 74L218 54M190 102H228M184 130L218 150" stroke="#EF4444" stroke-width="10" stroke-linecap="round"/>
  </svg>`,
  starburst24: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M120 8L136 52L172 22L166 68L212 58L186 98L232 112L190 134L224 168L176 168L192 214L148 192L142 236L114 198L86 232L82 184L38 196L56 152L12 142L48 112L16 80L64 82L52 34L96 58L120 8Z" fill="#FACC15" stroke="#0F172A" stroke-width="5" stroke-linejoin="round"/>
  </svg>`,
  globeHands: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <circle cx="120" cy="112" r="78" fill="#10B981" stroke="#0F172A" stroke-width="7"/>
    <path d="M74 86C94 76 112 94 102 116C94 132 72 134 62 120C54 108 60 92 74 86Z" fill="#065F46"/>
    <path d="M138 72C162 72 182 96 176 126C170 152 140 162 126 144C116 130 124 104 128 88C130 78 132 72 138 72Z" fill="#065F46"/>
    <path d="M36 168C58 200 94 218 120 218C146 218 182 200 204 168" stroke="#0F172A" stroke-width="12" stroke-linecap="round"/>
  </svg>`,
  musicNotes: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M84 172V62L188 40V150" stroke="#0F172A" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="62" cy="176" r="24" fill="#EC4899" stroke="#0F172A" stroke-width="8"/>
    <circle cx="166" cy="154" r="24" fill="#F59E0B" stroke="#0F172A" stroke-width="8"/>
  </svg>`,
  floralCrest: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <circle cx="120" cy="120" r="88" stroke="#0F172A" stroke-width="3" stroke-dasharray="6 6"/>
    <circle cx="120" cy="120" r="64" stroke="#0F172A" stroke-width="2"/>
    <path d="M120 44C132 72 132 92 120 120C108 92 108 72 120 44Z" fill="#0D9488"/>
    <path d="M120 196C132 168 132 148 120 120C108 148 108 168 120 196Z" fill="#0D9488"/>
    <path d="M44 120C72 108 92 108 120 120C92 132 72 132 44 120Z" fill="#14B8A6"/>
    <path d="M196 120C168 108 148 108 120 120C148 132 168 132 196 120Z" fill="#14B8A6"/>
    <circle cx="120" cy="120" r="14" fill="#F59E0B"/>
  </svg>`,
  zineStapleBox: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <rect x="20" y="20" width="200" height="200" fill="#FFFFFF" stroke="#0F172A" stroke-width="8"/>
    <path d="M16 54H48M16 186H48" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
    <path d="M20 20L220 220M220 20L20 220" stroke="#0F172A" stroke-width="2" stroke-dasharray="8 8" opacity="0.25"/>
  </svg>`,
  bicycle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" fill="none">
    <circle cx="56" cy="110" r="34" stroke="#0F172A" stroke-width="8"/>
    <circle cx="184" cy="110" r="34" stroke="#0F172A" stroke-width="8"/>
    <path d="M56 110L106 58H154L184 110M106 58L116 110H56M154 58L142 36H172M92 48H118" stroke="#10B981" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  seedSprout: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M120 202V104" stroke="#15803D" stroke-width="10" stroke-linecap="round"/>
    <path d="M120 132C78 132 48 102 52 62C92 58 122 88 120 132Z" fill="#22C55E" stroke="#0F172A" stroke-width="6"/>
    <path d="M120 110C162 110 192 80 188 40C148 36 118 66 120 110Z" fill="#16A34A" stroke="#0F172A" stroke-width="6"/>
    <path d="M64 202H176" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
  </svg>`,
  checkerStrip: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 48" fill="none">
    <rect x="0" y="0" width="24" height="24" fill="#0F172A"/><rect x="48" y="0" width="24" height="24" fill="#0F172A"/><rect x="96" y="0" width="24" height="24" fill="#0F172A"/><rect x="144" y="0" width="24" height="24" fill="#0F172A"/><rect x="192" y="0" width="24" height="24" fill="#0F172A"/><rect x="240" y="0" width="24" height="24" fill="#0F172A"/><rect x="288" y="0" width="24" height="24" fill="#0F172A"/><rect x="336" y="0" width="24" height="24" fill="#0F172A"/><rect x="384" y="0" width="24" height="24" fill="#0F172A"/><rect x="432" y="0" width="24" height="24" fill="#0F172A"/>
    <rect x="24" y="24" width="24" height="24" fill="#0F172A"/><rect x="72" y="24" width="24" height="24" fill="#0F172A"/><rect x="120" y="24" width="24" height="24" fill="#0F172A"/><rect x="168" y="24" width="24" height="24" fill="#0F172A"/><rect x="216" y="24" width="24" height="24" fill="#0F172A"/><rect x="264" y="24" width="24" height="24" fill="#0F172A"/><rect x="312" y="24" width="24" height="24" fill="#0F172A"/><rect x="360" y="24" width="24" height="24" fill="#0F172A"/><rect x="408" y="24" width="24" height="24" fill="#0F172A"/><rect x="456" y="24" width="24" height="24" fill="#0F172A"/>
  </svg>`,
  scalesJustice: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <path d="M120 30V202M78 202H162M48 68H192" stroke="#0F172A" stroke-width="10" stroke-linecap="round"/>
    <path d="M48 68L26 132H70L48 68ZM192 68L170 132H214L192 68Z" stroke="#0F172A" stroke-width="6" stroke-linejoin="round"/>
    <path d="M22 132C26 150 40 158 48 158C56 158 70 150 74 132H22ZM166 132C170 150 184 158 192 158C200 158 214 150 218 132H166Z" fill="#F59E0B"/>
  </svg>`,
  peaceV: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <circle cx="120" cy="120" r="88" stroke="#0F172A" stroke-width="14"/>
    <path d="M120 32V208M120 120L58 182M120 120L182 182" stroke="#0F172A" stroke-width="14" stroke-linecap="round"/>
  </svg>`,
  sunBurstRing: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">
    <circle cx="120" cy="120" r="46" fill="#F59E0B"/>
    <circle cx="120" cy="120" r="76" stroke="#F59E0B" stroke-width="10" stroke-dasharray="12 12"/>
    <circle cx="120" cy="120" r="102" stroke="#EA580C" stroke-width="4" stroke-dasharray="4 10"/>
  </svg>`,
};

export function makeBackdropFrame(
  id: string,
  w: number,
  h: number,
  inset: number,
  strokeColor: string,
  strokeWidth = 4,
  cornerRadius = 0
): LayerItem {
  return makeShape(id, 'Border Frame', {
    x: inset,
    y: inset,
    width: w - inset * 2,
    height: h - inset * 2,
    fill: { type: 'solid', color: 'rgba(255,255,255,0)' },
    strokeColor,
    strokeWidth,
    cornerRadius,
  });
}
