import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Pipette, Plus, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import {
  DEFAULT_SWATCHES,
  PRESET_GRADIENTS,
  paintFillFallbackColor,
  paintFillToCss,
  toPaintFill,
} from '../data/palettes';
import { fileToDataUrl } from '../data/fonts';
import {
  OFFLINE_SURFACE_TEXTURES,
  generateSurfaceTextureDataUrl,
} from '../engine/proceduralTextures';
import {
  AnyPaint,
  GradientSpec,
  PaintFill,
  SavedPalette,
  TextureFillSpec,
} from '../types/studio';
import { colorsEqual, formatHexColor, parseColorString } from '../utils/color';
import { ColorPickerButton, StudioColorPickerModal } from './StudioColorPickerModal';

interface ColorGradientPickerProps {
  value: PaintFill;
  onChange: (next: PaintFill) => void;
  allowGradient?: boolean;
  allowTexture?: boolean;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onStartEyedropper?: () => void;
  label?: string;
}

const DEFAULT_TEXTURE_SPEC: TextureFillSpec = {
  srcDataUrl: generateSurfaceTextureDataUrl('paper-grain'),
  label: 'Paper Grain',
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  opacity: 1,
  fit: 'tile',
};

export const ColorGradientPicker: React.FC<ColorGradientPickerProps> = ({
  value,
  onChange,
  allowGradient = true,
  allowTexture = true,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onStartEyedropper,
  label,
}) => {
  const resolveTabFromValue = (v: PaintFill): 'solid' | 'gradient' | 'texture' => {
    if (v.type === 'texture' && allowTexture) return 'texture';
    if (v.type === 'gradient' && allowGradient) return 'gradient';
    return 'solid';
  };

  const [mode, setMode] = useState<'solid' | 'gradient' | 'texture'>(() => resolveTabFromValue(value));
  const [pickerOpen, setPickerOpen] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const nextTab = resolveTabFromValue(value);
    setMode(nextTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.type, allowGradient, allowTexture]);

  const solidColor = paintFillFallbackColor(value, '#2563EB');
  const [codeDraft, setCodeDraft] = useState(solidColor);

  useEffect(() => {
    setCodeDraft(solidColor);
  }, [solidColor]);

  const currentGradient: GradientSpec =
    value.type === 'gradient'
      ? value.gradient
      : {
          kind: 'linear',
          angle: 135,
          stops: [
            { id: 's1', offset: 0, color: solidColor },
            { id: 's2', offset: 1, color: '#38BDF8' },
          ],
        };

  const currentTexture: TextureFillSpec =
    value.type === 'texture' ? value.texture : DEFAULT_TEXTURE_SPEC;

  const switchMode = (nextMode: 'solid' | 'gradient' | 'texture') => {
    setMode(nextMode);
    if (nextMode === 'solid') {
      onChange({ type: 'solid', color: solidColor });
    } else if (nextMode === 'gradient') {
      onChange({ type: 'gradient', gradient: currentGradient });
    } else {
      onChange({ type: 'texture', texture: currentTexture });
    }
  };

  const updateGradient = (patch: Partial<GradientSpec>) => {
    onChange({
      type: 'gradient',
      gradient: { ...currentGradient, ...patch },
    });
  };

  const updateTexture = (patch: Partial<TextureFillSpec>) => {
    onChange({
      type: 'texture',
      texture: { ...currentTexture, ...patch },
    });
  };

  const addGradientStop = () => {
    if (currentGradient.stops.length >= 5) return;
    const newStop = {
      id: `stop-${Date.now()}`,
      offset: 0.5,
      color: '#FFFFFF',
    };
    updateGradient({ stops: [...currentGradient.stops, newStop] });
  };

  const updateStop = (id: string, patch: { color?: string; offset?: number }) => {
    updateGradient({
      stops: currentGradient.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const removeStop = (id: string) => {
    if (currentGradient.stops.length <= 2) return;
    updateGradient({
      stops: currentGradient.stops.filter((s) => s.id !== id),
    });
  };

  const handleUploadTexture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      updateTexture({
        srcDataUrl: dataUrl,
        label: file.name.replace(/\.[^.]+$/, ''),
        fit: 'cover',
        scale: 1,
        offsetX: 0,
        offsetY: 0,
      });
    } catch {
      // ignore invalid file
    }
  };

  const showModeTabs = allowGradient || allowTexture;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        {label && <span className="text-xs font-semibold text-slate-700">{label}</span>}
        {showModeTabs && (
          <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => switchMode('solid')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'solid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Solid
            </button>
            {allowGradient && (
              <button
                type="button"
                onClick={() => switchMode('gradient')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'gradient'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Gradient
              </button>
            )}
            {allowTexture && (
              <button
                type="button"
                onClick={() => switchMode('texture')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'texture'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Texture
              </button>
            )}
          </div>
        )}
      </div>

      {mode === 'solid' ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/30 flex items-center justify-between gap-2 transition-colors"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-6 h-6 rounded-md border border-slate-300 checkerboard-bg overflow-hidden shrink-0">
                <span className="block w-full h-full" style={{ backgroundColor: solidColor }} />
              </span>
              <span className="text-xs font-semibold text-slate-800 truncate">
                Color Picker (Saturation & Opacity)
              </span>
            </span>
            <SlidersHorizontal className="w-4 h-4 text-blue-600 shrink-0" />
          </button>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={codeDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setCodeDraft(raw);
                const parsed = parseColorString(raw);
                if (parsed) {
                  onChange({ type: 'solid', color: formatHexColor(parsed, true) });
                }
              }}
              className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              placeholder="#2563EB or rgba(...)"
              aria-label="Custom color code"
            />
            {onStartEyedropper && (
              <button
                type="button"
                onClick={onStartEyedropper}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                title="Sample color from canvas"
              >
                <Pipette className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSaveToPalette(solidColor)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              title="Save swatch to custom palette"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-8 gap-1.5">
            {DEFAULT_SWATCHES.map((hex) => {
              const active = colorsEqual(solidColor, hex);
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange({ type: 'solid', color: hex })}
                  className={`w-full aspect-square rounded-lg border transition-transform active:scale-95 ${
                    active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Color ${hex}`}
                />
              );
            })}
          </div>

          <StudioColorPickerModal
            open={pickerOpen}
            title={label ? `${label} Color` : 'Custom Color Picker'}
            value={solidColor}
            allowOpacity={true}
            palettes={palettes}
            onChange={(next) => onChange({ type: 'solid', color: next })}
            onClose={() => setPickerOpen(false)}
            onSaveToPalette={(hex) => onSaveToPalette(hex)}
            onRemoveFromPalette={onRemoveFromPalette}
            onStartEyedropper={onStartEyedropper}
          />

          {palettes
            .filter((pal) => pal.colors.length > 0)
            .map((pal) => (
              <div key={pal.id} className="pt-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-medium text-slate-500">{pal.name}</span>
                  {(pal.id === 'palette-user' || pal.id === 'palette-custom') &&
                    onRemoveFromPalette &&
                    pal.colors.some((c) => colorsEqual(c, solidColor)) && (
                      <button
                        type="button"
                        onClick={() => onRemoveFromPalette(pal.id, solidColor)}
                        className="text-[10px] font-medium text-red-600 hover:text-red-700 inline-flex items-center gap-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pal.colors.map((hex, i) => {
                    const active = colorsEqual(solidColor, hex);
                    return (
                      <button
                        key={`${pal.id}-${i}`}
                        type="button"
                        onClick={() => onChange({ type: 'solid', color: hex })}
                        className={`w-8 h-8 rounded-lg border transition-transform active:scale-95 ${
                          active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`${pal.name} color ${hex}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
        </div>
      ) : mode === 'gradient' ? (
        <div className="space-y-3">
          <div
            className="h-10 w-full rounded-xl border border-slate-200"
            style={{ background: paintFillToCss({ type: 'gradient', gradient: currentGradient }) }}
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => updateGradient({ kind: 'linear' })}
                className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                  currentGradient.kind === 'linear' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Linear
              </button>
              <button
                type="button"
                onClick={() => updateGradient({ kind: 'radial' })}
                className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                  currentGradient.kind === 'radial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Radial
              </button>
            </div>
            <button
              type="button"
              onClick={() => onSaveToPalette(currentGradient)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Save
            </button>
          </div>

          {currentGradient.kind === 'linear' && (
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Angle</span>
                <span className="font-mono tabular-nums">{currentGradient.angle}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={currentGradient.angle}
                onChange={(e) => updateGradient({ angle: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Color Stops</span>
              {currentGradient.stops.length < 5 && (
                <button
                  type="button"
                  onClick={addGradientStop}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Stop
                </button>
              )}
            </div>
            {currentGradient.stops.map((stop) => (
              <div key={stop.id} className="flex items-center gap-2">
                <ColorPickerButton
                  compact
                  title="Gradient Stop Color"
                  value={stop.color}
                  allowOpacity={true}
                  palettes={palettes}
                  onSaveToPalette={(hex) => onSaveToPalette(hex)}
                  onRemoveFromPalette={onRemoveFromPalette}
                  onChange={(next) => updateStop(stop.id, { color: next })}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(stop.offset * 100)}
                  onChange={(e) => updateStop(stop.id, { offset: Number(e.target.value) / 100 })}
                  className="flex-1 accent-blue-600"
                />
                <span className="font-mono text-[11px] tabular-nums text-slate-500 w-9 text-right">
                  {Math.round(stop.offset * 100)}%
                </span>
                {currentGradient.stops.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeStop(stop.id)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">Preset Gradients</div>
            <div className="grid grid-cols-6 gap-1.5">
              {PRESET_GRADIENTS.map((pg) => (
                <button
                  key={pg.name}
                  type="button"
                  onClick={() => onChange({ type: 'gradient', gradient: pg.gradient })}
                  title={pg.name}
                  className="w-full aspect-square rounded-lg border border-slate-200 transition-transform active:scale-95"
                  style={{ background: paintFillToCss({ type: 'gradient', gradient: pg.gradient }) }}
                />
              ))}
              {palettes.flatMap((p) =>
                p.gradients.map((g, idx) => (
                  <button
                    key={`${p.id}-g-${idx}`}
                    type="button"
                    onClick={() => onChange({ type: 'gradient', gradient: g })}
                    className="w-full aspect-square rounded-lg border border-slate-200 transition-transform active:scale-95"
                    style={{ background: paintFillToCss({ type: 'gradient', gradient: g }) }}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div
              className="h-11 flex-1 rounded-xl border border-slate-200 checkerboard-bg overflow-hidden"
              style={{ background: paintFillToCss({ type: 'texture', texture: currentTexture }) }}
            />
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              Upload Image
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadTexture}
              className="hidden"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600">Texture Fit</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => updateTexture({ fit: 'tile' })}
                className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                  (currentTexture.fit ?? 'tile') === 'tile'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Tile
              </button>
              <button
                type="button"
                onClick={() => updateTexture({ fit: 'cover' })}
                className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                  currentTexture.fit === 'cover'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Cover
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                <span>Scale</span>
                <span className="font-mono tabular-nums">{Math.round((currentTexture.scale || 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={250}
                value={Math.round((currentTexture.scale || 1) * 100)}
                onChange={(e) => updateTexture({ scale: Number(e.target.value) / 100 })}
                className="w-full accent-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                  <span>Offset X</span>
                  <span className="font-mono tabular-nums">{Math.round(currentTexture.offsetX || 0)}px</span>
                </div>
                <input
                  type="range"
                  min={-160}
                  max={160}
                  value={Math.round(currentTexture.offsetX || 0)}
                  onChange={(e) => updateTexture({ offsetX: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                  <span>Offset Y</span>
                  <span className="font-mono tabular-nums">{Math.round(currentTexture.offsetY || 0)}px</span>
                </div>
                <input
                  type="range"
                  min={-160}
                  max={160}
                  value={Math.round(currentTexture.offsetY || 0)}
                  onChange={(e) => updateTexture({ offsetY: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                <span>Texture Opacity</span>
                <span className="font-mono tabular-nums">{Math.round((currentTexture.opacity ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round((currentTexture.opacity ?? 1) * 100)}
                onChange={(e) => updateTexture({ opacity: Number(e.target.value) / 100 })}
                className="w-full accent-blue-600"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] font-medium text-slate-600">Optional Tint</span>
              <div className="flex items-center gap-1.5">
                {currentTexture.tintColor && (
                  <button
                    type="button"
                    onClick={() => updateTexture({ tintColor: undefined })}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear
                  </button>
                )}
                <ColorPickerButton
                  compact
                  title="Texture Tint"
                  value={currentTexture.tintColor || '#FFFFFF'}
                  allowOpacity={false}
                  palettes={palettes}
                  onChange={(hex) => updateTexture({ tintColor: hex })}
                />
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">Offline Texture Presets</div>
            <div className="grid grid-cols-4 gap-1.5">
              {OFFLINE_SURFACE_TEXTURES.map((texPreset) => {
                const url = generateSurfaceTextureDataUrl(texPreset.id);
                const selected =
                  value.type === 'texture' && currentTexture.label === texPreset.label;
                return (
                  <button
                    key={texPreset.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        type: 'texture',
                        texture: {
                          srcDataUrl: url,
                          label: texPreset.label,
                          scale: 1,
                          offsetX: 0,
                          offsetY: 0,
                          opacity: 1,
                          fit: 'tile',
                        },
                      })
                    }
                    className={`rounded-lg border p-1 flex flex-col items-center gap-1 transition-all ${
                      selected
                        ? 'border-blue-600 ring-2 ring-blue-600/25 bg-blue-50/40'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span
                      className="w-full h-8 rounded-md border border-slate-200 block"
                      style={{
                        background: `url("${url}") center / 36px 36px repeat`,
                      }}
                    />
                    <span className="text-[10px] font-medium text-slate-700 truncate w-full text-center">
                      {texPreset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface PaintSlotControlProps {
  value: AnyPaint;
  onChange: (next: PaintFill) => void;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onStartEyedropper?: () => void;
  title?: string;
  allowNone?: boolean;
  isNone?: boolean;
  onSelectNone?: () => void;
}

export const PaintSlotControl: React.FC<PaintSlotControlProps> = ({
  value,
  onChange,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onStartEyedropper,
  title = 'Color & Fill',
  allowNone = false,
  isNone = false,
  onSelectNone,
}) => {
  const [expandedMode, setExpandedMode] = useState<'none' | 'solid' | 'gradient' | 'texture'>(() => {
    const pf = toPaintFill(value);
    if (pf.type === 'gradient') return 'gradient';
    if (pf.type === 'texture') return 'texture';
    return 'none';
  });

  const paintVal = toPaintFill(value);
  const solidHex = paintFillFallbackColor(paintVal, '#FDE047');

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {allowNone && onSelectNone && (
          <button
            type="button"
            onClick={() => {
              setExpandedMode('none');
              onSelectNone();
            }}
            className={`px-2.5 min-h-[34px] rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isNone
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            None
          </button>
        )}
        <ColorPickerButton
          compact
          title={title}
          value={solidHex}
          allowOpacity={true}
          palettes={palettes}
          onSaveToPalette={(hex) => onSaveToPalette(hex)}
          onRemoveFromPalette={onRemoveFromPalette}
          onStartEyedropper={onStartEyedropper}
          onChange={(hex) => onChange({ type: 'solid', color: hex })}
        />
        <button
          type="button"
          onClick={() => setExpandedMode((m) => (m === 'gradient' ? 'none' : 'gradient'))}
          className={`px-2.5 min-h-[34px] rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
            expandedMode === 'gradient' || (!isNone && paintVal.type === 'gradient')
              ? 'border-blue-600 bg-blue-50 text-blue-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Gradient
        </button>
        <button
          type="button"
          onClick={() => setExpandedMode((m) => (m === 'texture' ? 'none' : 'texture'))}
          className={`px-2.5 min-h-[34px] rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
            expandedMode === 'texture' || (!isNone && paintVal.type === 'texture')
              ? 'border-blue-600 bg-blue-50 text-blue-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ImageIcon className="w-3 h-3" />
          Texture
        </button>
      </div>

      {/* Swatch presets mirroring Text Color swatches */}
      <div className="grid grid-cols-8 gap-1.5">
        {DEFAULT_SWATCHES.map((hex) => {
          const active = !isNone && paintVal.type === 'solid' && colorsEqual(paintVal.color, hex);
          return (
            <button
              key={hex}
              type="button"
              onClick={() => onChange({ type: 'solid', color: hex })}
              className={`w-full aspect-square rounded-lg border transition-transform active:scale-95 ${
                active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
              }`}
              style={{ backgroundColor: hex }}
              aria-label={`Preset ${hex}`}
            />
          );
        })}
      </div>

      {palettes
        .filter((pal) => pal.colors.length > 0)
        .map((pal) => (
          <div key={pal.id} className="space-y-1">
            <div className="text-[10px] font-medium text-slate-500">{pal.name}</div>
            <div className="flex flex-wrap gap-1.5">
              {pal.colors.map((hex, i) => {
                const active =
                  !isNone && paintVal.type === 'solid' && colorsEqual(paintVal.color, hex);
                return (
                  <button
                    key={`${pal.id}-slot-${i}`}
                    type="button"
                    onClick={() => onChange({ type: 'solid', color: hex })}
                    className={`w-7 h-7 rounded-lg border transition-transform active:scale-95 ${
                      active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`${pal.name} ${hex}`}
                  />
                );
              })}
            </div>
          </div>
        ))}

      {(expandedMode === 'gradient' || expandedMode === 'texture') && (
        <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <ColorGradientPicker
            value={
              expandedMode === 'gradient' && paintVal.type !== 'gradient'
                ? {
                    type: 'gradient',
                    gradient: {
                      kind: 'linear',
                      angle: 135,
                      stops: [
                        { id: 's1', offset: 0, color: solidHex },
                        { id: 's2', offset: 1, color: '#38BDF8' },
                      ],
                    },
                  }
                : expandedMode === 'texture' && paintVal.type !== 'texture'
                ? { type: 'texture', texture: DEFAULT_TEXTURE_SPEC }
                : paintVal
            }
            onChange={onChange}
            palettes={palettes}
            onSaveToPalette={onSaveToPalette}
            onRemoveFromPalette={onRemoveFromPalette}
            onStartEyedropper={onStartEyedropper}
          />
        </div>
      )}
    </div>
  );
};
