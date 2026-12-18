import {
  createCanvasFillStyle,
  isTransparentPaint,
  paintFillFallbackColor,
  toPaintFill,
} from '../data/palettes';
import {
  AnyPaint,
  BrushLayer,
  ChartLayer,
  DesignDocument,
  ExportFormat,
  FrameLayer,
  GradientSpec,
  GroupLayer,
  ImageLayer,
  LayerItem,
  PaintFill,
  ShapeLayer,
  SvgAssetLayer,
  TextLayer,
} from '../types/studio';
import { buildSvgMetadataXml } from '../utils/exportMetadata';
import {
  ensureAllDocumentImagesLoaded,
  renderBrushStroke,
  renderDocumentToCanvas,
  wrapTextLines,
} from './canvasRenderer';
import { computeFrameCellRect } from './framesData';

export const PRINT_BLEED_PX = 36;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildSvgGradientDef(id: string, grad: GradientSpec): string {
  const stops = [...grad.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${escapeXml(s.color)}" />`)
    .join('');

  if (grad.kind === 'radial') {
    return `<radialGradient id="${id}" cx="50%" cy="50%" r="55%">${stops}</radialGradient>`;
  }
  const rad = ((grad.angle - 90) * Math.PI) / 180;
  const x1 = 50 - Math.cos(rad) * 50;
  const y1 = 50 - Math.sin(rad) * 50;
  const x2 = 50 + Math.cos(rad) * 50;
  const y2 = 50 + Math.sin(rad) * 50;
  return `<linearGradient id="${id}" x1="${x1.toFixed(1)}%" y1="${y1.toFixed(1)}%" x2="${x2.toFixed(1)}%" y2="${y2.toFixed(1)}%">${stops}</linearGradient>`;
}

function resolveSvgPaint(
  rawFill: AnyPaint,
  defs: string[],
  defId: string,
  boxW = 240,
  boxH = 240
): string {
  const fill = toPaintFill(rawFill);
  if (fill.type === 'solid') return fill.color;
  if (fill.type === 'texture') {
    const tex = fill.texture;
    if (!tex.srcDataUrl) return tex.tintColor || '#CBD5E1';
    if (tex.fit === 'cover') {
      defs.push(
        `<pattern id="${defId}" patternUnits="objectBoundingBox" patternContentUnits="objectBoundingBox" width="1" height="1"><image href="${escapeXml(tex.srcDataUrl)}" width="1" height="1" preserveAspectRatio="xMidYMid slice" /></pattern>`
      );
    } else {
      const tilePx = Math.max(16, Math.round(Math.min(280, Math.max(96, Math.min(boxW, boxH) * 0.35)) * (tex.scale || 1)));
      defs.push(
        `<pattern id="${defId}" patternUnits="userSpaceOnUse" width="${tilePx}" height="${tilePx}" x="${tex.offsetX || 0}" y="${tex.offsetY || 0}"><image href="${escapeXml(tex.srcDataUrl)}" width="${tilePx}" height="${tilePx}" preserveAspectRatio="xMidYMid slice" opacity="${tex.opacity ?? 1}" /></pattern>`
      );
    }
    return `url(#${defId})`;
  }
  defs.push(buildSvgGradientDef(defId, fill.gradient));
  return `url(#${defId})`;
}

function buildSvgMaskDef(id: string, layer: LayerItem): string {
  const { width: w, height: h, mask } = layer;
  const customR = layer.type === 'image' ? layer.cornerRadius : 0;
  if (mask === 'circle') {
    return `<clipPath id="${id}"><ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" /></clipPath>`;
  }
  if (mask === 'pill') {
    const r = Math.min(w, h) / 2;
    return `<clipPath id="${id}"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" /></clipPath>`;
  }
  if (mask === 'rounded' || customR > 0) {
    const r = mask === 'rounded' ? Math.min(w, h) * 0.14 : Math.min(customR, w / 2, h / 2);
    return `<clipPath id="${id}"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" /></clipPath>`;
  }
  if (mask === 'diamond') {
    return `<clipPath id="${id}"><polygon points="${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}" /></clipPath>`;
  }
  if (mask === 'star') {
    const pts: string[] = [];
    const outerR = Math.min(w, h) / 2;
    const innerR = outerR * 0.44;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(`${(w / 2 + Math.cos(a) * r).toFixed(1)},${(h / 2 + Math.sin(a) * r).toFixed(1)}`);
    }
    return `<clipPath id="${id}"><polygon points="${pts.join(' ')}" /></clipPath>`;
  }
  if (mask === 'arch') {
    const r = w / 2;
    return `<clipPath id="${id}"><path d="M0 ${h} L0 ${r} A${r} ${r} 0 0 1 ${w} ${r} L${w} ${h} Z" /></clipPath>`;
  }
  return '';
}

function buildSvgCellShapeNode(
  rect: { x: number; y: number; w: number; h: number },
  shape: string | undefined,
  cornerRadius: number
): string {
  const { x, y, w, h } = rect;
  if (shape === 'circle') {
    return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" />`;
  }
  if (shape === 'arch') {
    const r = w / 2;
    return `<path d="M${x} ${y + h} L${x} ${y + r} A${r} ${r} 0 0 1 ${x + w} ${y + r} L${x + w} ${y + h} Z" />`;
  }
  if (shape === 'star') {
    const pts: string[] = [];
    const rxOuter = w / 2;
    const ryOuter = h / 2;
    for (let i = 0; i < 10; i++) {
      const rx = i % 2 === 0 ? rxOuter : rxOuter * 0.44;
      const ry = i % 2 === 0 ? ryOuter : ryOuter * 0.44;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push(`${(x + w / 2 + Math.cos(a) * rx).toFixed(1)},${(y + h / 2 + Math.sin(a) * ry).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}" />`;
  }
  if (shape === 'blob') {
    return `<path d="M${x + w * 0.82} ${y + h * 0.56} C${x + w * 0.77} ${y + h * 0.86},${x + w * 0.52} ${y + h * 0.99},${x + w * 0.28} ${y + h * 0.91} C${x + w * 0.04} ${y + h * 0.82},${x - w * 0.04} ${y + h * 0.49},${x + w * 0.09} ${y + h * 0.24} C${x + w * 0.22} ${y - h * 0.02},${x + w * 0.57} ${y + h * 0.02},${x + w * 0.78} ${y + h * 0.17} C${x + w * 0.99} ${y + h * 0.32},${x + w * 0.87} ${y + h * 0.26},${x + w * 0.82} ${y + h * 0.56} Z" />`;
  }
  if (shape === 'torn') {
    const teeth = 12;
    const pts: string[] = [`${x + 4},${y + 6}`];
    for (let i = 1; i <= teeth; i++) pts.push(`${(x + (w * i) / teeth).toFixed(1)},${y + (i % 2 === 0 ? 6 : 0)}`);
    for (let i = 1; i <= teeth; i++) pts.push(`${x + w - (i % 2 === 0 ? 5 : 0)},${(y + (h * i) / teeth).toFixed(1)}`);
    for (let i = teeth - 1; i >= 0; i--) pts.push(`${(x + (w * i) / teeth).toFixed(1)},${y + h - (i % 2 === 0 ? 7 : 0)}`);
    for (let i = teeth - 1; i >= 1; i--) pts.push(`${x + (i % 2 === 0 ? 5 : 0)},${(y + (h * i) / teeth).toFixed(1)}`);
    return `<polygon points="${pts.join(' ')}" />`;
  }
  const r = Math.min(cornerRadius, w / 2, h / 2);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ry="${r}" />`;
}

function shapeToSvgNode(layer: ShapeLayer, fillPaint: string, defs: string[], prefix: string): string {
  const { width: w, height: h, shapeKind, cornerRadius, strokeColor, strokeWidth, outline } = layer;
  const strokePaint = strokeWidth > 0 ? resolveSvgPaint(strokeColor, defs, `stroke-${prefix}`, w, h) : '';
  const strokeAttr = strokeWidth > 0 ? `stroke="${strokePaint}" stroke-width="${strokeWidth}"` : '';
  const outlineWidth = Math.max(0, outline?.width ?? 0);
  const outlinePaint = outlineWidth > 0 ? resolveSvgPaint(outline?.color || '#FFFFFF', defs, `outline-${prefix}`, w, h) : '';
  const outlineAttr =
    outlineWidth > 0
      ? `stroke="${outlinePaint}" stroke-width="${outlineWidth * 2}" stroke-linejoin="round"`
      : '';

  const renderShapePrimitive = (fillVal: string, extraAttr: string) => {
    switch (shapeKind) {
      case 'rect':
        return `<rect x="0" y="0" width="${w}" height="${h}" rx="${Math.min(cornerRadius, w / 2, h / 2)}" fill="${fillVal}" ${extraAttr} />`;
      case 'circle':
        return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fillVal}" ${extraAttr} />`;
      case 'triangle':
        return `<polygon points="${w / 2},0 ${w},${h} 0,${h}" fill="${fillVal}" ${extraAttr} />`;
      case 'diamond':
        return `<polygon points="${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}" fill="${fillVal}" ${extraAttr} />`;
      case 'hexagon': {
        const pts = Array.from({ length: 6 }, (_, i) => {
          const a = (Math.PI / 3) * i - Math.PI / 2;
          return `${(w / 2 + (w / 2) * Math.cos(a)).toFixed(1)},${(h / 2 + (h / 2) * Math.sin(a)).toFixed(1)}`;
        }).join(' ');
        return `<polygon points="${pts}" fill="${fillVal}" ${extraAttr} />`;
      }
      case 'star': {
        const pts = Array.from({ length: 10 }, (_, i) => {
          const rx = i % 2 === 0 ? w / 2 : (w / 2) * 0.42;
          const ry = i % 2 === 0 ? h / 2 : (h / 2) * 0.42;
          const a = (Math.PI / 5) * i - Math.PI / 2;
          return `${(w / 2 + Math.cos(a) * rx).toFixed(1)},${(h / 2 + Math.sin(a) * ry).toFixed(1)}`;
        }).join(' ');
        return `<polygon points="${pts}" fill="${fillVal}" ${extraAttr} />`;
      }
      case 'arrow': {
        const sh = h * 0.42;
        const ty = (h - sh) / 2;
        const hx = w * 0.62;
        return `<polygon points="0,${ty} ${hx},${ty} ${hx},0 ${w},${h / 2} ${hx},${h} ${hx},${ty + sh} 0,${ty + sh}" fill="${fillVal}" ${extraAttr} />`;
      }
      case 'badge':
        return `<rect x="0" y="0" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="${fillVal}" ${extraAttr} />`;
      case 'blob':
        return `<path d="M${w * 0.82} ${h * 0.56} C${w * 0.77} ${h * 0.86},${w * 0.52} ${h * 0.99},${w * 0.28} ${h * 0.91} C${w * 0.04} ${h * 0.82},${-w * 0.04} ${h * 0.49},${w * 0.09} ${h * 0.24} C${w * 0.22} ${-h * 0.02},${w * 0.57} ${h * 0.02},${w * 0.78} ${h * 0.17} C${w * 0.99} ${h * 0.32},${w * 0.87} ${h * 0.26},${w * 0.82} ${h * 0.56} Z" fill="${fillVal}" ${extraAttr} />`;
      case 'line':
        return `<rect x="0" y="${h / 2 - Math.max(2, h * 0.1)}" width="${w}" height="${Math.max(4, h * 0.2)}" rx="4" fill="${fillVal}" ${extraAttr} />`;
    }
  };

  const parts: string[] = [];
  if (outlineWidth > 0) {
    parts.push(renderShapePrimitive('none', outlineAttr));
  }
  parts.push(renderShapePrimitive(fillPaint, strokeAttr));
  return parts.join('\n');
}

function textToSvgNodes(
  layer: TextLayer,
  fillPaint: string,
  measureCtx: CanvasRenderingContext2D,
  defs: string[],
  layerIdx: number
): string {
  const raw = layer.uppercase ? layer.content.toUpperCase() : layer.content;
  measureCtx.font = `${layer.fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  const strokePaint = layer.strokeWidth > 0 ? resolveSvgPaint(layer.strokeColor, defs, `txt-stroke-${layerIdx}`, layer.width, layer.height) : '';
  const strokeAttr = layer.strokeWidth > 0 ? `stroke="${strokePaint}" stroke-width="${layer.strokeWidth}" paint-order="stroke"` : '';
  const fx = layer.textEffect;
  const fxKind = fx?.kind ?? 'none';
  const offset = fx?.offset ?? 6;
  const intensity = fx?.intensity ?? 60;
  const accentRaw = fx?.accentColor || '#38BDF8';
  const accentPaint = resolveSvgPaint(accentRaw, defs, `txt-accent-${layerIdx}`, layer.width, layer.height);
  const accentFallback = paintFillFallbackColor(accentRaw, '#38BDF8');

  const buildStyledNode = (innerXml: string, xPosAttr: string, yPosAttr: string, baseAttrs: string): string => {
    const out: string[] = [];
    if (fxKind === 'echo') {
      out.push(`<text ${xPosAttr} ${yPosAttr} transform="translate(${offset * 2} ${offset * 2})" opacity="0.22" ${baseAttrs} fill="${accentPaint}">${innerXml}</text>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} transform="translate(${offset} ${offset})" opacity="0.48" ${baseAttrs} fill="${accentPaint}">${innerXml}</text>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} ${baseAttrs} fill="${fillPaint}" ${strokeAttr}>${innerXml}</text>`);
    } else if (fxKind === 'splice') {
      const hollowW = Math.max(1.8, layer.fontSize * 0.042);
      out.push(`<text ${xPosAttr} ${yPosAttr} transform="translate(${offset} ${offset})" opacity="0.92" ${baseAttrs} fill="${accentPaint}">${innerXml}</text>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} ${baseAttrs} fill="none" stroke="${fillPaint}" stroke-width="${hollowW}" stroke-linejoin="round">${innerXml}</text>`);
    } else if (fxKind === 'glitch') {
      out.push(`<text ${xPosAttr} ${yPosAttr} transform="translate(${(-offset * 0.85).toFixed(1)} 0)" opacity="0.85" ${baseAttrs} fill="#06B6D4">${innerXml}</text>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} transform="translate(${(offset * 0.85).toFixed(1)} ${(offset * 0.25).toFixed(1)})" opacity="0.85" ${baseAttrs} fill="#EC4899">${innerXml}</text>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} ${baseAttrs} fill="${fillPaint}" ${strokeAttr}>${innerXml}</text>`);
    } else if (fxKind === 'hollow') {
      const hollowW = Math.max(1.5, layer.strokeWidth || layer.fontSize * 0.035);
      const col = layer.strokeWidth > 0 ? strokePaint : fillPaint;
      out.push(`<text ${xPosAttr} ${yPosAttr} ${baseAttrs} fill="none" stroke="${col}" stroke-width="${hollowW}" stroke-linejoin="round">${innerXml}</text>`);
    } else if (fxKind === 'neon') {
      const fid = `neon-fx-${layerIdx}`;
      defs.push(`<filter id="${fid}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="${(6 + intensity * 0.14).toFixed(1)}" flood-color="${escapeXml(accentFallback)}" /></filter>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} filter="url(#${fid})" ${baseAttrs} fill="${fillPaint}" stroke="#FFFFFF" stroke-width="${Math.max(1, layer.fontSize * 0.02)}">${innerXml}</text>`);
    } else if (fxKind === 'lift') {
      const fid = `lift-fx-${layerIdx}`;
      defs.push(`<filter id="${fid}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="${(4 + offset * 0.45).toFixed(1)}" stdDeviation="${(5 + intensity * 0.14).toFixed(1)}" flood-color="rgba(15,23,42,0.45)" /></filter>`);
      out.push(`<text ${xPosAttr} ${yPosAttr} filter="url(#${fid})" ${baseAttrs} fill="${fillPaint}" ${strokeAttr}>${innerXml}</text>`);
    } else {
      out.push(`<text ${xPosAttr} ${yPosAttr} ${baseAttrs} fill="${fillPaint}" ${strokeAttr}>${innerXml}</text>`);
    }
    return out.join('\n');
  };

  if ((layer.curveAngle ?? 0) !== 0) {
    const cx = layer.width / 2;
    const cy = layer.height / 2;
    const r = Math.max(24, Math.min(layer.width, layer.height) / 2 - layer.fontSize * 0.72);
    const isBottom = (layer.curveAngle ?? 0) < 0;
    const startDeg = (layer.curveStartAngle ?? 0) + (isBottom ? 90 : -90);
    const a1 = ((startDeg - 175) * Math.PI) / 180;
    const a2 = ((startDeg + 175) * Math.PI) / 180;
    const x1 = cx + Math.cos(a1) * r;
    const y1 = cy + Math.sin(a1) * r;
    const x2 = cx + Math.cos(a2) * r;
    const y2 = cy + Math.sin(a2) * r;
    const pathId = `curve-path-${layerIdx}`;
    const sweep = isBottom ? 0 : 1;
    defs.push(
      `<path id="${pathId}" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 1 ${sweep} ${x2.toFixed(1)} ${y2.toFixed(1)}" />`
    );
    const baseAttrs = `font-family="${escapeXml(layer.fontFamily)}, sans-serif" font-size="${layer.fontSize}" font-weight="${layer.fontWeight}" font-style="${layer.fontStyle}" letter-spacing="${layer.letterSpacing}"`;
    const innerPath = `<textPath href="#${pathId}" startOffset="50%" text-anchor="middle">${escapeXml(raw.replace(/\n+/g, ' '))}</textPath>`;
    return buildStyledNode(innerPath, '', '', baseAttrs);
  }

  const hasBg = !isTransparentPaint(layer.backgroundColor);
  const pad = hasBg ? layer.backgroundPadding : 0;
  const innerW = Math.max(40, layer.width - pad * 2);
  const lines = wrapTextLines(measureCtx, raw, innerW, layer.letterSpacing);
  const linePx = layer.fontSize * layer.lineHeight;
  const blockH = Math.max(layer.height, lines.length * linePx + pad * 2);

  const parts: string[] = [];
  if (hasBg) {
    const bgPaint = resolveSvgPaint(layer.backgroundColor, defs, `txt-bg-${layerIdx}`, layer.width, blockH);
    parts.push(`<rect x="0" y="0" width="${layer.width}" height="${blockH}" rx="14" fill="${bgPaint}" />`);
  }

  const anchor = layer.textAlign === 'center' ? 'middle' : layer.textAlign === 'right' ? 'end' : 'start';
  const xPos = layer.textAlign === 'center' ? layer.width / 2 : layer.textAlign === 'right' ? layer.width - pad : pad;
  const decor = layer.underline ? 'text-decoration="underline"' : '';
  const baseAttrs = `text-anchor="${anchor}" font-family="${escapeXml(layer.fontFamily)}, sans-serif" font-size="${layer.fontSize}" font-weight="${layer.fontWeight}" font-style="${layer.fontStyle}" letter-spacing="${layer.letterSpacing}" ${decor}`;

  lines.forEach((line, idx) => {
    const y = pad + idx * linePx + layer.fontSize * 0.85;
    parts.push(buildStyledNode(escapeXml(line), `x="${xPos}"`, `y="${y}"`, baseAttrs));
  });

  return parts.join('\n');
}

function frameToSvgNode(layer: FrameLayer, prefix: string, defs: string[]): string {
  const { width: w, height: h, frameKind, cornerRadius, backgroundColor, outline } = layer;
  const isSingleShaped =
    frameKind === 'circle' ||
    frameKind === 'arch' ||
    frameKind === 'blob' ||
    frameKind === 'star' ||
    frameKind === 'torn';

  const parts: string[] = [];
  const outlineW = Math.max(0, outline?.width ?? 0);
  const outlinePaint = outlineW > 0 ? resolveSvgPaint(outline?.color || '#FFFFFF', defs, `fr-out-${prefix}`, w, h) : '';

  if (!isSingleShaped) {
    const cardR = frameKind === 'phone' ? Math.max(20, cornerRadius) : Math.min(cornerRadius + 6, 36);
    if (outlineW > 0) {
      parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="${cardR}" fill="none" stroke="${outlinePaint}" stroke-width="${outlineW * 2}" />`);
    }
    if (!isTransparentPaint(backgroundColor)) {
      const bgPaint = resolveSvgPaint(backgroundColor, defs, `fr-bg-${prefix}`, w, h);
      parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="${cardR}" fill="${bgPaint}" />`);
    }
    if (frameKind === 'browser') {
      const dotY = Math.max(10, Math.min(20, h * 0.065));
      ['#EF4444', '#F59E0B', '#10B981'].forEach((c, idx) => {
        parts.push(`<circle cx="${16 + idx * 14}" cy="${dotY}" r="4.2" fill="${c}" />`);
      });
    } else if (frameKind === 'phone') {
      const nw = Math.min(68, w * 0.32);
      parts.push(`<rect x="${(w - nw) / 2}" y="7" width="${nw}" height="4.5" rx="2.5" fill="#334155" />`);
    }
  } else if (outlineW > 0 && layer.cells[0]) {
    const rect = computeFrameCellRect(layer, layer.cells[0]);
    const shapeXml = buildSvgCellShapeNode(rect, layer.cells[0].shape, cornerRadius);
    parts.push(
      shapeXml.replace('/>', ` fill="none" stroke="${outlinePaint}" stroke-width="${outlineW * 2}" stroke-linejoin="round" />`)
    );
  }

  layer.cells.forEach((cell, idx) => {
    const rect = computeFrameCellRect(layer, cell);
    const clipId = `frame-cell-${prefix}-${idx}`;
    const shapeXml = buildSvgCellShapeNode(rect, cell.shape, cornerRadius);
    defs.push(`<clipPath id="${clipId}">${shapeXml}</clipPath>`);

    if (cell.srcDataUrl) {
      const zoom = Math.max(1, cell.zoom ?? 1);
      const imgW = rect.w * zoom;
      const imgH = rect.h * zoom;
      const imgX = rect.x + (rect.w - imgW) / 2 + (cell.offsetX ?? 0) * rect.w;
      const imgY = rect.y + (rect.h - imgH) / 2 + (cell.offsetY ?? 0) * rect.h;
      parts.push(
        `<g clip-path="url(#${clipId})"><image x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice" href="${escapeXml(cell.srcDataUrl)}" /></g>`
      );
    } else {
      parts.push(
        `<g clip-path="url(#${clipId})"><rect x="${rect.x}" y="${rect.y}" width="${rect.w}" height="${rect.h}" fill="#DBEAFE" /><circle cx="${rect.x + rect.w * 0.72}" cy="${rect.y + rect.h * 0.28}" r="${Math.max(6, Math.min(rect.w, rect.h) * 0.11)}" fill="#FFFFFF" /></g>`
      );
    }
  });

  return parts.join('\n');
}

function chartToSvgNode(layer: ChartLayer, defs: string[], prefix: string): string {
  const { width: w, height: h, items, chartKind, title, showLabels, showValues, showGrid, textColor, fontFamily, backgroundColor, outline } = layer;
  const parts: string[] = [];
  const outlineW = Math.max(0, outline?.width ?? 0);

  if (outlineW > 0) {
    const outlinePaint = resolveSvgPaint(outline?.color || '#FFFFFF', defs, `ch-out-${prefix}`, w, h);
    parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="16" fill="none" stroke="${outlinePaint}" stroke-width="${outlineW * 2}" />`);
  }
  if (!isTransparentPaint(backgroundColor)) {
    const bgPaint = resolveSvgPaint(backgroundColor, defs, `ch-bg-${prefix}`, w, h);
    parts.push(`<rect x="0" y="0" width="${w}" height="${h}" rx="16" fill="${bgPaint}" />`);
  }

  const padX = Math.max(18, w * 0.065);
  const titleH = title.trim() ? Math.max(28, h * 0.14) : 12;
  if (title.trim()) {
    const tSize = Math.max(13, Math.round(Math.min(w, h) * 0.068));
    parts.push(`<text x="${padX}" y="${titleH * 0.68}" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${tSize}" font-weight="700" fill="${escapeXml(textColor)}">${escapeXml(title)}</text>`);
  }
  if (items.length === 0) return parts.join('\n');

  if (chartKind === 'donut') {
    const total = Math.max(1, items.reduce((a, b) => a + Math.max(0, b.value), 0));
    const hasLegend = showLabels || showValues;
    const availH = h - titleH - 16;
    const availW = hasLegend ? w * 0.56 : w - padX * 2;
    const radius = Math.max(24, Math.min(availW, availH) * 0.44);
    const innerR = radius * 0.56;
    const cx = hasLegend ? padX + availW / 2 : w / 2;
    const cy = titleH + availH / 2;

    let angle = -Math.PI / 2;
    items.forEach((item) => {
      const val = Math.max(0, item.value);
      const slice = (val / total) * Math.PI * 2;
      if (slice <= 0.001) return;
      const a2 = angle + Math.min(slice, Math.PI * 1.999);
      const largeArc = slice > Math.PI ? 1 : 0;
      const x1 = cx + Math.cos(angle) * radius;
      const y1 = cy + Math.sin(angle) * radius;
      const x2 = cx + Math.cos(a2) * radius;
      const y2 = cy + Math.sin(a2) * radius;
      const ix2 = cx + Math.cos(a2) * innerR;
      const iy2 = cy + Math.sin(a2) * innerR;
      const ix1 = cx + Math.cos(angle) * innerR;
      const iy1 = cy + Math.sin(angle) * innerR;
      const strokeCol = !isTransparentPaint(backgroundColor)
        ? paintFillFallbackColor(backgroundColor, '#FFFFFF')
        : '#FFFFFF';
      const stroke = items.length > 1 ? `stroke="${escapeXml(strokeCol)}" stroke-width="2"` : '';
      parts.push(`<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${ix2.toFixed(1)} ${iy2.toFixed(1)} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix1.toFixed(1)} ${iy1.toFixed(1)} Z" fill="${escapeXml(item.color)}" ${stroke} />`);
      angle += slice;
    });

    if (showValues) {
      parts.push(`<text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${Math.max(12, Math.round(radius * 0.34))}" font-weight="700" fill="${escapeXml(textColor)}">${Math.round(total * 10) / 10}</text>`);
    }
    if (hasLegend) {
      const lx = padX + availW + 8;
      const fSize = Math.max(10, Math.min(14, Math.round(availH / Math.max(6, items.length * 2.2))));
      const rowH = Math.min(28, Math.max(fSize * 1.65, availH / Math.max(1, items.length)));
      const startY = cy - (items.length * rowH) / 2 + rowH / 2;
      items.forEach((item, idx) => {
        const ry = startY + idx * rowH;
        parts.push(`<rect x="${lx}" y="${ry - 5}" width="10" height="10" rx="3" fill="${escapeXml(item.color)}" />`);
        const label = [showLabels ? item.label : '', showValues ? String(item.value) : ''].filter(Boolean).join(' · ');
        parts.push(`<text x="${lx + 16}" y="${ry}" dominant-baseline="central" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fSize}" font-weight="600" fill="${escapeXml(textColor)}">${escapeXml(label)}</text>`);
      });
    }
    return parts.join('\n');
  }

  const labelH = showLabels ? 26 : 12;
  const topPad = titleH + (showValues ? 22 : 10);
  const plotX = padX;
  const plotY = topPad;
  const plotW = Math.max(40, w - padX * 2);
  const plotH = Math.max(40, h - topPad - labelH);
  const maxVal = Math.max(1, ...items.map((it) => Math.max(0, it.value)));
  const fSize = Math.max(10, Math.min(13, Math.round(w * 0.032)));

  if (showGrid) {
    for (let g = 0; g <= 4; g++) {
      const gy = plotY + (plotH * g) / 4;
      parts.push(`<line x1="${plotX}" y1="${gy}" x2="${plotX + plotW}" y2="${gy}" stroke="rgba(148,163,184,0.32)" stroke-width="1" />`);
    }
  }

  if (chartKind === 'bar') {
    const slotW = plotW / items.length;
    const barW = Math.max(10, Math.min(54, slotW * 0.58));
    items.forEach((item, idx) => {
      const bh = Math.max(2, (Math.max(0, item.value) / maxVal) * plotH);
      const bx = plotX + slotW * idx + (slotW - barW) / 2;
      const by = plotY + plotH - bh;
      parts.push(`<rect x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="${Math.min(6, barW / 2)}" fill="${escapeXml(item.color)}" />`);
      if (showValues) {
        parts.push(`<text x="${bx + barW / 2}" y="${by - 5}" text-anchor="middle" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fSize}" font-weight="700" fill="${escapeXml(textColor)}">${item.value}</text>`);
      }
      if (showLabels) {
        parts.push(`<text x="${bx + barW / 2}" y="${plotY + plotH + 16}" text-anchor="middle" opacity="0.82" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fSize}" font-weight="600" fill="${escapeXml(textColor)}">${escapeXml(item.label)}</text>`);
      }
    });
  } else {
    const pts = items.map((item, idx) => {
      const t = items.length === 1 ? 0.5 : idx / (items.length - 1);
      return {
        x: plotX + 12 + t * Math.max(1, plotW - 24),
        y: plotY + plotH - (Math.max(0, item.value) / maxVal) * plotH,
        item,
      };
    });
    const primary = items[0]?.color || '#2563EB';
    if (pts.length > 1) {
      parts.push(`<polyline fill="none" stroke="${escapeXml(primary)}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" />`);
    }
    pts.forEach((p) => {
      parts.push(`<circle cx="${p.x}" cy="${p.y}" r="5.5" fill="${escapeXml(p.item.color)}" stroke="#FFFFFF" stroke-width="2.5" />`);
      if (showValues) {
        parts.push(`<text x="${p.x}" y="${p.y - 9}" text-anchor="middle" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fSize}" font-weight="700" fill="${escapeXml(textColor)}">${p.item.value}</text>`);
      }
      if (showLabels) {
        parts.push(`<text x="${p.x}" y="${plotY + plotH + 16}" text-anchor="middle" opacity="0.82" font-family="${escapeXml(fontFamily)}, sans-serif" font-size="${fSize}" font-weight="600" fill="${escapeXml(textColor)}">${escapeXml(p.item.label)}</text>`);
      }
    });
  }

  return parts.join('\n');
}

function brushLayerToSvgImage(layer: BrushLayer): string {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(layer.width));
  off.height = Math.max(1, Math.round(layer.height));
  const ctx = off.getContext('2d');
  if (ctx) {
    for (const s of layer.strokes) renderBrushStroke(ctx, s);
  }
  const pngUrl = off.toDataURL('image/png');
  return `<image x="0" y="0" width="${layer.width}" height="${layer.height}" href="${pngUrl}" />`;
}

function layerToSvgNode(
  layer: LayerItem,
  prefix: string,
  measureCtx: CanvasRenderingContext2D,
  defs: string[],
  numericIdx: number
): string {
  if (!layer.visible || layer.opacity <= 0) return '';
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const transforms = [`translate(${cx} ${cy})`];
  if (layer.rotation !== 0) transforms.push(`rotate(${layer.rotation})`);
  if (layer.flipX || layer.flipY) transforms.push(`scale(${layer.flipX ? -1 : 1} ${layer.flipY ? -1 : 1})`);
  transforms.push(`translate(${-layer.width / 2} ${-layer.height / 2})`);

  const maskStr = buildSvgMaskDef(`mask-${prefix}`, layer);
  let clipAttr = '';
  if (maskStr) {
    defs.push(maskStr);
    clipAttr = `clip-path="url(#mask-${prefix})"`;
  }

  // Optional SVG drop shadow & sticker outline filters
  const filterChain: string[] = [];
  const outlineW = Math.max(0, layer.outline?.width ?? 0);
  if (outlineW > 0 && (layer.type === 'image' || layer.type === 'svg')) {
    const outId = `outline-${prefix}`;
    const outFallback = paintFillFallbackColor(layer.outline?.color, '#FFFFFF');
    defs.push(
      `<filter id="${outId}" x="-25%" y="-25%" width="150%" height="150%"><feMorphology in="SourceAlpha" result="DILATED" operator="dilate" radius="${outlineW}" /><feFlood flood-color="${escapeXml(outFallback)}" result="OUTLINE_COLOR" /><feComposite in="OUTLINE_COLOR" in2="DILATED" operator="in" result="OUTLINE" /><feMerge><feMergeNode in="OUTLINE" /><feMergeNode in="SourceGraphic" /></feMerge></filter>`
    );
    filterChain.push(`url(#${outId})`);
  }
  if (layer.dropShadow?.enabled) {
    const dsId = `shadow-${prefix}`;
    const ds = layer.dropShadow;
    defs.push(
      `<filter id="${dsId}" x="-35%" y="-35%" width="170%" height="170%"><feDropShadow dx="${ds.offsetX}" dy="${ds.offsetY}" stdDeviation="${(ds.blur / 2).toFixed(1)}" flood-color="${escapeXml(ds.color)}" /></filter>`
    );
    filterChain.push(`url(#${dsId})`);
  }

  const blendCss = layer.blendMode === 'source-over' ? 'normal' : layer.blendMode;
  let inner = '';

  if (layer.type === 'shape') {
    const paint = resolveSvgPaint(layer.fill, defs, `fill-${prefix}`, layer.width, layer.height);
    inner = shapeToSvgNode(layer, paint, defs, prefix);
  } else if (layer.type === 'text') {
    const paint = resolveSvgPaint(layer.fill, defs, `fill-${prefix}`, layer.width, layer.height);
    inner = textToSvgNodes(layer, paint, measureCtx, defs, numericIdx);
  } else if (layer.type === 'image') {
    const imgLayer = layer as ImageLayer;
    inner = `<image x="0" y="0" width="${imgLayer.width}" height="${imgLayer.height}" preserveAspectRatio="none" href="${escapeXml(imgLayer.srcDataUrl)}" />`;
  } else if (layer.type === 'svg') {
    const svgLayer = layer as SvgAssetLayer;
    const cleaned = svgLayer.svgMarkup
      .replace(/<\?xml[^>]*\?>/gi, '')
      .replace(/<svg\b([^>]*)>/i, (_, attrs) => {
        const filtered = attrs
          .replace(/\b(x|y|width|height)=["'][^"']*["']/gi, '')
          .trim();
        return `<svg x="0" y="0" width="${svgLayer.width}" height="${svgLayer.height}" ${filtered}>`;
      });
    inner = cleaned;
  } else if (layer.type === 'brush') {
    inner = brushLayerToSvgImage(layer);
  } else if (layer.type === 'raster') {
    inner = `<image x="0" y="0" width="${layer.width}" height="${layer.height}" preserveAspectRatio="none" href="${escapeXml(layer.srcDataUrl)}" />`;
  } else if (layer.type === 'adjustment') {
    return '';
  } else if (layer.type === 'frame') {
    inner = frameToSvgNode(layer as FrameLayer, prefix, defs);
  } else if (layer.type === 'chart') {
    inner = chartToSvgNode(layer as ChartLayer, defs, prefix);
  } else if (layer.type === 'group') {
    const groupLayer = layer as GroupLayer;
    inner = groupLayer.children
      .map((child, childIdx) =>
        layerToSvgNode(child, `${prefix}-${childIdx}`, measureCtx, defs, numericIdx * 100 + childIdx + 1)
      )
      .filter(Boolean)
      .join('\n  ');
  }

  const contentNode = clipAttr ? `<g ${clipAttr}>${inner}</g>` : inner;
  const filterAttr = filterChain.length > 0 ? `filter="${filterChain.join(' ')}"` : '';
  return `<g transform="${transforms.join(' ')}" opacity="${layer.opacity}" style="mix-blend-mode: ${blendCss}" ${filterAttr}>${contentNode}</g>`;
}

export function compileDocumentToSvgString(doc: DesignDocument): string {
  const defs: string[] = [];
  const body: string[] = [];
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d')!;

  if (!doc.transparentBackground) {
    const bgPaint = resolveSvgPaint(doc.background, defs, 'bg-grad');
    body.push(`<rect x="0" y="0" width="${doc.width}" height="${doc.height}" fill="${bgPaint}" />`);
  }

  doc.layers.forEach((layer, idx) => {
    const node = layerToSvgNode(layer, `${idx}`, measureCtx, defs, idx);
    if (node) body.push(node);
  });

  const metaXml = buildSvgMetadataXml(doc);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">
  ${metaXml}
  <defs>${defs.join('\n')}</defs>
  ${body.join('\n  ')}
</svg>`;
}

function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  docWidth: number,
  docHeight: number,
  bleed: number
): void {
  const markLen = Math.min(20, bleed * 0.65);
  const gap = 4;
  ctx.save();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1;

  // Top-left
  ctx.beginPath();
  ctx.moveTo(bleed, bleed - gap);
  ctx.lineTo(bleed, bleed - gap - markLen);
  ctx.moveTo(bleed - gap, bleed);
  ctx.lineTo(bleed - gap - markLen, bleed);

  // Top-right
  ctx.moveTo(bleed + docWidth, bleed - gap);
  ctx.lineTo(bleed + docWidth, bleed - gap - markLen);
  ctx.moveTo(bleed + docWidth + gap, bleed);
  ctx.lineTo(bleed + docWidth + gap + markLen, bleed);

  // Bottom-left
  ctx.moveTo(bleed, bleed + docHeight + gap);
  ctx.lineTo(bleed, bleed + docHeight + gap + markLen);
  ctx.moveTo(bleed - gap, bleed + docHeight);
  ctx.lineTo(bleed - gap - markLen, bleed + docHeight);

  // Bottom-right
  ctx.moveTo(bleed + docWidth, bleed + docHeight + gap);
  ctx.lineTo(bleed + docWidth, bleed + docHeight + gap + markLen);
  ctx.moveTo(bleed + docWidth + gap, bleed + docHeight);
  ctx.lineTo(bleed + docWidth + gap + markLen, bleed + docHeight);

  ctx.stroke();
  ctx.restore();
}

export function renderDocumentToExportCanvas(
  doc: DesignDocument,
  scale: number,
  opaqueFallbackWhite: boolean,
  includeBleedAndCropMarks: boolean
): HTMLCanvasElement {
  const bleed = includeBleedAndCropMarks ? PRINT_BLEED_PX : 0;
  const fullW = doc.width + bleed * 2;
  const fullH = doc.height + bleed * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(fullW * scale));
  canvas.height = Math.max(1, Math.round(fullH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(scale, scale);

  if (opaqueFallbackWhite || includeBleedAndCropMarks) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, fullW, fullH);
  }

  if (bleed > 0 && !doc.transparentBackground) {
    ctx.save();
    ctx.fillStyle = createCanvasFillStyle(ctx, doc.background, 0, 0, fullW, fullH);
    ctx.fillRect(0, 0, fullW, fullH);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(bleed, bleed);
  if (!doc.transparentBackground) {
    ctx.save();
    ctx.fillStyle = createCanvasFillStyle(ctx, doc.background, 0, 0, doc.width, doc.height);
    ctx.fillRect(0, 0, doc.width, doc.height);
    ctx.restore();
  } else if (opaqueFallbackWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, doc.width, doc.height);
  }

  // Render document content translated inside trim box
  const innerCanvas = document.createElement('canvas');
  innerCanvas.width = Math.max(1, Math.round(doc.width * scale));
  innerCanvas.height = Math.max(1, Math.round(doc.height * scale));
  const ictx = innerCanvas.getContext('2d');
  if (ictx) {
    ictx.scale(scale, scale);
    renderDocumentToCanvas(ictx, doc);
    ctx.drawImage(innerCanvas, 0, 0, doc.width, doc.height);
  }
  ctx.restore();

  if (bleed > 0) {
    // Clean white outer trim frame for crop marks
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, fullW, bleed * 0.55);
    ctx.fillRect(0, fullH - bleed * 0.55, fullW, bleed * 0.55);
    ctx.fillRect(0, 0, bleed * 0.55, fullH);
    ctx.fillRect(fullW - bleed * 0.55, 0, bleed * 0.55, fullH);
    ctx.restore();
    drawCropMarks(ctx, doc.width, doc.height, bleed);
  }

  return canvas;
}

interface PdfPagePayload {
  pxWidth: number;
  pxHeight: number;
  jpegBytes: Uint8Array;
}

function buildMultiPagePdfBlob(pages: PdfPagePayload[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 free entry
  let byteLength = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const pageKids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

  // 1: Catalog
  offsets.push(byteLength);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages root
  offsets.push(byteLength);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageKids}] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((p, idx) => {
    const pageObjId = 3 + idx * 3;
    const imgObjId = 4 + idx * 3;
    const contentObjId = 5 + idx * 3;

    const ptW = +(p.pxWidth * 0.75).toFixed(2);
    const ptH = +(p.pxHeight * 0.75).toFixed(2);
    const contentStream = `q\n${ptW} 0 0 ${ptH} 0 0 cm\n/Im0 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    // Page object
    offsets.push(byteLength);
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ptW} ${ptH}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    // JPEG Image XObject
    offsets.push(byteLength);
    pushStr(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pxWidth} /Height ${p.pxHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');

    // Content stream
    offsets.push(byteLength);
    pushStr(`${contentObjId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream\nendobj\n');
  });

  const xrefOffset = byteLength;
  const totalObjs = offsets.length;
  pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map(
    (c) => c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength) as ArrayBuffer
  );
  return new Blob(blobParts, { type: 'application/pdf' });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export async function exportDesignDocument(
  doc: DesignDocument,
  format: ExportFormat,
  options: {
    scale: number;
    quality: number;
    transparent: boolean;
    includeBleedAndCropMarks?: boolean;
  }
): Promise<{ blob: Blob; filename: string; mime: string }> {
  const safeBase =
    doc.title
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-|-$/g, '') || 'lumacanvas-design';

  if (format === 'json') {
    const json = JSON.stringify(doc, null, 2);
    return {
      blob: new Blob([json], { type: 'application/json' }),
      filename: `${safeBase}.lumacanvas.json`,
      mime: 'application/json',
    };
  }

  await document.fonts.ready;

  if (format === 'pdf') {
    const activeIdx = doc.activePageIndex ?? 0;
    const pageDocs: DesignDocument[] =
      doc.pages && doc.pages.length > 0
        ? doc.pages.map((p, idx) =>
            idx === activeIdx
              ? { ...doc, transparentBackground: false }
              : {
                  ...doc,
                  background: p.background,
                  transparentBackground: false,
                  layers: p.layers,
                }
          )
        : [{ ...doc, transparentBackground: false }];

    await Promise.all(pageDocs.map((pDoc) => ensureAllDocumentImagesLoaded(pDoc)));

    const pdfScale = Math.max(1, Math.min(2, options.scale || 1));
    const payloads: PdfPagePayload[] = pageDocs.map((pDoc) => {
      const canvas = renderDocumentToExportCanvas(
        pDoc,
        pdfScale,
        true,
        Boolean(options.includeBleedAndCropMarks)
      );
      const jpegUrl = canvas.toDataURL('image/jpeg', Math.max(0.75, options.quality || 0.92));
      return {
        pxWidth: canvas.width,
        pxHeight: canvas.height,
        jpegBytes: dataUrlToUint8Array(jpegUrl),
      };
    });

    return {
      blob: buildMultiPagePdfBlob(payloads),
      filename: `${safeBase}.pdf`,
      mime: 'application/pdf',
    };
  }

  await ensureAllDocumentImagesLoaded(doc);

  const exportDoc: DesignDocument = {
    ...doc,
    transparentBackground: format === 'jpeg' ? false : options.transparent,
  };

  if (format === 'svg') {
    const svg = compileDocumentToSvgString(exportDoc);
    return {
      blob: new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      filename: `${safeBase}.svg`,
      mime: 'image/svg+xml',
    };
  }

  const scale = Math.max(1, Math.min(3, options.scale));
  const canvas = renderDocumentToExportCanvas(
    exportDoc,
    scale,
    format === 'jpeg',
    Boolean(options.includeBleedAndCropMarks)
  );

  const mime =
    format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  const ext = format === 'jpeg' ? 'jpg' : format;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode image'));
      },
      mime,
      format === 'png' ? undefined : options.quality
    );
  });

  return {
    blob,
    filename: `${safeBase}.${ext}`,
    mime,
  };
}
