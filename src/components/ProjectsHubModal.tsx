import React, { useRef, useState } from 'react';
import { FolderOpen, Plus, Trash2, Upload, X } from 'lucide-react';
import { BUILTIN_TEMPLATES, CANVAS_SIZE_PRESETS } from '../data/templates';
import { DesignDocument, TemplatePreset } from '../types/studio';

interface ProjectsHubModalProps {
  projects: DesignDocument[];
  currentDocId: string;
  onSelectProject: (doc: DesignDocument) => void;
  onDeleteProject: (id: string) => void;
  onCreateBlank: (width: number, height: number, title: string) => void;
  onApplyTemplate: (tpl: TemplatePreset) => void;
  onImportProjectJson: (doc: DesignDocument) => void;
  onClose: () => void;
}

export const ProjectsHubModal: React.FC<ProjectsHubModalProps> = ({
  projects,
  currentDocId,
  onSelectProject,
  onDeleteProject,
  onCreateBlank,
  onApplyTemplate,
  onImportProjectJson,
  onClose,
}) => {
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as DesignDocument;
      if (parsed && Array.isArray(parsed.layers) && parsed.width && parsed.height) {
        onImportProjectJson({
          ...parsed,
          id: `doc-${Date.now()}`,
          updatedAt: Date.now(),
        });
        onClose();
      }
    } catch {
      // ignore invalid JSON
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full md:max-w-3xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden pb-safe">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200 gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">Projects & New Canvas</h2>
              <p className="hidden sm:block text-xs text-slate-500">All designs auto-save offline on this device</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-6">
          {/* Blank Canvas Presets & Custom Size */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">Start Blank Canvas</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {CANVAS_SIZE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onCreateBlank(p.width, p.height, p.label);
                    onClose();
                  }}
                  className="p-3 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/40 text-left transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900">{p.label}</div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {p.width} × {p.height}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-xs font-medium text-slate-700 w-full sm:w-auto">Custom Size</span>
              <input
                type="number"
                min={100}
                max={4096}
                value={customW}
                onChange={(e) => setCustomW(Math.max(100, Math.min(4096, Number(e.target.value) || 1080)))}
                className="min-w-0 flex-1 max-w-[96px] h-10 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
              />
              <span className="text-xs text-slate-400">×</span>
              <input
                type="number"
                min={100}
                max={4096}
                value={customH}
                onChange={(e) => setCustomH(Math.max(100, Math.min(4096, Number(e.target.value) || 1080)))}
                className="min-w-0 flex-1 max-w-[96px] h-10 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onCreateBlank(customW, customH, 'Custom Design');
                  onClose();
                }}
                className="min-h-[40px] px-4 rounded-xl bg-slate-900 text-white text-xs font-medium flex items-center gap-1.5 ml-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Create
              </button>
            </div>
          </section>

          {/* Saved Offline Projects */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">
              Saved Projects ({projects.length})
            </h3>
            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                No saved projects yet. Your edits save automatically.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className={`group rounded-xl border overflow-hidden bg-white transition-colors ${
                      p.id === currentDocId ? 'border-blue-600' : 'border-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectProject(p);
                        onClose();
                      }}
                      className="w-full text-left"
                    >
                      <div className="aspect-square bg-slate-100 flex items-center justify-center overflow-hidden">
                        {p.thumbnailDataUrl ? (
                          <img
                            src={p.thumbnailDataUrl}
                            alt={p.title}
                            className="w-full h-full object-contain p-2"
                          />
                        ) : (
                          <span className="font-mono text-xs text-slate-400">
                            {p.width}×{p.height}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {p.title}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          {p.width}×{p.height} · {p.layers.length} layers
                        </div>
                      </div>
                    </button>
                    {projects.length > 1 && (
                      <div className="px-2.5 pb-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onDeleteProject(p.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          aria-label={`Delete ${p.title}`}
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

          {/* Featured Offline Templates */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-700">Quick-Start Templates</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {BUILTIN_TEMPLATES.slice(0, 6).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onApplyTemplate(tpl);
                    onClose();
                  }}
                  className="p-3 rounded-xl border border-slate-200 hover:border-blue-600 text-left bg-slate-50/70 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-900 truncate">{tpl.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {tpl.category} · <span className="font-mono">{tpl.width}×{tpl.height}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
