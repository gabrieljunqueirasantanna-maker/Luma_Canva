import { FrameCell, FrameLayer, FramePresetKind, DEFAULT_FILTERS } from '../types/studio';

export interface FramePresetDefinition {
  kind: FramePresetKind;
  label: string;
  category: 'frame' | 'grid';
  defaultAspect: number; // w / h
  defaultGap: number;
  defaultRadius: number;
  defaultBg: string;
  cells: Array<Omit<FrameCell, 'id'>>;
}

export const FRAME_PRESETS: FramePresetDefinition[] = [
  {
    kind: 'polaroid',
    label: 'Polaroid',
    category: 'frame',
    defaultAspect: 0.84,
    defaultGap: 18,
    defaultRadius: 6,
    defaultBg: '#FFFFFF',
    cells: [{ x: 0, y: 0, w: 1, h: 0.82, shape: 'rect' }],
  },
  {
    kind: 'arch',
    label: 'Arch Frame',
    category: 'frame',
    defaultAspect: 0.78,
    defaultGap: 0,
    defaultRadius: 0,
    defaultBg: '#E2E8F0',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'arch' }],
  },
  {
    kind: 'circle',
    label: 'Circle Frame',
    category: 'frame',
    defaultAspect: 1,
    defaultGap: 0,
    defaultRadius: 0,
    defaultBg: '#E2E8F0',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'circle' }],
  },
  {
    kind: 'blob',
    label: 'Blob Frame',
    category: 'frame',
    defaultAspect: 1,
    defaultGap: 0,
    defaultRadius: 0,
    defaultBg: '#E2E8F0',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'blob' }],
  },
  {
    kind: 'star',
    label: 'Star Frame',
    category: 'frame',
    defaultAspect: 1,
    defaultGap: 0,
    defaultRadius: 0,
    defaultBg: '#E2E8F0',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'star' }],
  },
  {
    kind: 'torn',
    label: 'Torn Paper',
    category: 'frame',
    defaultAspect: 0.9,
    defaultGap: 0,
    defaultRadius: 0,
    defaultBg: '#FFFFFF',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'torn' }],
  },
  {
    kind: 'phone',
    label: 'Phone Mockup',
    category: 'frame',
    defaultAspect: 0.54,
    defaultGap: 14,
    defaultRadius: 28,
    defaultBg: '#0F172A',
    cells: [{ x: 0, y: 0, w: 1, h: 1, shape: 'rect' }],
  },
  {
    kind: 'browser',
    label: 'Browser Card',
    category: 'frame',
    defaultAspect: 1.35,
    defaultGap: 10,
    defaultRadius: 14,
    defaultBg: '#FFFFFF',
    cells: [{ x: 0, y: 0.14, w: 1, h: 0.86, shape: 'rect' }],
  },
  {
    kind: 'grid-2h',
    label: '2-Up Split',
    category: 'grid',
    defaultAspect: 1.35,
    defaultGap: 12,
    defaultRadius: 12,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 1, shape: 'rect' },
      { x: 0.5, y: 0, w: 0.5, h: 1, shape: 'rect' },
    ],
  },
  {
    kind: 'grid-2v',
    label: '2-Stack Grid',
    category: 'grid',
    defaultAspect: 0.85,
    defaultGap: 12,
    defaultRadius: 12,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.5, shape: 'rect' },
      { x: 0, y: 0.5, w: 1, h: 0.5, shape: 'rect' },
    ],
  },
  {
    kind: 'grid-3',
    label: '3-Up Mosaic',
    category: 'grid',
    defaultAspect: 1.25,
    defaultGap: 12,
    defaultRadius: 12,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 0.55, h: 1, shape: 'rect' },
      { x: 0.55, y: 0, w: 0.45, h: 0.5, shape: 'rect' },
      { x: 0.55, y: 0.5, w: 0.45, h: 0.5, shape: 'rect' },
    ],
  },
  {
    kind: 'grid-bento',
    label: '3-Up Bento',
    category: 'grid',
    defaultAspect: 1,
    defaultGap: 12,
    defaultRadius: 16,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 1, h: 0.55, shape: 'rect' },
      { x: 0, y: 0.55, w: 0.5, h: 0.45, shape: 'rect' },
      { x: 0.5, y: 0.55, w: 0.5, h: 0.45, shape: 'rect' },
    ],
  },
  {
    kind: 'grid-4',
    label: '2×2 Collage',
    category: 'grid',
    defaultAspect: 1,
    defaultGap: 12,
    defaultRadius: 12,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 0.5, h: 0.5, shape: 'rect' },
      { x: 0.5, y: 0, w: 0.5, h: 0.5, shape: 'rect' },
      { x: 0, y: 0.5, w: 0.5, h: 0.5, shape: 'rect' },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5, shape: 'rect' },
    ],
  },
  {
    kind: 'grid-6',
    label: '6-Photo Strip',
    category: 'grid',
    defaultAspect: 1.4,
    defaultGap: 10,
    defaultRadius: 10,
    defaultBg: '#FFFFFF',
    cells: [
      { x: 0, y: 0, w: 1 / 3, h: 0.5, shape: 'rect' },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 0.5, shape: 'rect' },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5, shape: 'rect' },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5, shape: 'rect' },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5, shape: 'rect' },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5, shape: 'rect' },
    ],
  },
];

export function createFrameLayer(
  preset: FramePresetDefinition,
  docWidth: number,
  docHeight: number
): FrameLayer {
  const maxBase = Math.round(Math.min(docWidth, docHeight) * 0.58);
  const width =
    preset.defaultAspect >= 1 ? maxBase : Math.max(120, Math.round(maxBase * preset.defaultAspect));
  const height =
    preset.defaultAspect >= 1 ? Math.max(120, Math.round(maxBase / preset.defaultAspect)) : maxBase;

  const ts = Date.now();
  return {
    id: `layer-frame-${ts}-${Math.random().toString(36).slice(2, 5)}`,
    name: preset.label,
    type: 'frame',
    frameKind: preset.kind,
    x: Math.round((docWidth - width) / 2),
    y: Math.round((docHeight - height) / 2),
    width,
    height,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    gap: preset.defaultGap,
    cornerRadius: preset.defaultRadius,
    backgroundColor: preset.defaultBg,
    cells: preset.cells.map((c, idx) => ({
      ...c,
      id: `cell-${ts}-${idx}`,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    })),
    filters: { ...DEFAULT_FILTERS },
  };
}

export function computeFrameCellRect(
  frame: Pick<FrameLayer, 'width' | 'height' | 'gap' | 'frameKind'>,
  cell: FrameCell
): { x: number; y: number; w: number; h: number } {
  const g = Math.max(0, frame.gap);
  const outerPad =
    frame.frameKind === 'polaroid' ||
    frame.frameKind === 'phone' ||
    frame.frameKind === 'browser'
      ? Math.max(8, g)
      : g;
  const innerX = outerPad / 2;
  const innerY = outerPad / 2;
  const innerW = Math.max(20, frame.width - outerPad);
  const innerH = Math.max(20, frame.height - outerPad);

  const halfGap = g / 2;
  const cx = innerX + cell.x * innerW + halfGap;
  const cy = innerY + cell.y * innerH + halfGap;
  const cw = Math.max(10, cell.w * innerW - g);
  const ch = Math.max(10, cell.h * innerH - g);
  return { x: cx, y: cy, w: cw, h: ch };
}
