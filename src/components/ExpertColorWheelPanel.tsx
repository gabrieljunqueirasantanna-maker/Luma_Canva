import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Plus, X } from 'lucide-react';
import { hsvToHex, rgbToHsv } from '../engine/expertPixelEngine';
import { SavedPalette } from '../types/studio';

interface ExpertColorWheelPanelProps {
  color: string;
  secondaryColor: string;
  palettes: SavedPalette[];
  recentColors: string[];
  onChangeColor: (hex: string) => void;
  onSwapColors: () => void;
  onSaveToPalette: (hex: string) => void;
  onClose: () => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export const ExpertColorWheelPanel: React.FC<ExpertColorWheelPanelProps> = ({
  color,
  secondaryColor,
  palettes,
  recentColors,
  onChangeColor,
  onSwapColors,
  onSaveToPalette,
  onClose,
}) => {
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [r, g, b] = hexToRgb(color);
  const [hsv, setHsv] = useState<[number, number, number]>(() => rgbToHsv(r, g, b));
  const [hexDraft, setHexDraft] = useState(color.toUpperCase());
  const dragTargetRef = useRef<'ring' | 'box' | null>(null);

  useEffect(() => {
    const [nr, ng, nb] = hexToRgb(color);
    const nextHsv = rgbToHsv(nr, ng, nb);
    setHsv((prev) => {
      // Preserve hue when saturation/value hits 0 so wheel cursor doesn't jump to 0 deg
      const keepHue = nextHsv[1] === 0 || nextHsv[2] === 0 ? prev[0] : nextHsv[0];
      return [keepHue, nextHsv[1], nextHsv[2]];
    });
    setHexDraft(color.toUpperCase());
  }, [color]);

  const wheelSize = 196;
  const center = wheelSize / 2;
  const outerR = 92;
  const innerR = 72;
  const boxHalf = 46; // fits cleanly inside innerR (46 * sqrt(2) = 65 < 72)

  useEffect(() => {
    const c = wheelCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, wheelSize, wheelSize);

    // 1. Hue ring
    for (let deg = 0; deg < 360; deg += 1) {
      const a0 = ((deg - 0.8) * Math.PI) / 180;
      const a1 = ((deg + 1.2) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(center, center, (outerR + innerR) / 2, a0, a1);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = outerR - innerR;
      ctx.stroke();
    }

    // 2. SV Square inside ring
    const bx = center - boxHalf;
    const by = center - boxHalf;
    const bw = boxHalf * 2;
    const pureHue = hsvToHex(hsv[0], 100, 100);
    ctx.fillStyle = pureHue;
    ctx.fillRect(bx, by, bw, bw);

    const whiteGrad = ctx.createLinearGradient(bx, by, bx + bw, by);
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(bx, by, bw, bw);

    const blackGrad = ctx.createLinearGradient(bx, by, bx, by + bw);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(bx, by, bw, bw);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bw);

    // 3. Hue ring knob
    const hueRad = (hsv[0] * Math.PI) / 180;
    const midR = (outerR + innerR) / 2;
    const hx = center + Math.cos(hueRad) * midR;
    const hy = center + Math.sin(hueRad) * midR;
    ctx.beginPath();
    ctx.arc(hx, hy, 7, 0, Math.PI * 2);
    ctx.fillStyle = pureHue;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // 4. SV box knob
    const svX = bx + (hsv[1] / 100) * bw;
    const svY = by + (1 - hsv[2] / 100) * bw;
    ctx.beginPath();
    ctx.arc(svX, svY, 7, 0, Math.PI * 2);
    ctx.fillStyle = hsvToHex(hsv[0], hsv[1], hsv[2]);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(svX, svY, 8.2, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
  }, [hsv]);

  const applyWheelPointer = (clientX: number, clientY: number, mode: 'ring' | 'box') => {
    const c = wheelCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * wheelSize;
    const y = ((clientY - rect.top) / rect.height) * wheelSize;
    if (mode === 'ring') {
      const ang = (Math.atan2(y - center, x - center) * 180) / Math.PI;
      const nextH = Math.round((ang + 360) % 360);
      const next: [number, number, number] = [nextH, hsv[1], hsv[2]];
      setHsv(next);
      onChangeColor(hsvToHex(next[0], next[1], next[2]));
    } else {
      const bx = center - boxHalf;
      const by = center - boxHalf;
      const bw = boxHalf * 2;
      const nextS = Math.round(Math.max(0, Math.min(1, (x - bx) / bw)) * 100);
      const nextV = Math.round(Math.max(0, Math.min(1, 1 - (y - by) / bw)) * 100);
      const next: [number, number, number] = [hsv[0], nextS, nextV];
      setHsv(next);
      onChangeColor(hsvToHex(next[0], next[1], next[2]));
    }
  };

  const handleWheelDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = wheelCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * wheelSize;
    const y = ((e.clientY - rect.top) / rect.height) * wheelSize;
    const dist = Math.hypot(x - center, y - center);
    if (dist >= innerR - 6 && dist <= outerR + 8) {
      dragTargetRef.current = 'ring';
    } else if (
      x >= center - boxHalf - 8 &&
      x <= center + boxHalf + 8 &&
      y >= center - boxHalf - 8 &&
      y <= center + boxHalf + 8
    ) {
      dragTargetRef.current = 'box';
    } else {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    applyWheelPointer(e.clientX, e.clientY, dragTargetRef.current);
  };

  return (
    <div className="w-72 sm:w-80 bg-[#121826]/96 backdrop-blur-md border border-slate-700/70 rounded-2xl shadow-2xl text-slate-100 overflow-hidden flex flex-col max-h-[68dvh]">
      <div className="px-3.5 py-2.5 border-b border-slate-700/60 flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-semibold text-slate-100">Color Wheel</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSaveToPalette(color)}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Save
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close color panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3.5 overflow-y-auto space-y-3.5">
        <div className="flex items-center justify-center relative">
          <canvas
            ref={wheelCanvasRef}
            width={wheelSize}
            height={wheelSize}
            className="w-[196px] h-[196px] touch-none cursor-crosshair select-none"
            onPointerDown={handleWheelDown}
            onPointerMove={(e) => {
              if (dragTargetRef.current) {
                applyWheelPointer(e.clientX, e.clientY, dragTargetRef.current);
              }
            }}
            onPointerUp={(e) => {
              dragTargetRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
            }}
          />

          {/* Primary / Secondary Swatch Swap */}
          <div className="absolute left-1 bottom-1 flex items-center gap-1">
            <div className="relative w-10 h-10">
              <button
                type="button"
                onClick={onSwapColors}
                className="w-6 h-6 rounded-md border border-slate-500 absolute right-0 bottom-0 shadow-sm"
                style={{ backgroundColor: secondaryColor }}
                title="Swap primary and secondary colors"
                aria-label="Swap primary and secondary colors"
              />
              <div
                className="w-7 h-7 rounded-md border-2 border-white absolute left-0 top-0 shadow-md"
                style={{ backgroundColor: color }}
              />
            </div>
            <button
              type="button"
              onClick={onSwapColors}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              title="Swap colors"
              aria-label="Swap colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Hex & HSB Sliders */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-400">Hex</span>
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => {
                const v = e.target.value;
                setHexDraft(v);
                if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                  onChangeColor(v.toUpperCase());
                }
              }}
              className="w-28 h-8 px-2.5 rounded-lg bg-[#1A2233] border border-slate-700 text-xs font-mono tabular-nums text-slate-100 uppercase"
            />
          </div>

          {(
            [
              { label: 'H', max: 360, val: hsv[0], unit: '°', idx: 0 },
              { label: 'S', max: 100, val: hsv[1], unit: '%', idx: 1 },
              { label: 'B', max: 100, val: hsv[2], unit: '%', idx: 2 },
            ] as const
          ).map((row) => (
            <label key={row.label} className="flex items-center gap-2">
              <span className="w-4 text-[11px] font-mono text-slate-400">{row.label}</span>
              <input
                type="range"
                min={0}
                max={row.max}
                value={row.val}
                onChange={(e) => {
                  const next: [number, number, number] = [...hsv] as [number, number, number];
                  next[row.idx] = Number(e.target.value);
                  setHsv(next);
                  onChangeColor(hsvToHex(next[0], next[1], next[2]));
                }}
                className="flex-1 accent-blue-500"
              />
              <span className="w-10 text-right text-[11px] font-mono tabular-nums text-slate-300">
                {row.val}
                {row.unit}
              </span>
            </label>
          ))}
        </div>

        {/* Recent Colors */}
        {recentColors.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-slate-400 block">Recent</span>
            <div className="flex flex-wrap gap-1.5">
              {recentColors.slice(0, 10).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeColor(c)}
                  className={`w-6 h-6 rounded-md border ${
                    color.toUpperCase() === c.toUpperCase()
                      ? 'border-white ring-2 ring-blue-500'
                      : 'border-slate-600'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Select recent color ${c}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Saved Palettes */}
        <div className="space-y-2">
          {palettes.slice(0, 3).map((pal) => (
            <div key={pal.id} className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400 block truncate">
                {pal.name}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {pal.colors.slice(0, 10).map((sw) => (
                  <button
                    key={`${pal.id}-${sw}`}
                    type="button"
                    onClick={() => onChangeColor(sw)}
                    className={`w-6 h-6 rounded-md border ${
                      color.toUpperCase() === sw.toUpperCase()
                        ? 'border-white ring-2 ring-blue-500'
                        : 'border-slate-600'
                    }`}
                    style={{ backgroundColor: sw }}
                    aria-label={`Select color ${sw}`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
