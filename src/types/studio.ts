export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export const BLEND_MODES: Array<{ value: BlendMode; label: string }> = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

export interface GradientStop {
  id: string;
  offset: number; // 0 to 1
  color: string;
}

export interface GradientSpec {
  kind: 'linear' | 'radial';
  angle: number; // degrees for linear
  stops: GradientStop[];
}

export interface TextureFillSpec {
  srcDataUrl: string;
  label?: string;
  scale: number; // 0.25 to 3
  offsetX: number; // -200 to 200
  offsetY: number; // -200 to 200
  opacity?: number; // 0 to 1
  fit?: 'tile' | 'cover';
  tintColor?: string;
}

export type PaintFill =
  | { type: 'solid'; color: string }
  | { type: 'gradient'; gradient: GradientSpec }
  | { type: 'texture'; texture: TextureFillSpec };

export type AnyPaint = string | PaintFill;

export type LayerMask = 'none' | 'rounded' | 'circle' | 'pill' | 'diamond' | 'star' | 'arch';

export interface ImageFilters {
  brightness: number; // 100 default (0 - 200)
  contrast: number; // 100 default (0 - 200)
  saturation: number; // 100 default (0 - 200)
  hue: number; // 0 default (-180 - 180)
  blur: number; // 0 default (0 - 20)
  sepia: number; // 0 default (0 - 100)
  grayscale: number; // 0 default (0 - 100)
  invert: number; // 0 default (0 - 100)
  tintColor: string;
  tintStrength: number; // 0 default (0 - 100)
}

export const DEFAULT_FILTERS: ImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  sepia: 0,
  grayscale: 0,
  invert: 0,
  tintColor: '#2563EB',
  tintStrength: 0,
};

export interface LayerOutline {
  width: number; // 0 to 40
  color: AnyPaint;
}

export interface LayerDropShadow {
  enabled: boolean;
  color: string;
  blur: number; // 0 to 60
  offsetX: number; // -40 to 40
  offsetY: number; // -40 to 40
}

export type TextEffectKind = 'none' | 'lift' | 'hollow' | 'echo' | 'splice' | 'neon' | 'glitch';

export interface TextEffectSpec {
  kind: TextEffectKind;
  intensity: number; // 0 to 100
  offset: number; // 1 to 24
  accentColor: AnyPaint;
}

export interface LayerMaskSpec {
  dataUrl: string;
  enabled: boolean;
  inverted: boolean;
  linked: boolean;
}

export type LayerAnimationKind =
  | 'none'
  | 'fade'
  | 'rise'
  | 'pan'
  | 'wipe'
  | 'baseline'
  | 'block'
  | 'pop'
  | 'breathe'
  | 'drift'
  | 'zoom-in'
  | 'drop'
  | 'flip-in'
  | 'stomp'
  | 'tumble'
  | 'scrapbook'
  | 'elastic-slide'
  | 'swing'
  | 'typewriter'
  | 'neon'
  | 'blur-in'
  | 'glitch'
  | 'hologram'
  | 'warp'
  | 'iris';

export type LayerEmphasisKind =
  | 'none'
  | 'pulse'
  | 'float'
  | 'spin'
  | 'wiggle'
  | 'heartbeat';

export type LayerExitKind = 'none' | 'fade' | 'sink' | 'zoom-out' | 'slide-out';

export type AnimationDirection = 'up' | 'down' | 'left' | 'right';
export type AnimationOrderMode = 'with-previous' | 'after-previous' | 'on-click';
export type AnimationEasing = 'ease-out' | 'spring' | 'smooth' | 'snappy';

export interface LayerAnimationSpec {
  enter: LayerAnimationKind;
  direction: AnimationDirection;
  durationMs: number; // 250..2500
  delayMs: number; // 0..5000
  intensity: number; // 15..100
  easing: AnimationEasing;
  orderMode: AnimationOrderMode;
  emphasis: LayerEmphasisKind;
  exit?: LayerExitKind;
  sequenceOrder?: number;
}

export type PageTransitionKind =
  | 'none'
  | 'dissolve'
  | 'slide'
  | 'color-wipe'
  | 'line-wipe'
  | 'match-move'
  | 'stack'
  | 'circle-zoom'
  | 'flip';

export interface PageTransitionSpec {
  kind: PageTransitionKind;
  direction: AnimationDirection;
  durationMs: number; // 250..2200
  color?: string;
}

export type PageAnimationPresetId =
  | 'none'
  | 'professional'
  | 'futurist'
  | 'sleek'
  | 'corporate'
  | 'editorial'
  | 'kinetic'
  | 'fun'
  | 'minimal'
  | 'breathe'
  | 'party'
  | 'luxury'
  | 'tech-launch'
  | 'retro-pop'
  | 'spotlight'
  | 'dynamic-duo'
  | 'zen-calm';

export type PresentationModeKind = 'standard' | 'autoplay' | 'presenter';

export interface BaseLayer {
  id: string;
  name: string;
  type:
    | 'text'
    | 'image'
    | 'svg'
    | 'shape'
    | 'brush'
    | 'group'
    | 'frame'
    | 'chart'
    | 'raster'
    | 'adjustment'
    | 'video';
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  flipX: boolean;
  flipY: boolean;
  opacity: number; // 0 to 1
  blendMode: BlendMode;
  visible: boolean;
  locked: boolean;
  mask: LayerMask;
  outline?: LayerOutline;
  dropShadow?: LayerDropShadow;
  clippedToPrevious?: boolean;
  layerMask?: LayerMaskSpec;
  animation?: LayerAnimationSpec;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  underline: boolean;
  uppercase: boolean;
  textAlign: 'left' | 'center' | 'right';
  lineHeight: number;
  letterSpacing: number;
  fill: PaintFill;
  strokeColor: AnyPaint;
  strokeWidth: number;
  shadowColor: string;
  shadowBlur: number;
  backgroundColor: AnyPaint;
  backgroundPadding: number;
  curveAngle?: number; // -360 to 360 degrees (0 = straight)
  curveStartAngle?: number; // -180 to 180 degrees rotation offset
  textEffect?: TextEffectSpec;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  srcDataUrl: string;
  originalSrcDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  filters: ImageFilters;
  cornerRadius: number;
  crop: {
    x: number; // 0 to 1 normalized
    y: number;
    w: number;
    h: number;
  };
}

export type ClipartAnimationKind =
  | 'none'
  | 'bob'
  | 'spin'
  | 'wiggle'
  | 'pulse'
  | 'bounce'
  | 'sparkle'
  | 'sway';

export interface ClipartAnimationSpec {
  kind: ClipartAnimationKind;
  speed?: number; // 0.4..2.5 (1 default)
}

export interface SvgAssetLayer extends BaseLayer {
  type: 'svg';
  svgMarkup: string;
  originalSvgMarkup: string;
  colorMap: Record<string, string>;
  monochromeTint: string | null;
  paintMap?: Record<string, PaintFill>;
  monochromePaint?: PaintFill | null;
  filters: ImageFilters;
  clipartAnim?: ClipartAnimationSpec;
}

export interface VideoLayer extends BaseLayer {
  type: 'video';
  mediaId: string;
  srcUrl?: string;
  posterDataUrl?: string;
  naturalWidth: number;
  naturalHeight: number;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  volume: number;
  muted: boolean;
  loop: boolean;
  playing?: boolean;
  filters: ImageFilters;
  cornerRadius: number;
}

export type ShapeKind =
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'star'
  | 'hexagon'
  | 'diamond'
  | 'arrow'
  | 'badge'
  | 'blob'
  | 'line';

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shapeKind: ShapeKind;
  fill: PaintFill;
  strokeColor: AnyPaint;
  strokeWidth: number;
  cornerRadius: number;
  filters: ImageFilters;
}

export type BrushKind =
  | 'pen'
  | 'marker'
  | 'highlighter'
  | 'calligraphy'
  | 'airbrush'
  | 'charcoal'
  | 'neon'
  | 'dashed'
  | 'dotted'
  | 'eraser'
  | 'custom';

export type BrushTipShape =
  | 'round'
  | 'chisel'
  | 'square'
  | 'spray'
  | 'airbrush'
  | 'bristle'
  | 'charcoal'
  | 'glow'
  | 'dots'
  | 'ribbon'
  | 'splatter';

export interface CustomBrushConfig {
  tipShape: BrushTipShape;
  spacing: number; // 0.05 to 2.5
  scatter: number; // 0 to 40
  nibAngle: number; // -90 to 90 deg
  hardness: number; // 0 to 100
  dashGap: number; // 0 to 40
  flow?: number; // 0.05 to 1
  density?: number; // 1 to 24
  taper?: number; // 0 to 100
  sizeJitter?: number; // 0 to 100
  softness?: number; // 0 to 100
  followStrokeAngle?: boolean;
}

export interface CustomBrushPreset {
  id: string;
  name: string;
  color: string;
  size: number;
  opacity: number;
  config: CustomBrushConfig;
}

export interface BrushPoint {
  x: number;
  y: number;
}

export interface BrushStroke {
  id: string;
  points: BrushPoint[];
  color: string;
  size: number;
  opacity: number;
  brushKind: BrushKind;
  customConfig?: CustomBrushConfig;
}

export interface BrushLayer extends BaseLayer {
  type: 'brush';
  strokes: BrushStroke[];
  filters: ImageFilters;
}

export type FramePresetKind =
  | 'polaroid'
  | 'arch'
  | 'phone'
  | 'browser'
  | 'blob'
  | 'circle'
  | 'star'
  | 'torn'
  | 'grid-2h'
  | 'grid-2v'
  | 'grid-3'
  | 'grid-4'
  | 'grid-bento'
  | 'grid-6';

export interface FrameCell {
  id: string;
  x: number; // normalized 0..1 inside frame inner box
  y: number;
  w: number;
  h: number;
  shape?: 'rect' | 'circle' | 'arch' | 'blob' | 'star' | 'torn';
  srcDataUrl?: string;
  naturalWidth?: number;
  naturalHeight?: number;
  zoom?: number; // 1 to 2.5
  offsetX?: number; // -0.5 to 0.5
  offsetY?: number; // -0.5 to 0.5
}

export interface FrameLayer extends BaseLayer {
  type: 'frame';
  frameKind: FramePresetKind;
  gap: number;
  cornerRadius: number;
  backgroundColor: AnyPaint;
  cells: FrameCell[];
  filters: ImageFilters;
}

export type ChartKind = 'bar' | 'line' | 'donut';

export interface ChartDataItem {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface ChartLayer extends BaseLayer {
  type: 'chart';
  chartKind: ChartKind;
  title: string;
  items: ChartDataItem[];
  showLabels: boolean;
  showValues: boolean;
  showGrid: boolean;
  textColor: string;
  fontFamily: string;
  backgroundColor: AnyPaint;
}

export interface PerspectiveCornerOffsets {
  tl: { dx: number; dy: number };
  tr: { dx: number; dy: number };
  br: { dx: number; dy: number };
  bl: { dx: number; dy: number };
}

export interface RasterLayer extends BaseLayer {
  type: 'raster';
  srcDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  alphaLock: boolean;
  filters: ImageFilters;
  perspectiveOffsets?: PerspectiveCornerOffsets;
}

export type AdjustmentKind =
  | 'curves'
  | 'levels'
  | 'hsl'
  | 'color-balance'
  | 'exposure'
  | 'gradient-map'
  | 'posterize'
  | 'threshold'
  | 'invert';

export interface CurvePoint {
  x: number; // 0 to 255
  y: number; // 0 to 255
}

export interface AdjustmentParams {
  curves?: {
    master: CurvePoint[];
    red: CurvePoint[];
    green: CurvePoint[];
    blue: CurvePoint[];
  };
  levels?: {
    channel: 'rgb' | 'r' | 'g' | 'b';
    inBlack: number; // 0..250
    gamma: number; // 0.1..3.0
    inWhite: number; // 5..255
    outBlack: number; // 0..255
    outWhite: number; // 0..255
  };
  hsl?: {
    hue: number; // -180..180
    saturation: number; // -100..100
    lightness: number; // -100..100
    colorize: boolean;
  };
  colorBalance?: {
    shadows: [number, number, number]; // -100..100 (C-R, M-G, Y-B)
    midtones: [number, number, number];
    highlights: [number, number, number];
  };
  exposure?: {
    exposure: number; // -2..2
    contrast: number; // -100..100
    highlights: number; // -100..100
    shadows: number; // -100..100
  };
  gradientMap?: {
    stops: GradientStop[];
  };
  posterizeLevels?: number; // 2..24
  thresholdLevel?: number; // 0..255
}

export interface AdjustmentLayer extends BaseLayer {
  type: 'adjustment';
  adjustmentKind: AdjustmentKind;
  params: AdjustmentParams;
}

export interface GroupLayer extends BaseLayer {
  type: 'group';
  children: LayerItem[];
}

export type LayerItem =
  | TextLayer
  | ImageLayer
  | SvgAssetLayer
  | ShapeLayer
  | BrushLayer
  | FrameLayer
  | ChartLayer
  | RasterLayer
  | AdjustmentLayer
  | VideoLayer
  | GroupLayer;

export interface CanvasGuide {
  id: string;
  axis: 'x' | 'y';
  pos: number; // document coordinate
}

export interface ProjectAttributionEntry {
  id: string;
  title: string;
  assetKind: string;
  author: string;
  sourceName: string;
  sourceUrl: string;
  licenseBadge: string;
  licenseName: string;
  licenseUrl: string;
  creditLine: string;
  addedAt: number;
}

export interface DesignPage {
  id: string;
  title: string;
  background: PaintFill;
  transparentBackground: boolean;
  layers: LayerItem[];
  guides?: CanvasGuide[];
  transition?: PageTransitionSpec;
  durationSec?: number;
  notes?: string;
  animationPresetId?: PageAnimationPresetId;
}

export interface DesignDocument {
  id: string;
  title: string;
  width: number;
  height: number;
  background: PaintFill;
  transparentBackground: boolean;
  layers: LayerItem[];
  guides?: CanvasGuide[];
  activeTransition?: PageTransitionSpec;
  pageDurationSec?: number;
  pageNotes?: string;
  pageAnimationPresetId?: PageAnimationPresetId;
  pages?: DesignPage[];
  activePageIndex?: number;
  attributions?: ProjectAttributionEntry[];
  updatedAt: number;
  thumbnailDataUrl?: string;
}

export interface TemplatePreset {
  id: string;
  title: string;
  description?: string;
  category: 'Social' | 'Stories' | 'Thumbnails' | 'Posters' | 'Slides' | 'Cards';
  width: number;
  height: number;
  background: PaintFill;
  layers: LayerItem[];
  isCustom?: boolean;
  isActivism?: boolean;
  styleTags?: string[];
}

export interface CustomFontRecord {
  id: string;
  family: string;
  fileName: string;
  format: string;
  dataUrl: string;
  addedAt: number;
}

export interface SavedPalette {
  id: string;
  name: string;
  colors: string[];
  gradients: GradientSpec[];
}

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'docx' | 'pptx' | 'mp4' | 'json';

export interface OnlineAssetResult {
  id: string;
  title: string;
  source: 'iconify' | 'wikimedia' | 'openverse';
  kind: 'svg' | 'image';
  previewUrl: string;
  assetUrl: string;
  license: string;
  licenseUrl?: string;
  sourceUrl?: string;
  author?: string;
  width?: number;
  height?: number;
}

export type StudioTab = 'templates' | 'text' | 'assets' | 'draw' | 'layers' | 'canvas';

export type StudioMode = 'design' | 'expert';

export type ExpertToolId =
  | 'transform'
  | 'perspective'
  | 'brush'
  | 'eraser'
  | 'smudge'
  | 'blur'
  | 'bucket'
  | 'gradient'
  | 'eyedropper'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso-free'
  | 'lasso-poly'
  | 'wand'
  | 'quick-mask'
  | 'clone'
  | 'heal'
  | 'liquify'
  | 'text'
  | 'shape';

export type ExpertBrushPresetId =
  | 'hard-pen'
  | 'soft-ink'
  | 'airbrush'
  | 'watercolor'
  | 'bristle-oil'
  | 'charcoal'
  | 'calligraphy'
  | 'marker'
  | 'neon-glow'
  | 'pixel-square';

export interface ExpertBrushSettings {
  presetId: ExpertBrushPresetId;
  color: string;
  secondaryColor: string;
  size: number; // 1..250
  opacity: number; // 0.01..1
  flow: number; // 0.05..1
  hardness: number; // 0..100
  spacing: number; // 0.04..1.5
  taper: number; // 0..100
  jitter: number; // 0..100
  stabilizer: number; // 0..10
  smudgeStrength: number; // 5..98
  blurStrength: number; // 10..100
  bucketTolerance: number; // 0..100
  bucketSampleAll: boolean;
  bucketContiguous: boolean;
  gradientKind: 'linear' | 'radial';
  gradientFadeToTransparent?: boolean;
  wandTolerance: number; // 0..100
  wandContiguous: boolean;
  wandSampleAll: boolean;
  selectionMode: 'replace' | 'add' | 'subtract';
  selectionFeather: number; // 0..40
  quickMaskErase?: boolean;
  cloneAligned: boolean;
  cloneSampleAll: boolean;
  liquifyMode: 'push' | 'pinch' | 'bloat' | 'twirl-cw' | 'twirl-ccw' | 'reconstruct';
  liquifyStrength: number; // 10..100
  brushBleedLayers?: boolean;
  bleedMix?: number; // 10..95
  smudgeSampleAll?: boolean;
  blurSampleAll?: boolean;
  eraserBleedLayers?: boolean;
  eyedropperSampleAll?: boolean;
  liquifySampleAll?: boolean;
  gradientBleedLayers?: boolean;
}

export type SymmetryRulerKind =
  | 'none'
  | 'mirror-v'
  | 'mirror-h'
  | 'mirror-angle'
  | 'radial'
  | 'straight'
  | 'ellipse';

export interface SymmetryRulerConfig {
  kind: SymmetryRulerKind;
  centerX: number; // 0..1 normalized
  centerY: number; // 0..1 normalized
  angleDeg: number; // -180..180
  radialCount: number; // 2..16
  radialMirror: boolean;
  guideRadius: number; // px for ellipse ruler
}

export interface ChannelVisibilityState {
  r: boolean;
  g: boolean;
  b: boolean;
  a: boolean;
}

export interface ExpertReferenceState {
  visible: boolean;
  mode: 'canvas' | 'image';
  imageDataUrl: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

