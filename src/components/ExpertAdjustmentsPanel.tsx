import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Layers,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { renderDocumentToCanvas } from '../engine/canvasRenderer';
import {
  ADJUSTMENT_LABELS,
  buildCurveLut,
  computeHistogram,
  DestructivePixelFilterKind,
  getDefaultAdjustmentParams,
} from '../engine/expertPixelEngine';
import {
  AdjustmentKind,
  AdjustmentLayer,
  AdjustmentParams,
  CurvePoint,
  DesignDocument,
  GradientStop,
  LayerItem,
} from '../types/studio';

interface ExpertAdjustmentsPanelProps {
  doc: DesignDocument;
  layers: LayerItem[];
  selectedLayer: LayerItem | null;
  onSelectLayer: (id: string) => void;
  onAddAdjustmentLayer: (kind: AdjustmentKind, clipped?: boolean) => void;
  onUpdateAdjustmentLayer: (id: string, params: AdjustmentParams, commit?: boolean) => void;
  onApplyPixelFilter: (kind: DestructivePixelFilterKind, amount: number) => void;
  onRasterizeSelected: () => void;
}

const ADJUSTMENT_KINDS: AdjustmentKind[] = [
  'curves',
  'levels',
  'hsl',
  'color-balance',
  'exposure',
  'gradient-map',
  'posterize',
  'threshold',
  'invert',
];

const PIXEL_FILTERS: Array<{
  id: DestructivePixelFilterKind;
  label: string;
  desc: string;
  defaultAmount: number;
}> = [
  { id: 'gaussian-blur', label: 'Gaussian Blur', desc: 'Smooth soft focus', defaultAmount: 24 },
  { id: 'motion-blur', label: 'Motion Blur', desc: 'Directional speed blur', defaultAmount: 36 },
  { id: 'sharpen', label: 'Sharpen', desc: 'Crisp detail boost', defaultAmount: 35 },
  { id: 'noise', label: 'Film Grain', desc: 'Organic texture noise', defaultAmount: 22 },
  {
    id: 'extract-lineart',
    label: 'Extract Line Art',
    desc: 'White paper -> ink lines',
    defaultAmount: 55,
  },
  { id: 'vignette', label: 'Vignette', desc: 'Cinematic edge falloff', defaultAmount: 50 },
  { id: 'emboss', label: 'Emboss Relief', desc: '3D sculpted relief', defaultAmount: 50 },
];

type CurveChannelKey = 'master' | 'red' | 'green' | 'blue';

export const ExpertAdjustmentsPanel: React.FC<ExpertAdjustmentsPanelProps> = ({
  doc,
  layers,
  selectedLayer,
  onSelectLayer,
  onAddAdjustmentLayer,
  onUpdateAdjustmentLayer,
  onApplyPixelFilter,
  onRasterizeSelected,
}) => {
  const [subTab, setSubTab] = useState<'adjust' | 'filters'>('adjust');
  const [clipNew, setClipNew] = useState(false);
  const [curveChannel, setCurveChannel] = useState<CurveChannelKey>('master');
  const [draggingPointIdx, setDraggingPointIdx] = useState<number | null>(null);
  const [cbRange, setCbRange] = useState<'shadows' | 'midtones' | 'highlights'>('midtones');
  const [activeFilter, setActiveFilter] = useState<DestructivePixelFilterKind>('gaussian-blur');
  const [filterAmount, setFilterAmount] = useState(24);
  const curveSvgRef = useRef<SVGSVGElement | null>(null);

  const adjustmentLayers = useMemo(
    () => layers.filter((l): l is AdjustmentLayer => l.type === 'adjustment'),
    [layers]
  );

  const activeAdj: AdjustmentLayer | null =
    selectedLayer?.type === 'adjustment'
      ? selectedLayer
      : adjustmentLayers.length > 0
      ? adjustmentLayers[adjustmentLayers.length - 1]
      : null;

  // Compute compact document histogram snapshot when Curves or Levels is visible
  const histogram = useMemo(() => {
    if (
      subTab !== 'adjust' ||
      !activeAdj ||
      (activeAdj.adjustmentKind !== 'curves' && activeAdj.adjustmentKind !== 'levels')
    ) {
      return null;
    }
    const c = document.createElement('canvas');
    const scale = Math.min(180 / Math.max(1, doc.width), 180 / Math.max(1, doc.height), 1);
    c.width = Math.max(16, Math.round(doc.width * scale));
    c.height = Math.max(16, Math.round(doc.height * scale));
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);
    renderDocumentToCanvas(ctx, doc);
    return computeHistogram(c);
  }, [doc, subTab, activeAdj]);

  useEffect(() => {
    if (draggingPointIdx === null) return;
    const stop = () => setDraggingPointIdx(null);
    window.addEventListener('pointerup', stop);
    return () => window.removeEventListener('pointerup', stop);
  }, [draggingPointIdx]);

  const updateActiveParams = (patch: Partial<AdjustmentParams>, commit = true) => {
    if (!activeAdj) return;
    onUpdateAdjustmentLayer(
      activeAdj.id,
      {
        ...activeAdj.params,
        ...patch,
      },
      commit
    );
  };

  const [selectedCurveNodeIdx, setSelectedCurveNodeIdx] = useState<number | null>(null);

  const renderCurveEditor = (adj: AdjustmentLayer) => {
    const curves = adj.params.curves ?? getDefaultAdjustmentParams('curves').curves!;
    const points = [...curves[curveChannel]].sort((a, b) => a.x - b.x);
    const w = 240;
    const h = 176;

    const toSvgX = (vx: number) => (vx / 255) * w;
    const toSvgY = (vy: number) => h - (vy / 255) * h;

    // Sample true Fritsch-Carlson cubic spline LUT so the UI matches canvas output 1:1
    const splineLut = buildCurveLut(points);
    const splinePathParts: string[] = [];
    for (let vx = 0; vx <= 255; vx += 3) {
      const xPos = vx > 252 ? 255 : vx;
      splinePathParts.push(
        `${vx === 0 ? 'M' : 'L'} ${toSvgX(xPos).toFixed(1)} ${toSvgY(splineLut[xPos]).toFixed(1)}`
      );
      if (xPos === 255) break;
    }
    const splinePath = splinePathParts.join(' ');

    const histBins =
      curveChannel === 'red'
        ? histogram?.r
        : curveChannel === 'green'
        ? histogram?.g
        : curveChannel === 'blue'
        ? histogram?.b
        : histogram?.lum;

    const histPath = histBins
      ? `M 0 ${h} ` +
        histBins
          .map((v, i) => `L ${((i / 255) * w).toFixed(1)} ${(h - v * h * 0.85).toFixed(1)}`)
          .join(' ') +
        ` L ${w} ${h} Z`
      : '';

    const strokeColor =
      curveChannel === 'red'
        ? '#F87171'
        : curveChannel === 'green'
        ? '#34D399'
        : curveChannel === 'blue'
        ? '#60A5FA'
        : '#F8FAFC';

    const pointerToCurveCoord = (clientX: number, clientY: number): CurvePoint => {
      const rect = curveSvgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 128, y: 128 };
      const nx = Math.max(0, Math.min(255, Math.round(((clientX - rect.left) / rect.width) * 255)));
      const ny = Math.max(0, Math.min(255, Math.round((1 - (clientY - rect.top) / rect.height) * 255)));
      return { x: nx, y: ny };
    };

    const setChannelPoints = (nextPts: CurvePoint[], commit: boolean) => {
      const sorted = [...nextPts].sort((a, b) => a.x - b.x);
      updateActiveParams(
        {
          curves: {
            ...curves,
            [curveChannel]: sorted,
          },
        },
        commit
      );
    };

    const canRemoveSelected =
      selectedCurveNodeIdx !== null &&
      points.length > 2 &&
      selectedCurveNodeIdx > 0 &&
      selectedCurveNodeIdx < points.length - 1;

    return (
      <div className="space-y-2.5">
        <div className="grid grid-cols-4 gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-700/70">
          {(
            [
              { id: 'master', label: 'RGB' },
              { id: 'red', label: 'Red' },
              { id: 'green', label: 'Green' },
              { id: 'blue', label: 'Blue' },
            ] as const
          ).map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => {
                setCurveChannel(ch.id);
                setSelectedCurveNodeIdx(null);
              }}
              className={`min-h-[34px] rounded-lg text-[11px] font-semibold transition-colors ${
                curveChannel === ch.id
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>

        <div className="rounded-xl bg-slate-950 border border-slate-700/80 p-2">
          <svg
            ref={curveSvgRef}
            viewBox={`0 0 ${w} ${h}`}
            className="w-full h-[176px] touch-none select-none cursor-crosshair overflow-visible"
            onPointerDown={(e) => {
              (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
              const pt = pointerToCurveCoord(e.clientX, e.clientY);
              const hitIdx = points.findIndex(
                (p) => Math.abs(p.x - pt.x) < 18 && Math.abs(p.y - pt.y) < 18
              );
              if (hitIdx !== -1) {
                setDraggingPointIdx(hitIdx);
                setSelectedCurveNodeIdx(hitIdx);
              } else {
                const inserted = [...points, pt].sort((a, b) => a.x - b.x);
                const newIdx = inserted.findIndex((p) => p.x === pt.x && p.y === pt.y);
                setChannelPoints(inserted, true);
                setDraggingPointIdx(newIdx);
                setSelectedCurveNodeIdx(newIdx);
              }
            }}
            onPointerMove={(e) => {
              if (draggingPointIdx === null) return;
              const pt = pointerToCurveCoord(e.clientX, e.clientY);
              const next = points.map((p, idx) => {
                if (idx !== draggingPointIdx) return p;
                const minX = idx === 0 ? 0 : points[idx - 1].x + 2;
                const maxX = idx === points.length - 1 ? 255 : points[idx + 1].x - 2;
                return {
                  x: Math.max(minX, Math.min(maxX, pt.x)),
                  y: pt.y,
                };
              });
              setChannelPoints(next, false);
            }}
            onPointerUp={() => {
              if (draggingPointIdx !== null) {
                setChannelPoints(points, true);
                setDraggingPointIdx(null);
              }
            }}
          >
            {histPath && <path d={histPath} fill="rgba(148,163,184,0.22)" />}
            {[0.25, 0.5, 0.75].map((f) => (
              <g key={f} stroke="rgba(148,163,184,0.18)" strokeWidth="1">
                <line x1={w * f} y1={0} x2={w * f} y2={h} />
                <line x1={0} y1={h * f} x2={w} y2={h * f} />
              </g>
            ))}
            <line
              x1={0}
              y1={h}
              x2={w}
              y2={0}
              stroke="rgba(148,163,184,0.28)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <path
              d={splinePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {points.map((p, idx) => (
              <circle
                key={`${idx}-${p.x}`}
                cx={toSvgX(p.x)}
                cy={toSvgY(p.y)}
                r={draggingPointIdx === idx || selectedCurveNodeIdx === idx ? 7 : 5.5}
                fill={
                  draggingPointIdx === idx || selectedCurveNodeIdx === idx ? '#3B82F6' : '#0F172A'
                }
                stroke={strokeColor}
                strokeWidth="2"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (points.length > 2 && idx > 0 && idx < points.length - 1) {
                    setChannelPoints(
                      points.filter((_, i) => i !== idx),
                      true
                    );
                    setSelectedCurveNodeIdx(null);
                  }
                }}
              />
            ))}
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setChannelPoints(
                [
                  { x: 0, y: 0 },
                  { x: 64, y: 48 },
                  { x: 192, y: 210 },
                  { x: 255, y: 255 },
                ],
                true
              );
              setSelectedCurveNodeIdx(null);
            }}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
          >
            S-Curve
          </button>
          <button
            type="button"
            onClick={() => {
              setChannelPoints(
                [
                  { x: 0, y: 24 },
                  { x: 128, y: 128 },
                  { x: 255, y: 235 },
                ],
                true
              );
              setSelectedCurveNodeIdx(null);
            }}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
          >
            Matte Film
          </button>
          {canRemoveSelected && (
            <button
              type="button"
              onClick={() => {
                setChannelPoints(
                  points.filter((_, i) => i !== selectedCurveNodeIdx),
                  true
                );
                setSelectedCurveNodeIdx(null);
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-rose-900/60 hover:bg-rose-800 text-[11px] font-semibold text-rose-200 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              Remove Pt
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setChannelPoints(
                [
                  { x: 0, y: 0 },
                  { x: 255, y: 255 },
                ],
                true
              );
              setSelectedCurveNodeIdx(null);
            }}
            className="ml-auto min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>
    );
  };

  const renderAdjustmentControls = (adj: AdjustmentLayer) => {
    const p = adj.params;
    switch (adj.adjustmentKind) {
      case 'curves':
        return renderCurveEditor(adj);

      case 'levels': {
        const lv = p.levels ?? getDefaultAdjustmentParams('levels').levels!;
        const histArr =
          lv.channel === 'r'
            ? histogram?.r
            : lv.channel === 'g'
            ? histogram?.g
            : lv.channel === 'b'
            ? histogram?.b
            : histogram?.lum;
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-700/70">
              {(['rgb', 'r', 'g', 'b'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => updateActiveParams({ levels: { ...lv, channel: ch } })}
                  className={`min-h-[34px] rounded-lg text-[11px] font-semibold uppercase ${
                    lv.channel === ch ? 'bg-slate-700 text-white' : 'text-slate-400'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
            {histArr && (
              <div className="h-14 rounded-xl bg-slate-950 border border-slate-700/80 p-1.5 flex items-end gap-px overflow-hidden">
                {histArr
                  .filter((_, i) => i % 4 === 0)
                  .map((v, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-slate-400/60 rounded-t-[1px]"
                      style={{ height: `${Math.max(4, Math.round(v * 100))}%` }}
                    />
                  ))}
              </div>
            )}
            <SliderRow
              label="Shadow In"
              value={lv.inBlack}
              min={0}
              max={Math.min(240, lv.inWhite - 10)}
              onChange={(v) => updateActiveParams({ levels: { ...lv, inBlack: v } })}
            />
            <SliderRow
              label="Midtone Gamma"
              value={Math.round(lv.gamma * 100)}
              display={`${lv.gamma.toFixed(2)}`}
              min={20}
              max={280}
              onChange={(v) => updateActiveParams({ levels: { ...lv, gamma: v / 100 } })}
            />
            <SliderRow
              label="Highlight In"
              value={lv.inWhite}
              min={Math.max(15, lv.inBlack + 10)}
              max={255}
              onChange={(v) => updateActiveParams({ levels: { ...lv, inWhite: v } })}
            />
            <SliderRow
              label="Output Black"
              value={lv.outBlack}
              min={0}
              max={250}
              onChange={(v) => updateActiveParams({ levels: { ...lv, outBlack: v } })}
            />
            <SliderRow
              label="Output White"
              value={lv.outWhite}
              min={5}
              max={255}
              onChange={(v) => updateActiveParams({ levels: { ...lv, outWhite: v } })}
            />
          </div>
        );
      }

      case 'hsl': {
        const hsl = p.hsl ?? getDefaultAdjustmentParams('hsl').hsl!;
        return (
          <div className="space-y-3">
            <SliderRow
              label="Hue Shift"
              value={hsl.hue}
              display={`${hsl.hue}°`}
              min={-180}
              max={180}
              onChange={(v) => updateActiveParams({ hsl: { ...hsl, hue: v } })}
            />
            <SliderRow
              label="Saturation"
              value={hsl.saturation}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ hsl: { ...hsl, saturation: v } })}
            />
            <SliderRow
              label="Lightness"
              value={hsl.lightness}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ hsl: { ...hsl, lightness: v } })}
            />
            <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/70 border border-slate-700/80 cursor-pointer min-h-[40px]">
              <span className="text-xs font-medium text-slate-200">Colorize Tint</span>
              <input
                type="checkbox"
                checked={hsl.colorize}
                onChange={(e) => updateActiveParams({ hsl: { ...hsl, colorize: e.target.checked } })}
                className="w-4 h-4 accent-blue-500"
              />
            </label>
          </div>
        );
      }

      case 'color-balance': {
        const cb = p.colorBalance ?? getDefaultAdjustmentParams('color-balance').colorBalance!;
        const tuple = cb[cbRange];
        const updateTuple = (idx: 0 | 1 | 2, val: number) => {
          const next: [number, number, number] = [...tuple] as [number, number, number];
          next[idx] = val;
          updateActiveParams({ colorBalance: { ...cb, [cbRange]: next } });
        };
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-slate-700/70">
              {(['shadows', 'midtones', 'highlights'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setCbRange(r)}
                  className={`min-h-[34px] rounded-lg text-[11px] font-semibold capitalize ${
                    cbRange === r ? 'bg-slate-700 text-white' : 'text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <SliderRow
              label="Cyan ↔ Red"
              value={tuple[0]}
              min={-100}
              max={100}
              onChange={(v) => updateTuple(0, v)}
            />
            <SliderRow
              label="Magenta ↔ Green"
              value={tuple[1]}
              min={-100}
              max={100}
              onChange={(v) => updateTuple(1, v)}
            />
            <SliderRow
              label="Yellow ↔ Blue"
              value={tuple[2]}
              min={-100}
              max={100}
              onChange={(v) => updateTuple(2, v)}
            />
          </div>
        );
      }

      case 'exposure': {
        const ex = p.exposure ?? getDefaultAdjustmentParams('exposure').exposure!;
        return (
          <div className="space-y-3">
            <SliderRow
              label="Exposure (EV)"
              value={Math.round(ex.exposure * 50)}
              display={`${ex.exposure >= 0 ? '+' : ''}${ex.exposure.toFixed(2)}`}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ exposure: { ...ex, exposure: v / 50 } })}
            />
            <SliderRow
              label="Contrast"
              value={ex.contrast}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ exposure: { ...ex, contrast: v } })}
            />
            <SliderRow
              label="Highlights"
              value={ex.highlights}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ exposure: { ...ex, highlights: v } })}
            />
            <SliderRow
              label="Shadows"
              value={ex.shadows}
              min={-100}
              max={100}
              onChange={(v) => updateActiveParams({ exposure: { ...ex, shadows: v } })}
            />
          </div>
        );
      }

      case 'gradient-map': {
        const gm = p.gradientMap ?? getDefaultAdjustmentParams('gradient-map').gradientMap!;
        const stops = [...gm.stops].sort((a, b) => a.offset - b.offset);
        const cssGrad = `linear-gradient(90deg, ${stops
          .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
          .join(', ')})`;
        return (
          <div className="space-y-3">
            <div
              className="h-7 rounded-xl border border-slate-700"
              style={{ background: cssGrad }}
            />
            <div className="space-y-2">
              {stops.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={st.color}
                    onChange={(e) => {
                      const next = stops.map((s) =>
                        s.id === st.id ? { ...s, color: e.target.value.toUpperCase() } : s
                      );
                      updateActiveParams({ gradientMap: { stops: next } });
                    }}
                    className="w-8 h-8 rounded-lg border border-slate-600 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(st.offset * 100)}
                    onChange={(e) => {
                      const next = stops.map((s) =>
                        s.id === st.id ? { ...s, offset: Number(e.target.value) / 100 } : s
                      );
                      updateActiveParams({ gradientMap: { stops: next } });
                    }}
                    className="flex-1 accent-blue-500"
                  />
                  <span className="font-mono text-[11px] text-slate-300 tabular-nums w-9 text-right">
                    {Math.round(st.offset * 100)}%
                  </span>
                  {stops.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveParams({
                          gradientMap: { stops: stops.filter((_, i) => i !== idx) },
                        })
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next: GradientStop[] = [
                    ...stops,
                    { id: `gm-${Date.now()}`, offset: 0.5, color: '#F59E0B' },
                  ];
                  updateActiveParams({ gradientMap: { stops: next } });
                }}
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                Add Stop
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveParams({
                    gradientMap: {
                      stops: [
                        { id: 'd1', offset: 0, color: '#1E1B4B' },
                        { id: 'd2', offset: 0.5, color: '#EC4899' },
                        { id: 'd3', offset: 1, color: '#FEF08A' },
                      ],
                    },
                  })
                }
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200"
              >
                Synthwave
              </button>
            </div>
          </div>
        );
      }

      case 'posterize':
        return (
          <SliderRow
            label="Posterize Levels"
            value={p.posterizeLevels ?? 6}
            min={2}
            max={24}
            onChange={(v) => updateActiveParams({ posterizeLevels: v })}
          />
        );

      case 'threshold':
        return (
          <SliderRow
            label="B&W Threshold"
            value={p.thresholdLevel ?? 128}
            min={0}
            max={255}
            onChange={(v) => updateActiveParams({ thresholdLevel: v })}
          />
        );

      case 'invert':
        return (
          <p className="text-xs text-slate-300 bg-slate-800/70 rounded-xl p-3 border border-slate-700/70">
            Inverts all tones non-destructively below this layer. Adjust layer opacity in Layers to fade effect strength.
          </p>
        );
    }
  };

  const canRunPixelFilter =
    selectedLayer && (selectedLayer.type === 'raster' || selectedLayer.type === 'image');

  return (
    <div className="space-y-3 text-slate-100">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-700/70">
        <button
          type="button"
          onClick={() => setSubTab('adjust')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
            subTab === 'adjust' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Adjustments
        </button>
        <button
          type="button"
          onClick={() => setSubTab('filters')}
          className={`min-h-[36px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
            subTab === 'filters' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Pixel FX
        </button>
      </div>

      {subTab === 'adjust' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Add Adjustment Layer
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={clipNew}
                onChange={(e) => setClipNew(e.target.checked)}
                className="w-3.5 h-3.5 accent-blue-500"
              />
              Clip to layer
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {ADJUSTMENT_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onAddAdjustmentLayer(k, clipNew)}
                className="min-h-[36px] px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700/80 text-[11px] font-semibold text-slate-200 truncate"
              >
                + {ADJUSTMENT_LABELS[k].split(' ')[0]}
              </button>
            ))}
          </div>

          {adjustmentLayers.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {adjustmentLayers.map((adj) => (
                <button
                  key={adj.id}
                  type="button"
                  onClick={() => onSelectLayer(adj.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap border ${
                    activeAdj?.id === adj.id
                      ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300'
                  }`}
                >
                  {adj.name}
                </button>
              ))}
            </div>
          )}

          {activeAdj ? (
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{activeAdj.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAdjustmentLayer(
                      activeAdj.id,
                      getDefaultAdjustmentParams(activeAdj.adjustmentKind),
                      true
                    )
                  }
                  className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              {renderAdjustmentControls(activeAdj)}
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-400">
              Tap any adjustment above to add a live non-destructive Curves, Levels, HSL, or Tone layer.
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {!selectedLayer ? (
            <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-400">
              Select a raster or photo layer first to apply destructive pixel filters.
            </div>
          ) : !canRunPixelFilter ? (
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-700 space-y-2.5 text-center">
              <p className="text-xs text-slate-300">
                <strong>{selectedLayer.name}</strong> is a {selectedLayer.type} layer. Rasterize it to run pixel filters.
              </p>
              <button
                type="button"
                onClick={onRasterizeSelected}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                Rasterize Layer
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {PIXEL_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setActiveFilter(f.id);
                      setFilterAmount(f.defaultAmount);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      activeFilter === f.id
                        ? 'bg-blue-600/20 border-blue-500 text-white'
                        : 'bg-slate-800/70 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{f.label}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{f.desc}</div>
                  </button>
                ))}
              </div>
              <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-3">
                <SliderRow
                  label="Intensity"
                  value={filterAmount}
                  min={5}
                  max={100}
                  onChange={setFilterAmount}
                />
                <button
                  type="button"
                  onClick={() => onApplyPixelFilter(activeFilter, filterAmount)}
                  className="w-full min-h-[42px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Apply to {selectedLayer.name}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  display?: string;
  min: number;
  max: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({ label, value, display, min, max, onChange }) => (
  <div>
    <div className="flex items-center justify-between text-[11px] mb-1">
      <span className="text-slate-300 font-medium">{label}</span>
      <span className="font-mono text-slate-200 tabular-nums">{display ?? value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-blue-500"
    />
  </div>
);
