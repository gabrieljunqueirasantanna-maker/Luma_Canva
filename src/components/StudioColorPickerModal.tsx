import React, { useEffect, useRef, useState } from 'react';
import { Check, Pipette, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { DEFAULT_SWATCHES } from '../data/palettes';
import { SavedPalette } from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import {
  HsvaColor,
  clamp,
  colorsEqual,
  formatHexColor,
  formatRgbaCss,
  hsvaToRgba,
  parseColorString,
  rgbaToHsva,
} from '../utils/color';

interface StudioColorPickerModalProps {
  open: boolean;
  title?: string;
  value: string;
  allowOpacity?: boolean;
  palettes?: SavedPalette[];
  onChange: (nextColor: string) => void;
  onClose: () => void;
  onSaveToPalette?: (hex: string) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onStartEyedropper?: () => void;
}

export const StudioColorPickerModal: React.FC<StudioColorPickerModalProps> = ({
  open,
  title = 'Custom Color Picker',
  value,
  allowOpacity = true,
  palettes = [],
  onChange,
  onClose,
  onSaveToPalette,
  onRemoveFromPalette,
  onStartEyedropper,
}) => {
  const [hsva, setHsva] = useState<HsvaColor>(() => {
    const parsed = parseColorString(value) ?? { r: 37, g: 99, b: 235, a: 1 };
    return rgbaToHsva(parsed);
  });
  const [initialValue, setInitialValue] = useState(value);
  const [codeInput, setCodeInput] = useState(value);
  const [codeFormat, setCodeFormat] = useState<'hex' | 'rgba'>('hex');
  const [codeInvalid, setCodeInvalid] = useState(false);

  const areaRef = useRef<HTMLDivElement | null>(null);
  const draggingAreaRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setInitialValue(value);
    const parsed = parseColorString(value) ?? { r: 37, g: 99, b: 235, a: 1 };
    if (!allowOpacity) parsed.a = 1;
    const nextHsva = rgbaToHsva(parsed);
    setHsva(nextHsva);
    setCodeInput(codeFormat === 'hex' ? formatHexColor(parsed, allowOpacity) : formatRgbaCss(parsed));
    setCodeInvalid(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useBackHandler(
    open,
    () => {
      onClose();
    },
    80
  );

  if (!open) return null;

  const rgba = hsvaToRgba(hsva);
  const currentHex = formatHexColor(rgba, allowOpacity);
  const currentOpaqueHex = formatHexColor({ ...rgba, a: 1 }, false);
  const pureHueHex = formatHexColor(hsvaToRgba({ h: hsva.h, s: 100, v: 100, a: 1 }), false);
  const grayAtValueHex = formatHexColor(hsvaToRgba({ h: hsva.h, s: 0, v: hsva.v, a: 1 }), false);
  const fullSatAtValueHex = formatHexColor(hsvaToRgba({ h: hsva.h, s: 100, v: hsva.v, a: 1 }), false);

  const commitHsva = (next: HsvaColor) => {
    const normalized: HsvaColor = {
      h: clamp(Math.round(next.h), 0, 360),
      s: clamp(Math.round(next.s), 0, 100),
      v: clamp(Math.round(next.v), 0, 100),
      a: allowOpacity ? clamp(next.a, 0, 1) : 1,
    };
    setHsva(normalized);
    const nextRgba = hsvaToRgba(normalized);
    const out = formatHexColor(nextRgba, allowOpacity);
    setCodeInput(codeFormat === 'hex' ? out : formatRgbaCss(nextRgba));
    setCodeInvalid(false);
    onChange(out);
  };

  const updateFromAreaPointer = (clientX: number, clientY: number) => {
    const el = areaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
    const v = clamp((1 - (clientY - rect.top) / rect.height) * 100, 0, 100);
    commitHsva({ ...hsva, s, v });
  };

  const handleCodeChange = (raw: string) => {
    setCodeInput(raw);
    const parsed = parseColorString(raw);
    if (parsed) {
      if (!allowOpacity) parsed.a = 1;
      const nextHsva = rgbaToHsva(parsed);
      setHsva(nextHsva);
      setCodeInvalid(false);
      onChange(formatHexColor(parsed, allowOpacity));
    } else {
      setCodeInvalid(true);
    }
  };

  const toggleFormat = () => {
    const nextFmt = codeFormat === 'hex' ? 'rgba' : 'hex';
    setCodeFormat(nextFmt);
    setCodeInput(nextFmt === 'hex' ? currentHex : formatRgbaCss(rgba));
    setCodeInvalid(false);
  };

  const handleCancel = () => {
    onChange(initialValue);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg border border-slate-200 checkerboard-bg overflow-hidden shrink-0">
              <div className="w-full h-full" style={{ backgroundColor: currentHex }} />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-slate-900 truncate">{title}</div>
              <div className="font-mono text-[11px] tabular-nums text-slate-500">
                {currentHex} · {Math.round(hsva.a * 100)}% opacity
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Confirm and close color picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 overflow-y-auto">
          <div
            ref={areaRef}
            onPointerDown={(e) => {
              draggingAreaRef.current = true;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              updateFromAreaPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (draggingAreaRef.current) {
                updateFromAreaPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={() => {
              draggingAreaRef.current = false;
            }}
            onPointerCancel={() => {
              draggingAreaRef.current = false;
            }}
            className="relative w-full h-40 rounded-xl border border-slate-200 cursor-crosshair touch-none select-none overflow-hidden"
            style={{ backgroundColor: pureHueHex }}
          >
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to right, #FFFFFF, rgba(255,255,255,0))' }}
            />
            <div
              className="absolute inset-0"
              style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
            />
            <div
              className="absolute w-5 h-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md pointer-events-none"
              style={{
                left: `${hsva.s}%`,
                top: `${100 - hsva.v}%`,
                backgroundColor: currentOpaqueHex,
              }}
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
              <span>Hue</span>
              <span className="font-mono tabular-nums">{hsva.h}°</span>
            </div>
            <div
              className="relative h-6 rounded-full border border-slate-200 flex items-center px-1"
              style={{
                background:
                  'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
              }}
            >
              <input
                type="range"
                min={0}
                max={360}
                value={hsva.h}
                onChange={(e) => commitHsva({ ...hsva, h: Number(e.target.value) })}
                className="w-full h-6 opacity-0 cursor-pointer z-10"
                aria-label="Hue"
              />
              <div
                className="w-5 h-5 rounded-full bg-white border-2 border-slate-900 shadow-sm pointer-events-none absolute -translate-x-1/2"
                style={{ left: `${(hsva.h / 360) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
              <span>Saturation</span>
              <span className="font-mono tabular-nums">{hsva.s}%</span>
            </div>
            <div
              className="relative h-6 rounded-full border border-slate-200 flex items-center"
              style={{
                background: `linear-gradient(to right, ${grayAtValueHex}, ${fullSatAtValueHex})`,
              }}
            >
              <input
                type="range"
                min={0}
                max={100}
                value={hsva.s}
                onChange={(e) => commitHsva({ ...hsva, s: Number(e.target.value) })}
                className="w-full h-6 opacity-0 cursor-pointer z-10"
                aria-label="Saturation"
              />
              <div
                className="w-5 h-5 rounded-full bg-white border-2 border-slate-900 shadow-sm pointer-events-none absolute -translate-x-1/2"
                style={{ left: `${hsva.s}%` }}
              />
            </div>
          </div>

          {allowOpacity && (
            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 mb-1">
                <span>Opacity</span>
                <span className="font-mono tabular-nums">{Math.round(hsva.a * 100)}%</span>
              </div>
              <div className="relative h-6 rounded-full border border-slate-200 checkerboard-bg overflow-hidden flex items-center">
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `linear-gradient(to right, rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, 0), ${currentOpaqueHex})`,
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(hsva.a * 100)}
                  onChange={(e) => commitHsva({ ...hsva, a: Number(e.target.value) / 100 })}
                  className="w-full h-6 opacity-0 cursor-pointer z-10"
                  aria-label="Opacity"
                />
                <div
                  className="w-5 h-5 rounded-full bg-white border-2 border-slate-900 shadow-sm pointer-events-none absolute -translate-x-1/2 z-0"
                  style={{ left: `${Math.round(hsva.a * 100)}%` }}
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-700">
                Custom Color Code
              </label>
              <button
                type="button"
                onClick={toggleFormat}
                className="text-[10px] font-mono font-semibold text-blue-600 hover:text-blue-700"
              >
                Switch to {codeFormat === 'hex' ? 'RGBA' : 'HEX'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="#2563EB or rgba(37, 99, 235, 0.8)"
                className={`flex-1 min-w-0 h-11 px-3 rounded-xl border font-mono text-xs text-slate-900 focus:outline-none ${
                  codeInvalid
                    ? 'border-red-400 bg-red-50/50 focus:border-red-500'
                    : 'border-slate-200 bg-slate-50 focus:border-blue-600'
                }`}
              />
              {onStartEyedropper && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onStartEyedropper();
                  }}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  title="Sample from canvas"
                >
                  <Pipette className="w-4 h-4" />
                </button>
              )}
              {onSaveToPalette && (
                <button
                  type="button"
                  onClick={() => onSaveToPalette(currentHex)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  title="Save to palette"
                >
                  <Plus className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-8 gap-1.5 pt-0.5">
            {DEFAULT_SWATCHES.slice(0, 8).map((hex) => {
              const active = colorsEqual(currentHex, hex);
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    const parsed = parseColorString(hex);
                    if (parsed) {
                      commitHsva({ ...rgbaToHsva(parsed), a: hsva.a });
                    }
                  }}
                  className={`w-full aspect-square rounded-lg border active:scale-95 transition-transform ${
                    active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Quick swatch ${hex}`}
                />
              );
            })}
          </div>

          {palettes
            .filter((p) => p.colors.length > 0)
            .map((p) => (
              <div key={p.id} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-500">{p.name}</span>
                  {(p.id === 'palette-user' || p.id === 'palette-custom') &&
                    onRemoveFromPalette &&
                    colorsEqual(currentHex, p.colors.find((c) => colorsEqual(c, currentHex))) && (
                    <button
                      type="button"
                      onClick={() => onRemoveFromPalette(p.id, currentHex)}
                      className="text-[10px] font-medium text-red-600 hover:text-red-700 inline-flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {p.colors.map((hex, i) => {
                    const active = colorsEqual(currentHex, hex);
                    return (
                      <button
                        key={`${p.id}-${i}`}
                        type="button"
                        onClick={() => {
                          const parsed = parseColorString(hex);
                          if (parsed) commitHsva(rgbaToHsva(parsed));
                        }}
                        className={`w-7 h-7 rounded-lg border transition-transform active:scale-95 ${
                          active ? 'border-blue-600 ring-2 ring-blue-600/30' : 'border-slate-200'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`${p.name} color ${hex}`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
        </div>

        <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2 pb-safe">
          <button
            type="button"
            onClick={handleCancel}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Apply Color
          </button>
        </div>
      </div>
    </div>
  );
};

interface ColorPickerButtonProps {
  value: string;
  onChange: (nextColor: string) => void;
  title?: string;
  label?: string;
  allowOpacity?: boolean;
  palettes?: SavedPalette[];
  onSaveToPalette?: (hex: string) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onStartEyedropper?: () => void;
  compact?: boolean;
}

export const ColorPickerButton: React.FC<ColorPickerButtonProps> = ({
  value,
  onChange,
  title = 'Custom Color Picker',
  label,
  allowOpacity = true,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onStartEyedropper,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          compact
            ? 'h-9 px-2 rounded-lg border border-slate-200 bg-white hover:border-blue-600 flex items-center gap-1.5 shrink-0'
            : 'min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/30 flex items-center justify-between gap-2 transition-colors'
        }
        title={title}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-md border border-slate-300 checkerboard-bg overflow-hidden shrink-0">
            <span className="block w-full h-full" style={{ backgroundColor: value }} />
          </span>
          {label && <span className="text-xs font-semibold text-slate-800 truncate">{label}</span>}
        </span>
        {!compact && <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
      </button>

      <StudioColorPickerModal
        open={open}
        title={title}
        value={value}
        allowOpacity={allowOpacity}
        palettes={palettes}
        onChange={onChange}
        onClose={() => setOpen(false)}
        onSaveToPalette={onSaveToPalette}
        onRemoveFromPalette={onRemoveFromPalette}
        onStartEyedropper={onStartEyedropper}
      />
    </>
  );
};
