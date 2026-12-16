import { DesignDocument, LayerItem } from '../types/studio';
import { BoundsRect, getLayerRotatedBounds } from './groupUtils';

export type SnapGridOverlayMode = 'none' | 'thirds' | 'grid4' | 'grid8' | 'safezone';
export type SnapHandleDirection = 'nw' | 'ne' | 'se' | 'sw' | 'n' | 'e' | 's' | 'w';

export interface SnapTargetItem {
  coord: number;
  kind: 'canvas' | 'grid' | 'guide' | 'layer';
  rect?: BoundsRect;
  id?: string;
}

export interface SnapDimTarget {
  value: number;
  label: string;
  refRect?: BoundsRect;
}

export interface SnapLayerRect {
  id: string;
  rect: BoundsRect;
}

export interface SnapContext {
  docWidth: number;
  docHeight: number;
  xTargets: SnapTargetItem[];
  yTargets: SnapTargetItem[];
  wTargets: SnapDimTarget[];
  hTargets: SnapDimTarget[];
  otherRects: SnapLayerRect[];
}

export interface SnapLineFeedback {
  axis: 'x' | 'y';
  coord: number;
  spanStart: number;
  spanEnd: number;
  kind: 'canvas' | 'grid' | 'guide' | 'layer';
  relatedRects: BoundsRect[];
}

export interface SnapDistanceFeedback {
  axis: 'x' | 'y';
  start: number;
  end: number;
  crossPos: number;
  distance: number;
  isEqualSpacing: boolean;
  relatedRects: BoundsRect[];
}

export interface SnapVisualState {
  lines: SnapLineFeedback[];
  distances: SnapDistanceFeedback[];
  targetRects: BoundsRect[];
  matchSize?: {
    label: string;
    refRect?: BoundsRect;
  } | null;
  resizeBox?: BoundsRect | null;
}

export const EMPTY_SNAP_VISUAL_STATE: SnapVisualState = {
  lines: [],
  distances: [],
  targetRects: [],
  matchSize: null,
  resizeBox: null,
};

function getLayerSnapRect(layer: LayerItem): BoundsRect {
  if (Math.abs(layer.rotation % 360) < 0.5) {
    return {
      x: layer.x,
      y: layer.y,
      width: layer.width,
      height: layer.height,
    };
  }
  const rb = getLayerRotatedBounds(layer);
  return {
    x: rb.minX,
    y: rb.minY,
    width: Math.max(1, rb.maxX - rb.minX),
    height: Math.max(1, rb.maxY - rb.minY),
  };
}

export function collectSnapContext(
  doc: DesignDocument,
  excludeIds: Set<string>,
  gridMode: SnapGridOverlayMode
): SnapContext {
  const xTargets: SnapTargetItem[] = [
    { coord: 0, kind: 'canvas' },
    { coord: doc.width / 2, kind: 'canvas' },
    { coord: doc.width, kind: 'canvas' },
  ];
  const yTargets: SnapTargetItem[] = [
    { coord: 0, kind: 'canvas' },
    { coord: doc.height / 2, kind: 'canvas' },
    { coord: doc.height, kind: 'canvas' },
  ];

  if (gridMode === 'thirds') {
    xTargets.push(
      { coord: doc.width / 3, kind: 'grid' },
      { coord: (doc.width * 2) / 3, kind: 'grid' }
    );
    yTargets.push(
      { coord: doc.height / 3, kind: 'grid' },
      { coord: (doc.height * 2) / 3, kind: 'grid' }
    );
  } else if (gridMode === 'grid4') {
    xTargets.push(
      { coord: doc.width * 0.25, kind: 'grid' },
      { coord: doc.width * 0.75, kind: 'grid' }
    );
    yTargets.push(
      { coord: doc.height * 0.25, kind: 'grid' },
      { coord: doc.height * 0.75, kind: 'grid' }
    );
  } else if (gridMode === 'grid8') {
    for (const f of [0.125, 0.25, 0.375, 0.625, 0.75, 0.875]) {
      xTargets.push({ coord: doc.width * f, kind: 'grid' });
      yTargets.push({ coord: doc.height * f, kind: 'grid' });
    }
  } else if (gridMode === 'safezone') {
    xTargets.push(
      { coord: doc.width * 0.08, kind: 'grid' },
      { coord: doc.width * 0.92, kind: 'grid' }
    );
    yTargets.push(
      { coord: doc.height * 0.08, kind: 'grid' },
      { coord: doc.height * 0.92, kind: 'grid' }
    );
  }

  for (const guide of doc.guides ?? []) {
    if (guide.axis === 'x') {
      xTargets.push({ coord: guide.pos, kind: 'guide', id: guide.id });
    } else {
      yTargets.push({ coord: guide.pos, kind: 'guide', id: guide.id });
    }
  }

  const wTargets: SnapDimTarget[] = [
    { value: doc.width, label: `Canvas W (${Math.round(doc.width)}px)` },
    { value: doc.width / 2, label: `Half Canvas W (${Math.round(doc.width / 2)}px)` },
  ];
  const hTargets: SnapDimTarget[] = [
    { value: doc.height, label: `Canvas H (${Math.round(doc.height)}px)` },
    { value: doc.height / 2, label: `Half Canvas H (${Math.round(doc.height / 2)}px)` },
  ];

  const otherRects: SnapLayerRect[] = [];

  for (const other of doc.layers) {
    if (excludeIds.has(other.id) || !other.visible) continue;
    const rect = getLayerSnapRect(other);
    otherRects.push({ id: other.id, rect });

    xTargets.push(
      { coord: rect.x, kind: 'layer', rect, id: other.id },
      { coord: rect.x + rect.width / 2, kind: 'layer', rect, id: other.id },
      { coord: rect.x + rect.width, kind: 'layer', rect, id: other.id }
    );
    yTargets.push(
      { coord: rect.y, kind: 'layer', rect, id: other.id },
      { coord: rect.y + rect.height / 2, kind: 'layer', rect, id: other.id },
      { coord: rect.y + rect.height, kind: 'layer', rect, id: other.id }
    );

    wTargets.push({
      value: other.width,
      label: `Match W: ${Math.round(other.width)}px`,
      refRect: rect,
    });
    hTargets.push({
      value: other.height,
      label: `Match H: ${Math.round(other.height)}px`,
      refRect: rect,
    });
  }

  return {
    docWidth: doc.width,
    docHeight: doc.height,
    xTargets,
    yTargets,
    wTargets,
    hTargets,
    otherRects,
  };
}

function rectsEqual(a: BoundsRect, b: BoundsRect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

function dedupeRects(rects: BoundsRect[]): BoundsRect[] {
  const out: BoundsRect[] = [];
  for (const r of rects) {
    if (!out.some((existing) => rectsEqual(existing, r))) {
      out.push(r);
    }
  }
  return out;
}

function findNearestCoord(
  val: number,
  targets: SnapTargetItem[],
  threshold: number
): SnapTargetItem | null {
  let best: SnapTargetItem | null = null;
  let bestDist = threshold;
  for (const t of targets) {
    const d = Math.abs(val - t.coord);
    if (
      d < bestDist ||
      (best && Math.abs(d - bestDist) < 0.25 && t.kind === 'layer' && best.kind !== 'layer')
    ) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function findNearestDim(
  val: number,
  targets: SnapDimTarget[],
  threshold: number
): SnapDimTarget | null {
  let best: SnapDimTarget | null = null;
  let bestDist = threshold;
  for (const t of targets) {
    const d = Math.abs(val - t.value);
    if (d < bestDist || (best && !best.refRect && t.refRect && Math.abs(d - bestDist) < 1)) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function overlapSpan(aStart: number, aLen: number, bStart: number, bLen: number): number {
  return Math.min(aStart + aLen, bStart + bLen) - Math.max(aStart, bStart);
}

function overlapMidpoint(
  aStart: number,
  aLen: number,
  bStart: number,
  bLen: number,
  fallbackStart: number,
  fallbackLen: number
): number {
  const start = Math.max(aStart, bStart);
  const end = Math.min(aStart + aLen, bStart + bLen);
  if (end > start) {
    return (start + end) / 2;
  }
  return fallbackStart + fallbackLen / 2;
}

function getBandNeighbors(
  axis: 'x' | 'y',
  activeRect: BoundsRect,
  otherRects: SnapLayerRect[]
): BoundsRect[] {
  const filtered = otherRects
    .map((item) => item.rect)
    .filter((r) =>
      axis === 'x'
        ? overlapSpan(activeRect.y, activeRect.height, r.y, r.height) > 1
        : overlapSpan(activeRect.x, activeRect.width, r.x, r.width) > 1
    );

  return filtered.sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y));
}

interface AdjacentPair {
  left: BoundsRect;
  right: BoundsRect;
  gap: number;
}

function getAdjacentPairs(axis: 'x' | 'y', sortedNeighbors: BoundsRect[]): AdjacentPair[] {
  const pairs: AdjacentPair[] = [];
  for (let i = 0; i < sortedNeighbors.length - 1; i++) {
    const left = sortedNeighbors[i];
    const right = sortedNeighbors[i + 1];
    const gap =
      axis === 'x'
        ? right.x - (left.x + left.width)
        : right.y - (left.y + left.height);
    if (gap >= 3) {
      pairs.push({ left, right, gap });
    }
  }
  return pairs;
}

interface EqualSpacingDragCandidate {
  coord: number; // snapped top-left x or y
  dist: number;
  distances: SnapDistanceFeedback[];
}

function findEqualSpacingForDrag(
  axis: 'x' | 'y',
  rawRect: BoundsRect,
  ctx: SnapContext,
  threshold: number
): EqualSpacingDragCandidate | null {
  const neighbors = getBandNeighbors(axis, rawRect, ctx.otherRects);
  if (neighbors.length < 2) return null;

  const rawStart = axis === 'x' ? rawRect.x : rawRect.y;
  const activeSize = axis === 'x' ? rawRect.width : rawRect.height;
  const getStart = (r: BoundsRect) => (axis === 'x' ? r.x : r.y);
  const getSize = (r: BoundsRect) => (axis === 'x' ? r.width : r.height);
  const getEnd = (r: BoundsRect) => getStart(r) + getSize(r);
  const getCrossStart = (r: BoundsRect) => (axis === 'x' ? r.y : r.x);
  const getCrossSize = (r: BoundsRect) => (axis === 'x' ? r.height : r.width);

  let best: EqualSpacingDragCandidate | null = null;

  // 1) Centering between two immediate neighbors: L --(g)-- active --(g)-- R
  for (let i = 0; i < neighbors.length; i++) {
    const left = neighbors[i];
    if (getEnd(left) > rawStart + threshold + 2) continue;

    for (let j = i + 1; j < neighbors.length; j++) {
      const right = neighbors[j];
      if (getStart(right) < rawStart + activeSize - threshold - 2) continue;

      const targetStart = (getEnd(left) + getStart(right) - activeSize) / 2;
      const gap = targetStart - getEnd(left);
      if (gap < 3) continue;

      // Make sure no other band neighbor lies completely inside [left, right] overlapping active
      const hasBlockingNeighbor = neighbors.some((mid, idx) => {
        if (idx <= i || idx >= j) return false;
        return getEnd(mid) > targetStart + 1 && getStart(mid) < targetStart + activeSize - 1;
      });
      if (hasBlockingNeighbor) continue;

      const dist = Math.abs(rawStart - targetStart);
      if (dist < threshold && (!best || dist < best.dist)) {
        const snappedRect: BoundsRect =
          axis === 'x'
            ? { ...rawRect, x: targetStart }
            : { ...rawRect, y: targetStart };
        const roundedGap = Math.round(gap);

        best = {
          coord: targetStart,
          dist,
          distances: [
            {
              axis,
              start: getEnd(left),
              end: targetStart,
              crossPos: overlapMidpoint(
                getCrossStart(left),
                getCrossSize(left),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: [left],
            },
            {
              axis,
              start: targetStart + activeSize,
              end: getStart(right),
              crossPos: overlapMidpoint(
                getCrossStart(snappedRect),
                getCrossSize(snappedRect),
                getCrossStart(right),
                getCrossSize(right),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: [right],
            },
          ],
        };
      }
      // Only test closest immediate right neighbor for a given left neighbor
      break;
    }
  }

  // 2) Extending an existing gap chain: e.g. A --(g)-- B --(g)-- active
  const pairs = getAdjacentPairs(axis, neighbors);
  for (const anchor of neighbors) {
    for (const pair of pairs) {
      const gap = pair.gap;
      // Place active to the right of anchor
      const rightTarget = getEnd(anchor) + gap;
      if (Math.abs(rawStart - rightTarget) < threshold) {
        const collides = neighbors.some(
          (n) =>
            n !== anchor &&
            getEnd(n) > rightTarget + 1 &&
            getStart(n) < rightTarget + activeSize - 1
        );
        if (!collides) {
          const dist = Math.abs(rawStart - rightTarget);
          if (!best || dist < best.dist) {
            const snappedRect: BoundsRect =
              axis === 'x'
                ? { ...rawRect, x: rightTarget }
                : { ...rawRect, y: rightTarget };
            const roundedGap = Math.round(gap);
            best = {
              coord: rightTarget,
              dist,
              distances: [
                {
                  axis,
                  start: getEnd(pair.left),
                  end: getStart(pair.right),
                  crossPos: overlapMidpoint(
                    getCrossStart(pair.left),
                    getCrossSize(pair.left),
                    getCrossStart(pair.right),
                    getCrossSize(pair.right),
                    getCrossStart(pair.left),
                    getCrossSize(pair.left)
                  ),
                  distance: roundedGap,
                  isEqualSpacing: true,
                  relatedRects: [pair.left, pair.right],
                },
                {
                  axis,
                  start: getEnd(anchor),
                  end: rightTarget,
                  crossPos: overlapMidpoint(
                    getCrossStart(anchor),
                    getCrossSize(anchor),
                    getCrossStart(snappedRect),
                    getCrossSize(snappedRect),
                    getCrossStart(snappedRect),
                    getCrossSize(snappedRect)
                  ),
                  distance: roundedGap,
                  isEqualSpacing: true,
                  relatedRects: [anchor],
                },
              ],
            };
          }
        }
      }

      // Place active to the left of anchor
      const leftTarget = getStart(anchor) - gap - activeSize;
      if (Math.abs(rawStart - leftTarget) < threshold) {
        const collides = neighbors.some(
          (n) =>
            n !== anchor &&
            getEnd(n) > leftTarget + 1 &&
            getStart(n) < leftTarget + activeSize - 1
        );
        if (!collides) {
          const dist = Math.abs(rawStart - leftTarget);
          if (!best || dist < best.dist) {
            const snappedRect: BoundsRect =
              axis === 'x'
                ? { ...rawRect, x: leftTarget }
                : { ...rawRect, y: leftTarget };
            const roundedGap = Math.round(gap);
            best = {
              coord: leftTarget,
              dist,
              distances: [
                {
                  axis,
                  start: leftTarget + activeSize,
                  end: getStart(anchor),
                  crossPos: overlapMidpoint(
                    getCrossStart(snappedRect),
                    getCrossSize(snappedRect),
                    getCrossStart(anchor),
                    getCrossSize(anchor),
                    getCrossStart(snappedRect),
                    getCrossSize(snappedRect)
                  ),
                  distance: roundedGap,
                  isEqualSpacing: true,
                  relatedRects: [anchor],
                },
                {
                  axis,
                  start: getEnd(pair.left),
                  end: getStart(pair.right),
                  crossPos: overlapMidpoint(
                    getCrossStart(pair.left),
                    getCrossSize(pair.left),
                    getCrossStart(pair.right),
                    getCrossSize(pair.right),
                    getCrossStart(pair.left),
                    getCrossSize(pair.left)
                  ),
                  distance: roundedGap,
                  isEqualSpacing: true,
                  relatedRects: [pair.left, pair.right],
                },
              ],
            };
          }
        }
      }
    }
  }

  return best;
}

interface EqualSpacingResizeCandidate {
  edgeCoord: number;
  dist: number;
  distances: SnapDistanceFeedback[];
}

function findEqualSpacingForEdgeResize(
  axis: 'x' | 'y',
  movingSide: 'start' | 'end',
  activeRect: BoundsRect,
  minSize: number,
  ctx: SnapContext,
  threshold: number
): EqualSpacingResizeCandidate | null {
  const neighbors = getBandNeighbors(axis, activeRect, ctx.otherRects);
  if (neighbors.length === 0) return null;

  const getStart = (r: BoundsRect) => (axis === 'x' ? r.x : r.y);
  const getSize = (r: BoundsRect) => (axis === 'x' ? r.width : r.height);
  const getEnd = (r: BoundsRect) => getStart(r) + getSize(r);
  const getCrossStart = (r: BoundsRect) => (axis === 'x' ? r.y : r.x);
  const getCrossSize = (r: BoundsRect) => (axis === 'x' ? r.height : r.width);

  const fixedAnchor =
    movingSide === 'end' ? getStart(activeRect) : getEnd(activeRect);
  const rawMovingEdge =
    movingSide === 'end' ? getEnd(activeRect) : getStart(activeRect);

  // Reference gaps: any existing neighbor pairs in the band + the gap on the anchored side of activeRect
  interface RefGap {
    left: BoundsRect;
    right: BoundsRect;
    gap: number;
    involvesActiveAnchor: boolean;
  }

  const refGaps: RefGap[] = getAdjacentPairs(axis, neighbors).map((p) => ({
    ...p,
    involvesActiveAnchor: false,
  }));

  if (movingSide === 'end') {
    // Immediate neighbor to the left of fixedAnchor
    const leftNeighbors = neighbors.filter((n) => getEnd(n) <= getStart(activeRect) - 3);
    const immediateLeft = leftNeighbors[leftNeighbors.length - 1];
    if (immediateLeft) {
      refGaps.push({
        left: immediateLeft,
        right: activeRect,
        gap: getStart(activeRect) - getEnd(immediateLeft),
        involvesActiveAnchor: true,
      });
    }
  } else {
    // Immediate neighbor to the right of fixedAnchor
    const rightNeighbors = neighbors.filter((n) => getStart(n) >= getEnd(activeRect) + 3);
    const immediateRight = rightNeighbors[0];
    if (immediateRight) {
      refGaps.push({
        left: activeRect,
        right: immediateRight,
        gap: getStart(immediateRight) - getEnd(activeRect),
        involvesActiveAnchor: true,
      });
    }
  }

  if (refGaps.length === 0) return null;

  let best: EqualSpacingResizeCandidate | null = null;

  if (movingSide === 'end') {
    const facingRight = neighbors.find((n) => getStart(n) >= fixedAnchor + minSize + 3);
    if (!facingRight) return null;

    for (const ref of refGaps) {
      const targetEdge = getStart(facingRight) - ref.gap;
      if (targetEdge - fixedAnchor < minSize) continue;
      const dist = Math.abs(rawMovingEdge - targetEdge);
      if (dist < threshold && (!best || dist < best.dist)) {
        const snappedRect: BoundsRect =
          axis === 'x'
            ? { ...activeRect, width: targetEdge - fixedAnchor }
            : { ...activeRect, height: targetEdge - fixedAnchor };
        const refLeft = ref.left === activeRect ? snappedRect : ref.left;
        const refRight = ref.right === activeRect ? snappedRect : ref.right;
        const roundedGap = Math.round(ref.gap);

        best = {
          edgeCoord: targetEdge,
          dist,
          distances: [
            {
              axis,
              start: getEnd(refLeft),
              end: getStart(refRight),
              crossPos: overlapMidpoint(
                getCrossStart(refLeft),
                getCrossSize(refLeft),
                getCrossStart(refRight),
                getCrossSize(refRight),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: ref.involvesActiveAnchor ? [ref.left] : [ref.left, ref.right],
            },
            {
              axis,
              start: targetEdge,
              end: getStart(facingRight),
              crossPos: overlapMidpoint(
                getCrossStart(snappedRect),
                getCrossSize(snappedRect),
                getCrossStart(facingRight),
                getCrossSize(facingRight),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: [facingRight],
            },
          ],
        };
      }
    }
  } else {
    const facingLeftCandidates = neighbors.filter(
      (n) => getEnd(n) <= fixedAnchor - minSize - 3
    );
    const facingLeft = facingLeftCandidates[facingLeftCandidates.length - 1];
    if (!facingLeft) return null;

    for (const ref of refGaps) {
      const targetEdge = getEnd(facingLeft) + ref.gap;
      if (fixedAnchor - targetEdge < minSize) continue;
      const dist = Math.abs(rawMovingEdge - targetEdge);
      if (dist < threshold && (!best || dist < best.dist)) {
        const snappedRect: BoundsRect =
          axis === 'x'
            ? { ...activeRect, x: targetEdge, width: fixedAnchor - targetEdge }
            : { ...activeRect, y: targetEdge, height: fixedAnchor - targetEdge };
        const refLeft = ref.left === activeRect ? snappedRect : ref.left;
        const refRight = ref.right === activeRect ? snappedRect : ref.right;
        const roundedGap = Math.round(ref.gap);

        best = {
          edgeCoord: targetEdge,
          dist,
          distances: [
            {
              axis,
              start: getEnd(facingLeft),
              end: targetEdge,
              crossPos: overlapMidpoint(
                getCrossStart(facingLeft),
                getCrossSize(facingLeft),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: [facingLeft],
            },
            {
              axis,
              start: getEnd(refLeft),
              end: getStart(refRight),
              crossPos: overlapMidpoint(
                getCrossStart(refLeft),
                getCrossSize(refLeft),
                getCrossStart(refRight),
                getCrossSize(refRight),
                getCrossStart(snappedRect),
                getCrossSize(snappedRect)
              ),
              distance: roundedGap,
              isEqualSpacing: true,
              relatedRects: ref.involvesActiveAnchor ? [ref.right] : [ref.left, ref.right],
            },
          ],
        };
      }
    }
  }

  return best;
}

function buildLineFeedbackForCoord(
  axis: 'x' | 'y',
  coord: number,
  activeRect: BoundsRect,
  ctx: SnapContext
): SnapLineFeedback {
  const pool = axis === 'x' ? ctx.xTargets : ctx.yTargets;
  const matches = pool.filter((t) => Math.abs(t.coord - coord) < 0.75);
  const layerRects = matches
    .filter((m) => m.kind === 'layer' && m.rect)
    .map((m) => m.rect as BoundsRect);

  const nonLayerMatch = matches.find((m) => m.kind !== 'layer');
  if (nonLayerMatch || layerRects.length === 0) {
    return {
      axis,
      coord,
      spanStart: 0,
      spanEnd: axis === 'x' ? ctx.docHeight : ctx.docWidth,
      kind: nonLayerMatch?.kind ?? 'canvas',
      relatedRects: dedupeRects(layerRects),
    };
  }

  const allRects = [activeRect, ...layerRects];
  let minCross = Infinity;
  let maxCross = -Infinity;
  for (const r of allRects) {
    const s = axis === 'x' ? r.y : r.x;
    const e = s + (axis === 'x' ? r.height : r.width);
    if (s < minCross) minCross = s;
    if (e > maxCross) maxCross = e;
  }

  return {
    axis,
    coord,
    spanStart: minCross - 14,
    spanEnd: maxCross + 14,
    kind: 'layer',
    relatedRects: dedupeRects(layerRects),
  };
}

function buildActiveSnapDistances(
  activeRect: BoundsRect,
  lines: SnapLineFeedback[],
  ctx: SnapContext,
  existingDistances: SnapDistanceFeedback[],
  matchRefRect?: BoundsRect
): SnapDistanceFeedback[] {
  const distances = [...existingDistances];
  const hasEqualX = existingDistances.some((d) => d.axis === 'x' && d.isEqualSpacing);
  const hasEqualY = existingDistances.some((d) => d.axis === 'y' && d.isEqualSpacing);

  // 1) Distance to aligned layers on X (measured vertically) & aligned layers on Y (measured horizontally)
  for (const line of lines) {
    if (line.axis === 'x' && line.relatedRects.length > 0 && !hasEqualY) {
      let bestGap: SnapDistanceFeedback | null = null;
      let minDist = Infinity;
      for (const r of line.relatedRects) {
        const gapAbove = activeRect.y - (r.y + r.height);
        const gapBelow = r.y - (activeRect.y + activeRect.height);
        if (gapAbove >= 2 && gapAbove < minDist) {
          minDist = gapAbove;
          bestGap = {
            axis: 'y',
            start: r.y + r.height,
            end: activeRect.y,
            crossPos: overlapMidpoint(
              activeRect.x,
              activeRect.width,
              r.x,
              r.width,
              activeRect.x,
              activeRect.width
            ),
            distance: Math.round(gapAbove),
            isEqualSpacing: false,
            relatedRects: [r],
          };
        } else if (gapBelow >= 2 && gapBelow < minDist) {
          minDist = gapBelow;
          bestGap = {
            axis: 'y',
            start: activeRect.y + activeRect.height,
            end: r.y,
            crossPos: overlapMidpoint(
              activeRect.x,
              activeRect.width,
              r.x,
              r.width,
              activeRect.x,
              activeRect.width
            ),
            distance: Math.round(gapBelow),
            isEqualSpacing: false,
            relatedRects: [r],
          };
        }
      }
      if (bestGap) distances.push(bestGap);
    }

    if (line.axis === 'y' && line.relatedRects.length > 0 && !hasEqualX) {
      let bestGap: SnapDistanceFeedback | null = null;
      let minDist = Infinity;
      for (const r of line.relatedRects) {
        const gapLeft = activeRect.x - (r.x + r.width);
        const gapRight = r.x - (activeRect.x + activeRect.width);
        if (gapLeft >= 2 && gapLeft < minDist) {
          minDist = gapLeft;
          bestGap = {
            axis: 'x',
            start: r.x + r.width,
            end: activeRect.x,
            crossPos: overlapMidpoint(
              activeRect.y,
              activeRect.height,
              r.y,
              r.height,
              activeRect.y,
              activeRect.height
            ),
            distance: Math.round(gapLeft),
            isEqualSpacing: false,
            relatedRects: [r],
          };
        } else if (gapRight >= 2 && gapRight < minDist) {
          minDist = gapRight;
          bestGap = {
            axis: 'x',
            start: activeRect.x + activeRect.width,
            end: r.x,
            crossPos: overlapMidpoint(
              activeRect.y,
              activeRect.height,
              r.y,
              r.height,
              activeRect.y,
              activeRect.height
            ),
            distance: Math.round(gapRight),
            isEqualSpacing: false,
            relatedRects: [r],
          };
        }
      }
      if (bestGap) distances.push(bestGap);
    }
  }

  // 2) Canvas center equal-margin indicators or nearest band neighbor on active canvas/guide snap
  const xLine = lines.find((l) => l.axis === 'x');
  if (xLine && !hasEqualX) {
    const centeredOnCanvas =
      xLine.kind === 'canvas' &&
      Math.abs(xLine.coord - ctx.docWidth / 2) < 1 &&
      Math.abs(activeRect.x + activeRect.width / 2 - ctx.docWidth / 2) < 1;

    if (centeredOnCanvas && activeRect.x >= 8 && activeRect.x + activeRect.width <= ctx.docWidth - 8) {
      const margin = Math.round(activeRect.x);
      const crossY = activeRect.y + activeRect.height / 2;
      distances.push(
        {
          axis: 'x',
          start: 0,
          end: activeRect.x,
          crossPos: crossY,
          distance: margin,
          isEqualSpacing: true,
          relatedRects: [],
        },
        {
          axis: 'x',
          start: activeRect.x + activeRect.width,
          end: ctx.docWidth,
          crossPos: crossY,
          distance: margin,
          isEqualSpacing: true,
          relatedRects: [],
        }
      );
    } else if (xLine.relatedRects.length === 0) {
      const band = getBandNeighbors('x', activeRect, ctx.otherRects);
      const nearest = findNearestBandGap('x', activeRect, band);
      if (nearest) distances.push(nearest);
    }
  }

  const yLine = lines.find((l) => l.axis === 'y');
  if (yLine && !hasEqualY) {
    const centeredOnCanvas =
      yLine.kind === 'canvas' &&
      Math.abs(yLine.coord - ctx.docHeight / 2) < 1 &&
      Math.abs(activeRect.y + activeRect.height / 2 - ctx.docHeight / 2) < 1;

    if (centeredOnCanvas && activeRect.y >= 8 && activeRect.y + activeRect.height <= ctx.docHeight - 8) {
      const margin = Math.round(activeRect.y);
      const crossX = activeRect.x + activeRect.width / 2;
      distances.push(
        {
          axis: 'y',
          start: 0,
          end: activeRect.y,
          crossPos: crossX,
          distance: margin,
          isEqualSpacing: true,
          relatedRects: [],
        },
        {
          axis: 'y',
          start: activeRect.y + activeRect.height,
          end: ctx.docHeight,
          crossPos: crossX,
          distance: margin,
          isEqualSpacing: true,
          relatedRects: [],
        }
      );
    } else if (yLine.relatedRects.length === 0) {
      const band = getBandNeighbors('y', activeRect, ctx.otherRects);
      const nearest = findNearestBandGap('y', activeRect, band);
      if (nearest) distances.push(nearest);
    }
  }

  // 3) If dimension-matched to a layer and no distance yet on one axis, show gap to matchRefRect
  if (matchRefRect && distances.length === 0) {
    const gapX = Math.max(
      activeRect.x - (matchRefRect.x + matchRefRect.width),
      matchRefRect.x - (activeRect.x + activeRect.width)
    );
    const gapY = Math.max(
      activeRect.y - (matchRefRect.y + matchRefRect.height),
      matchRefRect.y - (activeRect.y + activeRect.height)
    );
    if (gapX >= 2 && overlapSpan(activeRect.y, activeRect.height, matchRefRect.y, matchRefRect.height) > 1) {
      const isLeft = matchRefRect.x + matchRefRect.width <= activeRect.x;
      distances.push({
        axis: 'x',
        start: isLeft ? matchRefRect.x + matchRefRect.width : activeRect.x + activeRect.width,
        end: isLeft ? activeRect.x : matchRefRect.x,
        crossPos: overlapMidpoint(
          activeRect.y,
          activeRect.height,
          matchRefRect.y,
          matchRefRect.height,
          activeRect.y,
          activeRect.height
        ),
        distance: Math.round(gapX),
        isEqualSpacing: false,
        relatedRects: [matchRefRect],
      });
    } else if (
      gapY >= 2 &&
      overlapSpan(activeRect.x, activeRect.width, matchRefRect.x, matchRefRect.width) > 1
    ) {
      const isAbove = matchRefRect.y + matchRefRect.height <= activeRect.y;
      distances.push({
        axis: 'y',
        start: isAbove ? matchRefRect.y + matchRefRect.height : activeRect.y + activeRect.height,
        end: isAbove ? activeRect.y : matchRefRect.y,
        crossPos: overlapMidpoint(
          activeRect.x,
          activeRect.width,
          matchRefRect.x,
          matchRefRect.width,
          activeRect.x,
          activeRect.width
        ),
        distance: Math.round(gapY),
        isEqualSpacing: false,
        relatedRects: [matchRefRect],
      });
    }
  }

  // Deduplicate similar measurement bars and cap to keep canvas readable
  const deduped: SnapDistanceFeedback[] = [];
  for (const d of distances) {
    const dup = deduped.some(
      (ex) =>
        ex.axis === d.axis &&
        Math.abs(ex.start - d.start) < 2 &&
        Math.abs(ex.end - d.end) < 2 &&
        Math.abs(ex.crossPos - d.crossPos) < 16
    );
    if (!dup && d.distance >= 1) {
      deduped.push(d);
    }
  }
  return deduped.slice(0, 4);
}

function findNearestBandGap(
  axis: 'x' | 'y',
  activeRect: BoundsRect,
  neighbors: BoundsRect[]
): SnapDistanceFeedback | null {
  let best: SnapDistanceFeedback | null = null;
  let bestGap = Infinity;

  for (const r of neighbors) {
    if (axis === 'x') {
      const gapL = activeRect.x - (r.x + r.width);
      const gapR = r.x - (activeRect.x + activeRect.width);
      if (gapL >= 2 && gapL < bestGap) {
        bestGap = gapL;
        best = {
          axis: 'x',
          start: r.x + r.width,
          end: activeRect.x,
          crossPos: overlapMidpoint(
            activeRect.y,
            activeRect.height,
            r.y,
            r.height,
            activeRect.y,
            activeRect.height
          ),
          distance: Math.round(gapL),
          isEqualSpacing: false,
          relatedRects: [r],
        };
      }
      if (gapR >= 2 && gapR < bestGap) {
        bestGap = gapR;
        best = {
          axis: 'x',
          start: activeRect.x + activeRect.width,
          end: r.x,
          crossPos: overlapMidpoint(
            activeRect.y,
            activeRect.height,
            r.y,
            r.height,
            activeRect.y,
            activeRect.height
          ),
          distance: Math.round(gapR),
          isEqualSpacing: false,
          relatedRects: [r],
        };
      }
    } else {
      const gapT = activeRect.y - (r.y + r.height);
      const gapB = r.y - (activeRect.y + activeRect.height);
      if (gapT >= 2 && gapT < bestGap) {
        bestGap = gapT;
        best = {
          axis: 'y',
          start: r.y + r.height,
          end: activeRect.y,
          crossPos: overlapMidpoint(
            activeRect.x,
            activeRect.width,
            r.x,
            r.width,
            activeRect.x,
            activeRect.width
          ),
          distance: Math.round(gapT),
          isEqualSpacing: false,
          relatedRects: [r],
        };
      }
      if (gapB >= 2 && gapB < bestGap) {
        bestGap = gapB;
        best = {
          axis: 'y',
          start: activeRect.y + activeRect.height,
          end: r.y,
          crossPos: overlapMidpoint(
            activeRect.x,
            activeRect.width,
            r.x,
            r.width,
            activeRect.x,
            activeRect.width
          ),
          distance: Math.round(gapB),
          isEqualSpacing: false,
          relatedRects: [r],
        };
      }
    }
  }

  return best;
}

export function computeDragSnap(
  rawRect: BoundsRect,
  ctx: SnapContext,
  threshold: number,
  enableSnap: boolean
): { x: number; y: number; visual: SnapVisualState } {
  if (!enableSnap) {
    return { x: rawRect.x, y: rawRect.y, visual: EMPTY_SNAP_VISUAL_STATE };
  }

  let nextX = rawRect.x;
  let nextY = rawRect.y;
  let snapCoordX: number | null = null;
  let snapCoordY: number | null = null;
  const equalDistances: SnapDistanceFeedback[] = [];

  // X-axis edge/center snap vs equal-spacing snap
  const xEdges = [
    { val: rawRect.x, offset: 0 },
    { val: rawRect.x + rawRect.width / 2, offset: -rawRect.width / 2 },
    { val: rawRect.x + rawRect.width, offset: -rawRect.width },
  ];
  let bestAlignDistX = threshold;
  let bestAlignX: number | null = null;
  let bestAlignSnapX: number | null = null;
  for (const edge of xEdges) {
    for (const t of ctx.xTargets) {
      const d = Math.abs(edge.val - t.coord);
      if (d < bestAlignDistX) {
        bestAlignDistX = d;
        bestAlignX = t.coord + edge.offset;
        bestAlignSnapX = t.coord;
      }
    }
  }

  const eqX = findEqualSpacingForDrag('x', rawRect, ctx, threshold);
  if (eqX && (bestAlignX === null || eqX.dist <= bestAlignDistX + 0.5)) {
    nextX = eqX.coord;
    equalDistances.push(...eqX.distances);
  } else if (bestAlignX !== null) {
    nextX = bestAlignX;
    snapCoordX = bestAlignSnapX;
  }

  // Y-axis edge/center snap vs equal-spacing snap
  const yEdges = [
    { val: rawRect.y, offset: 0 },
    { val: rawRect.y + rawRect.height / 2, offset: -rawRect.height / 2 },
    { val: rawRect.y + rawRect.height, offset: -rawRect.height },
  ];
  let bestAlignDistY = threshold;
  let bestAlignY: number | null = null;
  let bestAlignSnapY: number | null = null;
  for (const edge of yEdges) {
    for (const t of ctx.yTargets) {
      const d = Math.abs(edge.val - t.coord);
      if (d < bestAlignDistY) {
        bestAlignDistY = d;
        bestAlignY = t.coord + edge.offset;
        bestAlignSnapY = t.coord;
      }
    }
  }

  const eqY = findEqualSpacingForDrag(
    'y',
    { ...rawRect, x: nextX },
    ctx,
    threshold
  );
  if (eqY && (bestAlignY === null || eqY.dist <= bestAlignDistY + 0.5)) {
    nextY = eqY.coord;
    equalDistances.push(...eqY.distances);
  } else if (bestAlignY !== null) {
    nextY = bestAlignY;
    snapCoordY = bestAlignSnapY;
  }

  const snappedRect: BoundsRect = {
    x: nextX,
    y: nextY,
    width: rawRect.width,
    height: rawRect.height,
  };

  const lines: SnapLineFeedback[] = [];
  if (snapCoordX !== null) {
    lines.push(buildLineFeedbackForCoord('x', snapCoordX, snappedRect, ctx));
  }
  if (snapCoordY !== null) {
    lines.push(buildLineFeedbackForCoord('y', snapCoordY, snappedRect, ctx));
  }

  const distances = buildActiveSnapDistances(snappedRect, lines, ctx, equalDistances);
  const targetRects = dedupeRects([
    ...lines.flatMap((l) => l.relatedRects),
    ...distances.flatMap((d) => d.relatedRects),
  ]);

  return {
    x: nextX,
    y: nextY,
    visual: {
      lines,
      distances,
      targetRects,
      matchSize: null,
      resizeBox: null,
    },
  };
}

export function computeSingleResizeSnap(
  orig: BoundsRect,
  handle: SnapHandleDirection,
  dx: number,
  dy: number,
  minSize: number,
  ctx: SnapContext,
  threshold: number,
  enableSnap: boolean,
  axisAligned: boolean
): {
  x: number;
  y: number;
  width: number;
  height: number;
  visual: SnapVisualState;
} {
  let newX = orig.x;
  let newY = orig.y;
  let newW = orig.width;
  let newH = orig.height;

  if (handle.includes('e')) newW = Math.max(minSize, orig.width + dx);
  if (handle.includes('s')) newH = Math.max(minSize, orig.height + dy);
  if (handle.includes('w')) {
    newW = Math.max(minSize, orig.width - dx);
    newX = orig.x + (orig.width - newW);
  }
  if (handle.includes('n')) {
    newH = Math.max(minSize, orig.height - dy);
    newY = orig.y + (orig.height - newH);
  }

  if (!enableSnap) {
    return {
      x: newX,
      y: newY,
      width: newW,
      height: newH,
      visual: {
        ...EMPTY_SNAP_VISUAL_STATE,
        resizeBox: {
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        },
      },
    };
  }

  let snapCoordX: number | null = null;
  let snapCoordY: number | null = null;
  let matchedW: SnapDimTarget | null = null;
  let matchedH: SnapDimTarget | null = null;
  const equalDistances: SnapDistanceFeedback[] = [];

  if (axisAligned) {
    // Horizontal edge snap vs equal-spacing snap
    if (handle.includes('e') || handle.includes('w')) {
      const movingSide = handle.includes('e') ? 'end' : 'start';
      const rawEdgeX = movingSide === 'end' ? newX + newW : newX;
      const rightEdgeAnchor = orig.x + orig.width;

      const nearCoordX = findNearestCoord(rawEdgeX, ctx.xTargets, threshold);
      const validCoordX =
        nearCoordX !== null &&
        (movingSide === 'end'
          ? nearCoordX.coord - orig.x >= minSize
          : rightEdgeAnchor - nearCoordX.coord >= minSize)
          ? nearCoordX
          : null;
      const coordDistX = validCoordX ? Math.abs(rawEdgeX - validCoordX.coord) : Infinity;

      const eqX = findEqualSpacingForEdgeResize(
        'x',
        movingSide,
        { x: newX, y: newY, width: newW, height: newH },
        minSize,
        ctx,
        threshold
      );

      if (eqX && eqX.dist <= coordDistX + 0.5) {
        if (movingSide === 'end') {
          newW = eqX.edgeCoord - orig.x;
        } else {
          newX = eqX.edgeCoord;
          newW = rightEdgeAnchor - eqX.edgeCoord;
        }
        equalDistances.push(...eqX.distances);
      } else if (validCoordX) {
        if (movingSide === 'end') {
          newW = validCoordX.coord - orig.x;
        } else {
          newX = validCoordX.coord;
          newW = rightEdgeAnchor - validCoordX.coord;
        }
        snapCoordX = validCoordX.coord;
      }
    }

    // Vertical edge snap vs equal-spacing snap
    if (handle.includes('n') || handle.includes('s')) {
      const movingSide = handle.includes('s') ? 'end' : 'start';
      const rawEdgeY = movingSide === 'end' ? newY + newH : newY;
      const bottomEdgeAnchor = orig.y + orig.height;

      const nearCoordY = findNearestCoord(rawEdgeY, ctx.yTargets, threshold);
      const validCoordY =
        nearCoordY !== null &&
        (movingSide === 'end'
          ? nearCoordY.coord - orig.y >= minSize
          : bottomEdgeAnchor - nearCoordY.coord >= minSize)
          ? nearCoordY
          : null;
      const coordDistY = validCoordY ? Math.abs(rawEdgeY - validCoordY.coord) : Infinity;

      const eqY = findEqualSpacingForEdgeResize(
        'y',
        movingSide,
        { x: newX, y: newY, width: newW, height: newH },
        minSize,
        ctx,
        threshold
      );

      if (eqY && eqY.dist <= coordDistY + 0.5) {
        if (movingSide === 'end') {
          newH = eqY.edgeCoord - orig.y;
        } else {
          newY = eqY.edgeCoord;
          newH = bottomEdgeAnchor - eqY.edgeCoord;
        }
        equalDistances.push(...eqY.distances);
      } else if (validCoordY) {
        if (movingSide === 'end') {
          newH = validCoordY.coord - orig.y;
        } else {
          newY = validCoordY.coord;
          newH = bottomEdgeAnchor - validCoordY.coord;
        }
        snapCoordY = validCoordY.coord;
      }
    }
  }

  // Fallback dimension matching if edge didn't snap to a coordinate or equal spacing
  const snappedHoriz = snapCoordX !== null || equalDistances.some((d) => d.axis === 'x');
  const snappedVert = snapCoordY !== null || equalDistances.some((d) => d.axis === 'y');

  if (!snappedHoriz && (handle.includes('e') || handle.includes('w'))) {
    const wt = findNearestDim(newW, ctx.wTargets, threshold);
    if (wt && wt.value >= minSize) {
      newW = wt.value;
      if (handle.includes('w')) newX = orig.x + (orig.width - newW);
      matchedW = wt;
    }
  }

  if (!snappedVert && (handle.includes('n') || handle.includes('s'))) {
    const ht = findNearestDim(newH, ctx.hTargets, threshold);
    if (ht && ht.value >= minSize) {
      newH = ht.value;
      if (handle.includes('n')) newY = orig.y + (orig.height - newH);
      matchedH = ht;
    }
  }

  let matchSize: SnapVisualState['matchSize'] = null;
  if (matchedW && matchedH) {
    matchSize = {
      label: `Match ${Math.round(newW)} × ${Math.round(newH)}`,
      refRect: matchedW.refRect ?? matchedH.refRect,
    };
  } else if (matchedW) {
    matchSize = { label: matchedW.label, refRect: matchedW.refRect };
  } else if (matchedH) {
    matchSize = { label: matchedH.label, refRect: matchedH.refRect };
  }

  const finalRect: BoundsRect = { x: newX, y: newY, width: newW, height: newH };
  const lines: SnapLineFeedback[] = [];
  if (snapCoordX !== null) {
    lines.push(buildLineFeedbackForCoord('x', snapCoordX, finalRect, ctx));
  }
  if (snapCoordY !== null) {
    lines.push(buildLineFeedbackForCoord('y', snapCoordY, finalRect, ctx));
  }

  const distances = buildActiveSnapDistances(
    finalRect,
    lines,
    ctx,
    equalDistances,
    matchSize?.refRect
  );
  const targetRects = dedupeRects([
    ...lines.flatMap((l) => l.relatedRects),
    ...distances.flatMap((d) => d.relatedRects),
  ]);

  return {
    x: newX,
    y: newY,
    width: newW,
    height: newH,
    visual: {
      lines,
      distances,
      targetRects,
      matchSize,
      resizeBox: {
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newW),
        height: Math.round(newH),
      },
    },
  };
}

export function computeProportionalCornerSnap(
  orig: BoundsRect,
  handle: SnapHandleDirection,
  dx: number,
  dy: number,
  minSize: number,
  ctx: SnapContext,
  threshold: number,
  enableSnap: boolean,
  axisAligned: boolean
): {
  x: number;
  y: number;
  width: number;
  height: number;
  visual: SnapVisualState;
} {
  const aspect = orig.width / Math.max(1, orig.height);
  const signX = handle.includes('e') ? 1 : -1;
  const signY = handle.includes('s') ? 1 : -1;
  const candWFromX = orig.width + signX * dx;
  const candWFromY = (orig.height + signY * dy) * aspect;
  const useX = Math.abs(dx) >= Math.abs(dy * aspect);

  let newW = Math.max(minSize, useX ? candWFromX : candWFromY);
  let newH = Math.max(minSize, newW / aspect);
  if (newH === minSize && newW < minSize * aspect) {
    newW = minSize * aspect;
  }

  const anchorX = handle.includes('w') ? orig.x + orig.width : orig.x;
  const anchorY = handle.includes('n') ? orig.y + orig.height : orig.y;

  let newX = handle.includes('w') ? anchorX - newW : anchorX;
  let newY = handle.includes('n') ? anchorY - newH : anchorY;

  if (!enableSnap) {
    return {
      x: newX,
      y: newY,
      width: newW,
      height: newH,
      visual: {
        ...EMPTY_SNAP_VISUAL_STATE,
        resizeBox: {
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH),
        },
      },
    };
  }

  interface SnapCandidate {
    dist: number;
    w: number;
    h: number;
    snapX: number | null;
    snapY: number | null;
    matchSize: SnapVisualState['matchSize'];
    equalDistances: SnapDistanceFeedback[];
  }

  const candidates: SnapCandidate[] = [];
  const rawEdgeX = handle.includes('w') ? newX : newX + newW;
  const rawEdgeY = handle.includes('n') ? newY : newY + newH;

  if (axisAligned) {
    const nearX = findNearestCoord(rawEdgeX, ctx.xTargets, threshold);
    if (nearX !== null) {
      const w = handle.includes('w') ? anchorX - nearX.coord : nearX.coord - anchorX;
      const h = w / aspect;
      if (w >= minSize && h >= minSize) {
        candidates.push({
          dist: Math.abs(rawEdgeX - nearX.coord),
          w,
          h,
          snapX: nearX.coord,
          snapY: null,
          matchSize: null,
          equalDistances: [],
        });
      }
    }

    const eqX = findEqualSpacingForEdgeResize(
      'x',
      handle.includes('w') ? 'start' : 'end',
      { x: newX, y: newY, width: newW, height: newH },
      minSize,
      ctx,
      threshold
    );
    if (eqX) {
      const w = handle.includes('w') ? anchorX - eqX.edgeCoord : eqX.edgeCoord - anchorX;
      const h = w / aspect;
      if (w >= minSize && h >= minSize) {
        candidates.push({
          dist: eqX.dist,
          w,
          h,
          snapX: null,
          snapY: null,
          matchSize: null,
          equalDistances: eqX.distances,
        });
      }
    }

    const nearY = findNearestCoord(rawEdgeY, ctx.yTargets, threshold);
    if (nearY !== null) {
      const h = handle.includes('n') ? anchorY - nearY.coord : nearY.coord - anchorY;
      const w = h * aspect;
      if (w >= minSize && h >= minSize) {
        candidates.push({
          dist: Math.abs(rawEdgeY - nearY.coord),
          w,
          h,
          snapX: null,
          snapY: nearY.coord,
          matchSize: null,
          equalDistances: [],
        });
      }
    }

    const eqY = findEqualSpacingForEdgeResize(
      'y',
      handle.includes('n') ? 'start' : 'end',
      { x: newX, y: newY, width: newW, height: newH },
      minSize,
      ctx,
      threshold
    );
    if (eqY) {
      const h = handle.includes('n') ? anchorY - eqY.edgeCoord : eqY.edgeCoord - anchorY;
      const w = h * aspect;
      if (w >= minSize && h >= minSize) {
        candidates.push({
          dist: eqY.dist,
          w,
          h,
          snapX: null,
          snapY: null,
          matchSize: null,
          equalDistances: eqY.distances,
        });
      }
    }
  }

  const nearW = findNearestDim(newW, ctx.wTargets, threshold);
  if (nearW && nearW.value >= minSize && nearW.value / aspect >= minSize) {
    candidates.push({
      dist: Math.abs(newW - nearW.value) + 0.5,
      w: nearW.value,
      h: nearW.value / aspect,
      snapX: null,
      snapY: null,
      matchSize: { label: nearW.label, refRect: nearW.refRect },
      equalDistances: [],
    });
  }

  const nearH = findNearestDim(newH, ctx.hTargets, threshold);
  if (nearH && nearH.value >= minSize && nearH.value * aspect >= minSize) {
    candidates.push({
      dist: Math.abs(newH - nearH.value) + 0.5,
      w: nearH.value * aspect,
      h: nearH.value,
      snapX: null,
      snapY: null,
      matchSize: { label: nearH.label, refRect: nearH.refRect },
      equalDistances: [],
    });
  }

  candidates.sort((a, b) => a.dist - b.dist);
  const best = candidates[0];
  let snapX: number | null = null;
  let snapY: number | null = null;
  let matchSize: SnapVisualState['matchSize'] = null;
  let equalDistances: SnapDistanceFeedback[] = [];

  if (best) {
    newW = best.w;
    newH = best.h;
    newX = handle.includes('w') ? anchorX - newW : anchorX;
    newY = handle.includes('n') ? anchorY - newH : anchorY;
    snapX = best.snapX;
    snapY = best.snapY;
    matchSize = best.matchSize;
    equalDistances = best.equalDistances;

    if (axisAligned) {
      if (snapX === null && !equalDistances.some((d) => d.axis === 'x')) {
        const edgeXAfter = handle.includes('w') ? newX : newX + newW;
        snapX = findNearestCoord(edgeXAfter, ctx.xTargets, 2)?.coord ?? null;
      }
      if (snapY === null && !equalDistances.some((d) => d.axis === 'y')) {
        const edgeYAfter = handle.includes('n') ? newY : newY + newH;
        snapY = findNearestCoord(edgeYAfter, ctx.yTargets, 2)?.coord ?? null;
      }
    }
  }

  const finalRect: BoundsRect = { x: newX, y: newY, width: newW, height: newH };
  const lines: SnapLineFeedback[] = [];
  if (snapX !== null) {
    lines.push(buildLineFeedbackForCoord('x', snapX, finalRect, ctx));
  }
  if (snapY !== null) {
    lines.push(buildLineFeedbackForCoord('y', snapY, finalRect, ctx));
  }

  const distances = buildActiveSnapDistances(
    finalRect,
    lines,
    ctx,
    equalDistances,
    matchSize?.refRect
  );
  const targetRects = dedupeRects([
    ...lines.flatMap((l) => l.relatedRects),
    ...distances.flatMap((d) => d.relatedRects),
  ]);

  return {
    x: newX,
    y: newY,
    width: newW,
    height: newH,
    visual: {
      lines,
      distances,
      targetRects,
      matchSize,
      resizeBox: {
        x: Math.round(newX),
        y: Math.round(newY),
        width: Math.round(newW),
        height: Math.round(newH),
      },
    },
  };
}
