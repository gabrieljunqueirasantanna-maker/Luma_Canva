import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  FlipVertical,
  Layers,
  RotateCcw,
  RotateCw,
  Shapes,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { createCanvasFillStyle } from '../data/palettes';
import {
  applyMaskPath,
  drawShapePath,
} from '../engine/canvasRenderer';
import { buildCssFilterString } from '../engine/imageProcessing';
import {
  clearEditorDraft,
  loadEditorDraft,
  saveEditorDraft,
} from '../services/sessionState';
import {
  AnyPaint,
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
  ShapeKind,
  ShapeLayer,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { ColorGradientPicker, PaintSlotControl } from './ColorGradientPicker';
import { EditorPreviewStage } from './EditorPreviewStage';
import {
  EditorBackdropMode,
  drawEditorPreviewBackdrop,
  useDocumentBackdropCanvas,
} from './editorBackdropUtils';
import { ColorPickerButton } from './StudioColorPickerModal';

interface ShapeEditorModalProps {
  layer: ShapeLayer;
  doc?: DesignDocument;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onApply: (patch: Partial<ShapeLayer>) => void;
  onClose: () => void;
}

const SHAPE_KINDS: Array<{ id: ShapeKind; label: string }> = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'circle', label: 'Circle' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'star', label: 'Star' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'badge', label: 'Badge Pill' },
  { id: 'blob', label: 'Organic' },
  { id: 'line', label: 'Divider' },
];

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

export const ShapeEditorModal: React.FC<ShapeEditorModalProps> = ({
  layer,
  doc,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onApply,
  onClose,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const initialRef = useRef({
    shapeKind: layer.shapeKind,
    fill: cloneObj(layer.fill) as PaintFill,
    strokeColor: cloneObj(layer.strokeColor) as AnyPaint,
    strokeWidth: layer.strokeWidth,
    cornerRadius: layer.cornerRadius,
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

  const draftKey = `shape:${layer.id}`;
  const draftRef = useRef<{
    tab?: 'fill' | 'stroke' | 'style' | 'adjust';
    previewZoom?: number;
    backdropMode?: EditorBackdropMode;
    shapeKind?: ShapeKind;
    fill?: PaintFill;
    strokeColor?: AnyPaint;
    strokeWidth?: number;
    cornerRadius?: number;
    flipX?: boolean;
    flipY?: boolean;
    rotation?: number;
    mask?: LayerMask;
    filters?: ImageFilters;
    opacity?: number;
    blendMode?: BlendMode;
    outline?: LayerOutline;
    dropShadow?: LayerDropShadow;
  } | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const [tab, setTab] = useState<'fill' | 'stroke' | 'style' | 'adjust'>(draft?.tab ?? 'fill');
  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? (doc ? 'canvas' : 'checker')
  );

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  const [shapeKind, setShapeKind] = useState<ShapeKind>(draft?.shapeKind ?? layer.shapeKind);
  const [fill, setFill] = useState<PaintFill>(() => cloneObj(draft?.fill ?? layer.fill));
  const [strokeColor, setStrokeColor] = useState<AnyPaint>(() =>
    cloneObj(draft?.strokeColor ?? layer.strokeColor)
  );
  const [strokeWidth, setStrokeWidth] = useState<number>(draft?.strokeWidth ?? layer.strokeWidth);
  const [cornerRadius, setCornerRadius] = useState<number>(
    draft?.cornerRadius ?? layer.cornerRadius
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

  useEffect(() => {
    saveEditorDraft(draftKey, {
      tab,
      previewZoom,
      backdropMode,
      shapeKind,
      fill,
      strokeColor,
      strokeWidth,
      cornerRadius,
      flipX,
      flipY,
      rotation,
      mask,
      filters,
      opacity,
      blendMode,
      outline,
      dropShadow,
    });
  }, [
    draftKey,
    tab,
    previewZoom,
    backdropMode,
    shapeKind,
    fill,
    strokeColor,
    strokeWidth,
    cornerRadius,
    flipX,
    flipY,
    rotation,
    mask,
    filters,
    opacity,
    blendMode,
    outline,
    dropShadow,
  ]);

  const maxDim = 900;
  const normScale = maxDim / Math.max(1, layer.width, layer.height);
  const innerW = Math.max(40, Math.round(layer.width * normScale));
  const innerH = Math.max(24, Math.round(layer.height * normScale));
  const previewScale = innerW / Math.max(1, layer.width);
  const effRot = showOriginal ? layer.rotation : rotation;
  const rotRad = (effRot * Math.PI) / 180;
  const rotW = Math.abs(innerW * Math.cos(rotRad)) + Math.abs(innerH * Math.sin(rotRad));
  const rotH = Math.abs(innerW * Math.sin(rotRad)) + Math.abs(innerH * Math.cos(rotRad));
  const strokePx = strokeWidth > 0 ? Math.max(1, strokeWidth * previewScale) : 0;
  const outlinePx = outline.width > 0 ? Math.max(1, Math.round(outline.width * previewScale)) : 0;
  const shadowPad = dropShadow.enabled
    ? Math.ceil(
        (dropShadow.blur + Math.max(Math.abs(dropShadow.offsetX), Math.abs(dropShadow.offsetY))) *
          previewScale
      )
    : 0;
  const extraEdgePad = Math.max(Math.ceil(strokePx / 2), outlinePx, shadowPad);
  const stageMargin =
    backdropMode === 'canvas' && doc
      ? Math.max(Math.round(Math.min(innerW, innerH) * 0.16), extraEdgePad, 28)
      : Math.max(extraEdgePad, 20);
  const previewW = Math.ceil(rotW) + stageMargin * 2;
  const previewH = Math.ceil(rotH) + stageMargin * 2;

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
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

    const activeLayer: ShapeLayer = showOriginal
      ? {
          ...layer,
          width: innerW,
          height: innerH,
          strokeWidth: layer.strokeWidth * previewScale,
          cornerRadius: layer.cornerRadius * previewScale,
          outline: layer.outline
            ? { ...layer.outline, width: layer.outline.width * previewScale }
            : undefined,
          dropShadow: layer.dropShadow
            ? {
                ...layer.dropShadow,
                blur: layer.dropShadow.blur * previewScale,
                offsetX: layer.dropShadow.offsetX * previewScale,
                offsetY: layer.dropShadow.offsetY * previewScale,
              }
            : undefined,
        }
      : {
          ...layer,
          shapeKind,
          fill,
          strokeColor,
          strokeWidth: strokeWidth * previewScale,
          cornerRadius: cornerRadius * previewScale,
          flipX,
          flipY,
          rotation,
          mask,
          filters,
          opacity,
          blendMode,
          outline:
            outline.width > 0
              ? { ...outline, width: outline.width * previewScale }
              : undefined,
          dropShadow: dropShadow.enabled
            ? {
                ...dropShadow,
                blur: dropShadow.blur * previewScale,
                offsetX: dropShadow.offsetX * previewScale,
                offsetY: dropShadow.offsetY * previewScale,
              }
            : undefined,
          width: innerW,
          height: innerH,
        };

    const onAsync = () => setRenderTick((t) => t + 1);
    const activeOutlineW = Math.max(0, activeLayer.outline?.width ?? 0);

    const drawSubjectBody = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.save();
      drawShapePath(targetCtx, activeLayer);
      targetCtx.fillStyle = createCanvasFillStyle(
        targetCtx,
        activeLayer.fill,
        0,
        0,
        innerW,
        innerH,
        onAsync
      );
      targetCtx.fill();
      if (activeLayer.strokeWidth > 0) {
        targetCtx.strokeStyle = createCanvasFillStyle(
          targetCtx,
          activeLayer.strokeColor,
          0,
          0,
          innerW,
          innerH,
          onAsync
        );
        targetCtx.lineWidth = activeLayer.strokeWidth;
        targetCtx.stroke();
      }
      targetCtx.restore();
    };

    ctx.save();
    ctx.globalAlpha = activeLayer.opacity;
    ctx.globalCompositeOperation = activeLayer.blendMode;
    if (activeLayer.dropShadow?.enabled) {
      ctx.shadowColor = activeLayer.dropShadow.color;
      ctx.shadowBlur = Math.max(0, activeLayer.dropShadow.blur);
      ctx.shadowOffsetX = activeLayer.dropShadow.offsetX;
      ctx.shadowOffsetY = activeLayer.dropShadow.offsetY;
    }

    ctx.translate(w / 2, h / 2);
    if (activeLayer.rotation !== 0) {
      ctx.rotate((activeLayer.rotation * Math.PI) / 180);
    }
    if (activeLayer.flipX || activeLayer.flipY) {
      ctx.scale(activeLayer.flipX ? -1 : 1, activeLayer.flipY ? -1 : 1);
    }
    ctx.translate(-innerW / 2, -innerH / 2);

    applyMaskPath(ctx, activeLayer.mask, innerW, innerH, 0);

    if (activeLayer.filters.tintStrength > 0) {
      if (activeOutlineW > 0) {
        ctx.save();
        drawShapePath(ctx, activeLayer);
        ctx.strokeStyle = createCanvasFillStyle(
          ctx,
          activeLayer.outline?.color || '#FFFFFF',
          0,
          0,
          innerW,
          innerH,
          onAsync
        );
        ctx.lineWidth = activeOutlineW * 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }

      const off = document.createElement('canvas');
      off.width = innerW;
      off.height = innerH;
      const octx = off.getContext('2d');
      if (octx) {
        octx.filter = buildCssFilterString(activeLayer.filters);
        drawSubjectBody(octx);
        octx.filter = 'none';
        octx.globalCompositeOperation = 'source-atop';
        octx.globalAlpha = activeLayer.filters.tintStrength / 100;
        octx.fillStyle = activeLayer.filters.tintColor;
        octx.fillRect(0, 0, innerW, innerH);
        ctx.drawImage(off, 0, 0);
      } else {
        drawSubjectBody(ctx);
      }
    } else {
      ctx.filter = buildCssFilterString(activeLayer.filters);
      if (activeOutlineW > 0) {
        ctx.save();
        drawShapePath(ctx, activeLayer);
        ctx.strokeStyle = createCanvasFillStyle(
          ctx,
          activeLayer.outline?.color || '#FFFFFF',
          0,
          0,
          innerW,
          innerH,
          onAsync
        );
        ctx.lineWidth = activeOutlineW * 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
      drawSubjectBody(ctx);
    }

    ctx.restore();
  }, [
    layer,
    doc,
    backdropCanvas,
    backdropMode,
    backdropTick,
    renderTick,
    shapeKind,
    fill,
    strokeColor,
    strokeWidth,
    cornerRadius,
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
    previewW,
    previewH,
  ]);

  const handleResetCurrentTab = () => {
    const init = initialRef.current;
    if (tab === 'fill') {
      setShapeKind(init.shapeKind);
      setFill(cloneObj(init.fill));
    } else if (tab === 'stroke') {
      setStrokeColor(cloneObj(init.strokeColor));
      setStrokeWidth(init.strokeWidth);
      setCornerRadius(init.cornerRadius);
    } else if (tab === 'style') {
      setFlipX(init.flipX);
      setFlipY(init.flipY);
      setRotation(init.rotation);
      setMask(init.mask);
      setOutline(cloneObj(init.outline));
      setDropShadow({ ...init.dropShadow });
    } else if (tab === 'adjust') {
      setFilters({ ...init.filters });
      setOpacity(init.opacity);
      setBlendMode(init.blendMode);
    }
  };

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    const kindMeta = SHAPE_KINDS.find((k) => k.id === shapeKind);
    const shouldRename =
      shapeKind !== initialRef.current.shapeKind &&
      SHAPE_KINDS.some((k) => k.id === layer.name.toLowerCase() || k.label === layer.name);
    onApply({
      ...(shouldRename && kindMeta ? { name: kindMeta.label } : {}),
      shapeKind,
      fill,
      strokeColor,
      strokeWidth,
      cornerRadius,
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
          <div className="flex items-center gap-2 min-w-0">
            <Shapes className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">Shape Editor</h2>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                Tap preview or outside to confirm edits
              </p>
            </div>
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
                title="Toggle canvas backdrop behind shape"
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
              aria-label="Confirm and close shape editor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable, Scrollable Live Shape Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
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
        <div className="flex-1 min-h-0 p-3.5 sm:p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'fill', label: 'Shape & Fill' },
                { id: 'stroke', label: 'Stroke & Box' },
                { id: 'style', label: 'Style & FX' },
                { id: 'adjust', label: 'Adjust' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors truncate ${
                  tab === t.id ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'fill' && (
            <div className="space-y-3.5">
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-1.5">Shape Geometry</div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {SHAPE_KINDS.map((sk) => (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => setShapeKind(sk.id)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-semibold truncate transition-colors ${
                        shapeKind === sk.id
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sk.label}
                    </button>
                  ))}
                </div>
              </div>

              <ColorGradientPicker
                label="Shape Fill"
                value={fill}
                onChange={setFill}
                palettes={palettes}
                onSaveToPalette={onSaveToPalette}
                onRemoveFromPalette={onRemoveFromPalette}
              />
            </div>
          )}

          {tab === 'stroke' && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Border Stroke Fill
                </span>
                <PaintSlotControl
                  title="Shape Border Stroke"
                  value={strokeColor}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                  onChange={setStrokeColor}
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Stroke Width</span>
                  <span className="font-mono tabular-nums">{strokeWidth}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              {shapeKind === 'rect' ? (
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Corner Radius</span>
                    <span className="font-mono tabular-nums">{cornerRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={160}
                    value={cornerRadius}
                    onChange={(e) => setCornerRadius(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              ) : (
                <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  Corner radius applies when Shape Geometry is set to Rectangle (or use Shape Mask
                  in Style &amp; FX).
                </div>
              )}
            </div>
          )}

          {tab === 'style' && (
            <div className="space-y-3.5">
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
                  className="min-h-[42px] rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 text-xs font-semibold"
                >
                  <RotateCw className="w-4 h-4" /> +90°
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
                  value={((rotation % 360) + 360) % 360}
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
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sticker Border & Drop Shadow */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Sticker Border &amp; Drop Shadow
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setOutline({ width: 12, color: '#FFFFFF' });
                      setDropShadow({
                        enabled: true,
                        color: 'rgba(15,23,42,0.35)',
                        blur: 18,
                        offsetX: 0,
                        offsetY: 8,
                      });
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-semibold flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> White Sticker
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-600">
                      Border ({outline.width}px)
                    </span>
                  </div>
                  <PaintSlotControl
                    title="Sticker Border"
                    value={outline.color}
                    palettes={palettes}
                    onSaveToPalette={onSaveToPalette}
                    onRemoveFromPalette={onRemoveFromPalette}
                    onChange={(next) =>
                      setOutline((prev) => ({
                        width: prev.width || 10,
                        color: next,
                      }))
                    }
                  />
                  <input
                    type="range"
                    min={0}
                    max={32}
                    value={outline.width}
                    onChange={(e) =>
                      setOutline((prev) => ({ ...prev, width: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-600"
                  />
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                  <span className="text-[11px] font-medium text-slate-700">Drop Shadow</span>
                  <div className="flex items-center gap-2">
                    <ColorPickerButton
                      compact
                      title="Drop Shadow Color"
                      allowOpacity
                      value={dropShadow.color}
                      palettes={palettes}
                      onSaveToPalette={onSaveToPalette}
                      onRemoveFromPalette={onRemoveFromPalette}
                      onChange={(next) =>
                        setDropShadow((prev) => ({ ...prev, color: next, enabled: true }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDropShadow((prev) => ({ ...prev, enabled: !prev.enabled }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border ${
                        dropShadow.enabled
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {dropShadow.enabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
                {dropShadow.enabled && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-500">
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
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Offset X</span>
                        <span className="font-mono tabular-nums">{dropShadow.offsetX}</span>
                      </div>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={dropShadow.offsetX}
                        onChange={(e) =>
                          setDropShadow((prev) => ({ ...prev, offsetX: Number(e.target.value) }))
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Offset Y</span>
                        <span className="font-mono tabular-nums">{dropShadow.offsetY}</span>
                      </div>
                      <input
                        type="range"
                        min={-30}
                        max={30}
                        value={dropShadow.offsetY}
                        onChange={(e) =>
                          setDropShadow((prev) => ({ ...prev, offsetY: Number(e.target.value) }))
                        }
                        className="w-full accent-blue-600"
                      />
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
                  <span className="text-xs font-semibold text-slate-700">
                    Color Tint / Duotone
                  </span>
                  <ColorPickerButton
                    compact
                    title="Color Tint"
                    allowOpacity={false}
                    value={filters.tintColor}
                    palettes={palettes}
                    onSaveToPalette={onSaveToPalette}
                    onRemoveFromPalette={onRemoveFromPalette}
                    onChange={(next) => setFilters((f) => ({ ...f, tintColor: next }))}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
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
                  { key: 'hue', label: 'Hue Rotate', min: -180, max: 180, unit: '°' },
                  { key: 'blur', label: 'Blur', min: 0, max: 20, unit: 'px' },
                  { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                  { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                  { key: 'invert', label: 'Invert', min: 0, max: 100, unit: '%' },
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

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Layer Opacity</span>
                    <span className="font-mono tabular-nums">{Math.round(opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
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
