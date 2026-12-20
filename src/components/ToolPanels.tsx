import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookmarkPlus,
  CheckSquare,
  Copy,
  Eye,
  EyeOff,
  Group,
  LineChart,
  Loader2,
  Lock,
  Paintbrush,
  Pencil,
  PieChart,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Shuffle,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Type,
  Ungroup,
  Unlock,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  BUNDLED_OPEN_SOURCE_FONTS,
  FONT_GROUP_CATEGORIES,
  FontGroupCategory,
  cleanFontNameFromFile,
  ensureOpenSourceFontBatchLoaded,
  fileToDataUrl,
} from '../data/fonts';
import {
  AssetAttributionInfo,
  getBadgeColorClasses,
  getBuiltinStudioToolAttribution,
  getCustomFontAttribution,
  getOfflineVectorAttribution,
  getOnlineAssetAttribution,
  getOpenSourceFontAttribution,
  resolveLicenseRules,
} from '../data/attributions';
import { AttributionModal } from './AttributionModal';
import { DEFAULT_SWATCHES, paintFillToCss } from '../data/palettes';
import { CANVAS_SIZE_PRESETS } from '../data/templates';
import {
  OFFLINE_VECTOR_ASSETS,
  OFFLINE_VECTOR_CATEGORIES,
  OfflineVectorAsset,
  loadExtendedOfflineAssets,
} from '../data/vectors';
import { BUILTIN_BRUSH_CONFIGS, renderBrushStroke } from '../engine/canvasRenderer';
import { CLIPART_ANIMATION_OPTIONS } from '../engine/clipartAnim';
import { FRAME_PRESETS, FramePresetDefinition } from '../engine/framesData';
import {
  PROCEDURAL_TEXTURE_STYLES,
  ProceduralTextureStyle,
  generateProceduralTextureSvg,
} from '../engine/proceduralTextures';
import { CURATED_STUDIO_STYLES, StudioStylePreset } from '../engine/stylesEngine';
import { svgMarkupToDataUrl } from '../engine/svgUtils';
import {
  fetchOnlineAssetPayload,
  searchIconifyAssets,
  searchOpenverseAssets,
  searchWikimediaAssets,
} from '../services/onlineAssets';
import {
  BLEND_MODES,
  BlendMode,
  BrushKind,
  BrushTipShape,
  ChartKind,
  ClipartAnimationKind,
  ClipartAnimationSpec,
  CustomBrushConfig,
  CustomBrushPreset,
  CustomFontRecord,
  DesignDocument,
  DesignPage,
  GradientSpec,
  LayerItem,
  OnlineAssetResult,
  PageAnimationPresetId,
  PageTransitionSpec,
  PaintFill,
  SavedPalette,
  ShapeKind,
  TemplatePreset,
} from '../types/studio';
import { PagePresentationControls } from './AnimationPickerPanel';
import { DrawToolSettings } from './CanvasViewport';
import { ColorGradientPicker } from './ColorGradientPicker';
import { useOnlineStatus } from './PWAControls';
import { ColorPickerButton } from './StudioColorPickerModal';
import { TemplatePreview } from './TemplatePreview';
import { useBackHandler } from '../utils/backStack';
import { colorsEqual } from '../utils/color';
import {
  ASSET_FILE_ACCEPT,
  pickAssetsNative,
  shouldUseNativeAssetPicker,
} from '../utils/pickAssets';

/* ---------------- TEMPLATES PANEL ---------------- */
interface TemplatesPanelProps {
  customTemplates: TemplatePreset[];
  onApplyTemplate: (tpl: TemplatePreset) => void;
  onSaveAsTemplate: () => void;
  onEditCustomTemplate?: (tpl: TemplatePreset) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onApplyStyle?: (style: StudioStylePreset, shuffleSeed: number, applyFonts: boolean) => void;
}

export const TemplatesPanel: React.FC<TemplatesPanelProps> = ({
  customTemplates,
  onApplyTemplate,
  onSaveAsTemplate,
  onEditCustomTemplate,
  onDeleteCustomTemplate,
  onApplyStyle,
}) => {
  const [cat, setCat] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickStyleIdx, setQuickStyleIdx] = useState(0);
  const [quickSeed, setQuickSeed] = useState(0);
  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const pressOpenedRef = useRef<boolean>(false);
  const suppressClickRef = useRef<boolean>(false);

  const hasActivism = customTemplates.some((t) => Boolean(t.isActivism));
  const cats = useMemo(
    () => [
      'All',
      ...(hasActivism ? ['Activism'] : []),
      'Social',
      'Stories',
      'Thumbnails',
      'Posters',
      'Slides',
      'Cards',
    ],
    [hasActivism]
  );

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const triggerEdit = (tpl: TemplatePreset) => {
    if (!onEditCustomTemplate) return;
    if (pressOpenedRef.current) return;
    pressOpenedRef.current = true;
    suppressClickRef.current = true;
    clearLongPress();
    try {
      navigator.vibrate?.(18);
    } catch {
      // ignore vibration errors
    }
    onEditCustomTemplate(tpl);
  };

  const categoryFiltered =
    cat === 'All'
      ? customTemplates
      : cat === 'Activism'
      ? customTemplates.filter((t) => Boolean(t.isActivism))
      : customTemplates.filter((t) => t.category === cat);
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? categoryFiltered.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description?.toLowerCase().includes(q) ?? false) ||
          t.category.toLowerCase().includes(q) ||
          t.styleTags?.some((tag) => tag.toLowerCase().includes(q))
      )
    : categoryFiltered;

  return (
    <div className="space-y-3">
      {onApplyStyle && (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700">1-Tap Style Shuffle</span>
            <button
              type="button"
              onClick={() => {
                const nextSeed = quickSeed + 1;
                setQuickSeed(nextSeed);
                onApplyStyle(CURATED_STUDIO_STYLES[quickStyleIdx], nextSeed, true);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <Shuffle className="w-3 h-3" />
              Shuffle Look
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CURATED_STUDIO_STYLES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setQuickStyleIdx(idx);
                  setQuickSeed(0);
                  onApplyStyle(st, 0, true);
                }}
                className={`px-2 py-1.5 rounded-lg border flex items-center gap-1.5 shrink-0 ${
                  quickStyleIdx === idx ? 'border-blue-600 bg-white' : 'border-slate-200 bg-white/80'
                }`}
                title={st.name}
              >
                <span className="flex -space-x-1">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-300"
                    style={{ backgroundColor: st.background }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white"
                    style={{ backgroundColor: st.accents[0] }}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white"
                    style={{ backgroundColor: st.accents[1] }}
                  />
                </span>
                <span className="text-[10px] font-medium text-slate-700 whitespace-nowrap">
                  {st.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 tabular-nums">
          Saved Templates ({filtered.length})
        </span>
        <button
          type="button"
          onClick={onSaveAsTemplate}
          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
        >
          <BookmarkPlus className="w-3.5 h-3.5 text-blue-600" />
          Save Current
        </button>
      </div>

      {customTemplates.length > 0 && (
        <>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search saved templates..."
              className="w-full h-9 pl-8 pr-8 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none text-xs text-slate-800 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear template search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {cats.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  cat === c
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-7 text-center space-y-1.5">
          <p className="text-xs font-medium text-slate-700">
            {customTemplates.length === 0
              ? 'No saved templates yet'
              : 'No saved templates match this filter.'}
          </p>
          {customTemplates.length === 0 && (
            <p className="text-[11px] text-slate-500">
              Tap Save Current above to turn your own design into a reusable template.
            </p>
          )}
        </div>
      ) : (
        <div className="columns-2 gap-2.5">
          {filtered.map((tpl) => (
            <div
              key={tpl.id}
              className="break-inside-avoid mb-2.5 group rounded-xl border border-slate-200 hover:border-blue-600 bg-white overflow-hidden transition-colors"
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  if (!onEditCustomTemplate || e.button !== 0) return;
                  pressOpenedRef.current = false;
                  suppressClickRef.current = false;
                  pressStartRef.current = { x: e.clientX, y: e.clientY };
                  if (longPressTimerRef.current !== null) {
                    window.clearTimeout(longPressTimerRef.current);
                  }
                  longPressTimerRef.current = window.setTimeout(() => {
                    triggerEdit(tpl);
                  }, 420);
                }}
                onPointerMove={(e) => {
                  if (!pressStartRef.current) return;
                  const dx = e.clientX - pressStartRef.current.x;
                  const dy = e.clientY - pressStartRef.current.y;
                  if (Math.hypot(dx, dy) > 8) {
                    clearLongPress();
                  }
                }}
                onPointerUp={clearLongPress}
                onPointerCancel={clearLongPress}
                onPointerLeave={clearLongPress}
                onContextMenu={(e) => {
                  if (!onEditCustomTemplate) return;
                  e.preventDefault();
                  triggerEdit(tpl);
                }}
                onClick={(e) => {
                  if (suppressClickRef.current) {
                    e.preventDefault();
                    e.stopPropagation();
                    suppressClickRef.current = false;
                    return;
                  }
                  onApplyTemplate(tpl);
                }}
                className="w-full text-left block focus:outline-none select-none"
                title={`${tpl.title} (${tpl.width}×${tpl.height}) — Hold to edit info`}
              >
                <div className="w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                  <TemplatePreview
                    template={tpl}
                    maxDim={260}
                    className="group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="px-2 py-1.5">
                  <div className="text-[11px] font-semibold text-slate-900 truncate">
                    {tpl.title}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate mt-0.5">
                    {tpl.category} · {tpl.width}×{tpl.height}
                  </div>
                  {tpl.description && (
                    <p className="text-[10px] text-slate-600 line-clamp-2 mt-1 leading-snug">
                      {tpl.description}
                    </p>
                  )}
                  {tpl.styleTags && tpl.styleTags.length > 0 && (
                    <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                      {tpl.styleTags.join(' · ')}
                    </div>
                  )}
                </div>
              </button>
              {tpl.isCustom && (
                <div className="px-2 pb-1.5 flex items-center justify-end gap-0.5">
                  {onEditCustomTemplate && (
                    <button
                      type="button"
                      onClick={() => onEditCustomTemplate(tpl)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                      aria-label={`Edit saved template ${tpl.title}`}
                      title="Edit name, description & tags"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteCustomTemplate(tpl.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50"
                    aria-label={`Delete saved template ${tpl.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------------- TEXT PANEL ---------------- */
interface TextPanelProps {
  customFonts: CustomFontRecord[];
  onAddText: (preset: 'heading' | 'subheading' | 'body' | 'curved', fontFamily?: string) => void;
  onUploadFont: (record: CustomFontRecord) => void;
  onDeleteCustomFont: (id: string) => void;
  selectedTextFont: string | null;
  onApplyFontToSelected: (family: string) => void;
}

export const TextPanel: React.FC<TextPanelProps> = ({
  customFonts,
  onAddText,
  onUploadFont,
  onDeleteCustomFont,
  selectedTextFont,
  onApplyFontToSelected,
}) => {
  const fontInputRef = useRef<HTMLInputElement | null>(null);
  const [fontCategory, setFontCategory] = useState<'All' | FontGroupCategory>('All');
  const [fontSearch, setFontSearch] = useState('');
  const [fontLimit, setFontLimit] = useState(48);
  const [, setFontRenderTick] = useState(0);
  const [fontAttribution, setFontAttribution] = useState<AssetAttributionInfo | null>(null);

  const handleFontFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    for (const file of Array.from(files)) {
      const dataUrl = await fileToDataUrl(file);
      const ext = file.name.split('.').pop()?.toLowerCase() || 'ttf';
      const family = cleanFontNameFromFile(file.name);
      onUploadFont({
        id: `font-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        family,
        fileName: file.name,
        format: ext,
        dataUrl,
        addedAt: Date.now(),
      });
    }
    e.target.value = '';
  };

  const trimmedQuery = fontSearch.trim().toLowerCase();
  const isGroupedOverview = fontCategory === 'All' && !trimmedQuery;

  const fontsFiltered = useMemo(() => {
    return BUNDLED_OPEN_SOURCE_FONTS.filter((f) => {
      const matchCat = fontCategory === 'All' || f.category === fontCategory;
      const matchQ =
        !trimmedQuery ||
        f.family.toLowerCase().includes(trimmedQuery) ||
        f.category.toLowerCase().includes(trimmedQuery) ||
        f.sample.toLowerCase().includes(trimmedQuery);
      return matchCat && matchQ;
    });
  }, [fontCategory, trimmedQuery]);

  const groupedSections = useMemo(() => {
    if (!isGroupedOverview) return [];
    return FONT_GROUP_CATEGORIES.filter((c): c is FontGroupCategory => c !== 'All').map((cat) => {
      const items = BUNDLED_OPEN_SOURCE_FONTS.filter((f) => f.category === cat);
      return {
        category: cat,
        total: items.length,
        preview: items.slice(0, 4),
      };
    });
  }, [isGroupedOverview]);

  const visibleFlatFonts = useMemo(
    () => (isGroupedOverview ? [] : fontsFiltered.slice(0, fontLimit)),
    [isGroupedOverview, fontsFiltered, fontLimit]
  );

  // Lazy-load any non-bundled Google Fonts currently displayed in the list/grid
  useEffect(() => {
    const familiesToLoad = isGroupedOverview
      ? groupedSections.flatMap((s) => s.preview.map((f) => f.family))
      : visibleFlatFonts.map((f) => f.family);
    if (familiesToLoad.length > 0) {
      ensureOpenSourceFontBatchLoaded(familiesToLoad, () => {
        setFontRenderTick((t) => t + 1);
      });
    }
  }, [isGroupedOverview, groupedSections, visibleFlatFonts]);

  return (
    <div className="space-y-4">
      {/* Sticky Top Font Search Bar */}
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 px-4 pt-4 pb-2.5 bg-white/95 backdrop-blur-xs border-b border-slate-100">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={fontSearch}
            onChange={(e) => {
              setFontSearch(e.target.value);
              setFontLimit(48);
            }}
            placeholder={`Search ${BUNDLED_OPEN_SOURCE_FONTS.length} fonts or style groups...`}
            aria-label="Search fonts"
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
          />
          {fontSearch.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFontSearch('');
                setFontLimit(48);
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              aria-label="Clear font search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          onClick={() => onAddText('heading')}
          className="min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-left flex items-center justify-between"
        >
          <span className="font-display text-base font-bold">Add a Heading</span>
          <Type className="w-4 h-4 opacity-80" />
        </button>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onAddText('subheading')}
            className="min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-center text-xs font-semibold text-slate-800"
          >
            Subheading
          </button>
          <button
            type="button"
            onClick={() => onAddText('body')}
            className="min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-center text-xs font-medium text-slate-700"
          >
            Body Text
          </button>
          <button
            type="button"
            onClick={() => onAddText('curved')}
            className="min-h-[42px] px-2.5 py-2 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 text-center text-xs font-semibold text-blue-700"
          >
            Circular
          </button>
        </div>
      </div>

      {/* Custom Font Upload */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-800">Custom Fonts</div>
            <div className="text-[11px] text-slate-500">Upload TTF, OTF, WOFF, or WOFF2</div>
          </div>
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            className="min-h-[38px] px-3 rounded-lg bg-slate-900 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload
          </button>
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            multiple
            onChange={handleFontFile}
            className="hidden"
          />
        </div>

        {customFonts.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {customFonts.map((cf) => {
              const cfInfo = getCustomFontAttribution(cf);
              return (
                <div
                  key={cf.id}
                  className="relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200"
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectedTextFont
                        ? onApplyFontToSelected(cf.family)
                        : onAddText('heading', cf.family)
                    }
                    className="flex-1 min-w-0 text-left truncate text-sm text-slate-900"
                    style={{ fontFamily: `"${cf.family}", sans-serif` }}
                  >
                    {cf.family}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFontAttribution(cfInfo);
                      }}
                      title={`${cfInfo.licenseName} — Click for details`}
                      className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold leading-none ${getBadgeColorClasses(
                        cfInfo.shortBadge
                      )}`}
                    >
                      {cfInfo.shortBadge}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomFont(cf.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      aria-label="Remove custom font"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Grouped Open-Source Font Library */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Font Collections ({BUNDLED_OPEN_SOURCE_FONTS.length} Fonts · 12 Groups)
          </span>
          {!isGroupedOverview && (
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              {fontsFiltered.length} found
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {FONT_GROUP_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setFontCategory(c);
                setFontLimit(48);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                fontCategory === c
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {isGroupedOverview ? (
          <div className="space-y-4 pt-1">
            {groupedSections.map((group) => (
              <div key={group.category} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    {group.category}{' '}
                    <span className="font-mono text-[10px] font-normal text-slate-400">
                      ({group.total})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFontCategory(group.category);
                      setFontLimit(48);
                    }}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
                  >
                    See all →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {group.preview.map((font) => {
                    const isSelected = selectedTextFont === font.family;
                    const attr = getOpenSourceFontAttribution(font);
                    return (
                      <div
                        key={font.family}
                        className={`relative rounded-xl border transition-colors min-w-0 ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70'
                            : 'border-slate-200 bg-white hover:border-blue-600 hover:bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            selectedTextFont
                              ? onApplyFontToSelected(font.family)
                              : onAddText('heading', font.family)
                          }
                          className="w-full px-2.5 pt-2.5 pb-2 pr-11 text-left min-w-0"
                        >
                          <div
                            className="text-sm text-slate-900 truncate leading-snug"
                            style={{ fontFamily: `"${font.family}", sans-serif` }}
                          >
                            {font.family}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {font.bundled ? 'Offline' : font.sample}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFontAttribution(attr);
                          }}
                          title={`${attr.licenseName} — Click for license details`}
                          className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md border text-[9px] font-bold leading-none transition-colors ${getBadgeColorClasses(
                            attr.shortBadge
                          )}`}
                          aria-label={`License info for ${font.family}: ${attr.shortBadge}`}
                        >
                          {attr.shortBadge}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : visibleFlatFonts.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No fonts matched "{fontSearch}".
          </p>
        ) : (
          <div className="space-y-2">
            <div className="space-y-1.5">
              {visibleFlatFonts.map((font) => {
                const isSelected = selectedTextFont === font.family;
                const attr = getOpenSourceFontAttribution(font);
                return (
                  <div
                    key={font.family}
                    className={`relative rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        selectedTextFont
                          ? onApplyFontToSelected(font.family)
                          : onAddText('heading', font.family)
                      }
                      className="w-full pl-3 pr-14 py-2.5 text-left flex items-center justify-between gap-2"
                    >
                      <span
                        className="text-base text-slate-900 truncate"
                        style={{ fontFamily: `"${font.family}", sans-serif` }}
                      >
                        {font.family}
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                        {font.bundled ? 'Offline' : font.category}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFontAttribution(attr);
                      }}
                      title={`${attr.licenseName} — Click for license details`}
                      className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md border text-[9px] font-bold leading-none transition-colors ${getBadgeColorClasses(
                        attr.shortBadge
                      )}`}
                      aria-label={`License info for ${font.family}: ${attr.shortBadge}`}
                    >
                      {attr.shortBadge}
                    </button>
                  </div>
                );
              })}
            </div>

            {fontLimit < fontsFiltered.length && (
              <button
                type="button"
                onClick={() => setFontLimit((n) => n + 60)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800"
              >
                Load More ({fontsFiltered.length - fontLimit} remaining)
              </button>
            )}
          </div>
        )}
      </div>

      <AttributionModal info={fontAttribution} onClose={() => setFontAttribution(null)} />
    </div>
  );
};

/* ---------------- ASSETS PANEL ---------------- */
interface AssetsPanelProps {
  onAddShape: (kind: ShapeKind) => void;
  onAddSvg: (svgMarkup: string, title: string, clipartAnim?: ClipartAnimationSpec) => void;
  onAddImage: (dataUrl: string, width: number, height: number, title: string) => void;
  onUploadFiles: (files: FileList | File[]) => void | Promise<void>;
  onAddFrame: (preset: FramePresetDefinition) => void;
  onAddChart: (kind: ChartKind) => void;
}

const SHAPE_OPTIONS: Array<{ kind: ShapeKind; label: string }> = [
  { kind: 'rect', label: 'Rectangle' },
  { kind: 'circle', label: 'Circle' },
  { kind: 'triangle', label: 'Triangle' },
  { kind: 'star', label: 'Star' },
  { kind: 'hexagon', label: 'Hexagon' },
  { kind: 'diamond', label: 'Diamond' },
  { kind: 'arrow', label: 'Arrow' },
  { kind: 'badge', label: 'Pill' },
  { kind: 'blob', label: 'Blob' },
  { kind: 'line', label: 'Divider' },
];

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  onAddShape,
  onAddSvg,
  onAddImage,
  onUploadFiles,
  onAddFrame,
  onAddChart,
}) => {
  const isOnline = useOnlineStatus();
  const [sourceTab, setSourceTab] = useState<'offline' | 'iconify' | 'wikimedia' | 'openverse'>('offline');
  const [query, setQuery] = useState('');
  const [wmSvgOnly, setWmSvgOnly] = useState(true);
  const [iconifyCollection, setIconifyCollection] = useState('');
  const [results, setResults] = useState<OnlineAssetResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [insertingId, setInsertingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isPickingUpload, setIsPickingUpload] = useState(false);
  const [isDragOverUpload, setIsDragOverUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleTriggerUpload = async () => {
    if (isPickingUpload) return;
    setUploadError(null);
    if (shouldUseNativeAssetPicker()) {
      setIsPickingUpload(true);
      try {
        const picked = await pickAssetsNative();
        if (picked.status === 'picked') {
          try {
            await onUploadFiles(picked.files);
          } finally {
            await picked.cleanup();
          }
          return;
        }
        if (picked.status === 'cancelled') {
          return;
        }
        if (picked.status === 'error') {
          setUploadError(picked.message);
          return;
        }
        // 'unavailable' falls through to standard file input below
      } finally {
        setIsPickingUpload(false);
      }
    }
    fileInputRef.current?.click();
  };

  // Built-in 3,450+ full multi-vector illustrations + simple vectors
  const [offlineAssets, setOfflineAssets] = useState<OfflineVectorAsset[]>(OFFLINE_VECTOR_ASSETS);
  const [loadingIllustrations, setLoadingIllustrations] = useState(false);
  const [offlineQuery, setOfflineQuery] = useState('');
  const [offlineCategory, setOfflineCategory] = useState<string>('All');
  const [offlineLimit, setOfflineLimit] = useState(48);
  const [insertClipartAnim, setInsertClipartAnim] = useState<ClipartAnimationKind>('none');
  const [assetAttribution, setAssetAttribution] = useState<AssetAttributionInfo | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingIllustrations(true);
    loadExtendedOfflineAssets()
      .then((all) => {
        if (active) setOfflineAssets(all);
      })
      .finally(() => {
        if (active) setLoadingIllustrations(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const illustrationCount = useMemo(
    () => offlineAssets.filter((item) => item.isIllustration).length,
    [offlineAssets]
  );

  const filteredOfflineAssets = useMemo(() => {
    const q = offlineQuery.trim().toLowerCase();
    return offlineAssets.filter((item) => {
      let catMatch = true;
      if (offlineCategory === 'Illustrations') {
        catMatch = Boolean(item.isIllustration || item.category === 'Illustrations');
      } else if (offlineCategory === 'Simple Icons') {
        catMatch = !item.isIllustration;
      } else if (offlineCategory !== 'All') {
        catMatch = item.category === offlineCategory;
      }

      const qMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        Boolean(item.keywords?.toLowerCase().includes(q));
      return catMatch && qMatch;
    });
  }, [offlineAssets, offlineQuery, offlineCategory]);

  const visibleOfflineAssets = filteredOfflineAssets.slice(0, offlineLimit);

  // Local QR Code Generator state
  const [qrInput, setQrInput] = useState('https://lumacanvas.app');
  const [qrDark, setQrDark] = useState('#0F172A');
  const [qrLight, setQrLight] = useState('#FFFFFF');
  const [showQrForm, setShowQrForm] = useState(false);

  // Procedural Spray Paint, Splatter, Watercolor & Brush Texture Lab
  const [showTextureLab, setShowTextureLab] = useState(false);
  const [texStyle, setTexStyle] = useState<ProceduralTextureStyle>('spray-paint');
  const [texPrimary, setTexPrimary] = useState('#EC4899');
  const [texSecondary, setTexSecondary] = useState('#06B6D4');
  const [texSeed, setTexSeed] = useState(4242);

  useBackHandler(showQrForm, () => setShowQrForm(false), 35);
  useBackHandler(showTextureLab, () => setShowTextureLab(false), 35);

  const texPreviewSvg = useMemo(
    () => generateProceduralTextureSvg(texStyle, texPrimary, texSecondary, texSeed),
    [texStyle, texPrimary, texSecondary, texSeed]
  );

  const handleInsertQr = async () => {
    const val = qrInput.trim();
    if (!val) return;
    try {
      const svg = await QRCode.toString(val, {
        type: 'svg',
        margin: 1,
        width: 240,
        color: { dark: qrDark, light: qrLight },
      });
      onAddSvg(svg, 'QR Code');
      setShowQrForm(false);
    } catch {
      setErrorMsg('Could not generate QR code');
    }
  };

  const runOnlineSearch = async (overrideQuery?: string, overrideTab?: typeof sourceTab) => {
    const tab = overrideTab ?? sourceTab;
    if (tab === 'offline' || !isOnline) return;
    setLoading(true);
    setErrorMsg(null);
    const q = overrideQuery ?? query;
    try {
      let data: OnlineAssetResult[] = [];
      if (tab === 'iconify') {
        data = await searchIconifyAssets(q || 'creative', iconifyCollection || undefined);
      } else if (tab === 'wikimedia') {
        data = await searchWikimediaAssets(q || (wmSvgOnly ? 'illustration' : 'architecture'), wmSvgOnly);
      } else if (tab === 'openverse') {
        data = await searchOpenverseAssets(q || 'minimal nature');
      }
      setResults(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sourceTab !== 'offline' && isOnline) {
      runOnlineSearch(query, sourceTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceTab, wmSvgOnly, iconifyCollection]);

  const handleInsertOnline = async (item: OnlineAssetResult) => {
    setInsertingId(item.id);
    setErrorMsg(null);
    try {
      const payload = await fetchOnlineAssetPayload(item);
      if (payload.kind === 'svg') {
        onAddSvg(
          payload.svgMarkup,
          item.title,
          insertClipartAnim !== 'none' ? { kind: insertClipartAnim, speed: 1 } : undefined
        );
      } else {
        onAddImage(payload.dataUrl, payload.width, payload.height, item.title);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not insert asset');
    } finally {
      setInsertingId(null);
    }
  };

  const trimmedOfflineQuery = offlineQuery.trim().toLowerCase();
  const filteredShapes = useMemo(
    () =>
      !trimmedOfflineQuery
        ? SHAPE_OPTIONS
        : SHAPE_OPTIONS.filter(
            (s) =>
              s.label.toLowerCase().includes(trimmedOfflineQuery) ||
              s.kind.toLowerCase().includes(trimmedOfflineQuery)
          ),
    [trimmedOfflineQuery]
  );
  const filteredFrames = useMemo(
    () =>
      !trimmedOfflineQuery
        ? FRAME_PRESETS
        : FRAME_PRESETS.filter(
            (p) =>
              p.label.toLowerCase().includes(trimmedOfflineQuery) ||
              p.kind.toLowerCase().includes(trimmedOfflineQuery) ||
              'frame collage grid photo'.includes(trimmedOfflineQuery)
          ),
    [trimmedOfflineQuery]
  );
  const showChartsSection =
    !trimmedOfflineQuery ||
    ['chart', 'charts', 'data', 'bar', 'line', 'donut', 'pie', 'graph'].some(
      (kw) => kw.includes(trimmedOfflineQuery) || trimmedOfflineQuery.includes(kw)
    );

  const activeSearchText = sourceTab === 'offline' ? offlineQuery : query;

  return (
    <div className="space-y-3">
      {/* First & primary option: Upload Your Own Asset */}
      <button
        type="button"
        onClick={handleTriggerUpload}
        disabled={isPickingUpload}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverUpload(true);
        }}
        onDragLeave={() => setIsDragOverUpload(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverUpload(false);
          if (e.dataTransfer.files?.length) {
            void onUploadFiles(e.dataTransfer.files);
          }
        }}
        className={`w-full min-h-[64px] px-3.5 py-3 rounded-2xl border-2 text-left flex items-center gap-3 transition-colors disabled:opacity-70 ${
          isDragOverUpload
            ? 'border-blue-600 bg-blue-100 text-blue-950'
            : 'border-blue-600 bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
        }`}
      >
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isDragOverUpload ? 'bg-blue-600 text-white' : 'bg-white/20 text-white'
          }`}
        >
          {isPickingUpload ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Upload className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold leading-tight truncate">
            {isPickingUpload ? 'Opening file picker...' : 'Upload Your Own Asset'}
          </div>
          <div
            className={`text-[11px] leading-snug mt-0.5 truncate ${
              isDragOverUpload ? 'text-blue-800' : 'text-blue-100'
            }`}
          >
            Images, SVGs, or videos from your device
          </div>
        </div>
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept={ASSET_FILE_ACCEPT}
        multiple
        onChange={(e) => {
          if (e.target.files?.length) {
            void onUploadFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="sr-only"
        aria-label="Upload your own image, SVG, or video asset"
      />
      {uploadError && (
        <div className="flex items-start justify-between gap-2 px-3 py-2 rounded-xl border border-red-200 bg-red-50 text-xs text-red-700">
          <span className="leading-snug">{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            aria-label="Dismiss upload error"
            className="p-0.5 rounded text-red-500 hover:bg-red-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Secondary Generators Row */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setShowTextureLab((v) => !v);
            setShowQrForm(false);
          }}
          className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
            showTextureLab
              ? 'border-pink-600 bg-pink-50 text-pink-700'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Spray Lab</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setShowQrForm((v) => !v);
            setShowTextureLab(false);
          }}
          className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
            showQrForm
              ? 'border-blue-600 bg-blue-50 text-blue-700'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">QR Code</span>
        </button>
      </div>

      {/* Sticky Library Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (sourceTab !== 'offline') {
            runOnlineSearch();
          }
        }}
        className="sticky -top-4 z-10 -mx-4 px-4 py-2 bg-white/95 backdrop-blur-xs border-b border-slate-100 flex items-center gap-1.5"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={activeSearchText}
            onChange={(e) => {
              const val = e.target.value;
              if (sourceTab === 'offline') {
                setOfflineQuery(val);
                setOfflineLimit(48);
              } else {
                setQuery(val);
              }
            }}
            placeholder={
              sourceTab === 'offline'
                ? `Search ${offlineAssets.length}+ assets, shapes, frames...`
                : `Search ${sourceTab}...`
            }
            aria-label="Search assets"
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
          />
          {activeSearchText.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (sourceTab === 'offline') {
                  setOfflineQuery('');
                  setOfflineLimit(48);
                } else {
                  setQuery('');
                }
              }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {sourceTab !== 'offline' && (
          <button
            type="submit"
            className="h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Search
          </button>
        )}
      </form>

      {showTextureLab && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              Spray Paint &amp; Texture Generator
            </span>
            <button
              type="button"
              onClick={() => setTexSeed((s) => (s * 7 + 193) % 99999)}
              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Shuffle
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {PROCEDURAL_TEXTURE_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setTexStyle(st.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                  texStyle === st.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-20 h-20 shrink-0 rounded-xl border border-slate-200 bg-white p-1.5 flex items-center justify-center">
              <img
                src={svgMarkupToDataUrl(texPreviewSvg)}
                alt=""
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <span>Main</span>
                  <ColorPickerButton
                    compact
                    title="Primary Texture Color"
                    value={texPrimary}
                    allowOpacity={false}
                    onChange={(next) => setTexPrimary(next)}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                  <span>Accent</span>
                  <ColorPickerButton
                    compact
                    title="Accent Texture Color"
                    value={texSecondary}
                    allowOpacity={false}
                    onChange={(next) => setTexSecondary(next)}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const styleLabel =
                    PROCEDURAL_TEXTURE_STYLES.find((s) => s.id === texStyle)?.label ?? 'Texture';
                  onAddSvg(texPreviewSvg, `${styleLabel} Texture`);
                }}
                className="w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Add to Canvas
              </button>
            </div>
          </div>
        </div>
      )}

      {showQrForm && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="text-xs font-semibold text-slate-800">Offline Vector QR Code</div>
          <input
            type="text"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
            placeholder="URL, Wi-Fi, or text..."
            className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
              <span>Dots</span>
              <ColorPickerButton
                compact
                title="QR Dots Color"
                value={qrDark}
                allowOpacity={false}
                onChange={(next) => setQrDark(next)}
              />
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
              <span>Back</span>
              <ColorPickerButton
                compact
                title="QR Background Color"
                value={qrLight}
                allowOpacity={false}
                onChange={(next) => setQrLight(next)}
              />
            </div>
            <button
              type="button"
              onClick={handleInsertQr}
              className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              Add QR
            </button>
          </div>
        </div>
      )}

      {/* Library Tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
        {(
          [
            { id: 'offline', label: 'Built-In' },
            { id: 'iconify', label: 'Iconify' },
            { id: 'wikimedia', label: 'Commons' },
            { id: 'openverse', label: 'Openverse' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSourceTab(t.id)}
            className={`py-1.5 text-[11px] font-semibold rounded-lg whitespace-nowrap transition-colors ${
              sourceTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {sourceTab === 'offline' ? (
        <div className="space-y-4">
          {filteredShapes.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">Vector Shapes</div>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                {filteredShapes.map((s) => (
                  <div
                    key={s.kind}
                    className="relative rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onAddShape(s.kind)}
                      className="w-full p-2 pt-3 flex flex-col items-center gap-1 text-[10px] font-medium text-slate-700"
                    >
                      <div className="w-6 h-6 flex items-center justify-center">
                        {s.kind === 'circle' && <div className="w-5 h-5 rounded-full bg-blue-600" />}
                        {s.kind === 'rect' && <div className="w-5 h-5 rounded-sm bg-blue-600" />}
                        {s.kind === 'badge' && <div className="w-6 h-3.5 rounded-full bg-blue-600" />}
                        {s.kind === 'line' && <div className="w-6 h-1 rounded-full bg-slate-800" />}
                        {s.kind !== 'circle' &&
                          s.kind !== 'rect' &&
                          s.kind !== 'badge' &&
                          s.kind !== 'line' && (
                            <div className="w-4 h-4 rotate-45 rounded-xs bg-blue-600" />
                          )}
                      </div>
                      <span className="truncate w-full text-center">{s.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAssetAttribution(getBuiltinStudioToolAttribution(s.label, 'Vector Shape'));
                      }}
                      title="CC0 Public Domain — Click for license details"
                      className={`absolute top-1 right-1 z-10 px-1 py-0.5 rounded border text-[7.5px] font-bold leading-none ${getBadgeColorClasses(
                        'CC0'
                      )}`}
                      aria-label={`License info for ${s.label}: CC0`}
                    >
                      CC0
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredFrames.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">Photo Frames &amp; Grids</span>
                <span className="text-[10px] text-slate-400">Tap cell on canvas</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {filteredFrames.map((preset) => (
                  <div
                    key={preset.kind}
                    className="relative rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onAddFrame(preset)}
                      className="w-full p-1.5 pt-3 flex flex-col items-center gap-1 text-[10px] font-medium text-slate-700"
                    >
                      <svg viewBox="0 0 40 40" className="w-8 h-8">
                        {preset.cells.map((c, idx) => {
                          const cx = 3 + c.x * 34;
                          const cy = 3 + c.y * 34;
                          const cw = Math.max(4, c.w * 34 - 2);
                          const ch = Math.max(4, c.h * 34 - 2);
                          if (c.shape === 'circle') {
                            return (
                              <circle
                                key={idx}
                                cx={cx + cw / 2}
                                cy={cy + ch / 2}
                                r={Math.min(cw, ch) / 2}
                                fill="#93C5FD"
                                stroke="#2563EB"
                                strokeWidth="1.2"
                              />
                            );
                          }
                          if (c.shape === 'arch') {
                            const r = cw / 2;
                            return (
                              <path
                                key={idx}
                                d={`M${cx} ${cy + ch} L${cx} ${cy + r} A${r} ${r} 0 0 1 ${cx + cw} ${cy + r} L${cx + cw} ${cy + ch} Z`}
                                fill="#93C5FD"
                                stroke="#2563EB"
                                strokeWidth="1.2"
                              />
                            );
                          }
                          if (c.shape === 'star') {
                            return (
                              <polygon
                                key={idx}
                                points="20,4 24.5,14.5 36,15.5 27,23 29.8,34.5 20,28.5 10.2,34.5 13,23 4,15.5 15.5,14.5"
                                fill="#93C5FD"
                                stroke="#2563EB"
                                strokeWidth="1.2"
                              />
                            );
                          }
                          return (
                            <rect
                              key={idx}
                              x={cx}
                              y={cy}
                              width={cw}
                              height={ch}
                              rx={c.shape === 'blob' ? 12 : 3}
                              fill="#93C5FD"
                              stroke="#2563EB"
                              strokeWidth="1.2"
                            />
                          );
                        })}
                      </svg>
                      <span className="truncate w-full text-center">{preset.label}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAssetAttribution(
                          getBuiltinStudioToolAttribution(preset.label, 'Photo Frame')
                        );
                      }}
                      title="CC0 Public Domain — Click for license details"
                      className={`absolute top-1 right-1 z-10 px-1 py-0.5 rounded border text-[8px] font-bold leading-none ${getBadgeColorClasses(
                        'CC0'
                      )}`}
                      aria-label={`License info for ${preset.label}: CC0`}
                    >
                      CC0
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {showChartsSection && (
            <div>
              <div className="text-xs font-semibold text-slate-700 mb-2">Editable Data Charts</div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddChart('bar')}
                  className="min-h-[44px] px-2 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                  Bar
                </button>
                <button
                  type="button"
                  onClick={() => onAddChart('line')}
                  className="min-h-[44px] px-2 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <LineChart className="w-4 h-4 text-emerald-600" />
                  Line
                </button>
                <button
                  type="button"
                  onClick={() => onAddChart('donut')}
                  className="min-h-[44px] px-2 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800"
                >
                  <PieChart className="w-4 h-4 text-amber-600" />
                  Donut
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Built-In ({illustrationCount} Illustrations · {offlineAssets.length} Total)
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {loadingIllustrations ? 'Loading…' : `${filteredOfflineAssets.length} shown`}
              </span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              {OFFLINE_VECTOR_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setOfflineCategory(c);
                    setOfflineLimit(48);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    offlineCategory === c
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Animated Cliparts motion preset selector */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-blue-600" />
                  Animated Cliparts
                </span>
                <span className="text-[10px] text-slate-500">
                  {insertClipartAnim === 'none'
                    ? 'Static insert'
                    : `Plays in Canvas & MP4`}
                </span>
              </div>
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                {CLIPART_ANIMATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInsertClipartAnim(opt.id)}
                    title={opt.desc}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      insertClipartAnim === opt.id
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-blue-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleOfflineAssets.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No offline assets matched "{offlineQuery}".
              </p>
            ) : (
              (() => {
                const isIconCategory = [
                  'Simple Icons',
                  'Badges',
                  'Abstract',
                  'Frames',
                  'Stickers',
                  'Arrows',
                  'Shapes & UI',
                ].includes(offlineCategory);
                const activeMotionLabel =
                  insertClipartAnim !== 'none'
                    ? CLIPART_ANIMATION_OPTIONS.find((o) => o.id === insertClipartAnim)?.label
                    : null;
                return (
                  <>
                    <div
                      className={
                        !isIconCategory ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-3 gap-2'
                      }
                    >
                      {visibleOfflineAssets.map((vec) => {
                        const attr = getOfflineVectorAttribution(vec);
                        return (
                          <div
                            key={vec.id}
                            className="relative rounded-xl border border-slate-200 bg-white hover:border-blue-600 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onAddSvg(
                                  vec.svgMarkup,
                                  vec.title,
                                  insertClipartAnim !== 'none'
                                    ? { kind: insertClipartAnim, speed: 1 }
                                    : undefined
                                )
                              }
                              className={`w-full flex flex-col items-center ${
                                vec.isIllustration && !isIconCategory
                                  ? 'p-2.5 pt-3.5 gap-2'
                                  : 'p-2 pt-3.5 gap-1.5'
                              }`}
                            >
                              <div
                                className={
                                  vec.isIllustration
                                    ? !isIconCategory
                                      ? 'w-full h-24 rounded-lg bg-slate-50/80 p-1.5 flex items-center justify-center'
                                      : 'w-full h-14 rounded-lg bg-slate-50/70 p-1 flex items-center justify-center'
                                    : 'w-11 h-11 flex items-center justify-center'
                                }
                              >
                                <img
                                  src={svgMarkupToDataUrl(vec.svgMarkup)}
                                  alt=""
                                  loading="lazy"
                                  className="w-full h-full object-contain pointer-events-none"
                                />
                              </div>
                              <span className="text-[10px] font-medium text-slate-600 truncate w-full text-center">
                                {vec.title}
                              </span>
                            </button>
                            {activeMotionLabel && (
                              <span className="absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-md bg-blue-600/90 text-white text-[8px] font-bold leading-none pointer-events-none">
                                Motion: {activeMotionLabel}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAssetAttribution(attr);
                              }}
                              title={`${attr.licenseName} (${attr.sourceName}) — Click for details`}
                              className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md border text-[8.5px] font-bold leading-none transition-colors shadow-2xs ${getBadgeColorClasses(
                                attr.shortBadge
                              )}`}
                              aria-label={`License info for ${vec.title}: ${attr.shortBadge}`}
                            >
                              {attr.shortBadge}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {offlineLimit < filteredOfflineAssets.length && (
                      <button
                        type="button"
                        onClick={() => setOfflineLimit((n) => n + 60)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800"
                      >
                        Load More ({filteredOfflineAssets.length - offlineLimit} remaining)
                      </button>
                    )}
                  </>
                );
              })()
            )}
          </div>
        </div>
      ) : !isOnline ? (
        <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50 text-center space-y-2">
          <WifiOff className="w-6 h-6 text-slate-400 mx-auto" />
          <div className="text-xs font-semibold text-slate-800">You are currently offline</div>
          <p className="text-[11px] text-slate-500">
            Online asset search requires an internet connection. Use Built-In vectors, QR Code, or
            Device Upload while offline.
          </p>
        </div>
      ) : (
        <div className="space-y-3">

          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {[
              'Animals',
              'Hands & Fists',
              'Hearts',
              'Spray Paint',
              'Watercolor',
              'Botanical',
              'Food',
              'Space',
              'Music',
              'Vintage',
            ].map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  setQuery(topic);
                  runOnlineSearch(topic);
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  query.toLowerCase() === topic.toLowerCase()
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {topic}
              </button>
            ))}
          </div>

          {sourceTab === 'iconify' && (
            <div className="flex gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: '', label: 'All Sets' },
                { id: 'noto', label: 'Noto Color' },
                { id: 'openmoji', label: 'OpenMoji' },
                { id: 'lucide', label: 'Lucide' },
                { id: 'tabler', label: 'Tabler' },
                { id: 'solar', label: 'Solar' },
              ].map((c) => (
                <button
                  key={c.id || 'all'}
                  type="button"
                  onClick={() => setIconifyCollection(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap ${
                    iconifyCollection === c.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {sourceTab === 'wikimedia' && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setWmSvgOnly(false)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                  !wmSvgOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Photos
              </button>
              <button
                type="button"
                onClick={() => setWmSvgOnly(true)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md ${
                  wmSvgOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                SVG Illustrations
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-xs text-slate-500">Searching {sourceTab}...</div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {results.map((item) => {
                const rules = resolveLicenseRules(item.license, item.licenseUrl);
                return (
                  <div
                    key={item.id}
                    className="relative rounded-xl border border-slate-200 bg-white hover:border-blue-600 overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      disabled={insertingId === item.id}
                      onClick={() => handleInsertOnline(item)}
                      className="w-full flex flex-col text-left disabled:opacity-60"
                    >
                      <div className="aspect-square w-full bg-slate-50 flex items-center justify-center p-2 pt-5 overflow-hidden">
                        <img
                          src={item.previewUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="p-1.5 w-full">
                        <div className="text-[10px] font-medium text-slate-800 truncate">
                          {insertingId === item.id ? 'Adding...' : item.title}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">
                          {item.author || item.source}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAssetAttribution(getOnlineAssetAttribution(item));
                      }}
                      title={`${rules.fullName} — Click for details`}
                      className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md border text-[8.5px] font-bold leading-none transition-colors shadow-2xs ${getBadgeColorClasses(
                        rules.shortBadge
                      )}`}
                      aria-label={`License info for ${item.title}: ${rules.shortBadge}`}
                    >
                      {rules.shortBadge}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <AttributionModal info={assetAttribution} onClose={() => setAssetAttribution(null)} />
    </div>
  );
};

/* ---------------- DRAW PANEL (WITH CUSTOM BRUSH CREATOR) ---------------- */
interface DrawPanelProps {
  settings: DrawToolSettings;
  customBrushes: CustomBrushPreset[];
  palettes?: SavedPalette[];
  activeBrushLayerName?: string | null;
  onChange: (next: DrawToolSettings) => void;
  onSaveCustomBrush: (preset: CustomBrushPreset) => void;
  onDeleteCustomBrush: (id: string) => void;
  onNewBrushLayer: () => void;
  onSaveToPalette?: (hex: string) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
}

const BRUSH_TYPES: Array<{ id: BrushKind; label: string }> = [
  { id: 'pen', label: 'Fineliner' },
  { id: 'marker', label: 'Marker' },
  { id: 'highlighter', label: 'Highlight' },
  { id: 'calligraphy', label: 'Calligraphy' },
  { id: 'airbrush', label: 'Airbrush' },
  { id: 'charcoal', label: 'Charcoal' },
  { id: 'neon', label: 'Neon Glow' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'eraser', label: 'Eraser' },
];

const ALL_BRUSH_TIPS: BrushTipShape[] = [
  'round',
  'chisel',
  'square',
  'airbrush',
  'bristle',
  'ribbon',
  'splatter',
  'spray',
  'charcoal',
  'glow',
  'dots',
];

const DEFAULT_CUSTOM_CONFIG: CustomBrushConfig = {
  ...BUILTIN_BRUSH_CONFIGS.pen,
};

function resolvePresetForBrush(
  kind: BrushKind,
  customConfig?: CustomBrushConfig
): CustomBrushConfig {
  if (kind === 'custom' && customConfig) {
    return { ...DEFAULT_CUSTOM_CONFIG, ...customConfig };
  }
  if (kind === 'eraser' || kind === 'custom') {
    return { ...BUILTIN_BRUSH_CONFIGS.pen };
  }
  return { ...BUILTIN_BRUSH_CONFIGS[kind] };
}

export const DrawPanel: React.FC<DrawPanelProps> = ({
  settings,
  customBrushes,
  palettes = [],
  activeBrushLayerName,
  onChange,
  onSaveCustomBrush,
  onDeleteCustomBrush,
  onNewBrushLayer,
  onSaveToPalette,
  onRemoveFromPalette,
}) => {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);
  const [brushName, setBrushName] = useState('My Custom Brush');
  const [customCfg, setCustomCfg] = useState<CustomBrushConfig>(() =>
    resolvePresetForBrush(settings.brushKind, settings.customConfig)
  );

  useBackHandler(showBuilder, () => setShowBuilder(false), 35);

  // Carry selected brush preset into personalization sliders whenever brush kind changes
  useEffect(() => {
    setCustomCfg(resolvePresetForBrush(settings.brushKind, settings.customConfig));
  }, [settings.brushKind, settings.customConfig]);

  // Live Brush Stroke Preview Strip
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    canvas.width = 280;
    canvas.height = 54;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const pts = Array.from({ length: 24 }, (_, i) => ({
      x: 20 + (i / 23) * 240,
      y: 27 + Math.sin((i / 23) * Math.PI * 2) * 11,
    }));

    renderBrushStroke(ctx, {
      id: 'preview',
      points: pts,
      color: settings.brushKind === 'eraser' ? '#94A3B8' : settings.color,
      size: Math.min(26, Math.max(4, settings.size * 0.6)),
      opacity: settings.opacity,
      brushKind: settings.brushKind,
      customConfig: settings.brushKind === 'custom' ? customCfg : undefined,
    });
  }, [settings, customCfg]);

  const applyCustomConfig = (patch: Partial<CustomBrushConfig>) => {
    const nextCfg = { ...customCfg, ...patch };
    setCustomCfg(nextCfg);
    onChange({
      ...settings,
      brushKind: 'custom',
      customConfig: nextCfg,
      active: true,
    });
  };

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange({ ...settings, active: !settings.active })}
          className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            settings.active
              ? 'bg-blue-600 text-white'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <Paintbrush className="w-4 h-4 shrink-0" />
          <span className="truncate">{settings.active ? 'Drawing On' : 'Start Drawing'}</span>
        </button>
        <button
          type="button"
          onClick={onNewBrushLayer}
          className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50/40 text-xs font-semibold text-slate-800 flex items-center gap-1 whitespace-nowrap shrink-0"
          title="Start a separate drawing layer for subsequent strokes"
        >
          <Plus className="w-3.5 h-3.5 text-blue-600" />
          New Brush Layer
        </button>
      </div>

      <div className="text-[11px] text-slate-500 flex items-center justify-between px-1">
        <span>Active Layer:</span>
        <span className="font-semibold text-slate-700 truncate max-w-[160px]">
          {activeBrushLayerName || 'Next stroke creates layer'}
        </span>
      </div>

      {/* Live Stroke Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 flex items-center justify-center">
        <canvas ref={previewRef} className="w-full h-[54px] block" />
      </div>

      {/* 10 Built-in Brushes */}
      <div className="grid grid-cols-2 gap-1.5">
        {BRUSH_TYPES.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => {
              const presetCfg = resolvePresetForBrush(b.id);
              setCustomCfg(presetCfg);
              setBrushName(`Custom ${b.label}`);
              onChange({
                ...settings,
                brushKind: b.id,
                customConfig: b.id === 'eraser' ? settings.customConfig : presetCfg,
                size: b.id === 'marker' ? Math.max(20, settings.size) : settings.size,
                active: true,
              });
            }}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-medium text-left truncate ${
              settings.brushKind === b.id
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Saved Custom Brushes */}
      {customBrushes.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600">Saved Custom Brushes</div>
          <div className="space-y-1">
            {customBrushes.map((cb) => (
              <div
                key={cb.id}
                className="flex items-center gap-1.5 p-1.5 rounded-xl border border-slate-200 bg-white"
              >
                <button
                  type="button"
                  onClick={() => {
                    const mergedCfg = { ...DEFAULT_CUSTOM_CONFIG, ...cb.config };
                    setCustomCfg(mergedCfg);
                    setBrushName(cb.name);
                    onChange({
                      active: true,
                      brushKind: 'custom',
                      color: cb.color,
                      size: cb.size,
                      opacity: cb.opacity,
                      customConfig: mergedCfg,
                    });
                  }}
                  className="flex-1 text-left px-2 py-1 text-xs font-medium text-slate-800 flex items-center gap-2 truncate"
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-slate-200"
                    style={{ backgroundColor: cb.color }}
                  />
                  <span className="truncate">{cb.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCustomBrush(cb.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600"
                  aria-label="Delete custom brush"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom Brush Personalization Builder */}
      <button
        type="button"
        onClick={() => {
          const nextOpen = !showBuilder;
          setShowBuilder(nextOpen);
          if (nextOpen) {
            const carried = resolvePresetForBrush(settings.brushKind, settings.customConfig);
            setCustomCfg(carried);
            if (settings.brushKind !== 'custom') {
              const label =
                BRUSH_TYPES.find((bt) => bt.id === settings.brushKind)?.label || 'Brush';
              setBrushName(`Custom ${label}`);
            }
            onChange({
              ...settings,
              brushKind: 'custom',
              customConfig: carried,
              active: true,
            });
          }
        }}
        className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
          showBuilder || settings.brushKind === 'custom'
            ? 'border-blue-600 bg-blue-50 text-blue-700'
            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
        }`}
      >
        <Sliders className="w-3.5 h-3.5" />
        {showBuilder ? 'Hide Personalization' : 'Personalize Selected Brush'}
      </button>

      {showBuilder && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">Brush Tip &amp; Dynamics</span>
            <span className="text-[10px] font-medium text-blue-600 capitalize">
              {customCfg.tipShape}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1">
            {ALL_BRUSH_TIPS.map((tip) => (
              <button
                key={tip}
                type="button"
                onClick={() => applyCustomConfig({ tipShape: tip })}
                className={`py-1.5 px-1 rounded-lg border text-[10px] font-medium capitalize truncate ${
                  customCfg.tipShape === tip
                    ? 'border-blue-600 bg-white text-blue-700'
                    : 'border-slate-200 text-slate-600 hover:bg-white'
                }`}
              >
                {tip}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Flow (Build-up)</span>
                <span className="font-mono tabular-nums">
                  {Math.round((customCfg.flow ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round((customCfg.flow ?? 1) * 100)}
                onChange={(e) => applyCustomConfig({ flow: Number(e.target.value) / 100 })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Spacing</span>
                <span className="font-mono tabular-nums">{customCfg.spacing.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={5}
                max={250}
                value={Math.round(customCfg.spacing * 100)}
                onChange={(e) => applyCustomConfig({ spacing: Number(e.target.value) / 100 })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Dab / Bristle Density</span>
                <span className="font-mono tabular-nums">{customCfg.density ?? 1}</span>
              </div>
              <input
                type="range"
                min={1}
                max={24}
                value={customCfg.density ?? 1}
                onChange={(e) => applyCustomConfig({ density: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Hardness</span>
                <span className="font-mono tabular-nums">{customCfg.hardness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={customCfg.hardness}
                onChange={(e) => applyCustomConfig({ hardness: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Edge Softness / Feather</span>
                <span className="font-mono tabular-nums">{customCfg.softness ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={customCfg.softness ?? 0}
                onChange={(e) => applyCustomConfig({ softness: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>End Taper</span>
                <span className="font-mono tabular-nums">{customCfg.taper ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={customCfg.taper ?? 0}
                onChange={(e) => applyCustomConfig({ taper: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Scatter Jitter</span>
                <span className="font-mono tabular-nums">{customCfg.scatter}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={customCfg.scatter}
                onChange={(e) => applyCustomConfig({ scatter: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Size Jitter</span>
                <span className="font-mono tabular-nums">{customCfg.sizeJitter ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={customCfg.sizeJitter ?? 0}
                onChange={(e) => applyCustomConfig({ sizeJitter: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Dash Gap</span>
                <span className="font-mono tabular-nums">{customCfg.dashGap}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                value={customCfg.dashGap}
                onChange={(e) => applyCustomConfig({ dashGap: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>
            {(customCfg.tipShape === 'chisel' ||
              customCfg.tipShape === 'square' ||
              customCfg.tipShape === 'ribbon' ||
              customCfg.tipShape === 'bristle') && (
              <div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Nib Angle</span>
                  <span className="font-mono tabular-nums">{customCfg.nibAngle}°</span>
                </div>
                <input
                  type="range"
                  min={-90}
                  max={90}
                  value={customCfg.nibAngle}
                  onChange={(e) => applyCustomConfig({ nibAngle: Number(e.target.value) })}
                  className="w-full accent-blue-600"
                />
              </div>
            )}
            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-[11px] font-medium text-slate-700">
                Follow Stroke Direction
              </span>
              <input
                type="checkbox"
                checked={Boolean(customCfg.followStrokeAngle)}
                onChange={(e) => applyCustomConfig({ followStrokeAngle: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={brushName}
              onChange={(e) => setBrushName(e.target.value)}
              placeholder="Brush name"
              className="flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <button
              type="button"
              onClick={() =>
                onSaveCustomBrush({
                  id: `brush-${Date.now()}`,
                  name: brushName.trim() || 'Custom Brush',
                  color: settings.color,
                  size: settings.size,
                  opacity: settings.opacity,
                  config: customCfg,
                })
              }
              className="px-3 h-9 rounded-lg bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              Save Preset
            </button>
          </div>
        </div>
      )}

      {/* Common Size & Opacity */}
      <div className="space-y-2.5">
        <div>
          <div className="flex justify-between text-xs text-slate-600 mb-0.5">
            <span>Size</span>
            <span className="font-mono tabular-nums">{settings.size}px</span>
          </div>
          <input
            type="range"
            min={2}
            max={96}
            value={settings.size}
            onChange={(e) => onChange({ ...settings, size: Number(e.target.value) })}
            className="w-full accent-blue-600"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs text-slate-600 mb-0.5">
            <span>Opacity</span>
            <span className="font-mono tabular-nums">{Math.round(settings.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={Math.round(settings.opacity * 100)}
            onChange={(e) => onChange({ ...settings, opacity: Number(e.target.value) / 100 })}
            className="w-full accent-blue-600"
          />
        </div>
      </div>

      {settings.brushKind !== 'eraser' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Brush Color</span>
            <span className="font-mono text-[11px] text-slate-500">{settings.color}</span>
          </div>
          <ColorPickerButton
            title="Custom Brush Color"
            label="Color Picker (Saturation & Opacity)"
            value={settings.color}
            allowOpacity={true}
            palettes={palettes}
            onSaveToPalette={onSaveToPalette}
            onRemoveFromPalette={onRemoveFromPalette}
            onChange={(next) => onChange({ ...settings, color: next })}
          />
          <div className="grid grid-cols-8 gap-1.5">
            {DEFAULT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onChange({ ...settings, color: hex })}
                className={`w-full aspect-square rounded-lg border transition-transform active:scale-95 ${
                  colorsEqual(settings.color, hex)
                    ? 'border-blue-600 ring-2 ring-blue-600/30'
                    : 'border-slate-200'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          {palettes
            .filter((pal) => pal.colors.length > 0)
            .map((pal) => (
              <div key={pal.id} className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500">{pal.name}</div>
                <div className="flex flex-wrap gap-1.5">
                  {pal.colors.map((hex, i) => (
                    <button
                      key={`${pal.id}-brush-${i}`}
                      type="button"
                      onClick={() => onChange({ ...settings, color: hex })}
                      className={`w-7 h-7 rounded-lg border transition-transform active:scale-95 ${
                        colorsEqual(settings.color, hex)
                          ? 'border-blue-600 ring-2 ring-blue-600/30'
                          : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`${pal.name} ${hex}`}
                    />
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

/* ---------------- LAYERS PANEL ---------------- */
interface LayersPanelProps {
  layers: LayerItem[];
  selectedLayerIds: string[];
  multiSelectMode: boolean;
  onToggleMultiSelectMode: () => void;
  onSelectLayer: (id: string, additive?: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerItem>, commit?: boolean) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onReorderLayer: (fromIdx: number, toIdx: number) => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onGroupSelected: () => void;
  onUngroupLayer: (groupId: string) => void;
  onDeleteSelected: () => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  selectedLayerIds,
  multiSelectMode,
  onToggleMultiSelectMode,
  onSelectLayer,
  onUpdateLayer,
  onMoveLayer,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onGroupSelected,
  onUngroupLayer,
  onDeleteSelected,
}) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const singleSelectedLayer =
    selectedLayerIds.length === 1
      ? layers.find((l) => l.id === selectedLayerIds[0]) ?? null
      : null;
  const reversed = [...layers].reverse();

  return (
    <div className="space-y-3">
      {/* Multi-Select & Group Bar */}
      {layers.length > 0 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleMultiSelectMode}
            className={`flex-1 min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              multiSelectMode
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {multiSelectMode ? (
              <CheckSquare className="w-3.5 h-3.5" />
            ) : (
              <Square className="w-3.5 h-3.5" />
            )}
            <span>{multiSelectMode ? `Select (${selectedLayerIds.length})` : 'Multi-Select'}</span>
          </button>

          {selectedLayerIds.length >= 2 && (
            <>
              <button
                type="button"
                onClick={onGroupSelected}
                className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Group className="w-3.5 h-3.5" />
                Group
              </button>
              <button
                type="button"
                onClick={onDeleteSelected}
                className="min-h-[38px] min-w-[38px] rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center shrink-0"
                title="Delete selected"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {singleSelectedLayer?.type === 'group' && (
            <button
              type="button"
              onClick={() => onUngroupLayer(singleSelectedLayer.id)}
              className="min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Ungroup className="w-3.5 h-3.5" />
              Ungroup
            </button>
          )}
        </div>
      )}

      {singleSelectedLayer && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 truncate">
              {singleSelectedLayer.name}
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {Math.round(singleSelectedLayer.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(singleSelectedLayer.opacity * 100)}
            onChange={(e) =>
              onUpdateLayer(singleSelectedLayer.id, { opacity: Number(e.target.value) / 100 }, true)
            }
            className="w-full accent-blue-600"
          />
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Blend Mode</label>
            <select
              value={singleSelectedLayer.blendMode}
              onChange={(e) =>
                onUpdateLayer(
                  singleSelectedLayer.id,
                  { blendMode: e.target.value as BlendMode },
                  true
                )
              }
              className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {reversed.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">
          No layers yet. Add text, shapes, or images.
        </p>
      ) : (
        <div className="space-y-1.5">
          {reversed.map((layer, revIdx) => {
            const actualIdx = layers.length - 1 - revIdx;
            const isSel = selectedLayerIds.includes(layer.id);
            return (
              <div
                key={layer.id}
                draggable
                onDragStart={() => setDragIndex(actualIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== actualIdx) {
                    onReorderLayer(dragIndex, actualIdx);
                  }
                  setDragIndex(null);
                }}
                onClick={(e) => onSelectLayer(layer.id, e.shiftKey || multiSelectMode)}
                className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                  isSel
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                {(multiSelectMode || selectedLayerIds.length > 1) && (
                  <span className="shrink-0 text-blue-600">
                    {isSel ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300" />
                    )}
                  </span>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">{layer.name}</div>
                  <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                    <span className="capitalize">
                      {layer.type === 'group' ? `Group (${layer.children.length})` : layer.type}
                    </span>
                    <span>·</span>
                    <span>
                      {BLEND_MODES.find((b) => b.value === layer.blendMode)?.label ?? 'Normal'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {layer.type === 'group' && (
                    <button
                      type="button"
                      onClick={() => onUngroupLayer(layer.id)}
                      className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-blue-600 hover:bg-blue-50"
                      title="Ungroup"
                    >
                      <Ungroup className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, 'up')}
                    disabled={actualIdx === layers.length - 1}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move forward"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayer(layer.id, 'down')}
                    disabled={actualIdx === 0}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    title="Move backward"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible }, true)}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked }, true)}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-600" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateLayer(layer.id)}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteLayer(layer.id)}
                    className="min-h-[36px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ---------------- CANVAS PANEL (WITH MULTI-PAGE MANAGER) ---------------- */
interface CanvasPanelProps {
  doc: DesignDocument;
  pages: DesignPage[];
  activePageIndex: number;
  onSwitchPage: (idx: number) => void;
  onAddPage: () => void;
  onDuplicatePage: (idx: number) => void;
  onDeletePage: (idx: number) => void;
  onMovePage?: (idx: number, dir: 'up' | 'down') => void;
  palettes: SavedPalette[];
  onSaveToPalette: (item: string | GradientSpec) => void;
  onRemoveFromPalette?: (paletteId: string, hex: string) => void;
  onUpdateDoc: (patch: Partial<DesignDocument>, commit?: boolean) => void;
  onResizeArtboard?: (width: number, height: number, smartReflow: boolean) => void;
  onApplyStyle: (style: StudioStylePreset, shuffleSeed: number, applyFonts: boolean) => void;
  onStartEyedropper: (callback: (hex: string) => void) => void;
  onApplyCombinationPreset: (
    presetId: PageAnimationPresetId,
    applyToAllPages: boolean,
    pairRecommendedTransition: boolean
  ) => void;
  onUpdatePageTransition: (transition: PageTransitionSpec, applyToAllPages?: boolean) => void;
  onUpdatePageDuration: (sec: number, applyToAllPages?: boolean) => void;
  onUpdatePageNotes: (notes: string) => void;
  onPreviewSlide: () => void;
  onStartPresentation: () => void;
}

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  doc,
  pages,
  activePageIndex,
  onSwitchPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onMovePage,
  palettes,
  onSaveToPalette,
  onRemoveFromPalette,
  onUpdateDoc,
  onResizeArtboard,
  onApplyStyle,
  onStartEyedropper,
  onApplyCombinationPreset,
  onUpdatePageTransition,
  onUpdatePageDuration,
  onUpdatePageNotes,
  onPreviewSlide,
  onStartPresentation,
}) => {
  const [selectedStyleId, setSelectedStyleId] = useState<string>(CURATED_STUDIO_STYLES[0].id);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);
  const [applyFonts, setApplyFonts] = useState<boolean>(true);
  const [smartReflow, setSmartReflow] = useState<boolean>(true);
  const [customW, setCustomW] = useState<string>(() => String(doc.width));
  const [customH, setCustomH] = useState<string>(() => String(doc.height));

  useEffect(() => {
    setCustomW(String(doc.width));
    setCustomH(String(doc.height));
  }, [doc.width, doc.height]);

  const applyArtboardResize = (targetW: number, targetH: number) => {
    const w = Math.max(120, Math.min(4096, Math.round(targetW)));
    const h = Math.max(120, Math.min(4096, Math.round(targetH)));
    if (onResizeArtboard) {
      onResizeArtboard(w, h, smartReflow);
    } else {
      onUpdateDoc({ width: w, height: h }, true);
    }
  };

  const customPaletteStyles: StudioStylePreset[] = useMemo(
    () =>
      palettes
        .filter((p) => p.colors.length >= 3)
        .map((p) => ({
          id: `pal-${p.id}`,
          name: p.name,
          displayFont: 'Plus Jakarta Sans',
          bodyFont: 'DM Sans',
          background: p.colors[0],
          ink: '#0F172A',
          accents: [
            p.colors[1] || '#2563EB',
            p.colors[2] || '#0EA5E9',
            p.colors[3] || p.colors[1] || '#10B981',
            p.colors[4] || p.colors[0],
          ],
        })),
    [palettes]
  );

  const allStyles = [...CURATED_STUDIO_STYLES, ...customPaletteStyles];
  const activeStyle = allStyles.find((s) => s.id === selectedStyleId) ?? CURATED_STUDIO_STYLES[0];

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Project Name</label>
        <input
          type="text"
          value={doc.title}
          onChange={(e) => onUpdateDoc({ title: e.target.value }, true)}
          className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:border-blue-600"
        />
      </div>

      {/* Canva Styles & 1-Tap Shuffle */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-800">Styles &amp; Shuffle</div>
            <div className="text-[11px] text-slate-500">1-tap palette + font pairing</div>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextSeed = shuffleSeed + 1;
              setShuffleSeed(nextSeed);
              onApplyStyle(activeStyle, nextSeed, applyFonts);
            }}
            className="min-h-[36px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Shuffle
          </button>
        </div>

        <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 cursor-pointer">
          <span className="text-[11px] font-medium text-slate-700">Apply paired fonts</span>
          <input
            type="checkbox"
            checked={applyFonts}
            onChange={(e) => setApplyFonts(e.target.checked)}
            className="w-4 h-4 accent-blue-600"
          />
        </label>

        <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
          {allStyles.map((st) => {
            const isSel = selectedStyleId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedStyleId(st.id);
                  setShuffleSeed(0);
                  onApplyStyle(st, 0, applyFonts);
                }}
                className={`p-2 rounded-xl border text-left transition-colors ${
                  isSel
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1 mb-1.5">
                  {[st.background, st.ink, st.accents[0], st.accents[1]].map((c, idx) => (
                    <span
                      key={idx}
                      className="w-4 h-4 rounded-full border border-slate-300/80 shrink-0"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <div className="text-[11px] font-semibold text-slate-900 truncate">{st.name}</div>
                <div className="text-[10px] text-slate-500 truncate">{st.displayFont}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Presentation Animations, Presets & Slide Transitions */}
      <PagePresentationControls
        activePageIndex={activePageIndex}
        totalPages={pages.length}
        presetId={doc.pageAnimationPresetId ?? pages[activePageIndex]?.animationPresetId ?? 'none'}
        transition={doc.activeTransition ?? pages[activePageIndex]?.transition}
        durationSec={doc.pageDurationSec ?? pages[activePageIndex]?.durationSec ?? 5}
        notes={doc.pageNotes ?? pages[activePageIndex]?.notes ?? ''}
        onApplyCombinationPreset={onApplyCombinationPreset}
        onUpdateTransition={onUpdatePageTransition}
        onUpdateDuration={onUpdatePageDuration}
        onUpdateNotes={onUpdatePageNotes}
        onPreviewSlide={onPreviewSlide}
        onStartPresentation={onStartPresentation}
      />

      {/* Multi-Page Design Carousel Manager */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">Slides / Pages ({pages.length})</span>
          <button
            type="button"
            onClick={onAddPage}
            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold flex items-center gap-1"
          >
            <Plus className="w-3 h-3" /> Add Slide
          </button>
        </div>
        <div className="space-y-1.5">
          {pages.map((pg, idx) => {
            const trKind = idx === activePageIndex ? doc.activeTransition?.kind : pg.transition?.kind;
            const durSec = idx === activePageIndex ? doc.pageDurationSec ?? 5 : pg.durationSec ?? 5;
            return (
              <div
                key={pg.id}
                className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                  idx === activePageIndex
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSwitchPage(idx)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="text-xs font-semibold text-slate-800 truncate">
                    Slide {idx + 1} · {pg.layers.length} layers
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {trKind && trKind !== 'none' ? `Transition: ${trKind} · ` : ''}
                    {durSec}s
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  {onMovePage && pages.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMovePage(idx, 'up')}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        title="Move slide earlier"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => onMovePage(idx, 'down')}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        title="Move slide later"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicatePage(idx)}
                    className="p-1 text-slate-500 hover:text-slate-900"
                    title="Duplicate slide"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {pages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeletePage(idx)}
                      className="p-1 text-slate-400 hover:text-red-600"
                      title="Delete slide"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
        <span className="text-xs font-semibold text-slate-700">Transparent Canvas</span>
        <input
          type="checkbox"
          checked={doc.transparentBackground}
          onChange={(e) => onUpdateDoc({ transparentBackground: e.target.checked }, true)}
          className="w-4 h-4 accent-blue-600"
        />
      </label>

      {!doc.transparentBackground && (
        <ColorGradientPicker
          label="Canvas Background"
          value={doc.background}
          onChange={(bg: PaintFill) => onUpdateDoc({ background: bg }, true)}
          palettes={palettes}
          onSaveToPalette={onSaveToPalette}
          onRemoveFromPalette={onRemoveFromPalette}
          onStartEyedropper={() =>
            onStartEyedropper((hex) => onUpdateDoc({ background: { type: 'solid', color: hex } }, true))
          }
        />
      )}

      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800">Resize Artboard</span>
          <span className="text-[10px] font-mono text-slate-500 tabular-nums">
            {doc.width}×{doc.height}
          </span>
        </div>

        <label className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200 cursor-pointer">
          <div>
            <div className="text-[11px] font-semibold text-slate-800">Smart reflow elements</div>
            <div className="text-[10px] text-slate-500">
              {smartReflow ? 'Adapts layout, font sizes & edges' : 'Keep elements unscaled'}
            </div>
          </div>
          <input
            type="checkbox"
            checked={smartReflow}
            onChange={(e) => setSmartReflow(e.target.checked)}
            className="w-4 h-4 accent-blue-600 shrink-0"
          />
        </label>

        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={120}
            max={4096}
            value={customW}
            onChange={(e) => setCustomW(e.target.value)}
            aria-label="Custom width"
            className="w-20 flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs text-slate-900 tabular-nums"
          />
          <span className="text-xs text-slate-400">×</span>
          <input
            type="number"
            min={120}
            max={4096}
            value={customH}
            onChange={(e) => setCustomH(e.target.value)}
            aria-label="Custom height"
            className="w-20 flex-1 min-w-0 h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs text-slate-900 tabular-nums"
          />
          <button
            type="button"
            onClick={() => {
              const nw = Number(customW) || doc.width;
              const nh = Number(customH) || doc.height;
              applyArtboardResize(nw, nh);
            }}
            className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Apply
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {CANVAS_SIZE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyArtboardResize(p.width, p.height)}
              className={`p-2 rounded-xl border text-left transition-colors ${
                doc.width === p.width && doc.height === p.height
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-900 truncate">{p.label}</div>
              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                {p.width}×{p.height}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
