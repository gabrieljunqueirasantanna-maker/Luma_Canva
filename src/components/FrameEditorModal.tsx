import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  Layers,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { fileToDataUrl } from '../data/fonts';
import { isTransparentPaint } from '../data/palettes';
import {
  drawFrameLayer,
  getStickerOutlinedCanvas,
  traceFrameCellPath,
} from '../engine/canvasRenderer';
import { computeFrameCellRect } from '../engine/framesData';
import { PHOTO_FILTER_PRESETS } from '../engine/imageProcessing';
import {
  AnyPaint,
  BLEND_MODES,
  BlendMode,
  DEFAULT_FILTERS,
  DesignDocument,
  FrameCell,
  FrameLayer,
  GradientSpec,
  ImageFilters,
  LayerDropShadow,
  LayerOutline,
  SavedPalette,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { PaintSlotControl } from './ColorGradientPicker';
import { ColorPickerButton } from './StudioColorPickerModal';
import { EditorPreviewStage } from './EditorPreviewStage';
import {
  clearEditorDraft,
  loadEditorDraft,
  saveEditorDraft,
} from '../services/sessionState';
import {
  EditorBackdropMode,
  drawEditorPreviewBackdrop,
  useDocumentBackdropCanvas,
} from './editorBackdropUtils';

interface FrameEditorModalProps {
  layer: FrameLayer;
  doc?: DesignDocument;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onApply: (patch: Partial<FrameLayer>) => void;
  onClose: () => void;
}

const cloneObj = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const FrameEditorModal: React.FC<FrameEditorModalProps> = ({
  layer,
  doc,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onApply,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCellIdRef = useRef<string | null>(null);
  const lastTapRef = useRef<{ cellId: string; time: number } | null>(null);
  const dragPanRef = useRef<{
    cellId: string;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
    moved: boolean;
  } | null>(null);

  const initialRef = useRef({
    cells: cloneObj(layer.cells) as FrameCell[],
    gap: layer.gap,
    cornerRadius: layer.cornerRadius,
    backgroundColor: cloneObj(layer.backgroundColor) as AnyPaint,
    filters: { ...layer.filters },
    flipX: layer.flipX,
    flipY: layer.flipY,
    rotation: layer.rotation,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    outline: layer.outline ? cloneObj(layer.outline) : { width: 0, color: '#FFFFFF' },
    dropShadow: layer.dropShadow
      ? { ...layer.dropShadow }
      : { enabled: false, color: 'rgba(15, 23, 42, 0.35)', blur: 18, offsetX: 0, offsetY: 10 },
  });

  const draftKey = `frame:${layer.id}`;
  const draftRef = useRef<{
    tab?: 'slots' | 'layout' | 'adjust' | 'fx';
    cells?: FrameCell[];
    selectedCellId?: string;
    gap?: number;
    cornerRadius?: number;
    backgroundColor?: AnyPaint;
    filters?: ImageFilters;
    flipX?: boolean;
    flipY?: boolean;
    rotation?: number;
    opacity?: number;
    blendMode?: BlendMode;
    outline?: LayerOutline;
    dropShadow?: LayerDropShadow;
    previewZoom?: number;
    backdropMode?: EditorBackdropMode;
  } | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const [tab, setTab] = useState<'slots' | 'layout' | 'adjust' | 'fx'>(draft?.tab ?? 'slots');
  const [cells, setCells] = useState<FrameCell[]>(() => cloneObj(draft?.cells ?? layer.cells));
  const [selectedCellId, setSelectedCellId] = useState<string>(
    draft?.selectedCellId ?? layer.cells[0]?.id ?? ''
  );
  const [gap, setGap] = useState<number>(draft?.gap ?? layer.gap);
  const [cornerRadius, setCornerRadius] = useState<number>(
    draft?.cornerRadius ?? layer.cornerRadius
  );
  const [backgroundColor, setBackgroundColor] = useState<AnyPaint>(() =>
    cloneObj(draft?.backgroundColor ?? layer.backgroundColor)
  );
  const [filters, setFilters] = useState<ImageFilters>(() =>
    draft?.filters ? { ...draft.filters } : { ...layer.filters }
  );
  const [flipX, setFlipX] = useState<boolean>(draft?.flipX ?? layer.flipX);
  const [flipY, setFlipY] = useState<boolean>(draft?.flipY ?? layer.flipY);
  const [rotation, setRotation] = useState<number>(draft?.rotation ?? layer.rotation);
  const [opacity, setOpacity] = useState<number>(draft?.opacity ?? layer.opacity);
  const [blendMode, setBlendMode] = useState<BlendMode>(draft?.blendMode ?? layer.blendMode);
  const [outline, setOutline] = useState<LayerOutline>(
    draft?.outline
      ? cloneObj(draft.outline)
      : layer.outline
      ? cloneObj(layer.outline)
      : { width: 0, color: '#FFFFFF' }
  );
  const [dropShadow, setDropShadow] = useState<LayerDropShadow>(
    draft?.dropShadow
      ? { ...draft.dropShadow }
      : layer.dropShadow
      ? { ...layer.dropShadow }
      : { enabled: false, color: 'rgba(15, 23, 42, 0.35)', blur: 18, offsetX: 0, offsetY: 10 }
  );

  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? (doc ? 'canvas' : 'checker')
  );

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  useEffect(() => {
    saveEditorDraft(draftKey, {
      tab,
      cells,
      selectedCellId,
      gap,
      cornerRadius,
      backgroundColor,
      filters,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
      outline,
      dropShadow,
      previewZoom,
      backdropMode,
    });
  }, [
    draftKey,
    tab,
    cells,
    selectedCellId,
    gap,
    cornerRadius,
    backgroundColor,
    filters,
    flipX,
    flipY,
    rotation,
    opacity,
    blendMode,
    outline,
    dropShadow,
    previewZoom,
    backdropMode,
  ]);

  const activeCell = cells.find((c) => c.id === selectedCellId) ?? cells[0];

  const maxDim = 900;
  const baseScale = maxDim / Math.max(1, layer.width, layer.height);
  const baseW = Math.max(60, Math.round(layer.width * baseScale));
  const baseH = Math.max(60, Math.round(layer.height * baseScale));

  const effRot = showOriginal ? layer.rotation : rotation;
  const rotRad = (effRot * Math.PI) / 180;
  const rotW = Math.abs(baseW * Math.cos(rotRad)) + Math.abs(baseH * Math.sin(rotRad));
  const rotH = Math.abs(baseW * Math.sin(rotRad)) + Math.abs(baseH * Math.cos(rotRad));

  const outlinePx = outline.width > 0 ? Math.max(1, Math.round(outline.width * baseScale)) : 0;
  const shadowPad = dropShadow.enabled
    ? Math.ceil(
        (dropShadow.blur + Math.max(Math.abs(dropShadow.offsetX), Math.abs(dropShadow.offsetY))) *
          baseScale
      )
    : 0;
  const stageMargin =
    backdropMode === 'canvas' && doc
      ? Math.max(Math.round(Math.min(baseW, baseH) * 0.12), outlinePx, shadowPad)
      : showOriginal
      ? 0
      : Math.max(outlinePx, shadowPad);

  const previewW = Math.ceil(rotW) + stageMargin * 2;
  const previewH = Math.ceil(rotH) + stageMargin * 2;
  const localScale = baseW / Math.max(1, layer.width);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== previewW || canvas.height !== previewH) {
      canvas.width = previewW;
      canvas.height = previewH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const insetX = (previewW - baseW) / 2;
    const insetY = (previewH - baseH) / 2;

    ctx.clearRect(0, 0, previewW, previewH);
    drawEditorPreviewBackdrop(
      ctx,
      previewW,
      previewH,
      doc,
      layer,
      insetX,
      insetY,
      baseW,
      baseH,
      backdropCanvas,
      backdropMode
    );

    const effectiveLayer: FrameLayer = showOriginal
      ? layer
      : {
          ...layer,
          cells,
          gap,
          cornerRadius,
          backgroundColor,
          filters,
          flipX,
          flipY,
          rotation,
          opacity,
          blendMode,
          outline: outline.width > 0 ? outline : undefined,
          dropShadow: dropShadow.enabled ? dropShadow : undefined,
        };

    const drawSubjectUnrotated = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      targetCtx.scale(localScale, localScale);
      drawFrameLayer(targetCtx, { ...effectiveLayer, outline: undefined }, () =>
        setRenderTick((t) => t + 1)
      );
      targetCtx.restore();
    };

    ctx.save();
    ctx.globalAlpha = showOriginal ? 1 : opacity;
    ctx.globalCompositeOperation = showOriginal ? 'source-over' : blendMode;
    if (!showOriginal && dropShadow.enabled) {
      ctx.shadowColor = dropShadow.color;
      ctx.shadowBlur = Math.max(0, dropShadow.blur * localScale);
      ctx.shadowOffsetX = dropShadow.offsetX * localScale;
      ctx.shadowOffsetY = dropShadow.offsetY * localScale;
    }

    ctx.translate(previewW / 2, previewH / 2);
    if (effectiveLayer.rotation !== 0) {
      ctx.rotate((effectiveLayer.rotation * Math.PI) / 180);
    }
    if (effectiveLayer.flipX || effectiveLayer.flipY) {
      ctx.scale(effectiveLayer.flipX ? -1 : 1, effectiveLayer.flipY ? -1 : 1);
    }
    ctx.translate(-baseW / 2, -baseH / 2);

    if (!showOriginal && outlinePx > 0) {
      const stickerCanvas = getStickerOutlinedCanvas(
        `preview-frame-${layer.id}-${gap}-${cornerRadius}-${JSON.stringify(backgroundColor)}-${cells.map((c) => `${c.srcDataUrl?.length ?? 0}:${c.zoom ?? 1}:${c.offsetX ?? 0}:${c.offsetY ?? 0}`).join('|')}`,
        baseW,
        baseH,
        outlinePx,
        outline.color,
        drawSubjectUnrotated,
        () => setRenderTick((t) => t + 1)
      );
      const pad = (stickerCanvas.width - baseW) / 2;
      ctx.drawImage(stickerCanvas, -pad, -pad);
    } else {
      drawSubjectUnrotated(ctx);
    }
    ctx.restore();

    if (!showOriginal && activeCell) {
      const rect = computeFrameCellRect(effectiveLayer, activeCell);
      ctx.save();
      ctx.translate(previewW / 2, previewH / 2);
      if (effectiveLayer.rotation !== 0) {
        ctx.rotate((effectiveLayer.rotation * Math.PI) / 180);
      }
      if (effectiveLayer.flipX || effectiveLayer.flipY) {
        ctx.scale(effectiveLayer.flipX ? -1 : 1, effectiveLayer.flipY ? -1 : 1);
      }
      ctx.translate(-baseW / 2, -baseH / 2);
      ctx.scale(localScale, localScale);
      traceFrameCellPath(ctx, rect, activeCell.shape, effectiveLayer.cornerRadius);
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 3 / Math.max(0.2, localScale);
      ctx.setLineDash([8 / Math.max(0.2, localScale), 5 / Math.max(0.2, localScale)]);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    layer,
    doc,
    backdropCanvas,
    backdropMode,
    backdropTick,
    cells,
    gap,
    cornerRadius,
    backgroundColor,
    filters,
    flipX,
    flipY,
    rotation,
    opacity,
    blendMode,
    outline,
    dropShadow,
    showOriginal,
    activeCell,
    renderTick,
    previewW,
    previewH,
    baseW,
    baseH,
    localScale,
    outlinePx,
  ]);

  const triggerPickPhoto = (cellId: string) => {
    pendingCellIdRef.current = cellId;
    fileInputRef.current?.click();
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = pendingCellIdRef.current ?? activeCell?.id;
    pendingCellIdRef.current = null;
    if (!file || !targetId || !file.type.startsWith('image/')) return;
    const dataUrl = await fileToDataUrl(file);
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 800, h: img.naturalHeight || 800 });
      img.onerror = () => resolve({ w: 800, h: 800 });
      img.src = dataUrl;
    });
    setCells((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              srcDataUrl: dataUrl,
              naturalWidth: dims.w,
              naturalHeight: dims.h,
              zoom: 1,
              offsetX: 0,
              offsetY: 0,
            }
          : c
      )
    );
    setSelectedCellId(targetId);
  };

  const updateCell = (cellId: string, patch: Partial<FrameCell>) => {
    setCells((prev) => prev.map((c) => (c.id === cellId ? { ...c, ...patch } : c)));
  };

  const findCellAtClientPoint = (clientX: number, clientY: number): FrameCell | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cx = ((clientX - rect.left) / Math.max(1, rect.width)) * previewW;
    const cy = ((clientY - rect.top) / Math.max(1, rect.height)) * previewH;

    const dx = cx - previewW / 2;
    const dy = cy - previewH / 2;
    const rad = (-rotation * Math.PI) / 180;
    let lx = (dx * Math.cos(rad) - dy * Math.sin(rad) + baseW / 2) / Math.max(0.01, localScale);
    let ly = (dx * Math.sin(rad) + dy * Math.cos(rad) + baseH / 2) / Math.max(0.01, localScale);
    if (flipX) lx = layer.width - lx;
    if (flipY) ly = layer.height - ly;

    const tempFrame: FrameLayer = {
      ...layer,
      cells,
      gap,
      cornerRadius,
      backgroundColor,
    };
    for (const c of cells) {
      const r = computeFrameCellRect(tempFrame, c);
      if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
        return c;
      }
    }
    return null;
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    const hit = findCellAtClientPoint(e.clientX, e.clientY);
    if (!hit) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const wasSelected = hit.id === selectedCellId;
    setSelectedCellId(hit.id);

    const now = Date.now();
    const isDouble =
      !!lastTapRef.current &&
      lastTapRef.current.cellId === hit.id &&
      now - lastTapRef.current.time < 320;
    lastTapRef.current = { cellId: hit.id, time: now };

    if (isDouble) {
      lastTapRef.current = null;
      triggerPickPhoto(hit.id);
      return;
    }

    if (hit.srcDataUrl) {
      dragPanRef.current = {
        cellId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: hit.offsetX ?? 0,
        origOffsetY: hit.offsetY ?? 0,
        moved: false,
      };
    } else if (wasSelected) {
      dragPanRef.current = {
        cellId: hit.id,
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: 0,
        origOffsetY: 0,
        moved: false,
      };
    }
  };

  const handlePreviewPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragPanRef.current;
    if (!st) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) < 4) return;
    st.moved = true;
    const cell = cells.find((c) => c.id === st.cellId);
    if (!cell?.srcDataUrl) return;
    const normDx = dx / Math.max(80, baseW * (cell.w || 1));
    const normDy = dy / Math.max(80, baseH * (cell.h || 1));
    updateCell(st.cellId, {
      offsetX: Math.max(-0.5, Math.min(0.5, Math.round((st.origOffsetX + normDx) * 100) / 100)),
      offsetY: Math.max(-0.5, Math.min(0.5, Math.round((st.origOffsetY + normDy) * 100) / 100)),
    });
  };

  const handlePreviewPointerUp = () => {
    const st = dragPanRef.current;
    dragPanRef.current = null;
    if (!st || st.moved) return;
    const cell = cells.find((c) => c.id === st.cellId);
    if (cell && !cell.srcDataUrl) {
      triggerPickPhoto(cell.id);
    }
  };

  // Per-tab scoped Reset against initialRef.current
  const handleResetCurrentTab = () => {
    const init = initialRef.current;
    if (tab === 'slots') {
      setCells(cloneObj(init.cells));
    } else if (tab === 'layout') {
      setGap(init.gap);
      setCornerRadius(init.cornerRadius);
      setBackgroundColor(cloneObj(init.backgroundColor));
      setFlipX(init.flipX);
      setFlipY(init.flipY);
      setRotation(init.rotation);
    } else if (tab === 'adjust') {
      setFilters({ ...init.filters });
    } else if (tab === 'fx') {
      setOpacity(init.opacity);
      setBlendMode(init.blendMode);
      setOutline(cloneObj(init.outline));
      setDropShadow({ ...init.dropShadow });
    }
  };

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    onApply({
      cells,
      gap,
      cornerRadius,
      backgroundColor,
      filters,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
      outline: outline.width > 0 ? outline : undefined,
      dropShadow: dropShadow.enabled ? dropShadow : undefined,
    });
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  useBackHandler(true, handleConfirm, 52);

  const hasMat = !isTransparentPaint(backgroundColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleConfirm();
      }}
    >
      <div
        className="w-full md:max-w-2xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Top-Right Reset */}
        <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 gap-1.5 sm:gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              Photo Frame &amp; Collage Editor
            </h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              Tap a slot to insert photo, drag to pan, tap outside to confirm
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {doc && (
              <button
                type="button"
                onClick={() => setBackdropMode((m) => (m === 'canvas' ? 'checker' : 'canvas'))}
                className={`min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium ${
                  backdropMode === 'canvas'
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
                title="Toggle canvas backdrop behind frame"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {backdropMode === 'canvas' ? 'Backdrop' : 'Checker'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewZoom((z) => (Math.abs(z - 1) < 0.03 ? 2 : 1))}
              className={`min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium ${
                Math.abs(previewZoom - 1) >= 0.03
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
              title="Toggle 2x / Fit preview zoom"
            >
              <ZoomIn className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {Math.abs(previewZoom - 1) < 0.03 ? 'Fit' : `${Math.round(previewZoom * 100)}%`}
              </span>
            </button>
            <button
              type="button"
              onClick={handleResetCurrentTab}
              className="min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              title={`Reset ${tab} tab`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Confirm and close frame editor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable, Scrollable Full-Frame Interactive Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          onConfirm={handleConfirm}
          confirmOnlyOnBackdrop={true}
          onPinchStart={() => {
            dragPanRef.current = null;
            lastTapRef.current = null;
          }}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0"
        >
          {({ width, height }) => (
            <canvas
              ref={canvasRef}
              onPointerDown={handlePreviewPointerDown}
              onPointerMove={handlePreviewPointerMove}
              onPointerUp={handlePreviewPointerUp}
              onPointerCancel={handlePreviewPointerUp}
              style={{ width, height }}
              className="block rounded-lg shadow-sm cursor-pointer touch-none"
            />
          )}
        </EditorPreviewStage>

        {/* Controls */}
        <div className="flex-1 min-h-0 p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'slots', label: 'Slots' },
                { id: 'layout', label: 'Layout' },
                { id: 'adjust', label: 'Adjust' },
                { id: 'fx', label: 'FX & Blend' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'slots' && activeCell && (
            <div className="space-y-3">
              {cells.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {cells.map((cell, idx) => {
                    const isSelected = cell.id === activeCell.id;
                    return (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={() => setSelectedCellId(cell.id)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            cell.srcDataUrl ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        Slot {idx + 1}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    {cells.length > 1
                      ? `Slot ${cells.findIndex((c) => c.id === activeCell.id) + 1}`
                      : 'Frame Photo'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerPickPhoto(activeCell.id)}
                      className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      {activeCell.srcDataUrl ? 'Replace Photo' : 'Add Photo'}
                    </button>
                    {activeCell.srcDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          updateCell(activeCell.id, {
                            srcDataUrl: undefined,
                            naturalWidth: undefined,
                            naturalHeight: undefined,
                            zoom: 1,
                            offsetX: 0,
                            offsetY: 0,
                          })
                        }
                        className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-red-600 flex items-center justify-center"
                        title="Clear photo"
                        aria-label="Clear photo"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {activeCell.srcDataUrl ? (
                  <div className="space-y-2 pt-1">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Photo Zoom</span>
                        <span className="font-mono tabular-nums">
                          {(activeCell.zoom ?? 1).toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={100}
                        max={250}
                        value={Math.round((activeCell.zoom ?? 1) * 100)}
                        onChange={(e) =>
                          updateCell(activeCell.id, { zoom: Number(e.target.value) / 100 })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Pan X</span>
                          <span className="font-mono tabular-nums">
                            {Math.round((activeCell.offsetX ?? 0) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={Math.round((activeCell.offsetX ?? 0) * 100)}
                          onChange={(e) =>
                            updateCell(activeCell.id, { offsetX: Number(e.target.value) / 100 })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Pan Y</span>
                          <span className="font-mono tabular-nums">
                            {Math.round((activeCell.offsetY ?? 0) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-50}
                          max={50}
                          value={Math.round((activeCell.offsetY ?? 0) * 100)}
                          onChange={(e) =>
                            updateCell(activeCell.id, { offsetY: Number(e.target.value) / 100 })
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Tap &ldquo;Add Photo&rdquo; or tap directly inside this slot on the frame above.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'layout' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Spacing</span>
                    <span className="font-mono tabular-nums">{gap}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={gap}
                    onChange={(e) => setGap(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Corner Radius</span>
                    <span className="font-mono tabular-nums">{cornerRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={cornerRadius}
                    onChange={(e) => setCornerRadius(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">Frame Mat Fill</div>
                <PaintSlotControl
                  title="Frame Mat Fill"
                  value={hasMat ? backgroundColor : '#FFFFFF'}
                  allowNone
                  isNone={!hasMat}
                  onSelectNone={() => setBackgroundColor('transparent')}
                  onChange={setBackgroundColor}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFlipX((v) => !v)}
                  className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1 text-xs font-medium ${
                    flipX ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" /> Flip H
                </button>
                <button
                  type="button"
                  onClick={() => setFlipY((v) => !v)}
                  className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1 text-xs font-medium ${
                    flipY ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <FlipVertical className="w-4 h-4" /> Flip V
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="min-h-[40px] rounded-xl border border-slate-200 flex items-center justify-center gap-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCw className="w-4 h-4" /> 90°
                </button>
              </div>
            </div>
          )}

          {tab === 'adjust' && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-1.5">
                {PHOTO_FILTER_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setFilters({ ...DEFAULT_FILTERS, ...p.patch })}
                    className="py-2 px-2 rounded-xl border border-slate-200 bg-white hover:border-blue-600 text-xs font-medium text-slate-800 truncate"
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'brightness', label: 'Brightness', min: 20, max: 200, unit: '%' },
                    { key: 'contrast', label: 'Contrast', min: 20, max: 200, unit: '%' },
                    { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                    { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                    { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                    { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                  ] as const
                ).map((s) => (
                  <div key={s.key}>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                      <span>{s.label}</span>
                      <span className="font-mono tabular-nums">
                        {filters[s.key]}
                        {s.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={filters[s.key]}
                      onChange={(e) =>
                        setFilters((f) => ({ ...f, [s.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'fx' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Opacity</span>
                    <span className="font-mono tabular-nums">{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(opacity * 100)}
                    onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Blend Mode
                  </label>
                  <select
                    value={blendMode}
                    onChange={(e) => setBlendMode(e.target.value as BlendMode)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
                  >
                    {BLEND_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Sticker Border &amp; Drop Shadow
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOutline({ width: 12, color: '#FFFFFF' });
                      setDropShadow({
                        enabled: true,
                        color: 'rgba(15, 23, 42, 0.28)',
                        blur: 16,
                        offsetX: 0,
                        offsetY: 8,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-600 text-[11px] font-semibold text-blue-600 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" /> White Sticker
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mb-0.5">
                    <span>Border Width</span>
                    <span className="font-mono tabular-nums">{outline.width}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={outline.width}
                    onChange={(e) =>
                      setOutline((prev) => ({ ...prev, width: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-600"
                  />
                </div>

                {outline.width > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-600">Border Fill</div>
                    <PaintSlotControl
                      title="Sticker Border Fill"
                      value={outline.color}
                      palettes={palettes}
                      onSaveToPalette={onSaveToPalette}
                      onRemoveFromPalette={onRemoveFromPalette}
                      onChange={(next) => setOutline((prev) => ({ ...prev, color: next }))}
                    />
                  </div>
                )}

                <label className="flex items-center justify-between text-xs font-medium text-slate-700 pt-1 border-t border-slate-200">
                  <span>Drop Shadow</span>
                  <input
                    type="checkbox"
                    checked={dropShadow.enabled}
                    onChange={(e) =>
                      setDropShadow((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>

                {dropShadow.enabled && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-600">Shadow Color</span>
                      <ColorPickerButton
                        compact
                        title="Shadow Color"
                        value={dropShadow.color}
                        allowOpacity={true}
                        palettes={palettes}
                        onSaveToPalette={(hex) => onSaveToPalette(hex)}
                        onChange={(color) => setDropShadow((prev) => ({ ...prev, color }))}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-600">
                          <span>Blur</span>
                          <span className="font-mono tabular-nums">{dropShadow.blur}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={48}
                          value={dropShadow.blur}
                          onChange={(e) =>
                            setDropShadow((prev) => ({ ...prev, blur: Number(e.target.value) }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-600">
                          <span>Offset X</span>
                          <span className="font-mono tabular-nums">{dropShadow.offsetX}</span>
                        </div>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={dropShadow.offsetX}
                          onChange={(e) =>
                            setDropShadow((prev) => ({
                              ...prev,
                              offsetX: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-slate-600">
                          <span>Offset Y</span>
                          <span className="font-mono tabular-nums">{dropShadow.offsetY}</span>
                        </div>
                        <input
                          type="range"
                          min={-30}
                          max={30}
                          value={dropShadow.offsetY}
                          onChange={(e) =>
                            setDropShadow((prev) => ({
                              ...prev,
                              offsetY: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-1 pb-safe">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Apply Edits
            </button>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoFileChange}
      />
    </div>
  );
};
