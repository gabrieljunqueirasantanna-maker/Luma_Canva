import { BrushLayer, BrushStroke, GroupLayer, LayerItem } from '../types/studio';

export interface BoundsRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getLayerRotatedBounds(layer: LayerItem): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const cx = layer.x + layer.width / 2;
  const cy = layer.y + layer.height / 2;
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = layer.width / 2;
  const hh = layer.height / 2;

  const corners = [
    { dx: -hw, dy: -hh },
    { dx: hw, dy: -hh },
    { dx: hw, dy: hh },
    { dx: -hw, dy: hh },
  ];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    const px = cx + c.dx * cos - c.dy * sin;
    const py = cy + c.dx * sin + c.dy * cos;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }

  return { minX, minY, maxX, maxY };
}

export function getMultiLayerBounds(layers: LayerItem[]): BoundsRect {
  if (layers.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const layer of layers) {
    const b = getLayerRotatedBounds(layer);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(1, Math.round(maxX - minX)),
    height: Math.max(1, Math.round(maxY - minY)),
  };
}

export function cloneLayerWithFreshIds(layer: LayerItem, offset = 0): LayerItem {
  const cloned = JSON.parse(JSON.stringify(layer)) as LayerItem;
  const assignIds = (item: LayerItem, isRoot: boolean): LayerItem => {
    item.id = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (isRoot && offset !== 0) {
      item.x += offset;
      item.y += offset;
    }
    if (item.type === 'group') {
      item.children = item.children.map((ch) => assignIds(ch, false));
    }
    return item;
  };
  return assignIds(cloned, true);
}

export function scaleLayerChildren(
  origChildren: LayerItem[],
  scaleX: number,
  scaleY: number
): LayerItem[] {
  const avgScale = (scaleX + scaleY) / 2;
  return origChildren.map((child) => {
    const next: LayerItem = {
      ...child,
      x: child.x * scaleX,
      y: child.y * scaleY,
      width: Math.max(4, child.width * scaleX),
      height: Math.max(4, child.height * scaleY),
    };
    if (next.type === 'text') {
      next.fontSize = Math.max(6, Math.round(next.fontSize * avgScale));
      next.strokeWidth = Math.max(0, next.strokeWidth * avgScale);
      next.backgroundPadding = Math.max(0, Math.round(next.backgroundPadding * avgScale));
    } else if (next.type === 'shape') {
      next.strokeWidth = Math.max(0, next.strokeWidth * avgScale);
      next.cornerRadius = Math.max(0, Math.round(next.cornerRadius * avgScale));
    } else if (next.type === 'image') {
      next.cornerRadius = Math.max(0, Math.round(next.cornerRadius * avgScale));
    } else if (next.type === 'frame') {
      next.cornerRadius = Math.max(0, Math.round(next.cornerRadius * avgScale));
      next.gap = Math.max(0, Math.round(next.gap * avgScale));
    } else if (next.type === 'brush') {
      next.strokes = next.strokes.map((st) => ({
        ...st,
        size: Math.max(1, Math.round(st.size * avgScale * 10) / 10),
        points: st.points.map((pt) => ({
          x: pt.x * scaleX,
          y: pt.y * scaleY,
        })),
      }));
    } else if (next.type === 'group') {
      next.children = scaleLayerChildren(next.children, scaleX, scaleY);
    }
    return next;
  });
}

function getStrokeBoundPadding(stroke: BrushStroke): number {
  let pad = Math.max(3, stroke.size * 0.65);
  if (stroke.brushKind === 'airbrush') {
    pad = Math.max(pad, stroke.size * 1.2);
  } else if (stroke.brushKind === 'neon') {
    pad = Math.max(pad, stroke.size * 1.45);
  } else if (stroke.brushKind === 'charcoal') {
    pad = Math.max(pad, stroke.size * 0.8);
  } else if (stroke.brushKind === 'custom' && stroke.customConfig) {
    const cfg = stroke.customConfig;
    let tipPad = stroke.size * 0.65;
    if (cfg.tipShape === 'airbrush' || cfg.tipShape === 'spray' || cfg.tipShape === 'splatter') {
      tipPad = stroke.size * 1.2;
    } else if (cfg.tipShape === 'glow') {
      tipPad = stroke.size * (0.9 + ((cfg.softness ?? 50) / 100) * 1.1);
    }
    pad = Math.max(pad, tipPad + (cfg.scatter ?? 0));
  }
  return Math.ceil(pad + 4);
}

function getStrokesBounds(strokes: BrushStroke[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const st of strokes) {
    const pad = getStrokeBoundPadding(st);
    for (const pt of st.points) {
      if (pt.x - pad < minX) minX = pt.x - pad;
      if (pt.y - pad < minY) minY = pt.y - pad;
      if (pt.x + pad > maxX) maxX = pt.x + pad;
      if (pt.y + pad > maxY) maxY = pt.y + pad;
    }
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 24, maxY: 24 };
  }
  return {
    minX: Math.floor(minX),
    minY: Math.floor(minY),
    maxX: Math.ceil(maxX),
    maxY: Math.ceil(maxY),
  };
}

export function fitNewBrushLayerToStroke(docStroke: BrushStroke): {
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: BrushStroke;
} {
  const b = getStrokesBounds([docStroke]);
  const x = b.minX;
  const y = b.minY;
  const width = Math.max(24, b.maxX - x);
  const height = Math.max(24, b.maxY - y);
  return {
    x,
    y,
    width,
    height,
    stroke: {
      ...docStroke,
      points: docStroke.points.map((pt) => ({ x: pt.x - x, y: pt.y - y })),
    },
  };
}

export function appendDocStrokeToBrushLayer(
  layer: BrushLayer,
  docStroke: BrushStroke
): BrushLayer {
  if (layer.strokes.length === 0) {
    const fitted = fitNewBrushLayerToStroke(docStroke);
    return {
      ...layer,
      x: fitted.x,
      y: fitted.y,
      width: fitted.width,
      height: fitted.height,
      rotation: 0,
      flipX: false,
      flipY: false,
      strokes: [fitted.stroke],
    };
  }

  const w = layer.width;
  const h = layer.height;
  const cx = layer.x + w / 2;
  const cy = layer.y + h / 2;
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const fx = layer.flipX ? -1 : 1;
  const fy = layer.flipY ? -1 : 1;

  const localStroke: BrushStroke = {
    ...docStroke,
    points: docStroke.points.map((pt) => {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const rx = dx * cos + dy * sin;
      const ry = -dx * sin + dy * cos;
      return {
        x: rx * fx + w / 2,
        y: ry * fy + h / 2,
      };
    }),
  };

  const allStrokes = [...layer.strokes, localStroke];
  const b = getStrokesBounds(allStrokes);
  const shiftX = b.minX;
  const shiftY = b.minY;
  const newW = Math.max(24, b.maxX - shiftX);
  const newH = Math.max(24, b.maxY - shiftY);

  const dlx = shiftX + newW / 2 - w / 2;
  const dly = shiftY + newH / 2 - h / 2;
  const wDx = dlx * fx * cos - dly * fy * sin;
  const wDy = dlx * fx * sin + dly * fy * cos;
  const newCx = cx + wDx;
  const newCy = cy + wDy;

  return {
    ...layer,
    x: Math.round(newCx - newW / 2),
    y: Math.round(newCy - newH / 2),
    width: Math.round(newW),
    height: Math.round(newH),
    strokes: allStrokes.map((st) => ({
      ...st,
      points: st.points.map((pt) => ({ x: pt.x - shiftX, y: pt.y - shiftY })),
    })),
  };
}

export function groupLayersInList(
  allLayers: LayerItem[],
  selectedIds: string[]
): { nextLayers: LayerItem[]; groupId: string } | null {
  const selectedSet = new Set(selectedIds);
  const selectedIndices: number[] = [];
  const selectedLayers: LayerItem[] = [];

  allLayers.forEach((l, idx) => {
    if (selectedSet.has(l.id)) {
      selectedIndices.push(idx);
      selectedLayers.push(l);
    }
  });

  if (selectedLayers.length < 2) return null;

  const bounds = getMultiLayerBounds(selectedLayers);
  const children: LayerItem[] = selectedLayers.map((l) => ({
    ...l,
    x: l.x - bounds.x,
    y: l.y - bounds.y,
  }));

  const groupId = `layer-group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const existingGroupsCount = allLayers.filter((l) => l.type === 'group').length;
  const groupLayer: GroupLayer = {
    id: groupId,
    name: `Group ${existingGroupsCount + 1}`,
    type: 'group',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    blendMode: 'source-over',
    visible: true,
    locked: false,
    mask: 'none',
    children,
  };

  const highestIndex = selectedIndices[selectedIndices.length - 1];
  const nextLayers: LayerItem[] = [];
  for (let i = 0; i < allLayers.length; i++) {
    if (!selectedSet.has(allLayers[i].id)) {
      nextLayers.push(allLayers[i]);
    }
    if (i === highestIndex) {
      nextLayers.push(groupLayer);
    }
  }

  return { nextLayers, groupId };
}

export function ungroupLayerInList(
  allLayers: LayerItem[],
  groupId: string
): { nextLayers: LayerItem[]; childIds: string[] } | null {
  const idx = allLayers.findIndex((l) => l.id === groupId && l.type === 'group');
  if (idx === -1) return null;

  const group = allLayers[idx] as GroupLayer;
  const groupCx = group.x + group.width / 2;
  const groupCy = group.y + group.height / 2;
  const rad = (group.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const oddFlip = group.flipX !== group.flipY;

  const restoredChildren: LayerItem[] = group.children.map((child) => {
    const localCx = child.x + child.width / 2 - group.width / 2;
    const localCy = child.y + child.height / 2 - group.height / 2;
    const fx = group.flipX ? -localCx : localCx;
    const fy = group.flipY ? -localCy : localCy;
    const rx = fx * cos - fy * sin;
    const ry = fx * sin + fy * cos;
    const worldCx = groupCx + rx;
    const worldCy = groupCy + ry;

    const baseRot = oddFlip ? -child.rotation : child.rotation;
    const nextRot = Math.round((((baseRot + group.rotation) % 360) + 360) % 360);

    return {
      ...child,
      x: Math.round(worldCx - child.width / 2),
      y: Math.round(worldCy - child.height / 2),
      rotation: nextRot > 180 ? nextRot - 360 : nextRot,
      flipX: group.flipX ? !child.flipX : child.flipX,
      flipY: group.flipY ? !child.flipY : child.flipY,
      opacity: Math.max(0, Math.min(1, child.opacity * group.opacity)),
    };
  });

  const nextLayers = [
    ...allLayers.slice(0, idx),
    ...restoredChildren,
    ...allLayers.slice(idx + 1),
  ];

  return {
    nextLayers,
    childIds: restoredChildren.map((c) => c.id),
  };
}

export function distributeSelectedLayers(
  layers: LayerItem[],
  axis: 'horizontal' | 'vertical'
): Array<{ id: string; patch: Partial<LayerItem> }> {
  if (layers.length < 3) return [];
  const sorted = [...layers].sort((a, b) =>
    axis === 'horizontal' ? a.x - b.x : a.y - b.y
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (axis === 'horizontal') {
    const minLeft = first.x;
    const maxRight = last.x + last.width;
    const totalW = sorted.reduce((acc, l) => acc + l.width, 0);
    const gap = (maxRight - minLeft - totalW) / (sorted.length - 1);
    let cursor = minLeft;
    return sorted.map((l) => {
      const nextX = Math.round(cursor);
      cursor += l.width + gap;
      return { id: l.id, patch: { x: nextX } };
    });
  }

  const minTop = first.y;
  const maxBottom = last.y + last.height;
  const totalH = sorted.reduce((acc, l) => acc + l.height, 0);
  const gap = (maxBottom - minTop - totalH) / (sorted.length - 1);
  let cursor = minTop;
  return sorted.map((l) => {
    const nextY = Math.round(cursor);
    cursor += l.height + gap;
    return { id: l.id, patch: { y: nextY } };
  });
}

export function tidyUpSelectedLayers(
  layers: LayerItem[]
): Array<{ id: string; patch: Partial<LayerItem> }> {
  if (layers.length < 2) return [];
  const bounds = getMultiLayerBounds(layers);
  const avgH = layers.reduce((acc, l) => acc + l.height, 0) / layers.length;
  const rowTol = Math.max(24, avgH * 0.55);

  const byY = [...layers].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2));
  const rows: LayerItem[][] = [];
  for (const item of byY) {
    const cy = item.y + item.height / 2;
    const lastRow = rows[rows.length - 1];
    if (
      lastRow &&
      Math.abs(
        cy -
          lastRow.reduce((s, r) => s + r.y + r.height / 2, 0) / lastRow.length
      ) <= rowTol
    ) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  // If everything fell into a single row or single column, distribute evenly with aligned centers
  if (rows.length === 1) {
    const row = [...rows[0]].sort((a, b) => a.x - b.x);
    const totalW = row.reduce((s, l) => s + l.width, 0);
    const gap = Math.max(16, (bounds.width - totalW) / Math.max(1, row.length - 1));
    const maxH = Math.max(...row.map((l) => l.height));
    let cursorX = bounds.x;
    return row.map((l) => {
      const nextX = Math.round(cursorX);
      const nextY = Math.round(bounds.y + (maxH - l.height) / 2);
      cursorX += l.width + gap;
      return { id: l.id, patch: { x: nextX, y: nextY } };
    });
  }

  // Multi-row grid Tidy Up
  const rowGap = 24;
  const colGap = 24;
  let cursorY = bounds.y;
  const updates: Array<{ id: string; patch: Partial<LayerItem> }> = [];

  rows.forEach((row) => {
    row.sort((a, b) => a.x - b.x);
    const maxRowH = Math.max(...row.map((l) => l.height));
    let cursorX = bounds.x;
    row.forEach((l) => {
      updates.push({
        id: l.id,
        patch: {
          x: Math.round(cursorX),
          y: Math.round(cursorY + (maxRowH - l.height) / 2),
        },
      });
      cursorX += l.width + colGap;
    });
    cursorY += maxRowH + rowGap;
  });

  return updates;
}

