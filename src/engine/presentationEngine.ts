import { createCanvasFillStyle } from '../data/palettes';
import {
  AdjustmentLayer,
  AnimationDirection,
  AnimationEasing,
  DesignPage,
  LayerAnimationKind,
  LayerAnimationSpec,
  LayerEmphasisKind,
  LayerExitKind,
  LayerItem,
  PageAnimationPresetId,
  PageTransitionKind,
  PageTransitionSpec,
} from '../types/studio';
import { drawLayer } from './canvasRenderer';
import { applyAdjustmentLayerToContext } from './expertPixelEngine';

export const DEFAULT_LAYER_ANIMATION: LayerAnimationSpec = {
  enter: 'none',
  direction: 'up',
  durationMs: 700,
  delayMs: 0,
  intensity: 65,
  easing: 'ease-out',
  orderMode: 'with-previous',
  emphasis: 'none',
  exit: 'none',
};

export const DEFAULT_PAGE_TRANSITION: PageTransitionSpec = {
  kind: 'none',
  direction: 'left',
  durationMs: 650,
  color: '#2563EB',
};

export function normalizeLayerAnimation(anim?: LayerAnimationSpec): LayerAnimationSpec {
  if (!anim) return { ...DEFAULT_LAYER_ANIMATION };
  return {
    enter: anim.enter ?? 'none',
    direction: anim.direction ?? 'up',
    durationMs: Math.max(200, Math.min(3000, anim.durationMs ?? 700)),
    delayMs: Math.max(0, Math.min(6000, anim.delayMs ?? 0)),
    intensity: Math.max(10, Math.min(100, anim.intensity ?? 65)),
    easing: anim.easing ?? 'ease-out',
    orderMode: anim.orderMode ?? 'with-previous',
    emphasis: anim.emphasis ?? 'none',
    exit: anim.exit ?? 'none',
    sequenceOrder: typeof anim.sequenceOrder === 'number' ? anim.sequenceOrder : undefined,
  };
}

export function normalizePageTransition(tr?: PageTransitionSpec): PageTransitionSpec {
  if (!tr) return { ...DEFAULT_PAGE_TRANSITION };
  return {
    kind: tr.kind ?? 'none',
    direction: tr.direction ?? 'left',
    durationMs: Math.max(200, Math.min(2500, tr.durationMs ?? 650)),
    color: tr.color || '#2563EB',
  };
}

export type ElementAnimationCategory = 'Basic' | 'Motion' | 'Expressive' | 'Futuristic';

export interface ElementAnimationOption {
  id: LayerAnimationKind;
  label: string;
  category: ElementAnimationCategory;
  supportsDirection: boolean;
  defaultDurationMs: number;
  defaultEasing: AnimationEasing;
  summary: string;
}

export const ELEMENT_ANIMATION_PRESETS: ElementAnimationOption[] = [
  {
    id: 'none',
    label: 'None',
    category: 'Basic',
    supportsDirection: false,
    defaultDurationMs: 600,
    defaultEasing: 'ease-out',
    summary: 'Static element',
  },
  // Basic (6)
  {
    id: 'fade',
    label: 'Fade',
    category: 'Basic',
    supportsDirection: false,
    defaultDurationMs: 650,
    defaultEasing: 'smooth',
    summary: 'Soft opacity reveal',
  },
  {
    id: 'rise',
    label: 'Rise',
    category: 'Basic',
    supportsDirection: true,
    defaultDurationMs: 700,
    defaultEasing: 'ease-out',
    summary: 'Smooth slide & fade in',
  },
  {
    id: 'pan',
    label: 'Pan',
    category: 'Basic',
    supportsDirection: true,
    defaultDurationMs: 750,
    defaultEasing: 'snappy',
    summary: 'Directional sweep entrance',
  },
  {
    id: 'wipe',
    label: 'Wipe',
    category: 'Basic',
    supportsDirection: true,
    defaultDurationMs: 700,
    defaultEasing: 'snappy',
    summary: 'Clean directional mask reveal',
  },
  {
    id: 'baseline',
    label: 'Baseline',
    category: 'Basic',
    supportsDirection: true,
    defaultDurationMs: 680,
    defaultEasing: 'ease-out',
    summary: 'Crisp clipped headline reveal',
  },
  {
    id: 'block',
    label: 'Block',
    category: 'Basic',
    supportsDirection: true,
    defaultDurationMs: 760,
    defaultEasing: 'snappy',
    summary: 'Accent curtain wipe reveal',
  },
  // Motion (6)
  {
    id: 'pop',
    label: 'Pop',
    category: 'Motion',
    supportsDirection: false,
    defaultDurationMs: 620,
    defaultEasing: 'spring',
    summary: 'Elastic spring scale bounce',
  },
  {
    id: 'breathe',
    label: 'Breathe',
    category: 'Motion',
    supportsDirection: false,
    defaultDurationMs: 1100,
    defaultEasing: 'smooth',
    summary: 'Gentle organic zoom settle',
  },
  {
    id: 'drift',
    label: 'Drift',
    category: 'Motion',
    supportsDirection: true,
    defaultDurationMs: 1200,
    defaultEasing: 'smooth',
    summary: 'Long cinematic glide',
  },
  {
    id: 'zoom-in',
    label: 'Zoom In',
    category: 'Motion',
    supportsDirection: false,
    defaultDurationMs: 740,
    defaultEasing: 'ease-out',
    summary: 'Deep scale zoom arrival',
  },
  {
    id: 'drop',
    label: 'Drop In',
    category: 'Motion',
    supportsDirection: false,
    defaultDurationMs: 720,
    defaultEasing: 'spring',
    summary: 'Elevated drop with spring settle',
  },
  {
    id: 'flip-in',
    label: 'Flip',
    category: 'Motion',
    supportsDirection: true,
    defaultDurationMs: 760,
    defaultEasing: 'ease-out',
    summary: '3D card turn into view',
  },
  // Expressive (6)
  {
    id: 'stomp',
    label: 'Stomp',
    category: 'Expressive',
    supportsDirection: false,
    defaultDurationMs: 520,
    defaultEasing: 'snappy',
    summary: 'Bold heavy scale drop',
  },
  {
    id: 'tumble',
    label: 'Tumble',
    category: 'Expressive',
    supportsDirection: true,
    defaultDurationMs: 820,
    defaultEasing: 'spring',
    summary: 'Playful roll & settle in',
  },
  {
    id: 'scrapbook',
    label: 'Scrapbook',
    category: 'Expressive',
    supportsDirection: false,
    defaultDurationMs: 820,
    defaultEasing: 'snappy',
    summary: 'Stop-motion tilted snap frames',
  },
  {
    id: 'elastic-slide',
    label: 'Snap Slide',
    category: 'Expressive',
    supportsDirection: true,
    defaultDurationMs: 780,
    defaultEasing: 'spring',
    summary: 'Elastic overshoot directional glide',
  },
  {
    id: 'swing',
    label: 'Pendulum',
    category: 'Expressive',
    supportsDirection: true,
    defaultDurationMs: 840,
    defaultEasing: 'spring',
    summary: 'Pivoting pendulum settle',
  },
  {
    id: 'typewriter',
    label: 'Sweep Type',
    category: 'Expressive',
    supportsDirection: true,
    defaultDurationMs: 850,
    defaultEasing: 'smooth',
    summary: 'Progressive sweep with cursor glint',
  },
  // Futuristic (6)
  {
    id: 'neon',
    label: 'Neon',
    category: 'Futuristic',
    supportsDirection: false,
    defaultDurationMs: 750,
    defaultEasing: 'snappy',
    summary: 'Electric sign flicker on',
  },
  {
    id: 'blur-in',
    label: 'Focus In',
    category: 'Futuristic',
    supportsDirection: false,
    defaultDurationMs: 780,
    defaultEasing: 'smooth',
    summary: 'Soft lens blur into focus',
  },
  {
    id: 'glitch',
    label: 'Cyber Glitch',
    category: 'Futuristic',
    supportsDirection: false,
    defaultDurationMs: 640,
    defaultEasing: 'snappy',
    summary: 'Digital signal lock & snap',
  },
  {
    id: 'hologram',
    label: 'Hologram',
    category: 'Futuristic',
    supportsDirection: true,
    defaultDurationMs: 840,
    defaultEasing: 'ease-out',
    summary: 'Beam projection & scan materialize',
  },
  {
    id: 'warp',
    label: 'Hyper Warp',
    category: 'Futuristic',
    supportsDirection: true,
    defaultDurationMs: 680,
    defaultEasing: 'snappy',
    summary: 'Skewed light-speed deceleration',
  },
  {
    id: 'iris',
    label: 'Aperture',
    category: 'Futuristic',
    supportsDirection: false,
    defaultDurationMs: 760,
    defaultEasing: 'ease-out',
    summary: 'Radial circular iris reveal',
  },
];

export const EMPHASIS_ANIMATION_OPTIONS: Array<{
  id: LayerEmphasisKind;
  label: string;
}> = [
  { id: 'none', label: 'None' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'float', label: 'Float' },
  { id: 'wiggle', label: 'Wiggle' },
  { id: 'heartbeat', label: 'Heartbeat' },
  { id: 'spin', label: 'Slow Spin' },
];

export const EXIT_ANIMATION_OPTIONS: Array<{
  id: LayerExitKind;
  label: string;
}> = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade Out' },
  { id: 'sink', label: 'Sink Down' },
  { id: 'zoom-out', label: 'Zoom Out' },
  { id: 'slide-out', label: 'Slide Away' },
];

export interface PageTransitionOption {
  id: PageTransitionKind;
  label: string;
  supportsDirection: boolean;
  supportsColor: boolean;
  defaultDurationMs: number;
  description: string;
}

export const PAGE_TRANSITION_PRESETS: PageTransitionOption[] = [
  {
    id: 'none',
    label: 'None',
    supportsDirection: false,
    supportsColor: false,
    defaultDurationMs: 400,
    description: 'Instant cut between slides',
  },
  {
    id: 'dissolve',
    label: 'Dissolve',
    supportsDirection: false,
    supportsColor: false,
    defaultDurationMs: 650,
    description: 'Smooth cross-fade blend',
  },
  {
    id: 'slide',
    label: 'Slide',
    supportsDirection: true,
    supportsColor: false,
    defaultDurationMs: 650,
    description: 'Directional push transition',
  },
  {
    id: 'match-move',
    label: 'Match & Move',
    supportsDirection: false,
    supportsColor: false,
    defaultDurationMs: 850,
    description: 'Morphs matching elements seamlessly',
  },
  {
    id: 'stack',
    label: 'Stack',
    supportsDirection: true,
    supportsColor: false,
    defaultDurationMs: 680,
    description: 'Next slide glides cleanly on top',
  },
  {
    id: 'color-wipe',
    label: 'Color Wipe',
    supportsDirection: true,
    supportsColor: true,
    defaultDurationMs: 780,
    description: 'Accent color curtain sweep',
  },
  {
    id: 'line-wipe',
    label: 'Line Wipe',
    supportsDirection: true,
    supportsColor: true,
    defaultDurationMs: 700,
    description: 'Crisp sweeping reveal line',
  },
  {
    id: 'circle-zoom',
    label: 'Circle',
    supportsDirection: false,
    supportsColor: false,
    defaultDurationMs: 740,
    description: 'Iris zoom reveal from center',
  },
  {
    id: 'flip',
    label: 'Card Flip',
    supportsDirection: true,
    supportsColor: false,
    defaultDurationMs: 780,
    description: '3D-style slide card turn',
  },
];

export interface PageCombinationPreset {
  id: PageAnimationPresetId;
  label: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  recommendedTransition: PageTransitionKind;
}

export const PAGE_COMBINATION_PRESETS: PageCombinationPreset[] = [
  {
    id: 'none',
    label: 'None',
    tagline: 'Clear slide animations',
    accentHex: '#94A3B8',
    secondaryHex: '#E2E8F0',
    recommendedTransition: 'none',
  },
  {
    id: 'professional',
    label: 'Professional',
    tagline: 'Baseline titles · Wipe charts · Clean fades',
    accentHex: '#1D4ED8',
    secondaryHex: '#DBEAFE',
    recommendedTransition: 'slide',
  },
  {
    id: 'futurist',
    label: 'Futurist',
    tagline: 'Hologram titles · Hyper warp · Cyber accents',
    accentHex: '#06B6D4',
    secondaryHex: '#CFFAFE',
    recommendedTransition: 'line-wipe',
  },
  {
    id: 'sleek',
    label: 'Simple Sleek',
    tagline: 'Pan titles · Fade copy · Rise media',
    accentHex: '#2563EB',
    secondaryHex: '#DBEAFE',
    recommendedTransition: 'dissolve',
  },
  {
    id: 'editorial',
    label: 'Editorial Rise',
    tagline: 'Block headlines · Breathe visuals',
    accentHex: '#7C3AED',
    secondaryHex: '#EDE9FE',
    recommendedTransition: 'match-move',
  },
  {
    id: 'kinetic',
    label: 'Kinetic Bold',
    tagline: 'Stomp titles · Elastic slides · Block wipes',
    accentHex: '#EA580C',
    secondaryHex: '#FFEDD5',
    recommendedTransition: 'color-wipe',
  },
  {
    id: 'fun',
    label: 'Fun Party',
    tagline: 'Pop headlines · Scrapbook stickers · Drops',
    accentHex: '#EC4899',
    secondaryHex: '#FCE7F3',
    recommendedTransition: 'circle-zoom',
  },
  {
    id: 'minimal',
    label: 'Minimal Fade',
    tagline: 'Quiet focus-in & gentle staggered fades',
    accentHex: '#0EA5E9',
    secondaryHex: '#E0F2FE',
    recommendedTransition: 'dissolve',
  },
  {
    id: 'breathe',
    label: 'Cinematic',
    tagline: 'Slow zoom-in visuals & smooth drifts',
    accentHex: '#059669',
    secondaryHex: '#D1FAE5',
    recommendedTransition: 'stack',
  },
  {
    id: 'party',
    label: 'Neon Cyber',
    tagline: 'Neon flickers · Glitch locks · Pulse',
    accentHex: '#9333EA',
    secondaryHex: '#F3E8FF',
    recommendedTransition: 'flip',
  },
  {
    id: 'luxury',
    label: 'Luxury Gold',
    tagline: 'Focus titles · Silk drifts · Soft breathe',
    accentHex: '#B45309',
    secondaryHex: '#FEF3C7',
    recommendedTransition: 'dissolve',
  },
  {
    id: 'tech-launch',
    label: 'Tech Keynote',
    tagline: 'Zoom hero · Snap slides · Crisp baselines',
    accentHex: '#0284C7',
    secondaryHex: '#E0F2FE',
    recommendedTransition: 'match-move',
  },
  {
    id: 'retro-pop',
    label: 'Retro Scrapbook',
    tagline: 'Scrapbook snaps · Sweep type · Tumbles',
    accentHex: '#D97706',
    secondaryHex: '#FFEDD5',
    recommendedTransition: 'circle-zoom',
  },
  {
    id: 'spotlight',
    label: 'Dramatic Stage',
    tagline: 'Iris apertures · Stomp titles · Focus copy',
    accentHex: '#E11D48',
    secondaryHex: '#FFE4E6',
    recommendedTransition: 'stack',
  },
  {
    id: 'dynamic-duo',
    label: 'Split Story',
    tagline: 'Alternating pans · Block reveals · Wipes',
    accentHex: '#4F46E5',
    secondaryHex: '#E0E7FF',
    recommendedTransition: 'slide',
  },
  {
    id: 'zen-calm',
    label: 'Zen Calm',
    tagline: 'Floating visuals · Gentle fades · Breathe',
    accentHex: '#0D9488',
    secondaryHex: '#CCFBF1',
    recommendedTransition: 'dissolve',
  },
];

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutSine(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return Math.sin((x * Math.PI) / 2);
}

function easeOutQuint(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 5);
}

function easeOutBack(t: number, overshoot = 1.45): number {
  const x = Math.max(0, Math.min(1, t));
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

function applyEasing(t: number, easing: AnimationEasing): number {
  switch (easing) {
    case 'spring':
      return easeOutBack(t, 1.45);
    case 'smooth':
      return easeOutSine(t);
    case 'snappy':
      return easeOutQuint(t);
    case 'ease-out':
    default:
      return easeOutCubic(t);
  }
}

function dirVector(dir: AnimationDirection): { x: number; y: number } {
  switch (dir) {
    case 'up':
      return { x: 0, y: 1 }; // enters from bottom moving up
    case 'down':
      return { x: 0, y: -1 }; // enters from top moving down
    case 'left':
      return { x: 1, y: 0 }; // enters from right moving left
    case 'right':
      return { x: -1, y: 0 }; // enters from left moving right
  }
}

export function applyPageAnimationCombination(
  layers: LayerItem[],
  presetId: PageAnimationPresetId,
  staggerMs = 170
): LayerItem[] {
  if (presetId === 'none') {
    return layers.map((l) => ({
      ...l,
      animation: { ...DEFAULT_LAYER_ANIMATION },
    }));
  }

  // Compute reading-order rank (top-to-bottom, left-to-right) for visible visual layers
  const orderedIds = layers
    .filter((l) => l.visible && l.type !== 'adjustment')
    .slice()
    .sort((a, b) => {
      const bandA = Math.round(a.y / 80);
      const bandB = Math.round(b.y / 80);
      if (bandA !== bandB) return bandA - bandB;
      return a.x - b.x;
    })
    .map((l) => l.id);

  const rankMap = new Map<string, number>();
  orderedIds.forEach((id, idx) => rankMap.set(id, idx));

  return layers.map((layer) => {
    if (layer.type === 'adjustment') return layer;
    const rank = rankMap.get(layer.id) ?? 0;
    const delayMs = Math.min(2600, rank * staggerMs);
    const isHeading =
      layer.type === 'text' && (layer.fontSize >= 44 || layer.fontWeight >= 700 || rank === 0);
    const isText = layer.type === 'text';
    const isMedia =
      layer.type === 'image' || layer.type === 'frame' || layer.type === 'raster';
    const isChart = layer.type === 'chart';

    let spec: LayerAnimationSpec = {
      ...DEFAULT_LAYER_ANIMATION,
      delayMs,
    };

    switch (presetId) {
      case 'professional':
      case 'corporate':
        spec = {
          ...spec,
          enter: isHeading
            ? 'baseline'
            : isChart
            ? 'wipe'
            : isMedia
            ? 'rise'
            : isText
            ? 'fade'
            : 'pan',
          direction: isHeading ? 'up' : isMedia ? 'up' : rank % 2 === 0 ? 'right' : 'left',
          durationMs: isHeading ? 680 : 620,
          delayMs: Math.min(2400, rank * Math.min(staggerMs, 150)),
          easing: 'snappy',
          intensity: 55,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'futurist':
        spec = {
          ...spec,
          enter: isHeading
            ? 'hologram'
            : isMedia
            ? 'iris'
            : isChart
            ? 'wipe'
            : isText
            ? 'typewriter'
            : rank % 2 === 0
            ? 'glitch'
            : 'warp',
          direction: isText ? 'right' : rank % 2 === 0 ? 'right' : 'left',
          durationMs: isHeading ? 820 : 680,
          delayMs: Math.min(2600, rank * staggerMs),
          easing: 'snappy',
          intensity: 75,
          emphasis: !isText && rank % 3 === 1 ? 'pulse' : 'none',
          sequenceOrder: rank,
        };
        break;
      case 'sleek':
        spec = {
          ...spec,
          enter: isHeading ? 'pan' : isText ? 'fade' : isMedia ? 'rise' : 'pop',
          direction: isHeading ? 'right' : 'up',
          durationMs: isHeading ? 720 : 650,
          easing: 'ease-out',
          intensity: 55,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'editorial':
        spec = {
          ...spec,
          enter: isHeading ? 'block' : isText ? 'drift' : isMedia ? 'breathe' : 'wipe',
          direction: isHeading ? 'right' : 'up',
          durationMs: isMedia ? 1100 : 800,
          easing: 'smooth',
          intensity: 52,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'fun':
        spec = {
          ...spec,
          enter: isHeading ? 'pop' : isText ? 'drop' : isMedia ? 'scrapbook' : 'tumble',
          direction: rank % 2 === 0 ? 'left' : 'right',
          durationMs: 740,
          easing: 'spring',
          intensity: 75,
          emphasis: !isText && rank % 2 === 1 ? 'float' : 'none',
          sequenceOrder: rank,
        };
        break;
      case 'minimal':
        spec = {
          ...spec,
          enter: isHeading ? 'blur-in' : 'fade',
          direction: 'up',
          durationMs: 780,
          easing: 'smooth',
          intensity: 40,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'kinetic':
        spec = {
          ...spec,
          enter: isHeading ? 'stomp' : isText ? 'elastic-slide' : isMedia ? 'block' : 'swing',
          direction: rank % 2 === 0 ? 'right' : 'left',
          durationMs: 620,
          easing: 'snappy',
          intensity: 85,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'breathe':
        spec = {
          ...spec,
          enter: isMedia ? 'zoom-in' : isHeading ? 'rise' : 'drift',
          direction: 'up',
          durationMs: isMedia ? 1150 : 880,
          easing: 'smooth',
          intensity: 55,
          emphasis: isMedia ? 'pulse' : 'none',
          sequenceOrder: rank,
        };
        break;
      case 'party':
        spec = {
          ...spec,
          enter: isHeading ? 'neon' : isMedia ? 'flip-in' : isText ? 'typewriter' : 'glitch',
          direction: 'right',
          durationMs: 740,
          easing: 'spring',
          intensity: 80,
          emphasis: isHeading ? 'pulse' : isMedia ? 'heartbeat' : 'float',
          sequenceOrder: rank,
        };
        break;
      case 'luxury':
        spec = {
          ...spec,
          enter: isHeading ? 'blur-in' : isMedia ? 'breathe' : isText ? 'drift' : 'fade',
          direction: 'up',
          durationMs: isMedia ? 1200 : 920,
          delayMs: Math.min(2600, rank * Math.max(staggerMs, 190)),
          easing: 'smooth',
          intensity: 45,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'tech-launch':
        spec = {
          ...spec,
          enter: isHeading
            ? 'zoom-in'
            : isMedia
            ? 'elastic-slide'
            : isChart
            ? 'wipe'
            : isText
            ? 'baseline'
            : 'pop',
          direction: rank % 2 === 0 ? 'up' : 'right',
          durationMs: isHeading ? 720 : 660,
          delayMs: Math.min(2400, rank * 150),
          easing: 'snappy',
          intensity: 72,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'retro-pop':
        spec = {
          ...spec,
          enter: isHeading
            ? 'typewriter'
            : isMedia
            ? 'scrapbook'
            : isText
            ? 'drop'
            : 'tumble',
          direction: rank % 2 === 0 ? 'right' : 'left',
          durationMs: 800,
          delayMs: Math.min(2600, rank * staggerMs),
          easing: 'spring',
          intensity: 78,
          emphasis: !isText && rank % 2 === 0 ? 'wiggle' : 'none',
          sequenceOrder: rank,
        };
        break;
      case 'spotlight':
        spec = {
          ...spec,
          enter: isHeading ? 'stomp' : isMedia ? 'iris' : isText ? 'blur-in' : 'block',
          direction: 'right',
          durationMs: isMedia ? 860 : 660,
          delayMs: Math.min(2600, rank * 190),
          easing: 'snappy',
          intensity: 82,
          emphasis: isMedia ? 'pulse' : 'none',
          sequenceOrder: rank,
        };
        break;
      case 'dynamic-duo':
        spec = {
          ...spec,
          enter: isHeading ? 'block' : isMedia ? 'pan' : isChart ? 'wipe' : 'elastic-slide',
          direction: rank % 2 === 0 ? 'left' : 'right',
          durationMs: 700,
          delayMs: Math.min(2400, rank * 160),
          easing: 'snappy',
          intensity: 68,
          emphasis: 'none',
          sequenceOrder: rank,
        };
        break;
      case 'zen-calm':
        spec = {
          ...spec,
          enter: isMedia ? 'breathe' : isHeading ? 'fade' : 'drift',
          direction: 'up',
          durationMs: 1150,
          delayMs: Math.min(2800, rank * 210),
          easing: 'smooth',
          intensity: 38,
          emphasis: isMedia ? 'float' : 'none',
          sequenceOrder: rank,
        };
        break;
    }

    return {
      ...layer,
      animation: spec,
    };
  });
}

export function applyStaggeredAnimationToLayers(
  layers: LayerItem[],
  targetIds: string[],
  enter: LayerAnimationKind,
  direction: AnimationDirection = 'up',
  staggerMs = 180
): LayerItem[] {
  const idSet = new Set(targetIds);
  const selectedOrdered = layers
    .filter((l) => idSet.has(l.id))
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const orderMap = new Map<string, number>();
  selectedOrdered.forEach((l, i) => orderMap.set(l.id, i));

  return layers.map((l) => {
    if (!idSet.has(l.id)) return l;
    const rank = orderMap.get(l.id) ?? 0;
    const preset = ELEMENT_ANIMATION_PRESETS.find((p) => p.id === enter);
    return {
      ...l,
      animation: {
        ...normalizeLayerAnimation(l.animation),
        enter,
        direction,
        durationMs: preset?.defaultDurationMs ?? 680,
        easing: preset?.defaultEasing ?? 'ease-out',
        delayMs: enter === 'none' ? 0 : rank * staggerMs,
        sequenceOrder: rank,
      },
    };
  });
}

export type StaggerOrderBy = 'reading' | 'selection' | 'horizontal' | 'reverse';

export function applyOffsetStaggerToSelection(
  layers: LayerItem[],
  orderedTargetIds: string[],
  staggerMs: number,
  orderBy: StaggerOrderBy = 'reading',
  chainSequential = false
): LayerItem[] {
  const idSet = new Set(orderedTargetIds);
  const targetLayers = layers.filter((l) => idSet.has(l.id) && l.type !== 'adjustment');
  if (targetLayers.length === 0) return layers;

  let sorted = targetLayers.slice();
  if (orderBy === 'selection') {
    const pos = new Map<string, number>();
    orderedTargetIds.forEach((id, i) => pos.set(id, i));
    sorted.sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
  } else if (orderBy === 'horizontal') {
    sorted.sort((a, b) => a.x - b.x || a.y - b.y);
  } else if (orderBy === 'reverse') {
    sorted.sort((a, b) => {
      const bandA = Math.round(a.y / 60);
      const bandB = Math.round(b.y / 60);
      if (bandA !== bandB) return bandB - bandA;
      return b.x - a.x;
    });
  } else {
    sorted.sort((a, b) => {
      const bandA = Math.round(a.y / 60);
      const bandB = Math.round(b.y / 60);
      if (bandA !== bandB) return bandA - bandB;
      return a.x - b.x;
    });
  }

  const patchMap = new Map<string, LayerAnimationSpec>();
  let cumulativeEnd = 0;
  sorted.forEach((layer, idx) => {
    const base = normalizeLayerAnimation(layer.animation);
    const ensureEnter: LayerAnimationKind = base.enter === 'none' ? 'rise' : base.enter;
    const delayMs = chainSequential
      ? Math.min(5500, idx === 0 ? 0 : cumulativeEnd + staggerMs)
      : Math.min(5500, idx * staggerMs);
    cumulativeEnd = delayMs + base.durationMs;
    patchMap.set(layer.id, {
      ...base,
      enter: ensureEnter,
      orderMode: 'with-previous',
      delayMs,
      sequenceOrder: idx,
    });
  });

  return layers.map((l) => {
    const nextAnim = patchMap.get(l.id);
    if (!nextAnim) return l;
    return { ...l, animation: nextAnim };
  });
}

export function getSlideClickBuildCount(layers: LayerItem[]): number {
  let count = 0;
  for (const l of layers) {
    if (!l.visible || l.type === 'adjustment') continue;
    const anim = l.animation;
    if (anim && anim.enter !== 'none' && anim.orderMode === 'on-click') {
      count += 1;
    }
  }
  return count;
}

export interface ScheduledLayerTimeline {
  layerId: string;
  anim: LayerAnimationSpec;
  requiredClickStep: number; // 0 = auto on slide enter; 1..N = click builds
  startOffsetMs: number;
}

export function computeSlideSchedule(
  layers: LayerItem[],
  interactiveClickBuilds: boolean
): ScheduledLayerTimeline[] {
  const result: ScheduledLayerTimeline[] = [];
  let clickStep = 0;
  let phaseAnchorMs = 0;
  let lastEndMs = 0;

  const indexed = layers
    .map((layer, idx) => ({ layer, idx, anim: normalizeLayerAnimation(layer.animation) }))
    .filter((entry) => entry.layer.visible && entry.layer.type !== 'adjustment')
    .sort((a, b) => {
      const seqA = a.anim.sequenceOrder ?? a.idx;
      const seqB = b.anim.sequenceOrder ?? b.idx;
      if (seqA !== seqB) return seqA - seqB;
      return a.idx - b.idx;
    });

  for (const { layer, anim } of indexed) {
    if (anim.enter === 'none') {
      result.push({
        layerId: layer.id,
        anim,
        requiredClickStep: 0,
        startOffsetMs: 0,
      });
      continue;
    }

    if (anim.orderMode === 'on-click') {
      if (interactiveClickBuilds) {
        clickStep += 1;
        phaseAnchorMs = anim.delayMs;
        lastEndMs = anim.delayMs + anim.durationMs;
        result.push({
          layerId: layer.id,
          anim,
          requiredClickStep: clickStep,
          startOffsetMs: anim.delayMs,
        });
      } else {
        const startOffsetMs = Math.max(lastEndMs, 0) + 220 + anim.delayMs;
        lastEndMs = startOffsetMs + anim.durationMs;
        result.push({
          layerId: layer.id,
          anim,
          requiredClickStep: 0,
          startOffsetMs,
        });
      }
      continue;
    }

    if (anim.orderMode === 'after-previous') {
      const startOffsetMs = lastEndMs + anim.delayMs;
      phaseAnchorMs = startOffsetMs;
      lastEndMs = startOffsetMs + anim.durationMs;
      result.push({
        layerId: layer.id,
        anim,
        requiredClickStep: clickStep,
        startOffsetMs,
      });
      continue;
    }

    // with-previous
    const startOffsetMs = phaseAnchorMs + anim.delayMs;
    lastEndMs = Math.max(lastEndMs, startOffsetMs + anim.durationMs);
    result.push({
      layerId: layer.id,
      anim,
      requiredClickStep: clickStep,
      startOffsetMs,
    });
  }

  return result;
}

export function estimateSlideTimelineDurationMs(layers: LayerItem[]): number {
  const schedule = computeSlideSchedule(layers, false);
  let maxEnd = 900;
  for (const item of schedule) {
    if (item.anim.enter !== 'none') {
      maxEnd = Math.max(maxEnd, item.startOffsetMs + item.anim.durationMs + 250);
    }
  }
  return maxEnd;
}

export interface LayerFrameTransform {
  visible: boolean;
  opacityMul: number;
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  skewX: number;
  rotDeg: number;
  extraBlurPx: number;
  clipFraction: number | null; // 0..1
  clipDir: AnimationDirection;
  clipToLayerBounds: boolean;
  irisFraction: number | null; // 0..1 radial circle clip
  blockOverlayProgress: number | null; // 0..1 Canva Block curtain progress
  cursorGlintFraction: number | null; // 0..1 vertical beam/cursor line
  hologramScanProgress: number | null; // 0..1 futuristic scan glow
}

export function computeAnimatedLayerFrameState(
  layer: LayerItem,
  anim: LayerAnimationSpec,
  localElapsedMs: number,
  docWidth: number,
  docHeight: number,
  exitElapsedMs?: number
): LayerFrameTransform {
  const state: LayerFrameTransform = {
    visible: true,
    opacityMul: 1,
    dx: 0,
    dy: 0,
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    rotDeg: 0,
    extraBlurPx: 0,
    clipFraction: null,
    clipDir: anim.direction,
    clipToLayerBounds: false,
    irisFraction: null,
    blockOverlayProgress: null,
    cursorGlintFraction: null,
    hologramScanProgress: null,
  };

  if (localElapsedMs < 0) {
    if (anim.enter !== 'none') {
      state.visible = false;
      state.opacityMul = 0;
    }
    return state;
  }

  const intensityScale = Math.max(0.2, Math.min(1.4, anim.intensity / 65));
  const dur = Math.max(200, anim.durationMs);

  // Enter animation phase
  if (anim.enter !== 'none' && localElapsedMs < dur) {
    const rawT = Math.max(0, Math.min(1, localElapsedMs / dur));
    const eased = applyEasing(rawT, anim.easing);
    const inv = 1 - eased;
    const vec = dirVector(anim.direction);
    const travel = Math.min(docWidth, docHeight) * 0.14 * intensityScale;

    switch (anim.enter) {
      case 'fade':
        state.opacityMul = easeOutSine(rawT);
        break;
      case 'rise':
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 1.45));
        state.dx = vec.x * travel * inv;
        state.dy = vec.y * travel * inv;
        break;
      case 'pan': {
        const panDist = Math.max(120, Math.min(docWidth, docHeight) * 0.28) * intensityScale;
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 1.6));
        state.dx = vec.x * panDist * inv;
        state.dy = vec.y * panDist * inv;
        break;
      }
      case 'pop': {
        const s = 0.22 + 0.78 * easeOutBack(rawT, 1.55 * Math.min(1.2, intensityScale));
        state.scaleX = Math.max(0.05, s);
        state.scaleY = Math.max(0.05, s);
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.2));
        break;
      }
      case 'breathe': {
        const s = 1 + 0.16 * intensityScale * (1 - easeOutSine(rawT));
        state.scaleX = s;
        state.scaleY = s;
        state.opacityMul = easeOutSine(Math.min(1, rawT * 1.35));
        break;
      }
      case 'drift': {
        const driftDist = 72 * intensityScale;
        state.opacityMul = easeOutSine(Math.min(1, rawT * 1.35));
        state.dx = vec.x * driftDist * (1 - easeOutSine(rawT));
        state.dy = vec.y * driftDist * (1 - easeOutSine(rawT));
        break;
      }
      case 'tumble': {
        const rollDir = anim.direction === 'right' ? -1 : 1;
        state.rotDeg = rollDir * 32 * intensityScale * inv;
        state.dx = vec.x * travel * 1.25 * inv;
        state.dy = vec.y * travel * 0.7 * inv;
        const s = 0.72 + 0.28 * eased;
        state.scaleX = s;
        state.scaleY = s;
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 1.8));
        break;
      }
      case 'wipe':
        state.clipFraction = Math.max(0.005, eased);
        state.clipDir = anim.direction;
        state.opacityMul = easeOutSine(Math.min(1, rawT * 3.2));
        break;
      case 'block': {
        state.blockOverlayProgress = rawT;
        state.clipDir = anim.direction === 'up' || anim.direction === 'down' ? 'right' : anim.direction;
        // Layer appears under block right as block sweeps off (second half)
        state.clipFraction = rawT < 0.45 ? 0 : Math.min(1, (rawT - 0.35) / 0.65);
        state.opacityMul = rawT < 0.15 ? rawT / 0.15 : 1;
        break;
      }
      case 'zoom-in': {
        const z = 0.35 + 0.65 * easeOutQuint(rawT);
        state.scaleX = z;
        state.scaleY = z;
        state.opacityMul = easeOutSine(Math.min(1, rawT * 1.8));
        break;
      }
      case 'drop': {
        const dropDist = Math.min(docHeight * 0.22, 170) * intensityScale;
        const dropEase = easeOutBack(rawT, 1.35);
        state.dy = -dropDist * (1 - dropEase);
        const s = 1.12 - 0.12 * easeOutCubic(rawT);
        state.scaleX = s;
        state.scaleY = s;
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.1));
        break;
      }
      case 'flip-in': {
        const p = easeOutCubic(rawT);
        const cos = Math.max(0.06, Math.sin((p * Math.PI) / 2));
        if (anim.direction === 'up' || anim.direction === 'down') {
          state.scaleY = cos;
        } else {
          state.scaleX = cos;
        }
        state.opacityMul = easeOutSine(Math.min(1, rawT * 2.4));
        break;
      }
      case 'scrapbook': {
        // Discrete stop-motion frames (3 stepped poses settling to 0)
        const steps = 4;
        const stepIdx = Math.min(steps, Math.floor(rawT * steps));
        const angles = [-14, 10, -5, 2, 0];
        const scales = [0.82, 0.94, 1.03, 0.98, 1];
        state.rotDeg = (angles[stepIdx] ?? 0) * Math.min(1.2, intensityScale);
        const sc = scales[stepIdx] ?? 1;
        state.scaleX = sc;
        state.scaleY = sc;
        state.opacityMul = stepIdx === 0 ? Math.min(1, rawT * 5) : 1;
        break;
      }
      case 'elastic-slide': {
        const springEase = easeOutBack(rawT, 1.85 * Math.min(1.25, intensityScale));
        const dist = Math.max(110, Math.min(docWidth, docHeight) * 0.24) * intensityScale;
        state.dx = vec.x * dist * (1 - springEase);
        state.dy = vec.y * dist * (1 - springEase);
        // Subtle velocity stretch that settles to 1
        const stretch = Math.sin(rawT * Math.PI) * 0.08 * intensityScale;
        if (anim.direction === 'left' || anim.direction === 'right') {
          state.scaleX = 1 + stretch;
          state.scaleY = 1 - stretch * 0.5;
        } else {
          state.scaleY = 1 + stretch;
          state.scaleX = 1 - stretch * 0.5;
        }
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.5));
        break;
      }
      case 'swing': {
        const swingDecay = Math.exp(-rawT * 3.6) * Math.cos(rawT * Math.PI * 2.4);
        const dirSign = anim.direction === 'left' ? -1 : 1;
        state.rotDeg = dirSign * 22 * intensityScale * swingDecay;
        state.dy = -26 * (1 - easeOutCubic(rawT));
        state.opacityMul = easeOutSine(Math.min(1, rawT * 2.2));
        break;
      }
      case 'typewriter': {
        const prog = Math.max(0.01, easeOutSine(rawT));
        state.clipFraction = prog;
        state.clipDir = anim.direction === 'left' ? 'left' : 'right';
        state.cursorGlintFraction = prog;
        state.opacityMul = 1;
        break;
      }
      case 'stomp': {
        const stompEase = easeOutQuint(rawT);
        const s = 1 + 0.85 * intensityScale * (1 - stompEase);
        state.scaleX = s;
        state.scaleY = s;
        state.dy = -18 * (1 - stompEase);
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.4));
        break;
      }
      case 'baseline': {
        state.clipToLayerBounds = true;
        const baseShift = Math.max(layer.height * 0.92, 24);
        state.dx = vec.x * Math.max(layer.width * 0.55, 24) * inv;
        state.dy = vec.y * baseShift * inv;
        if (anim.direction === 'left' || anim.direction === 'right') {
          state.dy = 0;
        } else {
          state.dx = 0;
        }
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.1));
        break;
      }
      case 'neon': {
        let flicker = 1;
        if (rawT < 0.14) flicker = 0.05;
        else if (rawT < 0.24) flicker = 0.82;
        else if (rawT < 0.34) flicker = 0.16;
        else if (rawT < 0.48) flicker = 0.96;
        else if (rawT < 0.58) flicker = 0.35;
        else flicker = 0.35 + 0.65 * easeOutCubic((rawT - 0.58) / 0.42);
        state.opacityMul = flicker;
        break;
      }
      case 'blur-in': {
        const p = easeOutSine(rawT);
        state.opacityMul = p;
        state.extraBlurPx = 14 * intensityScale * (1 - p);
        const s = 1.06 - 0.06 * p;
        state.scaleX = s;
        state.scaleY = s;
        break;
      }
      case 'glitch': {
        // Deterministic rapid horizontal snap jitter that locks cleanly into place after 75%
        if (rawT < 0.78) {
          const step = Math.floor(rawT * 24);
          const jitter = Math.sin(step * 12.9898) * 18 * intensityScale * (1 - rawT);
          state.dx = jitter;
          state.skewX = Math.cos(step * 7.23) * 0.16 * intensityScale * (1 - rawT);
          state.opacityMul = step % 5 === 1 ? 0.45 : 0.95;
        } else {
          state.opacityMul = 1;
        }
        break;
      }
      case 'hologram': {
        const p = easeOutCubic(rawT);
        state.clipFraction = Math.max(0.02, p);
        state.clipDir = anim.direction === 'down' ? 'down' : 'up';
        state.hologramScanProgress = p;
        const hum = rawT < 0.85 ? 0.76 + 0.24 * Math.sin(rawT * 42) : 1;
        state.opacityMul = hum * Math.min(1, rawT * 2.2);
        state.scaleY = 0.94 + 0.06 * p;
        break;
      }
      case 'warp': {
        const p = easeOutQuint(rawT);
        const dist = Math.max(150, docWidth * 0.32) * intensityScale;
        const warpSign = anim.direction === 'left' ? 1 : -1;
        state.dx = warpSign * dist * (1 - p);
        state.skewX = -warpSign * 0.42 * intensityScale * (1 - p);
        state.scaleX = 1 + 0.24 * (1 - p);
        state.opacityMul = easeOutCubic(Math.min(1, rawT * 2.1));
        break;
      }
      case 'iris': {
        state.irisFraction = Math.max(0.02, easeOutCubic(rawT));
        state.opacityMul = easeOutSine(Math.min(1, rawT * 2.4));
        break;
      }
    }
  }

  // Continuous Emphasis Loop (runs smoothly once entered, or immediately if enter === 'none')
  const emphasisTimeMs =
    anim.enter === 'none' ? localElapsedMs : Math.max(0, localElapsedMs - dur);
  if (anim.emphasis !== 'none' && emphasisTimeMs > 0) {
    const sec = emphasisTimeMs / 1000;
    const amp = Math.max(0.3, Math.min(1.3, anim.intensity / 65));
    switch (anim.emphasis) {
      case 'pulse': {
        const s = 1 + 0.045 * amp * Math.sin(sec * 2.6);
        state.scaleX *= s;
        state.scaleY *= s;
        break;
      }
      case 'float':
        state.dy += Math.sin(sec * 2.1) * 9 * amp;
        break;
      case 'spin':
        state.rotDeg += (sec * 36 * amp) % 360;
        break;
      case 'wiggle':
        state.rotDeg += Math.sin(sec * 6.5) * 4.2 * amp;
        break;
      case 'heartbeat': {
        const beat = (sec % 1.55) / 1.55;
        let boost = 0;
        if (beat < 0.14) boost = Math.sin((beat / 0.14) * Math.PI) * 0.11;
        else if (beat >= 0.2 && beat < 0.36) {
          boost = Math.sin(((beat - 0.2) / 0.16) * Math.PI) * 0.08;
        }
        state.scaleX *= 1 + boost * amp;
        state.scaleY *= 1 + boost * amp;
        break;
      }
    }
  }

  // Optional Exit phase
  if (exitElapsedMs !== undefined && exitElapsedMs > 0 && anim.exit && anim.exit !== 'none') {
    const exitDur = 450;
    const t = Math.max(0, Math.min(1, exitElapsedMs / exitDur));
    const e = easeOutCubic(t);
    switch (anim.exit) {
      case 'fade':
        state.opacityMul *= 1 - e;
        break;
      case 'sink':
        state.opacityMul *= 1 - e;
        state.dy += 65 * e;
        break;
      case 'zoom-out':
        state.opacityMul *= 1 - e;
        state.scaleX *= Math.max(0.1, 1 - 0.55 * e);
        state.scaleY *= Math.max(0.1, 1 - 0.55 * e);
        break;
      case 'slide-out':
        state.opacityMul *= 1 - e;
        state.dx -= 160 * e;
        break;
    }
  }

  if (state.opacityMul <= 0.004 && state.blockOverlayProgress === null) {
    state.visible = false;
  }
  return state;
}

export interface RenderAnimatedSlideOptions {
  docWidth: number;
  docHeight: number;
  page: DesignPage;
  elapsedMs: number;
  currentClickStep?: number;
  clickStepStartMs?: number;
  interactiveClickBuilds?: boolean;
  exitElapsedMs?: number;
  onAsyncImageLoad?: () => void;
}

export function drawLayerWithFrameTransform(
  ctx: CanvasRenderingContext2D,
  layer: LayerItem,
  tf: LayerFrameTransform,
  onAsyncImageLoad?: () => void,
  animTimeMs = 0
): void {
  if (!tf.visible || (tf.opacityMul <= 0.004 && tf.blockOverlayProgress === null)) return;
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;

  ctx.save();
  if (tf.clipToLayerBounds) {
    ctx.save();
    ctx.translate(cx, cy);
    if (layer.rotation !== 0) ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.beginPath();
    ctx.rect(-layer.width / 2 - 4, -layer.height / 2 - 4, layer.width + 8, layer.height + 8);
    ctx.clip();
    ctx.translate(-cx, -cy);
  }

  ctx.translate(cx + tf.dx, cy + tf.dy);
  if (tf.rotDeg !== 0) ctx.rotate((tf.rotDeg * Math.PI) / 180);
  if (tf.skewX !== 0) ctx.transform(1, 0, tf.skewX, 1, 0, 0);
  if (tf.scaleX !== 1 || tf.scaleY !== 1) ctx.scale(tf.scaleX, tf.scaleY);
  ctx.translate(-cx, -cy);

  if (tf.irisFraction !== null) {
    const f = Math.max(0.01, Math.min(1, tf.irisFraction));
    const maxR = Math.hypot(layer.width / 2, layer.height / 2) * 1.08;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, maxR * f), 0, Math.PI * 2);
    ctx.clip();
  }

  if (tf.clipFraction !== null && tf.clipFraction > 0) {
    const f = Math.max(0.001, Math.min(1, tf.clipFraction));
    const pad = 16;
    const rx = layer.x - pad;
    const ry = layer.y - pad;
    const rw = layer.width + pad * 2;
    const rh = layer.height + pad * 2;
    ctx.save();
    ctx.beginPath();
    if (tf.clipDir === 'right') {
      ctx.rect(rx, ry, rw * f, rh);
    } else if (tf.clipDir === 'left') {
      ctx.rect(rx + rw * (1 - f), ry, rw * f, rh);
    } else if (tf.clipDir === 'down') {
      ctx.rect(rx, ry, rw, rh * f);
    } else {
      ctx.rect(rx, ry + rh * (1 - f), rw, rh * f);
    }
    ctx.clip();

    if (tf.extraBlurPx > 0.2 && typeof ctx.filter === 'string') {
      ctx.filter = `blur(${tf.extraBlurPx.toFixed(1)}px)`;
    }

    const adjustedLayer: LayerItem =
      tf.opacityMul >= 0.999 ? layer : { ...layer, opacity: layer.opacity * tf.opacityMul };
    drawLayer(ctx, adjustedLayer, onAsyncImageLoad, animTimeMs);
    ctx.restore();
  } else if (tf.clipFraction === null) {
    if (tf.extraBlurPx > 0.2 && typeof ctx.filter === 'string') {
      ctx.filter = `blur(${tf.extraBlurPx.toFixed(1)}px)`;
    }
    const adjustedLayer: LayerItem =
      tf.opacityMul >= 0.999 ? layer : { ...layer, opacity: layer.opacity * tf.opacityMul };
    drawLayer(ctx, adjustedLayer, onAsyncImageLoad, animTimeMs);
  }

  // Block curtain sweep overlay (Canva Block effect)
  if (tf.blockOverlayProgress !== null) {
    const t = tf.blockOverlayProgress;
    const pad = 4;
    const rx = layer.x - pad;
    const ry = layer.y - pad;
    const rw = layer.width + pad * 2;
    const rh = layer.height + pad * 2;
    ctx.save();
    ctx.fillStyle = '#2563EB';
    if (t < 0.45) {
      const k = easeOutQuint(t / 0.45);
      if (tf.clipDir === 'left') ctx.fillRect(rx + rw * (1 - k), ry, rw * k, rh);
      else ctx.fillRect(rx, ry, rw * k, rh);
    } else {
      const k = easeOutQuint((t - 0.45) / 0.55);
      if (tf.clipDir === 'left') ctx.fillRect(rx, ry, rw * (1 - k), rh);
      else ctx.fillRect(rx + rw * k, ry, rw * (1 - k), rh);
    }
    ctx.restore();
  }

  // Typewriter leading sweep glint
  if (tf.cursorGlintFraction !== null && tf.cursorGlintFraction < 0.96) {
    const f = tf.cursorGlintFraction;
    const barX =
      tf.clipDir === 'left' ? layer.x + layer.width * (1 - f) : layer.x + layer.width * f;
    ctx.save();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(barX - 1.5, layer.y, 3, layer.height);
    ctx.restore();
  }

  // Hologram projection scanline beam
  if (tf.hologramScanProgress !== null && tf.hologramScanProgress < 0.98) {
    const p = tf.hologramScanProgress;
    const scanY =
      tf.clipDir === 'down'
        ? layer.y + layer.height * p
        : layer.y + layer.height * (1 - p);
    ctx.save();
    ctx.fillStyle = 'rgba(34, 211, 238, 0.78)';
    ctx.shadowColor = '#06B6D4';
    ctx.shadowBlur = 14;
    ctx.fillRect(layer.x - 4, scanY - 2, layer.width + 8, 4);
    ctx.restore();
  }

  if (tf.clipToLayerBounds) {
    ctx.restore();
  }
  ctx.restore();
}

export function renderAnimatedSlideToCanvas(
  ctx: CanvasRenderingContext2D,
  opts: RenderAnimatedSlideOptions
): void {
  const {
    docWidth,
    docHeight,
    page,
    elapsedMs,
    currentClickStep = 0,
    clickStepStartMs = 0,
    interactiveClickBuilds = false,
    exitElapsedMs,
    onAsyncImageLoad,
  } = opts;

  ctx.clearRect(0, 0, docWidth, docHeight);
  if (!page.transparentBackground) {
    ctx.save();
    ctx.fillStyle = createCanvasFillStyle(
      ctx,
      page.background,
      0,
      0,
      docWidth,
      docHeight,
      onAsyncImageLoad
    );
    ctx.fillRect(0, 0, docWidth, docHeight);
    ctx.restore();
  }

  const schedule = computeSlideSchedule(page.layers, interactiveClickBuilds);
  const scheduleMap = new Map<string, ScheduledLayerTimeline>();
  schedule.forEach((s) => scheduleMap.set(s.layerId, s));

  const getLayerFrameTransform = (item: LayerItem): LayerFrameTransform | null => {
    if (!item.visible || item.opacity <= 0) return null;
    const sched = scheduleMap.get(item.id);
    if (!sched) {
      return {
        visible: true,
        opacityMul: 1,
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        skewX: 0,
        rotDeg: 0,
        extraBlurPx: 0,
        clipFraction: null,
        clipDir: 'right',
        clipToLayerBounds: false,
        irisFraction: null,
        blockOverlayProgress: null,
        cursorGlintFraction: null,
        hologramScanProgress: null,
      };
    }
    if (interactiveClickBuilds && sched.requiredClickStep > currentClickStep) {
      return null;
    }
    let localElapsedMs = elapsedMs - sched.startOffsetMs;
    if (interactiveClickBuilds && sched.requiredClickStep > 0) {
      if (sched.requiredClickStep < currentClickStep) {
        localElapsedMs = Math.max(sched.anim.durationMs + elapsedMs * 0.25, sched.anim.durationMs + 250);
      } else {
        localElapsedMs = elapsedMs - clickStepStartMs - sched.startOffsetMs;
      }
    }
    return computeAnimatedLayerFrameState(
      item,
      sched.anim,
      localElapsedMs,
      docWidth,
      docHeight,
      exitElapsedMs
    );
  };

  for (let i = 0; i < page.layers.length; i++) {
    const layer = page.layers[i];
    const nextClipped: LayerItem[] = [];
    let j = i + 1;
    while (j < page.layers.length && page.layers[j].clippedToPrevious) {
      nextClipped.push(page.layers[j]);
      j++;
    }

    if (nextClipped.length > 0 && layer.type !== 'adjustment') {
      const baseTf = getLayerFrameTransform(layer);
      if (baseTf && baseTf.visible && baseTf.opacityMul > 0.002) {
        const offW = Math.max(1, Math.round(docWidth));
        const offH = Math.max(1, Math.round(docHeight));
        const groupCanvas = document.createElement('canvas');
        groupCanvas.width = offW;
        groupCanvas.height = offH;
        const gctx = groupCanvas.getContext('2d');
        const baseAlphaCanvas = document.createElement('canvas');
        baseAlphaCanvas.width = offW;
        baseAlphaCanvas.height = offH;
        const bactx = baseAlphaCanvas.getContext('2d');
        const clipCanvas = document.createElement('canvas');
        clipCanvas.width = offW;
        clipCanvas.height = offH;
        const cctx = clipCanvas.getContext('2d');

        if (gctx && bactx && cctx) {
          drawLayerWithFrameTransform(gctx, layer, baseTf, onAsyncImageLoad);
          bactx.drawImage(groupCanvas, 0, 0);

          for (const clipped of nextClipped) {
            if (!clipped.visible || clipped.opacity <= 0) continue;
            if (clipped.type === 'adjustment') {
              applyAdjustmentLayerToContext(
                gctx,
                offW,
                offH,
                clipped as AdjustmentLayer,
                null
              );
              continue;
            }
            const clippedSched = scheduleMap.get(clipped.id);
            const childTf =
              clippedSched && clippedSched.anim.enter !== 'none'
                ? getLayerFrameTransform(clipped)
                : baseTf;
            if (!childTf || !childTf.visible || childTf.opacityMul <= 0.002) continue;

            cctx.clearRect(0, 0, offW, offH);
            cctx.drawImage(groupCanvas, 0, 0);
            drawLayerWithFrameTransform(cctx, clipped, childTf, onAsyncImageLoad);

            cctx.save();
            cctx.globalCompositeOperation = 'destination-in';
            cctx.drawImage(baseAlphaCanvas, 0, 0);
            cctx.restore();

            gctx.clearRect(0, 0, offW, offH);
            gctx.drawImage(clipCanvas, 0, 0);
          }

          ctx.save();
          ctx.drawImage(groupCanvas, 0, 0, docWidth, docHeight);
          ctx.restore();
        }
      }
      i = j - 1;
      continue;
    }

    if (!layer.visible || layer.opacity <= 0) continue;
    if (layer.type === 'adjustment') {
      const adj = layer as AdjustmentLayer;
      const m = ctx.getTransform();
      const scale = Math.max(1, Math.hypot(m.a, m.b) || 1);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      applyAdjustmentLayerToContext(
        ctx,
        Math.max(1, Math.round(docWidth * scale)),
        Math.max(1, Math.round(docHeight * scale)),
        adj,
        null
      );
      ctx.restore();
      continue;
    }

    const tf = getLayerFrameTransform(layer);
    if (!tf || !tf.visible) continue;
    drawLayerWithFrameTransform(ctx, layer, tf, onAsyncImageLoad, elapsedMs);
  }
}

interface MatchedLayerPair {
  from: LayerItem;
  to: LayerItem;
}

function matchLayersBetweenPages(
  fromLayers: LayerItem[],
  toLayers: LayerItem[]
): {
  matched: MatchedLayerPair[];
  unmatchedFrom: LayerItem[];
  unmatchedTo: LayerItem[];
} {
  const matched: MatchedLayerPair[] = [];
  const usedFrom = new Set<string>();
  const usedTo = new Set<string>();

  const visFrom = fromLayers.filter((l) => l.visible && l.type !== 'adjustment');
  const visTo = toLayers.filter((l) => l.visible && l.type !== 'adjustment');

  // 1. Exact ID match
  for (const fl of visFrom) {
    const tl = visTo.find((t) => !usedTo.has(t.id) && t.id === fl.id);
    if (tl) {
      matched.push({ from: fl, to: tl });
      usedFrom.add(fl.id);
      usedTo.add(tl.id);
    }
  }

  // 2. Exact type + normalized name match (ignoring " Copy" suffix)
  const normName = (s: string) => s.replace(/\s+copy(\s*\d*)?$/i, '').trim().toLowerCase();
  for (const fl of visFrom) {
    if (usedFrom.has(fl.id)) continue;
    const fn = normName(fl.name);
    const tl = visTo.find(
      (t) => !usedTo.has(t.id) && t.type === fl.type && normName(t.name) === fn && fn.length > 0
    );
    if (tl) {
      matched.push({ from: fl, to: tl });
      usedFrom.add(fl.id);
      usedTo.add(tl.id);
    }
  }

  // 3. Same SVG or Image asset data match
  for (const fl of visFrom) {
    if (usedFrom.has(fl.id)) continue;
    if (fl.type === 'image') {
      const tl = visTo.find(
        (t) => !usedTo.has(t.id) && t.type === 'image' && t.originalSrcDataUrl === fl.originalSrcDataUrl
      );
      if (tl) {
        matched.push({ from: fl, to: tl });
        usedFrom.add(fl.id);
        usedTo.add(tl.id);
      }
    } else if (fl.type === 'svg') {
      const tl = visTo.find(
        (t) => !usedTo.has(t.id) && t.type === 'svg' && t.originalSvgMarkup === fl.originalSvgMarkup
      );
      if (tl) {
        matched.push({ from: fl, to: tl });
        usedFrom.add(fl.id);
        usedTo.add(tl.id);
      }
    }
  }

  return {
    matched,
    unmatchedFrom: visFrom.filter((l) => !usedFrom.has(l.id)),
    unmatchedTo: visTo.filter((l) => !usedTo.has(l.id)),
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function shortestAngleDeg(from: number, to: number): number {
  let diff = ((to - from + 180) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function renderPageTransitionFrame(
  ctx: CanvasRenderingContext2D,
  docWidth: number,
  docHeight: number,
  fromCanvas: HTMLCanvasElement,
  toCanvas: HTMLCanvasElement,
  fromPage: DesignPage,
  toPage: DesignPage,
  progress: number,
  transition: PageTransitionSpec,
  reverse = false,
  onAsyncImageLoad?: () => void
): void {
  const p = Math.max(0, Math.min(1, progress));
  const e = easeInOutCubic(p);
  const dir: AnimationDirection = reverse
    ? transition.direction === 'left'
      ? 'right'
      : transition.direction === 'right'
      ? 'left'
      : transition.direction === 'up'
      ? 'down'
      : 'up'
    : transition.direction;

  ctx.clearRect(0, 0, docWidth, docHeight);

  if (transition.kind === 'none') {
    ctx.drawImage(p >= 0.5 ? toCanvas : fromCanvas, 0, 0, docWidth, docHeight);
    return;
  }

  if (transition.kind === 'dissolve') {
    ctx.save();
    ctx.globalAlpha = 1 - e;
    ctx.drawImage(fromCanvas, 0, 0, docWidth, docHeight);
    ctx.globalAlpha = e;
    ctx.drawImage(toCanvas, 0, 0, docWidth, docHeight);
    ctx.restore();
    return;
  }

  if (transition.kind === 'slide') {
    const signX = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const signY = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const oxFrom = signX * docWidth * e;
    const oyFrom = signY * docHeight * e;
    const oxTo = -signX * docWidth * (1 - e);
    const oyTo = -signY * docHeight * (1 - e);
    ctx.drawImage(fromCanvas, oxFrom, oyFrom, docWidth, docHeight);
    ctx.drawImage(toCanvas, oxTo, oyTo, docWidth, docHeight);
    return;
  }

  if (transition.kind === 'stack') {
    ctx.save();
    const bgScale = 1 - 0.05 * e;
    ctx.translate(docWidth / 2, docHeight / 2);
    ctx.scale(bgScale, bgScale);
    ctx.translate(-docWidth / 2, -docHeight / 2);
    ctx.drawImage(fromCanvas, 0, 0, docWidth, docHeight);
    ctx.fillStyle = `rgba(15, 23, 42, ${(0.28 * e).toFixed(3)})`;
    ctx.fillRect(0, 0, docWidth, docHeight);
    ctx.restore();

    const signX = dir === 'left' ? 1 : dir === 'right' ? -1 : 0;
    const signY = dir === 'up' ? 1 : dir === 'down' ? -1 : 0;
    const oxTo = signX * docWidth * (1 - e);
    const oyTo = signY * docHeight * (1 - e);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 32;
    ctx.drawImage(toCanvas, oxTo, oyTo, docWidth, docHeight);
    ctx.restore();
    return;
  }

  if (transition.kind === 'color-wipe') {
    const wipeColor = transition.color || '#2563EB';
    if (e < 0.5) {
      ctx.drawImage(fromCanvas, 0, 0, docWidth, docHeight);
      const t = e / 0.5;
      ctx.save();
      ctx.fillStyle = wipeColor;
      if (dir === 'left' || dir === 'right') {
        const w = docWidth * t;
        ctx.fillRect(dir === 'left' ? docWidth - w : 0, 0, w, docHeight);
      } else {
        const h = docHeight * t;
        ctx.fillRect(0, dir === 'up' ? docHeight - h : 0, docWidth, h);
      }
      ctx.restore();
    } else {
      ctx.drawImage(toCanvas, 0, 0, docWidth, docHeight);
      const t = 1 - (e - 0.5) / 0.5;
      ctx.save();
      ctx.fillStyle = wipeColor;
      if (dir === 'left' || dir === 'right') {
        const w = docWidth * t;
        ctx.fillRect(dir === 'left' ? 0 : docWidth - w, 0, w, docHeight);
      } else {
        const h = docHeight * t;
        ctx.fillRect(0, dir === 'up' ? 0 : docHeight - h, docWidth, h);
      }
      ctx.restore();
    }
    return;
  }

  if (transition.kind === 'line-wipe') {
    ctx.drawImage(fromCanvas, 0, 0, docWidth, docHeight);
    ctx.save();
    ctx.beginPath();
    if (dir === 'right') {
      ctx.rect(0, 0, docWidth * e, docHeight);
    } else if (dir === 'left') {
      ctx.rect(docWidth * (1 - e), 0, docWidth * e, docHeight);
    } else if (dir === 'down') {
      ctx.rect(0, 0, docWidth, docHeight * e);
    } else {
      ctx.rect(0, docHeight * (1 - e), docWidth, docHeight * e);
    }
    ctx.clip();
    ctx.drawImage(toCanvas, 0, 0, docWidth, docHeight);
    ctx.restore();

    // Accent sweep bar
    const lineColor = transition.color || '#2563EB';
    ctx.save();
    ctx.fillStyle = lineColor;
    ctx.shadowColor = lineColor;
    ctx.shadowBlur = 16;
    const thickness = Math.max(4, Math.round(Math.min(docWidth, docHeight) * 0.008));
    if (dir === 'right') ctx.fillRect(docWidth * e - thickness / 2, 0, thickness, docHeight);
    else if (dir === 'left') ctx.fillRect(docWidth * (1 - e) - thickness / 2, 0, thickness, docHeight);
    else if (dir === 'down') ctx.fillRect(0, docHeight * e - thickness / 2, docWidth, thickness);
    else ctx.fillRect(0, docHeight * (1 - e) - thickness / 2, docWidth, thickness);
    ctx.restore();
    return;
  }

  if (transition.kind === 'circle-zoom') {
    ctx.drawImage(fromCanvas, 0, 0, docWidth, docHeight);
    const maxR = Math.hypot(docWidth / 2, docHeight / 2) * 1.04;
    ctx.save();
    ctx.beginPath();
    ctx.arc(docWidth / 2, docHeight / 2, Math.max(1, maxR * e), 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(toCanvas, 0, 0, docWidth, docHeight);
    ctx.restore();
    return;
  }

  if (transition.kind === 'flip') {
    const horizontal = dir === 'left' || dir === 'right';
    ctx.save();
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, docWidth, docHeight);
    const angle = e * Math.PI;
    const scaleAxis = Math.max(0.02, Math.abs(Math.cos(angle)));
    ctx.translate(docWidth / 2, docHeight / 2);
    if (horizontal) ctx.scale(scaleAxis, 1);
    else ctx.scale(1, scaleAxis);
    ctx.translate(-docWidth / 2, -docHeight / 2);
    ctx.drawImage(e < 0.5 ? fromCanvas : toCanvas, 0, 0, docWidth, docHeight);
    ctx.fillStyle = `rgba(0,0,0,${((1 - scaleAxis) * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, docWidth, docHeight);
    ctx.restore();
    return;
  }

  if (transition.kind === 'match-move') {
    // 1. Crossfade slide backgrounds
    if (!fromPage.transparentBackground) {
      ctx.save();
      ctx.globalAlpha = 1 - e;
      ctx.fillStyle = createCanvasFillStyle(
        ctx,
        fromPage.background,
        0,
        0,
        docWidth,
        docHeight,
        onAsyncImageLoad
      );
      ctx.fillRect(0, 0, docWidth, docHeight);
      ctx.restore();
    }
    if (!toPage.transparentBackground) {
      ctx.save();
      ctx.globalAlpha = e;
      ctx.fillStyle = createCanvasFillStyle(
        ctx,
        toPage.background,
        0,
        0,
        docWidth,
        docHeight,
        onAsyncImageLoad
      );
      ctx.fillRect(0, 0, docWidth, docHeight);
      ctx.restore();
    }

    const { matched, unmatchedFrom, unmatchedTo } = matchLayersBetweenPages(
      fromPage.layers,
      toPage.layers
    );

    // 2. Fade out unmatched departing layers
    for (const fl of unmatchedFrom) {
      const alpha = fl.opacity * (1 - e);
      if (alpha <= 0.005) continue;
      drawLayer(ctx, { ...fl, opacity: alpha }, onAsyncImageLoad);
    }

    // 3. Fade in unmatched arriving layers
    for (const tl of unmatchedTo) {
      const alpha = tl.opacity * e;
      if (alpha <= 0.005) continue;
      drawLayer(ctx, { ...tl, opacity: alpha }, onAsyncImageLoad);
    }

    // 4. Smoothly interpolate matched layers (Match & Move magic!)
    for (const pair of matched) {
      const { from: fl, to: tl } = pair;
      const interpRot = fl.rotation + shortestAngleDeg(fl.rotation, tl.rotation) * e;
      const morphed: LayerItem = {
        ...(e < 0.5 ? fl : tl),
        x: lerp(fl.x, tl.x, e),
        y: lerp(fl.y, tl.y, e),
        width: Math.max(4, lerp(fl.width, tl.width, e)),
        height: Math.max(4, lerp(fl.height, tl.height, e)),
        rotation: interpRot,
        opacity: lerp(fl.opacity, tl.opacity, e),
      };
      drawLayer(ctx, morphed, onAsyncImageLoad);
    }
  }
}
