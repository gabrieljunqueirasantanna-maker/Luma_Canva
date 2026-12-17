import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Clock,
  CopyCheck,
  Film,
  Layers,
  Maximize2,
  Play,
  Presentation,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_LAYER_ANIMATION,
  DEFAULT_PAGE_TRANSITION,
  ELEMENT_ANIMATION_PRESETS,
  EMPHASIS_ANIMATION_OPTIONS,
  EXIT_ANIMATION_OPTIONS,
  normalizeLayerAnimation,
  normalizePageTransition,
  PAGE_COMBINATION_PRESETS,
  PAGE_TRANSITION_PRESETS,
} from '../engine/presentationEngine';
import {
  AnimationDirection,
  AnimationOrderMode,
  LayerAnimationKind,
  LayerAnimationSpec,
  LayerEmphasisKind,
  LayerExitKind,
  PageAnimationPresetId,
  PageTransitionKind,
  PageTransitionSpec,
} from '../types/studio';

const DIRECTION_OPTIONS: Array<{
  id: AnimationDirection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'left', label: 'Left', icon: ArrowLeft },
  { id: 'up', label: 'Up', icon: ArrowUp },
  { id: 'down', label: 'Down', icon: ArrowDown },
  { id: 'right', label: 'Right', icon: ArrowRight },
];

const ORDER_MODES: Array<{ id: AnimationOrderMode; label: string; hint: string }> = [
  { id: 'with-previous', label: 'With Prev', hint: 'Starts automatically with slide' },
  { id: 'after-previous', label: 'After Prev', hint: 'Waits for previous element' },
  { id: 'on-click', label: 'On Click', hint: 'Reveals when you tap/click' },
];

const WIPE_COLORS = [
  '#2563EB',
  '#0F172A',
  '#7C3AED',
  '#EC4899',
  '#EA580C',
  '#059669',
  '#F59E0B',
  '#FFFFFF',
];

export function AnimationMotionGlyph({ kind, active }: { kind: LayerAnimationKind; active: boolean }) {
  const stroke = active ? '#2563EB' : '#475569';
  const fill = active ? '#DBEAFE' : '#E2E8F0';
  return (
    <svg viewBox="0 0 36 24" className="w-9 h-6 mx-auto" aria-hidden="true">
      {kind === 'none' && (
        <rect x="11" y="5" width="14" height="14" rx="3" fill={fill} stroke={stroke} strokeWidth="1.6" />
      )}
      {kind === 'fade' && (
        <>
          <rect x="8" y="6" width="10" height="12" rx="2" fill={fill} opacity="0.4" />
          <rect x="15" y="6" width="12" height="12" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {kind === 'rise' && (
        <>
          <path d="M18 19V7M14 10l4-4 4 4" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="8" y="15" width="20" height="4" rx="1.5" fill={fill} />
        </>
      )}
      {kind === 'pan' && (
        <>
          <path d="M7 12h19M22 8l4 4-4 4" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="6" y1="8" x2="11" y2="8" stroke={stroke} strokeWidth="1.3" opacity="0.45" strokeLinecap="round" />
          <line x1="5" y1="16" x2="12" y2="16" stroke={stroke} strokeWidth="1.3" opacity="0.45" strokeLinecap="round" />
        </>
      )}
      {kind === 'wipe' && (
        <>
          <rect x="7" y="5" width="22" height="14" rx="2.5" fill="none" stroke={stroke} strokeWidth="1.4" strokeDasharray="2 2" />
          <rect x="7" y="5" width="12" height="14" rx="2" fill={fill} stroke={stroke} strokeWidth="1.5" />
          <line x1="19" y1="3" x2="19" y2="21" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === 'baseline' && (
        <>
          <line x1="6" y1="18" x2="30" y2="18" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 15l6-9 6 9" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {kind === 'block' && (
        <>
          <rect x="7" y="6" width="11" height="12" rx="1.5" fill={stroke} />
          <rect x="18" y="6" width="11" height="12" rx="1.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
        </>
      )}
      {kind === 'pop' && (
        <>
          <rect x="11" y="5" width="14" height="14" rx="4" fill={fill} stroke={stroke} strokeWidth="1.7" />
          <path d="M6 6l2 2M30 6l-2 2M6 18l2-2M30 18l-2-2" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {kind === 'breathe' && (
        <>
          <circle cx="18" cy="12" r="9" fill="none" stroke={stroke} strokeWidth="1.2" strokeDasharray="2.5 2.5" />
          <circle cx="18" cy="12" r="5" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {kind === 'drift' && (
        <path d="M6 15c5-6 10-6 14 0s7 4 10-3" stroke={stroke} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      )}
      {kind === 'zoom-in' && (
        <>
          <rect x="13" y="8" width="10" height="8" rx="2" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <path d="M6 6l4 3M30 6l-4 3M6 18l4-3M30 18l-4-3" stroke={stroke} strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {kind === 'drop' && (
        <>
          <path d="M18 4v11M14 11l4 4 4-4" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 19h18" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === 'flip-in' && (
        <>
          <ellipse cx="18" cy="12" rx="5.5" ry="8" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <line x1="18" y1="3" x2="18" y2="21" stroke={stroke} strokeWidth="1.2" strokeDasharray="2 2" />
        </>
      )}
      {kind === 'stomp' && (
        <>
          <rect x="9" y="5" width="18" height="11" rx="2.5" fill={fill} stroke={stroke} strokeWidth="1.8" />
          <line x1="6" y1="20" x2="30" y2="20" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === 'tumble' && (
        <>
          <rect x="13" y="6" width="12" height="12" rx="2.5" transform="rotate(-18 19 12)" fill={fill} stroke={stroke} strokeWidth="1.6" />
          <path d="M7 16c2 2 5 3 8 2" stroke={stroke} strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </>
      )}
      {kind === 'scrapbook' && (
        <>
          <rect x="9" y="6" width="12" height="12" rx="1.5" transform="rotate(-12 15 12)" fill={fill} stroke={stroke} strokeWidth="1.4" opacity="0.55" />
          <rect x="14" y="6" width="12" height="12" rx="1.5" transform="rotate(8 20 12)" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {kind === 'elastic-slide' && (
        <>
          <path d="M6 12h15c3 0 4-3 6-3" stroke={stroke} strokeWidth="1.7" fill="none" strokeLinecap="round" />
          <circle cx="28" cy="9" r="3" fill={fill} stroke={stroke} strokeWidth="1.5" />
        </>
      )}
      {kind === 'swing' && (
        <>
          <circle cx="18" cy="4" r="1.8" fill={stroke} />
          <path d="M18 5l5 11" stroke={stroke} strokeWidth="1.5" />
          <rect x="19" y="13" width="8" height="6" rx="1.5" fill={fill} stroke={stroke} strokeWidth="1.5" />
        </>
      )}
      {kind === 'typewriter' && (
        <>
          <path d="M7 15h14" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="23" y1="6" x2="23" y2="18" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <path d="M7 9h10" stroke={stroke} strokeWidth="1.5" opacity="0.5" strokeLinecap="round" />
        </>
      )}
      {kind === 'neon' && (
        <path d="M19 4l-7 9h6l-1 7 7-9h-6l1-7z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
      )}
      {kind === 'blur-in' && (
        <>
          <circle cx="18" cy="12" r="7.5" fill={fill} opacity="0.45" />
          <circle cx="18" cy="12" r="4.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
        </>
      )}
      {kind === 'glitch' && (
        <>
          <rect x="9" y="6" width="16" height="4" rx="1" fill={fill} stroke={stroke} strokeWidth="1.3" />
          <rect x="12" y="10" width="16" height="4" rx="1" fill={stroke} opacity="0.4" />
          <rect x="8" y="14" width="16" height="4" rx="1" fill={fill} stroke={stroke} strokeWidth="1.3" />
        </>
      )}
      {kind === 'hologram' && (
        <>
          <rect x="10" y="6" width="16" height="12" rx="2" fill={fill} stroke={stroke} strokeWidth="1.4" strokeDasharray="3 1.5" />
          <line x1="6" y1="12" x2="30" y2="12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === 'warp' && (
        <>
          <polygon points="12,6 28,6 24,18 8,18" fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="4" y1="9" x2="9" y2="9" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
          <line x1="3" y1="15" x2="7" y2="15" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {kind === 'iris' && (
        <>
          <circle cx="18" cy="12" r="8" fill="none" stroke={stroke} strokeWidth="1.5" />
          <circle cx="18" cy="12" r="4" fill={fill} stroke={stroke} strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

interface AssetAnimationEditorProps {
  animation?: LayerAnimationSpec;
  layerName: string;
  onChange: (next: LayerAnimationSpec, commit?: boolean) => void;
  onPreviewSlide?: () => void;
  onApplyToAllOnSlide?: (anim: LayerAnimationSpec) => void;
  onOpenAnimationViewer?: () => void;
}

export const AssetAnimationEditor: React.FC<AssetAnimationEditorProps> = ({
  animation,
  layerName,
  onChange,
  onPreviewSlide,
  onApplyToAllOnSlide,
  onOpenAnimationViewer,
}) => {
  const [catFilter, setCatFilter] = useState<'All' | 'Basic' | 'Motion' | 'Expressive' | 'Futuristic'>('All');
  const anim = normalizeLayerAnimation(animation);
  const activeMeta = ELEMENT_ANIMATION_PRESETS.find((p) => p.id === anim.enter);
  const filtered =
    catFilter === 'All'
      ? ELEMENT_ANIMATION_PRESETS
      : ELEMENT_ANIMATION_PRESETS.filter((p) => p.id === 'none' || p.category === catFilter);

  const patchAnim = (patch: Partial<LayerAnimationSpec>, commit = true) => {
    onChange({ ...anim, ...patch }, commit);
  };

  return (
    <div className="space-y-4">
      {/* Top Preview & Clear Strip */}
      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-slate-900 truncate">{layerName}</div>
          <div className="text-[10px] text-slate-500 truncate">
            {anim.enter === 'none' && anim.emphasis === 'none'
              ? 'No animation applied'
              : `${activeMeta?.label ?? anim.enter}${
                  anim.emphasis !== 'none' ? ` + ${anim.emphasis}` : ''
                } · ${(anim.durationMs / 1000).toFixed(1)}s`}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onOpenAnimationViewer && (
            <button
              type="button"
              onClick={onOpenAnimationViewer}
              className="min-h-[34px] px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
              title="Open dedicated Animation Viewer"
            >
              <Maximize2 className="w-3 h-3" />
              Viewer
            </button>
          )}
          {onPreviewSlide && (
            <button
              type="button"
              onClick={onPreviewSlide}
              className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              Preview
            </button>
          )}
          {(anim.enter !== 'none' || anim.emphasis !== 'none') && (
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_LAYER_ANIMATION }, true)}
              className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center"
              title="Reset element animation"
              aria-label="Reset element animation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold text-slate-700 shrink-0">Effect</span>
          <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg overflow-x-auto">
            {(['All', 'Basic', 'Motion', 'Expressive', 'Futuristic'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(c)}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  catFilter === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {filtered.map((opt) => {
            const isActive = anim.enter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  patchAnim({
                    enter: opt.id,
                    durationMs: opt.defaultDurationMs,
                    easing: opt.defaultEasing,
                  });
                }}
                className={`p-2 rounded-xl border text-center transition-colors ${
                  isActive
                    ? 'border-blue-600 bg-blue-50/75 text-blue-700'
                    : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                }`}
              >
                <AnimationMotionGlyph kind={opt.id} active={isActive} />
                <div className="text-[11px] font-semibold mt-1 truncate">{opt.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Direction & Fine Controls */}
      {anim.enter !== 'none' && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          {activeMeta?.supportsDirection && (
            <div>
              <div className="text-[11px] font-semibold text-slate-700 mb-1.5">Direction</div>
              <div className="grid grid-cols-4 gap-1.5">
                {DIRECTION_OPTIONS.map((d) => {
                  const Icon = d.icon;
                  const active = anim.direction === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => patchAnim({ direction: d.id })}
                      className={`min-h-[38px] rounded-lg border flex items-center justify-center gap-1 text-[11px] font-semibold ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{d.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-0.5">
              <span>Speed (Duration)</span>
              <span className="font-mono tabular-nums">{(anim.durationMs / 1000).toFixed(2)}s</span>
            </div>
            <input
              type="range"
              min={250}
              max={2500}
              step={50}
              value={anim.durationMs}
              onChange={(e) => patchAnim({ durationMs: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-0.5">
              <span>Start Delay</span>
              <span className="font-mono tabular-nums">{(anim.delayMs / 1000).toFixed(2)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={4000}
              step={50}
              value={anim.delayMs}
              onChange={(e) => patchAnim({ delayMs: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-600 mb-0.5">
              <span>Motion Intensity</span>
              <span className="font-mono tabular-nums">{anim.intensity}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              step={5}
              value={anim.intensity}
              onChange={(e) => patchAnim({ intensity: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>

          {/* Build Order Mode */}
          <div>
            <div className="text-[11px] font-semibold text-slate-700 mb-1.5">Start Trigger</div>
            <div className="grid grid-cols-3 gap-1">
              {ORDER_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => patchAnim({ orderMode: m.id })}
                  className={`min-h-[38px] px-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${
                    anim.orderMode === m.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">
              {ORDER_MODES.find((m) => m.id === anim.orderMode)?.hint}
            </p>
          </div>
        </div>
      )}

      {/* Continuous Loop Emphasis */}
      <div>
        <div className="text-xs font-semibold text-slate-700 mb-1.5">Loop Emphasis (While on Slide)</div>
        <div className="grid grid-cols-3 gap-1.5">
          {EMPHASIS_ANIMATION_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => patchAnim({ emphasis: opt.id as LayerEmphasisKind })}
              className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-semibold whitespace-nowrap ${
                anim.emphasis === opt.id
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Exit Effect */}
      <div>
        <div className="text-xs font-semibold text-slate-700 mb-1.5">Exit Effect</div>
        <div className="grid grid-cols-3 gap-1.5">
          {EXIT_ANIMATION_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => patchAnim({ exit: opt.id as LayerExitKind })}
              className={`min-h-[36px] px-2 rounded-xl border text-[11px] font-medium whitespace-nowrap ${
                (anim.exit ?? 'none') === opt.id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {onApplyToAllOnSlide && (
        <button
          type="button"
          onClick={() => onApplyToAllOnSlide(anim)}
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5"
        >
          <CopyCheck className="w-4 h-4 text-blue-600" />
          Apply animation to all elements on slide
        </button>
      )}
    </div>
  );
};

interface PagePresentationControlsProps {
  activePageIndex: number;
  totalPages: number;
  presetId?: PageAnimationPresetId;
  transition?: PageTransitionSpec;
  durationSec?: number;
  notes?: string;
  onApplyCombinationPreset: (
    presetId: PageAnimationPresetId,
    applyToAllPages: boolean,
    pairRecommendedTransition: boolean
  ) => void;
  onUpdateTransition: (transition: PageTransitionSpec, applyToAllPages?: boolean) => void;
  onUpdateDuration: (sec: number, applyToAllPages?: boolean) => void;
  onUpdateNotes: (notes: string) => void;
  onPreviewSlide: () => void;
  onStartPresentation: () => void;
}

export const PagePresentationControls: React.FC<PagePresentationControlsProps> = ({
  activePageIndex,
  totalPages,
  presetId = 'none',
  transition,
  durationSec = 5,
  notes = '',
  onApplyCombinationPreset,
  onUpdateTransition,
  onUpdateDuration,
  onUpdateNotes,
  onPreviewSlide,
  onStartPresentation,
}) => {
  const [section, setSection] = useState<'presets' | 'transition' | 'timing'>('presets');
  const [pairTransition, setPairTransition] = useState<boolean>(true);
  const tr = normalizePageTransition(transition);
  const activeTrMeta = PAGE_TRANSITION_PRESETS.find((p) => p.id === tr.kind);

  return (
    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Presentation &amp; Motion</span>
          </div>
          <div className="text-[10px] text-slate-500">
            Slide {activePageIndex + 1} of {totalPages}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPreviewSlide}
            className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 flex items-center gap-1 whitespace-nowrap"
          >
            <Play className="w-3 h-3 text-blue-600 fill-current" />
            Preview
          </button>
          <button
            type="button"
            onClick={onStartPresentation}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Presentation className="w-3.5 h-3.5" />
            Present
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70">
        <button
          type="button"
          onClick={() => setSection('presets')}
          className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
            section === 'presets' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Wand2 className="w-3 h-3" />
          Presets
        </button>
        <button
          type="button"
          onClick={() => setSection('transition')}
          className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
            section === 'transition' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Film className="w-3 h-3" />
          Transition
        </button>
        <button
          type="button"
          onClick={() => setSection('timing')}
          className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
            section === 'timing' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Clock className="w-3 h-3" />
          Timing
        </button>
      </div>

      {section === 'presets' && (
        <div className="space-y-2.5">
          <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-slate-200 cursor-pointer">
            <span className="text-[11px] font-medium text-slate-700">
              Pair matching slide transition
            </span>
            <input
              type="checkbox"
              checked={pairTransition}
              onChange={(e) => setPairTransition(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            {PAGE_COMBINATION_PRESETS.map((p) => {
              const isSel = presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onApplyCombinationPreset(p.id, false, pairTransition)}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    isSel
                      ? 'border-blue-600 bg-blue-50/80'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <div className="flex items-center gap-1">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: p.accentHex }}
                      />
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: p.secondaryHex }}
                      />
                    </div>
                    {isSel && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-900 truncate">{p.label}</div>
                  <div className="text-[10px] text-slate-500 line-clamp-1">{p.tagline}</div>
                </button>
              );
            })}
          </div>

          {totalPages > 1 && (
            <button
              type="button"
              onClick={() => onApplyCombinationPreset(presetId, true, pairTransition)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 flex items-center justify-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Apply "{PAGE_COMBINATION_PRESETS.find((x) => x.id === presetId)?.label ?? 'Preset'}" to all {totalPages} slides
            </button>
          )}
        </div>
      )}

      {section === 'transition' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {PAGE_TRANSITION_PRESETS.map((opt) => {
              const isSel = tr.kind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateTransition({
                      ...tr,
                      kind: opt.id as PageTransitionKind,
                      durationMs: opt.defaultDurationMs,
                    })
                  }
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-center transition-colors ${
                    isSel
                      ? 'border-blue-600 bg-blue-50/80 text-blue-700'
                      : 'border-slate-200 bg-white hover:border-slate-300 text-slate-800'
                  }`}
                >
                  <div className="text-[11px] font-semibold leading-tight truncate">{opt.label}</div>
                </button>
              );
            })}
          </div>

          {activeTrMeta && (
            <p className="text-[11px] text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
              {activeTrMeta.description}
            </p>
          )}

          {tr.kind !== 'none' && (
            <div className="space-y-2.5 bg-white p-2.5 rounded-xl border border-slate-200">
              {activeTrMeta?.supportsDirection && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-700 mb-1">Direction</div>
                  <div className="grid grid-cols-4 gap-1">
                    {DIRECTION_OPTIONS.map((d) => {
                      const Icon = d.icon;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onUpdateTransition({ ...tr, direction: d.id })}
                          className={`min-h-[34px] rounded-lg border flex items-center justify-center gap-1 text-[11px] font-semibold ${
                            tr.direction === d.id
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTrMeta?.supportsColor && (
                <div>
                  <div className="text-[11px] font-semibold text-slate-700 mb-1">Wipe Color</div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {WIPE_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => onUpdateTransition({ ...tr, color: hex })}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          (tr.color || '#2563EB').toUpperCase() === hex
                            ? 'border-blue-600 scale-110'
                            : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Wipe color ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-0.5">
                  <span>Transition Duration</span>
                  <span className="font-mono tabular-nums">{(tr.durationMs / 1000).toFixed(2)}s</span>
                </div>
                <input
                  type="range"
                  min={250}
                  max={2200}
                  step={50}
                  value={tr.durationMs}
                  onChange={(e) => onUpdateTransition({ ...tr, durationMs: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
            </div>
          )}

          {totalPages > 1 && (
            <button
              type="button"
              onClick={() => onUpdateTransition(tr, true)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800 flex items-center justify-center gap-1.5"
            >
              <CopyCheck className="w-3.5 h-3.5 text-blue-600" />
              Apply transition to all {totalPages} slides
            </button>
          )}
        </div>
      )}

      {section === 'timing' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
            <div className="flex justify-between text-xs text-slate-700">
              <span className="font-semibold">Autoplay Slide Timing</span>
              <span className="font-mono font-semibold text-blue-600 tabular-nums">{durationSec}s</span>
            </div>
            <input
              type="range"
              min={2}
              max={30}
              step={1}
              value={durationSec}
              onChange={(e) => onUpdateDuration(Number(e.target.value), false)}
              className="w-full accent-blue-600"
            />
            {totalPages > 1 && (
              <button
                type="button"
                onClick={() => onUpdateDuration(durationSec, true)}
                className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
              >
                Apply {durationSec}s timing to all slides
              </button>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Speaker Notes (Presenter View)
            </label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => onUpdateNotes(e.target.value)}
              placeholder="Write talking points for this slide..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      )}
    </div>
  );
};
