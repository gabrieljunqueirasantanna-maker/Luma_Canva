import { AssetAttributionInfo } from '../data/attributions';
import { measureTextLayerHeight, renderDocumentToCanvas } from '../engine/canvasRenderer';
import {
  DesignDocument,
  LayerItem,
  ProjectAttributionEntry,
  TextLayer,
} from '../types/studio';

export type AttributionPlacement = 'auto' | 'bottom' | 'left' | 'right';

export function buildAttributionCreditLine(info: AssetAttributionInfo): string {
  if (info.attributionCredit && info.attributionCredit.trim()) {
    return info.attributionCredit.trim();
  }
  return `"${info.title}" by ${info.author} (${info.shortBadge} · ${info.sourceName})`;
}

export function buildProjectAttributionEntry(
  info: AssetAttributionInfo
): ProjectAttributionEntry {
  const creditLine = buildAttributionCreditLine(info);
  const rawKey = `${info.assetKind}|${info.title}|${info.author}|${info.shortBadge}`
    .toLowerCase()
    .replace(/[^a-z0-9|]+/g, '-');
  return {
    id: `attr-${rawKey}`,
    title: info.title,
    assetKind: info.assetKind,
    author: info.author,
    sourceName: info.sourceName,
    sourceUrl: info.sourceUrl,
    licenseBadge: info.shortBadge,
    licenseName: info.licenseName,
    licenseUrl: info.licenseUrl,
    creditLine,
    addedAt: Date.now(),
  };
}

interface CandidateSpot {
  id: string;
  placement: Exclude<AttributionPlacement, 'auto'>;
  // Center & unrotated TextLayer size in document coords
  width: number;
  height: number;
  rotation: number; // 0, -90, 90
  cx: number;
  cy: number;
  textAlign: 'left' | 'center' | 'right';
  // Visual axis-aligned bounds in document coords for pixel analysis
  visX: number;
  visY: number;
  visW: number;
  visH: number;
  priorityBias: number;
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function wcagContrast(l1: number, l2: number): number {
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function computeBoxOverlapArea(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): number {
  const ix1 = Math.max(ax, bx);
  const iy1 = Math.max(ay, by);
  const ix2 = Math.min(ax + aw, bx + bw);
  const iy2 = Math.min(ay + ah, by + bh);
  if (ix2 <= ix1 || iy2 <= iy1) return 0;
  return (ix2 - ix1) * (iy2 - iy1);
}

function getLayerApproxAabb(layer: LayerItem): { x: number; y: number; w: number; h: number } {
  if (layer.rotation === 0) {
    return { x: layer.x, y: layer.y, w: layer.width, h: layer.height };
  }
  const rad = (Math.abs(layer.rotation) * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const w = layer.width * c + layer.height * s;
  const h = layer.width * s + layer.height * c;
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/**
 * Analyzes the rendered canvas & layer layout to discover the cleanest discrete spot
 * and selects high-contrast text styling for an attribution credit TextLayer.
 */
export function createMagicAttributionTextLayer(
  doc: DesignDocument,
  info: AssetAttributionInfo,
  placement: AttributionPlacement
): TextLayer {
  const creditText = buildAttributionCreditLine(info);
  const docW = Math.max(100, doc.width);
  const docH = Math.max(100, doc.height);
  const minDim = Math.min(docW, docH);
  const margin = Math.max(10, Math.round(minDim * 0.024));
  const fontSize = Math.max(11, Math.min(22, Math.round(minDim * 0.021)));

  // Build probe TextLayer for exact height measurement
  const maxSpanHoriz = Math.max(140, Math.min(docW - margin * 2, Math.round(docW * 0.62)));
  const maxSpanVert = Math.max(140, Math.min(docH - margin * 2, Math.round(docH * 0.62)));

  const probeLayer: TextLayer = {
    id: `attr-probe-${Date.now()}`,
    name: `Credit · ${info.title}`,
    type: 'text',
    x: 0,
    y: 0,
    width: maxSpanHoriz,
    height: Math.round(fontSize * 1.8),
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 0.9,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    content: creditText,
    fontFamily: 'Plus Jakarta Sans',
    fontSize,
    fontWeight: 600,
    fontStyle: 'normal',
    underline: false,
    uppercase: false,
    textAlign: 'left',
    lineHeight: 1.22,
    letterSpacing: 0.2,
    fill: { type: 'solid', color: '#FFFFFF' },
    strokeColor: '#0F172A',
    strokeWidth: 0,
    shadowColor: 'rgba(15,23,42,0.35)',
    shadowBlur: 0,
    backgroundColor: 'transparent',
    backgroundPadding: 8,
  };

  // Shrink width to actual measured text width if single line so credit stays compact & discrete
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  let singleLineW = maxSpanHoriz;
  if (mctx) {
    mctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    singleLineW = Math.ceil(mctx.measureText(creditText).width + 16);
  }

  const hBoxW = Math.max(110, Math.min(maxSpanHoriz, singleLineW));
  probeLayer.width = hBoxW;
  const hBoxH = Math.max(Math.round(fontSize * 1.35), measureTextLayerHeight(probeLayer));

  const vBoxW = Math.max(110, Math.min(maxSpanVert, singleLineW));
  probeLayer.width = vBoxW;
  const vBoxH = Math.max(Math.round(fontSize * 1.35), measureTextLayerHeight(probeLayer));

  const candidates: CandidateSpot[] = [];

  if (placement === 'bottom' || placement === 'auto') {
    candidates.push(
      {
        id: 'bottom-right',
        placement: 'bottom',
        width: hBoxW,
        height: hBoxH,
        rotation: 0,
        cx: docW - margin - hBoxW / 2,
        cy: docH - margin - hBoxH / 2,
        textAlign: 'right',
        visX: docW - margin - hBoxW,
        visY: docH - margin - hBoxH,
        visW: hBoxW,
        visH: hBoxH,
        priorityBias: 0,
      },
      {
        id: 'bottom-left',
        placement: 'bottom',
        width: hBoxW,
        height: hBoxH,
        rotation: 0,
        cx: margin + hBoxW / 2,
        cy: docH - margin - hBoxH / 2,
        textAlign: 'left',
        visX: margin,
        visY: docH - margin - hBoxH,
        visW: hBoxW,
        visH: hBoxH,
        priorityBias: 0.04,
      },
      {
        id: 'bottom-center',
        placement: 'bottom',
        width: hBoxW,
        height: hBoxH,
        rotation: 0,
        cx: docW / 2,
        cy: docH - margin - hBoxH / 2,
        textAlign: 'center',
        visX: (docW - hBoxW) / 2,
        visY: docH - margin - hBoxH,
        visW: hBoxW,
        visH: hBoxH,
        priorityBias: 0.09,
      }
    );
  }

  if (placement === 'left' || placement === 'auto') {
    // -90 deg along left edge (bottom and center positions)
    candidates.push(
      {
        id: 'left-bottom',
        placement: 'left',
        width: vBoxW,
        height: vBoxH,
        rotation: -90,
        cx: margin + vBoxH / 2,
        cy: docH - margin - vBoxW / 2,
        textAlign: 'left',
        visX: margin,
        visY: docH - margin - vBoxW,
        visW: vBoxH,
        visH: vBoxW,
        priorityBias: placement === 'auto' ? 0.08 : 0,
      },
      {
        id: 'left-mid',
        placement: 'left',
        width: vBoxW,
        height: vBoxH,
        rotation: -90,
        cx: margin + vBoxH / 2,
        cy: docH / 2,
        textAlign: 'center',
        visX: margin,
        visY: (docH - vBoxW) / 2,
        visW: vBoxH,
        visH: vBoxW,
        priorityBias: placement === 'auto' ? 0.14 : 0.04,
      }
    );
  }

  if (placement === 'right' || placement === 'auto') {
    // 90 deg along right edge (bottom and center positions)
    candidates.push(
      {
        id: 'right-bottom',
        placement: 'right',
        width: vBoxW,
        height: vBoxH,
        rotation: 90,
        cx: docW - margin - vBoxH / 2,
        cy: docH - margin - vBoxW / 2,
        textAlign: 'right',
        visX: docW - margin - vBoxH,
        visY: docH - margin - vBoxW,
        visW: vBoxH,
        visH: vBoxW,
        priorityBias: placement === 'auto' ? 0.08 : 0,
      },
      {
        id: 'right-mid',
        placement: 'right',
        width: vBoxW,
        height: vBoxH,
        rotation: 90,
        cx: docW - margin - vBoxH / 2,
        cy: docH / 2,
        textAlign: 'center',
        visX: docW - margin - vBoxH,
        visY: (docH - vBoxW) / 2,
        visW: vBoxH,
        visH: vBoxW,
        priorityBias: placement === 'auto' ? 0.14 : 0.04,
      }
    );
  }

  // Render low-res snapshot for pixel & edge clutter analysis
  const analysisScale = Math.min(1, 360 / Math.max(docW, docH));
  const aw = Math.max(40, Math.round(docW * analysisScale));
  const ah = Math.max(40, Math.round(docH * analysisScale));
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = aw;
  analysisCanvas.height = ah;
  const actx = analysisCanvas.getContext('2d', { willReadFrequently: true });
  let pixels: Uint8ClampedArray | null = null;
  if (actx) {
    actx.save();
    actx.scale(analysisScale, analysisScale);
    renderDocumentToCanvas(actx, doc);
    actx.restore();
    try {
      pixels = actx.getImageData(0, 0, aw, ah).data;
    } catch {
      pixels = null;
    }
  }

  // Foreground objects (exclude full-canvas background rects covering > 72% of canvas area)
  const docArea = docW * docH;
  const foregroundBoxes = doc.layers
    .filter((l) => l.visible && l.opacity > 0.05)
    .map(getLayerApproxAabb)
    .filter((b) => b.w * b.h < docArea * 0.72);

  let bestSpot = candidates[0];
  let bestScore = Infinity;
  let bestStats = { meanLum: 0.9, lumStd: 0.05 };

  for (const cand of candidates) {
    // 1. Layer overlap score (0..1+)
    const candArea = Math.max(1, cand.visW * cand.visH);
    let overlapArea = 0;
    for (const fb of foregroundBoxes) {
      overlapArea += computeBoxOverlapArea(
        cand.visX,
        cand.visY,
        cand.visW,
        cand.visH,
        fb.x,
        fb.y,
        fb.w,
        fb.h
      );
    }
    const overlapRatio = Math.min(1.5, overlapArea / candArea);

    // 2. Local pixel clutter (gradient energy + luminance variance) & mean luminance
    let gradSum = 0;
    let lumSum = 0;
    let lumSqSum = 0;
    let sampleCount = 0;

    if (pixels) {
      const x0 = Math.max(1, Math.floor(cand.visX * analysisScale));
      const x1 = Math.min(aw - 2, Math.ceil((cand.visX + cand.visW) * analysisScale));
      const y0 = Math.max(1, Math.floor(cand.visY * analysisScale));
      const y1 = Math.min(ah - 2, Math.ceil((cand.visY + cand.visH) * analysisScale));

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const idx = (py * aw + px) * 4;
          const a = pixels[idx + 3] / 255;
          // Composite transparent regions against crisp white backdrop
          const r = pixels[idx] * a + 255 * (1 - a);
          const g = pixels[idx + 1] * a + 255 * (1 - a);
          const b = pixels[idx + 2] * a + 255 * (1 - a);
          const lum = getRelativeLuminance(r, g, b);
          lumSum += lum;
          lumSqSum += lum * lum;

          const idxR = (py * aw + (px + 1)) * 4;
          const idxD = ((py + 1) * aw + px) * 4;
          const edge =
            (Math.abs(pixels[idx] - pixels[idxR]) +
              Math.abs(pixels[idx + 1] - pixels[idxR + 1]) +
              Math.abs(pixels[idx + 2] - pixels[idxR + 2]) +
              Math.abs(pixels[idx] - pixels[idxD]) +
              Math.abs(pixels[idx + 1] - pixels[idxD + 1]) +
              Math.abs(pixels[idx + 2] - pixels[idxD + 2])) /
            (255 * 6);
          gradSum += edge;
          sampleCount++;
        }
      }
    }

    const n = Math.max(1, sampleCount);
    const meanLum = sampleCount > 0 ? lumSum / n : 0.9;
    const variance = sampleCount > 0 ? Math.max(0, lumSqSum / n - meanLum * meanLum) : 0;
    const lumStd = Math.sqrt(variance);
    const meanGrad = sampleCount > 0 ? gradSum / n : 0;

    // Lower score = cleaner, quieter, less obstructed area
    const totalScore =
      overlapRatio * 3.2 +
      meanGrad * 5.0 +
      lumStd * 3.0 +
      cand.priorityBias;

    if (totalScore < bestScore) {
      bestScore = totalScore;
      bestSpot = cand;
      bestStats = { meanLum, lumStd };
    }
  }

  // Pick high-contrast ink for the chosen background spot
  const lightLum = 0.96; // #F8FAFC / #FFFFFF
  const darkLum = 0.012; // #0F172A
  const lightContrast = wcagContrast(lightLum, bestStats.meanLum);
  const darkContrast = wcagContrast(darkLum, bestStats.meanLum);

  const useLightText = lightContrast >= darkContrast;
  const textColor = useLightText ? '#FFFFFF' : '#0F172A';
  const bestRatio = Math.max(lightContrast, darkContrast);
  const needsBackingPill = bestRatio < 4.5 || bestStats.lumStd > 0.16;

  return {
    id: `layer-attr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Attribution · ${info.title}`,
    type: 'text',
    x: Math.round(bestSpot.cx - bestSpot.width / 2),
    y: Math.round(bestSpot.cy - bestSpot.height / 2),
    width: Math.round(bestSpot.width),
    height: Math.round(bestSpot.height),
    rotation: bestSpot.rotation,
    flipX: false,
    flipY: false,
    opacity: needsBackingPill ? 0.92 : 0.85,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    content: creditText,
    fontFamily: 'Plus Jakarta Sans',
    fontSize,
    fontWeight: 600,
    fontStyle: 'normal',
    underline: false,
    uppercase: false,
    textAlign: bestSpot.textAlign,
    lineHeight: 1.22,
    letterSpacing: 0.2,
    fill: { type: 'solid', color: textColor },
    strokeColor: useLightText ? '#0F172A' : '#FFFFFF',
    strokeWidth: 0,
    shadowColor: useLightText ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.65)',
    shadowBlur: needsBackingPill ? 0 : 3,
    backgroundColor: needsBackingPill
      ? useLightText
        ? 'rgba(15,23,42,0.72)'
        : 'rgba(255,255,255,0.82)'
      : 'transparent',
    backgroundPadding: 8,
  };
}
