import React, { useEffect, useRef, useState } from 'react';
import {
  Blend,
  BoxSelect,
  Circle,
  Compass,
  Crosshair,
  Droplet,
  Eraser,
  Eye,
  Hand,
  Hexagon,
  Image as ImageIcon,
  Lasso,
  Layers,
  Move,
  PaintBucket,
  Paintbrush,
  Pipette,
  RotateCcw,
  Scan,
  Shapes,
  Sparkles,
  Square,
  Stamp,
  Type,
  Upload,
  Wand2,
  Waves,
  X,
  ZoomIn,
} from 'lucide-react';
import { EXPERT_BRUSH_PRESETS } from '../engine/expertPixelEngine';
import {
  DesignDocument,
  ExpertBrushSettings,
  ExpertReferenceState,
  ExpertToolId,
  SymmetryRulerConfig,
  SymmetryRulerKind,
} from '../types/studio';

/* -------------------- TOOL SWITCHER GRID -------------------- */

export const EXPERT_TOOL_META: Array<{
  id: ExpertToolId;
  label: string;
  group: 'paint' | 'select' | 'retouch' | 'design';
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'brush', label: 'Brush', group: 'paint', icon: Paintbrush },
  { id: 'eraser', label: 'Eraser', group: 'paint', icon: Eraser },
  { id: 'smudge', label: 'Smudge', group: 'paint', icon: Hand },
  { id: 'blur', label: 'Blur Brush', group: 'paint', icon: Droplet },
  { id: 'bucket', label: 'Fill Bucket', group: 'paint', icon: PaintBucket },
  { id: 'gradient', label: 'Gradient', group: 'paint', icon: Blend },
  { id: 'eyedropper', label: 'Eyedropper', group: 'paint', icon: Pipette },

  { id: 'marquee-rect', label: 'Rect Select', group: 'select', icon: BoxSelect },
  { id: 'marquee-ellipse', label: 'Ellipse', group: 'select', icon: Circle },
  { id: 'lasso-free', label: 'Free Lasso', group: 'select', icon: Lasso },
  { id: 'lasso-poly', label: 'Poly Lasso', group: 'select', icon: Hexagon },
  { id: 'wand', label: 'Magic Wand', group: 'select', icon: Wand2 },
  { id: 'quick-mask', label: 'Quick Mask', group: 'select', icon: Scan },

  { id: 'liquify', label: 'Liquify', group: 'retouch', icon: Waves },
  { id: 'clone', label: 'Clone Stamp', group: 'retouch', icon: Stamp },
  { id: 'heal', label: 'Healing', group: 'retouch', icon: Sparkles },
  { id: 'perspective', label: 'Persp. Warp', group: 'retouch', icon: Square },

  { id: 'transform', label: 'Transform', group: 'design', icon: Move },
  { id: 'text', label: 'Text', group: 'design', icon: Type },
  { id: 'shape', label: 'Shape', group: 'design', icon: Shapes },
];

export const ExpertToolGridPanel: React.FC<{
  activeTool: ExpertToolId;
  onSelectTool: (tool: ExpertToolId) => void;
}> = ({ activeTool, onSelectTool }) => {
  const sections: Array<{ key: 'paint' | 'select' | 'retouch' | 'design'; title: string }> = [
    { key: 'paint', title: 'Paint & Fill' },
    { key: 'select', title: 'Selection & Quick Mask' },
    { key: 'retouch', title: 'Retouch & Warp' },
    { key: 'design', title: 'Transform & Vector' },
  ];

  return (
    <div className="space-y-3 text-slate-100">
      {sections.map((sec) => {
        const items = EXPERT_TOOL_META.filter((t) => t.group === sec.key);
        return (
          <div key={sec.key} className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {sec.title}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {items.map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onSelectTool(tool.id)}
                    className={`min-h-[52px] px-1 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'bg-blue-600/25 border-blue-500 text-white'
                        : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-blue-400' : ''}`} />
                    <span className="text-[10px] font-medium whitespace-nowrap truncate max-w-full">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* -------------------- BRUSH & TOOL PROPERTIES PANEL -------------------- */

type BleedSettingKey =
  | 'brushBleedLayers'
  | 'eraserBleedLayers'
  | 'smudgeSampleAll'
  | 'blurSampleAll'
  | 'cloneSampleAll'
  | 'bucketSampleAll'
  | 'wandSampleAll'
  | 'eyedropperSampleAll'
  | 'liquifySampleAll'
  | 'gradientBleedLayers';

function getToolBleedMeta(
  activeTool: ExpertToolId,
  brush: ExpertBrushSettings
): {
  key: BleedSettingKey;
  checked: boolean;
  hint: string;
  supportsMix: boolean;
} {
  switch (activeTool) {
    case 'brush':
      return {
        key: 'brushBleedLayers',
        checked: Boolean(brush.brushBleedLayers),
        hint: 'When ON, brush strokes pick up and blend pigment from underlying visible layers.',
        supportsMix: true,
      };
    case 'eraser':
      return {
        key: 'eraserBleedLayers',
        checked: Boolean(brush.eraserBleedLayers),
        hint: 'When ON, eraser feathers and blends translucent edge tones into lower layers.',
        supportsMix: true,
      };
    case 'smudge':
      return {
        key: 'smudgeSampleAll',
        checked: brush.smudgeSampleAll !== false,
        hint: 'When ON, smudge pulls colors from all visible layers onto the active layer.',
        supportsMix: false,
      };
    case 'blur':
      return {
        key: 'blurSampleAll',
        checked: brush.blurSampleAll !== false,
        hint: 'When ON, blur softens across colors visible on underlying layers.',
        supportsMix: false,
      };
    case 'clone':
    case 'heal':
      return {
        key: 'cloneSampleAll',
        checked: Boolean(brush.cloneSampleAll),
        hint: 'When ON, samples pixels from the full composite instead of only the active layer.',
        supportsMix: false,
      };
    case 'bucket':
      return {
        key: 'bucketSampleAll',
        checked: Boolean(brush.bucketSampleAll),
        hint: 'When ON, flood fill respects boundaries across all visible layers.',
        supportsMix: false,
      };
    case 'wand':
      return {
        key: 'wandSampleAll',
        checked: Boolean(brush.wandSampleAll),
        hint: 'When ON, Magic Wand selects matching tones across all visible layers.',
        supportsMix: false,
      };
    case 'eyedropper':
      return {
        key: 'eyedropperSampleAll',
        checked: brush.eyedropperSampleAll !== false,
        hint: 'When ON, samples the blended composite; when OFF, samples only the active layer.',
        supportsMix: false,
      };
    case 'liquify':
      return {
        key: 'liquifySampleAll',
        checked: Boolean(brush.liquifySampleAll),
        hint: 'When ON, liquify warps pixels pulled from underlying visible layers into this layer.',
        supportsMix: false,
      };
    case 'gradient':
      return {
        key: 'gradientBleedLayers',
        checked: Boolean(brush.gradientBleedLayers),
        hint: 'When ON, gradient hues softly bleed and harmonize with underlying layer colors.',
        supportsMix: true,
      };
    default:
      return {
        key: 'brushBleedLayers',
        checked: Boolean(brush.brushBleedLayers),
        hint: 'Controls whether brush strokes pick up and bleed pigment from other visible layers.',
        supportsMix: true,
      };
  }
}

export const ExpertBrushStudioPanel: React.FC<{
  activeTool: ExpertToolId;
  brush: ExpertBrushSettings;
  onChange: (patch: Partial<ExpertBrushSettings>) => void;
}> = ({ activeTool, brush, onChange }) => {
  const isPaintTool = activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'quick-mask';
  const isSelectionTool =
    activeTool === 'marquee-rect' ||
    activeTool === 'marquee-ellipse' ||
    activeTool === 'lasso-free' ||
    activeTool === 'lasso-poly' ||
    activeTool === 'wand';
  const bleedMeta = getToolBleedMeta(activeTool, brush);

  const handleApplyBleedToAllTools = (enabled: boolean) => {
    onChange({
      brushBleedLayers: enabled,
      eraserBleedLayers: enabled,
      smudgeSampleAll: enabled,
      blurSampleAll: enabled,
      cloneSampleAll: enabled,
      bucketSampleAll: enabled,
      wandSampleAll: enabled,
      eyedropperSampleAll: enabled,
      liquifySampleAll: enabled,
      gradientBleedLayers: enabled,
    });
  };

  return (
    <div className="space-y-3 text-slate-100">
      {/* Universal Cross-Layer Bleed / Sample Toggle */}
      <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Bleed from Other Layers</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{bleedMeta.hint}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={bleedMeta.checked}
            onClick={() => onChange({ [bleedMeta.key]: !bleedMeta.checked })}
            className={`shrink-0 min-w-[52px] h-7 px-2 rounded-lg border text-[11px] font-bold transition-colors ${
              bleedMeta.checked
                ? 'bg-blue-600 border-blue-400 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
          >
            {bleedMeta.checked ? 'ON' : 'OFF'}
          </button>
        </div>

        {bleedMeta.checked && bleedMeta.supportsMix && (
          <PropSlider
            label="Cross-Layer Bleed Mix"
            value={brush.bleedMix ?? 55}
            display={`${brush.bleedMix ?? 55}%`}
            min={10}
            max={95}
            onChange={(v) => onChange({ bleedMix: v })}
          />
        )}

        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800">
          <span className="text-[10px] text-slate-400">Apply to all brushes & tools:</span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleApplyBleedToAllTools(true)}
              className="px-2 py-1 rounded-md bg-slate-800 hover:bg-blue-600/30 border border-slate-700 text-[10px] font-semibold text-slate-200 whitespace-nowrap"
            >
              All On
            </button>
            <button
              type="button"
              onClick={() => handleApplyBleedToAllTools(false)}
              className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-semibold text-slate-300 whitespace-nowrap"
            >
              All Off
            </button>
          </div>
        </div>
      </div>

      {/* Core Size & Opacity */}
      <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
        {activeTool === 'quick-mask' && (
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Quick Mask Brush Mode
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onChange({ quickMaskErase: false })}
                className={`min-h-[36px] rounded-xl text-xs font-semibold ${
                  !brush.quickMaskErase ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Paint Selection
              </button>
              <button
                type="button"
                onClick={() => onChange({ quickMaskErase: true })}
                className={`min-h-[36px] rounded-xl text-xs font-semibold ${
                  brush.quickMaskErase ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Erase from Mask
              </button>
            </div>
          </div>
        )}
        <PropSlider
          label="Size"
          value={brush.size}
          display={`${brush.size}px`}
          min={1}
          max={250}
          onChange={(v) => onChange({ size: v })}
        />
        <PropSlider
          label="Opacity"
          value={Math.round(brush.opacity * 100)}
          display={`${Math.round(brush.opacity * 100)}%`}
          min={1}
          max={100}
          onChange={(v) => onChange({ opacity: v / 100 })}
        />
        <PropSlider
          label="Stabilizer"
          value={brush.stabilizer}
          display={brush.stabilizer === 0 ? 'Off' : `Lv ${brush.stabilizer}`}
          min={0}
          max={10}
          onChange={(v) => onChange({ stabilizer: v })}
        />
      </div>

      {/* Paint Brush Presets + Dynamics */}
      {isPaintTool && (
        <>
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Brush Presets
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {EXPERT_BRUSH_PRESETS.map((preset) => {
                const active = brush.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ presetId: preset.id, ...preset.patch })}
                    className={`p-2 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-blue-600/20 border-blue-500 text-white'
                        : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{preset.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{preset.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
            <PropSlider
              label="Flow"
              value={Math.round(brush.flow * 100)}
              display={`${Math.round(brush.flow * 100)}%`}
              min={5}
              max={100}
              onChange={(v) => onChange({ flow: v / 100 })}
            />
            <PropSlider
              label="Hardness"
              value={brush.hardness}
              display={`${brush.hardness}%`}
              min={0}
              max={100}
              onChange={(v) => onChange({ hardness: v })}
            />
            <PropSlider
              label="Taper"
              value={brush.taper}
              display={`${brush.taper}%`}
              min={0}
              max={100}
              onChange={(v) => onChange({ taper: v })}
            />
            <PropSlider
              label="Jitter"
              value={brush.jitter}
              display={`${brush.jitter}%`}
              min={0}
              max={100}
              onChange={(v) => onChange({ jitter: v })}
            />
            <PropSlider
              label="Spacing"
              value={Math.round(brush.spacing * 100)}
              display={`${Math.round(brush.spacing * 100)}%`}
              min={4}
              max={100}
              onChange={(v) => onChange({ spacing: v / 100 })}
            />
          </div>
        </>
      )}

      {/* Smudge & Blur */}
      {activeTool === 'smudge' && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80">
          <PropSlider
            label="Smudge Pull Strength"
            value={brush.smudgeStrength}
            display={`${brush.smudgeStrength}%`}
            min={5}
            max={98}
            onChange={(v) => onChange({ smudgeStrength: v })}
          />
        </div>
      )}

      {activeTool === 'blur' && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80">
          <PropSlider
            label="Blur Softness"
            value={brush.blurStrength}
            display={`${brush.blurStrength}%`}
            min={10}
            max={100}
            onChange={(v) => onChange({ blurStrength: v })}
          />
        </div>
      )}

      {/* Bucket Fill */}
      {activeTool === 'bucket' && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
          <PropSlider
            label="Fill Tolerance"
            value={brush.bucketTolerance}
            min={0}
            max={100}
            onChange={(v) => onChange({ bucketTolerance: v })}
          />
          <ToggleRow
            label="Contiguous Region"
            checked={brush.bucketContiguous}
            onChange={(v) => onChange({ bucketContiguous: v })}
          />
        </div>
      )}

      {/* Gradient */}
      {activeTool === 'gradient' && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
          <div className="text-xs font-medium text-slate-300">Gradient Geometry</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['linear', 'radial'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onChange({ gradientKind: k })}
                className={`min-h-[38px] rounded-xl text-xs font-semibold capitalize ${
                  brush.gradientKind === k ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
          <ToggleRow
            label="Fade FG to Transparent"
            checked={Boolean(brush.gradientFadeToTransparent)}
            onChange={(v) => onChange({ gradientFadeToTransparent: v })}
          />
          <p className="text-[11px] text-slate-400">
            {brush.gradientFadeToTransparent
              ? 'Drag on canvas to fade Foreground color smoothly into transparent.'
              : 'Drag on canvas to blend Primary to Secondary color with dithering.'}
          </p>
        </div>
      )}

      {/* Selection / Wand Options */}
      {isSelectionTool && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
          <div className="grid grid-cols-3 gap-1">
            {(['replace', 'add', 'subtract'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChange({ selectionMode: m })}
                className={`min-h-[34px] rounded-lg text-[11px] font-semibold capitalize ${
                  brush.selectionMode === m ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <PropSlider
            label="Edge Feather"
            value={brush.selectionFeather}
            display={`${brush.selectionFeather}px`}
            min={0}
            max={40}
            onChange={(v) => onChange({ selectionFeather: v })}
          />
          {activeTool === 'wand' && (
            <>
              <PropSlider
                label="Wand Tolerance"
                value={brush.wandTolerance}
                min={0}
                max={100}
                onChange={(v) => onChange({ wandTolerance: v })}
              />
              <ToggleRow
                label="Contiguous Pixels"
                checked={brush.wandContiguous}
                onChange={(v) => onChange({ wandContiguous: v })}
              />
            </>
          )}
        </div>
      )}

      {/* Clone Stamp & Healing */}
      {(activeTool === 'clone' || activeTool === 'heal') && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
          <PropSlider
            label="Hardness"
            value={brush.hardness}
            display={`${brush.hardness}%`}
            min={0}
            max={100}
            onChange={(v) => onChange({ hardness: v })}
          />
          <ToggleRow
            label="Aligned Offset"
            checked={brush.cloneAligned}
            onChange={(v) => onChange({ cloneAligned: v })}
          />
          <p className="text-[11px] text-slate-400">
            Drag the reticle or tap Pick Source in the canvas bar to choose where to sample pixels.
          </p>
        </div>
      )}

      {/* Liquify Modes */}
      {activeTool === 'liquify' && (
        <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'push', label: 'Push' },
                { id: 'pinch', label: 'Pinch' },
                { id: 'bloat', label: 'Bloat' },
                { id: 'twirl-cw', label: 'Twirl CW' },
                { id: 'twirl-ccw', label: 'Twirl CCW' },
                { id: 'reconstruct', label: 'Restore' },
              ] as const
            ).map((lm) => (
              <button
                key={lm.id}
                type="button"
                onClick={() => onChange({ liquifyMode: lm.id })}
                className={`min-h-[36px] rounded-lg text-[11px] font-semibold ${
                  brush.liquifyMode === lm.id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {lm.label}
              </button>
            ))}
          </div>
          <PropSlider
            label="Warp Strength"
            value={brush.liquifyStrength}
            display={`${brush.liquifyStrength}%`}
            min={10}
            max={100}
            onChange={(v) => onChange({ liquifyStrength: v })}
          />
        </div>
      )}
    </div>
  );
};

/* -------------------- SYMMETRY & DRAWING RULERS PANEL -------------------- */

const RULER_OPTIONS: Array<{ id: SymmetryRulerKind; label: string; desc: string }> = [
  { id: 'none', label: 'Off', desc: 'Freehand strokes' },
  { id: 'mirror-v', label: 'Mirror V', desc: 'Vertical symmetry axis' },
  { id: 'mirror-h', label: 'Mirror H', desc: 'Horizontal symmetry axis' },
  { id: 'mirror-angle', label: 'Angle Mirror', desc: 'Rotatable mirror line' },
  { id: 'radial', label: 'Kaleidoscope', desc: 'Radial mandala spokes' },
  { id: 'straight', label: 'Straight Line', desc: 'Locked ruler angle' },
  { id: 'ellipse', label: 'Ellipse Guide', desc: 'Circular arc lock' },
];

export const ExpertRulersPanel: React.FC<{
  ruler: SymmetryRulerConfig;
  stabilizer: number;
  onChangeRuler: (patch: Partial<SymmetryRulerConfig>) => void;
  onChangeStabilizer: (val: number) => void;
}> = ({ ruler, stabilizer, onChangeRuler, onChangeStabilizer }) => {
  return (
    <div className="space-y-3 text-slate-100">
      <div className="grid grid-cols-2 gap-1.5">
        {RULER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChangeRuler({ kind: opt.id })}
            className={`p-2.5 rounded-xl border text-left transition-colors ${
              ruler.kind === opt.id
                ? 'bg-blue-600/20 border-blue-500 text-white'
                : 'bg-slate-800/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <div className="text-xs font-semibold flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="truncate">{opt.label}</span>
            </div>
            <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.desc}</div>
          </button>
        ))}
      </div>

      <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-2.5">
        <PropSlider
          label="Stroke Stabilizer"
          value={stabilizer}
          display={stabilizer === 0 ? 'Off' : `Level ${stabilizer}`}
          min={0}
          max={10}
          onChange={onChangeStabilizer}
        />

        {(ruler.kind === 'mirror-angle' || ruler.kind === 'straight') && (
          <PropSlider
            label="Guide Angle"
            value={ruler.angleDeg}
            display={`${ruler.angleDeg}°`}
            min={-180}
            max={180}
            onChange={(v) => onChangeRuler({ angleDeg: v })}
          />
        )}

        {ruler.kind === 'radial' && (
          <>
            <PropSlider
              label="Symmetry Spokes"
              value={ruler.radialCount}
              min={2}
              max={16}
              onChange={(v) => onChangeRuler({ radialCount: v })}
            />
            <ToggleRow
              label="Mirror Within Spokes"
              checked={ruler.radialMirror}
              onChange={(v) => onChangeRuler({ radialMirror: v })}
            />
          </>
        )}

        {ruler.kind === 'ellipse' && (
          <PropSlider
            label="Circle Guide Radius"
            value={ruler.guideRadius}
            display={`${ruler.guideRadius}px`}
            min={40}
            max={900}
            onChange={(v) => onChangeRuler({ guideRadius: v })}
          />
        )}

        {ruler.kind !== 'none' && (
          <button
            type="button"
            onClick={() => onChangeRuler({ centerX: 0.5, centerY: 0.5, angleDeg: 0 })}
            className="w-full min-h-[36px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Center Ruler on Canvas
          </button>
        )}
      </div>
    </div>
  );
};

/* -------------------- MOVABLE CORNER REFERENCE WINDOW -------------------- */

export const ExpertReferenceWindow: React.FC<{
  doc: DesignDocument;
  state: ExpertReferenceState;
  renderTick: number;
  getSourceCanvas: () => HTMLCanvasElement | null;
  onChangeState: (patch: Partial<ExpertReferenceState>) => void;
  onPickColor: (hex: string) => void;
}> = ({ doc, state, renderTick, getSourceCanvas, onChangeState, onPickColor }) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const c = previewCanvasRef.current;
    if (!c || !state.visible) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const scale = zoomed ? 2 : 1;
    const w = 180 * scale;
    const h = 140 * scale;
    c.width = w;
    c.height = h;
    ctx.clearRect(0, 0, w, h);

    if (state.mode === 'image' && state.imageDataUrl) {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * ratio;
        const dh = img.naturalHeight * ratio;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      };
      img.src = state.imageDataUrl;
    } else {
      const src = getSourceCanvas();
      if (src && src.width > 0 && src.height > 0) {
        const ratio = Math.min(w / doc.width, h / doc.height);
        const dw = doc.width * ratio;
        const dh = doc.height * ratio;
        ctx.fillStyle = '#0B0F17';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
      }
    }
  }, [state.visible, state.mode, state.imageDataUrl, zoomed, doc.width, doc.height, renderTick, getSourceCanvas]);

  if (!state.visible) return null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute z-30 w-[164px] sm:w-[196px] rounded-2xl bg-[#121826]/95 backdrop-blur-md border border-slate-700/90 shadow-2xl overflow-hidden select-none"
      style={{
        left: state.x,
        top: state.y,
      }}
    >
      <div
        onPointerDown={(e) => {
          e.stopPropagation();
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: state.x,
            origY: state.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          onChangeState({
            x: Math.max(8, dragRef.current.origX + (e.clientX - dragRef.current.startX)),
            y: Math.max(8, dragRef.current.origY + (e.clientY - dragRef.current.startY)),
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        className="px-2 py-1 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-1 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-1 min-w-0">
          <Eye className="w-3 h-3 text-blue-400 shrink-0" />
          <span className="text-[10px] font-semibold text-slate-200 truncate">Reference</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onChangeState({ mode: state.mode === 'canvas' ? 'image' : 'canvas' })
            }
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
            title={state.mode === 'canvas' ? 'Switch to Reference Photo' : 'Switch to Live Canvas'}
          >
            <ImageIcon className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className={`p-1 rounded ${zoomed ? 'text-blue-400 bg-slate-800' : 'text-slate-400 hover:text-white'}`}
            title="Toggle 1x / 2x view"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onChangeState({ visible: false })}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Hide reference window"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="relative bg-[#0B0F17]">
        {state.mode === 'image' && !state.imageDataUrl ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-[116px] flex flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-white text-[11px]"
          >
            <Upload className="w-5 h-5 text-blue-400" />
            <span>Load Reference</span>
          </button>
        ) : (
          <canvas
            ref={previewCanvasRef}
            onClick={(e) => {
              const canvas = previewCanvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const px = Math.max(
                0,
                Math.min(canvas.width - 1, Math.round(((e.clientX - rect.left) / rect.width) * canvas.width))
              );
              const py = Math.max(
                0,
                Math.min(canvas.height - 1, Math.round(((e.clientY - rect.top) / rect.height) * canvas.height))
              );
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              const d = ctx.getImageData(px, py, 1, 1).data;
              if (d[3] < 10) return;
              const hex = `#${d[0].toString(16).padStart(2, '0')}${d[1]
                .toString(16)
                .padStart(2, '0')}${d[2].toString(16).padStart(2, '0')}`.toUpperCase();
              onPickColor(hex);
            }}
            title="Tap reference to sample color"
            className="w-full h-[116px] block object-contain cursor-crosshair"
          />
        )}
        {state.mode === 'image' && state.imageDataUrl && (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 border border-slate-700 text-[9px] font-semibold text-slate-200 hover:bg-slate-800"
          >
            Change
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              onChangeState({ mode: 'image', imageDataUrl: reader.result });
            }
          };
          reader.readAsDataURL(f);
        }}
      />
    </div>
  );
};

/* -------------------- LEFT-EDGE COLLAPSIBLE QUICK RAIL -------------------- */

export const ExpertEdgeQuickRail: React.FC<{
  size: number;
  opacity: number;
  color: string;
  secondaryColor: string;
  activeTool: ExpertToolId;
  editingMask: boolean;
  hasMaskOnSelected: boolean;
  onChangeSize: (size: number) => void;
  onChangeOpacity: (opacity: number) => void;
  onSwapColors: () => void;
  onActivateEyedropper: () => void;
  onToggleMaskTarget: () => void;
}> = ({
  size,
  opacity,
  color,
  secondaryColor,
  activeTool,
  editingMask,
  hasMaskOnSelected,
  onChangeSize,
  onChangeOpacity,
  onSwapColors,
  onActivateEyedropper,
  onToggleMaskTarget,
}) => {
  const [draggingKind, setDraggingKind] = useState<'size' | 'opacity' | null>(null);

  const handleTrackPointer = (
    e: React.PointerEvent<HTMLDivElement>,
    kind: 'size' | 'opacity'
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    if (kind === 'size') {
      // Exponential curve feels much more natural between 1px and 250px
      const px = Math.max(1, Math.min(250, Math.round(1 + Math.pow(frac, 1.8) * 249)));
      onChangeSize(px);
    } else {
      onChangeOpacity(Math.max(0.01, Math.min(1, Math.round(frac * 100) / 100)));
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-2 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 py-2 px-1 rounded-2xl bg-[#121826]/90 backdrop-blur-md border border-slate-700/80 shadow-xl select-none"
    >
      {/* Swap Foreground / Background Swatches */}
      <button
        type="button"
        onClick={onSwapColors}
        className="relative w-8 h-8 shrink-0"
        title="Tap to swap Primary & Secondary color"
        aria-label="Swap foreground and background colors"
      >
        <span
          className="absolute right-0.5 bottom-0.5 w-4 h-4 rounded-md border border-slate-400 shadow-xs"
          style={{ backgroundColor: secondaryColor }}
        />
        <span
          className="absolute left-0.5 top-0.5 w-5 h-5 rounded-md border-2 border-white shadow-sm"
          style={{ backgroundColor: color }}
        />
      </button>

      {/* Brush Size Vertical Slider */}
      <div className="relative flex flex-col items-center">
        {draggingKind === 'size' && (
          <div className="absolute left-10 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shadow-lg pointer-events-none">
            Size {size}px
          </div>
        )}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setDraggingKind('size');
            handleTrackPointer(e, 'size');
          }}
          onPointerMove={(e) => {
            if (draggingKind !== 'size') return;
            handleTrackPointer(e, 'size');
          }}
          onPointerUp={() => setDraggingKind(null)}
          onPointerCancel={() => setDraggingKind(null)}
          className="relative w-7 h-24 flex items-center justify-center touch-none cursor-ns-resize"
          title={`Brush Size: ${size}px`}
        >
          <div className="w-1.5 h-full rounded-full bg-slate-700 overflow-hidden flex flex-col justify-end">
            <div
              className="w-full bg-blue-500 rounded-full"
              style={{ height: `${Math.round(Math.pow((size - 1) / 249, 1 / 1.8) * 100)}%` }}
            />
          </div>
          <div
            className="absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-blue-500 shadow pointer-events-none"
            style={{
              bottom: `calc(${Math.round(Math.pow((size - 1) / 249, 1 / 1.8) * 100)}% - 7px)`,
            }}
          />
        </div>
      </div>

      {/* Opacity Vertical Slider */}
      <div className="relative flex flex-col items-center">
        {draggingKind === 'opacity' && (
          <div className="absolute left-10 top-1/2 -translate-y-1/2 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shadow-lg pointer-events-none">
            Opacity {Math.round(opacity * 100)}%
          </div>
        )}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setDraggingKind('opacity');
            handleTrackPointer(e, 'opacity');
          }}
          onPointerMove={(e) => {
            if (draggingKind !== 'opacity') return;
            handleTrackPointer(e, 'opacity');
          }}
          onPointerUp={() => setDraggingKind(null)}
          onPointerCancel={() => setDraggingKind(null)}
          className="relative w-7 h-20 flex items-center justify-center touch-none cursor-ns-resize"
          title={`Opacity: ${Math.round(opacity * 100)}%`}
        >
          <div className="w-1.5 h-full rounded-full bg-slate-700 overflow-hidden flex flex-col justify-end">
            <div
              className="w-full bg-emerald-400 rounded-full"
              style={{ height: `${Math.round(opacity * 100)}%` }}
            />
          </div>
          <div
            className="absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-emerald-400 shadow pointer-events-none"
            style={{ bottom: `calc(${Math.round(opacity * 100)}% - 7px)` }}
          />
        </div>
      </div>

      {/* Quick Eyedropper */}
      <button
        type="button"
        onClick={onActivateEyedropper}
        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
          activeTool === 'eyedropper'
            ? 'bg-blue-600 text-white'
            : 'text-slate-300 hover:bg-slate-800'
        }`}
        title="Eyedropper"
        aria-label="Sample color from canvas"
      >
        <Pipette className="w-4 h-4" />
      </button>

      {/* Mask Edit Target Toggle */}
      {hasMaskOnSelected && (
        <button
          type="button"
          onClick={onToggleMaskTarget}
          className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
            editingMask
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
          title={editingMask ? 'Painting on Layer Mask — Tap to paint Layer' : 'Painting on Layer — Tap to paint Mask'}
          aria-label="Toggle layer or mask paint target"
        >
          {editingMask ? <Crosshair className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
};

/* -------------------- SHARED SLIDER & TOGGLE HELPERS -------------------- */

const PropSlider: React.FC<{
  label: string;
  value: number;
  display?: string;
  min: number;
  max: number;
  onChange: (val: number) => void;
}> = ({ label, value, display, min, max, onChange }) => (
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

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 cursor-pointer min-h-[38px]">
    <span className="text-xs font-medium text-slate-200">{label}</span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-blue-500"
    />
  </label>
);
