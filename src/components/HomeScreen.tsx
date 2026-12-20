import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Copy,
  FolderOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CANVAS_SIZE_PRESETS } from '../data/templates';
import { DesignDocument, TemplatePreset } from '../types/studio';
import { PWAInstallButton } from './PWAControls';
import { DocumentPreview, TemplatePreview } from './TemplatePreview';

interface HomeScreenProps {
  projects: DesignDocument[];
  customTemplates: TemplatePreset[];
  currentDoc: DesignDocument;
  canResumeEditor: boolean;
  onResumeEditor: () => void;
  onSelectProject: (doc: DesignDocument) => void;
  onDuplicateProject: (doc: DesignDocument) => void;
  onDeleteProject: (id: string) => void;
  onCreateBlank: (width: number, height: number, title: string) => void;
  onApplyTemplate: (tpl: TemplatePreset) => void;
  onEditCustomTemplate?: (tpl: TemplatePreset) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onImportProjectJson: (doc: DesignDocument) => void;
  onOpenOnboarding?: () => void;
}

function formatRelativeTime(timestamp?: number): string {
  if (!timestamp) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Saved';
  }
}

function renderPresetAspectIcon(width: number, height: number): React.ReactNode {
  const maxBox = 24;
  const scale = maxBox / Math.max(width, height, 1);
  const w = Math.max(10, Math.round(width * scale));
  const h = Math.max(10, Math.round(height * scale));
  return (
    <span
      className="inline-block rounded-[3px] border-2 border-current/70 bg-current/10 shrink-0"
      style={{ width: `${w}px`, height: `${h}px` }}
      aria-hidden="true"
    />
  );
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  projects,
  customTemplates,
  currentDoc,
  canResumeEditor,
  onResumeEditor,
  onSelectProject,
  onDuplicateProject,
  onDeleteProject,
  onCreateBlank,
  onApplyTemplate,
  onEditCustomTemplate,
  onDeleteCustomTemplate,
  onImportProjectJson,
  onOpenOnboarding,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [showCustomSize, setShowCustomSize] = useState(false);
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const pressOpenedRef = useRef<boolean>(false);
  const suppressClickRef = useRef<boolean>(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => clearLongPress, []);

  const triggerEditTemplate = (tpl: TemplatePreset) => {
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

  const hasActivism = customTemplates.some((t) => Boolean(t.isActivism));
  const templateCategories = useMemo(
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

  const q = searchQuery.trim().toLowerCase();

  const sortedProjects = useMemo(() => {
    const ordered = [...projects].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    if (!q) return ordered;
    return ordered.filter((p) => (p.title || '').toLowerCase().includes(q));
  }, [projects, q]);

  const filteredTemplates = useMemo(() => {
    const byCat =
      templateCat === 'All'
        ? customTemplates
        : templateCat === 'Activism'
        ? customTemplates.filter((t) => Boolean(t.isActivism))
        : customTemplates.filter((t) => t.category === templateCat);

    if (!q) return byCat;
    return byCat.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.description?.toLowerCase().includes(q) ?? false) ||
        t.category.toLowerCase().includes(q) ||
        t.styleTags?.some((tag) => tag.toLowerCase().includes(q))
    );
  }, [customTemplates, templateCat, q]);

  const handleJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DesignDocument;
      if (parsed && Array.isArray(parsed.layers) && parsed.width && parsed.height) {
        onImportProjectJson({
          ...parsed,
          id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          updatedAt: Date.now(),
        });
      }
    } catch {
      // ignore invalid JSON file
    }
    e.target.value = '';
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Top Canva-style Home Header */}
      <header className="bg-white border-b border-slate-200 pt-safe shrink-0 z-20">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-xs">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap">
              LumaCanvas
            </span>
          </div>

          <div className="hidden md:block flex-1 max-w-md">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  customTemplates.length > 0
                    ? 'Search my projects & saved templates...'
                    : 'Search my projects...'
                }
                className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none text-xs text-slate-800 placeholder:text-slate-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
              title="Import project JSON"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonImport}
              className="hidden"
            />
            {canResumeEditor && (
              <button
                type="button"
                onClick={onResumeEditor}
                className="min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="hidden sm:inline">Open Studio</span>
                <span className="sm:hidden">Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onCreateBlank(1080, 1080, 'Untitled Design')}
              className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create a design</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="md:hidden px-3 pb-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                customTemplates.length > 0
                  ? 'Search my projects & saved templates...'
                  : 'Search my projects...'
              }
              className="w-full h-9 pl-8 pr-8 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none text-xs text-slate-800 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable Home Content */}
      <main className="flex-1 overflow-y-auto pb-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-8">
          {/* Hero & Start-a-Design Launcher */}
          <section className="rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight">
                  What will you design today?
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-1">
                  Start with a preset canvas size or open one of your saved projects.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomSize((v) => !v)}
                className="self-start sm:self-auto min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Custom size
              </button>
            </div>

            {showCustomSize && (
              <div className="p-3 rounded-xl bg-white text-slate-900 flex flex-wrap items-center gap-2 shadow-sm">
                <span className="text-xs font-semibold text-slate-700 mr-1">Custom Canvas</span>
                <label className="sr-only" htmlFor="home-custom-w">
                  Width
                </label>
                <input
                  id="home-custom-w"
                  type="number"
                  min={100}
                  max={4096}
                  value={customW}
                  onChange={(e) =>
                    setCustomW(Math.max(100, Math.min(4096, Number(e.target.value) || 1080)))
                  }
                  className="w-24 h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCustomW(customH);
                    setCustomH(customW);
                  }}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                  title="Swap width and height"
                  aria-label="Swap width and height"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>
                <label className="sr-only" htmlFor="home-custom-h">
                  Height
                </label>
                <input
                  id="home-custom-h"
                  type="number"
                  min={100}
                  max={4096}
                  value={customH}
                  onChange={(e) =>
                    setCustomH(Math.max(100, Math.min(4096, Number(e.target.value) || 1080)))
                  }
                  className="w-24 h-10 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs tabular-nums"
                />
                <span className="text-xs text-slate-400 font-mono">px</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowCustomSize(false);
                    onCreateBlank(customW, customH, 'Custom Design');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 ml-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create new design
                </button>
              </div>
            )}

            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
              {CANVAS_SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onCreateBlank(preset.width, preset.height, preset.label)}
                  className="min-w-[144px] sm:min-w-[158px] p-3 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-left flex items-center gap-3 shrink-0 transition-colors shadow-xs"
                >
                  <span className="text-blue-600 shrink-0 flex items-center justify-center w-7 h-7">
                    {renderPresetAspectIcon(preset.width, preset.height)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {preset.label}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                      {preset.width} × {preset.height}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* My Projects Section */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" />
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  My Projects
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  ({sortedProjects.length})
                </span>
              </div>
              {canResumeEditor && (
                <button
                  type="button"
                  onClick={onResumeEditor}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 whitespace-nowrap"
                >
                  Continue &ldquo;{currentDoc.title || 'Untitled Design'}&rdquo;
                </button>
              )}
            </div>

            {sortedProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 sm:p-8 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">
                  {q
                    ? `No projects match "${searchQuery}".`
                    : 'Your saved designs will appear here automatically.'}
                </p>
                <p className="text-xs text-slate-500">
                  {q
                    ? 'Try clearing your search or create a blank canvas above.'
                    : 'Start from a blank canvas above to open the studio.'}
                </p>
                {!q && (
                  <button
                    type="button"
                    onClick={() => onCreateBlank(1080, 1080, 'Untitled Design')}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Start blank 1:1 canvas
                  </button>
                )}
              </div>
            ) : (
              <div className="columns-2 sm:columns-3 md:columns-4 lg:columns-5 gap-3.5">
                {sortedProjects.map((proj) => {
                  const isCurrent = canResumeEditor && proj.id === currentDoc.id;
                  return (
                    <div
                      key={proj.id}
                      className={`break-inside-avoid mb-3.5 group rounded-xl border bg-white overflow-hidden transition-colors ${
                        isCurrent
                          ? 'border-blue-600 ring-1 ring-blue-600/20'
                          : 'border-slate-200 hover:border-blue-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProject(proj)}
                        className="w-full text-left block focus:outline-none"
                      >
                        <div className="w-full bg-slate-100 overflow-hidden border-b border-slate-100">
                          <DocumentPreview
                            doc={proj}
                            maxDim={340}
                            className="group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        </div>
                        <div className="px-2.5 pt-2 pb-1">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {proj.title || 'Untitled Design'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate mt-0.5">
                            {proj.width}×{proj.height} · {proj.layers.length} layers
                          </div>
                        </div>
                      </button>
                      <div className="px-2.5 pb-2 pt-1 flex items-center justify-between gap-1">
                        <span className="text-[11px] text-slate-400 truncate">
                          {isCurrent ? 'Active draft' : formatRelativeTime(proj.updatedAt)}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDuplicateProject(proj)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
                            title={`Duplicate ${proj.title}`}
                            aria-label={`Duplicate ${proj.title}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(proj.id)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title={`Delete ${proj.title}`}
                            aria-label={`Delete ${proj.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Saved User Templates Gallery Section (only shown when the user has saved templates) */}
          {customTemplates.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                  Saved Templates
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  ({filteredTemplates.length})
                </span>
              </div>
              {onEditCustomTemplate && (
                <span className="text-[11px] text-slate-400">Hold to edit</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {templateCategories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTemplateCat(c)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    templateCat === c
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {filteredTemplates.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
                No templates match this category or search.
              </div>
            ) : (
              <div className="columns-2 sm:columns-3 md:columns-4 lg:columns-5 gap-3.5">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="break-inside-avoid mb-3.5 group rounded-xl border border-slate-200 hover:border-blue-600 bg-white overflow-hidden transition-colors"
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
                          triggerEditTemplate(tpl);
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
                        triggerEditTemplate(tpl);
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
                          maxDim={320}
                          className="group-hover:scale-[1.02] transition-transform duration-200"
                        />
                      </div>
                      <div className="px-2.5 py-2">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {tpl.title}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate mt-0.5">
                          {tpl.category} · {tpl.width}×{tpl.height}
                        </div>
                        {tpl.description && (
                          <p className="text-[11px] text-slate-600 line-clamp-2 mt-1 leading-snug">
                            {tpl.description}
                          </p>
                        )}
                        {tpl.styleTags && tpl.styleTags.length > 0 && (
                          <div className="text-[10px] text-slate-500 line-clamp-1 mt-1">
                            {tpl.styleTags.join(' · ')}
                          </div>
                        )}
                      </div>
                    </button>
                    {tpl.isCustom && (
                      <div className="px-2.5 pb-2 flex items-center justify-end gap-0.5">
                        {onEditCustomTemplate && (
                          <button
                            type="button"
                            onClick={() => onEditCustomTemplate(tpl)}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                            aria-label={`Edit saved template ${tpl.title}`}
                            title="Edit name, description & tags"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteCustomTemplate(tpl.id)}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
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
          </section>
          )}

          {onOpenOnboarding && (
            <footer className="pt-4 border-t border-slate-200/80 flex items-center justify-between gap-4 text-xs text-slate-500">
              <span>Local · Private · Free · Open source</span>
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="min-h-[40px] px-2 font-semibold text-slate-700 hover:text-blue-600 underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                Why LumaCanvas?
              </button>
            </footer>
          )}
        </div>
      </main>
    </div>
  );
};
