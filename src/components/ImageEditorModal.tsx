import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal,
  FlipVertical,
  Layers,
  RotateCcw,
  RotateCw,
  Scissors,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { applyMaskPath, getStickerOutlinedCanvas } from '../engine/canvasRenderer';
import {
  analyzeAutoEnhanceFilters,
  buildCssFilterString,
  loadImageElement,
  PHOTO_FILTER_PRESETS,
} from '../engine/imageProcessing';
import {
  BLEND_MODES,
  BlendMode,
  DEFAULT_FILTERS,
  DesignDocument,
  GradientSpec,
  ImageFilters,
  ImageLayer,
  LayerDropShadow,
  LayerMask,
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

interface ImageEditorModalProps {
  layer: ImageLayer;
  doc?: DesignDocument;
  palettes?: SavedPalette[];
  onSaveToPalette?: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onApply: (patch: Partial<ImageLayer>) => void;
  onSwitchToCrop: (patch: Partial<ImageLayer>) => void;
  onSwitchToCutout: (patch: Partial<ImageLayer>) => void;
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

export const ImageEditorModal: React.FC<ImageEditorModalProps> = ({
  layer,
  doc,
  palettes = [],
  onSaveToPalette = () => {},
  onRemoveFromPalette,
  onApply,
  onSwitchToCrop,
  onSwitchToCutout,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const initialRef = useRef({
    filters: { ...layer.filters },
    cornerRadius: layer.cornerRadius,
    mask: layer.mask,
    flipX: layer.flipX,
    flipY: layer.flipY,
    rotation: layer.rotation,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    outline: layer.outline ? { ...layer.outline } : { width: 0, color: '#FFFFFF' },
    dropShadow: layer.dropShadow
      ? { ...layer.dropShadow }
      : { enabled: false, color: 'rgba(15, 23, 42, 0.35)', blur: 18, offsetX: 0, offsetY: 10 },
  });

  const draftKey = `image:${layer.id}`;
  const draftRef = useRef<{
    tab?: 'filters' | 'adjust' | 'frame' | 'blend';
    filters?: ImageFilters;
    cornerRadius?: number;
    mask?: LayerMask;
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

  const [tab, setTab] = useState<'filters' | 'adjust' | 'frame' | 'blend'>(
    draft?.tab ?? 'filters'
  );
  const [filters, setFilters] = useState<ImageFilters>(() =>
    draft?.filters ? { ...draft.filters } : { ...layer.filters }
  );
  const [cornerRadius, setCornerRadius] = useState<number>(
    draft?.cornerRadius ?? layer.cornerRadius
  );
  const [mask, setMask] = useState<LayerMask>(draft?.mask ?? layer.mask);
  const [flipX, setFlipX] = useState<boolean>(draft?.flipX ?? layer.flipX);
  const [flipY, setFlipY] = useState<boolean>(draft?.flipY ?? layer.flipY);
  const [rotation, setRotation] = useState<number>(draft?.rotation ?? layer.rotation);
  const [opacity, setOpacity] = useState<number>(draft?.opacity ?? layer.opacity);
  const [blendMode, setBlendMode] = useState<BlendMode>(draft?.blendMode ?? layer.blendMode);
  const [outline, setOutline] = useState<LayerOutline>(
    draft?.outline
      ? { ...draft.outline }
      : layer.outline
      ? { ...layer.outline }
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
  const [ready, setReady] = useState(false);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? (doc ? 'canvas' : 'checker')
  );
  const [renderTick, setRenderTick] = useState(0);
  const [autoEnhanceSummary, setAutoEnhanceSummary] = useState<string | null>(null);

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  useEffect(() => {
    saveEditorDraft(draftKey, {
      tab,
      filters,
      cornerRadius,
      mask,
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
    filters,
    cornerRadius,
    mask,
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

  useEffect(() => {
    let active = true;
    loadImageElement(layer.srcDataUrl)
      .then((img) => {
        if (!active) return;
        imgRef.current = img;
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(false);
      });
    return () => {
      active = false;
    };
  }, [layer.srcDataUrl]);

  const maxSide = 1200;
  const previewScale = Math.min(2, maxSide / Math.max(1, layer.width, layer.height));
  const innerW = Math.max(1, Math.round(layer.width * previewScale));
  const innerH = Math.max(1, Math.round(layer.height * previewScale));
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
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!ready || !img || !canvas) return;

    const scale = previewScale;
    const w = previewW;
    const h = previewH;

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const insetX = (w - innerW) / 2;
    const insetY = (h - innerH) / 2;
    const cropX = layer.crop?.x ?? 0;
    const cropY = layer.crop?.y ?? 0;
    const cropW = layer.crop?.w ?? 1;
    const cropH = layer.crop?.h ?? 1;
    const sx = cropX * img.naturalWidth;
    const sy = cropY * img.naturalHeight;
    const sw = Math.max(1, cropW * img.naturalWidth);
    const sh = Math.max(1, cropH * img.naturalHeight);

    ctx.clearRect(0, 0, w, h);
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
      ctx.translate(-innerW / 2, -innerH / 2);
      applyMaskPath(ctx, layer.mask, innerW, innerH, Math.round(layer.cornerRadius * scale));
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, innerW, innerH);
      ctx.restore();
      return;
    }

    const drawSubjectUnrotated = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      applyMaskPath(targetCtx, mask, innerW, innerH, Math.round(cornerRadius * scale));

      if (filters.tintStrength > 0) {
        const off = document.createElement('canvas');
        off.width = innerW;
        off.height = innerH;
        const octx = off.getContext('2d');
        if (octx) {
          octx.filter = buildCssFilterString(filters);
          octx.drawImage(img, sx, sy, sw, sh, 0, 0, innerW, innerH);
          octx.filter = 'none';
          octx.globalCompositeOperation = 'source-atop';
          octx.globalAlpha = filters.tintStrength / 100;
          octx.fillStyle = filters.tintColor;
          octx.fillRect(0, 0, innerW, innerH);
          targetCtx.drawImage(off, 0, 0, innerW, innerH);
        }
      } else {
        targetCtx.filter = buildCssFilterString(filters);
        targetCtx.drawImage(img, sx, sy, sw, sh, 0, 0, innerW, innerH);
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
        `preview-img-${layer.id}-${mask}-${cornerRadius}-${JSON.stringify(filters)}`,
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
    filters,
    cornerRadius,
    mask,
    flipX,
    flipY,
    rotation,
    opacity,
    blendMode,
    outline,
    dropShadow,
    showOriginal,
    previewScale,
    innerW,
    innerH,
    outlinePx,
    previewW,
    previewH,
  ]);

  const buildPatch = (): Partial<ImageLayer> => ({
    filters,
    cornerRadius,
    mask,
    flipX,
    flipY,
    rotation,
    opacity,
    blendMode,
    outline: outline.width > 0 ? outline : undefined,
    dropShadow: dropShadow.enabled ? dropShadow : undefined,
  });

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    onApply(buildPatch());
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  useBackHandler(true, handleConfirm, 52);

  const handleAutoEnhance = () => {
    const img = imgRef.current;
    if (!img) return;
    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const cw = Math.max(16, Math.round((img.naturalWidth || 256) * scale));
    const ch = Math.max(16, Math.round((img.naturalHeight || 256) * scale));
    const off = document.createElement('canvas');
    off.width = cw;
    off.height = ch;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, cw, ch);
    const data = ctx.getImageData(0, 0, cw, ch);
    const result = analyzeAutoEnhanceFilters(data);
    setFilters((prev) => ({ ...prev, ...result.patch }));
    setAutoEnhanceSummary(result.summary);
  };

  // Per-tab scoped reset against initial state when this edit session opened
  const handleResetCurrentTab = () => {
    const init = initialRef.current;
    setAutoEnhanceSummary(null);
    if (tab === 'filters') {
      setFilters({ ...init.filters });
    } else if (tab === 'adjust') {
      setFilters((prev) => ({
        ...prev,
        brightness: init.filters.brightness,
        contrast: init.filters.contrast,
        saturation: init.filters.saturation,
        hue: init.filters.hue,
        blur: init.filters.blur,
        sepia: init.filters.sepia,
        grayscale: init.filters.grayscale,
        invert: init.filters.invert,
      }));
    } else if (tab === 'frame') {
      setCornerRadius(init.cornerRadius);
      setMask(init.mask);
      setFlipX(init.flipX);
      setFlipY(init.flipY);
      setRotation(init.rotation);
      setOutline({ ...init.outline });
      setDropShadow({ ...init.dropShadow });
    } else if (tab === 'blend') {
      setOpacity(init.opacity);
      setBlendMode(init.blendMode);
    }
  };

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
            <h2 className="text-sm font-semibold text-slate-900 truncate">Photo Editor</h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              Tap preview or outside to confirm changes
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
                title="Toggle canvas backdrop behind photo"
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
              aria-label="Confirm and close photo editor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable, Scrollable Full-Image Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          ready={ready}
          loadingLabel="Loading full image..."
          onConfirm={handleConfirm}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0"
        >
          {({ width, height }) => (
            <canvas
              ref={canvasRef}
              style={{ width, height }}
              className="block rounded-lg shadow-sm"
            />
          )}
        </EditorPreviewStage>

        {/* Controls */}
        <div className="flex-1 min-h-0 p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'filters', label: 'Filters' },
                { id: 'adjust', label: 'Adjust' },
                { id: 'frame', label: 'Frame' },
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

          {tab === 'filters' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <button
                  type="button"
                  disabled={!ready}
                  onClick={handleAutoEnhance}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                  Auto Enhance (Tone &amp; White Balance)
                </button>
                {autoEnhanceSummary && (
                  <p className="text-[11px] text-slate-500 text-center">
                    Applied: {autoEnhanceSummary}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {PHOTO_FILTER_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => {
                      setAutoEnhanceSummary(null);
                      setFilters({ ...DEFAULT_FILTERS, ...p.patch });
                    }}
                    className="py-2.5 px-2 rounded-xl border border-slate-200 bg-white hover:border-blue-600 text-xs font-medium text-slate-800 truncate"
                  >
                    {p.name}
                  </button>
                ))}
              </div>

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
            </div>
          )}

          {tab === 'adjust' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'brightness', label: 'Brightness', min: 20, max: 200, unit: '%' },
                  { key: 'contrast', label: 'Contrast', min: 20, max: 200, unit: '%' },
                  { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                  { key: 'hue', label: 'Hue Shift', min: -180, max: 180, unit: '°' },
                  { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                  { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                  { key: 'invert', label: 'Invert', min: 0, max: 100, unit: '%' },
                ] as const
              ).map((slider) => (
                <div key={slider.key}>
                  <div className="flex justify-between text-xs text-slate-600 mb-0.5">
                    <span>{slider.label}</span>
                    <span className="font-mono tabular-nums">
                      {filters[slider.key]}
                      {slider.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    value={filters[slider.key]}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, [slider.key]: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-600"
                  />
                </div>
              ))}
            </div>
          )}

          {tab === 'frame' && (
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Corner Radius</span>
                  <span className="font-mono tabular-nums">{cornerRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Shape Mask</div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {MASKS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMask(m.id)}
                      className={`py-2 px-1 rounded-lg border text-[11px] font-medium ${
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

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSwitchToCrop(buildPatch())}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                >
                  <Crop className="w-4 h-4 text-blue-600" /> Crop Image
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchToCutout(buildPatch())}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
                >
                  <Scissors className="w-4 h-4 text-blue-600" /> Remove BG
                </button>
              </div>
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
              disabled={!ready}
              onClick={handleConfirm}
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Apply Edits
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
