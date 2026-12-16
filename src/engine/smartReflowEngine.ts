import { measureTextLayerHeight } from './canvasRenderer';
import { scaleLayerChildren } from './groupUtils';
import {
  BrushLayer,
  CanvasGuide,
  DesignDocument,
  DesignPage,
  GroupLayer,
  LayerItem,
  TextLayer,
} from '../types/studio';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function reflowLayerItem(
  layer: LayerItem,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number
): LayerItem {
  const sx = newW / Math.max(1, oldW);
  const sy = newH / Math.max(1, oldH);
  const uniform = Math.sqrt(sx * sy);
  const boundedUniform = clamp(uniform, 0.42, 2.35);

  const coverW = layer.width / Math.max(1, oldW);
  const coverH = layer.height / Math.max(1, oldH);

  // 1. Full-bleed backdrops (rects, photos, textures covering nearly the whole artboard)
  if (coverW >= 0.86 && coverH >= 0.86) {
    const nx = Math.round(layer.x * sx);
    const ny = Math.round(layer.y * sy);
    const nw = Math.max(24, Math.round(layer.width * sx));
    const nh = Math.max(24, Math.round(layer.height * sy));
    if (layer.type === 'group') {
      return {
        ...layer,
        x: nx,
        y: ny,
        width: nw,
        height: nh,
        children: scaleLayerChildren(layer.children, sx, sy),
      };
    }
    return { ...layer, x: nx, y: ny, width: nw, height: nh };
  }

  // 2. Full-width header / footer / divider banners or stripes
  if (coverW >= 0.86 && coverH < 0.4) {
    const nw = Math.max(24, Math.round(layer.width * sx));
    const nh = Math.max(8, Math.round(layer.height * clamp(sy, 0.6, 1.5)));
    const nx = Math.round(layer.x * sx);
    const pinnedBottom = layer.y + layer.height >= oldH * 0.86;
    const ny = pinnedBottom
      ? Math.round(newH - (oldH - (layer.y + layer.height)) * sy - nh)
      : Math.round(layer.y * sy);
    if (layer.type === 'text') {
      const updatedText: TextLayer = {
        ...layer,
        x: nx,
        y: ny,
        width: nw,
        fontSize: Math.max(10, Math.round(layer.fontSize * clamp(boundedUniform, 0.6, 1.6))),
      };
      return { ...updatedText, height: Math.max(24, measureTextLayerHeight(updatedText)) };
    }
    return { ...layer, x: nx, y: ny, width: nw, height: nh };
  }

  // 3. Full-height side rails / columns
  if (coverH >= 0.86 && coverW < 0.4) {
    const nw = Math.max(8, Math.round(layer.width * clamp(sx, 0.6, 1.5)));
    const nh = Math.max(24, Math.round(layer.height * sy));
    const pinnedRight = layer.x + layer.width >= oldW * 0.86;
    const nx = pinnedRight
      ? Math.round(newW - (oldW - (layer.x + layer.width)) * sx - nw)
      : Math.round(layer.x * sx);
    const ny = Math.round(layer.y * sy);
    return { ...layer, x: nx, y: ny, width: nw, height: nh };
  }

  // Determine proportional center & edge pinning
  const origCx = layer.x + layer.width / 2;
  const origCy = layer.y + layer.height / 2;
  const leftMargin = layer.x;
  const rightMargin = oldW - (layer.x + layer.width);
  const topMargin = layer.y;
  const bottomMargin = oldH - (layer.y + layer.height);

  const isSmallOrMedium = coverW <= 0.45 && coverH <= 0.45;
  const nearLeft = isSmallOrMedium && leftMargin >= -10 && leftMargin <= oldW * 0.14 && leftMargin < rightMargin * 0.6;
  const nearRight = isSmallOrMedium && rightMargin >= -10 && rightMargin <= oldW * 0.14 && rightMargin < leftMargin * 0.6;
  const nearTop = isSmallOrMedium && topMargin >= -10 && topMargin <= oldH * 0.14 && topMargin < bottomMargin * 0.6;
  const nearBottom = isSmallOrMedium && bottomMargin >= -10 && bottomMargin <= oldH * 0.14 && bottomMargin < topMargin * 0.6;

  // 4. Text layers: preserve legibility, wrap cleanly inside target width, tighten height
  if (layer.type === 'text') {
    const textScale = clamp(uniform, 0.55, 1.75);
    const widthFactor = clamp(sx, 0.58, 1.65);
    const targetW = clamp(Math.round(layer.width * widthFactor), 80, Math.max(120, newW - 48));
    const targetFontSize = Math.max(10, Math.round(layer.fontSize * textScale));

    let nx: number;
    if (nearLeft) nx = Math.round(leftMargin * clamp(sx, 0.7, 1.3));
    else if (nearRight) nx = Math.round(newW - targetW - rightMargin * clamp(sx, 0.7, 1.3));
    else nx = Math.round((origCx / Math.max(1, oldW)) * newW - targetW / 2);

    const draft: TextLayer = {
      ...layer,
      x: clamp(nx, 16, Math.max(16, newW - targetW - 16)),
      y: layer.y,
      width: targetW,
      fontSize: targetFontSize,
      strokeWidth: Math.round(layer.strokeWidth * textScale * 10) / 10,
      backgroundPadding: Math.max(4, Math.round(layer.backgroundPadding * textScale)),
    };
    const nextH =
      (draft.curveAngle ?? 0) !== 0
        ? Math.max(40, Math.round(layer.height * textScale))
        : Math.max(24, measureTextLayerHeight(draft));

    let ny: number;
    if (nearTop) ny = Math.round(topMargin * clamp(sy, 0.7, 1.3));
    else if (nearBottom) ny = Math.round(newH - nextH - bottomMargin * clamp(sy, 0.7, 1.3));
    else ny = Math.round((origCy / Math.max(1, oldH)) * newH - nextH / 2);

    return {
      ...draft,
      y: clamp(ny, -nextH * 0.25, newH - Math.min(24, nextH * 0.5)),
      height: nextH,
    };
  }

  // 5. Brush layers: scale strokes proportionally inside reflowed bounding box
  if (layer.type === 'brush') {
    const brushLayer = layer as BrushLayer;
    const nw = Math.max(24, Math.round(brushLayer.width * boundedUniform));
    const nh = Math.max(24, Math.round(brushLayer.height * boundedUniform));
    const nx = Math.round((origCx / Math.max(1, oldW)) * newW - nw / 2);
    const ny = Math.round((origCy / Math.max(1, oldH)) * newH - nh / 2);
    return {
      ...brushLayer,
      x: nx,
      y: ny,
      width: nw,
      height: nh,
      strokes: brushLayer.strokes.map((st) => ({
        ...st,
        size: Math.max(1, Math.round(st.size * boundedUniform)),
        points: st.points.map((pt) => ({
          x: pt.x * boundedUniform,
          y: pt.y * boundedUniform,
        })),
      })),
    };
  }

  // 6. Standard Shapes, Images, SVGs, Frames, Charts & Groups
  const isFreeRectShape =
    layer.type === 'shape' &&
    (layer.shapeKind === 'rect' || layer.shapeKind === 'line' || layer.shapeKind === 'badge') &&
    Math.abs(layer.width - layer.height) > Math.max(layer.width, layer.height) * 0.25;

  const nw = Math.max(16, Math.round(layer.width * (isFreeRectShape ? clamp(sx, 0.45, 2.2) : boundedUniform)));
  const nh = Math.max(8, Math.round(layer.height * (isFreeRectShape ? clamp(sy, 0.45, 2.2) : boundedUniform)));

  let nx: number;
  if (nearLeft) nx = Math.round(leftMargin * clamp(sx, 0.7, 1.3));
  else if (nearRight) nx = Math.round(newW - nw - rightMargin * clamp(sx, 0.7, 1.3));
  else nx = Math.round((origCx / Math.max(1, oldW)) * newW - nw / 2);

  let ny: number;
  if (nearTop) ny = Math.round(topMargin * clamp(sy, 0.7, 1.3));
  else if (nearBottom) ny = Math.round(newH - nh - bottomMargin * clamp(sy, 0.7, 1.3));
  else ny = Math.round((origCy / Math.max(1, oldH)) * newH - nh / 2);

  if (layer.type === 'group') {
    const grp = layer as GroupLayer;
    return {
      ...grp,
      x: nx,
      y: ny,
      width: nw,
      height: nh,
      children: scaleLayerChildren(
        grp.children,
        nw / Math.max(1, grp.width),
        nh / Math.max(1, grp.height)
      ),
    };
  }

  const nextLayer: LayerItem = { ...layer, x: nx, y: ny, width: nw, height: nh };
  if (nextLayer.type === 'image') {
    nextLayer.cornerRadius = Math.round(nextLayer.cornerRadius * boundedUniform);
  } else if (nextLayer.type === 'shape') {
    nextLayer.cornerRadius = Math.round(nextLayer.cornerRadius * boundedUniform);
    nextLayer.strokeWidth = Math.round(nextLayer.strokeWidth * boundedUniform * 10) / 10;
  } else if (nextLayer.type === 'frame') {
    nextLayer.cornerRadius = Math.round(nextLayer.cornerRadius * boundedUniform);
    nextLayer.gap = Math.round(nextLayer.gap * boundedUniform);
  }
  return nextLayer;
}

function reflowGuides(
  guides: CanvasGuide[] | undefined,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number
): CanvasGuide[] | undefined {
  if (!guides || guides.length === 0) return guides;
  const sx = newW / Math.max(1, oldW);
  const sy = newH / Math.max(1, oldH);
  return guides.map((g) => ({
    ...g,
    pos: Math.round(g.axis === 'x' ? g.pos * sx : g.pos * sy),
  }));
}

export function smartReflowDocument(
  doc: DesignDocument,
  targetWidth: number,
  targetHeight: number,
  smartReflow: boolean
): DesignDocument {
  const newW = Math.max(120, Math.min(4096, Math.round(targetWidth)));
  const newH = Math.max(120, Math.min(4096, Math.round(targetHeight)));
  const oldW = doc.width;
  const oldH = doc.height;

  if (!smartReflow || (newW === oldW && newH === oldH)) {
    return {
      ...doc,
      width: newW,
      height: newH,
      updatedAt: Date.now(),
    };
  }

  const nextLayers = doc.layers.map((l) => reflowLayerItem(l, oldW, oldH, newW, newH));
  const nextGuides = reflowGuides(doc.guides, oldW, oldH, newW, newH);
  const activeIdx = doc.activePageIndex ?? 0;

  const nextPages: DesignPage[] | undefined = doc.pages?.map((p, idx) =>
    idx === activeIdx
      ? { ...p, layers: nextLayers, guides: nextGuides }
      : {
          ...p,
          layers: p.layers.map((l) => reflowLayerItem(l, oldW, oldH, newW, newH)),
          guides: reflowGuides(p.guides, oldW, oldH, newW, newH),
        }
  );

  return {
    ...doc,
    width: newW,
    height: newH,
    layers: nextLayers,
    guides: nextGuides,
    pages: nextPages,
    updatedAt: Date.now(),
  };
}
