import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';

const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3, 4, 6];
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 6;

interface EditorPreviewStageProps {
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
  onZoomChange: (nextZoom: number) => void;
  ready?: boolean;
  loadingLabel?: string;
  onConfirm?: () => void;
  confirmOnlyOnBackdrop?: boolean;
  onCompareStart: () => void;
  onCompareEnd: () => void;
  onPinchStart?: () => void;
  bottomLeftBadge?: React.ReactNode;
  stageClassName?: string;
  children: (displaySize: { width: number; height: number; fitScale: number }) => React.ReactNode;
}

type StageGestureMode =
  | { kind: 'idle' }
  | {
      kind: 'pan';
      startX: number;
      startY: number;
      origPanX: number;
      origPanY: number;
      moved: boolean;
      canConfirmOnTap: boolean;
    }
  | {
      kind: 'pinch';
      startDist: number;
      startMidX: number;
      startMidY: number;
      startZoom: number;
      origPanX: number;
      origPanY: number;
    };

export const EditorPreviewStage: React.FC<EditorPreviewStageProps> = ({
  canvasWidth,
  canvasHeight,
  zoom,
  onZoomChange,
  ready = true,
  loadingLabel = 'Loading preview...',
  onConfirm,
  confirmOnlyOnBackdrop = false,
  onCompareStart,
  onCompareEnd,
  onPinchStart,
  bottomLeftBadge,
  stageClassName = 'h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0',
  children,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const contentBoxRef = useRef<HTMLDivElement | null>(null);
  const controlsOverlayRef = useRef<HTMLDivElement | null>(null);
  const compareBtnRef = useRef<HTMLButtonElement | null>(null);

  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 560, h: 280 });
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const zoomPanRef = useRef<{ zoom: number; pan: { x: number; y: number } }>({
    zoom,
    pan: { x: 0, y: 0 },
  });
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const modeRef = useRef<StageGestureMode>({ kind: 'idle' });
  const suppressTapRef = useRef(false);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      setViewportSize({
        w: Math.max(160, rect.width),
        h: Math.max(160, rect.height),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = 16;
  const availW = Math.max(120, viewportSize.w - pad);
  const availH = Math.max(120, viewportSize.h - pad);
  const safeCanvasW = Math.max(1, canvasWidth);
  const safeCanvasH = Math.max(1, canvasHeight);
  const aspect = safeCanvasW / safeCanvasH;
  const rawFit = Math.min(availW / safeCanvasW, availH / safeCanvasH);
  const fitScale = Math.min(1.5, Math.max(0.04, rawFit));
  const baseFitW = safeCanvasW * fitScale;
  const baseFitH = safeCanvasH * fitScale;

  const clampPan = useCallback(
    (px: number, py: number, z: number) => {
      const dw = baseFitW * z;
      const dh = baseFitH * z;
      const maxPanX = dw > availW ? (dw - availW) / 2 + 28 : 0;
      const maxPanY = dh > availH ? (dh - availH) / 2 + 28 : 0;
      return {
        x: Math.max(-maxPanX, Math.min(maxPanX, px)),
        y: Math.max(-maxPanY, Math.min(maxPanY, py)),
      };
    },
    [baseFitW, baseFitH, availW, availH]
  );

  const applyAnchoredZoom = useCallback(
    (
      nextZoomRaw: number,
      startRelX: number,
      startRelY: number,
      endRelX: number,
      endRelY: number,
      baseZoom: number,
      basePanX: number,
      basePanY: number
    ) => {
      const safeBaseZ = Math.max(MIN_ZOOM, baseZoom);
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
      const rawPanX = endRelX - ((startRelX - basePanX) / safeBaseZ) * nextZoom;
      const rawPanY = endRelY - ((startRelY - basePanY) / safeBaseZ) * nextZoom;
      const nextPan = clampPan(rawPanX, rawPanY, nextZoom);
      zoomPanRef.current = { zoom: nextZoom, pan: nextPan };
      setPan(nextPan);
      onZoomChangeRef.current(nextZoom);
    },
    [clampPan]
  );

  // Sync external zoom changes (e.g. header Fit/2x toggle or - / + buttons) without fighting pinch/wheel
  useLayoutEffect(() => {
    const prevZ = zoomPanRef.current.zoom;
    const prevP = zoomPanRef.current.pan;
    if (Math.abs(prevZ - zoom) < 0.001) {
      const clamped = clampPan(prevP.x, prevP.y, zoom);
      if (Math.abs(clamped.x - prevP.x) > 0.5 || Math.abs(clamped.y - prevP.y) > 0.5) {
        zoomPanRef.current = { zoom, pan: clamped };
        setPan(clamped);
      }
      return;
    }

    if (Math.abs(zoom - 1) < 0.01) {
      zoomPanRef.current = { zoom: 1, pan: { x: 0, y: 0 } };
      setPan({ x: 0, y: 0 });
      return;
    }

    const ratio = zoom / Math.max(MIN_ZOOM, prevZ);
    const nextPan = clampPan(prevP.x * ratio, prevP.y * ratio, zoom);
    zoomPanRef.current = { zoom, pan: nextPan };
    setPan(nextPan);
  }, [zoom, clampPan]);

  // Native non-passive wheel listener for smooth cursor-anchored zoom & wheel pan
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { zoom: curZ, pan: curP } = zoomPanRef.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const rawFactor = Math.exp(-e.deltaY * 0.0028);
        const factor = Math.max(0.82, Math.min(1.22, rawFactor));
        const nextZ = curZ * factor;
        const relX = e.clientX - rect.left - rect.width / 2;
        const relY = e.clientY - rect.top - rect.height / 2;
        applyAnchoredZoom(nextZ, relX, relY, relX, relY, curZ, curP.x, curP.y);
      } else {
        const nextPan = clampPan(curP.x - e.deltaX, curP.y - e.deltaY, curZ);
        zoomPanRef.current = { zoom: curZ, pan: nextPan };
        setPan(nextPan);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [applyAnchoredZoom, clampPan]);

  const isOverlayTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Node)) return false;
    return (
      (controlsOverlayRef.current?.contains(target) ?? false) ||
      (compareBtnRef.current?.contains(target) ?? false)
    );
  };

  const handlePointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isOverlayTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      // Transition cleanly into anchored 2-finger pinch + pan
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const { zoom: curZ, pan: curP } = zoomPanRef.current;
      const wasPinching = modeRef.current.kind === 'pinch';
      modeRef.current = {
        kind: 'pinch',
        startDist: dist,
        startMidX: midX,
        startMidY: midY,
        startZoom: curZ,
        origPanX: curP.x,
        origPanY: curP.y,
      };
      suppressTapRef.current = true;
      if (!wasPinching) {
        onPinchStart?.();
      }
      e.stopPropagation();
    }
  };

  const handlePointerMoveCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const mode = modeRef.current;
    if (mode.kind === 'pinch' && pointersRef.current.size >= 2) {
      e.stopPropagation();
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = mode.startZoom * (dist / mode.startDist);
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect) {
        const startRelX = mode.startMidX - rect.left - rect.width / 2;
        const startRelY = mode.startMidY - rect.top - rect.height / 2;
        const curRelX = midX - rect.left - rect.width / 2;
        const curRelY = midY - rect.top - rect.height / 2;
        applyAnchoredZoom(
          nextZoom,
          startRelX,
          startRelY,
          curRelX,
          curRelY,
          mode.startZoom,
          mode.origPanX,
          mode.origPanY
        );
      }
    } else if (suppressTapRef.current && e.target !== stageRef.current) {
      // Keep child canvases (Cutout / Frame) from receiving stray move events after lifting 1 pinch finger
      e.stopPropagation();
    }
  };

  const handlePointerUpCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    const remaining = pointersRef.current.size;
    if (modeRef.current.kind === 'pinch') {
      if (remaining === 1) {
        const [rem] = Array.from(pointersRef.current.values());
        const { pan: curP } = zoomPanRef.current;
        modeRef.current = {
          kind: 'pan',
          startX: rem.x,
          startY: rem.y,
          origPanX: curP.x,
          origPanY: curP.y,
          moved: true,
          canConfirmOnTap: false,
        };
      } else if (remaining === 0) {
        modeRef.current = { kind: 'idle' };
      }
    }
    if (suppressTapRef.current && e.target !== stageRef.current) {
      e.stopPropagation();
      if (remaining === 0) {
        modeRef.current = { kind: 'idle' };
        suppressTapRef.current = false;
      }
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isOverlayTarget(e.target)) return;
    if (pointersRef.current.size >= 2) return;

    const targetInsideContent =
      e.target instanceof Node &&
      (contentBoxRef.current?.contains(e.target) ?? false) &&
      e.target !== contentBoxRef.current;

    if (confirmOnlyOnBackdrop && targetInsideContent) {
      // Let canvas-level tools (Frame slot pan/tap or Cutout brush) handle single-finger interaction
      return;
    }

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    const { pan: curP } = zoomPanRef.current;
    suppressTapRef.current = false;
    modeRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origPanX: curP.x,
      origPanY: curP.y,
      moved: false,
      canConfirmOnTap: !confirmOnlyOnBackdrop || !targetInsideContent,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = modeRef.current;
    if (mode.kind !== 'pan') return;
    const dx = e.clientX - mode.startX;
    const dy = e.clientY - mode.startY;
    if (!mode.moved && Math.hypot(dx, dy) >= 6) {
      mode.moved = true;
    }
    if (mode.moved) {
      const curZ = zoomPanRef.current.zoom;
      const nextPan = clampPan(mode.origPanX + dx, mode.origPanY + dy, curZ);
      zoomPanRef.current = { zoom: curZ, pan: nextPan };
      setPan(nextPan);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const mode = modeRef.current;
    if (pointersRef.current.size === 0) {
      modeRef.current = { kind: 'idle' };
    }
    if (suppressTapRef.current) {
      if (pointersRef.current.size === 0) suppressTapRef.current = false;
      return;
    }
    if (mode.kind === 'pan' && !mode.moved && mode.canConfirmOnTap && onConfirm) {
      onConfirm();
    }
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    const prevStep = [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.03);
    const nextZ = prevStep ?? MIN_ZOOM;
    const { zoom: curZ, pan: curP } = zoomPanRef.current;
    applyAnchoredZoom(nextZ, 0, 0, 0, 0, curZ, curP.x, curP.y);
  };

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStep = ZOOM_STEPS.find((z) => z > zoom + 0.03);
    const nextZ = nextStep ?? MAX_ZOOM;
    const { zoom: curZ, pan: curP } = zoomPanRef.current;
    applyAnchoredZoom(nextZ, 0, 0, 0, 0, curZ, curP.x, curP.y);
  };

  const handleZoomReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    zoomPanRef.current = { zoom: 1, pan: { x: 0, y: 0 } };
    setPan({ x: 0, y: 0 });
    onZoomChange(1);
  };

  const exactW = baseFitW * zoom;
  const exactH = baseFitH * zoom;
  let displayWidth: number;
  let displayHeight: number;
  if (exactW >= exactH) {
    displayWidth = Math.max(4, Math.round(exactW));
    displayHeight = Math.max(2, Math.round(displayWidth / aspect));
  } else {
    displayHeight = Math.max(4, Math.round(exactH));
    displayWidth = Math.max(2, Math.round(displayHeight * aspect));
  }
  const isFit = Math.abs(zoom - 1) < 0.03;

  return (
    <div
      ref={stageRef}
      onPointerDownCapture={handlePointerDownCapture}
      onPointerMoveCapture={handlePointerMoveCapture}
      onPointerUpCapture={handlePointerUpCapture}
      onPointerCancelCapture={handlePointerUpCapture}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      title={
        confirmOnlyOnBackdrop
          ? 'Tap outside frame to apply edits, pinch or drag to pan'
          : 'Tap to apply edits, drag or pinch to zoom'
      }
      className={`relative checkerboard-bg overflow-hidden select-none touch-none flex items-center justify-center ${
        zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${stageClassName}`}
    >
      {!ready ? (
        <span className="text-xs font-medium text-slate-600">{loadingLabel}</span>
      ) : (
        <div
          ref={contentBoxRef}
          style={{
            width: displayWidth,
            height: displayHeight,
            transform: `translate3d(${Math.round(pan.x)}px, ${Math.round(pan.y)}px, 0)`,
          }}
          className="shrink-0 will-change-transform"
        >
          {children({ width: displayWidth, height: displayHeight, fitScale })}
        </div>
      )}

      {/* Pinned inside preview stage (never covers modal header Reset button) */}
      <button
        ref={compareBtnRef}
        type="button"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          e.stopPropagation();
          onCompareStart();
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          onCompareEnd();
        }}
        onPointerCancel={() => onCompareEnd()}
        onPointerLeave={() => onCompareEnd()}
        className="absolute top-2.5 right-2.5 z-20 px-3 py-1.5 rounded-lg bg-white/95 border border-slate-200 text-xs font-medium text-slate-800 shadow-xs hover:bg-white"
      >
        Hold to Compare
      </button>

      {bottomLeftBadge && (
        <div className="absolute bottom-2.5 left-2.5 z-20 pointer-events-none">
          {bottomLeftBadge}
        </div>
      )}

      {/* Compact Zoom In / Fit / Zoom Out bar */}
      <div
        ref={controlsOverlayRef}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-0.5 p-1 rounded-xl bg-white/95 border border-slate-200 shadow-xs"
      >
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={zoom <= MIN_ZOOM + 0.01}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          title="Zoom out"
          aria-label="Zoom out preview"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomReset}
          className="h-7 px-2 flex items-center gap-1 rounded-lg text-[11px] font-mono tabular-nums font-semibold text-slate-800 hover:bg-slate-100"
          title="Fit element in viewer"
        >
          {!isFit && <RotateCcw className="w-3 h-3 text-blue-600" />}
          <span>{isFit ? 'Fit' : `${Math.round(zoom * 100)}%`}</span>
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          disabled={zoom >= MAX_ZOOM - 0.01}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          title="Zoom in"
          aria-label="Zoom in preview"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
