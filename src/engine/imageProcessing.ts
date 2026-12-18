import { ImageFilters } from '../types/studio';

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

// Fast sRGB (0..255) -> approximate CIE-Lab conversion LUT-assisted
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function cbrtApprox(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}
function rgbToLabPixel(r: number, g: number, b: number): [number, number, number] {
  const rl = SRGB_TO_LIN[r & 255];
  const gl = SRGB_TO_LIN[g & 255];
  const bl = SRGB_TO_LIN[b & 255];
  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;
  const fx = cbrtApprox(x);
  const fy = cbrtApprox(y);
  const fz = cbrtApprox(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

interface LabCluster {
  L: number;
  a: number;
  b: number;
  weight: number;
}

function clusterLabSamples(
  samplesL: Float32Array,
  samplesA: Float32Array,
  samplesB: Float32Array,
  indices: number[],
  maxClusters: number
): LabCluster[] {
  if (indices.length === 0) return [];
  const stride = Math.max(1, Math.floor(indices.length / 450));
  const picks: number[] = [];
  for (let i = 0; i < indices.length; i += stride) picks.push(indices[i]);

  // Farthest-point initialization for crisp diverse clusters
  const k = Math.min(maxClusters, picks.length);
  const centroids: LabCluster[] = [];
  const firstIdx = picks[Math.floor(picks.length / 2)];
  centroids.push({ L: samplesL[firstIdx], a: samplesA[firstIdx], b: samplesB[firstIdx], weight: 1 });

  const minD2 = new Float32Array(picks.length).fill(Infinity);
  for (let c = 1; c < k; c++) {
    const last = centroids[c - 1];
    let farIdx = 0;
    let farVal = -1;
    for (let i = 0; i < picks.length; i++) {
      const pi = picks[i];
      const dL = samplesL[pi] - last.L;
      const da = samplesA[pi] - last.a;
      const db = samplesB[pi] - last.b;
      const d2 = dL * dL + da * da + db * db;
      if (d2 < minD2[i]) minD2[i] = d2;
      if (minD2[i] > farVal) {
        farVal = minD2[i];
        farIdx = i;
      }
    }
    const fp = picks[farIdx];
    centroids.push({ L: samplesL[fp], a: samplesA[fp], b: samplesB[fp], weight: 1 });
  }

  // 4 quick k-means Lloyd passes
  const sumL = new Float64Array(k);
  const sumA = new Float64Array(k);
  const sumB = new Float64Array(k);
  const counts = new Int32Array(k);

  for (let iter = 0; iter < 4; iter++) {
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    counts.fill(0);
    for (let i = 0; i < picks.length; i++) {
      const pi = picks[i];
      const L = samplesL[pi];
      const a = samplesA[pi];
      const b = samplesB[pi];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dL = L - centroids[c].L;
        const da = a - centroids[c].a;
        const db = b - centroids[c].b;
        const d2 = dL * dL + da * da + db * db;
        if (d2 < bestD) {
          bestD = d2;
          bestC = c;
        }
      }
      sumL[bestC] += L;
      sumA[bestC] += a;
      sumB[bestC] += b;
      counts[bestC]++;
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c].L = sumL[c] / counts[c];
        centroids[c].a = sumA[c] / counts[c];
        centroids[c].b = sumB[c] / counts[c];
        centroids[c].weight = counts[c] / picks.length;
      }
    }
  }
  return centroids.filter((c) => c.weight > 0.005);
}

function minLabClusterDist(
  L: number,
  a: number,
  b: number,
  clusters: LabCluster[]
): number {
  let best = 1e6;
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    const dL = (L - c.L) * 0.88; // slight L weight reduction handles cast shadows cleanly
    const da = a - c.a;
    const db = b - c.b;
    const d = Math.sqrt(dL * dL + da * da + db * db);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Multi-stage offline Smart Auto Subject Cutout + GrabCut + Joint-Bilateral Alpha Matting.
 */
function runSmartSubjectCutout(sourceImageData: ImageData, opts: CutoutOptions): ImageData {
  const { width, height, data } = sourceImageData;
  const out = new Uint8ClampedArray(data);
  const fullTotal = width * height;

  // 1. Build fast ~200px proxy grid with area-averaged RGB
  const maxProxyDim = 196;
  const proxyScale = Math.min(1, maxProxyDim / Math.max(width, height));
  const gw = Math.max(24, Math.round(width * proxyScale));
  const gh = Math.max(24, Math.round(height * proxyScale));
  const gTotal = gw * gh;

  const pR = new Float32Array(gTotal);
  const pG = new Float32Array(gTotal);
  const pB = new Float32Array(gTotal);
  const pA = new Float32Array(gTotal);
  const pL = new Float32Array(gTotal);
  const pLa = new Float32Array(gTotal);
  const pLb = new Float32Array(gTotal);

  const sxStep = width / gw;
  const syStep = height / gh;
  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor(gy * syStep);
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor((gy + 1) * syStep)));
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor(gx * sxStep);
      const x1 = Math.min(width, Math.max(x0 + 1, Math.floor((gx + 1) * sxStep)));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      let cnt = 0;
      const sampleStrideX = Math.max(1, Math.floor((x1 - x0) / 3));
      const sampleStrideY = Math.max(1, Math.floor((y1 - y0) / 3));
      for (let py = y0; py < y1; py += sampleStrideY) {
        const rowOff = py * width;
        for (let px = x0; px < x1; px += sampleStrideX) {
          const i4 = (rowOff + px) * 4;
          sr += data[i4];
          sg += data[i4 + 1];
          sb += data[i4 + 2];
          sa += data[i4 + 3];
          cnt++;
        }
      }
      const gi = gy * gw + gx;
      const inv = 1 / Math.max(1, cnt);
      const r = Math.round(sr * inv);
      const g = Math.round(sg * inv);
      const b = Math.round(sb * inv);
      pR[gi] = r;
      pG[gi] = g;
      pB[gi] = b;
      pA[gi] = sa * inv;
      const [L, La, Lb] = rgbToLabPixel(r, g, b);
      pL[gi] = L;
      pLa[gi] = La;
      pLb[gi] = Lb;
    }
  }

  // Compute proxy gradient magnitude for edge-barrier cost
  const pGrad = new Float32Array(gTotal);
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const i = y * gw + x;
      const gxL = pL[i + 1] - pL[i - 1];
      const gxa = pLa[i + 1] - pLa[i - 1];
      const gxb = pLb[i + 1] - pLb[i - 1];
      const gyL = pL[i + gw] - pL[i - gw];
      const gya = pLa[i + gw] - pLa[i - gw];
      const gyb = pLb[i + gw] - pLb[i - gw];
      pGrad[i] = Math.sqrt(gxL * gxL + gxa * gxa + gxb * gxb + gyL * gyL + gya * gya + gyb * gyb);
    }
  }

  // 2. Hard User Seed Masks on Proxy Grid
  // forcedLabel: 0 = free, 1 = forced foreground (protected), -1 = forced background (extraSeeds)
  const forcedLabel = new Int8Array(gTotal);
  const seedRadiusG = Math.max(2, Math.round(Math.min(gw, gh) * 0.025));

  const stampForcedSeed = (fx: number, fy: number, val: 1 | -1) => {
    const gx0 = Math.max(0, Math.min(gw - 1, Math.round((fx / Math.max(1, width)) * gw)));
    const gy0 = Math.max(0, Math.min(gh - 1, Math.round((fy / Math.max(1, height)) * gh)));
    const centerIdx = gy0 * gw + gx0;
    const cL = pL[centerIdx];
    const ca = pLa[centerIdx];
    const cb = pLb[centerIdx];
    for (let dy = -seedRadiusG; dy <= seedRadiusG; dy++) {
      const ny = gy0 + dy;
      if (ny < 0 || ny >= gh) continue;
      for (let dx = -seedRadiusG; dx <= seedRadiusG; dx++) {
        const nx = gx0 + dx;
        if (nx < 0 || nx >= gw) continue;
        if (dx * dx + dy * dy > seedRadiusG * seedRadiusG) continue;
        const ni = ny * gw + nx;
        const dLab = Math.hypot(pL[ni] - cL, pLa[ni] - ca, pLb[ni] - cb);
        if (dLab < 18) forcedLabel[ni] = val;
      }
    }
    forcedLabel[centerIdx] = val;
  };

  for (const pt of opts.extraSeeds) stampForcedSeed(pt.x, pt.y, -1);
  for (const pt of opts.protectedPoints) stampForcedSeed(pt.x, pt.y, 1);

  // 3. Minimum Barrier Distance (MBD) Transform from Border -> finds connected background even with gradients!
  const mbd = new Float32Array(gTotal);
  const minPathL = new Float32Array(gTotal);
  const maxPathL = new Float32Array(gTotal);
  const minPathA = new Float32Array(gTotal);
  const maxPathA = new Float32Array(gTotal);
  const minPathB = new Float32Array(gTotal);
  const maxPathB = new Float32Array(gTotal);

  for (let i = 0; i < gTotal; i++) {
    const x = i % gw;
    const y = (i - x) / gw;
    const onBorder = x === 0 || x === gw - 1 || y === 0 || y === gh - 1 || pA[i] < 24 || forcedLabel[i] === -1;
    if (onBorder && forcedLabel[i] !== 1) {
      mbd[i] = 0;
      minPathL[i] = maxPathL[i] = pL[i];
      minPathA[i] = maxPathA[i] = pLa[i];
      minPathB[i] = maxPathB[i] = pLb[i];
    } else {
      mbd[i] = 1e6;
      minPathL[i] = maxPathL[i] = pL[i];
      minPathA[i] = maxPathA[i] = pLa[i];
      minPathB[i] = maxPathB[i] = pLb[i];
    }
  }

  const relaxMbd = (cur: number, nbr: number) => {
    if (forcedLabel[cur] === 1) return;
    if (mbd[nbr] >= 1e5) return;
    const nMinL = Math.min(minPathL[nbr], pL[cur]);
    const nMaxL = Math.max(maxPathL[nbr], pL[cur]);
    const nMinA = Math.min(minPathA[nbr], pLa[cur]);
    const nMaxA = Math.max(maxPathA[nbr], pLa[cur]);
    const nMinB = Math.min(minPathB[nbr], pLb[cur]);
    const nMaxB = Math.max(maxPathB[nbr], pLb[cur]);
    const span =
      (nMaxL - nMinL) * 0.78 +
      (nMaxA - nMinA) * 1.15 +
      (nMaxB - nMinB) * 1.15 +
      pGrad[cur] * 0.25;
    if (span < mbd[cur] - 0.05) {
      mbd[cur] = span;
      minPathL[cur] = nMinL;
      maxPathL[cur] = nMaxL;
      minPathA[cur] = nMinA;
      maxPathA[cur] = nMaxA;
      minPathB[cur] = nMinB;
      maxPathB[cur] = nMaxB;
    }
  };

  for (let pass = 0; pass < 4; pass++) {
    const forward = pass % 2 === 0;
    const yStart = forward ? 0 : gh - 1;
    const yEnd = forward ? gh : -1;
    const yStep = forward ? 1 : -1;
    const xStart = forward ? 0 : gw - 1;
    const xEnd = forward ? gw : -1;
    const xStep = forward ? 1 : -1;
    for (let y = yStart; y !== yEnd; y += yStep) {
      for (let x = xStart; x !== xEnd; x += xStep) {
        const i = y * gw + x;
        if (forward) {
          if (x > 0) relaxMbd(i, i - 1);
          if (y > 0) relaxMbd(i, i - gw);
          if (x > 0 && y > 0) relaxMbd(i, i - gw - 1);
        } else {
          if (x < gw - 1) relaxMbd(i, i + 1);
          if (y < gh - 1) relaxMbd(i, i + gw);
          if (x < gw - 1 && y < gh - 1) relaxMbd(i, i + gw + 1);
        }
      }
    }
  }

  // Normalize MBD with subtle center weighting
  const sortedMbd = Float32Array.from(mbd).filter((v) => v < 1e5).sort();
  const p70 = sortedMbd.length > 0 ? sortedMbd[Math.floor(sortedMbd.length * 0.7)] : 32;
  const mbdScale = Math.max(18, p70);

  // Initial Foreground Probabilities & GrabCut Trimap
  const fgProb = new Float32Array(gTotal);
  const tolBias = (opts.tolerance - 35) / 85; // negative = tighter fg (more removed), positive = keep more

  for (let y = 0; y < gh; y++) {
    const ny = (y / Math.max(1, gh - 1) - 0.5) * 2;
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x;
      if (pA[i] < 16 || forcedLabel[i] === -1) {
        fgProb[i] = 0;
        continue;
      }
      if (forcedLabel[i] === 1) {
        fgProb[i] = 1;
        continue;
      }
      const nx = (x / Math.max(1, gw - 1) - 0.5) * 2;
      const centerPrior = Math.exp(-(nx * nx * 0.85 + ny * ny * 0.85));
      const normMbd = Math.min(1.6, mbd[i] / mbdScale);
      const rawScore = normMbd * 0.74 + centerPrior * 0.34 - 0.42 - tolBias * 0.28;
      fgProb[i] = Math.max(0, Math.min(1, 0.5 + rawScore * 1.4));
    }
  }

  // 4. Iterative Dual CIE-Lab GMM GrabCut Relaxation (3 rounds)
  for (let round = 0; round < 3; round++) {
    const bgIndices: number[] = [];
    const fgIndices: number[] = [];
    const borderRing = Math.max(2, Math.round(Math.min(gw, gh) * 0.045));

    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (pA[i] < 20) continue;
        const onRing = x < borderRing || x >= gw - borderRing || y < borderRing || y >= gh - borderRing;
        if (forcedLabel[i] === -1 || (forcedLabel[i] === 0 && (fgProb[i] < 0.28 || (onRing && fgProb[i] < 0.55)))) {
          bgIndices.push(i);
        } else if (forcedLabel[i] === 1 || fgProb[i] > 0.62) {
          fgIndices.push(i);
        }
      }
    }

    if (bgIndices.length === 0 || fgIndices.length === 0) break;
    const bgClusters = clusterLabSamples(pL, pLa, pLb, bgIndices, 10);
    const fgClusters = clusterLabSamples(pL, pLa, pLb, fgIndices, 10);
    if (bgClusters.length === 0 || fgClusters.length === 0) break;

    // Update data likelihoods + edge-preserving Ising/Potts spatial smoothing
    const nextProb = new Float32Array(gTotal);
    const sensitivityShift = (opts.tolerance - 35) * 0.22;

    for (let y = 0; y < gh; y++) {
      const ny = (y / Math.max(1, gh - 1) - 0.5) * 2;
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (pA[i] < 16 || forcedLabel[i] === -1) {
          nextProb[i] = 0;
          continue;
        }
        if (forcedLabel[i] === 1) {
          nextProb[i] = 1;
          continue;
        }
        const dBg = minLabClusterDist(pL[i], pLa[i], pLb[i], bgClusters) + sensitivityShift;
        const dFg = minLabClusterDist(pL[i], pLa[i], pLb[i], fgClusters);
        const colorLogRatio = (dBg - dFg) / Math.max(12, dBg + dFg + 18);

        const nx = (x / Math.max(1, gw - 1) - 0.5) * 2;
        const onEdge = x <= 1 || x >= gw - 2 || y <= 1 || y >= gh - 2;
        const mbdBoost = (Math.min(1.3, mbd[i] / mbdScale) - 0.48) * 0.55;
        const radialBias = onEdge ? -0.25 : Math.exp(-(nx * nx + ny * ny) * 0.6) * 0.12 - 0.04;
        const dataP = Math.max(0, Math.min(1, 0.5 + colorLogRatio * 1.65 + mbdBoost + radialBias));

        // Edge-aware neighbor consensus
        let wSum = 1.0;
        let pSum = dataP;
        const addNbr = (ni: number) => {
          const dL = pL[i] - pL[ni];
          const da = pLa[i] - pLa[ni];
          const db = pLb[i] - pLb[ni];
          const d2 = dL * dL + da * da + db * db;
          const w = 0.65 * Math.exp(-d2 / 240);
          pSum += fgProb[ni] * w;
          wSum += w;
        };
        if (x > 0) addNbr(i - 1);
        if (x < gw - 1) addNbr(i + 1);
        if (y > 0) addNbr(i - gw);
        if (y < gh - 1) addNbr(i + gw);

        nextProb[i] = Math.max(0, Math.min(1, pSum / wSum));
      }
    }
    fgProb.set(nextProb);
  }

  // 5. Connected-component pruning (remove detached tiny background noise islands & solidify interior holes)
  const binMask = new Uint8Array(gTotal);
  for (let i = 0; i < gTotal; i++) {
    binMask[i] = fgProb[i] >= 0.48 ? 1 : 0;
  }

  const visited = new Uint8Array(gTotal);
  const queue = new Int32Array(gTotal);
  const compIds = new Int32Array(gTotal);
  const compSizes: number[] = [0];
  const compTouchesProtected: boolean[] = [false];
  const compCenterScore: number[] = [0];
  let compSeq = 0;

  for (let i = 0; i < gTotal; i++) {
    if (binMask[i] === 0 || visited[i]) continue;
    compSeq++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let count = 0;
    let touchesProt = false;
    let bestCenter = 0;

    while (head < tail) {
      const cur = queue[head++];
      compIds[cur] = compSeq;
      count++;
      if (forcedLabel[cur] === 1) touchesProt = true;
      const cx = cur % gw;
      const cy = (cur - cx) / gw;
      const nx = (cx / gw - 0.5) * 2;
      const ny = (cy / gh - 0.5) * 2;
      const cScore = Math.exp(-(nx * nx + ny * ny));
      if (cScore > bestCenter) bestCenter = cScore;

      if (cx > 0 && binMask[cur - 1] && !visited[cur - 1]) {
        visited[cur - 1] = 1;
        queue[tail++] = cur - 1;
      }
      if (cx < gw - 1 && binMask[cur + 1] && !visited[cur + 1]) {
        visited[cur + 1] = 1;
        queue[tail++] = cur + 1;
      }
      if (cy > 0 && binMask[cur - gw] && !visited[cur - gw]) {
        visited[cur - gw] = 1;
        queue[tail++] = cur - gw;
      }
      if (cy < gh - 1 && binMask[cur + gw] && !visited[cur + gw]) {
        visited[cur + gw] = 1;
        queue[tail++] = cur + gw;
      }
    }

    compSizes[compSeq] = count;
    compTouchesProtected[compSeq] = touchesProt;
    compCenterScore[compSeq] = bestCenter;
  }

  let largestComp = 1;
  for (let c = 2; c <= compSeq; c++) {
    if (compSizes[c] > compSizes[largestComp]) largestComp = c;
  }

  const minKeepSize = Math.max(8, Math.round(gTotal * 0.008));
  for (let i = 0; i < gTotal; i++) {
    const cid = compIds[i];
    if (cid > 0) {
      const keep =
        cid === largestComp ||
        compTouchesProtected[cid] ||
        (compSizes[cid] >= minKeepSize && compCenterScore[cid] > 0.35);
      if (!keep) {
        fgProb[i] = Math.min(fgProb[i], 0.12);
        binMask[i] = 0;
      }
    }
  }

  // Smooth probability transition slightly on proxy grid before full-res joint-bilateral upsampling
  const smoothProb = new Float32Array(fgProb);
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const i = y * gw + x;
      if (forcedLabel[i] !== 0) continue;
      if (fgProb[i] > 0.08 && fgProb[i] < 0.92) {
        smoothProb[i] =
          (fgProb[i] * 2 +
            fgProb[i - 1] +
            fgProb[i + 1] +
            fgProb[i - gw] +
            fgProb[i + gw]) /
          6;
      }
    }
  }

  // 6. Full-Resolution Joint Bilateral Upsampling + Color Affinity Alpha Matting
  const alphaMask = new Uint8Array(fullTotal);
  const bgEstR = new Uint8ClampedArray(fullTotal);
  const bgEstG = new Uint8ClampedArray(fullTotal);
  const bgEstB = new Uint8ClampedArray(fullTotal);

  const invScaleX = gw / Math.max(1, width);
  const invScaleY = gh / Math.max(1, height);

  const sampleProxy = (arr: Float32Array, gxFloat: number, gyFloat: number) => {
    const x0 = Math.max(0, Math.min(gw - 1, Math.floor(gxFloat)));
    const y0 = Math.max(0, Math.min(gh - 1, Math.floor(gyFloat)));
    const x1 = Math.min(gw - 1, x0 + 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fx = gxFloat - x0;
    const fy = gyFloat - y0;
    const v00 = arr[y0 * gw + x0];
    const v10 = arr[y0 * gw + x1];
    const v01 = arr[y1 * gw + x0];
    const v11 = arr[y1 * gw + x1];
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
  };

  for (let y = 0; y < height; y++) {
    const gyf = Math.max(0, Math.min(gh - 1, (y + 0.5) * invScaleY - 0.5));
    const gyi = Math.round(gyf);
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const i4 = idx * 4;
      if (data[i4 + 3] <= 4) {
        alphaMask[idx] = 0;
        continue;
      }
      const gxf = Math.max(0, Math.min(gw - 1, (x + 0.5) * invScaleX - 0.5));
      const pBase = sampleProxy(smoothProb, gxf, gyf);

      if (pBase >= 0.92) {
        alphaMask[idx] = 255;
        continue;
      }
      if (pBase <= 0.08) {
        alphaMask[idx] = 0;
        continue;
      }

      // Joint bilateral refinement in proxy 3x3 window using full-resolution RGB guidance!
      const fr = data[i4];
      const fg = data[i4 + 1];
      const fb = data[i4 + 2];
      const gxi = Math.round(gxf);
      let num = 0;
      let den = 0;
      let fgW = 0;
      let bgW = 0;
      let bR = 0;
      let bG = 0;
      let bB = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = Math.max(0, Math.min(gh - 1, gyi + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const nx = Math.max(0, Math.min(gw - 1, gxi + dx));
          const ni = ny * gw + nx;
          const dr = fr - pR[ni];
          const dg = fg - pG[ni];
          const db = fb - pB[ni];
          const d2 = dr * dr + dg * dg + db * db;
          const wColor = Math.exp(-d2 / (2 * 36 * 36));
          const wSpatial = dx === 0 && dy === 0 ? 1 : 0.65;
          const w = wColor * wSpatial + 1e-4;
          num += smoothProb[ni] * w;
          den += w;
          if (smoothProb[ni] > 0.65) fgW += w;
          if (smoothProb[ni] < 0.35) {
            bgW += w;
            bR += pR[ni] * w;
            bG += pG[ni] * w;
            bB += pB[ni] * w;
          }
        }
      }

      let matte = den > 0 ? num / den : pBase;
      // Contrast-boost matte curve according to feather (0 = crisp edge, 20 = soft feather)
      const crispness = opts.feather <= 1 ? 10 : Math.max(2.2, 8.5 - opts.feather * 0.32);
      matte = 1 / (1 + Math.exp(-(matte - 0.5) * crispness));

      if (bgW > 0.001) {
        bgEstR[idx] = Math.round(bR / bgW);
        bgEstG[idx] = Math.round(bG / bgW);
        bgEstB[idx] = Math.round(bB / bgW);
      } else {
        const gi = gyi * gw + gxi;
        bgEstR[idx] = Math.round(pR[gi]);
        bgEstG[idx] = Math.round(pG[gi]);
        bgEstB[idx] = Math.round(pB[gi]);
      }

      // Snap near-solid ends cleanly unless feathering strongly
      if (opts.feather <= 4) {
        if (matte > 0.94 && fgW >= bgW) matte = 1;
        else if (matte < 0.06 && bgW > fgW) matte = 0;
      }
      alphaMask[idx] = Math.max(0, Math.min(255, Math.round(matte * 255)));
    }
  }

  // Optional extra soft feather pass if user pushed feather > 2
  const finalAlpha = opts.feather > 2 ? blurGrayMask(alphaMask, width, height, Math.max(1, Math.round(opts.feather * 0.35))) : alphaMask;

  // 7. Apply Alpha + Foreground Edge Color Decontamination (eliminates white/color halos!)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const i4 = idx * 4;
      const a = Math.min(out[i4 + 3], finalAlpha[idx]);
      out[i4 + 3] = a;

      if (a > 8 && a < 235) {
        // Unmix background halo or pull toward nearest solid foreground pixel
        const aNorm = a / 255;
        let estR = Math.round((out[i4] - (1 - aNorm) * bgEstR[idx]) / Math.max(0.28, aNorm));
        let estG = Math.round((out[i4 + 1] - (1 - aNorm) * bgEstG[idx]) / Math.max(0.28, aNorm));
        let estB = Math.round((out[i4 + 2] - (1 - aNorm) * bgEstB[idx]) / Math.max(0.28, aNorm));
        estR = Math.max(0, Math.min(255, estR));
        estG = Math.max(0, Math.min(255, estG));
        estB = Math.max(0, Math.min(255, estB));
        const blend = 0.55 * (1 - aNorm);
        out[i4] = Math.round(out[i4] * (1 - blend) + estR * blend);
        out[i4 + 1] = Math.round(out[i4 + 1] * (1 - blend) + estG * blend);
        out[i4 + 2] = Math.round(out[i4 + 2] * (1 - blend) + estB * blend);
      }
    }
  }

  return new ImageData(out, width, height);
}

/**
 * Local, 100% offline background removal engine.
 * - 'smart': Multi-stage CIE-Lab Minimum-Barrier Saliency + GrabCut + Joint Bilateral Alpha Matting
 * - 'auto-edge': Contiguous border + tap-seed flood-fill matting
 * - 'global': Global color key matting
 */
export function removeBackgroundLocally(sourceImageData: ImageData, opts: CutoutOptions): ImageData {
  if (opts.mode === 'smart') {
    return runSmartSubjectCutout(sourceImageData, opts);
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
