import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCode2,
  Film,
  Frame,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyOffsetStaggerToSelection,
  computeSlideSchedule,
  DEFAULT_LAYER_ANIMATION,
  ELEMENT_ANIMATION_PRESETS,
  ElementAnimationCategory,
  EMPHASIS_ANIMATION_OPTIONS,
  EXIT_ANIMATION_OPTIONS,
  normalizeLayerAnimation,
  normalizePageTransition,
  PAGE_COMBINATION_PRESETS,
  PAGE_TRANSITION_PRESETS,
  StaggerOrderBy,
} from '../engine/presentationEngine';
import {
  AnimationDirection,
  AnimationOrderMode,
  DesignPage,
  LayerAnimationKind,
  LayerAnimationSpec,
  LayerEmphasisKind,
  LayerExitKind,
  LayerItem,
  PageAnimationPresetId,
  PageTransitionKind,
  PageTransitionSpec,
} from '../types/studio';
import { AnimationMotionGlyph } from './AnimationPickerPanel';

interface PresentationAnimatePanelProps {
  layers: LayerItem[];
  activePage: DesignPage;
  totalPages: number;
  selectedIds: string[];
  multiSelect: boolean;
  onToggleMultiSelect: () => void;
  onSelectIds: (ids: string[]) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onApplyLayers: (nextLayers: LayerItem[], replay?: boolean) => void;
  onApplyPreset: (
    presetId: PageAnimationPresetId,
    applyToAllPages: boolean,
    pairTransition: boolean
  ) => void;
  onUpdateTransition: (transition: PageTransitionSpec, applyToAllPages?: boolean) => void;
  onReplaySlide: () => void;
  onClose: () => void;
}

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

const ORDER_MODES: Array<{ id: AnimationOrderMode; label: string }> = [
  { id: 'with-previous', label: 'With Prev' },
  { id: 'after-previous', label: 'After Prev' },
  { id: 'on-click', label: 'On Click' },
];

const STAGGER_ORDERS: Array<{ id: StaggerOrderBy; label: string }> = [
  { id: 'reading', label: 'Top → Down' },
  { id: 'horizontal', label: 'Left → Right' },
  { id: 'selection', label: 'Selected Order' },
  { id: 'reverse', label: 'Reverse' },
];

function renderLayerTypeIcon(type: LayerItem['type']) {
  switch (type) {
    case 'text':
      return <Type className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
    case 'image':
      return <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'shape':
      return <Shapes className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'svg':
      return <FileCode2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />;
    case 'frame':
      return <Frame className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    case 'chart':
      return <BarChart3 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    default:
      return <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  }
}

export const PresentationAnimatePanel: React.FC<PresentationAnimatePanelProps> = ({
  layers,
  activePage,
  totalPages,
  selectedIds,
  multiSelect,
  onToggleMultiSelect,
  onSelectIds,
  onSelectAll,
  onClearSelection,
  onApplyLayers,
  onApplyPreset,
  onUpdateTransition,
  onReplaySlide,
  onClose,
}) => {
  const [tab, setTab] = useState<'select' | 'effects' | 'offset' | 'presets'>('effects');
  const [mobileCollapsed, setMobileCollapsed] = useState<boolean>(false);
  const [catFilter, setCatFilter] = useState<'All' | ElementAnimationCategory>('All');
  const [staggerStepMs, setStaggerStepMs] = useState<number>(180);
  const [staggerOrderBy, setStaggerOrderBy] = useState<StaggerOrderBy>('reading');
  const [chainSequential, setChainSequential] = useState<boolean>(false);
  const [pairTransition, setPairTransition] = useState<boolean>(true);
  const [applyAllPages, setApplyAllPages] = useState<boolean>(false);

  const visualLayers = useMemo(
    () => layers.filter((l) => l.visible && l.type !== 'adjustment'),
    [layers]
  );

  const schedule = useMemo(() => computeSlideSchedule(layers, false), [layers]);
  const scheduleById = useMemo(() => {
    const map = new Map<string, { startOffsetMs: number; rank: number; anim: LayerAnimationSpec }>();
    schedule.forEach((s, idx) => {
      map.set(s.layerId, { startOffsetMs: s.startOffsetMs, rank: idx + 1, anim: s.anim });
    });
    return map;
  }, [schedule]);

  const timelineMaxMs = useMemo(() => {
    let max = 1200;
    for (const s of schedule) {
      if (s.anim.enter !== 'none') {
        max = Math.max(max, s.startOffsetMs + s.anim.durationMs + 100);
      }
    }
    return max;
  }, [schedule]);

  const selectedLayers = useMemo(() => {
    const idSet = new Set(selectedIds);
    return visualLayers.filter((l) => idSet.has(l.id));
  }, [selectedIds, visualLayers]);

  const primaryLayer = selectedLayers[0] ?? null;
  const primaryAnim = useMemo(
    () => normalizeLayerAnimation(primaryLayer?.animation),
    [primaryLayer]
  );

  const activeMeta = useMemo(
    () => ELEMENT_ANIMATION_PRESETS.find((p) => p.id === primaryAnim.enter),
    [primaryAnim.enter]
  );

  const filteredEffects = useMemo(
    () =>
      catFilter === 'All'
        ? ELEMENT_ANIMATION_PRESETS
        : ELEMENT_ANIMATION_PRESETS.filter((p) => p.id === 'none' || p.category === catFilter),
    [catFilter]
  );

  const effectiveTargetIds = useMemo(() => {
    if (selectedIds.length > 0) return selectedIds;
    return visualLayers.map((l) => l.id);
  }, [selectedIds, visualLayers]);

  const handleChipClick = (layerId: string) => {
    if (multiSelect) {
      if (selectedIds.includes(layerId)) {
        onSelectIds(selectedIds.filter((id) => id !== layerId));
      } else {
        onSelectIds([...selectedIds, layerId]);
      }
    } else {
      onSelectIds([layerId]);
    }
  };

  const patchTargetAnimations = (
    updater: (prev: LayerAnimationSpec, rankInTarget: number) => LayerAnimationSpec,
    autoSelectIfEmpty = true,
    replay = true
  ) => {
    let targets = selectedIds;
    if (targets.length === 0 && autoSelectIfEmpty) {
      targets = visualLayers.map((l) => l.id);
      onSelectIds(targets);
    }
    if (targets.length === 0) return;

    const targetPos = new Map<string, number>();
    targets.forEach((id, i) => targetPos.set(id, i));

    const nextLayers = layers.map((l) => {
      const rank = targetPos.get(l.id);
      if (rank === undefined) return l;
      const prevAnim = normalizeLayerAnimation(l.animation);
      return {
        ...l,
        animation: updater(prevAnim, rank),
      };
    });
    onApplyLayers(nextLayers, replay);
  };

  const handlePickEffect = (effectId: LayerAnimationKind) => {
    const presetMeta = ELEMENT_ANIMATION_PRESETS.find((p) => p.id === effectId);
    const shouldAutoStagger = selectedIds.length === 0 && visualLayers.length > 1;
    patchTargetAnimations(
      (prev, rank) => ({
        ...prev,
        enter: effectId,
        durationMs: presetMeta?.defaultDurationMs ?? prev.durationMs,
        easing: presetMeta?.defaultEasing ?? prev.easing,
        delayMs:
          effectId === 'none'
            ? 0
            : shouldAutoStagger
            ? rank * 140
            : prev.delayMs,
        sequenceOrder: prev.sequenceOrder ?? rank,
      }),
      true,
      true
    );
  };

  const handleApplyStaggerOffset = () => {
    const ids = effectiveTargetIds;
    if (ids.length === 0) return;
    if (selectedIds.length === 0) {
      onSelectIds(ids);
    }
    const nextLayers = applyOffsetStaggerToSelection(
      layers,
      ids,
      staggerStepMs,
      staggerOrderBy,
      chainSequential
    );
    onApplyLayers(nextLayers, true);
  };

  const handleNudgeDelay = (deltaMs: number) => {
    patchTargetAnimations(
      (prev) => ({
        ...prev,
        enter: prev.enter === 'none' ? 'rise' : prev.enter,
        delayMs: Math.max(0, Math.min(5500, prev.delayMs + deltaMs)),
      }),
      true,
      true
    );
  };

  const handleMoveSequence = (layerId: string, dir: -1 | 1) => {
    // Reorder sequenceOrder across visualLayers sorted by current schedule
    const orderedIds = schedule.map((s) => s.layerId);
    const idx = orderedIds.indexOf(layerId);
    if (idx === -1) return;
    const swapWith = idx + dir;
    if (swapWith < 0 || swapWith >= orderedIds.length) return;

    const swapped = orderedIds.slice();
    const tmp = swapped[idx];
    swapped[idx] = swapped[swapWith];
    swapped[swapWith] = tmp;

    // Also swap delays cleanly if both use 'with-previous' so earlier actually plays earlier!
    const currentById = new Map<string, LayerAnimationSpec>();
    layers.forEach((l) => currentById.set(l.id, normalizeLayerAnimation(l.animation)));

    const aAnim = currentById.get(orderedIds[idx]);
    const bAnim = currentById.get(orderedIds[swapWith]);
    const swapDelayA = bAnim ? bAnim.delayMs : 0;
    const swapDelayB = aAnim ? aAnim.delayMs : 0;

    const orderMap = new Map<string, number>();
    swapped.forEach((id, i) => orderMap.set(id, i));

    const nextLayers = layers.map((l) => {
      const seq = orderMap.get(l.id);
      if (seq === undefined) return l;
      const base = normalizeLayerAnimation(l.animation);
      let nextDelay = base.delayMs;
      if (l.id === orderedIds[idx]) nextDelay = swapDelayA;
      else if (l.id === orderedIds[swapWith]) nextDelay = swapDelayB;
      return {
        ...l,
        animation: {
          ...base,
          sequenceOrder: seq,
          delayMs: nextDelay,
        },
      };
    });
    onApplyLayers(nextLayers, true);
  };

  const tr = normalizePageTransition(activePage.transition);
  const activeTrMeta = PAGE_TRANSITION_PRESETS.find((t) => t.id === tr.kind);

  const toggleChecklistItem = (layerId: string) => {
    if (selectedIds.includes(layerId)) {
      onSelectIds(selectedIds.filter((id) => id !== layerId));
    } else {
      onSelectIds([...selectedIds, layerId]);
    }
  };

  const hasTextLayers = visualLayers.some((l) => l.type === 'text');
  const hasMediaLayers = visualLayers.some((l) => l.type !== 'text');

  return (
    <aside
      className={`w-full lg:w-[350px] ${
        mobileCollapsed ? 'h-auto' : 'h-[60dvh] max-h-[640px]'
      } lg:h-auto lg:max-h-none bg-[#101622] border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col shrink-0 z-20 text-slate-100 touch-pan-y`}
    >
      {/* Studio Header */}
      <div className="px-3 py-1.5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
            <Wand2 className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              Animate Elements
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {selectedIds.length === 0
                ? 'Tap slide elements or open List'
                : selectedIds.length === visualLayers.length && visualLayers.length > 1
                ? `All ${selectedIds.length} elements selected`
                : `${selectedIds.length} selected`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMobileCollapsed((v) => !v)}
            className="lg:hidden min-h-[34px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            title={mobileCollapsed ? 'Expand animation panel' : 'Shrink panel to enlarge slide'}
            aria-label={mobileCollapsed ? 'Expand animation panel' : 'Shrink panel to enlarge slide'}
          >
            {mobileCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Panel</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Canvas</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onReplaySlide}
            className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            title="Play slide animation preview"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Play</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"
            aria-label="Close animation editor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-Select & Element Selector Bar */}
      <div className="px-3 py-1 border-b border-slate-800/80 bg-slate-950/40 space-y-1 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={onToggleMultiSelect}
              aria-pressed={multiSelect}
              className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                multiSelect
                  ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
              }`}
              title="Tap multiple elements on slide to select together (or hold Shift)"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Multi</span>
            </button>
            <button
              type="button"
              onClick={onSelectAll}
              className="min-h-[30px] px-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-200 whitespace-nowrap shrink-0"
            >
              All ({visualLayers.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('select');
                setMobileCollapsed(false);
              }}
              aria-pressed={tab === 'select' && !mobileCollapsed}
              className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                tab === 'select' && !mobileCollapsed
                  ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
              title="Open element checklist"
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="min-h-[30px] px-2 rounded-lg text-[11px] font-medium text-slate-400 hover:text-white whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() =>
                patchTargetAnimations(() => ({ ...DEFAULT_LAYER_ANIMATION }), false, true)
              }
              className="min-h-[30px] px-2 rounded-lg border border-slate-800 hover:bg-slate-800 text-[10px] font-medium text-slate-300 flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Clear animations from selected elements"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Interactive Element Chips (hidden when mobileCollapsed to maximize canvas space) */}
        {visualLayers.length > 0 && (
          <div
            className={`${
              mobileCollapsed ? 'hidden lg:flex' : 'flex'
            } items-center gap-1.5 overflow-x-auto pb-0.5`}
          >
            {visualLayers.map((layer) => {
              const isSel = selectedIds.includes(layer.id);
              const sched = scheduleById.get(layer.id);
              const enterLabel =
                ELEMENT_ANIMATION_PRESETS.find((e) => e.id === (sched?.anim.enter ?? 'none'))?.label ??
                'None';
              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => handleChipClick(layer.id)}
                  className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isSel
                      ? 'bg-blue-600/25 border-blue-500 text-white'
                      : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="font-mono text-[10px] text-blue-400 tabular-nums">
                    #{sched?.rank ?? '·'}
                  </span>
                  <span className="truncate max-w-[90px]">{layer.name}</span>
                  {sched && sched.anim.enter !== 'none' && (
                    <span className="text-[9px] text-slate-400">
                      {enterLabel} · {(sched.startOffsetMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Mode Sub-Tabs */}
      <div className={`${mobileCollapsed ? 'hidden lg:block' : 'block'} px-3 pt-1.5 pb-1 shrink-0`}>
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('select')}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
              tab === 'select' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 shrink-0" />
            <span>List</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('effects')}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
              tab === 'effects' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Effects</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('offset')}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
              tab === 'offset' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Offset</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('presets')}
            className={`min-h-[32px] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
              tab === 'presets' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5 shrink-0" />
            <span>Presets</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className={`${
          mobileCollapsed ? 'hidden lg:block' : 'block'
        } flex-1 min-h-0 overflow-y-auto touch-pan-y overscroll-contain px-3 py-2 space-y-3`}
      >
        {tab === 'select' && (
          <>
            {/* Quick Checklist Bulk Actions */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={onSelectAll}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-200 whitespace-nowrap"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={onClearSelection}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-300 whitespace-nowrap"
              >
                None
              </button>
              <button
                type="button"
                onClick={() => {
                  const selSet = new Set(selectedIds);
                  onSelectIds(visualLayers.filter((l) => !selSet.has(l.id)).map((l) => l.id));
                }}
                className="min-h-[32px] px-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-slate-300 whitespace-nowrap"
              >
                Invert
              </button>
              {hasTextLayers && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectIds(visualLayers.filter((l) => l.type === 'text').map((l) => l.id))
                  }
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-sky-300 whitespace-nowrap"
                >
                  Text
                </button>
              )}
              {hasMediaLayers && (
                <button
                  type="button"
                  onClick={() =>
                    onSelectIds(visualLayers.filter((l) => l.type !== 'text').map((l) => l.id))
                  }
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] font-semibold text-emerald-300 whitespace-nowrap"
                >
                  Media
                </button>
              )}
            </div>

            {/* Element Checklist */}
            {visualLayers.length === 0 ? (
              <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/70 text-xs text-slate-400 text-center">
                No visible elements on this slide.
              </div>
            ) : (
              <div className="space-y-1.5">
                {visualLayers.map((layer) => {
                  const checked = selectedIds.includes(layer.id);
                  const sched = scheduleById.get(layer.id);
                  const effLabel =
                    ELEMENT_ANIMATION_PRESETS.find((e) => e.id === (sched?.anim.enter ?? 'none'))
                      ?.label ?? 'None';
                  const hasAnim = Boolean(sched && sched.anim.enter !== 'none');
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleChecklistItem(layer.id)}
                      className={`w-full min-h-[46px] px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2.5 text-left transition-colors ${
                        checked
                          ? 'border-blue-500 bg-blue-600/15 text-white'
                          : 'border-slate-800 bg-slate-900/80 hover:border-slate-700 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-slate-950 border-slate-600 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        </span>
                        {renderLayerTypeIcon(layer.type)}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{layer.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {hasAnim && sched
                              ? `#${sched.rank} · ${effLabel} · +${(sched.startOffsetMs / 1000).toFixed(1)}s`
                              : `#${sched?.rank ?? '·'} · No effect yet`}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                          hasAnim
                            ? 'bg-blue-500/15 text-blue-300'
                            : 'bg-slate-950 text-slate-500'
                        }`}
                      >
                        {hasAnim ? effLabel : 'Static'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Next Step Actions */}
            {visualLayers.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTab('effects')}
                  className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Choose Effect</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('offset')}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Set Offset</span>
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'effects' && (
          <>
            {/* Category Filter */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 overflow-x-auto">
              {(['All', 'Basic', 'Motion', 'Expressive', 'Futuristic'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatFilter(c)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    catFilter === c
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* 24+ Effects Grid */}
            <div className="grid grid-cols-3 gap-1.5">
              {filteredEffects.map((opt) => {
                const isActive =
                  selectedLayers.length > 0 &&
                  selectedLayers.every((l) => normalizeLayerAnimation(l.animation).enter === opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePickEffect(opt.id)}
                    title={opt.summary}
                    className={`p-2 rounded-xl border text-center transition-colors ${
                      isActive
                        ? 'border-blue-500 bg-blue-600/20 text-white'
                        : 'border-slate-800 bg-slate-900/80 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <AnimationMotionGlyph kind={opt.id} active={isActive} />
                    <div className="text-[11px] font-semibold mt-1 truncate">{opt.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Fine Controls for Selected */}
            {selectedLayers.length > 0 && primaryAnim.enter !== 'none' && (
              <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                {activeMeta?.supportsDirection && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Direction</div>
                    <div className="grid grid-cols-4 gap-1">
                      {DIRECTION_OPTIONS.map((d) => {
                        const Icon = d.icon;
                        const active = primaryAnim.direction === d.id;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              patchTargetAnimations((p) => ({ ...p, direction: d.id }), false, true)
                            }
                            className={`min-h-[36px] rounded-lg border flex items-center justify-center gap-1 text-[11px] font-semibold ${
                              active
                                ? 'border-blue-500 bg-blue-600/25 text-white'
                                : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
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
                  <div className="flex justify-between text-xs text-slate-300 mb-0.5">
                    <span>Speed (Duration)</span>
                    <span className="font-mono tabular-nums text-blue-400">
                      {(primaryAnim.durationMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={2500}
                    step={50}
                    value={primaryAnim.durationMs}
                    onChange={(e) =>
                      patchTargetAnimations(
                        (p) => ({ ...p, durationMs: Number(e.target.value) }),
                        false,
                        true
                      )
                    }
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-0.5">
                    <span>Motion Intensity</span>
                    <span className="font-mono tabular-nums text-blue-400">
                      {primaryAnim.intensity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    step={5}
                    value={primaryAnim.intensity}
                    onChange={(e) =>
                      patchTargetAnimations(
                        (p) => ({ ...p, intensity: Number(e.target.value) }),
                        false,
                        true
                      )
                    }
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                    Loop Emphasis
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {EMPHASIS_ANIMATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchTargetAnimations(
                            (p) => ({ ...p, emphasis: opt.id as LayerEmphasisKind }),
                            false,
                            true
                          )
                        }
                        className={`min-h-[34px] px-1.5 rounded-lg border text-[10px] font-semibold whitespace-nowrap ${
                          primaryAnim.emphasis === opt.id
                            ? 'border-blue-500 bg-blue-600/25 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-300 mb-1.5">Exit Effect</div>
                  <div className="grid grid-cols-3 gap-1">
                    {EXIT_ANIMATION_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchTargetAnimations(
                            (p) => ({ ...p, exit: opt.id as LayerExitKind }),
                            false,
                            false
                          )
                        }
                        className={`min-h-[34px] px-1.5 rounded-lg border text-[10px] font-semibold whitespace-nowrap ${
                          (primaryAnim.exit ?? 'none') === opt.id
                            ? 'border-blue-500 bg-blue-600/25 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'offset' && (
          <>
            {/* Stagger / Offset Generator */}
            <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">Stagger &amp; Offset</div>
                <span className="text-[10px] text-slate-400">
                  Target: {selectedIds.length > 0 ? `${selectedIds.length} selected` : `All (${visualLayers.length})`}
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-0.5">
                  <span>Offset Between Elements</span>
                  <span className="font-mono tabular-nums text-blue-400">
                    +{(staggerStepMs / 1000).toFixed(2)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={800}
                  step={50}
                  value={staggerStepMs}
                  onChange={(e) => setStaggerStepMs(Number(e.target.value))}
                  className="w-full accent-blue-500"
                />
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-300 mb-1">Order Flow</div>
                <div className="grid grid-cols-2 gap-1">
                  {STAGGER_ORDERS.map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setStaggerOrderBy(ord.id)}
                      className={`min-h-[34px] px-2 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${
                        staggerOrderBy === ord.id
                          ? 'border-blue-500 bg-blue-600/25 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {ord.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                <span className="text-[11px] text-slate-200">
                  Wait for previous to finish (+gap)
                </span>
                <input
                  type="checkbox"
                  checked={chainSequential}
                  onChange={(e) => setChainSequential(e.target.checked)}
                  className="w-4 h-4 accent-blue-500"
                />
              </label>

              <button
                type="button"
                onClick={handleApplyStaggerOffset}
                className="w-full min-h-[40px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Clock className="w-3.5 h-3.5" />
                Apply Offset to {effectiveTargetIds.length} Element
                {effectiveTargetIds.length === 1 ? '' : 's'}
              </button>
            </div>

            {/* Fine Selected Delay & Order Controls */}
            {selectedLayers.length > 0 && (
              <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {selectedLayers.length === 1
                      ? selectedLayers[0].name
                      : `${selectedLayers.length} Selected Elements`}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleNudgeDelay(-150)}
                      className="min-h-[30px] px-2 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-[10px] font-semibold flex items-center gap-0.5 whitespace-nowrap"
                      title="Start 0.15s earlier"
                    >
                      <Minus className="w-3 h-3" />
                      0.15s
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudgeDelay(150)}
                      className="min-h-[30px] px-2 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-[10px] font-semibold flex items-center gap-0.5 whitespace-nowrap"
                      title="Start 0.15s later"
                    >
                      <Plus className="w-3 h-3" />
                      0.15s
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-0.5">
                    <span>Start Delay Offset</span>
                    <span className="font-mono tabular-nums text-blue-400">
                      {(primaryAnim.delayMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5000}
                    step={50}
                    value={primaryAnim.delayMs}
                    onChange={(e) =>
                      patchTargetAnimations(
                        (p) => ({
                          ...p,
                          enter: p.enter === 'none' ? 'rise' : p.enter,
                          delayMs: Number(e.target.value),
                        }),
                        false,
                        true
                      )
                    }
                    className="w-full accent-blue-500"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {ORDER_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        patchTargetAnimations(
                          (p) => ({
                            ...p,
                            enter: p.enter === 'none' ? 'rise' : p.enter,
                            orderMode: m.id,
                          }),
                          false,
                          true
                        )
                      }
                      className={`min-h-[34px] px-1.5 rounded-lg border text-[10px] font-semibold whitespace-nowrap ${
                        primaryAnim.orderMode === m.id
                          ? 'border-blue-500 bg-blue-600/25 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Visual Sequence Timeline */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-400">
                Slide Animation Sequence
              </div>
              {schedule.map((item, idx) => {
                const layer = layers.find((l) => l.id === item.layerId);
                if (!layer) return null;
                const isSel = selectedIds.includes(layer.id);
                const leftPct = Math.min(92, (item.startOffsetMs / timelineMaxMs) * 100);
                const widthPct = Math.max(
                  8,
                  Math.min(100 - leftPct, (item.anim.durationMs / timelineMaxMs) * 100)
                );
                const effLabel =
                  ELEMENT_ANIMATION_PRESETS.find((e) => e.id === item.anim.enter)?.label ?? 'None';
                return (
                  <div
                    key={layer.id}
                    onClick={() => handleChipClick(layer.id)}
                    className={`p-2 rounded-xl border cursor-pointer transition-colors space-y-1.5 ${
                      isSel
                        ? 'border-blue-500 bg-blue-600/15'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] font-bold text-blue-400 tabular-nums shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-100 truncate">
                          {layer.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                          {item.anim.enter === 'none'
                            ? 'Static'
                            : `${effLabel} · +${(item.startOffsetMs / 1000).toFixed(2)}s`}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSequence(layer.id, -1);
                          }}
                          className="w-6 h-6 rounded-md bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                          title="Animate earlier (before previous)"
                          aria-label="Move animation earlier"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === schedule.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveSequence(layer.id, 1);
                          }}
                          className="w-6 h-6 rounded-md bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-30 flex items-center justify-center"
                          title="Animate later (after next)"
                          aria-label="Move animation later"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Timeline Timing Bar */}
                    <div className="h-2 rounded-full bg-slate-950 overflow-hidden relative">
                      {item.anim.enter !== 'none' && (
                        <div
                          className={`absolute top-0 bottom-0 rounded-full ${
                            item.anim.orderMode === 'on-click'
                              ? 'bg-amber-400'
                              : isSel
                              ? 'bg-blue-400'
                              : 'bg-blue-600/80'
                          }`}
                          style={{
                            left: `${leftPct.toFixed(1)}%`,
                            width: `${widthPct.toFixed(1)}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'presets' && (
          <>
            <div className="space-y-2">
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
                <span className="text-[11px] font-medium text-slate-200">
                  Pair matching slide transition
                </span>
                <input
                  type="checkbox"
                  checked={pairTransition}
                  onChange={(e) => setPairTransition(e.target.checked)}
                  className="w-4 h-4 accent-blue-500"
                />
              </label>

              {totalPages > 1 && (
                <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer">
                  <span className="text-[11px] font-medium text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-400" />
                    Apply preset to all {totalPages} slides
                  </span>
                  <input
                    type="checkbox"
                    checked={applyAllPages}
                    onChange={(e) => setApplyAllPages(e.target.checked)}
                    className="w-4 h-4 accent-blue-500"
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {PAGE_COMBINATION_PRESETS.map((p) => {
                const isSel = activePage.animationPresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(p.id, applyAllPages, pairTransition);
                      onReplaySlide();
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      isSel
                        ? 'border-blue-500 bg-blue-600/20'
                        : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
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
                      {isSel && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] font-semibold text-white truncate">{p.label}</div>
                    <div className="text-[10px] text-slate-400 line-clamp-1">{p.tagline}</div>
                  </button>
                );
              })}
            </div>

            {/* Slide-to-Slide Transition Section */}
            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Film className="w-3.5 h-3.5 text-blue-400" />
                <span>Slide Transition</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PAGE_TRANSITION_PRESETS.map((opt) => {
                  const isSel = tr.kind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateTransition(
                          {
                            ...tr,
                            kind: opt.id as PageTransitionKind,
                            durationMs: opt.defaultDurationMs,
                          },
                          applyAllPages
                        )
                      }
                      className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-semibold truncate ${
                        isSel
                          ? 'border-blue-500 bg-blue-600/25 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {activeTrMeta && tr.kind !== 'none' && (
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                  {activeTrMeta.supportsDirection && (
                    <div className="grid grid-cols-4 gap-1">
                      {DIRECTION_OPTIONS.map((d) => {
                        const Icon = d.icon;
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              onUpdateTransition({ ...tr, direction: d.id }, applyAllPages)
                            }
                            className={`min-h-[34px] rounded-lg border flex items-center justify-center ${
                              tr.direction === d.id
                                ? 'border-blue-500 bg-blue-600/25 text-white'
                                : 'border-slate-800 bg-slate-950 text-slate-300'
                            }`}
                            aria-label={`Transition direction ${d.label}`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div>
                    <div className="flex justify-between text-xs text-slate-300 mb-0.5">
                      <span>Transition Speed</span>
                      <span className="font-mono tabular-nums text-blue-400">
                        {(tr.durationMs / 1000).toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={250}
                      max={2200}
                      step={50}
                      value={tr.durationMs}
                      onChange={(e) =>
                        onUpdateTransition(
                          { ...tr, durationMs: Number(e.target.value) },
                          applyAllPages
                        )
                      }
                      className="w-full accent-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
