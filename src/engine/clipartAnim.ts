import { ClipartAnimationKind, ClipartAnimationSpec } from '../types/studio';

export const CLIPART_ANIMATION_OPTIONS: Array<{
  id: ClipartAnimationKind;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Static', desc: 'No motion' },
  { id: 'bob', label: 'Float', desc: 'Gentle vertical levitation' },
  { id: 'bounce', label: 'Bounce', desc: 'Playful jump & squash' },
  { id: 'pulse', label: 'Pulse', desc: 'Rhythmic heartbeat scale' },
  { id: 'wiggle', label: 'Wiggle', desc: 'Snappy playful shake' },
  { id: 'spin', label: 'Spin', desc: 'Smooth continuous turn' },
  { id: 'sway', label: 'Sway', desc: 'Pendulum breeze swing' },
  { id: 'sparkle', label: 'Twinkle', desc: 'Glimmer pulse & opacity' },
];

export interface ClipartMotionTransform {
  dx: number;
  dy: number;
  rotDeg: number;
  scaleX: number;
  scaleY: number;
  opacityMul: number;
}

export function computeClipartAnimTransform(
  spec: ClipartAnimationSpec | undefined,
  elapsedMs: number,
  layerW: number,
  layerH: number
): ClipartMotionTransform {
  if (!spec || spec.kind === 'none') {
    return { dx: 0, dy: 0, rotDeg: 0, scaleX: 1, scaleY: 1, opacityMul: 1 };
  }
  const speed = Math.max(0.35, Math.min(2.5, spec.speed ?? 1));
  const t = (Math.max(0, elapsedMs) / 1000) * speed;

  switch (spec.kind) {
    case 'bob':
      return {
        dx: 0,
        dy: Math.sin(t * 2.6) * Math.max(4, Math.min(28, layerH * 0.06)),
        rotDeg: Math.sin(t * 1.3) * 1.5,
        scaleX: 1,
        scaleY: 1,
        opacityMul: 1,
      };
    case 'bounce': {
      const wave = Math.abs(Math.sin(t * 3.1));
      const squash = wave < 0.14 ? 1 + (0.14 - wave) * 0.65 : 1;
      const stretch = wave < 0.14 ? 1 - (0.14 - wave) * 0.45 : 1;
      return {
        dx: 0,
        dy: -wave * Math.max(8, Math.min(36, layerH * 0.1)),
        rotDeg: 0,
        scaleX: squash,
        scaleY: stretch,
        opacityMul: 1,
      };
    }
    case 'pulse': {
      const s = 1 + Math.sin(t * 3.5) * 0.085;
      return { dx: 0, dy: 0, rotDeg: 0, scaleX: s, scaleY: s, opacityMul: 1 };
    }
    case 'wiggle': {
      const cycle = Math.sin(t * 7.2);
      const decay = 0.5 + 0.5 * Math.sin(t * 2.1);
      return {
        dx: cycle * 2.5 * decay,
        dy: 0,
        rotDeg: cycle * (4 + 8 * decay),
        scaleX: 1,
        scaleY: 1,
        opacityMul: 1,
      };
    }
    case 'spin':
      return {
        dx: 0,
        dy: 0,
        rotDeg: (t * 95) % 360,
        scaleX: 1,
        scaleY: 1,
        opacityMul: 1,
      };
    case 'sway':
      return {
        dx: Math.sin(t * 2.2) * Math.max(3, Math.min(18, layerW * 0.04)),
        dy: Math.abs(Math.cos(t * 2.2)) * -3,
        rotDeg: Math.sin(t * 2.2) * 7.5,
        scaleX: 1,
        scaleY: 1,
        opacityMul: 1,
      };
    case 'sparkle': {
      const s = 1 + Math.sin(t * 4.8) * 0.08;
      const op = 0.68 + 0.32 * (0.5 + 0.5 * Math.sin(t * 4.8));
      return {
        dx: 0,
        dy: 0,
        rotDeg: Math.sin(t * 2.4) * 5,
        scaleX: s,
        scaleY: s,
        opacityMul: op,
      };
    }
    default:
      return { dx: 0, dy: 0, rotDeg: 0, scaleX: 1, scaleY: 1, opacityMul: 1 };
  }
}
