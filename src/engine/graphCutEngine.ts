/**
 * Classical, 100% deterministic, zero-AI segmentation & matting engine
 * inspired by pre-AI Adobe Photoshop Quick Selection & Refine Edge:
 *
 * 1. SLIC Superpixels (Achanta et al. 2012) in 5D CIE-Lab + XY space
 * 2. Local texture descriptors (gradient energy + luminance variance)
 * 3. Boundary-Connectivity geodesic saliency (Zhu et al. CVPR 2014)
 * 4. Full-covariance 3D CIE-Lab Gaussian Mixture Models (K=5, GrabCut)
 * 5. Exact global Dinic Max-Flow / Min-Cut optimization (Boykov-Jolly MRF)
 * 6. Full-resolution 3-channel RGB Color-Guided Filter (He, Sun & Tang 2010)
 * 7. Multi-pass nearest-foreground RGB color decontamination (halo removal)
 */

// sRGB -> linear LUT
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rl = SRGB_TO_LIN[r & 255];
  const gl = SRGB_TO_LIN[g & 255];
  const bl = SRGB_TO_LIN[b & 255];
  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;
  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Fast O(N) separable sliding-window box filter mean for Float32Array.
 */
export function boxMeanFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.min(28, Math.round(radius)));
  const temp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = r * 2 + 1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    for (let x = -r; x <= r; x++) {
      sum += src[row + (x < 0 ? 0 : x >= width ? width - 1 : x)];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum / win;
      const rm = x - r < 0 ? 0 : x - r;
      const ad = x + r + 1 >= width ? width - 1 : x + r + 1;
      sum += src[row + ad] - src[row + rm];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      sum += temp[(y < 0 ? 0 : y >= height ? height - 1 : y) * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / win;
      const rm = y - r < 0 ? 0 : y - r;
      const ad = y + r + 1 >= height ? height - 1 : y + r + 1;
      sum += temp[ad * width + x] - temp[rm * width + x];
    }
  }
  return out;
}

/**
 * Exact O(N) 3-channel RGB Color-Guided Filter (He, Sun & Tang 2010, Eqs. 19–21).
 * Uses the full 3×3 color covariance matrix per local window so isoluminant
 * hue edges (e.g., red sweater on green wall) stay razor-sharp.
 */
export function colorGuidedFilterAlpha(
  alphaProb: Float32Array,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  eps = 0.0008
): Float32Array {
  const n = width * height;
  const I_r = new Float32Array(n);
  const I_g = new Float32Array(n);
  const I_b = new Float32Array(n);
  const I_rr = new Float32Array(n);
  const I_rg = new Float32Array(n);
  const I_rb = new Float32Array(n);
  const I_gg = new Float32Array(n);
  const I_gb = new Float32Array(n);
  const I_bb = new Float32Array(n);
  const I_rp = new Float32Array(n);
  const I_gp = new Float32Array(n);
  const I_bp = new Float32Array(n);

  const inv255 = 1 / 255;
  for (let i = 0; i < n; i++) {
    const i4 = i * 4;
    const r = rgba[i4] * inv255;
    const g = rgba[i4 + 1] * inv255;
    const b = rgba[i4 + 2] * inv255;
    const p = alphaProb[i];
    I_r[i] = r;
    I_g[i] = g;
    I_b[i] = b;
    I_rr[i] = r * r;
    I_rg[i] = r * g;
    I_rb[i] = r * b;
    I_gg[i] = g * g;
    I_gb[i] = g * b;
    I_bb[i] = b * b;
    I_rp[i] = r * p;
    I_gp[i] = g * p;
    I_bp[i] = b * p;
  }

  const mR = boxMeanFloat(I_r, width, height, radius);
  const mG = boxMeanFloat(I_g, width, height, radius);
  const mB = boxMeanFloat(I_b, width, height, radius);
  const mP = boxMeanFloat(alphaProb, width, height, radius);

  const mRR = boxMeanFloat(I_rr, width, height, radius);
  const mRG = boxMeanFloat(I_rg, width, height, radius);
  const mRB = boxMeanFloat(I_rb, width, height, radius);
  const mGG = boxMeanFloat(I_gg, width, height, radius);
  const mGB = boxMeanFloat(I_gb, width, height, radius);
  const mBB = boxMeanFloat(I_bb, width, height, radius);

  const mRP = boxMeanFloat(I_rp, width, height, radius);
  const mGP = boxMeanFloat(I_gp, width, height, radius);
  const mBP = boxMeanFloat(I_bp, width, height, radius);

  const aR = new Float32Array(n);
  const aG = new Float32Array(n);
  const aB = new Float32Array(n);
  const bk = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const mr = mR[i];
    const mg = mG[i];
    const mb = mB[i];
    const mp = mP[i];

    // Symmetric 3×3 covariance matrix + eps*I
    const s00 = mRR[i] - mr * mr + eps;
    const s01 = mRG[i] - mr * mg;
    const s02 = mRB[i] - mr * mb;
    const s11 = mGG[i] - mg * mg + eps;
    const s12 = mGB[i] - mg * mb;
    const s22 = mBB[i] - mb * mb + eps;

    // Cofactors of symmetric 3×3
    const c00 = s11 * s22 - s12 * s12;
    const c01 = s02 * s12 - s01 * s22;
    const c02 = s01 * s12 - s02 * s11;
    const c11 = s00 * s22 - s02 * s02;
    const c12 = s01 * s02 - s00 * s12;
    const c22 = s00 * s11 - s01 * s01;

    const det = s00 * c00 + s01 * c01 + s02 * c02;
    if (det > 1e-12) {
      const invDet = 1 / det;
      const covR = mRP[i] - mr * mp;
      const covG = mGP[i] - mg * mp;
      const covB = mBP[i] - mb * mp;

      const ar = (c00 * covR + c01 * covG + c02 * covB) * invDet;
      const ag = (c01 * covR + c11 * covG + c12 * covB) * invDet;
      const ab = (c02 * covR + c12 * covG + c22 * covB) * invDet;

      aR[i] = ar;
      aG[i] = ag;
      aB[i] = ab;
      bk[i] = mp - ar * mr - ag * mg - ab * mb;
    } else {
      bk[i] = mp;
    }
  }

  const maR = boxMeanFloat(aR, width, height, radius);
  const maG = boxMeanFloat(aG, width, height, radius);
  const maB = boxMeanFloat(aB, width, height, radius);
  const mbk = boxMeanFloat(bk, width, height, radius);

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const q = maR[i] * I_r[i] + maG[i] * I_g[i] + maB[i] * I_b[i] + mbk[i];
    out[i] = q <= 0 ? 0 : q >= 1 ? 1 : q;
  }
  return out;
}

/**
 * Multi-pass nearest-foreground RGB propagation to remove colored halos on
 * semi-transparent hair, fur, and foliage fringes.
 */
export function decontaminateEdgesRgb(
  out: Uint8ClampedArray,
  alphaMask: Uint8Array,
  width: number,
  height: number,
  passes = 5
): void {
  const n = width * height;
  const fgValid = new Uint8Array(n);
  const fgR = new Float32Array(n);
  const fgG = new Float32Array(n);
  const fgB = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    if (alphaMask[i] >= 232) {
      const i4 = i * 4;
      fgValid[i] = 1;
      fgR[i] = out[i4];
      fgG[i] = out[i4 + 1];
      fgB[i] = out[i4 + 2];
    }
  }

  const nextValid = new Uint8Array(n);
  const nextR = new Float32Array(n);
  const nextG = new Float32Array(n);
  const nextB = new Float32Array(n);

  for (let p = 0; p < passes; p++) {
    nextValid.set(fgValid);
    let expanded = false;
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        if (fgValid[i] || alphaMask[i] <= 4) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        if (fgValid[i - 1]) { sr += fgR[i - 1]; sg += fgG[i - 1]; sb += fgB[i - 1]; cnt++; }
        if (fgValid[i + 1]) { sr += fgR[i + 1]; sg += fgG[i + 1]; sb += fgB[i + 1]; cnt++; }
        if (fgValid[i - width]) { sr += fgR[i - width]; sg += fgG[i - width]; sb += fgB[i - width]; cnt++; }
        if (fgValid[i + width]) { sr += fgR[i + width]; sg += fgG[i + width]; sb += fgB[i + width]; cnt++; }
        if (fgValid[i - width - 1]) { sr += fgR[i - width - 1]; sg += fgG[i - width - 1]; sb += fgB[i - width - 1]; cnt++; }
        if (fgValid[i - width + 1]) { sr += fgR[i - width + 1]; sg += fgG[i - width + 1]; sb += fgB[i - width + 1]; cnt++; }
        if (fgValid[i + width - 1]) { sr += fgR[i + width - 1]; sg += fgG[i + width - 1]; sb += fgB[i + width - 1]; cnt++; }
        if (fgValid[i + width + 1]) { sr += fgR[i + width + 1]; sg += fgG[i + width + 1]; sb += fgB[i + width + 1]; cnt++; }
        if (cnt > 0) {
          nextValid[i] = 1;
          nextR[i] = sr / cnt;
          nextG[i] = sg / cnt;
          nextB[i] = sb / cnt;
          expanded = true;
        }
      }
    }
    if (!expanded) break;
    for (let i = 0; i < n; i++) {
      if (!fgValid[i] && nextValid[i]) {
        fgValid[i] = 1;
        fgR[i] = nextR[i];
        fgG[i] = nextG[i];
        fgB[i] = nextB[i];
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const a = alphaMask[i];
    if (a > 4 && a < 238 && fgValid[i]) {
      const i4 = i * 4;
      const aNorm = a / 255;
      const pull = Math.min(0.94, Math.max(0.18, (1 - aNorm) * 1.18));
      out[i4] = Math.round(out[i4] * (1 - pull) + fgR[i] * pull);
      out[i4 + 1] = Math.round(out[i4 + 1] * (1 - pull) + fgG[i] * pull);
      out[i4 + 2] = Math.round(out[i4 + 2] * (1 - pull) + fgB[i] * pull);
    }
  }
}

/* ---------------- SLIC SUPERPIXEL GRAPH ---------------- */

export interface SuperpixelEdge {
  u: number;
  v: number;
  sharedLen: number;
  labDistSq: number;
  texDiff: number;
  boundaryGrad: number;
}

export interface SuperpixelGraph {
  origWidth: number;
  origHeight: number;
  gw: number;
  gh: number;
  count: number;
  pixelLabels: Int32Array; // length gw*gh -> superpixel index [0..count-1]
  meanL: Float32Array;
  meanA: Float32Array;
  meanB: Float32Array;
  meanAlpha: Float32Array;
  texGrad: Float32Array; // local gradient magnitude mean
  texVar: Float32Array; // local luminance std dev
  cx: Float32Array; // normalized 0..1
  cy: Float32Array; // normalized 0..1
  area: Int32Array;
  borderLen: Int32Array; // pixels touching top/left/right/bottom border
  topSideBorderLen: Int32Array; // pixels touching top/left/right (excludes bottom portrait torso)
  bottomCenterTouch: Uint8Array; // 1 if touches bottom-center strip
  edges: SuperpixelEdge[];
  adj: Array<Array<{ to: number; edgeIdx: number }>>;
  betaLab: number;
  betaTex: number;
  // Geodesic & boundary connectivity features cached for fast Auto Cut
  bgConnectivity: Float32Array; // 0..1 (Zhu et al. 2014)
  saliency: Float32Array; // 0..1 (contrast-weighted uniqueness × (1 - bgProb))
}

/**
 * Over-segments the image into ~900 compact SLIC superpixels in 5D CIE-Lab+XY
 * space and extracts color, texture, adjacency, boundary edge strength, and
 * Zhu et al. (2014) geodesic Boundary Connectivity.
 */
export function buildSuperpixelGraph(
  sourceData: ImageData,
  targetSuperpixels = 900,
  maxProxyDim = 264
): SuperpixelGraph {
  const { width: origWidth, height: origHeight, data } = sourceData;
  const scale = Math.min(1, maxProxyDim / Math.max(origWidth, origHeight));
  const gw = Math.max(32, Math.round(origWidth * scale));
  const gh = Math.max(32, Math.round(origHeight * scale));
  const total = gw * gh;

  const pL = new Float32Array(total);
  const pLa = new Float32Array(total);
  const pLb = new Float32Array(total);
  const pA = new Float32Array(total);

  const sxStep = origWidth / gw;
  const syStep = origHeight / gh;

  for (let gy = 0; gy < gh; gy++) {
    const y0 = Math.floor(gy * syStep);
    const y1 = Math.min(origHeight, Math.max(y0 + 1, Math.floor((gy + 1) * syStep)));
    for (let gx = 0; gx < gw; gx++) {
      const x0 = Math.floor(gx * sxStep);
      const x1 = Math.min(origWidth, Math.max(x0 + 1, Math.floor((gx + 1) * sxStep)));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      let cnt = 0;
      const stX = Math.max(1, Math.floor((x1 - x0) / 3));
      const stY = Math.max(1, Math.floor((y1 - y0) / 3));
      for (let py = y0; py < y1; py += stY) {
        const rowOff = py * origWidth;
        for (let px = x0; px < x1; px += stX) {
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
      const [L, a, b] = rgbToLab(Math.round(sr * inv), Math.round(sg * inv), Math.round(sb * inv));
      pL[gi] = L;
      pLa[gi] = a;
      pLb[gi] = b;
      pA[gi] = sa * inv;
    }
  }

  // Multi-channel Lab gradient magnitude for seed perturbation & boundary strength
  const pGrad = new Float32Array(total);
  for (let y = 1; y < gh - 1; y++) {
    const row = y * gw;
    for (let x = 1; x < gw - 1; x++) {
      const i = row + x;
      const dLx = pL[i + 1] - pL[i - 1];
      const dax = pLa[i + 1] - pLa[i - 1];
      const dbx = pLb[i + 1] - pLb[i - 1];
      const dLy = pL[i + gw] - pL[i - gw];
      const day = pLa[i + gw] - pLa[i - gw];
      const dby = pLb[i + gw] - pLb[i - gw];
      pGrad[i] = Math.sqrt(dLx * dLx + dax * dax + dbx * dbx + dLy * dLy + day * day + dby * dby);
    }
  }

  // Initialize SLIC grid centers perturbed to lowest local gradient position
  const stepS = Math.max(4, Math.sqrt(total / Math.max(100, targetSuperpixels)));
  const centersL: number[] = [];
  const centersA: number[] = [];
  const centersB: number[] = [];
  const centersX: number[] = [];
  const centersY: number[] = [];

  for (let y = Math.floor(stepS * 0.5); y < gh; y += Math.round(stepS)) {
    for (let x = Math.floor(stepS * 0.5); x < gw; x += Math.round(stepS)) {
      let bestX = Math.min(gw - 1, x);
      let bestY = Math.min(gh - 1, y);
      let bestG = Infinity;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = bestY + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = bestX + dx;
          if (nx < 0 || nx >= gw) continue;
          const g = pGrad[ny * gw + nx];
          if (g < bestG) {
            bestG = g;
            bestX = nx;
            bestY = ny;
          }
        }
      }
      const ci = bestY * gw + bestX;
      centersL.push(pL[ci]);
      centersA.push(pLa[ci]);
      centersB.push(pLb[ci]);
      centersX.push(bestX);
      centersY.push(bestY);
    }
  }

  const K = centersL.length;
  const cL = Float32Array.from(centersL);
  const cA = Float32Array.from(centersA);
  const cB = Float32Array.from(centersB);
  const cX = Float32Array.from(centersX);
  const cY = Float32Array.from(centersY);

  // Compactness factor m: balanced so superpixels hug strong edges tightly
  const compactness = 18;
  const spatialWeight = (compactness / stepS) * (compactness / stepS);
  const labels = new Int32Array(total);
  const distBuf = new Float32Array(total);
  const searchR = Math.ceil(stepS * 1.15);

  const sumL = new Float64Array(K);
  const sumA = new Float64Array(K);
  const sumB = new Float64Array(K);
  const sumX = new Float64Array(K);
  const sumY = new Float64Array(K);
  const cntK = new Int32Array(K);

  // 5 fast SLIC k-means iterations (each center only visits 2S×2S window -> O(N)!)
  for (let iter = 0; iter < 5; iter++) {
    distBuf.fill(Infinity);
    for (let k = 0; k < K; k++) {
      const kx = cX[k];
      const ky = cY[k];
      const kL = cL[k];
      const kA = cA[k];
      const kB = cB[k];
      const x0 = Math.max(0, Math.floor(kx - searchR));
      const x1 = Math.min(gw - 1, Math.ceil(kx + searchR));
      const y0 = Math.max(0, Math.floor(ky - searchR));
      const y1 = Math.min(gh - 1, Math.ceil(ky + searchR));
      for (let y = y0; y <= y1; y++) {
        const dy = y - ky;
        const dy2 = dy * dy;
        const row = y * gw;
        for (let x = x0; x <= x1; x++) {
          const idx = row + x;
          const dL = pL[idx] - kL;
          const dA = pLa[idx] - kA;
          const dB = pLb[idx] - kB;
          const dx = x - kx;
          const d = dL * dL + dA * dA + dB * dB + (dx * dx + dy2) * spatialWeight;
          if (d < distBuf[idx]) {
            distBuf[idx] = d;
            labels[idx] = k;
          }
        }
      }
    }

    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    sumX.fill(0);
    sumY.fill(0);
    cntK.fill(0);
    for (let y = 0; y < gh; y++) {
      const row = y * gw;
      for (let x = 0; x < gw; x++) {
        const idx = row + x;
        const k = labels[idx];
        sumL[k] += pL[idx];
        sumA[k] += pLa[idx];
        sumB[k] += pLb[idx];
        sumX[k] += x;
        sumY[k] += y;
        cntK[k]++;
      }
    }
    for (let k = 0; k < K; k++) {
      if (cntK[k] > 0) {
        const inv = 1 / cntK[k];
        cL[k] = sumL[k] * inv;
        cA[k] = sumA[k] * inv;
        cB[k] = sumB[k] * inv;
        cX[k] = sumX[k] * inv;
        cY[k] = sumY[k] * inv;
      }
    }
  }

  // Reindex non-empty superpixels cleanly to [0..count-1]
  const remap = new Int32Array(K).fill(-1);
  let count = 0;
  for (let i = 0; i < total; i++) {
    const oldK = labels[i];
    if (remap[oldK] === -1) {
      remap[oldK] = count++;
    }
    labels[i] = remap[oldK];
  }

  // Accumulate per-superpixel color, texture, centroid & border statistics
  const meanL = new Float32Array(count);
  const meanA = new Float32Array(count);
  const meanB = new Float32Array(count);
  const meanAlpha = new Float32Array(count);
  const texGrad = new Float32Array(count);
  const texVar = new Float32Array(count);
  const cx = new Float32Array(count);
  const cy = new Float32Array(count);
  const area = new Int32Array(count);
  const borderLen = new Int32Array(count);
  const topSideBorderLen = new Int32Array(count);
  const bottomCenterTouch = new Uint8Array(count);
  const sumL2 = new Float64Array(count);

  for (let y = 0; y < gh; y++) {
    const row = y * gw;
    for (let x = 0; x < gw; x++) {
      const i = row + x;
      const id = labels[i];
      meanL[id] += pL[i];
      meanA[id] += pLa[i];
      meanB[id] += pLb[i];
      meanAlpha[id] += pA[i];
      texGrad[id] += pGrad[i];
      sumL2[id] += pL[i] * pL[i];
      cx[id] += x;
      cy[id] += y;
      area[id]++;

      const onLeft = x === 0;
      const onRight = x === gw - 1;
      const onTop = y === 0;
      const onBottom = y === gh - 1;
      if (onLeft || onRight || onTop || onBottom) {
        borderLen[id]++;
        if (onLeft || onRight || onTop) {
          topSideBorderLen[id]++;
        } else if (onBottom) {
          if (x > gw * 0.22 && x < gw * 0.78) {
            bottomCenterTouch[id] = 1;
          } else {
            topSideBorderLen[id]++;
          }
        }
      }
    }
  }

  for (let id = 0; id < count; id++) {
    const inv = 1 / Math.max(1, area[id]);
    const mL = meanL[id] * inv;
    meanL[id] = mL;
    meanA[id] *= inv;
    meanB[id] *= inv;
    meanAlpha[id] *= inv;
    texGrad[id] *= inv;
    const varL = Math.max(0, sumL2[id] * inv - mL * mL);
    texVar[id] = Math.sqrt(varL);
    cx[id] = (cx[id] * inv) / Math.max(1, gw - 1);
    cy[id] = (cy[id] * inv) / Math.max(1, gh - 1);
  }

  // Build sparse adjacency graph with shared boundary length & gradient strength
  const edgeMap = new Map<number, { len: number; gradSum: number }>();
  const touchEdge = (uRaw: number, vRaw: number, gVal: number) => {
    if (uRaw === vRaw) return;
    const u = uRaw < vRaw ? uRaw : vRaw;
    const v = uRaw < vRaw ? vRaw : uRaw;
    const key = u * count + v;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.len++;
      existing.gradSum += gVal;
    } else {
      edgeMap.set(key, { len: 1, gradSum: gVal });
    }
  };

  for (let y = 0; y < gh; y++) {
    const row = y * gw;
    for (let x = 0; x < gw; x++) {
      const i = row + x;
      const id = labels[i];
      if (x + 1 < gw) {
        const idR = labels[i + 1];
        if (idR !== id) {
          const d = Math.hypot(pL[i] - pL[i + 1], pLa[i] - pLa[i + 1], pLb[i] - pLb[i + 1]);
          touchEdge(id, idR, d);
        }
      }
      if (y + 1 < gh) {
        const idD = labels[i + gw];
        if (idD !== id) {
          const d = Math.hypot(pL[i] - pL[i + gw], pLa[i] - pLa[i + gw], pLb[i] - pLb[i + gw]);
          touchEdge(id, idD, d);
        }
      }
    }
  }

  const edges: SuperpixelEdge[] = [];
  const adj: Array<Array<{ to: number; edgeIdx: number }>> = Array.from({ length: count }, () => []);
  let labSqSum = 0;
  let texDiffSum = 0;

  edgeMap.forEach((info, key) => {
    const u = Math.floor(key / count);
    const v = key - u * count;
    const dL = meanL[u] - meanL[v];
    const dA = meanA[u] - meanA[v];
    const dB = meanB[u] - meanB[v];
    const labDistSq = dL * dL + dA * dA + dB * dB;
    const texDiff = Math.abs(texGrad[u] - texGrad[v]) + Math.abs(texVar[u] - texVar[v]) * 0.6;
    const boundaryGrad = info.gradSum / info.len;

    const eIdx = edges.length;
    edges.push({ u, v, sharedLen: info.len, labDistSq, texDiff, boundaryGrad });
    adj[u].push({ to: v, edgeIdx: eIdx });
    adj[v].push({ to: u, edgeIdx: eIdx });
    labSqSum += labDistSq;
    texDiffSum += texDiff;
  });

  const meanLabSq = labSqSum / Math.max(1, edges.length);
  const meanTexDiff = texDiffSum / Math.max(1, edges.length);
  const betaLab = 1 / Math.max(20, 2 * meanLabSq);
  const betaTex = 1 / Math.max(6, 2 * meanTexDiff);

  // Estimate dominant corner/upper-border background color to protect bottom-center portrait torso
  let cornerL = 0;
  let cornerA = 0;
  let cornerB = 0;
  let cornerW = 0;
  for (let id = 0; id < count; id++) {
    if (topSideBorderLen[id] > 0 && cy[id] < 0.35 && meanAlpha[id] > 24) {
      const w = topSideBorderLen[id];
      cornerL += meanL[id] * w;
      cornerA += meanA[id] * w;
      cornerB += meanB[id] * w;
      cornerW += w;
    }
  }
  const hasCornerBg = cornerW > 0;
  if (hasCornerBg) {
    cornerL /= cornerW;
    cornerA /= cornerW;
    cornerB /= cornerW;
  }

  // Zhu et al. (CVPR 2014) Geodesic Boundary Connectivity (BndCon) via Dijkstra
  // Background seeds = top/left/right border + transparent + bottom sides (exempts portrait torso!)
  const sigmaGeo = 12;
  const inv2SigmaSq = 1 / (2 * sigmaGeo * sigmaGeo);
  const distToBg = new Float32Array(count).fill(Infinity);
  const visited = new Uint8Array(count);

  // Min-heap-free fast Dijkstra (count ~ 700..1100 -> runs in ~1ms)
  for (let id = 0; id < count; id++) {
    const isTransparent = meanAlpha[id] < 24;
    const isBottomPortrait =
      bottomCenterTouch[id] === 1 &&
      topSideBorderLen[id] === 0 &&
      hasCornerBg &&
      Math.hypot((meanL[id] - cornerL) * 0.85, meanA[id] - cornerA, meanB[id] - cornerB) > 20;
    const isBgSeed = isTransparent || topSideBorderLen[id] > 0 || (bottomCenterTouch[id] === 1 && !isBottomPortrait);
    if (isBgSeed) {
      distToBg[id] = 0;
    }
  }

  for (let step = 0; step < count; step++) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      if (!visited[i] && distToBg[i] < bestD) {
        bestD = distToBg[i];
        best = i;
      }
    }
    if (best < 0 || bestD > 400) break;
    visited[best] = 1;
    const nbrs = adj[best];
    for (let k = 0; k < nbrs.length; k++) {
      const nb = nbrs[k];
      if (visited[nb.to]) continue;
      const e = edges[nb.edgeIdx];
      const w = Math.sqrt(e.labDistSq) * 0.72 + e.boundaryGrad * 0.35 + e.texDiff * 0.25;
      const cand = bestD + Math.max(0.2, w);
      if (cand < distToBg[nb.to]) {
        distToBg[nb.to] = cand;
      }
    }
  }

  // Soft background probability combining geodesic distance & color uniqueness
  const bgConnectivity = new Float32Array(count);
  const saliency = new Float32Array(count);

  // Average background color estimate from definite border superpixels
  let bgMeanL = 0;
  let bgMeanA = 0;
  let bgMeanB = 0;
  let bgWeightSum = 0;
  for (let id = 0; id < count; id++) {
    if (topSideBorderLen[id] > 0 && meanAlpha[id] > 24) {
      const w = topSideBorderLen[id];
      bgMeanL += meanL[id] * w;
      bgMeanA += meanA[id] * w;
      bgMeanB += meanB[id] * w;
      bgWeightSum += w;
    }
  }
  if (bgWeightSum > 0) {
    bgMeanL /= bgWeightSum;
    bgMeanA /= bgWeightSum;
    bgMeanB /= bgWeightSum;
  }

  let maxDist = 1;
  for (let i = 0; i < count; i++) {
    if (distToBg[i] < 1e5 && distToBg[i] > maxDist) maxDist = distToBg[i];
  }
  const geoScale = Math.max(18, maxDist * 0.42);

  for (let id = 0; id < count; id++) {
    const dGeo = Math.min(1.8, distToBg[id] / geoScale);
    const dBorderCol =
      bgWeightSum > 0
        ? Math.hypot((meanL[id] - bgMeanL) * 0.75, meanA[id] - bgMeanA, meanB[id] - bgMeanB)
        : 20;
    const wBg = Math.exp(-dGeo * dGeo * 2.15) * (topSideBorderLen[id] > 0 ? 1.15 : 1.0);
    bgConnectivity[id] = Math.max(0, Math.min(1, wBg));

    const nx = (cx[id] - 0.5) * 2;
    const ny = (cy[id] - 0.5) * 2;
    const nyAdj = ny > 0 ? ny * 0.72 : ny;
    const centerPrior = Math.exp(-(nx * nx * 0.7 + nyAdj * nyAdj * 0.7));
    const colorContrast = 1 - Math.exp(-dBorderCol * dBorderCol * inv2SigmaSq * 0.25);

    const sal = Math.min(1, (1 - bgConnectivity[id]) * 0.62 + colorContrast * 0.26 + centerPrior * 0.22);
    saliency[id] = Math.max(0, sal);
  }

  return {
    origWidth,
    origHeight,
    gw,
    gh,
    count,
    pixelLabels: labels,
    meanL,
    meanA,
    meanB,
    meanAlpha,
    texGrad,
    texVar,
    cx,
    cy,
    area,
    borderLen,
    topSideBorderLen,
    bottomCenterTouch,
    edges,
    adj,
    betaLab,
    betaTex,
    bgConnectivity,
    saliency,
  };
}

/* ---------------- FULL-COVARIANCE 3D CIE-LAB GMM ---------------- */

interface GmmComp3 {
  weight: number;
  m0: number;
  m1: number;
  m2: number;
  // Inverse covariance symmetric 3×3
  i00: number;
  i01: number;
  i02: number;
  i11: number;
  i12: number;
  i22: number;
  logNorm: number; // log(weight) - 0.5 * log(det)
  meanTex: number;
  varTex: number;
}

function fitLabTextureGmm(
  graph: SuperpixelGraph,
  indices: number[],
  kMax = 5
): GmmComp3[] {
  if (indices.length === 0) return [];
  const k = Math.min(kMax, Math.max(1, Math.floor(indices.length / 2) || 1));

  // Farthest-point seeding for stable diverse components
  const m0 = new Float64Array(k);
  const m1 = new Float64Array(k);
  const m2 = new Float64Array(k);
  const first = indices[Math.floor(indices.length / 2)];
  m0[0] = graph.meanL[first];
  m1[0] = graph.meanA[first];
  m2[0] = graph.meanB[first];

  const minD2 = new Float64Array(indices.length).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let bestIdx = 0;
    let bestVal = -1;
    for (let i = 0; i < indices.length; i++) {
      const id = indices[i];
      const d0 = graph.meanL[id] - m0[c - 1];
      const d1 = graph.meanA[id] - m1[c - 1];
      const d2 = graph.meanB[id] - m2[c - 1];
      const d = d0 * d0 + d1 * d1 + d2 * d2;
      if (d < minD2[i]) minD2[i] = d;
      if (minD2[i] > bestVal) {
        bestVal = minD2[i];
        bestIdx = i;
      }
    }
    const fp = indices[bestIdx];
    m0[c] = graph.meanL[fp];
    m1[c] = graph.meanA[fp];
    m2[c] = graph.meanB[fp];
  }

  const assign = new Int32Array(indices.length);
  const sum0 = new Float64Array(k);
  const sum1 = new Float64Array(k);
  const sum2 = new Float64Array(k);
  const sumTex = new Float64Array(k);
  const sumTex2 = new Float64Array(k);
  const weightSum = new Float64Array(k);
  let totalW = 0;

  // 4 k-means iterations weighted by superpixel area
  for (let iter = 0; iter < 4; iter++) {
    sum0.fill(0);
    sum1.fill(0);
    sum2.fill(0);
    weightSum.fill(0);
    totalW = 0;

    for (let i = 0; i < indices.length; i++) {
      const id = indices[i];
      const x0 = graph.meanL[id];
      const x1 = graph.meanA[id];
      const x2 = graph.meanB[id];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d0 = x0 - m0[c];
        const d1 = x1 - m1[c];
        const d2 = x2 - m2[c];
        const d = d0 * d0 + d1 * d1 + d2 * d2;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      assign[i] = bestC;
      const w = graph.area[id];
      sum0[bestC] += x0 * w;
      sum1[bestC] += x1 * w;
      sum2[bestC] += x2 * w;
      weightSum[bestC] += w;
      totalW += w;
    }

    for (let c = 0; c < k; c++) {
      if (weightSum[c] > 0) {
        const inv = 1 / weightSum[c];
        m0[c] = sum0[c] * inv;
        m1[c] = sum1[c] * inv;
        m2[c] = sum2[c] * inv;
      }
    }
  }

  // Compute full 3×3 regularized covariance matrices + texture mean/var
  const s00 = new Float64Array(k);
  const s01 = new Float64Array(k);
  const s02 = new Float64Array(k);
  const s11 = new Float64Array(k);
  const s12 = new Float64Array(k);
  const s22 = new Float64Array(k);

  for (let i = 0; i < indices.length; i++) {
    const id = indices[i];
    const c = assign[i];
    const w = graph.area[id];
    const d0 = graph.meanL[id] - m0[c];
    const d1 = graph.meanA[id] - m1[c];
    const d2 = graph.meanB[id] - m2[c];
    s00[c] += d0 * d0 * w;
    s01[c] += d0 * d1 * w;
    s02[c] += d0 * d2 * w;
    s11[c] += d1 * d1 * w;
    s12[c] += d1 * d2 * w;
    s22[c] += d2 * d2 * w;
    const tx = graph.texGrad[id] + graph.texVar[id] * 0.6;
    sumTex[c] += tx * w;
    sumTex2[c] += tx * tx * w;
  }

  const comps: GmmComp3[] = [];
  const regL = 18; // variance floor prevents overfitting to single flat patch
  const regAB = 14;

  for (let c = 0; c < k; c++) {
    const wc = weightSum[c];
    if (wc <= 0) continue;
    const inv = 1 / wc;
    const a = s00[c] * inv + regL;
    const b = s01[c] * inv;
    const cr = s02[c] * inv;
    const d = s11[c] * inv + regAB;
    const e = s12[c] * inv;
    const f = s22[c] * inv + regAB;

    const c00 = d * f - e * e;
    const c01 = cr * e - b * f;
    const c02 = b * e - cr * d;
    const c11 = a * f - cr * cr;
    const c12 = b * cr - a * e;
    const c22 = a * d - b * b;
    const det = Math.max(1e-3, a * c00 + b * c01 + cr * c02);
    const invDet = 1 / det;

    const weight = wc / Math.max(1, totalW);
    const meanTex = sumTex[c] * inv;
    const varTex = Math.max(12, sumTex2[c] * inv - meanTex * meanTex + 10);

    comps.push({
      weight,
      m0: m0[c],
      m1: m1[c],
      m2: m2[c],
      i00: c00 * invDet,
      i01: c01 * invDet,
      i02: c02 * invDet,
      i11: c11 * invDet,
      i12: c12 * invDet,
      i22: c22 * invDet,
      logNorm: Math.log(Math.max(1e-6, weight)) - 0.5 * Math.log(det),
      meanTex,
      varTex,
    });
  }

  return comps;
}

function gmmNegativeLogLikelihood(
  L: number,
  a: number,
  b: number,
  tex: number,
  comps: GmmComp3[],
  textureWeight = 0.14
): number {
  if (comps.length === 0) return 10;
  let bestLogP = -1e9;
  for (let c = 0; c < comps.length; c++) {
    const cmp = comps[c];
    const d0 = L - cmp.m0;
    const d1 = a - cmp.m1;
    const d2 = b - cmp.m2;
    const mahal =
      d0 * (cmp.i00 * d0 + cmp.i01 * d1 + cmp.i02 * d2) +
      d1 * (cmp.i01 * d0 + cmp.i11 * d1 + cmp.i12 * d2) +
      d2 * (cmp.i02 * d0 + cmp.i12 * d1 + cmp.i22 * d2);
    const dt = tex - cmp.meanTex;
    const texTerm = (dt * dt) / (2 * cmp.varTex) * textureWeight;
    const logP = cmp.logNorm - 0.5 * mahal - texTerm;
    if (logP > bestLogP) bestLogP = logP;
  }
  return Math.max(0.01, Math.min(35, -bestLogP));
}

/* ---------------- FAST EXACT DINIC MAX-FLOW / MIN-CUT ---------------- */

/**
 * Exact global Max-Flow / Min-Cut solver (Dinic's algorithm) on flat arrays.
 * For ~900 superpixel nodes, computes the globally optimal MRF cut in ~1–3ms.
 * Returns Uint8Array of length numNodes: 1 = Source (Foreground), 0 = Sink (Background).
 */
function solveMinCutDinic(
  numNodes: number,
  sourceCap: Float64Array,
  sinkCap: Float64Array,
  edges: SuperpixelEdge[],
  edgeWeights: Float64Array
): Uint8Array {
  const S = numNodes;
  const T = numNodes + 1;
  const V = numNodes + 2;

  const head = new Int32Array(V).fill(-1);
  // 2 terminal edges per node + 2 directed edges per undirected n-link
  const maxDirected = (numNodes * 2 + edges.length * 2) * 2 + 16;
  const to = new Int32Array(maxDirected);
  const cap = new Float64Array(maxDirected);
  const next = new Int32Array(maxDirected);
  let eCnt = 0;

  const addArc = (u: number, v: number, cFwd: number, cRev: number) => {
    to[eCnt] = v;
    cap[eCnt] = cFwd;
    next[eCnt] = head[u];
    head[u] = eCnt++;

    to[eCnt] = u;
    cap[eCnt] = cRev;
    next[eCnt] = head[v];
    head[v] = eCnt++;
  };

  for (let i = 0; i < numNodes; i++) {
    const cs = sourceCap[i];
    const ct = sinkCap[i];
    if (cs > 0) addArc(S, i, cs, 0);
    if (ct > 0) addArc(i, T, ct, 0);
  }

  for (let i = 0; i < edges.length; i++) {
    const w = edgeWeights[i];
    if (w > 0) {
      addArc(edges[i].u, edges[i].v, w, w);
    }
  }

  const level = new Int32Array(V);
  const queue = new Int32Array(V);
  const curEdge = new Int32Array(V);
  const stackNode = new Int32Array(V);
  const stackEdge = new Int32Array(V);

  const bfsLevel = (): boolean => {
    level.fill(-1);
    level[S] = 0;
    let qh = 0;
    let qt = 0;
    queue[qt++] = S;
    while (qh < qt) {
      const u = queue[qh++];
      const nextLv = level[u] + 1;
      for (let ei = head[u]; ei !== -1; ei = next[ei]) {
        if (cap[ei] > 1e-9) {
          const v = to[ei];
          if (level[v] === -1) {
            level[v] = nextLv;
            if (v === T) return true;
            queue[qt++] = v;
          }
        }
      }
    }
    return level[T] !== -1;
  };

  // Iterative DFS blocking-flow augmentation (zero stack overflow risk)
  while (bfsLevel()) {
    curEdge.set(head);
    let top = 0;
    stackNode[top] = S;
    stackEdge[top] = -1;

    while (top >= 0) {
      const u = stackNode[top];
      if (u === T) {
        // Find bottleneck along active path
        let pushed = Infinity;
        for (let k = 1; k <= top; k++) {
          const c = cap[stackEdge[k]];
          if (c < pushed) pushed = c;
        }
        // Augment & unwind to the earliest saturated edge
        let cutTop = top;
        for (let k = 1; k <= top; k++) {
          const ei = stackEdge[k];
          cap[ei] -= pushed;
          cap[ei ^ 1] += pushed;
          if (cap[ei] <= 1e-9 && k < cutTop) {
            cutTop = k;
          }
        }
        top = cutTop - 1;
        continue;
      }

      let advanced = false;
      for (let ei = curEdge[u]; ei !== -1; ei = next[ei]) {
        curEdge[u] = ei;
        if (cap[ei] > 1e-9 && level[to[ei]] === level[u] + 1) {
          top++;
          stackNode[top] = to[ei];
          stackEdge[top] = ei;
          curEdge[u] = next[ei];
          advanced = true;
          break;
        }
      }

      if (!advanced) {
        level[u] = -1;
        top--;
      }
    }
  }

  // Final BFS from Source gives exact reachable Foreground side of the Min-Cut
  const fgMask = new Uint8Array(numNodes);
  const seen = new Uint8Array(V);
  let qh = 0;
  let qt = 0;
  seen[S] = 1;
  queue[qt++] = S;
  while (qh < qt) {
    const u = queue[qh++];
    for (let ei = head[u]; ei !== -1; ei = next[ei]) {
      if (cap[ei] > 1e-9) {
        const v = to[ei];
        if (!seen[v]) {
          seen[v] = 1;
          if (v < numNodes) fgMask[v] = 1;
          queue[qt++] = v;
        }
      }
    }
  }

  return fgMask;
}

function buildEdgeWeights(
  graph: SuperpixelGraph,
  gamma: number
): Float64Array {
  const weights = new Float64Array(graph.edges.length);
  for (let i = 0; i < graph.edges.length; i++) {
    const e = graph.edges[i];
    const colorTerm = Math.exp(-graph.betaLab * e.labDistSq);
    const boundaryTerm = Math.exp(-e.boundaryGrad * e.boundaryGrad * graph.betaLab * 0.65);
    const texTerm = Math.exp(-graph.betaTex * e.texDiff * 0.6);
    const lenScale = Math.min(2.2, Math.sqrt(e.sharedLen / 4));
    weights[i] = gamma * lenScale * (colorTerm * 0.55 + boundaryTerm * 0.3 + texTerm * 0.15);
  }
  return weights;
}

function paintSeedsOntoSuperpixels(
  graph: SuperpixelGraph,
  pts: Array<{ x: number; y: number }>,
  brushRadiusPx: number,
  target: Int8Array,
  labelVal: 1 | -1
): void {
  const { gw, gh, origWidth, origHeight, pixelLabels } = graph;
  const rG = Math.max(1, Math.round((brushRadiusPx / Math.max(1, origWidth)) * gw));
  const rSq = rG * rG;
  for (const pt of pts) {
    const gx0 = Math.max(0, Math.min(gw - 1, Math.round((pt.x / Math.max(1, origWidth)) * gw)));
    const gy0 = Math.max(0, Math.min(gh - 1, Math.round((pt.y / Math.max(1, origHeight)) * gh)));
    target[pixelLabels[gy0 * gw + gx0]] = labelVal;
    for (let dy = -rG; dy <= rG; dy++) {
      const ny = gy0 + dy;
      if (ny < 0 || ny >= gh) continue;
      for (let dx = -rG; dx <= rG; dx++) {
        const nx = gx0 + dx;
        if (nx < 0 || nx >= gw) continue;
        if (dx * dx + dy * dy <= rSq) {
          target[pixelLabels[ny * gw + nx]] = labelVal;
        }
      }
    }
  }
}

/**
 * Rasterizes a superpixel binary mask to a full-resolution soft probability map (Float32Array).
 */
function rasterizeSuperpixelMask(
  graph: SuperpixelGraph,
  spMask: Uint8Array,
  outW: number,
  outH: number
): Float32Array {
  const { gw, gh, pixelLabels } = graph;
  const out = new Float32Array(outW * outH);
  const invX = gw / Math.max(1, outW);
  const invY = gh / Math.max(1, outH);

  for (let y = 0; y < outH; y++) {
    const gyf = Math.max(0, Math.min(gh - 1, (y + 0.5) * invY - 0.5));
    const y0 = Math.floor(gyf);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fy = gyf - y0;
    const row0 = y0 * gw;
    const row1 = y1 * gw;
    const outRow = y * outW;
    for (let x = 0; x < outW; x++) {
      const gxf = Math.max(0, Math.min(gw - 1, (x + 0.5) * invX - 0.5));
      const x0 = Math.floor(gxf);
      const x1 = Math.min(gw - 1, x0 + 1);
      const fx = gxf - x0;
      const v00 = spMask[pixelLabels[row0 + x0]];
      const v10 = spMask[pixelLabels[row0 + x1]];
      const v01 = spMask[pixelLabels[row1 + x0]];
      const v11 = spMask[pixelLabels[row1 + x1]];
      out[outRow + x] =
        (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
    }
  }
  return out;
}

/**
 * Interactive Photoshop CS3+ inspired Quick Selection Graph Cut!
 * Given hard foreground (`+ Select`) and background (`- Deselect`) superpixel
 * scribbles, fits full-covariance CIE-Lab + Texture GMMs and solves the EXACT
 * global Dinic Min-Cut in ~2–5ms.
 */
export function runQuickSelectSuperpixels(
  graph: SuperpixelGraph,
  hardLabels: Int8Array, // length graph.count: 1 = FG, -1 = BG, 0 = unknown
  options: { smoothness?: number; expandBias?: number } = {}
): Uint8Array {
  const { count } = graph;
  const fgIndices: number[] = [];
  const bgIndices: number[] = [];

  for (let i = 0; i < count; i++) {
    if (hardLabels[i] === 1) fgIndices.push(i);
    else if (hardLabels[i] === -1) bgIndices.push(i);
  }

  if (fgIndices.length === 0) {
    return new Uint8Array(count);
  }

  // If user only brushed foreground so far (just like Photoshop's first drag!),
  // automatically seed background from dissimilar border superpixels!
  const effectiveBg = bgIndices.slice();
  if (effectiveBg.length < 3) {
    const tempFg = fitLabTextureGmm(graph, fgIndices, 4);
    for (let i = 0; i < count; i++) {
      if (hardLabels[i] === 1) continue;
      if (graph.topSideBorderLen[i] > 0 || graph.meanAlpha[i] < 24) {
        const tex = graph.texGrad[i] + graph.texVar[i] * 0.6;
        const nllFg = gmmNegativeLogLikelihood(
          graph.meanL[i],
          graph.meanA[i],
          graph.meanB[i],
          tex,
          tempFg
        );
        if (nllFg > 4.2 || graph.meanAlpha[i] < 24) {
          effectiveBg.push(i);
        }
      }
    }
    if (effectiveBg.length === 0) {
      for (let i = 0; i < count; i++) {
        if (hardLabels[i] !== 1 && graph.borderLen[i] > 0) effectiveBg.push(i);
      }
    }
  }

  if (effectiveBg.length === 0) {
    return new Uint8Array(count);
  }

  // Run 2 quick GrabCut EM iterations over the superpixel graph
  const gamma = options.smoothness ?? 14;
  const edgeWeights = buildEdgeWeights(graph, gamma);
  const expandBias = options.expandBias ?? 0; // positive selects more aggressively

  let mask: Uint8Array = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    mask[i] = hardLabels[i] === 1 ? 1 : 0;
  }

  const HARD_INF = 1e6;
  const sourceCap = new Float64Array(count);
  const sinkCap = new Float64Array(count);

  for (let round = 0; round < 2; round++) {
    const fgPool = round === 0 ? fgIndices : [];
    const bgPool = round === 0 ? effectiveBg : [];
    if (round > 0) {
      for (let i = 0; i < count; i++) {
        if (hardLabels[i] === 1 || (hardLabels[i] === 0 && mask[i] === 1)) {
          fgPool.push(i);
        } else if (hardLabels[i] === -1 || mask[i] === 0) {
          bgPool.push(i);
        }
      }
    }
    if (fgPool.length === 0 || bgPool.length === 0) break;

    const fgGmm = fitLabTextureGmm(graph, fgPool, 5);
    const bgGmm = fitLabTextureGmm(graph, bgPool, 5);

    for (let i = 0; i < count; i++) {
      if (hardLabels[i] === 1) {
        sourceCap[i] = HARD_INF;
        sinkCap[i] = 0;
        continue;
      }
      if (hardLabels[i] === -1 || graph.meanAlpha[i] < 16) {
        sourceCap[i] = 0;
        sinkCap[i] = HARD_INF;
        continue;
      }
      const tex = graph.texGrad[i] + graph.texVar[i] * 0.6;
      const dFg = gmmNegativeLogLikelihood(
        graph.meanL[i],
        graph.meanA[i],
        graph.meanB[i],
        tex,
        fgGmm
      );
      const dBg = gmmNegativeLogLikelihood(
        graph.meanL[i],
        graph.meanA[i],
        graph.meanB[i],
        tex,
        bgGmm
      );
      // In Boykov-Jolly Min-Cut: capacity(S->i) = cost of labeling i as BG (= dBg)
      // capacity(i->T) = cost of labeling i as FG (= dFg)
      sourceCap[i] = Math.max(0.05, dBg + expandBias);
      sinkCap[i] = Math.max(0.05, dFg - expandBias * 0.5);
    }

    mask = solveMinCutDinic(count, sourceCap, sinkCap, graph.edges, edgeWeights);
  }

  return mask;
}

/**
 * Converts a superpixel Quick-Select mask to a razor-sharp full-resolution
 * 0..255 alpha mask using the 3-channel RGB Color-Guided Filter.
 */
export function refineSuperpixelMaskToFullAlpha(
  graph: SuperpixelGraph,
  spMask: Uint8Array,
  origImageData: ImageData,
  options: { radius?: number; feather?: number; crispness?: number } = {}
): Uint8Array {
  const { width, height, data } = origImageData;
  const fullProb = rasterizeSuperpixelMask(graph, spMask, width, height);
  const guideRadius =
    options.radius ?? Math.max(3, Math.min(10, Math.round(Math.max(width, height) / 180)));
  const guided = colorGuidedFilterAlpha(fullProb, data, width, height, guideRadius, 0.0008);

  const feather = options.feather ?? 1;
  const crisp = options.crispness ?? (feather <= 1 ? 11 : Math.max(3, 9.5 - feather * 0.35));
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    if (data[i * 4 + 3] <= 4) {
      out[i] = 0;
      continue;
    }
    let m = 1 / (1 + Math.exp(-(guided[i] - 0.5) * crisp));
    if (feather <= 3) {
      if (m > 0.94) m = 1;
      else if (m < 0.06) m = 0;
    }
    out[i] = Math.max(0, Math.min(255, Math.round(m * 255)));
  }
  return out;
}

/**
 * Full non-AI Automatic Subject Cutout:
 * SLIC Superpixels + Geodesic Boundary Connectivity (Zhu 2014) +
 * Full-Covariance CIE-Lab/Texture GMM GrabCut (3 rounds) + Exact Dinic Min-Cut +
 * 3-Channel RGB Color-Guided Filter Alpha Matting + Foreground Color Decontamination.
 */
export function runSmartGrabCutAuto(
  sourceImageData: ImageData,
  existingGraph: SuperpixelGraph | null,
  opts: {
    tolerance: number; // 5..95 (lower = tighter subject, higher = keeps more)
    feather: number; // 0..25
    keepPoints: Array<{ x: number; y: number }>;
    removePoints: Array<{ x: number; y: number }>;
  }
): ImageData {
  const { width, height, data } = sourceImageData;
  const graph = existingGraph ?? buildSuperpixelGraph(sourceImageData, 920, 264);
  const { count } = graph;

  const hardLabels = new Int8Array(count);
  const pinRadius = Math.max(18, Math.round(Math.min(width, height) * 0.028));
  paintSeedsOntoSuperpixels(graph, opts.removePoints, pinRadius, hardLabels, -1);
  paintSeedsOntoSuperpixels(graph, opts.keepPoints, pinRadius, hardLabels, 1);

  // Initialize probabilistic FG/BG sets from Zhu et al. (2014) saliency
  // Higher tolerance = more aggressive background removal (matches Edge Flood & Global Color)
  const bgAggression = (opts.tolerance - 35) / 90; // ~ -0.33 (keep more) .. +0.67 (cut more)
  const gamma = Math.max(6, Math.min(22, 13.5 - bgAggression * 6));
  const edgeWeights = buildEdgeWeights(graph, gamma);

  let spMask: Uint8Array = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (hardLabels[i] === 1) spMask[i] = 1;
    else if (hardLabels[i] === -1 || graph.meanAlpha[i] < 20) spMask[i] = 0;
    else spMask[i] = graph.saliency[i] >= 0.48 + bgAggression * 0.34 ? 1 : 0;
  }

  const HARD_INF = 1e6;
  const sourceCap = new Float64Array(count);
  const sinkCap = new Float64Array(count);

  // 3 rounds of Full-Covariance GrabCut + Exact Dinic Min-Cut
  for (let round = 0; round < 3; round++) {
    const fgPool: number[] = [];
    const bgPool: number[] = [];

    for (let i = 0; i < count; i++) {
      if (graph.meanAlpha[i] < 20 || hardLabels[i] === -1) {
        bgPool.push(i);
      } else if (hardLabels[i] === 1) {
        fgPool.push(i);
      } else if (spMask[i] === 1 && graph.bgConnectivity[i] < 0.72) {
        fgPool.push(i);
      } else if (spMask[i] === 0 || graph.bgConnectivity[i] > 0.78) {
        bgPool.push(i);
      }
    }

    if (fgPool.length < 2 || bgPool.length < 2) break;
    const fgGmm = fitLabTextureGmm(graph, fgPool, 5);
    const bgGmm = fitLabTextureGmm(graph, bgPool, 6);

    for (let i = 0; i < count; i++) {
      if (hardLabels[i] === 1) {
        sourceCap[i] = HARD_INF;
        sinkCap[i] = 0;
        continue;
      }
      if (hardLabels[i] === -1 || graph.meanAlpha[i] < 16) {
        sourceCap[i] = 0;
        sinkCap[i] = HARD_INF;
        continue;
      }
      const tex = graph.texGrad[i] + graph.texVar[i] * 0.6;
      const dFg = gmmNegativeLogLikelihood(
        graph.meanL[i],
        graph.meanA[i],
        graph.meanB[i],
        tex,
        fgGmm
      );
      const dBg = gmmNegativeLogLikelihood(
        graph.meanL[i],
        graph.meanA[i],
        graph.meanB[i],
        tex,
        bgGmm
      );

      // Fuse GrabCut GMM log-likelihood with geodesic saliency prior & portrait protection
      const salPrior = (graph.saliency[i] - 0.45 - bgAggression * 0.48) * 4.6;
      const borderPenalty =
        graph.topSideBorderLen[i] > 0 ? 1.85 + graph.bgConnectivity[i] * 1.4 : graph.bgConnectivity[i] * 0.9;

      sourceCap[i] = Math.max(0.05, dBg + Math.max(0, salPrior));
      sinkCap[i] = Math.max(0.05, dFg + borderPenalty + Math.max(0, -salPrior));
    }

    spMask = solveMinCutDinic(count, sourceCap, sinkCap, graph.edges, edgeWeights);
  }

  // Prune tiny disconnected noise islands unless pinned as Keep
  const seen = new Uint8Array(count);
  const compIds = new Int32Array(count);
  const compArea: number[] = [0];
  const compPinned: boolean[] = [false];
  let cid = 0;
  const q: number[] = [];

  for (let i = 0; i < count; i++) {
    if (!spMask[i] || seen[i]) continue;
    cid++;
    seen[i] = 1;
    q.length = 0;
    q.push(i);
    let areaSum = 0;
    let pinned = false;
    while (q.length > 0) {
      const u = q.pop()!;
      compIds[u] = cid;
      areaSum += graph.area[u];
      if (hardLabels[u] === 1) pinned = true;
      const nbrs = graph.adj[u];
      for (let k = 0; k < nbrs.length; k++) {
        const v = nbrs[k].to;
        if (spMask[v] && !seen[v]) {
          seen[v] = 1;
          q.push(v);
        }
      }
    }
    compArea[cid] = areaSum;
    compPinned[cid] = pinned;
  }

  let bestComp = 1;
  for (let c = 2; c <= cid; c++) {
    if (compArea[c] > compArea[bestComp]) bestComp = c;
  }
  const minKeepArea = Math.round(graph.gw * graph.gh * 0.015);
  for (let i = 0; i < count; i++) {
    const c = compIds[i];
    if (c > 0 && c !== bestComp && !compPinned[c] && compArea[c] < minKeepArea) {
      spMask[i] = 0;
    }
  }

  // Full-resolution 3-Channel RGB Color-Guided Filter alpha matting + halo decontamination
  const alphaMask = refineSuperpixelMaskToFullAlpha(graph, spMask, sourceImageData, {
    feather: opts.feather,
  });

  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < width * height; i++) {
    out[i * 4 + 3] = Math.min(out[i * 4 + 3], alphaMask[i]);
  }
  decontaminateEdgesRgb(out, alphaMask, width, height, 5);

  return new ImageData(out, width, height);
}
