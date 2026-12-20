import { ImageFilters } from '../types/studio';
import {
  colorGuidedFilterAlpha,
  decontaminateEdgesRgb,
  runSmartGrabCutAuto,
} from './graphCutEngine';

export function buildCssFilterString(f: ImageFilters): string {
  const parts: string[] = [];
  if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
  if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
  if (f.saturation !== 100) parts.push(`saturate(${f.saturation}%)`);
  if (f.hue !== 0) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.blur > 0) parts.push(`blur(${f.blur}px)`);
  if (f.sepia > 0) parts.push(`sepia(${f.sepia}%)`);
  if (f.grayscale > 0) parts.push(`grayscale(${f.grayscale}%)`);
  if (f.invert > 0) parts.push(`invert(${f.invert}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export const PHOTO_FILTER_PRESETS: Array<{ name: string; patch: Partial<ImageFilters> }> = [
  { name: 'Original', patch: { brightness: 100, contrast: 100, saturation: 100, hue: 0, sepia: 0, grayscale: 0, invert: 0, blur: 0, tintStrength: 0 } },
  { name: 'Vivid', patch: { brightness: 106, contrast: 118, saturation: 138, sepia: 0, grayscale: 0 } },
  { name: 'Mono', patch: { brightness: 104, contrast: 122, saturation: 0, grayscale: 100, sepia: 0 } },
  { name: 'Warm Film', patch: { brightness: 104, contrast: 106, saturation: 112, sepia: 28, hue: -6 } },
  { name: 'Cool Matte', patch: { brightness: 105, contrast: 92, saturation: 85, hue: 10, tintColor: '#38BDF8', tintStrength: 14 } },
  { name: 'Sepia Ink', patch: { brightness: 98, contrast: 112, saturation: 65, sepia: 78 } },
  { name: 'Cobalt Duo', patch: { brightness: 105, contrast: 125, grayscale: 100, tintColor: '#2563EB', tintStrength: 45 } },
  { name: 'Noir Punch', patch: { brightness: 94, contrast: 148, grayscale: 100, sepia: 0 } },
];

export type AutoCutoutMode = 'smart' | 'auto-edge' | 'global';

export interface CutoutOptions {
  tolerance: number; // 5 to 95
  feather: number; // 0 to 25
  mode: AutoCutoutMode;
  extraSeeds: Array<{ x: number; y: number }>; // background points to force-remove
  protectedPoints: Array<{ x: number; y: number }>; // foreground points to force-keep
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

// Perceptual redmean color distance (0..~765) normalized to 0..255 scale
function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const rmean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const dist = Math.sqrt((((512 + rmean) * dr * dr) >> 8) + 4 * dg * dg + (((767 - rmean) * db * db) >> 8));
  return dist / 3; // roughly 0..255
}

/**
 * Refines an existing cutout's alpha matte & eliminates colored edge halos
 * using full-resolution 3-channel RGB Color-Guided Filter matting +
 * nearest-foreground RGB color propagation.
 */
export function refineCutoutEdgesLocally(
  workingImageData: ImageData,
  originalImageData: ImageData,
  options: { radius?: number; crispness?: number; defringe?: boolean } = {}
): ImageData {
  const { width, height, data } = workingImageData;
  const orig = originalImageData.data;
  const n = width * height;
  const radius = Math.max(2, Math.min(12, Math.round(options.radius ?? 5)));
  const eps = 0.0008;

  const alphaProb = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    alphaProb[i] = data[i * 4 + 3] / 255;
  }

  const refined = colorGuidedFilterAlpha(alphaProb, orig, width, height, radius, eps);
  const crisp = options.crispness ?? 6.8;
  const alphaMask = new Uint8Array(n);
  const out = new Uint8ClampedArray(data);

  for (let i = 0; i < n; i++) {
    const i4 = i * 4;
    const origA = orig[i4 + 3];
    if (origA <= 4) {
      alphaMask[i] = 0;
      out[i4 + 3] = 0;
      continue;
    }
    const base = alphaProb[i];
    // Preserve solid interior and fully erased regions; refine the boundary band
    let nextP: number;
    if (base >= 0.96 && refined[i] >= 0.85) {
      nextP = 1;
    } else if (base <= 0.04 && refined[i] <= 0.15) {
      nextP = 0;
    } else {
      const sCurve = 1 / (1 + Math.exp(-(refined[i] - 0.5) * crisp));
      nextP = sCurve;
      if (nextP > 0.96) nextP = 1;
      else if (nextP < 0.04) nextP = 0;
    }
    const a = Math.min(origA, Math.max(0, Math.min(255, Math.round(nextP * 255))));
    alphaMask[i] = a;
    out[i4 + 3] = a;
    // Pull original RGB where newly feathering semi-transparent edge pixels
    if (a > 0 && data[i4 + 3] < 24) {
      out[i4] = orig[i4];
      out[i4 + 1] = orig[i4 + 1];
      out[i4 + 2] = orig[i4 + 2];
    }
  }

  if (options.defringe !== false) {
    decontaminateEdgesRgb(out, alphaMask, width, height, 5);
  }

  return new ImageData(out, width, height);
}

/**
 * Deterministic classical signal-processing Auto Enhance analyzer.
 * Uses percentile luminance stretching, Minkowski Shades-of-Gray white balance
 * (p=6), and saturation-aware vibrancy scoring to compute balanced non-clipping
 * ImageFilters with zero AI or neural models.
 */
export function analyzeAutoEnhanceFilters(imgData: ImageData): {
  patch: Partial<ImageFilters>;
  summary: string;
} {
  const { width, height, data } = imgData;
  const total = width * height;
  const stride = Math.max(1, Math.floor(total / 14000));

  const lumaHist = new Int32Array(256);
  let samples = 0;
  let sumR6 = 0;
  let sumG6 = 0;
  let sumB6 = 0;
  let sumSat = 0;
  let skinCount = 0;

  for (let i = 0; i < total; i += stride) {
    const i4 = i * 4;
    if (data[i4 + 3] < 32) continue;
    const r = data[i4];
    const g = data[i4 + 1];
    const b = data[i4 + 2];

    const lum = Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
    lumaHist[lum]++;

    // Shades-of-Gray p=6 illuminant estimate ignores extreme clipped blacks/whites
    if (lum > 18 && lum < 244) {
      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      sumR6 += Math.pow(rn, 6);
      sumG6 += Math.pow(gn, 6);
      sumB6 += Math.pow(bn, 6);
    }

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    sumSat += sat;
    // Rough heuristic for warm skin-tone presence so vibrancy stays flattering
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) {
      skinCount++;
    }
    samples++;
  }

  if (samples < 10) {
    return {
      patch: { brightness: 100, contrast: 100, saturation: 100, tintStrength: 0 },
      summary: 'Already balanced',
    };
  }

  const percentile = (p: number) => {
    const target = samples * p;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += lumaHist[v];
      if (acc >= target) return v;
    }
    return 255;
  };

  const p02 = percentile(0.02);
  const p50 = percentile(0.5);
  const p98 = percentile(0.98);
  const dynRange = Math.max(40, p98 - p02);

  // Target median around 128-132 with gentle clamped brightness shift
  const targetMid = 130;
  const rawBrightness = 100 + (targetMid - p50) * 0.42;
  const brightness = Math.round(Math.max(82, Math.min(126, rawBrightness)));

  // Stretch contrast when histogram is narrow/flat; relax slightly if harsh
  const rawContrast = 100 + (195 - dynRange) * 0.24;
  const contrast = Math.round(Math.max(94, Math.min(132, rawContrast)));

  // Vibrancy boost scaled down when image is already vivid or portrait-heavy
  const avgSat = sumSat / samples;
  const skinRatio = skinCount / samples;
  const targetSat = skinRatio > 0.22 ? 0.31 : 0.37;
  const rawSaturation = 100 + (targetSat - avgSat) * 115;
  const saturation = Math.round(Math.max(96, Math.min(130, rawSaturation)));

  // Shades-of-Gray illuminant neutralizer -> subtle opposing color tint when cast is strong
  const eR = Math.pow(sumR6 / Math.max(1, samples), 1 / 6);
  const eG = Math.pow(sumG6 / Math.max(1, samples), 1 / 6);
  const eB = Math.pow(sumB6 / Math.max(1, samples), 1 / 6);
  const eAvg = (eR + eG + eB) / 3 || 1;
  const castR = eR / eAvg;
  const castB = eB / eAvg;
  const castSpread = Math.abs(castR - castB);

  let tintColor = '#FFFFFF';
  let tintStrength = 0;
  if (castSpread > 0.085) {
    // Warm yellow/orange cast -> gentle cool cyan counter-tint; cool blue cast -> gentle warm cream
    if (castR > castB) {
      tintColor = '#7DD3FC';
      tintStrength = Math.round(Math.min(14, (castSpread - 0.06) * 65));
    } else {
      tintColor = '#FDE68A';
      tintStrength = Math.round(Math.min(12, (castSpread - 0.06) * 58));
    }
  }

  const notes: string[] = [];
  if (Math.abs(brightness - 100) >= 4) notes.push(brightness > 100 ? 'lifted exposure' : 'tamed highlights');
  if (contrast >= 106) notes.push('expanded contrast');
  if (saturation >= 106) notes.push('balanced vibrance');
  if (tintStrength > 0) notes.push(castR > castB ? 'cooled warm cast' : 'warmed cool cast');

  return {
    patch: {
      brightness,
      contrast,
      saturation,
      hue: 0,
      blur: 0,
      sepia: 0,
      grayscale: 0,
      invert: 0,
      tintColor,
      tintStrength,
    },
    summary: notes.length > 0 ? notes.join(' · ') : 'Subtle studio balance',
  };
}

/**
 * Local, 100% offline background removal engine.
 * - 'smart': SLIC Superpixels + Geodesic Boundary Connectivity + Full-Covariance GMM GrabCut + Dinic Min-Cut + 3-Channel RGB Color-Guided Filter
 * - 'auto-edge': Contiguous border + tap-seed flood-fill matting
 * - 'global': Global color key matting
 */
export function removeBackgroundLocally(sourceImageData: ImageData, opts: CutoutOptions): ImageData {
  if (opts.mode === 'smart') {
    return runSmartGrabCutAuto(sourceImageData, null, {
      tolerance: opts.tolerance,
      feather: opts.feather,
      keepPoints: opts.protectedPoints,
      removePoints: opts.extraSeeds,
    });
  }

  const { width, height, data } = sourceImageData;
  const out = new Uint8ClampedArray(data);
  const total = width * height;

  // 1. Sample border pixels to find dominant background palette clusters
  const borderSamples: RGB[] = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 60));

  for (let x = 0; x < width; x += step) {
    const topIdx = x * 4;
    if (data[topIdx + 3] > 20) borderSamples.push({ r: data[topIdx], g: data[topIdx + 1], b: data[topIdx + 2] });
    const botIdx = ((height - 1) * width + x) * 4;
    if (data[botIdx + 3] > 20) borderSamples.push({ r: data[botIdx], g: data[botIdx + 1], b: data[botIdx + 2] });
  }
  for (let y = 0; y < height; y += step) {
    const leftIdx = y * width * 4;
    if (data[leftIdx + 3] > 20) borderSamples.push({ r: data[leftIdx], g: data[leftIdx + 1], b: data[leftIdx + 2] });
    const rightIdx = (y * width + (width - 1)) * 4;
    if (data[rightIdx + 3] > 20) borderSamples.push({ r: data[rightIdx], g: data[rightIdx + 1], b: data[rightIdx + 2] });
  }

  const clusters: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (const s of borderSamples) {
    let matched = false;
    for (const c of clusters) {
      if (colorDistance(s.r, s.g, s.b, c.r, c.g, c.b) < 22) {
        c.r = (c.r * c.count + s.r) / (c.count + 1);
        c.g = (c.g * c.count + s.g) / (c.count + 1);
        c.b = (c.b * c.count + s.b) / (c.count + 1);
        c.count++;
        matched = true;
        break;
      }
    }
    if (!matched && clusters.length < 8) {
      clusters.push({ r: s.r, g: s.g, b: s.b, count: 1 });
    }
  }

  const seedColors: RGB[] = clusters
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((c) => ({ r: c.r, g: c.g, b: c.b }));

  for (const pt of opts.extraSeeds) {
    const px = Math.max(0, Math.min(width - 1, Math.round(pt.x)));
    const py = Math.max(0, Math.min(height - 1, Math.round(pt.y)));
    const idx = (py * width + px) * 4;
    if (data[idx + 3] > 10) {
      seedColors.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
    }
  }

  if (seedColors.length === 0) {
    return new ImageData(out, width, height);
  }

  const protectedColors: RGB[] = opts.protectedPoints.map((pt) => {
    const px = Math.max(0, Math.min(width - 1, Math.round(pt.x)));
    const py = Math.max(0, Math.min(height - 1, Math.round(pt.y)));
    const idx = (py * width + px) * 4;
    return { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
  });

  const hardTol = opts.tolerance;
  const softTol = opts.tolerance + Math.max(4, opts.feather * 1.4);
  const alphaMask = new Uint8Array(total);
  alphaMask.fill(255);

  const minSeedDist = (idx4: number): number => {
    const r = data[idx4], g = data[idx4 + 1], b = data[idx4 + 2];
    for (const pc of protectedColors) {
      if (colorDistance(r, g, b, pc.r, pc.g, pc.b) < Math.max(16, hardTol * 0.6)) {
        return 999;
      }
    }
    let best = 999;
    for (const sc of seedColors) {
      const d = colorDistance(r, g, b, sc.r, sc.g, sc.b);
      if (d < best) best = d;
    }
    return best;
  };

  if (opts.mode === 'global') {
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (data[i4 + 3] === 0) {
        alphaMask[i] = 0;
        continue;
      }
      const dist = minSeedDist(i4);
      if (dist <= hardTol) {
        alphaMask[i] = 0;
      } else if (dist < softTol) {
        const t = (dist - hardTol) / Math.max(1, softTol - hardTol);
        alphaMask[i] = Math.round(t * 255);
      }
    }
  } else {
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (idx: number) => {
      if (idx < 0 || idx >= total || visited[idx]) return;
      visited[idx] = 1;
      const i4 = idx * 4;
      if (data[i4 + 3] <= 10) {
        alphaMask[idx] = 0;
        queue[tail++] = idx;
        return;
      }
      const dist = minSeedDist(i4);
      if (dist <= hardTol) {
        alphaMask[idx] = 0;
        queue[tail++] = idx;
      } else if (dist < softTol) {
        const t = (dist - hardTol) / Math.max(1, softTol - hardTol);
        alphaMask[idx] = Math.round(t * 255);
      }
    };

    for (let x = 0; x < width; x++) {
      tryEnqueue(x);
      tryEnqueue((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      tryEnqueue(y * width);
      tryEnqueue(y * width + (width - 1));
    }

    for (const pt of opts.extraSeeds) {
      const px = Math.max(0, Math.min(width - 1, Math.round(pt.x)));
      const py = Math.max(0, Math.min(height - 1, Math.round(pt.y)));
      tryEnqueue(py * width + px);
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      if (cx > 0) tryEnqueue(cur - 1);
      if (cx < width - 1) tryEnqueue(cur + 1);
      if (cy > 0) tryEnqueue(cur - width);
      if (cy < height - 1) tryEnqueue(cur + width);
    }
  }

  if (opts.feather > 2) {
    const smoothed = new Uint8Array(alphaMask);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const a = alphaMask[i];
        if (a > 0 && a < 255) {
          const avg =
            (alphaMask[i - 1] +
              alphaMask[i + 1] +
              alphaMask[i - width] +
              alphaMask[i + width] +
              a * 2) /
            6;
          smoothed[i] = Math.round(avg);
        }
      }
    }
    for (let i = 0; i < total; i++) {
      out[i * 4 + 3] = Math.min(out[i * 4 + 3], smoothed[i]);
    }
  } else {
    for (let i = 0; i < total; i++) {
      out[i * 4 + 3] = Math.min(out[i * 4 + 3], alphaMask[i]);
    }
  }

  return new ImageData(out, width, height);
}

/**
 * Computes a fast multi-channel Sobel edge magnitude map (0..255)
 * so both luminance edges and isoluminant hue edges are detected.
 */
export function computeEdgeMap(imgData: ImageData): Uint8Array {
  const { width, height, data } = imgData;
  const edges = new Uint8Array(width * height);
  if (width < 3 || height < 3) return edges;

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i00 = ((y - 1) * width + (x - 1)) * 4;
      const i01 = i00 + 4;
      const i02 = i00 + 8;
      const i10 = (row + (x - 1)) * 4;
      const i12 = i10 + 8;
      const i20 = ((y + 1) * width + (x - 1)) * 4;
      const i21 = i20 + 4;
      const i22 = i20 + 8;

      let maxGrad = 0;
      for (let c = 0; c < 3; c++) {
        const gx =
          -data[i00 + c] +
          data[i02 + c] -
          2 * data[i10 + c] +
          2 * data[i12 + c] -
          data[i20 + c] +
          data[i22 + c];
        const gy =
          -data[i00 + c] -
          2 * data[i01 + c] -
          data[i02 + c] +
          data[i20 + c] +
          2 * data[i21 + c] +
          data[i22 + c];
        const g = Math.abs(gx) + Math.abs(gy);
        if (g > maxGrad) maxGrad = g;
      }

      // Normalize roughly from 0..1020 down to 0..255
      edges[row + x] = Math.min(255, Math.round(maxGrad * 0.35));
    }
  }
  return edges;
}

function blurGrayMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  const r = Math.min(18, Math.max(1, Math.round(radius)));
  const temp = new Uint8Array(mask.length);
  const out = new Uint8Array(mask.length);
  const win = r * 2 + 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += mask[row + Math.max(0, Math.min(width - 1, k))];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = Math.round(sum / win);
      sum +=
        mask[row + Math.min(width - 1, x + r + 1)] -
        mask[row + Math.max(0, x - r)];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += temp[Math.max(0, Math.min(height - 1, k)) * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = Math.round(sum / win);
      sum +=
        temp[Math.min(height - 1, y + r + 1) * width + x] -
        temp[Math.max(0, y - r) * width + x];
    }
  }
  return out;
}

export interface CutoutWandOptions {
  tolerance: number; // 1..95
  feather: number; // 0..24
  contiguous: boolean;
  edgeProtect?: number; // 0..100
}

/**
 * Generates a 0..255 selection mask seeded at (seed.x, seed.y).
 * Supports contiguous flood-fill with edge resistance and global color matching.
 */
export function computeCutoutWandMask(
  imgData: ImageData,
  seed: { x: number; y: number },
  opts: CutoutWandOptions,
  edgeMap?: Uint8Array
): Uint8Array {
  const { width, height, data } = imgData;
  const total = width * height;
  const mask = new Uint8Array(total);
  const px = Math.max(0, Math.min(width - 1, Math.round(seed.x)));
  const py = Math.max(0, Math.min(height - 1, Math.round(seed.y)));
  const startIdx4 = (py * width + px) * 4;
  if (data[startIdx4 + 3] < 8) return mask;

  const tr = data[startIdx4];
  const tg = data[startIdx4 + 1];
  const tb = data[startIdx4 + 2];

  const hardTol = Math.max(3, opts.tolerance);
  const softTol = hardTol + Math.max(2, opts.feather * 1.25);
  const edgeProtect = opts.edgeProtect ?? 55;
  const edgeLimit = 225 - edgeProtect * 1.45;

  if (!opts.contiguous) {
    for (let i = 0; i < total; i++) {
      const i4 = i * 4;
      if (data[i4 + 3] < 8) continue;
      const d = colorDistance(data[i4], data[i4 + 1], data[i4 + 2], tr, tg, tb);
      if (d <= hardTol) {
        mask[i] = 255;
      } else if (d < softTol) {
        const t = 1 - (d - hardTol) / Math.max(1, softTol - hardTol);
        mask[i] = Math.round(t * 255);
      }
    }
  } else {
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const tryVisit = (idx: number, isStart = false) => {
      if (idx < 0 || idx >= total || visited[idx]) return;
      visited[idx] = 1;
      const i4 = idx * 4;
      if (data[i4 + 3] < 8) return;

      const d = colorDistance(data[i4], data[i4 + 1], data[i4 + 2], tr, tg, tb);
      const edgeVal = edgeMap ? edgeMap[idx] : 0;

      if (!isStart && edgeVal > edgeLimit && d > hardTol * 0.45) {
        if (d < softTol) {
          const t = (1 - (d - hardTol * 0.45) / Math.max(1, softTol - hardTol * 0.45)) * 0.65;
          mask[idx] = Math.max(mask[idx], Math.round(Math.max(0, t) * 255));
        }
        return;
      }

      if (d <= hardTol) {
        mask[idx] = 255;
        queue[tail++] = idx;
      } else if (d < softTol) {
        const t = 1 - (d - hardTol) / Math.max(1, softTol - hardTol);
        mask[idx] = Math.round(t * 255);
      }
    };

    tryVisit(py * width + px, true);
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      if (cx > 0) tryVisit(cur - 1);
      if (cx < width - 1) tryVisit(cur + 1);
      if (cy > 0) tryVisit(cur - width);
      if (cy < height - 1) tryVisit(cur + width);
    }
  }

  if (opts.feather > 0) {
    return blurGrayMask(mask, width, height, Math.max(1, Math.round(opts.feather * 0.6)));
  }
  return mask;
}

export function combineCutoutMasks(
  prev: Uint8Array | null,
  incoming: Uint8Array,
  mode: 'replace' | 'add' | 'subtract'
): Uint8Array {
  if (!prev || mode === 'replace') {
    return new Uint8Array(incoming);
  }
  const out = new Uint8Array(prev.length);
  if (mode === 'add') {
    for (let i = 0; i < out.length; i++) {
      out[i] = Math.max(prev[i], incoming[i]);
    }
    return out;
  }
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.max(0, prev[i] - incoming[i]);
  }
  return out;
}

export function applyCutoutWandMask(
  imgData: ImageData,
  mask: Uint8Array,
  action: 'erase' | 'keep-only'
): ImageData {
  const { width, height, data } = imgData;
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  for (let i = 0; i < total; i++) {
    const i4 = i * 4;
    if (out[i4 + 3] === 0) continue;
    const m = mask[i] / 255;
    out[i4 + 3] =
      action === 'erase'
        ? Math.round(out[i4 + 3] * (1 - m))
        : Math.round(out[i4 + 3] * m);
  }
  return new ImageData(out, width, height);
}

export interface MagicBrushDabOptions {
  radius: number;
  softness: number; // 0..1
  tolerance: number; // 5..90
  edgeSensitivity: number; // 0..100
  lockedTargetColor?: RGB | null;
}

let magicVisitedBuf = new Uint8Array(0);
let magicQueueBuf = new Int32Array(0);

/**
 * Edge-aware Magic Brush Eraser dab:
 * Samples target color near the brush center (or uses lockedTargetColor),
 * then performs a bounded local flood inside the brush radius that stops
 * cleanly at Sobel edges and color discontinuities.
 */
export function paintMagicBrushDab(
  working: ImageData,
  original: ImageData,
  edgeMap: Uint8Array,
  cx: number,
  cy: number,
  opts: MagicBrushDabOptions
): { sampledColor: RGB | null; erasedAny: boolean } {
  const { width, height, data } = working;
  const origData = original.data;
  const radius = Math.max(2, opts.radius);
  const rSq = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw <= 0 || bh <= 0) return { sampledColor: opts.lockedTargetColor ?? null, erasedAny: false };

  const hardTol = Math.max(6, opts.tolerance);
  const softTol = hardTol + Math.max(6, opts.softness * 26);
  const edgeLimit = 225 - opts.edgeSensitivity * 1.6;
  const stepColorLimit = Math.max(12, opts.tolerance * 0.95 - opts.edgeSensitivity * 0.22);

  // Find best seed inside brush radius
  let seedX = -1;
  let seedY = -1;
  let bestScore = Infinity;

  const centerX = Math.max(minX, Math.min(maxX, Math.round(cx)));
  const centerY = Math.max(minY, Math.min(maxY, Math.round(cy)));
  const centerIdx4 = (centerY * width + centerX) * 4;

  if (!opts.lockedTargetColor && data[centerIdx4 + 3] > 10) {
    seedX = centerX;
    seedY = centerY;
  } else {
    const searchR = opts.lockedTargetColor ? radius * 0.92 : radius * 0.65;
    const searchRSq = searchR * searchR;
    const locked = opts.lockedTargetColor;
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const dySq = dy * dy;
      const rowOff = y * width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dySq;
        if (dSq > searchRSq) continue;
        const i4 = (rowOff + x) * 4;
        if (data[i4 + 3] <= 10) continue;
        const dCenter = Math.sqrt(dSq);
        if (locked) {
          const cd = colorDistance(
            origData[i4],
            origData[i4 + 1],
            origData[i4 + 2],
            locked.r,
            locked.g,
            locked.b
          );
          if (cd > softTol) continue;
          const score = cd * 2 + dCenter;
          if (score < bestScore) {
            bestScore = score;
            seedX = x;
            seedY = y;
          }
        } else if (dCenter < bestScore) {
          bestScore = dCenter;
          seedX = x;
          seedY = y;
        }
      }
    }
  }

  if (seedX < 0 || seedY < 0) {
    return { sampledColor: opts.lockedTargetColor ?? null, erasedAny: false };
  }

  const seedIdx4 = (seedY * width + seedX) * 4;
  const sampledColor: RGB = opts.lockedTargetColor ?? {
    r: origData[seedIdx4],
    g: origData[seedIdx4 + 1],
    b: origData[seedIdx4 + 2],
  };

  const tr = sampledColor.r;
  const tg = sampledColor.g;
  const tb = sampledColor.b;
  const innerR = radius * (1 - opts.softness * 0.72);
  const invOuterR = 1 / Math.max(0.5, radius - innerR);
  const invSoftSpan = 1 / Math.max(1, softTol - hardTol);
  const edgeSoftThresh = edgeLimit * 0.72;
  const invEdgeSpan = 1 / Math.max(16, edgeLimit * 0.55);

  const localTotal = bw * bh;
  if (magicVisitedBuf.length < localTotal) {
    magicVisitedBuf = new Uint8Array(localTotal);
    magicQueueBuf = new Int32Array(localTotal);
  } else {
    magicVisitedBuf.fill(0, 0, localTotal);
  }
  const visited = magicVisitedBuf;
  const queue = magicQueueBuf;
  let head = 0;
  let tail = 0;
  let erasedAny = false;

  const startLocal = (seedY - minY) * bw + (seedX - minX);
  visited[startLocal] = 1;
  queue[tail++] = startLocal;

  const processDabPixel = (gx: number, gy: number): boolean => {
    const dx = gx - cx;
    const dy = gy - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq > rSq) return false;
    const gIdx = gy * width + gx;
    const i4 = gIdx * 4;
    if (data[i4 + 3] <= 2) return false;

    const d = colorDistance(origData[i4], origData[i4 + 1], origData[i4 + 2], tr, tg, tb);
    if (d > softTol) return false;

    const dist = Math.sqrt(dSq);
    const edgeVal = edgeMap[gIdx] ?? 0;
    const colorAlpha = d <= hardTol ? 1 : 1 - (d - hardTol) * invSoftSpan;
    const brushAlpha = dist <= innerR ? 1 : 1 - (dist - innerR) * invOuterR;
    const edgeDamp =
      edgeVal > edgeSoftThresh
        ? Math.max(0.12, 1 - (edgeVal - edgeSoftThresh) * invEdgeSpan)
        : 1;

    const eraseFactor = Math.max(0, Math.min(1, colorAlpha * brushAlpha * edgeDamp));
    if (eraseFactor > 0.01) {
      const nextA = Math.round(data[i4 + 3] * (1 - eraseFactor));
      if (nextA < data[i4 + 3]) {
        data[i4 + 3] = nextA;
        erasedAny = true;
      }
    }
    return d <= hardTol && edgeVal <= edgeLimit;
  };

  const startExpand = processDabPixel(seedX, seedY);
  if (!startExpand) {
    const startI4 = (seedY * width + seedX) * 4;
    const startD = colorDistance(origData[startI4], origData[startI4 + 1], origData[startI4 + 2], tr, tg, tb);
    if (startD > softTol) {
      return { sampledColor, erasedAny };
    }
  }

  const edgeStepLimit = edgeLimit * 0.65;
  const tryNeighbor = (nlx: number, nly: number, cr: number, cg: number, cb: number) => {
    if (nlx < 0 || nlx >= bw || nly < 0 || nly >= bh) return;
    const nLocal = nly * bw + nlx;
    if (visited[nLocal]) return;
    visited[nLocal] = 1;

    const ngx = minX + nlx;
    const ngy = minY + nly;
    const nIdx = ngy * width + ngx;
    const nI4 = nIdx * 4;
    const stepDist = colorDistance(cr, cg, cb, origData[nI4], origData[nI4 + 1], origData[nI4 + 2]);
    const nEdge = edgeMap[nIdx] ?? 0;
    if (stepDist > stepColorLimit && nEdge > edgeStepLimit) {
      return;
    }
    if (processDabPixel(ngx, ngy)) {
      queue[tail++] = nLocal;
    }
  };

  while (head < tail) {
    const curL = queue[head++];
    const lx = curL % bw;
    const ly = (curL - lx) / bw;
    const curI4 = ((minY + ly) * width + (minX + lx)) * 4;
    const cr = origData[curI4];
    const cg = origData[curI4 + 1];
    const cb = origData[curI4 + 2];

    tryNeighbor(lx - 1, ly, cr, cg, cb);
    tryNeighbor(lx + 1, ly, cr, cg, cb);
    tryNeighbor(lx, ly - 1, cr, cg, cb);
    tryNeighbor(lx, ly + 1, cr, cg, cb);
  }

  return { sampledColor, erasedAny };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}
