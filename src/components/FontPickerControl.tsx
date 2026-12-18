import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, Sparkles, X } from 'lucide-react';
import {
  AssetAttributionInfo,
  getBadgeColorClasses,
  getCustomFontAttribution,
  getOpenSourceFontAttribution,
} from '../data/attributions';
import {
  BUNDLED_OPEN_SOURCE_FONTS,
  FONT_GROUP_CATEGORIES,
  FontGroupCategory,
  ensureOpenSourceFontBatchLoaded,
  ensureOpenSourceFontLoaded,
} from '../data/fonts';
import { CustomFontRecord } from '../types/studio';
import { useBackHandler } from '../utils/backStack';

interface FontPickerControlProps {
  value: string;
  customFonts: CustomFontRecord[];
  onChange: (family: string) => void;
  onOpenAttribution?: (info: AssetAttributionInfo) => void;
}

export const FontPickerControl: React.FC<FontPickerControlProps> = ({
  value,
  customFonts,
  onChange,
  onOpenAttribution,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | 'Custom' | FontGroupCategory>('All');
  const [limit, setLimit] = useState(60);
  const [, setRenderTick] = useState(0);

  useBackHandler(open, () => setOpen(false), 68);

  useEffect(() => {
    if (value) {
      ensureOpenSourceFontLoaded(value, () => setRenderTick((t) => t + 1));
    }
  }, [value]);

  const matchedCustom = useMemo(
    () => customFonts.find((cf) => cf.family === value),
    [customFonts, value]
  );
  const matchedOs = useMemo(
    () => BUNDLED_OPEN_SOURCE_FONTS.find((f) => f.family === value),
    [value]
  );
  const currentAttr = matchedCustom
    ? getCustomFontAttribution(matchedCustom)
    : matchedOs
    ? getOpenSourceFontAttribution(matchedOs)
    : null;
  const currentCategoryLabel = matchedCustom
    ? 'Custom'
    : matchedOs?.category ?? 'System Font';

  const trimmedQuery = query.trim().toLowerCase();

  const filteredCustomFonts = useMemo(() => {
    if (category !== 'All' && category !== 'Custom') return [];
    if (!trimmedQuery) return customFonts;
    return customFonts.filter((cf) => cf.family.toLowerCase().includes(trimmedQuery));
  }, [category, customFonts, trimmedQuery]);

  const filteredOsFonts = useMemo(() => {
    if (category === 'Custom') return [];
    return BUNDLED_OPEN_SOURCE_FONTS.filter((f) => {
      const catOk = category === 'All' || f.category === category;
      const qOk =
        !trimmedQuery ||
        f.family.toLowerCase().includes(trimmedQuery) ||
        f.category.toLowerCase().includes(trimmedQuery) ||
        f.sample.toLowerCase().includes(trimmedQuery);
      return catOk && qOk;
    });
  }, [category, trimmedQuery]);

  const isGroupedOverview = category === 'All' && !trimmedQuery;

  const groupedSections = useMemo(() => {
    if (!isGroupedOverview) return [];
    return FONT_GROUP_CATEGORIES.filter((c): c is FontGroupCategory => c !== 'All')
      .map((cat) => {
        const items = BUNDLED_OPEN_SOURCE_FONTS.filter((f) => f.category === cat);
        return {
          category: cat,
          items,
        };
      })
      .filter((s) => s.items.length > 0);
  }, [isGroupedOverview]);

  const flatFontsVisible = useMemo(
    () => (isGroupedOverview ? [] : filteredOsFonts.slice(0, limit)),
    [filteredOsFonts, isGroupedOverview, limit]
  );

  useEffect(() => {
    if (!open) return;
    const families = isGroupedOverview
      ? groupedSections.flatMap((s) => s.items.slice(0, 6).map((f) => f.family))
      : flatFontsVisible.map((f) => f.family);
    if (families.length > 0) {
      ensureOpenSourceFontBatchLoaded(families, () => setRenderTick((t) => t + 1));
    }
  }, [flatFontsVisible, groupedSections, isGroupedOverview, open]);

  const handleSelectFont = (family: string) => {
    ensureOpenSourceFontLoaded(family, () => setRenderTick((t) => t + 1));
    onChange(family);
  };

  const renderFontButton = (
    family: string,
    subtitle: string,
    attr: AssetAttributionInfo | null
  ) => {
    const active = family === value;
    return (
      <div
        key={family}
        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
          active
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectFont(family)}
          className="flex-1 min-w-0 text-left flex items-center gap-2"
        >
          <span
            className="text-sm text-slate-900 truncate block flex-1"
            style={{ fontFamily: `"${family}", sans-serif` }}
          >
            {family}
          </span>
          <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
            {subtitle}
          </span>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {attr && onOpenAttribution && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenAttribution(attr);
              }}
              title={`${attr.licenseName} — Click for details`}
              className={`px-1.5 py-0.5 rounded-md border text-[9px] font-bold leading-none ${getBadgeColorClasses(
                attr.shortBadge
              )}`}
            >
              {attr.shortBadge}
            </button>
          )}
          {active && (
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center">
              <Check className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>
    );
  };

  const categoryChips: Array<'All' | 'Custom' | FontGroupCategory> = useMemo(() => {
    const list: Array<'All' | 'Custom' | FontGroupCategory> = ['All'];
    if (customFonts.length > 0) list.push('Custom');
    for (const c of FONT_GROUP_CATEGORIES) {
      if (c !== 'All') list.push(c);
    }
    return list;
  }, [customFonts.length]);

  return (
    <>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex-1 min-w-0 min-h-[44px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <div className="min-w-0 flex-1">
            <div
              className="text-sm font-medium text-slate-900 truncate"
              style={{ fontFamily: `"${value}", sans-serif` }}
            >
              {value || 'Choose Font'}
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              {currentCategoryLabel} · Tap to search & browse by style
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
        {currentAttr && onOpenAttribution && (
          <button
            type="button"
            onClick={() => onOpenAttribution(currentAttr)}
            title={`${currentAttr.licenseName} — Click for license details`}
            className={`min-h-[44px] px-2 rounded-xl border text-[10px] font-bold shrink-0 ${getBadgeColorClasses(
              currentAttr.shortBadge
            )}`}
          >
            {currentAttr.shortBadge}
          </button>
        )}
      </div>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-55 bg-slate-900/20 flex items-end md:items-center justify-center md:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full md:max-w-lg h-[54dvh] md:h-[76dvh] bg-white rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 shadow-2xl flex flex-col overflow-hidden pb-safe"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Select Font"
            >
              {/* Header & Search */}
              <div className="px-4 pt-3 pb-2.5 border-b border-slate-200 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        Fonts ({BUNDLED_OPEN_SOURCE_FONTS.length + customFonts.length})
                      </h3>
                      <p className="text-[11px] text-slate-500 truncate">
                        Selected:{' '}
                        <span
                          className="font-semibold text-slate-800"
                          style={{ fontFamily: `"${value}", sans-serif` }}
                        >
                          {value}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Done
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setLimit(60);
                    }}
                    placeholder={`Search ${BUNDLED_OPEN_SOURCE_FONTS.length} fonts or style groups...`}
                    aria-label="Search fonts"
                    autoFocus
                    className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:border-blue-600 focus:bg-white"
                  />
                  {query.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setLimit(60);
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                      aria-label="Clear font search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Style Category Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {categoryChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setCategory(chip);
                        setLimit(60);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        category === chip
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font List */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
                {filteredCustomFonts.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                      Uploaded Custom Fonts ({filteredCustomFonts.length})
                    </div>
                    <div className="space-y-1.5">
                      {filteredCustomFonts.map((cf) =>
                        renderFontButton(
                          cf.family,
                          cf.format.toUpperCase(),
                          getCustomFontAttribution(cf)
                        )
                      )}
                    </div>
                  </div>
                )}

                {isGroupedOverview ? (
                  <div className="space-y-4">
                    {groupedSections.map((group) => (
                      <div key={group.category} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span className="text-xs font-semibold text-slate-800">
                            {group.category}{' '}
                            <span className="font-mono text-[10px] font-normal text-slate-400">
                              ({group.items.length})
                            </span>
                          </span>
                          {group.items.length > 6 && (
                            <button
                              type="button"
                              onClick={() => {
                                setCategory(group.category);
                                setLimit(120);
                              }}
                              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
                            >
                              See all ({group.items.length}) →
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {group.items.slice(0, 6).map((f) =>
                            renderFontButton(
                              f.family,
                              f.category,
                              getOpenSourceFontAttribution(f)
                            )
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {flatFontsVisible.length === 0 && filteredCustomFonts.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-500">
                        No fonts match &ldquo;{query.trim()}&rdquo; in {category}.
                      </div>
                    ) : (
                      <>
                        {flatFontsVisible.map((f) =>
                          renderFontButton(
                            f.family,
                            f.category,
                            getOpenSourceFontAttribution(f)
                          )
                        )}
                        {filteredOsFonts.length > flatFontsVisible.length && (
                          <button
                            type="button"
                            onClick={() => setLimit((l) => l + 60)}
                            className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            Show More Fonts ({filteredOsFonts.length - flatFontsVisible.length}{' '}
                            remaining)
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
