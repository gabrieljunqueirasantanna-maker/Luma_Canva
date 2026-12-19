import React, { useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  Crop,
  FlipHorizontal,
  FlipVertical,
  Group,
  PaintRoller,
  Paintbrush,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Ungroup,
} from 'lucide-react';
import { LayoutGrid, Pipette, Plus, Sparkles } from 'lucide-react';
import { AssetAttributionInfo } from '../data/attributions';
import { AttributionModal } from './AttributionModal';
import { FontPickerControl } from './FontPickerControl';
import {
  isTransparentPaint,
  paintFillFallbackColor,
  paintFillToCss,
  toPaintFill,
} from '../data/palettes';
import { measureTextLayerHeight } from '../engine/canvasRenderer';
import { DEFAULT_CHART_PALETTE } from '../engine/chartsData';
import { distributeSelectedLayers, getMultiLayerBounds, tidyUpSelectedLayers } from '../engine/groupUtils';
import { PHOTO_FILTER_PRESETS } from '../engine/imageProcessing';
import {
  applyStaggeredAnimationToLayers,
  DEFAULT_LAYER_ANIMATION,
} from '../engine/presentationEngine';
import { applySvgRecoloring, extractSvgColors } from '../engine/svgUtils';
import { CLIPART_ANIMATION_OPTIONS } from '../engine/clipartAnim';
import {
  BLEND_MODES,
  BlendMode,
  ChartKind,
  ChartLayer,
  ClipartAnimationKind,
  ClipartAnimationSpec,
  CustomFontRecord,
  DEFAULT_FILTERS,
  FrameLayer,
  GradientSpec,
  ImageFilters,
  LayerAnimationSpec,
  LayerDropShadow,
  LayerItem,
  LayerMask,
  LayerOutline,
  PaintFill,
  SavedPalette,
  SvgAssetLayer,
  TextEffectKind,
  TextEffectSpec,
  VideoLayer,
} from '../types/studio';
import { AssetAnimationEditor } from './AnimationPickerPanel';
import { ColorGradientPicker, PaintSlotControl } from './ColorGradientPicker';
import { ColorPickerButton } from './StudioColorPickerModal';

export interface CopiedStylePayload {
  opacity: number;
  blendMode: BlendMode;
  mask: LayerMask;
  fill?: PaintFill;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  filters?: ImageFilters;
  outline?: LayerOutline;
  dropShadow?: LayerDropShadow;
  textEffect?: TextEffectSpec;
}

interface LayerInspectorProps {
  layer: LayerItem;
  canvasWidth: number;
  canvasHeight: number;
  customFonts: CustomFontRecord[];
  palettes: SavedPalette[];
  copiedStyle: CopiedStylePayload | null;
  onCopyStyle: (layer: LayerItem) => void;
  onPasteStyle: (layer: LayerItem) => void;
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onUpdate: (patch: Partial<LayerItem>, commit?: boolean) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMoveOrder: (dir: 'up' | 'down') => void;
  canMoveForward?: boolean;
  canMoveBackward?: boolean;
  onOpenCrop: () => void;
  onOpenCutout: () => void;
  onOpenImageEditor?: () => void;
  onOpenSvgEditor?: () => void;
  onOpenFrameEditor?: () => void;
  onOpenTextEditor?: () => void;
  onOpenShapeEditor?: () => void;
  onOpenNudge?: () => void;
  onPickFrameCellPhoto?: (frameId: string, cellId: string) => void;
  onUngroup?: () => void;
  onEnterDrawMode: () => void;
  onStartEyedropper: (callback: (hex: string) => void) => void;
  initialTab?: 'style' | 'effects' | 'animate' | 'arrange';
  onPreviewSlide?: () => void;
  onApplyAnimationToAllOnSlide?: (anim: LayerAnimationSpec) => void;
  onOpenAnimationViewer?: () => void;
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

export const LayerInspector: React.FC<LayerInspectorProps> = ({
  layer,
  canvasWidth,
  canvasHeight,
  customFonts,
  palettes,
  copiedStyle,
  onCopyStyle,
  onPasteStyle,
  onSaveToPalette,
  onRemoveFromPalette,
  onUpdate,
  onDuplicate,
  onDelete,
  onMoveOrder,
  canMoveForward = true,
  canMoveBackward = true,
  onOpenCrop,
  onOpenCutout,
  onOpenImageEditor,
  onOpenSvgEditor,
  onOpenFrameEditor,
  onOpenTextEditor,
  onOpenShapeEditor,
  onOpenNudge,
  onPickFrameCellPhoto,
  onUngroup,
  onEnterDrawMode,
  onStartEyedropper,
  initialTab,
  onPreviewSlide,
  onApplyAnimationToAllOnSlide,
  onOpenAnimationViewer,
}) => {
  const [tab, setTab] = useState<'style' | 'effects' | 'animate' | 'arrange'>(initialTab ?? 'style');
  const [nudgeStep, setNudgeStep] = useState<1 | 10>(10);
  const [selectedSvgSlot, setSelectedSvgSlot] = useState<string | null>(null);
  const [inspectorAttribution, setInspectorAttribution] = useState<AssetAttributionInfo | null>(
    null
  );

  React.useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  React.useEffect(() => {
    setSelectedSvgSlot(null);
  }, [layer.id]);

  const svgOriginalColors = useMemo(() => {
    if (layer.type !== 'svg') return [];
    return extractSvgColors(layer.originalSvgMarkup);
  }, [layer]);

  const updateSvgColorSlot = (origHex: string, nextPaint: PaintFill) => {
    if (layer.type !== 'svg') return;
    const nextColorMap = {
      ...layer.colorMap,
      [origHex]: paintFillFallbackColor(nextPaint, origHex),
    };
    const nextPaintMap = {
      ...(layer.paintMap ?? {}),
      [origHex]: nextPaint,
    };
    const nextMarkup = applySvgRecoloring(
      layer.originalSvgMarkup,
      nextColorMap,
      null,
      nextPaintMap,
      null
    );
    onUpdate(
      {
        colorMap: nextColorMap,
        paintMap: nextPaintMap,
        monochromeTint: null,
        monochromePaint: null,
        svgMarkup: nextMarkup,
      } as Partial<SvgAssetLayer>,
      true
    );
  };

  const applySvgMonochrome = (tint: PaintFill | null) => {
    if (layer.type !== 'svg') return;
    const hex = tint ? paintFillFallbackColor(tint, '#2563EB') : null;
    const nextMarkup = applySvgRecoloring(
      layer.originalSvgMarkup,
      layer.colorMap,
      hex,
      layer.paintMap,
      tint
    );
    onUpdate(
      {
        monochromeTint: hex,
        monochromePaint: tint,
        svgMarkup: nextMarkup,
      } as Partial<SvgAssetLayer>,
      true
    );
  };

  const updateFilter = (patch: Partial<ImageFilters>) => {
    if (!('filters' in layer)) return;
    onUpdate({ filters: { ...layer.filters, ...patch } } as Partial<LayerItem>, true);
  };

  return (
    <div className="space-y-3">
      {/* Section Switcher + Copy/Paste Style */}
      <div className="flex items-center gap-1.5">
        <div className="flex-1 grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
          {(['style', 'effects', 'animate', 'arrange'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`py-1.5 text-[11px] font-semibold rounded-lg capitalize transition-colors whitespace-nowrap ${
                tab === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onCopyStyle(layer)}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          title="Copy Style"
        >
          <PaintRoller className="w-3.5 h-3.5" />
        </button>
        {copiedStyle && (
          <button
            type="button"
            onClick={() => onPasteStyle(layer)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
            title="Paste Copied Style"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {tab === 'style' && (
        <div className="space-y-4">
          {layer.type === 'text' && (
            <>
              {onOpenTextEditor && (
                <button
                  type="button"
                  onClick={onOpenTextEditor}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Open Full Text Editor
                </button>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Text</label>
                <textarea
                  rows={3}
                  value={layer.content}
                  onChange={(e) => {
                    const nextContent = e.target.value;
                    onUpdate(
                      {
                        content: nextContent,
                        ...((layer.curveAngle ?? 0) === 0
                          ? { height: measureTextLayerHeight({ ...layer, content: nextContent }) }
                          : {}),
                      },
                      true
                    );
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Font Family
                </label>
                <FontPickerControl
                  value={layer.fontFamily}
                  customFonts={customFonts}
                  onOpenAttribution={(info) => setInspectorAttribution(info)}
                  onChange={(nextFamily) => {
                    onUpdate(
                      {
                        fontFamily: nextFamily,
                        ...((layer.curveAngle ?? 0) === 0
                          ? { height: measureTextLayerHeight({ ...layer, fontFamily: nextFamily }) }
                          : {}),
                      },
                      true
                    );
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Size</span>
                    <span className="font-mono">{layer.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={220}
                    value={layer.fontSize}
                    onChange={(e) => {
                      const nextSize = Number(e.target.value);
                      onUpdate(
                        {
                          fontSize: nextSize,
                          ...((layer.curveAngle ?? 0) === 0
                            ? { height: measureTextLayerHeight({ ...layer, fontSize: nextSize }) }
                            : {}),
                        },
                        true
                      );
                    }}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Spacing</span>
                    <span className="font-mono">{layer.letterSpacing}px</span>
                  </div>
                  <input
                    type="range"
                    min={-4}
                    max={24}
                    value={layer.letterSpacing}
                    onChange={(e) => {
                      const nextSpacing = Number(e.target.value);
                      onUpdate(
                        {
                          letterSpacing: nextSpacing,
                          ...((layer.curveAngle ?? 0) === 0
                            ? { height: measureTextLayerHeight({ ...layer, letterSpacing: nextSpacing }) }
                            : {}),
                        },
                        true
                      );
                    }}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              {/* Circular / Curved Text Controls */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Curved & Circular Text</span>
                  <span className="font-mono text-xs text-blue-600">
                    {layer.curveAngle ?? 0}°
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[
                    { label: 'Flat', deg: 0 },
                    { label: 'Arch', deg: 120 },
                    { label: 'Half', deg: 180 },
                    { label: 'Circle', deg: 355 },
                    { label: 'Smile', deg: -140 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const patch: Partial<typeof layer> = { curveAngle: preset.deg };
                        if (preset.deg !== 0 && layer.height < layer.width * 0.75) {
                          patch.height = layer.width;
                        }
                        onUpdate(patch, true);
                      }}
                      className={`py-1.5 rounded-lg border text-[10px] font-semibold ${
                        (layer.curveAngle ?? 0) === preset.deg
                          ? 'border-blue-600 bg-white text-blue-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                    <span>Curve Angle</span>
                    <span className="font-mono">{layer.curveAngle ?? 0}°</span>
                  </div>
                  <input
                    type="range"
                    min={-360}
                    max={360}
                    value={layer.curveAngle ?? 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const patch: Partial<typeof layer> = { curveAngle: val };
                      if (val !== 0 && layer.height < layer.width * 0.7) {
                        patch.height = layer.width;
                      }
                      onUpdate(patch, true);
                    }}
                    className="w-full accent-blue-600"
                  />
                </div>
                {(layer.curveAngle ?? 0) !== 0 && (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                      <span>Arc Start Rotation</span>
                      <span className="font-mono">{layer.curveStartAngle ?? 0}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={layer.curveStartAngle ?? 0}
                      onChange={(e) =>
                        onUpdate({ curveStartAngle: Number(e.target.value) }, true)
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1">
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => onUpdate({ textAlign: align }, true)}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border ${
                        layer.textAlign === align
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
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
                    onClick={() => {
                      const nextWeight = layer.fontWeight >= 700 ? 400 : 700;
                      onUpdate(
                        {
                          fontWeight: nextWeight,
                          ...((layer.curveAngle ?? 0) === 0
                            ? { height: measureTextLayerHeight({ ...layer, fontWeight: nextWeight }) }
                            : {}),
                        },
                        true
                      );
                    }}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold ${
                      layer.fontWeight >= 700
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextStyle = layer.fontStyle === 'italic' ? 'normal' : 'italic';
                      onUpdate(
                        {
                          fontStyle: nextStyle,
                          ...((layer.curveAngle ?? 0) === 0
                            ? { height: measureTextLayerHeight({ ...layer, fontStyle: nextStyle }) }
                            : {}),
                        },
                        true
                      );
                    }}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs italic ${
                      layer.fontStyle === 'italic'
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    I
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextUpper = !layer.uppercase;
                      onUpdate(
                        {
                          uppercase: nextUpper,
                          ...((layer.curveAngle ?? 0) === 0
                            ? { height: measureTextLayerHeight({ ...layer, uppercase: nextUpper }) }
                            : {}),
                        },
                        true
                      );
                    }}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-medium ${
                      layer.uppercase
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    AA
                  </button>
                </div>
              </div>

              <ColorGradientPicker
                label="Text Fill"
                value={layer.fill}
                onChange={(fill) => onUpdate({ fill }, true)}
                palettes={palettes}
                onSaveToPalette={onSaveToPalette}
                onRemoveFromPalette={onRemoveFromPalette}
                onStartEyedropper={() =>
                  onStartEyedropper((hex) => onUpdate({ fill: { type: 'solid', color: hex } }, true))
                }
              />

              {/* Rich Text Effects */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Text FX</span>
                  <span className="text-[11px] font-medium text-blue-600 capitalize">
                    {layer.textEffect?.kind ?? 'none'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'none', label: 'None' },
                      { id: 'lift', label: 'Lift' },
                      { id: 'hollow', label: 'Hollow' },
                      { id: 'echo', label: 'Echo' },
                      { id: 'splice', label: 'Splice' },
                      { id: 'neon', label: 'Neon' },
                      { id: 'glitch', label: 'Glitch' },
                    ] as Array<{ id: TextEffectKind; label: string }>
                  ).map((fxOpt) => {
                    const active = (layer.textEffect?.kind ?? 'none') === fxOpt.id;
                    return (
                      <button
                        key={fxOpt.id}
                        type="button"
                        onClick={() =>
                          onUpdate(
                            {
                              textEffect: {
                                kind: fxOpt.id,
                                intensity: layer.textEffect?.intensity ?? 65,
                                offset: layer.textEffect?.offset ?? 6,
                                accentColor: layer.textEffect?.accentColor ?? '#38BDF8',
                              },
                            },
                            true
                          )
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
                {(layer.textEffect?.kind ?? 'none') !== 'none' && (
                  <div className="space-y-2 pt-1">
                    {(layer.textEffect?.kind === 'echo' ||
                      layer.textEffect?.kind === 'splice' ||
                      layer.textEffect?.kind === 'neon') && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-medium text-slate-600 block">
                          Effect Accent Fill
                        </span>
                        <PaintSlotControl
                          title="Text Effect Fill"
                          value={layer.textEffect?.accentColor ?? '#38BDF8'}
                          palettes={palettes}
                          onSaveToPalette={onSaveToPalette}
                          onRemoveFromPalette={onRemoveFromPalette}
                          onStartEyedropper={() =>
                            onStartEyedropper((hex) =>
                              onUpdate(
                                {
                                  textEffect: {
                                    kind: layer.textEffect?.kind ?? 'echo',
                                    intensity: layer.textEffect?.intensity ?? 65,
                                    offset: layer.textEffect?.offset ?? 6,
                                    accentColor: { type: 'solid', color: hex },
                                  },
                                },
                                true
                              )
                            )
                          }
                          onChange={(nextPaint) =>
                            onUpdate(
                              {
                                textEffect: {
                                  kind: layer.textEffect?.kind ?? 'echo',
                                  intensity: layer.textEffect?.intensity ?? 65,
                                  offset: layer.textEffect?.offset ?? 6,
                                  accentColor: nextPaint,
                                },
                              },
                              true
                            )
                          }
                        />
                      </div>
                    )}
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>Intensity</span>
                        <span className="font-mono tabular-nums">
                          {layer.textEffect?.intensity ?? 65}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={layer.textEffect?.intensity ?? 65}
                        onChange={(e) =>
                          onUpdate(
                            {
                              textEffect: {
                                kind: layer.textEffect?.kind ?? 'lift',
                                intensity: Number(e.target.value),
                                offset: layer.textEffect?.offset ?? 6,
                                accentColor: layer.textEffect?.accentColor ?? '#38BDF8',
                              },
                            },
                            true
                          )
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>
                    {layer.textEffect?.kind !== 'hollow' && layer.textEffect?.kind !== 'neon' && (
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Offset</span>
                          <span className="font-mono tabular-nums">
                            {layer.textEffect?.offset ?? 6}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={24}
                          value={layer.textEffect?.offset ?? 6}
                          onChange={(e) =>
                            onUpdate(
                              {
                                textEffect: {
                                  kind: layer.textEffect?.kind ?? 'echo',
                                  intensity: layer.textEffect?.intensity ?? 65,
                                  offset: Number(e.target.value),
                                  accentColor: layer.textEffect?.accentColor ?? '#38BDF8',
                                },
                              },
                              true
                            )
                          }
                          className="w-full accent-blue-600"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {layer.type === 'shape' && (
            <>
              {onOpenShapeEditor && (
                <button
                  type="button"
                  onClick={onOpenShapeEditor}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Open Full Shape Editor
                </button>
              )}
              <ColorGradientPicker
                label="Shape Fill"
                value={layer.fill}
                onChange={(fill) => onUpdate({ fill }, true)}
                palettes={palettes}
                onSaveToPalette={onSaveToPalette}
                onRemoveFromPalette={onRemoveFromPalette}
                onStartEyedropper={() =>
                  onStartEyedropper((hex) => onUpdate({ fill: { type: 'solid', color: hex } }, true))
                }
              />

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 block">
                    Border Stroke Fill
                  </span>
                  <PaintSlotControl
                    title="Shape Border Stroke"
                    value={layer.strokeColor}
                    palettes={palettes}
                    onSaveToPalette={onSaveToPalette}
                    onRemoveFromPalette={onRemoveFromPalette}
                    onStartEyedropper={() =>
                      onStartEyedropper((hex) =>
                        onUpdate({ strokeColor: { type: 'solid', color: hex } }, true)
                      )
                    }
                    onChange={(next) => onUpdate({ strokeColor: next }, true)}
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Stroke Width</span>
                    <span className="font-mono">{layer.strokeWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={32}
                    value={layer.strokeWidth}
                    onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) }, true)}
                    className="w-full accent-blue-600"
                  />
                </div>
                {layer.shapeKind === 'rect' && (
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Corner Radius</span>
                      <span className="font-mono">{layer.cornerRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={160}
                      value={layer.cornerRadius}
                      onChange={(e) => onUpdate({ cornerRadius: Number(e.target.value) }, true)}
                      className="w-full accent-blue-600"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {layer.type === 'image' && (
            <div className="space-y-3">
              {onOpenImageEditor && (
                <button
                  type="button"
                  onClick={onOpenImageEditor}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Open Full Photo Editor
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenCrop}
                  className="min-h-[46px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-900 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Crop className="w-4 h-4 text-blue-600" />
                  Crop Image
                </button>
                <button
                  type="button"
                  onClick={onOpenCutout}
                  className="min-h-[46px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Scissors className="w-4 h-4" />
                  Remove BG
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdate({ flipX: !layer.flipX }, true)}
                  className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                    layer.flipX
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipHorizontal className="w-4 h-4" /> Flip H
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ flipY: !layer.flipY }, true)}
                  className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                    layer.flipY
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipVertical className="w-4 h-4" /> Flip V
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Corner Radius</span>
                  <span className="font-mono">{layer.cornerRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={layer.cornerRadius}
                  onChange={(e) => onUpdate({ cornerRadius: Number(e.target.value) }, true)}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          )}

          {layer.type === 'svg' && (() => {
            const targetSlot =
              selectedSvgSlot === '__tint__'
                ? '__tint__'
                : selectedSvgSlot && svgOriginalColors.includes(selectedSvgSlot)
                ? selectedSvgSlot
                : svgOriginalColors[0] ?? '__tint__';
            const isTintMode = targetSlot === '__tint__';

            const getSlotPaint = (slot: string): PaintFill => {
              if (layer.monochromePaint) return layer.monochromePaint;
              if (layer.monochromeTint) return { type: 'solid', color: layer.monochromeTint };
              if (layer.paintMap?.[slot]) return layer.paintMap[slot];
              return { type: 'solid', color: layer.colorMap[slot] ?? slot };
            };

            const activeSlotPaint: PaintFill = isTintMode
              ? layer.monochromePaint ?? {
                  type: 'solid',
                  color: layer.monochromeTint || svgOriginalColors[0] || '#2563EB',
                }
              : getSlotPaint(targetSlot);

            const applyToTarget = (nextPaint: PaintFill) => {
              if (isTintMode) {
                applySvgMonochrome(nextPaint);
              } else {
                updateSvgColorSlot(targetSlot, nextPaint);
              }
            };

            return (
              <div className="space-y-3.5">
                {onOpenSvgEditor && (
                  <button
                    type="button"
                    onClick={onOpenSvgEditor}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    Open Full Vector Editor
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdate({ flipX: !layer.flipX }, true)}
                    className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                      layer.flipX
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FlipHorizontal className="w-4 h-4" /> Flip H
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ flipY: !layer.flipY }, true)}
                    className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                      layer.flipY
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FlipVertical className="w-4 h-4" /> Flip V
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Asset Colors &amp; Fills</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSvgSlot(null);
                      onUpdate(
                        {
                          colorMap: {},
                          paintMap: {},
                          monochromeTint: null,
                          monochromePaint: null,
                          svgMarkup: layer.originalSvgMarkup,
                        } as Partial<SvgAssetLayer>,
                        true
                      );
                    }}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                {/* Slot selector: individual asset colors + All (Tint) */}
                <div className="flex flex-wrap gap-1.5">
                  {svgOriginalColors.map((orig) => {
                    const slotPaint = getSlotPaint(orig);
                    const slotCss = paintFillToCss(slotPaint);
                    const slotLabel =
                      slotPaint.type === 'gradient'
                        ? 'Gradient'
                        : slotPaint.type === 'texture'
                        ? slotPaint.texture.label || 'Texture'
                        : slotPaint.color;
                    const active = targetSlot === orig;
                    return (
                      <button
                        key={orig}
                        type="button"
                        onClick={() => setSelectedSvgSlot(orig)}
                        className={`min-h-[36px] px-2.5 py-1 rounded-xl border flex items-center gap-1.5 text-[11px] font-mono transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-md border border-slate-300 checkerboard-bg overflow-hidden shrink-0">
                          <span className="block w-full h-full" style={{ background: slotCss }} />
                        </span>
                        <span className="truncate max-w-[72px]">{slotLabel}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedSvgSlot('__tint__')}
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
                  label={isTintMode ? 'Tint Entire Asset' : `Recolor ${targetSlot}`}
                  value={activeSlotPaint}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                  onStartEyedropper={() =>
                    onStartEyedropper((hex) => applyToTarget({ type: 'solid', color: hex }))
                  }
                  onChange={applyToTarget}
                />

                {/* Clipart Animation Preset & Speed */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      Clipart Motion Loop
                    </span>
                    <span className="text-[11px] font-medium text-blue-700">
                      {CLIPART_ANIMATION_OPTIONS.find(
                        (o) => o.id === (layer.clipartAnim?.kind ?? 'none')
                      )?.label ?? 'Static'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {CLIPART_ANIMATION_OPTIONS.map((opt) => {
                      const active = (layer.clipartAnim?.kind ?? 'none') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            const nextAnim: ClipartAnimationSpec | undefined =
                              opt.id === 'none'
                                ? undefined
                                : { kind: opt.id as ClipartAnimationKind, speed: layer.clipartAnim?.speed ?? 1 };
                            onUpdate({ clipartAnim: nextAnim } as Partial<SvgAssetLayer>, true);
                          }}
                          title={opt.desc}
                          className={`min-h-[34px] px-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  {layer.clipartAnim && layer.clipartAnim.kind !== 'none' && (
                    <div>
                      <div className="flex justify-between text-xs text-slate-600 mb-1">
                        <span>Motion Speed</span>
                        <span className="font-mono tabular-nums">
                          {(layer.clipartAnim.speed ?? 1).toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={2.2}
                        step={0.1}
                        value={layer.clipartAnim.speed ?? 1}
                        onChange={(e) =>
                          onUpdate(
                            {
                              clipartAnim: {
                                kind: layer.clipartAnim!.kind,
                                speed: Number(e.target.value),
                              },
                            } as Partial<SvgAssetLayer>,
                            false
                          )
                        }
                        onMouseUp={() =>
                          onUpdate({ clipartAnim: layer.clipartAnim } as Partial<SvgAssetLayer>, true)
                        }
                        onTouchEnd={() =>
                          onUpdate({ clipartAnim: layer.clipartAnim } as Partial<SvgAssetLayer>, true)
                        }
                        className="w-full"
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {layer.type === 'video' && (() => {
            const vLayer = layer as VideoLayer;
            const totalDur = Math.max(0.5, vLayer.durationSec || 4);
            const trimStart = Math.max(0, Math.min(totalDur - 0.5, vLayer.trimStartSec ?? 0));
            const trimEnd = Math.max(trimStart + 0.5, Math.min(totalDur, vLayer.trimEndSec ?? totalDur));
            const activeClipDur = Math.max(0.5, trimEnd - trimStart);
            return (
              <div className="space-y-3.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">Video Clip Controls</span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-600">
                      {activeClipDur.toFixed(1)}s / {totalDur.toFixed(1)}s
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({ playing: !(vLayer.playing !== false) } as Partial<VideoLayer>, true)
                      }
                      className={`min-h-[38px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 ${
                        vLayer.playing !== false
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      {vLayer.playing !== false ? 'Playing' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({ muted: !vLayer.muted } as Partial<VideoLayer>, true)
                      }
                      className={`min-h-[38px] rounded-xl border text-xs font-semibold ${
                        vLayer.muted !== false
                          ? 'border-slate-200 bg-white text-slate-700'
                          : 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {vLayer.muted !== false ? 'Muted' : 'Sound On'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({ loop: vLayer.loop === false } as Partial<VideoLayer>, true)
                      }
                      className={`min-h-[38px] rounded-xl border text-xs font-semibold ${
                        vLayer.loop !== false
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {vLayer.loop !== false ? 'Loop On' : 'Loop Off'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdate({ flipX: !vLayer.flipX }, true)}
                    className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                      vLayer.flipX
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FlipHorizontal className="w-4 h-4" /> Flip H
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ flipY: !vLayer.flipY }, true)}
                    className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1.5 text-xs font-semibold ${
                      vLayer.flipY
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FlipVertical className="w-4 h-4" /> Flip V
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-600 mb-1">
                    <span>Corner Radius</span>
                    <span className="font-mono tabular-nums">{vLayer.cornerRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={vLayer.cornerRadius}
                    onChange={(e) =>
                      onUpdate({ cornerRadius: Number(e.target.value) } as Partial<VideoLayer>, false)
                    }
                    onMouseUp={(e) =>
                      onUpdate(
                        { cornerRadius: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                        true
                      )
                    }
                    onTouchEnd={(e) =>
                      onUpdate(
                        { cornerRadius: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                        true
                      )
                    }
                    className="w-full"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex justify-between text-xs text-slate-700">
                    <span className="font-semibold">Trim Clip</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {trimStart.toFixed(1)}s – {trimEnd.toFixed(1)}s
                    </span>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                      <span>Trim Start</span>
                      <span className="font-mono tabular-nums">{trimStart.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, Number((trimEnd - 0.5).toFixed(1)))}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) =>
                        onUpdate(
                          { trimStartSec: Number(e.target.value) } as Partial<VideoLayer>,
                          false
                        )
                      }
                      onMouseUp={(e) =>
                        onUpdate(
                          { trimStartSec: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                          true
                        )
                      }
                      onTouchEnd={(e) =>
                        onUpdate(
                          { trimStartSec: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                          true
                        )
                      }
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                      <span>Trim End</span>
                      <span className="font-mono tabular-nums">{trimEnd.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={Number(Math.min(totalDur, trimStart + 0.5).toFixed(1))}
                      max={Number(totalDur.toFixed(1))}
                      step={0.1}
                      value={trimEnd}
                      onChange={(e) =>
                        onUpdate(
                          { trimEndSec: Number(e.target.value) } as Partial<VideoLayer>,
                          false
                        )
                      }
                      onMouseUp={(e) =>
                        onUpdate(
                          { trimEndSec: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                          true
                        )
                      }
                      onTouchEnd={(e) =>
                        onUpdate(
                          { trimEndSec: Number((e.target as HTMLInputElement).value) } as Partial<VideoLayer>,
                          true
                        )
                      }
                      className="w-full"
                    />
                  </div>
                  <p className="text-[10.5px] text-slate-500">
                    When exporting MP4, slides containing video automatically match the longer of the slide clip duration or per-slide duration.
                  </p>
                </div>
              </div>
            );
          })()}

          {layer.type === 'brush' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onEnterDrawMode}
                className="w-full min-h-[44px] rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Paintbrush className="w-4 h-4" />
                Continue Drawing on Layer
              </button>
              <div className="text-xs text-slate-500 text-center">
                Contains {layer.strokes.length} brush stroke{layer.strokes.length === 1 ? '' : 's'}
              </div>
            </div>
          )}

          {layer.type === 'frame' && (() => {
            const frameLayer = layer as FrameLayer;
            return (
              <div className="space-y-3.5">
                {onOpenFrameEditor && (
                  <button
                    type="button"
                    onClick={onOpenFrameEditor}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    Open Full Frame Editor
                  </button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Spacing</span>
                      <span className="font-mono tabular-nums">{frameLayer.gap}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      value={frameLayer.gap}
                      onChange={(e) => onUpdate({ gap: Number(e.target.value) }, true)}
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Radius</span>
                      <span className="font-mono tabular-nums">{frameLayer.cornerRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      value={frameLayer.cornerRadius}
                      onChange={(e) => onUpdate({ cornerRadius: Number(e.target.value) }, true)}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-xs font-semibold text-slate-700 block">Frame Mat Fill</span>
                  <PaintSlotControl
                    title="Frame Mat Fill"
                    allowNone
                    isNone={isTransparentPaint(frameLayer.backgroundColor)}
                    onSelectNone={() => onUpdate({ backgroundColor: 'transparent' }, true)}
                    value={toPaintFill(frameLayer.backgroundColor, '#FFFFFF')}
                    palettes={palettes}
                    onSaveToPalette={onSaveToPalette}
                    onRemoveFromPalette={onRemoveFromPalette}
                    onStartEyedropper={() =>
                      onStartEyedropper((hex) =>
                        onUpdate({ backgroundColor: { type: 'solid', color: hex } }, true)
                      )
                    }
                    onChange={(next) => onUpdate({ backgroundColor: next }, true)}
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    Photo Slots ({frameLayer.cells.length})
                  </div>
                  {frameLayer.cells.map((cell, idx) => (
                    <div
                      key={cell.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {cell.srcDataUrl ? (
                            <img
                              src={cell.srcDataUrl}
                              alt=""
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-[11px] font-mono text-blue-600 shrink-0">
                              #{idx + 1}
                            </div>
                          )}
                          <span className="text-xs font-semibold text-slate-800 truncate">
                            Slot {idx + 1}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {cell.srcDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdate(
                                  {
                                    cells: frameLayer.cells.map((c) =>
                                      c.id === cell.id
                                        ? {
                                            ...c,
                                            srcDataUrl: undefined,
                                            naturalWidth: undefined,
                                            naturalHeight: undefined,
                                            zoom: 1,
                                            offsetX: 0,
                                            offsetY: 0,
                                          }
                                        : c
                                    ),
                                  } as Partial<FrameLayer>,
                                  true
                                )
                              }
                              className="px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 hover:bg-slate-100"
                            >
                              Clear
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPickFrameCellPhoto?.(frameLayer.id, cell.id)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold"
                          >
                            {cell.srcDataUrl ? 'Replace' : 'Add Photo'}
                          </button>
                        </div>
                      </div>

                      {cell.srcDataUrl && (
                        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
                          <div>
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span>Zoom</span>
                              <span className="font-mono tabular-nums">
                                {(cell.zoom ?? 1).toFixed(1)}×
                              </span>
                            </div>
                            <input
                              type="range"
                              min={10}
                              max={25}
                              value={Math.round((cell.zoom ?? 1) * 10)}
                              onChange={(e) =>
                                onUpdate(
                                  {
                                    cells: frameLayer.cells.map((c) =>
                                      c.id === cell.id
                                        ? { ...c, zoom: Number(e.target.value) / 10 }
                                        : c
                                    ),
                                  } as Partial<FrameLayer>,
                                  true
                                )
                              }
                              className="w-full accent-blue-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span>Pan X</span>
                              <span className="font-mono tabular-nums">
                                {Math.round((cell.offsetX ?? 0) * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-50}
                              max={50}
                              value={Math.round((cell.offsetX ?? 0) * 100)}
                              onChange={(e) =>
                                onUpdate(
                                  {
                                    cells: frameLayer.cells.map((c) =>
                                      c.id === cell.id
                                        ? { ...c, offsetX: Number(e.target.value) / 100 }
                                        : c
                                    ),
                                  } as Partial<FrameLayer>,
                                  true
                                )
                              }
                              className="w-full accent-blue-600"
                            />
                          </div>
                          <div>
                            <div className="flex justify-between text-[10px] text-slate-500">
                              <span>Pan Y</span>
                              <span className="font-mono tabular-nums">
                                {Math.round((cell.offsetY ?? 0) * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={-50}
                              max={50}
                              value={Math.round((cell.offsetY ?? 0) * 100)}
                              onChange={(e) =>
                                onUpdate(
                                  {
                                    cells: frameLayer.cells.map((c) =>
                                      c.id === cell.id
                                        ? { ...c, offsetY: Number(e.target.value) / 100 }
                                        : c
                                    ),
                                  } as Partial<FrameLayer>,
                                  true
                                )
                              }
                              className="w-full accent-blue-600"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {layer.type === 'chart' && (() => {
            const chartLayer = layer as ChartLayer;
            return (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                  {(['bar', 'line', 'donut'] as ChartKind[]).map((ck) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => onUpdate({ chartKind: ck } as Partial<ChartLayer>, true)}
                      className={`py-1.5 text-xs font-semibold rounded-lg capitalize ${
                        chartLayer.chartKind === ck
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {ck}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chart Title
                  </label>
                  <input
                    type="text"
                    value={chartLayer.title}
                    onChange={(e) => onUpdate({ title: e.target.value } as Partial<ChartLayer>, true)}
                    placeholder="Chart title (optional)"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] font-semibold text-slate-700">Chart Text</span>
                    <ColorPickerButton
                      compact
                      title="Chart Text Color"
                      value={chartLayer.textColor}
                      palettes={palettes}
                      onSaveToPalette={onSaveToPalette}
                      onRemoveFromPalette={onRemoveFromPalette}
                      onChange={(next) => onUpdate({ textColor: next } as Partial<ChartLayer>, true)}
                    />
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <span className="text-[11px] font-semibold text-slate-700 block">
                      Chart Card Fill
                    </span>
                    <PaintSlotControl
                      title="Chart Card Fill"
                      allowNone
                      isNone={isTransparentPaint(chartLayer.backgroundColor)}
                      onSelectNone={() =>
                        onUpdate({ backgroundColor: 'transparent' } as Partial<ChartLayer>, true)
                      }
                      value={toPaintFill(chartLayer.backgroundColor, '#FFFFFF')}
                      palettes={palettes}
                      onSaveToPalette={onSaveToPalette}
                      onRemoveFromPalette={onRemoveFromPalette}
                      onChange={(next) =>
                        onUpdate({ backgroundColor: next } as Partial<ChartLayer>, true)
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'showLabels', label: 'Labels' },
                      { key: 'showValues', label: 'Values' },
                      { key: 'showGrid', label: 'Grid' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        onUpdate({ [opt.key]: !chartLayer[opt.key] } as Partial<ChartLayer>, true)
                      }
                      className={`py-1.5 rounded-lg border text-[11px] font-semibold ${
                        chartLayer[opt.key]
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Data Series</span>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = chartLayer.items.length;
                        const nextItem = {
                          id: `ci-${Date.now()}-${idx}`,
                          label: `Item ${idx + 1}`,
                          value: 35,
                          color: DEFAULT_CHART_PALETTE[idx % DEFAULT_CHART_PALETTE.length],
                        };
                        onUpdate(
                          { items: [...chartLayer.items, nextItem] } as Partial<ChartLayer>,
                          true
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Add Row
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {chartLayer.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-1.5">
                        <ColorPickerButton
                          compact
                          title={`Color for ${item.label}`}
                          value={item.color}
                          palettes={palettes}
                          onSaveToPalette={onSaveToPalette}
                          onRemoveFromPalette={onRemoveFromPalette}
                          onChange={(next) =>
                            onUpdate(
                              {
                                items: chartLayer.items.map((it) =>
                                  it.id === item.id ? { ...it, color: next } : it
                                ),
                              } as Partial<ChartLayer>,
                              true
                            )
                          }
                        />
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) =>
                            onUpdate(
                              {
                                items: chartLayer.items.map((it) =>
                                  it.id === item.id ? { ...it, label: e.target.value } : it
                                ),
                              } as Partial<ChartLayer>,
                              true
                            )
                          }
                          className="flex-1 min-w-0 h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                        />
                        <input
                          type="number"
                          value={item.value}
                          onChange={(e) =>
                            onUpdate(
                              {
                                items: chartLayer.items.map((it) =>
                                  it.id === item.id
                                    ? { ...it, value: Number(e.target.value) || 0 }
                                    : it
                                ),
                              } as Partial<ChartLayer>,
                              true
                            )
                          }
                          className="w-16 h-9 px-2 rounded-lg border border-slate-200 bg-white font-mono text-xs text-slate-900 tabular-nums"
                        />
                        {chartLayer.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate(
                                {
                                  items: chartLayer.items.filter((it) => it.id !== item.id),
                                } as Partial<ChartLayer>,
                                true
                              )
                            }
                            className="p-1.5 text-slate-400 hover:text-red-600"
                            aria-label="Remove row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {layer.type === 'group' && (
            <div className="space-y-3">
              {onUngroup && (
                <button
                  type="button"
                  onClick={onUngroup}
                  className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Ungroup className="w-4 h-4" />
                  Ungroup ({layer.children.length} items)
                </button>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ flipX: !layer.flipX }, true)}
                  className={`min-h-[40px] rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                    layer.flipX
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  Flip H
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ flipY: !layer.flipY }, true)}
                  className={`min-h-[40px] rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                    layer.flipY
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  Flip V
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  Grouped Layers ({layer.children.length})
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {[...layer.children].reverse().map((child) => (
                    <div
                      key={child.id}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {child.name}
                      </span>
                      <span className="text-[10px] text-slate-500 capitalize shrink-0">
                        {child.type}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Ungroup at any time to edit individual elements inside.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'effects' && (
        <div className="space-y-4">
          {layer.type === 'group' ? (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-center">
              <div className="text-xs font-semibold text-slate-800">Group Effects</div>
              <p className="text-[11px] text-slate-500">
                Use Arrange to set group opacity, blend mode, and shape masks, or ungroup to adjust
                per-layer filters.
              </p>
              {onUngroup && (
                <button
                  type="button"
                  onClick={onUngroup}
                  className="w-full min-h-[38px] rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center justify-center gap-1.5"
                >
                  <Ungroup className="w-3.5 h-3.5" />
                  Ungroup Layers
                </button>
              )}
            </div>
          ) : layer.type === 'text' ? (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Outline Stroke</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {layer.strokeWidth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={layer.strokeWidth}
                  onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) }, true)}
                  className="w-full accent-blue-600"
                />
                <PaintSlotControl
                  title="Outline Stroke Fill"
                  value={layer.strokeColor}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                  onStartEyedropper={() =>
                    onStartEyedropper((hex) =>
                      onUpdate({ strokeColor: { type: 'solid', color: hex } }, true)
                    )
                  }
                  onChange={(next) => onUpdate({ strokeColor: next }, true)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-700">Drop Shadow</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {layer.shadowBlur}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={layer.shadowBlur}
                  onChange={(e) => onUpdate({ shadowBlur: Number(e.target.value) }, true)}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-xs font-semibold text-slate-700 block">
                  Highlight Box Background
                </span>
                <PaintSlotControl
                  title="Highlight Box Color"
                  allowNone
                  isNone={isTransparentPaint(layer.backgroundColor)}
                  onSelectNone={() => onUpdate({ backgroundColor: 'transparent' }, true)}
                  value={toPaintFill(layer.backgroundColor, '#FDE047')}
                  palettes={palettes}
                  onSaveToPalette={onSaveToPalette}
                  onRemoveFromPalette={onRemoveFromPalette}
                  onStartEyedropper={() =>
                    onStartEyedropper((hex) =>
                      onUpdate({ backgroundColor: { type: 'solid', color: hex } }, true)
                    )
                  }
                  onChange={(next) => onUpdate({ backgroundColor: next }, true)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Sticker Border & Drop Shadow (Images, SVGs, Shapes, Frames, Charts) */}
              {layer.type !== 'brush' && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Sticker Border &amp; Shadow
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate(
                            {
                              outline: { width: 10, color: '#FFFFFF' },
                              dropShadow: layer.dropShadow?.enabled
                                ? layer.dropShadow
                                : {
                                    enabled: true,
                                    color: 'rgba(15,23,42,0.28)',
                                    blur: 14,
                                    offsetX: 0,
                                    offsetY: 6,
                                  },
                            },
                            true
                          )
                        }
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-600 text-[10px] font-semibold text-slate-700 flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3 text-blue-600" />
                        White Sticker
                      </button>
                      {(layer.outline?.width ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => onUpdate({ outline: { width: 0, color: '#FFFFFF' } }, true)}
                          className="text-[10px] text-slate-500 px-1.5"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-600">
                        Border Width:{' '}
                        <span className="font-mono tabular-nums">
                          {layer.outline?.width ?? 0}px
                        </span>
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      value={layer.outline?.width ?? 0}
                      onChange={(e) =>
                        onUpdate(
                          {
                            outline: {
                              width: Number(e.target.value),
                              color: layer.outline?.color ?? '#FFFFFF',
                            },
                          },
                          true
                        )
                      }
                      className="w-full accent-blue-600"
                    />
                    <PaintSlotControl
                      title="Sticker Border Fill"
                      value={layer.outline?.color ?? '#FFFFFF'}
                      palettes={palettes}
                      onSaveToPalette={onSaveToPalette}
                      onRemoveFromPalette={onRemoveFromPalette}
                      onStartEyedropper={() =>
                        onStartEyedropper((hex) =>
                          onUpdate(
                            {
                              outline: {
                                width: Math.max(4, layer.outline?.width ?? 8),
                                color: { type: 'solid', color: hex },
                              },
                            },
                            true
                          )
                        )
                      }
                      onChange={(next) =>
                        onUpdate(
                          {
                            outline: {
                              width: Math.max(4, layer.outline?.width ?? 8),
                              color: next,
                            },
                          },
                          true
                        )
                      }
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">Drop Shadow</span>
                      <div className="flex items-center gap-2">
                        {layer.dropShadow?.enabled && (
                          <ColorPickerButton
                            compact
                            title="Drop Shadow Color"
                            value={layer.dropShadow.color}
                            palettes={palettes}
                            onSaveToPalette={onSaveToPalette}
                            onRemoveFromPalette={onRemoveFromPalette}
                            onChange={(next) =>
                              onUpdate(
                                {
                                  dropShadow: { ...layer.dropShadow!, color: next },
                                },
                                true
                              )
                            }
                          />
                        )}
                        <input
                          type="checkbox"
                          checked={Boolean(layer.dropShadow?.enabled)}
                          onChange={(e) =>
                            onUpdate(
                              {
                                dropShadow: {
                                  enabled: e.target.checked,
                                  color: layer.dropShadow?.color ?? 'rgba(15,23,42,0.32)',
                                  blur: layer.dropShadow?.blur ?? 16,
                                  offsetX: layer.dropShadow?.offsetX ?? 0,
                                  offsetY: layer.dropShadow?.offsetY ?? 8,
                                },
                              },
                              true
                            )
                          }
                          className="w-4 h-4 accent-blue-600"
                        />
                      </div>
                    </div>

                    {layer.dropShadow?.enabled && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span>Blur</span>
                            <span className="font-mono tabular-nums">
                              {layer.dropShadow.blur}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={48}
                            value={layer.dropShadow.blur}
                            onChange={(e) =>
                              onUpdate(
                                {
                                  dropShadow: {
                                    ...layer.dropShadow!,
                                    blur: Number(e.target.value),
                                  },
                                },
                                true
                              )
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span>Offset X</span>
                            <span className="font-mono tabular-nums">
                              {layer.dropShadow.offsetX}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-30}
                            max={30}
                            value={layer.dropShadow.offsetX}
                            onChange={(e) =>
                              onUpdate(
                                {
                                  dropShadow: {
                                    ...layer.dropShadow!,
                                    offsetX: Number(e.target.value),
                                  },
                                },
                                true
                              )
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span>Offset Y</span>
                            <span className="font-mono tabular-nums">
                              {layer.dropShadow.offsetY}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-30}
                            max={30}
                            value={layer.dropShadow.offsetY}
                            onChange={(e) =>
                              onUpdate(
                                {
                                  dropShadow: {
                                    ...layer.dropShadow!,
                                    offsetY: Number(e.target.value),
                                  },
                                },
                                true
                              )
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(layer.type === 'image' || layer.type === 'frame') && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">Filter Presets</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PHOTO_FILTER_PRESETS.map((p) => (
                      <button
                        key={p.name}
                        type="button"
                        onClick={() =>
                          onUpdate(
                            { filters: { ...DEFAULT_FILTERS, ...p.patch } } as Partial<LayerItem>,
                            true
                          )
                        }
                        className="py-2 px-1 rounded-lg border border-slate-200 bg-white hover:border-blue-600 text-[10px] font-medium text-slate-700 truncate"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {'filters' in layer && (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">
                        Color Tint / Recolor
                      </span>
                      <ColorPickerButton
                        compact
                        title="Color Tint"
                        allowOpacity={false}
                        value={layer.filters.tintColor}
                        palettes={palettes}
                        onSaveToPalette={onSaveToPalette}
                        onRemoveFromPalette={onRemoveFromPalette}
                        onStartEyedropper={() =>
                          onStartEyedropper((hex) => updateFilter({ tintColor: hex }))
                        }
                        onChange={(next) => updateFilter({ tintColor: next })}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Tint Strength</span>
                      <span className="font-mono tabular-nums">{layer.filters.tintStrength}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={layer.filters.tintStrength}
                      onChange={(e) => updateFilter({ tintStrength: Number(e.target.value) })}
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
                      { key: 'sepia', label: 'Sepia', min: 0, max: 100, unit: '%' },
                      { key: 'grayscale', label: 'Grayscale', min: 0, max: 100, unit: '%' },
                    ] as const
                  ).map((slider) => (
                    <div key={slider.key}>
                      <div className="flex justify-between text-xs text-slate-600 mb-0.5">
                        <span>{slider.label}</span>
                        <span className="font-mono tabular-nums">
                          {layer.filters[slider.key]}
                          {slider.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={layer.filters[slider.key]}
                        onChange={(e) => updateFilter({ [slider.key]: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({ filters: { ...DEFAULT_FILTERS } } as Partial<LayerItem>, true)
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Reset All Filters
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'animate' && (
        <AssetAnimationEditor
          animation={layer.animation}
          layerName={layer.name}
          onChange={(nextAnim, commit = true) => onUpdate({ animation: nextAnim }, commit)}
          onPreviewSlide={onPreviewSlide}
          onApplyToAllOnSlide={onApplyAnimationToAllOnSlide}
          onOpenAnimationViewer={onOpenAnimationViewer}
        />
      )}

      {tab === 'arrange' && (
        <div className="space-y-4">
          {/* Align to Canvas (Canva Position Bar) */}
          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1.5">Align to Canvas</div>
            <div className="grid grid-cols-6 gap-1">
              <button
                type="button"
                onClick={() => onUpdate({ x: 0 }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Left"
              >
                <AlignStartVertical className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ x: Math.round((canvasWidth - layer.width) / 2) }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Center Horizontal"
              >
                <AlignCenterVertical className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ x: canvasWidth - layer.width }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Right"
              >
                <AlignEndVertical className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ y: 0 }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Top"
              >
                <AlignStartHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ y: Math.round((canvasHeight - layer.height) / 2) }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Middle Vertical"
              >
                <AlignCenterHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ y: canvasHeight - layer.height }, true)}
                className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
                title="Align Bottom"
              >
                <AlignEndHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Precision Touch Nudge Pad + Dedicated Bottom Bar Launcher */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-700">Nudge</span>
                <button
                  type="button"
                  onClick={() => setNudgeStep((s) => (s === 1 ? 10 : 1))}
                  className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-slate-700"
                >
                  {nudgeStep}px
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdate({ x: layer.x - nudgeStep }, true)}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ y: layer.y - nudgeStep }, true)}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ y: layer.y + nudgeStep }, true)}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ x: layer.x + nudgeStep }, true)}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {onOpenNudge && (
              <button
                type="button"
                onClick={onOpenNudge}
                className="w-full min-h-[34px] rounded-lg bg-white border border-slate-200 hover:border-blue-600 text-[11px] font-semibold text-blue-700 flex items-center justify-center gap-1.5"
              >
                Open Compact Nudge Bar
              </button>
            )}
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-1">
              <span>Opacity</span>
              <span className="font-mono">{Math.round(layer.opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(layer.opacity * 100)}
              onChange={(e) => onUpdate({ opacity: Number(e.target.value) / 100 }, true)}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Blend Mode</label>
            <select
              value={layer.blendMode}
              onChange={(e) => onUpdate({ blendMode: e.target.value as BlendMode }, true)}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 mb-1.5">Shape Mask</div>
            <div className="grid grid-cols-4 gap-1.5">
              {MASKS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ mask: m.id }, true)}
                  className={`py-2 px-1 rounded-lg border text-[11px] font-medium ${
                    layer.mask === m.id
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
              onClick={() => onUpdate({ flipX: !layer.flipX }, true)}
              className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1 text-xs font-medium ${
                layer.flipX
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FlipHorizontal className="w-4 h-4" /> Flip H
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ flipY: !layer.flipY }, true)}
              className={`min-h-[40px] rounded-xl border flex items-center justify-center gap-1 text-xs font-medium ${
                layer.flipY
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FlipVertical className="w-4 h-4" /> Flip V
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ rotation: (layer.rotation + 90) % 360 }, true)}
              className="min-h-[40px] rounded-xl border border-slate-200 flex items-center justify-center gap-1 text-xs text-slate-700 hover:bg-slate-50"
            >
              <RotateCw className="w-4 h-4" /> 90°
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!canMoveForward}
              onClick={() => onMoveOrder('up')}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:cursor-not-allowed"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" /> Forward
            </button>
            <button
              type="button"
              disabled={!canMoveBackward}
              onClick={() => onMoveOrder('down')}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5 disabled:opacity-35 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:hover:bg-slate-100 disabled:cursor-not-allowed"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" /> Backward
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onDuplicate}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100 flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      <AttributionModal info={inspectorAttribution} onClose={() => setInspectorAttribution(null)} />
    </div>
  );
};

interface MultiSelectionInspectorProps {
  layers: LayerItem[];
  onGroup: () => void;
  onUpdateBatch: (updates: Array<{ id: string; patch: Partial<LayerItem> }>) => void;
  onDuplicateAll: () => void;
  onDeleteAll: () => void;
  onPreviewSlide?: () => void;
}

export const MultiSelectionInspector: React.FC<MultiSelectionInspectorProps> = ({
  layers,
  onGroup,
  onUpdateBatch,
  onDuplicateAll,
  onDeleteAll,
  onPreviewSlide,
}) => {
  const bounds = useMemo(() => getMultiLayerBounds(layers), [layers]);
  const avgOpacity = useMemo(
    () =>
      layers.length > 0
        ? Math.round((layers.reduce((sum, l) => sum + l.opacity, 0) / layers.length) * 100)
        : 100,
    [layers]
  );

  const alignToSelection = (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => {
    onUpdateBatch(
      layers.map((l) => {
        if (mode === 'left') return { id: l.id, patch: { x: bounds.x } };
        if (mode === 'centerX') {
          return { id: l.id, patch: { x: Math.round(bounds.x + (bounds.width - l.width) / 2) } };
        }
        if (mode === 'right') {
          return { id: l.id, patch: { x: Math.round(bounds.x + bounds.width - l.width) } };
        }
        if (mode === 'top') return { id: l.id, patch: { y: bounds.y } };
        if (mode === 'centerY') {
          return { id: l.id, patch: { y: Math.round(bounds.y + (bounds.height - l.height) / 2) } };
        }
        return { id: l.id, patch: { y: Math.round(bounds.y + bounds.height - l.height) } };
      })
    );
  };

  return (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-blue-900">
            {layers.length} Elements Selected
          </span>
          <span className="text-[10px] font-mono text-blue-700">
            {bounds.width}×{bounds.height}
          </span>
        </div>
        <button
          type="button"
          onClick={onGroup}
          className="w-full min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-xs"
        >
          <Group className="w-4 h-4" />
          Group Elements
        </button>
      </div>

      <div>
        <div className="text-xs font-semibold text-slate-700 mb-1.5">Align Selected Elements</div>
        <div className="grid grid-cols-6 gap-1">
          <button
            type="button"
            onClick={() => alignToSelection('left')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Left"
          >
            <AlignStartVertical className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alignToSelection('centerX')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Center Horizontal"
          >
            <AlignCenterVertical className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alignToSelection('right')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Right"
          >
            <AlignEndVertical className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alignToSelection('top')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Top"
          >
            <AlignStartHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alignToSelection('centerY')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Middle Vertical"
          >
            <AlignCenterHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => alignToSelection('bottom')}
            className="min-h-[38px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50"
            title="Align Bottom"
          >
            <AlignEndHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold text-slate-700 mb-1.5">Distribute &amp; Tidy Up</div>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={layers.length < 3}
            onClick={() => onUpdateBatch(distributeSelectedLayers(layers, 'horizontal'))}
            className="min-h-[40px] px-2 rounded-xl border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            Distribute H
          </button>
          <button
            type="button"
            disabled={layers.length < 3}
            onClick={() => onUpdateBatch(distributeSelectedLayers(layers, 'vertical'))}
            className="min-h-[40px] px-2 rounded-xl border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
          >
            Distribute V
          </button>
          <button
            type="button"
            disabled={layers.length < 2}
            onClick={() => onUpdateBatch(tidyUpSelectedLayers(layers))}
            className="min-h-[40px] px-2 rounded-xl border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40 flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Tidy Up
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdateBatch(layers.map((l) => ({ id: l.id, patch: { flipX: !l.flipX } })))
          }
          className="min-h-[40px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
        >
          <FlipHorizontal className="w-3.5 h-3.5" /> Flip Each H
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdateBatch(layers.map((l) => ({ id: l.id, patch: { flipY: !l.flipY } })))
          }
          className="min-h-[40px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
        >
          <FlipVertical className="w-3.5 h-3.5" /> Flip Each V
        </button>
      </div>

      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            Staggered Animation
          </span>
          {onPreviewSlide && (
            <button
              type="button"
              onClick={onPreviewSlide}
              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <Play className="w-3 h-3 fill-current" /> Preview
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(['rise', 'pan', 'pop', 'fade'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => {
                const updated = applyStaggeredAnimationToLayers(
                  layers,
                  layers.map((l) => l.id),
                  kind,
                  'up',
                  180
                );
                onUpdateBatch(updated.map((l) => ({ id: l.id, patch: { animation: l.animation } })));
              }}
              className="min-h-[36px] rounded-lg border border-slate-200 bg-white hover:border-blue-600 text-[11px] font-semibold text-slate-800 capitalize"
            >
              {kind}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdateBatch(
              layers.map((l) => ({ id: l.id, patch: { animation: { ...DEFAULT_LAYER_ANIMATION } } }))
            )
          }
          className="w-full min-h-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-600 flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Clear animations on selected
        </button>
      </div>

      <div>
        <div className="flex justify-between text-xs text-slate-600 mb-1">
          <span>Selection Opacity</span>
          <span className="font-mono">{avgOpacity}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={avgOpacity}
          onChange={(e) => {
            const val = Number(e.target.value) / 100;
            onUpdateBatch(layers.map((l) => ({ id: l.id, patch: { opacity: val } })));
          }}
          className="w-full accent-blue-600"
        />
      </div>

      <div className="space-y-1 max-h-40 overflow-y-auto">
        {layers.map((l) => (
          <div
            key={l.id}
            className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
          >
            <span className="text-xs font-medium text-slate-800 truncate">{l.name}</span>
            <span className="text-[10px] text-slate-500 capitalize shrink-0">{l.type}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onDuplicateAll}
          className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5"
        >
          <Copy className="w-3.5 h-3.5" /> Duplicate
        </button>
        <button
          type="button"
          onClick={onDeleteAll}
          className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100 flex items-center justify-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </div>
    </div>
  );
};

