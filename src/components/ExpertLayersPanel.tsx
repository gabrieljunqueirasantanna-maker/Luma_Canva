import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  FolderPlus,
  Layers,
  Lock,
  Merge,
  Plus,
  Sliders,
  SquareDashed,
  Trash2,
  Unlock,
  Wand2,
} from 'lucide-react';
import { ADJUSTMENT_LABELS } from '../engine/expertPixelEngine';
import {
  AdjustmentKind,
  BLEND_MODES,
  BlendMode,
  ChannelVisibilityState,
  LayerItem,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';

interface ExpertLayersPanelProps {
  layers: LayerItem[];
  selectedLayerId: string | null;
  selectedLayerIds?: string[];
  multiSelectMode?: boolean;
  editingMaskLayerId: string | null;
  channelVisibility: ChannelVisibilityState;
  onSelectLayer: (id: string) => void;
  onSelectLayers?: (ids: string[], multiMode?: boolean) => void;
  onToggleMultiSelectMode?: () => void;
  onSetEditingMaskLayerId: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerItem>, commit?: boolean) => void;
  onUpdateLayers?: (updates: Array<{ id: string; patch: Partial<LayerItem> }>, commit?: boolean) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onDuplicateLayer: (id: string) => void;
  onDuplicateLayers?: (ids: string[]) => void;
  onDeleteLayer: (id: string) => void;
  onDeleteLayers?: (ids: string[]) => void;
  onAddPixelLayer: () => void;
  onAddAdjustmentLayer: (kind: AdjustmentKind, clipped: boolean) => void;
  onToggleLayerMask: (id: string) => void;
  onInvertLayerMask: (id: string) => void;
  onRemoveLayerMask: (id: string) => void;
  onRasterizeLayer: (id: string) => void;
  onRasterizeLayers?: (ids: string[]) => void;
  onMergeDownLayer: (id: string) => void;
  onMergeSelectedLayers?: (ids: string[]) => void;
  onGroupSelected?: () => void;
  onChangeChannelVisibility: (next: ChannelVisibilityState) => void;
  onClose: () => void;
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

export const ExpertLayersPanel: React.FC<ExpertLayersPanelProps> = ({
  layers,
  selectedLayerId,
  selectedLayerIds = [],
  multiSelectMode = false,
  editingMaskLayerId,
  channelVisibility,
  onSelectLayer,
  onSelectLayers,
  onToggleMultiSelectMode,
  onSetEditingMaskLayerId,
  onUpdateLayer,
  onUpdateLayers,
  onMoveLayer,
  onDuplicateLayer,
  onDuplicateLayers,
  onDeleteLayer,
  onDeleteLayers,
  onAddPixelLayer,
  onAddAdjustmentLayer,
  onToggleLayerMask,
  onInvertLayerMask,
  onRemoveLayerMask,
  onRasterizeLayer,
  onRasterizeLayers,
  onMergeDownLayer,
  onMergeSelectedLayers,
  onGroupSelected,
  onChangeChannelVisibility,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<'layers' | 'channels'>('layers');
  const [showAdjMenu, setShowAdjMenu] = useState(false);
  useBackHandler(showAdjMenu, () => setShowAdjMenu(false), 40);

  const effectiveSelectedIds =
    selectedLayerIds.length > 0 ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : [];
  const selectedIdSet = new Set(effectiveSelectedIds);
  const selectedLayers = layers.filter((l) => selectedIdSet.has(l.id));
  const singleSelectedLayer = selectedLayers.length === 1 ? selectedLayers[0] : null;
  const selectedLayer = singleSelectedLayer;
  const selectedIdx = selectedLayer ? layers.findIndex((l) => l.id === selectedLayer.id) : -1;
  const allSelected = layers.length > 0 && selectedLayers.length === layers.length;

  const rasterizableSelectedIds = layers
    .filter((l) => selectedIdSet.has(l.id) && l.type !== 'raster' && l.type !== 'adjustment')
    .map((l) => l.id);
  const mergeableSelectedIds = layers
    .filter((l) => selectedIdSet.has(l.id) && l.type !== 'adjustment')
    .map((l) => l.id);

  const reversed = [...layers].reverse();

  useEffect(() => {
    if (editingMaskLayerId && !layers.some((l) => l.id === editingMaskLayerId && l.layerMask)) {
      onSetEditingMaskLayerId(null);
    }
  }, [layers, editingMaskLayerId, onSetEditingMaskLayerId]);

  const applySelection = (ids: string[], nextMultiMode?: boolean) => {
    const unique = Array.from(new Set(ids)).filter((id) => layers.some((l) => l.id === id));
    if (onSelectLayers) {
      onSelectLayers(unique, nextMultiMode);
    } else if (unique.length > 0) {
      onSelectLayer(unique[0]);
    }
    if (unique.length !== 1) {
      onSetEditingMaskLayerId(null);
    }
  };

  const toggleIdInSelection = (id: string) => {
    const next = selectedIdSet.has(id)
      ? effectiveSelectedIds.filter((item) => item !== id)
      : [...effectiveSelectedIds, id];
    applySelection(next, next.length > 1 || multiSelectMode);
  };

  const handleSelectAllToggle = () => {
    if (layers.length === 0) return;
    if (allSelected) {
      applySelection([], false);
    } else {
      applySelection(
        layers.map((l) => l.id),
        layers.length > 1
      );
    }
  };

  const handleInvertSelection = () => {
    if (layers.length === 0) return;
    const inverted = layers.filter((l) => !selectedIdSet.has(l.id)).map((l) => l.id);
    applySelection(inverted, inverted.length > 1 || multiSelectMode);
  };

  const handleBatchUpdate = (patch: Partial<LayerItem>, commit = true) => {
    if (selectedLayers.length === 0) return;
    if (onUpdateLayers) {
      onUpdateLayers(
        selectedLayers.map((l) => ({ id: l.id, patch })),
        commit
      );
    } else {
      selectedLayers.forEach((l) => onUpdateLayer(l.id, patch, commit));
    }
  };

  const anySelectedHidden = selectedLayers.some((l) => !l.visible);
  const anySelectedUnlocked = selectedLayers.some((l) => !l.locked);
  const batchAvgOpacity =
    selectedLayers.length > 0
      ? Math.round(
          (selectedLayers.reduce((acc, l) => acc + l.opacity, 0) / selectedLayers.length) * 100
        )
      : 100;
  const batchBlendMode: BlendMode | 'mixed' =
    selectedLayers.length > 0 &&
    selectedLayers.every((l) => l.blendMode === selectedLayers[0].blendMode)
      ? selectedLayers[0].blendMode
      : 'mixed';

  const toggleSingleChannel = (key: keyof ChannelVisibilityState) => {
    const cur = channelVisibility;
    const isSolo =
      cur[key] &&
      (['r', 'g', 'b', 'a'] as const).every((k) => (k === key ? cur[k] : !cur[k]));
    if (isSolo) {
      onChangeChannelVisibility({ r: true, g: true, b: true, a: true });
    } else {
      onChangeChannelVisibility({ ...cur, [key]: !cur[key] });
    }
  };

  void onClose;

  return (
    <div className="w-full text-slate-100 flex flex-col">
      <div className="pb-2.5 border-b border-slate-700/60 flex items-center justify-between gap-2 shrink-0">
        <div className="w-full grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0B0F17] border border-slate-700/60">
          <button
            type="button"
            onClick={() => setSubTab('layers')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              subTab === 'layers' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Layers ({layers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('channels')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
              subTab === 'channels' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Channels
          </button>
        </div>
      </div>

      {subTab === 'layers' ? (
        <>
          {/* Quick Layer Creation Bar */}
          <div className="px-3 py-2 border-b border-slate-700/50 flex items-center gap-1.5 flex-wrap shrink-0 relative">
            <button
              type="button"
              onClick={onAddPixelLayer}
              className="min-h-[34px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Pixel
            </button>
            <button
              type="button"
              onClick={() => setShowAdjMenu((v) => !v)}
              className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                showAdjMenu
                  ? 'bg-slate-700 border-blue-500 text-white'
                  : 'bg-[#1A2233] border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-blue-400" />
              Adjustment
            </button>
            {selectedLayer && (
              <button
                type="button"
                onClick={() => onToggleLayerMask(selectedLayer.id)}
                className="min-h-[34px] px-2.5 rounded-lg bg-[#1A2233] border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap"
                title="Add or toggle layer mask"
              >
                <SquareDashed className="w-3.5 h-3.5 text-slate-300" />
                Mask
              </button>
            )}
            {rasterizableSelectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (rasterizableSelectedIds.length > 1 && onRasterizeLayers) {
                    onRasterizeLayers(rasterizableSelectedIds);
                  } else {
                    onRasterizeLayer(rasterizableSelectedIds[0]);
                  }
                }}
                className="min-h-[34px] px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/50 hover:bg-amber-500/25 text-xs font-semibold text-amber-200 flex items-center gap-1 whitespace-nowrap"
                title="Rasterize to editable pixel layer"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                {rasterizableSelectedIds.length > 1
                  ? `Rasterize (${rasterizableSelectedIds.length})`
                  : 'Rasterize'}
              </button>
            )}

            {showAdjMenu && (
              <div className="absolute left-3 right-3 top-11 z-30 bg-[#1A2233] border border-slate-600 rounded-xl shadow-2xl p-2 grid grid-cols-2 gap-1">
                {ADJUSTMENT_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      onAddAdjustmentLayer(kind, Boolean(selectedLayer && selectedLayer.type !== 'adjustment'));
                      setShowAdjMenu(false);
                    }}
                    className="px-2.5 py-2 rounded-lg text-left text-xs font-medium text-slate-200 hover:bg-blue-600 hover:text-white truncate"
                  >
                    {ADJUSTMENT_LABELS[kind]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Multi-Select & Select All Bar */}
          {layers.length > 0 && (
            <div className="px-3 py-1.5 border-b border-slate-700/50 bg-[#0B0F17]/75 flex items-center justify-between gap-1.5 shrink-0">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={multiSelectMode}
                  onClick={() => onToggleMultiSelectMode?.()}
                  className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition-colors ${
                    multiSelectMode
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-[#1A2233] border-slate-700 text-slate-300 hover:text-white'
                  }`}
                  title="Toggle tap-to-multi-select mode"
                >
                  <CheckSquare className="w-3 h-3" />
                  Multi
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllToggle}
                  className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    allSelected
                      ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                      : 'bg-[#1A2233] border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  {allSelected ? 'Deselect All' : 'Select All'}
                </button>
                {layers.length > 1 && (
                  <button
                    type="button"
                    onClick={handleInvertSelection}
                    className="min-h-[28px] px-2 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] font-medium text-slate-300 hover:text-white whitespace-nowrap"
                  >
                    Invert
                  </button>
                )}
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
                {selectedLayers.length}/{layers.length} sel
              </span>
            </div>
          )}

          {/* Batch Multi-Layer Compositing & Actions Bar */}
          {selectedLayers.length > 1 && (
            <div className="px-3 py-2.5 border-b border-slate-700/50 bg-blue-950/25 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-blue-200">
                  {selectedLayers.length} layers selected
                </span>
                <button
                  type="button"
                  onClick={() => applySelection([], false)}
                  className="text-[11px] font-medium text-slate-400 hover:text-white whitespace-nowrap"
                >
                  Clear
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={batchBlendMode}
                  onChange={(e) => {
                    if (e.target.value === 'mixed') return;
                    handleBatchUpdate({ blendMode: e.target.value as BlendMode }, true);
                  }}
                  aria-label="Batch blend mode"
                  className="flex-1 h-8 px-2 rounded-lg bg-[#1A2233] border border-slate-700 text-xs text-slate-100"
                >
                  {batchBlendMode === 'mixed' && (
                    <option value="mixed" disabled>
                      Mixed Blend Modes
                    </option>
                  )}
                  {BLEND_MODES.map((bm) => (
                    <option key={bm.value} value={bm.value}>
                      {bm.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 w-32">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={batchAvgOpacity}
                    onChange={(e) =>
                      handleBatchUpdate({ opacity: Number(e.target.value) / 100 }, false)
                    }
                    onPointerUp={(e) =>
                      handleBatchUpdate(
                        { opacity: Number((e.target as HTMLInputElement).value) / 100 },
                        true
                      )
                    }
                    aria-label="Batch opacity"
                    className="flex-1 accent-blue-500"
                  />
                  <span className="w-8 text-right text-[11px] font-mono tabular-nums text-slate-300">
                    {batchAvgOpacity}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleBatchUpdate({ visible: anySelectedHidden }, true)}
                  className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  {anySelectedHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {anySelectedHidden ? 'Show' : 'Hide'}
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchUpdate({ locked: anySelectedUnlocked }, true)}
                  className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                >
                  {anySelectedUnlocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  {anySelectedUnlocked ? 'Lock' : 'Unlock'}
                </button>
                {onGroupSelected && (
                  <button
                    type="button"
                    onClick={onGroupSelected}
                    className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                  >
                    <FolderPlus className="w-3 h-3 text-blue-400" />
                    Group
                  </button>
                )}
                {onMergeSelectedLayers && mergeableSelectedIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => onMergeSelectedLayers(mergeableSelectedIds)}
                    className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                    title="Flatten selected layers into one pixel layer"
                  >
                    <Merge className="w-3 h-3 text-emerald-400" />
                    Merge
                  </button>
                )}
                {onDuplicateLayers && (
                  <button
                    type="button"
                    onClick={() => onDuplicateLayers(selectedLayers.map((l) => l.id))}
                    className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-200 hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Copy className="w-3 h-3" />
                    Duplicate
                  </button>
                )}
                {onDeleteLayers && (
                  <button
                    type="button"
                    onClick={() => onDeleteLayers(selectedLayers.map((l) => l.id))}
                    className="px-2 py-1 rounded-lg bg-rose-950/60 border border-rose-700/60 text-[11px] text-rose-300 hover:bg-rose-900/70 flex items-center gap-1 whitespace-nowrap ml-auto"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Layer Compositing Controls (Single Selection) */}
          {selectedLayer && (
            <div className="px-3 py-2.5 border-b border-slate-700/50 bg-[#0B0F17]/60 space-y-2 shrink-0">
              <div className="flex items-center gap-2">
                <select
                  value={selectedLayer.blendMode}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
                  }
                  className="flex-1 h-8 px-2 rounded-lg bg-[#1A2233] border border-slate-700 text-xs text-slate-100"
                >
                  {BLEND_MODES.map((bm) => (
                    <option key={bm.value} value={bm.value}>
                      {bm.label}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 w-32">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selectedLayer.opacity * 100)}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) / 100 }, false)
                    }
                    onPointerUp={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { opacity: Number((e.target as HTMLInputElement).value) / 100 },
                        true
                      )
                    }
                    className="flex-1 accent-blue-500"
                  />
                  <span className="w-8 text-right text-[11px] font-mono tabular-nums text-slate-300">
                    {Math.round(selectedLayer.opacity * 100)}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {selectedIdx > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { clippedToPrevious: !selectedLayer.clippedToPrevious },
                        true
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                      selectedLayer.clippedToPrevious
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#1A2233] border-slate-700 text-slate-300'
                    }`}
                  >
                    <CornerDownRight className="w-3 h-3" />
                    Clipping
                  </button>
                )}

                {selectedLayer.type === 'raster' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { alphaLock: !selectedLayer.alphaLock }, true)
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                      selectedLayer.alphaLock
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#1A2233] border-slate-700 text-slate-300'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    Alpha Lock
                  </button>
                )}

                {selectedLayer.layerMask && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onSetEditingMaskLayerId(
                          editingMaskLayerId === selectedLayer.id ? null : selectedLayer.id
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap ${
                        editingMaskLayerId === selectedLayer.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-[#1A2233] border-slate-700 text-slate-300'
                      }`}
                    >
                      {editingMaskLayerId === selectedLayer.id ? 'Editing Mask' : 'Edit Mask'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInvertLayerMask(selectedLayer.id)}
                      className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-300 hover:text-white whitespace-nowrap"
                    >
                      Invert Mask
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveLayerMask(selectedLayer.id)}
                      className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-rose-300 hover:bg-rose-950/60 whitespace-nowrap"
                    >
                      Drop Mask
                    </button>
                  </>
                )}

                {selectedIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => onMergeDownLayer(selectedLayer.id)}
                    className="px-2 py-1 rounded-lg bg-[#1A2233] border border-slate-700 text-[11px] text-slate-300 hover:text-white flex items-center gap-1 whitespace-nowrap ml-auto"
                    title="Merge down into layer below"
                  >
                    <Merge className="w-3 h-3" />
                    Merge
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Layer List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {reversed.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No layers yet. Tap + Pixel above to paint.
              </div>
            ) : (
              reversed.map((layer) => {
                const isSelected = selectedIdSet.has(layer.id);
                const isSingleSelected = selectedIdSet.size === 1 && isSelected;
                const isEditingMask = editingMaskLayerId === layer.id;
                const metaLabel =
                  layer.type === 'adjustment'
                    ? `Adjustment · ${ADJUSTMENT_LABELS[layer.adjustmentKind]}`
                    : layer.type === 'raster'
                    ? `Pixel${layer.alphaLock ? ' · Alpha Lock' : ''}`
                    : layer.type;

                return (
                  <div
                    key={layer.id}
                    className={`rounded-xl border transition-colors ${
                      layer.clippedToPrevious ? 'ml-4 ' : ''
                    }${
                      isSelected
                        ? 'bg-blue-600/15 border-blue-500/80'
                        : 'bg-[#1A2233]/75 border-slate-700/50 hover:border-slate-600'
                    }`}
                  >
                    <div className="p-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isSelected}
                        aria-label={`Select ${layer.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleIdInSelection(layer.id);
                        }}
                        className="w-6 h-8 flex items-center justify-center shrink-0 rounded-md hover:bg-slate-700/50"
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                            isSelected
                              ? 'bg-blue-600 border-blue-400 text-white'
                              : 'border-slate-600 bg-[#0B0F17]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </span>
                      </button>

                      <div
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          if (multiSelectMode || e.shiftKey || e.metaKey || e.ctrlKey) {
                            toggleIdInSelection(layer.id);
                          } else {
                            applySelection([layer.id], false);
                            onSetEditingMaskLayerId(null);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (multiSelectMode) {
                              toggleIdInSelection(layer.id);
                            } else {
                              applySelection([layer.id], false);
                              onSetEditingMaskLayerId(null);
                            }
                          }
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                      >
                        {layer.clippedToPrevious && (
                          <CornerDownRight className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        )}
                        <div className="w-9 h-9 rounded-lg border border-slate-600/80 checkerboard-bg overflow-hidden shrink-0 flex items-center justify-center">
                          {(layer.type === 'raster' || layer.type === 'image') && layer.srcDataUrl ? (
                            <img
                              src={layer.srcDataUrl}
                              alt={layer.name}
                              className="w-full h-full object-contain"
                            />
                          ) : layer.type === 'adjustment' ? (
                            <Sliders className="w-4 h-4 text-blue-400" />
                          ) : (
                            <Layers className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        {layer.layerMask && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              applySelection([layer.id], false);
                              onSetEditingMaskLayerId(isEditingMask ? null : layer.id);
                            }}
                            className={`w-7 h-9 rounded-md border overflow-hidden shrink-0 ${
                              isEditingMask
                                ? 'border-emerald-400 ring-1 ring-emerald-400'
                                : 'border-slate-600'
                            }`}
                            title="Tap to paint on layer mask"
                          >
                            <img
                              src={layer.layerMask.dataUrl}
                              alt="Mask"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {layer.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate capitalize">
                            {metaLabel} · {Math.round(layer.opacity * 100)}%
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible }, true)}
                          className="min-h-[34px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700/60"
                          aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
                        >
                          {layer.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked }, true)}
                          className="min-h-[34px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-700/60"
                          aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                        >
                          {layer.locked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isSingleSelected && (
                      <div className="px-2 pb-1.5 pt-1 flex items-center justify-end gap-1 border-t border-slate-700/40">
                        {layer.type !== 'raster' && layer.type !== 'adjustment' && (
                          <button
                            type="button"
                            onClick={() => onRasterizeLayer(layer.id)}
                            className="mr-auto px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 hover:bg-amber-500/25 text-[11px] font-semibold text-amber-200 flex items-center gap-1 whitespace-nowrap"
                            title="Convert to editable pixel layer"
                          >
                            <Wand2 className="w-3 h-3 text-amber-400" />
                            Rasterize
                          </button>
                        )}
                        {(() => {
                          const stackIdx = layers.findIndex((item) => item.id === layer.id);
                          const atTop = stackIdx === -1 || stackIdx >= layers.length - 1;
                          const atBottom = stackIdx <= 0;
                          return (
                            <>
                              <button
                                type="button"
                                disabled={atTop}
                                onClick={() => onMoveLayer(layer.id, 'up')}
                                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-700/70 disabled:opacity-30 disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                                aria-label="Move layer up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={atBottom}
                                onClick={() => onMoveLayer(layer.id, 'down')}
                                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-700/70 disabled:opacity-30 disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-not-allowed"
                                aria-label="Move layer down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => onDuplicateLayer(layer.id)}
                          className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-700/70"
                          aria-label="Duplicate layer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLayer(layer.id)}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60"
                          aria-label="Delete layer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        /* RGBA Channels Inspector */
        <div className="p-3.5 space-y-2.5 overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">Composite Channels</span>
            <button
              type="button"
              onClick={() => onChangeChannelVisibility({ r: true, g: true, b: true, a: true })}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Show All RGB
            </button>
          </div>
          {(
            [
              { key: 'r', label: 'Red Channel', color: 'bg-rose-500' },
              { key: 'g', label: 'Green Channel', color: 'bg-emerald-500' },
              { key: 'b', label: 'Blue Channel', color: 'bg-blue-500' },
              { key: 'a', label: 'Alpha Transparency', color: 'bg-slate-300' },
            ] as const
          ).map((ch) => {
            const active = channelVisibility[ch.key];
            return (
              <div
                key={ch.key}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#1A2233] border-slate-600'
                    : 'bg-[#0B0F17]/60 border-slate-800 opacity-65'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`w-3.5 h-3.5 rounded-sm ${ch.color}`} />
                  <span className="text-xs font-semibold text-slate-100">{ch.label}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeChannelVisibility({
                        r: ch.key === 'r',
                        g: ch.key === 'g',
                        b: ch.key === 'b',
                        a: ch.key === 'a',
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-[#0B0F17] border border-slate-700 text-[11px] text-slate-300 hover:text-white"
                  >
                    Solo
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSingleChannel(ch.key)}
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg bg-[#0B0F17] border border-slate-700 text-slate-200"
                    aria-label={`Toggle ${ch.label}`}
                  >
                    {active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                  </button>
                </div>
              </div>
            );
          })}
          <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
            Tap Solo to inspect a single RGB channel or Alpha transparency matte in grayscale.
          </p>
        </div>
      )}
    </div>
  );
};
