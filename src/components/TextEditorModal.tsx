import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  FlipHorizontal,
  FlipVertical,
  Layers,
  RotateCcw,
  RotateCw,
  Type,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AssetAttributionInfo,
  getBadgeColorClasses,
  getCustomFontAttribution,
  getOpenSourceFontAttribution,
} from '../data/attributions';
import {
  BUNDLED_OPEN_SOURCE_FONTS,
  FONT_GROUP_CATEGORIES,
  ensureOpenSourceFontLoaded,
} from '../data/fonts';
import { isTransparentPaint } from '../data/palettes';
import { applyMaskPath, drawTextLayer, measureTextLayerHeight } from '../engine/canvasRenderer';
import {
  AnyPaint,
  BLEND_MODES,
  BlendMode,
  CustomFontRecord,
  DesignDocument,
  GradientSpec,
  LayerMask,
  PaintFill,
  SavedPalette,
  TextEffectKind,
  TextEffectSpec,
  TextLayer,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { AttributionModal } from './AttributionModal';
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

interface TextEditorModalProps {
  layer: TextLayer;
  doc?: DesignDocument;
  customFonts: CustomFontRecord[];
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onApply: (patch: Partial<TextLayer>) => void;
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

const CURVE_PRESETS = [
  { label: 'Flat', deg: 0 },
  { label: 'Arch', deg: 120 },
  { label: 'Half', deg: 180 },
  { label: 'Circle', deg: 355 },
  { label: 'Smile', deg: -140 },
] as const;

const TEXT_EFFECTS: Array<{ id: TextEffectKind; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'lift', label: 'Lift' },
  { id: 'hollow', label: 'Hollow' },
  { id: 'echo', label: 'Echo' },
  { id: 'splice', label: 'Splice' },
  { id: 'neon', label: 'Neon' },
  { id: 'glitch', label: 'Glitch' },
];

const clonePaint = <T,>(val: T): T => JSON.parse(JSON.stringify(val));

export const TextEditorModal: React.FC<TextEditorModalProps> = ({
  layer,
  doc,
  customFonts,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onApply,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const initialRef = useRef({
    content: layer.content,
    fontFamily: layer.fontFamily,
    fontSize: layer.fontSize,
    fontWeight: layer.fontWeight,
    fontStyle: layer.fontStyle,
    underline: layer.underline,
    uppercase: layer.uppercase,
    textAlign: layer.textAlign,
    lineHeight: layer.lineHeight,
    letterSpacing: layer.letterSpacing,
    fill: clonePaint(layer.fill),
    strokeColor: clonePaint(layer.strokeColor),
    strokeWidth: layer.strokeWidth,
    shadowColor: layer.shadowColor,
    shadowBlur: layer.shadowBlur,
    backgroundColor: clonePaint(layer.backgroundColor),
    backgroundPadding: layer.backgroundPadding,
    curveAngle: layer.curveAngle ?? 0,
    curveStartAngle: layer.curveStartAngle ?? 0,
    height: layer.height,
    textEffect: layer.textEffect
      ? clonePaint(layer.textEffect)
      : { kind: 'none' as TextEffectKind, intensity: 65, offset: 6, accentColor: '#38BDF8' },
    mask: layer.mask,
    flipX: layer.flipX,
    flipY: layer.flipY,
    rotation: layer.rotation,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
  });

  const draftKey = `text:${layer.id}`;
  const draftRef = useRef<{
    tab?: 'text' | 'arch' | 'style' | 'fx';
    previewZoom?: number;
    backdropMode?: EditorBackdropMode;
    content?: string;
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: number;
    fontStyle?: 'normal' | 'italic';
    underline?: boolean;
    uppercase?: boolean;
    textAlign?: 'left' | 'center' | 'right';
    lineHeight?: number;
    letterSpacing?: number;
    fill?: PaintFill;
    strokeColor?: AnyPaint;
    strokeWidth?: number;
    shadowColor?: string;
    shadowBlur?: number;
    backgroundColor?: AnyPaint;
    backgroundPadding?: number;
    curveAngle?: number;
    curveStartAngle?: number;
    boxHeight?: number;
    textEffect?: TextEffectSpec;
    mask?: LayerMask;
    flipX?: boolean;
    flipY?: boolean;
    rotation?: number;
    opacity?: number;
    blendMode?: BlendMode;
  } | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const [tab, setTab] = useState<'text' | 'arch' | 'style' | 'fx'>(
    draft?.tab ?? ((layer.curveAngle ?? 0) !== 0 ? 'arch' : 'text')
  );
  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [showOriginal, setShowOriginal] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [fontAttribution, setFontAttribution] = useState<AssetAttributionInfo | null>(null);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? (doc ? 'canvas' : 'checker')
  );

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  // Editable text state
  const [content, setContent] = useState<string>(draft?.content ?? layer.content);
  const [fontFamily, setFontFamily] = useState<string>(draft?.fontFamily ?? layer.fontFamily);
  const [fontSize, setFontSize] = useState<number>(draft?.fontSize ?? layer.fontSize);
  const [fontWeight, setFontWeight] = useState<number>(draft?.fontWeight ?? layer.fontWeight);
  const [fontStyle, setFontStyle] = useState<'normal' | 'italic'>(
    draft?.fontStyle ?? layer.fontStyle
  );
  const [underline, setUnderline] = useState<boolean>(draft?.underline ?? layer.underline);
  const [uppercase, setUppercase] = useState<boolean>(draft?.uppercase ?? layer.uppercase);
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>(
    draft?.textAlign ?? layer.textAlign
  );
  const [lineHeight, setLineHeight] = useState<number>(draft?.lineHeight ?? layer.lineHeight);
  const [letterSpacing, setLetterSpacing] = useState<number>(
    draft?.letterSpacing ?? layer.letterSpacing
  );
  const [fill, setFill] = useState<PaintFill>(() => clonePaint(draft?.fill ?? layer.fill));
  const [strokeColor, setStrokeColor] = useState<AnyPaint>(() =>
    clonePaint(draft?.strokeColor ?? layer.strokeColor)
  );
  const [strokeWidth, setStrokeWidth] = useState<number>(draft?.strokeWidth ?? layer.strokeWidth);
  const [shadowColor, setShadowColor] = useState<string>(draft?.shadowColor ?? layer.shadowColor);
  const [shadowBlur, setShadowBlur] = useState<number>(draft?.shadowBlur ?? layer.shadowBlur);
  const [backgroundColor, setBackgroundColor] = useState<AnyPaint>(() =>
    clonePaint(draft?.backgroundColor ?? layer.backgroundColor)
  );
  const [backgroundPadding, setBackgroundPadding] = useState<number>(
    draft?.backgroundPadding ?? layer.backgroundPadding
  );
  const [curveAngle, setCurveAngle] = useState<number>(
    draft?.curveAngle ?? (layer.curveAngle ?? 0)
  );
  const [curveStartAngle, setCurveStartAngle] = useState<number>(
    draft?.curveStartAngle ?? (layer.curveStartAngle ?? 0)
  );
  const [boxHeight, setBoxHeight] = useState<number>(draft?.boxHeight ?? layer.height);
  const manualHeightRef = useRef<boolean>(false);
  const [textEffect, setTextEffect] = useState<TextEffectSpec>(() =>
    draft?.textEffect
      ? clonePaint(draft.textEffect)
      : layer.textEffect
      ? clonePaint(layer.textEffect)
      : { kind: 'none', intensity: 65, offset: 6, accentColor: '#38BDF8' }
  );
  const [mask, setMask] = useState<LayerMask>(draft?.mask ?? layer.mask);
  const [flipX, setFlipX] = useState<boolean>(draft?.flipX ?? layer.flipX);
  const [flipY, setFlipY] = useState<boolean>(draft?.flipY ?? layer.flipY);
  const [rotation, setRotation] = useState<number>(draft?.rotation ?? layer.rotation);
  const [opacity, setOpacity] = useState<number>(draft?.opacity ?? layer.opacity);
  const [blendMode, setBlendMode] = useState<BlendMode>(draft?.blendMode ?? layer.blendMode);

  useEffect(() => {
    saveEditorDraft(draftKey, {
      tab,
      previewZoom,
      backdropMode,
      content,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
      underline,
      uppercase,
      textAlign,
      lineHeight,
      letterSpacing,
      fill,
      strokeColor,
      strokeWidth,
      shadowColor,
      shadowBlur,
      backgroundColor,
      backgroundPadding,
      curveAngle,
      curveStartAngle,
      boxHeight,
      textEffect,
      mask,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
    });
  }, [
    draftKey,
    tab,
    previewZoom,
    backdropMode,
    content,
    fontFamily,
    fontSize,
    fontWeight,
    fontStyle,
    underline,
    uppercase,
    textAlign,
    lineHeight,
    letterSpacing,
    fill,
    strokeColor,
    strokeWidth,
    shadowColor,
    shadowBlur,
    backgroundColor,
    backgroundPadding,
    curveAngle,
    curveStartAngle,
    boxHeight,
    textEffect,
    mask,
    flipX,
    flipY,
    rotation,
    opacity,
    blendMode,
  ]);

  const handleCurveAngleChange = (nextDeg: number) => {
    setCurveAngle(nextDeg);
    if (nextDeg !== 0 && boxHeight < layer.width * 0.75) {
      setBoxHeight(Math.round(layer.width));
    } else if (nextDeg === 0 && !manualHeightRef.current) {
      setBoxHeight(
        measureTextLayerHeight({
          ...layer,
          content,
          fontFamily,
          fontSize,
          fontWeight,
          fontStyle,
          uppercase,
          lineHeight,
          letterSpacing,
          backgroundColor,
          backgroundPadding,
          curveAngle: 0,
        })
      );
    }
  };

  const draftLayer: TextLayer = useMemo(
    () => ({
      ...layer,
      content,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
      underline,
      uppercase,
      textAlign,
      lineHeight,
      letterSpacing,
      fill,
      strokeColor,
      strokeWidth,
      shadowColor,
      shadowBlur,
      backgroundColor,
      backgroundPadding,
      curveAngle,
      curveStartAngle,
      height: boxHeight,
      textEffect,
      mask,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
    }),
    [
      layer,
      content,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
      underline,
      uppercase,
      textAlign,
      lineHeight,
      letterSpacing,
      fill,
      strokeColor,
      strokeWidth,
      shadowColor,
      shadowBlur,
      backgroundColor,
      backgroundPadding,
      curveAngle,
      curveStartAngle,
      boxHeight,
      textEffect,
      mask,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
    ]
  );

  // Ensure selected font is loaded and re-render preview once ready
  useEffect(() => {
    let active = true;
    ensureOpenSourceFontLoaded(fontFamily, () => {
      if (active) setRenderTick((t) => t + 1);
    });
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        if (active) setRenderTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, [fontFamily]);

  // Keep non-curved box height snug to actual lines unless user manually dragged the height slider
  useEffect(() => {
    if (curveAngle !== 0 || manualHeightRef.current) return;
    const fitted = measureTextLayerHeight({
      ...layer,
      content,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
      uppercase,
      lineHeight,
      letterSpacing,
      backgroundColor,
      backgroundPadding,
      curveAngle: 0,
    });
    setBoxHeight(fitted);
  }, [
    layer,
    content,
    fontFamily,
    fontSize,
    fontWeight,
    fontStyle,
    uppercase,
    lineHeight,
    letterSpacing,
    backgroundColor,
    backgroundPadding,
    curveAngle,
    renderTick,
  ]);

  const activeLayer = showOriginal ? layer : draftLayer;

  const targetW = Math.max(120, activeLayer.width);
  const measuredContentH = measureTextLayerHeight(activeLayer);
  const targetH = Math.max(80, activeLayer.height, measuredContentH);
  const rotDeg = activeLayer.rotation || 0;
  const rotRad = (rotDeg * Math.PI) / 180;
  const rotW = Math.abs(targetW * Math.cos(rotRad)) + Math.abs(targetH * Math.sin(rotRad));
  const rotH = Math.abs(targetW * Math.sin(rotRad)) + Math.abs(targetH * Math.cos(rotRad));
  const stagePad = Math.max(
    48,
    Math.round(activeLayer.fontSize * 0.75) +
      activeLayer.strokeWidth +
      activeLayer.shadowBlur +
      (activeLayer.textEffect?.kind && activeLayer.textEffect.kind !== 'none'
        ? (activeLayer.textEffect.offset ?? 6) * 2
        : 0)
  );
  const totalW = Math.ceil(rotW) + stagePad * 2;
  const totalH = Math.ceil(rotH) + stagePad * 2;
  const previewScale = Math.min(2, 1400 / Math.max(totalW, totalH));
  const previewW = Math.max(120, Math.round(totalW * previewScale));
  const previewH = Math.max(100, Math.round(totalH * previewScale));

  // Render live text preview with real underlying canvas backdrop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scale = previewScale;
    const pw = previewW;
    const ph = previewH;

    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawW = targetW * scale;
    const drawH = targetH * scale;
    const insetX = (pw - drawW) / 2;
    const insetY = (ph - drawH) / 2;

    ctx.clearRect(0, 0, pw, ph);
    drawEditorPreviewBackdrop(
      ctx,
      pw,
      ph,
      doc,
      { ...layer, width: targetW, height: targetH },
      insetX,
      insetY,
      drawW,
      drawH,
      backdropCanvas,
      backdropMode
    );

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(totalW / 2, totalH / 2);

    // Subtle circular arch guide when curved so users can visually dial arch & start angle
    if ((activeLayer.curveAngle ?? 0) !== 0 && !showOriginal) {
      const radius = Math.max(24, Math.min(targetW, targetH) / 2 - activeLayer.fontSize * 0.72);
      ctx.save();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.28)';
      ctx.lineWidth = Math.max(1.5, 1.5 / scale);
      ctx.setLineDash([6 / scale, 6 / scale]);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Apply layer transforms (rotation, flip, opacity, blend) around layer center
    ctx.save();
    ctx.globalAlpha = activeLayer.opacity;
    ctx.globalCompositeOperation = activeLayer.blendMode;
    if (rotDeg !== 0) {
      ctx.rotate(rotRad);
    }
    ctx.scale(activeLayer.flipX ? -1 : 1, activeLayer.flipY ? -1 : 1);
    ctx.translate(-targetW / 2, -targetH / 2);

    applyMaskPath(ctx, activeLayer.mask, targetW, targetH, 0);
    drawTextLayer(ctx, activeLayer, () => setRenderTick((t) => t + 1));
    ctx.restore();

    ctx.restore();
  }, [
    activeLayer,
    doc,
    layer,
    backdropCanvas,
    backdropMode,
    backdropTick,
    showOriginal,
    renderTick,
    targetW,
    targetH,
    rotDeg,
    rotRad,
    totalW,
    totalH,
    previewScale,
    previewW,
    previewH,
  ]);

  // Per-tab scoped Reset against initialRef.current
  const handleResetCurrentTab = () => {
    const init = initialRef.current;
    if (tab === 'text') {
      setContent(init.content);
      setFontFamily(init.fontFamily);
      setFontSize(init.fontSize);
      setFontWeight(init.fontWeight);
      setFontStyle(init.fontStyle);
      setUnderline(init.underline);
      setUppercase(init.uppercase);
      setTextAlign(init.textAlign);
      setLetterSpacing(init.letterSpacing);
    } else if (tab === 'arch') {
      manualHeightRef.current = false;
      setCurveAngle(init.curveAngle);
      setCurveStartAngle(init.curveStartAngle);
      setLineHeight(init.lineHeight);
      setBoxHeight(init.height);
    } else if (tab === 'style') {
      setFill(clonePaint(init.fill));
      setStrokeColor(clonePaint(init.strokeColor));
      setStrokeWidth(init.strokeWidth);
      setBackgroundColor(clonePaint(init.backgroundColor));
      setBackgroundPadding(init.backgroundPadding);
    } else if (tab === 'fx') {
      setTextEffect(clonePaint(init.textEffect));
      setShadowColor(init.shadowColor);
      setShadowBlur(init.shadowBlur);
      setMask(init.mask);
      setFlipX(init.flipX);
      setFlipY(init.flipY);
      setRotation(init.rotation);
      setOpacity(init.opacity);
      setBlendMode(init.blendMode);
    }
  };

  const buildPatch = (): Partial<TextLayer> => {
    const rot = rotation || 0;
    let nextX = layer.x;
    let nextY = layer.y;
    if (boxHeight !== layer.height && Math.abs(rot % 360) >= 0.01) {
      const dh = boxHeight - layer.height;
      const rad = (rot * Math.PI) / 180;
      nextX = Math.round(layer.x - (dh / 2) * Math.sin(rad));
      nextY = Math.round(layer.y + (dh / 2) * (Math.cos(rad) - 1));
    }
    return {
      x: nextX,
      y: nextY,
      content,
      fontFamily,
      fontSize,
      fontWeight,
      fontStyle,
      underline,
      uppercase,
      textAlign,
      lineHeight,
      letterSpacing,
      fill,
      strokeColor,
      strokeWidth,
      shadowColor,
      shadowBlur,
      backgroundColor,
      backgroundPadding,
      curveAngle,
      curveStartAngle,
      height: boxHeight,
      textEffect,
      mask,
      flipX,
      flipY,
      rotation,
      opacity,
      blendMode,
    };
  };

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    onApply(buildPatch());
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  useBackHandler(true, handleConfirm, 52);

  const matchedCustomFont = customFonts.find((cf) => cf.family === fontFamily);
  const matchedOsFont = BUNDLED_OPEN_SOURCE_FONTS.find((f) => f.family === fontFamily);
  const currentFontAttr = matchedCustomFont
    ? getCustomFontAttribution(matchedCustomFont)
    : matchedOsFont
    ? getOpenSourceFontAttribution(matchedOsFont)
    : null;

  const hasHighlight = !isTransparentPaint(backgroundColor);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleConfirm();
      }}
    >
      <div
        className="w-full md:max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Top-Right Reset */}
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Type className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Edit Text: {layer.name}
              </h2>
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
                title="Toggle canvas backdrop behind text"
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
              aria-label="Confirm and close text editor"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable, Scrollable Live Text Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          onConfirm={handleConfirm}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0"
          bottomLeftBadge={
            curveAngle !== 0 && !showOriginal ? (
              <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-mono tabular-nums">
                Arch {curveAngle > 0 ? `+${curveAngle}°` : `${curveAngle}°`} · Box {layer.width}×
                {boxHeight}
              </span>
            ) : undefined
          }
        >
          {({ width, height }) => (
            <canvas ref={canvasRef} style={{ width, height }} className="block rounded-lg" />
          )}
        </EditorPreviewStage>

        {/* Controls */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-4 space-y-3 bg-white border-t border-slate-200 overflow-y-auto">
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'text', label: 'Text & Font' },
                { id: 'arch', label: 'Arch & Curve' },
                { id: 'style', label: 'Color & Box' },
                { id: 'fx', label: 'FX & More' },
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

          {tab === 'text' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Text Content
                </label>
                <textarea
                  rows={2}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Enter your text..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Font Family</label>
                  {currentFontAttr && (
                    <button
                      type="button"
                      onClick={() => setFontAttribution(currentFontAttr)}
                      title={`${currentFontAttr.licenseName} — Click for license details`}
                      className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold leading-none transition-colors ${getBadgeColorClasses(
                        currentFontAttr.shortBadge
                      )}`}
                    >
                      {currentFontAttr.shortBadge}
                    </button>
                  )}
                </div>
                <select
                  value={fontFamily}
                  onChange={(e) => {
                    const nextFont = e.target.value;
                    ensureOpenSourceFontLoaded(nextFont, () => setRenderTick((t) => t + 1));
                    setFontFamily(nextFont);
                  }}
                  className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                >
                  {customFonts.length > 0 && (
                    <optgroup label="Uploaded Custom Fonts">
                      {customFonts.map((cf) => (
                        <option key={cf.id} value={cf.family}>
                          {cf.family}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {FONT_GROUP_CATEGORIES.slice(1).map((cat) => {
                    const groupFonts = BUNDLED_OPEN_SOURCE_FONTS.filter((f) => f.category === cat);
                    if (groupFonts.length === 0) return null;
                    return (
                      <optgroup key={cat} label={`${cat} (${groupFonts.length})`}>
                        {groupFonts.map((f) => (
                          <option key={f.family} value={f.family}>
                            {f.family}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Font Size</span>
                    <span className="font-mono tabular-nums">{fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={220}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Letter Spacing</span>
                    <span className="font-mono tabular-nums">{letterSpacing}px</span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={24}
                    value={letterSpacing}
                    onChange={(e) => setLetterSpacing(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => setTextAlign(align)}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border ${
                        textAlign === align
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                      aria-label={`Align ${align}`}
                    >
                      {align === 'left' && <AlignLeft className="w-4 h-4" />}
                      {align === 'center' && <AlignCenter className="w-4 h-4" />}
                      {align === 'right' && <AlignRight className="w-4 h-4" />}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFontWeight((w) => (w >= 700 ? 400 : 700))}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold ${
                      fontWeight >= 700
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontStyle((s) => (s === 'italic' ? 'normal' : 'italic'))}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs italic ${
                      fontStyle === 'italic'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnderline((u) => !u)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs underline ${
                      underline
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    U
                  </button>
                  <button
                    type="button"
                    onClick={() => setUppercase((u) => !u)}
                    className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium ${
                      uppercase
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    AA
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'arch' && (
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Curved &amp; Circular Text
                  </span>
                  <span className="font-mono text-xs text-blue-600 tabular-nums">
                    {curveAngle > 0 ? `+${curveAngle}°` : `${curveAngle}°`}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {CURVE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleCurveAngleChange(preset.deg)}
                      className={`py-2 px-1 rounded-lg border text-xs font-semibold transition-colors ${
                        curveAngle === preset.deg
                          ? 'border-blue-600 bg-white text-blue-700 shadow-2xs'
                          : 'border-slate-200 text-slate-600 hover:bg-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-0.5">
                    <span>Curve Angle</span>
                    <span className="font-mono tabular-nums">{curveAngle}°</span>
                  </div>
                  <input
                    type="range"
                    min={-360}
                    max={360}
                    value={curveAngle}
                    onChange={(e) => handleCurveAngleChange(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>

                {curveAngle !== 0 && (
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-0.5">
                      <span>Arc Start Rotation</span>
                      <span className="font-mono tabular-nums">{curveStartAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={curveStartAngle}
                      onChange={(e) => setCurveStartAngle(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Arch Radius / Box Height</span>
                    <span className="font-mono tabular-nums">{boxHeight}px</span>
                  </div>
                  <input
                    type="range"
                    min={Math.max(40, Math.round(fontSize * 1.1))}
                    max={Math.max(layer.width * 1.4, 900)}
                    value={boxHeight}
                    onChange={(e) => {
                      manualHeightRef.current = true;
                      setBoxHeight(Number(e.target.value));
                    }}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>{curveAngle !== 0 ? 'Letter Spacing' : 'Line Height'}</span>
                    <span className="font-mono tabular-nums">
                      {curveAngle !== 0 ? `${letterSpacing}px` : `${lineHeight.toFixed(2)}×`}
                    </span>
                  </div>
                  {curveAngle !== 0 ? (
                    <input
                      type="range"
                      min={-4}
                      max={24}
                      value={letterSpacing}
                      onChange={(e) => setLetterSpacing(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  ) : (
                    <input
                      type="range"
                      min={0.8}
                      max={2.2}
                      step={0.05}
                      value={lineHeight}
                      onChange={(e) => setLineHeight(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'style' && (
            <div className="space-y-3">
              <ColorGradientPicker
                label="Text Fill"
                value={fill}
                onChange={setFill}
                palettes={palettes}
                onSaveToPalette={onSaveToPalette}
                onRemoveFromPalette={onRemoveFromPalette}
              />

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Outline Stroke</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {strokeWidth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={strokeWidth}
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
                {strokeWidth > 0 && (
                  <PaintSlotControl
                    title="Outline Stroke Color"
                    value={strokeColor}
                    onChange={setStrokeColor}
                    palettes={palettes}
                    onSaveToPalette={onSaveToPalette}
                    onRemoveFromPalette={onRemoveFromPalette}
                  />
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Highlight Box</span>
                  {hasHighlight && (
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      Pad {backgroundPadding}px
                    </span>
                  )}
                </div>
                <PaintSlotControl
                  title="Highlight Box Fill"
                  value={hasHighlight ? backgroundColor : '#FDE047'}
                  allowNone
                  isNone={!hasHighlight}
                  onSelectNone={() => setBackgroundColor('transparent')}
                  onChange={setBackgroundColor}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                />
                {hasHighlight && (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                      <span>Box Padding</span>
                      <span className="font-mono tabular-nums">{backgroundPadding}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={48}
                      value={backgroundPadding}
                      onChange={(e) => setBackgroundPadding(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'fx' && (
            <div className="space-y-3">
              {/* Rich Text Effects */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Text FX</span>
                  <span className="text-[11px] font-medium text-blue-600 capitalize">
                    {textEffect.kind}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                  {TEXT_EFFECTS.map((fxOpt) => {
                    const active = textEffect.kind === fxOpt.id;
                    return (
                      <button
                        key={fxOpt.id}
                        type="button"
                        onClick={() =>
                          setTextEffect((prev) => ({
                            ...prev,
                            kind: fxOpt.id,
                          }))
                        }
                        className={`py-1.5 px-1 rounded-lg border text-[11px] font-medium ${
                          active
                            ? 'border-blue-600 bg-white text-blue-700'
                            : 'border-slate-200 text-slate-600 hover:bg-white'
                        }`}
                      >
                        {fxOpt.label}
                      </button>
                    );
                  })}
                </div>

                {textEffect.kind !== 'none' && (
                  <div className="space-y-2 pt-1">
                    {(textEffect.kind === 'echo' ||
                      textEffect.kind === 'splice' ||
                      textEffect.kind === 'neon') && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-slate-600">Effect Accent</span>
                        <PaintSlotControl
                          title="Text Effect Accent"
                          value={textEffect.accentColor ?? '#38BDF8'}
                          palettes={palettes}
                          onSaveToPalette={onSaveToPalette}
                          onRemoveFromPalette={onRemoveFromPalette}
                          onChange={(next) =>
                            setTextEffect((prev) => ({ ...prev, accentColor: next }))
                          }
                        />
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Intensity</span>
                          <span className="font-mono tabular-nums">{textEffect.intensity}%</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={textEffect.intensity}
                          onChange={(e) =>
                            setTextEffect((prev) => ({
                              ...prev,
                              intensity: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                      {textEffect.kind !== 'hollow' && textEffect.kind !== 'neon' && (
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-600">
                            <span>Offset</span>
                            <span className="font-mono tabular-nums">{textEffect.offset}px</span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={24}
                            value={textEffect.offset}
                            onChange={(e) =>
                              setTextEffect((prev) => ({
                                ...prev,
                                offset: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Drop Shadow */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Drop Shadow</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {shadowBlur}px
                    </span>
                    <ColorPickerButton
                      compact
                      title="Drop Shadow Color"
                      value={shadowColor}
                      palettes={palettes}
                      onSaveToPalette={(hex) => onSaveToPalette(hex)}
                      onChange={setShadowColor}
                    />
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={shadowBlur}
                  onChange={(e) => setShadowBlur(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </div>

              {/* Transform, Mask, Opacity, Blend */}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

      <AttributionModal info={fontAttribution} onClose={() => setFontAttribution(null)} />
    </div>
  );
};
