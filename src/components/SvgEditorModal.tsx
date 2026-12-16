import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  FlipVertical,
  Layers,
  RotateCcw,
  RotateCw,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { paintFillFallbackColor, paintFillToCss } from '../data/palettes';
import { applyMaskPath, getStickerOutlinedCanvas } from '../engine/canvasRenderer';
import { buildCssFilterString, loadImageElement } from '../engine/imageProcessing';
import { applySvgRecoloring, extractSvgColors, svgMarkupToDataUrl } from '../engine/svgUtils';
import {
  BLEND_MODES,
  BlendMode,
  DesignDocument,
  GradientSpec,
  ImageFilters,
  LayerDropShadow,
  LayerMask,
  LayerOutline,
  PaintFill,
  SavedPalette,
  SvgAssetLayer,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { ColorGradientPicker, PaintSlotControl } from './ColorGradientPicker';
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

interface SvgEditorModalProps {
  layer: SvgAssetLayer;
  doc?: DesignDocument;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onApply: (patch: Partial<SvgAssetLayer>) => void;
  onClose: () => void;
}

const MASKS: Array<{ id: LayerMask; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'circle', label: 'Circle' },
  { id: 'pill', label: 'Pill' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'star', label: 'Star' },
  { id: 'arch', label: 'Arch' },
];

const cloneObj = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export const SvgEditorModal: React.FC<SvgEditorModalProps> = ({
  layer,
  doc,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onApply,
  onClose,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedSvgImgRef = useRef<HTMLImageElement | null>(null);

  const initialRef = useRef({
    colorMap: { ...layer.colorMap },
    monochromeTint: layer.monochromeTint,
    paintMap: cloneObj(layer.paintMap ?? {}),
    monochromePaint: layer.monochromePaint ? cloneObj(layer.monochromePaint) : null,
    flipX: layer.flipX,
    flipY: layer.flipY,
    rotation: layer.rotation,
    mask: layer.mask,
    filters: { ...layer.filters },
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    outline: layer.outline ? cloneObj(layer.outline) : { width: 0, color: '#FFFFFF' },
    dropShadow: layer.dropShadow
      ? { ...layer.dropShadow }
      : { enabled: false, color: 'rgba(15, 23, 42, 0.35)', blur: 18, offsetX: 0, offsetY: 10 },
  });

  const draftKey = `svg:${layer.id}`;
  const draftRef = useRef<{
    tab?: 'colors' | 'transform' | 'adjust' | 'blend';
    previewZoom?: number;
    backdropMode?: EditorBackdropMode;
    colorMap?: Record<string, string>;
    monochromeTint?: string | null;
    paintMap?: Record<string, PaintFill>;
    monochromePaint?: PaintFill | null;
    flipX?: boolean;
    flipY?: boolean;
    rotation?: number;
    mask?: LayerMask;
    filters?: ImageFilters;
    opacity?: number;
    blendMode?: BlendMode;
    outline?: LayerOutline;
    dropShadow?: LayerDropShadow;
    selectedSlot?: string;
  } | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const [tab, setTab] = useState<'colors' | 'transform' | 'adjust' | 'blend'>(
    draft?.tab ?? 'colors'
  );
  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [ready, setReady] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? (doc ? 'canvas' : 'checker')
  );

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  const [colorMap, setColorMap] = useState<Record<string, string>>(
    () => draft?.colorMap ?? { ...layer.colorMap }
  );
  const [monochromeTint, setMonochromeTint] = useState<string | null>(
    draft && 'monochromeTint' in draft ? draft.monochromeTint ?? null : layer.monochromeTint
  );
  const [paintMap, setPaintMap] = useState<Record<string, PaintFill>>(() =>
    cloneObj(draft?.paintMap ?? layer.paintMap ?? {})
  );
  const [monochromePaint, setMonochromePaint] = useState<PaintFill | null>(() =>
    draft && 'monochromePaint' in draft
      ? draft.monochromePaint
        ? cloneObj(draft.monochromePaint)
        : null
      : layer.monochromePaint
      ? cloneObj(layer.monochromePaint)
      : null
  );
  const [flipX, setFlipX] = useState<boolean>(draft?.flipX ?? layer.flipX);
  const [flipY, setFlipY] = useState<boolean>(draft?.flipY ?? layer.flipY);
  const [rotation, setRotation] = useState<number>(draft?.rotation ?? layer.rotation);
  const [mask, setMask] = useState<LayerMask>(draft?.mask ?? layer.mask);
  const [filters, setFilters] = useState<ImageFilters>(() =>
    draft?.filters ? { ...draft.filters } : { ...layer.filters }
  );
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

  const svgOriginalColors = useMemo(
    () => extractSvgColors(layer.originalSvgMarkup),
    [layer.originalSvgMarkup]
  );

  const [selectedSlot, setSelectedSlot] = useState<string>(
    draft?.selectedSlot ??
      (layer.monochromeTint || layer.monochromePaint
        ? '__tint__'
        : svgOriginalColors[0] ?? '__tint__')
  );

  useEffect(() => {
    saveEditorDraft(draftKey, {
      tab,
      previewZoom,
      backdropMode,
      colorMap,
      monochromeTint,
      paintMap,
      monochromePaint,
      flipX,
      flipY,
      rotation,
      mask,
      filters,
      opacity,
      blendMode,
      outline,
      dropShadow,
      selectedSlot,
    });
  }, [
    draftKey,
    tab,
    previewZoom,
    backdropMode,
    colorMap,
    monochromeTint,
    paintMap,
    monochromePaint,
    flipX,
    flipY,
    rotation,
    mask,
    filters,
    opacity,
    blendMode,
    outline,
    dropShadow,
    selectedSlot,
  ]);

  const liveSvgMarkup = useMemo(
    () =>
      showOriginal
        ? layer.originalSvgMarkup
        : applySvgRecoloring(
            layer.originalSvgMarkup,
            colorMap,
            monochromeTint,
            paintMap,
            monochromePaint
          ),
    [layer.originalSvgMarkup, colorMap, monochromeTint, paintMap, monochromePaint, showOriginal]
  );

  useEffect(() => {
    let active = true;
    const url = svgMarkupToDataUrl(liveSvgMarkup);
    loadImageElement(url)
      .then((img) => {
        if (!active) return;
        loadedSvgImgRef.current = img;
        setReady(true);
        setRenderTick((t) => t + 1);
      })
      .catch(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [liveSvgMarkup]);

  const maxDim = 900;
  const normScale = maxDim / Math.max(1, layer.width, layer.height);
  const innerW = Math.max(40, Math.round(layer.width * normScale));
  const innerH = Math.max(40, Math.round(layer.height * normScale));
  const previewScale = innerW / Math.max(1, layer.width);
  const effRot = showOriginal ? layer.rotation : rotation;
  const rotRad = (effRot * Math.PI) / 180;
  const rotW = Math.abs(innerW * Math.cos(rotRad)) + Math.abs(innerH * Math.sin(rotRad));
  const rotH = Math.abs(innerW * Math.sin(rotRad)) + Math.abs(innerH * Math.cos(rotRad));
  const outlinePx = outline.width > 0 ? Math.max(1, Math.round(outline.width * previewScale)) : 0;
  const shadowPad = dropShadow.enabled
    ? Math.ceil(
        (dropShadow.blur + Math.max(Math.abs(dropShadow.offsetX), Math.abs(dropShadow.offsetY))) *
          previewScale
      )
    : 0;
  const stageMargin =
    backdropMode === 'canvas' && doc
      ? Math.max(Math.round(Math.min(innerW, innerH) * 0.12), outlinePx, shadowPad)
      : Math.max(outlinePx, shadowPad);
  const previewW = Math.ceil(rotW) + stageMargin * 2;
  const previewH = Math.ceil(rotH) + stageMargin * 2;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const img = loadedSvgImgRef.current;
    if (!ready || !canvas || !img) return;

    const scale = previewScale;
    const w = previewW;
    const h = previewH;

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    const insetX = (w - innerW) / 2;
    const insetY = (h - innerH) / 2;

    drawEditorPreviewBackdrop(
      ctx,
      w,
      h,
      doc,
      layer,
      insetX,
      insetY,
      innerW,
      innerH,
      backdropCanvas,
      backdropMode
    );

    if (showOriginal) {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      if (layer.rotation !== 0) ctx.rotate((layer.rotation * Math.PI) / 180);
      if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      ctx.drawImage(img, -innerW / 2, -innerH / 2, innerW, innerH);
      ctx.restore();
      return;
    }

    const drawSubjectUnrotated = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      applyMaskPath(targetCtx, mask, innerW, innerH, 0);

      if (filters.tintStrength > 0) {
        const off = document.createElement('canvas');
        off.width = innerW;
        off.height = innerH;
        const octx = off.getContext('2d');
        if (octx) {
          octx.filter = buildCssFilterString(filters);
          octx.drawImage(img, 0, 0, innerW, innerH);
          octx.filter = 'none';
          octx.globalCompositeOperation = 'source-atop';
          octx.globalAlpha = filters.tintStrength / 100;
          octx.fillStyle = filters.tintColor;
          octx.fillRect(0, 0, innerW, innerH);
          targetCtx.drawImage(off, 0, 0);
        }
      } else {
        targetCtx.filter = buildCssFilterString(filters);
        targetCtx.drawImage(img, 0, 0, innerW, innerH);
      }
      targetCtx.restore();
    };

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = blendMode;
    if (dropShadow.enabled) {
      ctx.shadowColor = dropShadow.color;
      ctx.shadowBlur = Math.max(0, dropShadow.blur * scale);
      ctx.shadowOffsetX = dropShadow.offsetX * scale;
      ctx.shadowOffsetY = dropShadow.offsetY * scale;
    }

    ctx.translate(w / 2, h / 2);
    if (rotation !== 0) {
      ctx.rotate((rotation * Math.PI) / 180);
    }
    if (flipX || flipY) {
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    }
    ctx.translate(-innerW / 2, -innerH / 2);

    if (outlinePx > 0) {
      const stickerCanvas = getStickerOutlinedCanvas(
        `preview-svg-${layer.id}-${liveSvgMarkup.length}-${mask}-${JSON.stringify(filters)}`,
        innerW,
        innerH,
        outlinePx,
        outline.color,
        drawSubjectUnrotated,
        () => setRenderTick((t) => t + 1)
      );
      const pad = (stickerCanvas.width - innerW) / 2;
      ctx.drawImage(stickerCanvas, -pad, -pad);
    } else {
      drawSubjectUnrotated(ctx);
    }

    ctx.restore();
  }, [
    ready,
    layer,
    doc,
    backdropCanvas,
    backdropMode,
    backdropTick,
    renderTick,
    liveSvgMarkup,
    flipX,
    flipY,
    rotation,
    mask,
    filters,
    opacity,
    blendMode,
    outline,
    dropShadow,
    showOriginal,
    innerW,
    innerH,
    previewScale,
    outlinePx,
    previewW,
    previewH,
  ]);

  const isTintMode = selectedSlot === '__tint__';

  const getSlotPaint = (slot: string): PaintFill => {
    if (monochromePaint) return monochromePaint;
    if (monochromeTint) return { type: 'solid', color: monochromeTint };
    if (paintMap[slot]) return paintMap[slot];
    return { type: 'solid', color: colorMap[slot] ?? slot };
  };

  const activeSlotPaint: PaintFill = isTintMode
    ? monochromePaint ?? {
        type: 'solid',
        color: monochromeTint || svgOriginalColors[0] || '#2563EB',
      }
    : getSlotPaint(selectedSlot);

  const applyPaintToTarget = (nextPaint: PaintFill) => {
    if (isTintMode) {
      if (nextPaint.type === 'solid') {
        setMonochromeTint(nextPaint.color);
        setMonochromePaint(null);
      } else {
        setMonochromePaint(nextPaint);
        setMonochromeTint(null);
      }
      return;
    }

    setMonochromeTint(null);
    setMonochromePaint(null);
    if (nextPaint.type === 'solid') {
      setColorMap((prev) => ({ ...prev, [selectedSlot]: nextPaint.color }));
      setPaintMap((prev) => {
        if (!prev[selectedSlot]) return prev;
        const copy = { ...prev };
        delete copy[selectedSlot];
        return copy;
      });
    } else {
      setPaintMap((prev) => ({ ...prev, [selectedSlot]: nextPaint }));
      setColorMap((prev) => ({
        ...prev,
        [selectedSlot]: paintFillFallbackColor(nextPaint, selectedSlot),
      }));
    }
  };

  // Per-tab scoped Reset against initial state when modal opened
  const handleResetCurrentTab = () => {
    const init = initialRef.current;
    if (tab === 'colors') {
      setColorMap({ ...init.colorMap });
      setMonochromeTint(init.monochromeTint);
      setPaintMap(cloneObj(init.paintMap));
      setMonochromePaint(init.monochromePaint ? cloneObj(init.monochromePaint) : null);
    } else if (tab === 'transform') {
      setFlipX(init.flipX);
      setFlipY(init.flipY);
      setRotation(init.rotation);
      setMask(init.mask);
      setOutline(cloneObj(init.outline));
      setDropShadow({ ...init.dropShadow });
    } else if (tab === 'adjust') {
      setFilters({ ...init.filters });
    } else if (tab === 'blend') {
      setOpacity(init.opacity);
      setBlendMode(init.blendMode);
    }
  };

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    const nextMarkup = applySvgRecoloring(
      layer.originalSvgMarkup,
      colorMap,
      monochromeTint,
      paintMap,
      monochromePaint
    );
    onApply({
      colorMap,
      monochromeTint,
      paintMap: Object.keys(paintMap).length > 0 ? paintMap : undefined,
      monochromePaint,
      svgMarkup: nextMarkup,
      flipX,
      flipY,
      rotation,
      mask,
      filters,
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
            <h2 className="text-sm font-semibold text-slate-900 truncate">Vector & Asset Editor</h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              Tap preview or outside to confirm edits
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
                title="Toggle canvas backdrop behind asset"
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
              aria-label="Confirm and close vector editor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable, Scrollable Full-Asset Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          ready={ready}
          loadingLabel="Loading vector asset..."
          onConfirm={handleConfirm}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0"
        >
          {({ width, height }) => (
            <canvas
              ref={previewCanvasRef}
              style={{ width, height }}
              className="block rounded-lg"
            />
          )}
        </EditorPreviewStage>

        {/* Controls */}
        <div className="flex-1 min-h-0 p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'colors', label: 'Colors' },
                { id: 'transform', label: 'Transform' },
                { id: 'adjust', label: 'Adjust' },
                { id: 'blend', label: 'Blend' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === t.id ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'colors' && (
            <div className="space-y-3">
              {/* Slot Selector */}
              <div className="flex flex-wrap gap-1.5">
                {svgOriginalColors.map((orig) => {
                  const slotPaint = getSlotPaint(orig);
                  const active = selectedSlot === orig;
                  const labelText =
                    slotPaint.type === 'solid'
                      ? slotPaint.color
                      : slotPaint.type === 'gradient'
                      ? 'Gradient'
                      : slotPaint.texture.label || 'Texture';
                  return (
                    <button
                      key={orig}
                      type="button"
                      onClick={() => setSelectedSlot(orig)}
                      className={`min-h-[36px] px-2.5 py-1 rounded-xl border flex items-center gap-1.5 text-[11px] font-mono transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-md border border-slate-300 checkerboard-bg overflow-hidden shrink-0">
                        <span
                          className="block w-full h-full"
                          style={{ background: paintFillToCss(slotPaint) }}
                        />
                      </span>
                      <span className="truncate max-w-[84px]">{labelText}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedSlot('__tint__')}
                  className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-colors ${
                    isTintMode
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  All (Tint)
                </button>
              </div>

              <ColorGradientPicker
                label={isTintMode ? 'Tint Entire Asset' : `Slot ${selectedSlot}`}
                value={activeSlotPaint}
                onChange={applyPaintToTarget}
                palettes={palettes}
                onSaveToPalette={onSaveToPalette}
                onRemoveFromPalette={onRemoveFromPalette}
              />
            </div>
          )}

          {tab === 'transform' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setFlipX((v) => !v)}
                  className={`min-h-[42px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                    flipX
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" /> Flip H
                </button>
                <button
                  type="button"
                  onClick={() => setFlipY((v) => !v)}
                  className={`min-h-[42px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                    flipY
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipVertical className="w-4 h-4" /> Flip V
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="min-h-[42px] rounded-xl border border-slate-200 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCw className="w-4 h-4" /> Rotate 90°
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Rotation</span>
                  <span className="font-mono tabular-nums">{rotation}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={rotation}
                  onChange={(e) => setRotation(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Shape Mask</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {MASKS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMask(m.id)}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-medium ${
                        mask === m.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Sticker Border & Drop Shadow
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOutline({ width: 14, color: '#FFFFFF' });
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

          {tab === 'adjust' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Color Tint / Duotone</span>
                  <ColorPickerButton
                    compact
                    title="Tint Color"
                    value={filters.tintColor}
                    allowOpacity={false}
                    palettes={palettes}
                    onSaveToPalette={(hex) => onSaveToPalette(hex)}
                    onChange={(next) => setFilters((f) => ({ ...f, tintColor: next }))}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Tint Strength</span>
                  <span className="font-mono tabular-nums">{filters.tintStrength}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={filters.tintStrength}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, tintStrength: Number(e.target.value) }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              {(
                [
                  { key: 'brightness', label: 'Brightness', min: 20, max: 200, unit: '%' },
                  { key: 'contrast', label: 'Contrast', min: 20, max: 200, unit: '%' },
                  { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                  { key: 'hue', label: 'Hue Shift', min: -180, max: 180, unit: '°' },
                  { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                ] as const
              ).map((s) => (
                <div key={s.key}>
                  <div className="flex justify-between text-xs text-slate-600 mb-0.5">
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
          )}

          {tab === 'blend' && (
            <div className="space-y-3">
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Blend Mode</label>
                <select
                  value={blendMode}
                  onChange={(e) => setBlendMode(e.target.value as BlendMode)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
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
    </div>
  );
};
