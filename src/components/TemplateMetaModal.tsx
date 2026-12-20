import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { TemplatePreset } from '../types/studio';
import { useBackHandler } from '../utils/backStack';

export type TemplateCategory = TemplatePreset['category'];

export interface TemplateMetaFormValues {
  title: string;
  description: string;
  category: TemplateCategory;
  styleTags: string[];
}

interface TemplateMetaModalProps {
  mode: 'create' | 'edit';
  initialTitle: string;
  initialDescription?: string;
  initialCategory?: TemplateCategory;
  initialTags?: string[];
  existingTags?: string[];
  dimensionsLabel?: string;
  onSave: (values: TemplateMetaFormValues) => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
  onClose: () => void;
}

const CATEGORIES: TemplateCategory[] = [
  'Social',
  'Stories',
  'Thumbnails',
  'Posters',
  'Slides',
  'Cards',
];

function normalizeTag(raw: string): string {
  return raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, 28);
}

export const TemplateMetaModal: React.FC<TemplateMetaModalProps> = ({
  mode,
  initialTitle,
  initialDescription = '',
  initialCategory = 'Social',
  initialTags = [],
  existingTags = [],
  dimensionsLabel,
  onSave,
  onDelete,
  onClose,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [category, setCategory] = useState<TemplateCategory>(initialCategory);
  const [tags, setTags] = useState<string[]>(() => initialTags.filter(Boolean));
  const [tagDraft, setTagDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useBackHandler(true, onClose, 50);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const suggestedTags = useMemo(() => {
    const lowerSet = new Set(tags.map((t) => t.toLowerCase()));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of existingTags) {
      const clean = normalizeTag(raw);
      const key = clean.toLowerCase();
      if (!clean || lowerSet.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= 8) break;
    }
    return out;
  }, [existingTags, tags]);

  const addTagsFromString = (rawInput: string) => {
    const parts = rawInput
      .split(',')
      .map(normalizeTag)
      .filter(Boolean);
    if (parts.length === 0) return;
    setTags((prev) => {
      const seen = new Set(prev.map((t) => t.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        const key = p.toLowerCase();
        if (!seen.has(key) && next.length < 16) {
          seen.add(key);
          next.push(p);
        }
      }
      return next;
    });
  };

  const handleAddDraft = () => {
    if (!tagDraft.trim()) return;
    addTagsFromString(tagDraft);
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const finalTitle = title.trim() || 'Untitled Template';
    const pendingParts = tagDraft
      .split(',')
      .map(normalizeTag)
      .filter(Boolean);
    const seen = new Set<string>();
    const mergedTags: string[] = [];
    for (const t of [...tags, ...pendingParts]) {
      const key = t.toLowerCase();
      if (t && !seen.has(key) && mergedTags.length < 16) {
        seen.add(key);
        mergedTags.push(t);
      }
    }
    setSaving(true);
    try {
      await onSave({
        title: finalTitle,
        description: description.trim(),
        category,
        styleTags: mergedTags,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? 'Save as Template' : 'Edit Template Info'}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white text-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col overflow-hidden pb-safe"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 truncate">
              {mode === 'create' ? 'Save as Template' : 'Edit Template Info'}
            </h2>
            {dimensionsLabel && (
              <p className="text-[11px] font-mono tabular-nums text-slate-500">
                {dimensionsLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="template-meta-title"
              className="block text-xs font-semibold text-slate-700"
            >
              Template Name
            </label>
            <input
              id="template-meta-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly Event Poster"
              maxLength={80}
              autoFocus={mode === 'create'}
              className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 outline-none text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="template-meta-description"
              className="block text-xs font-semibold text-slate-700"
            >
              Description
            </label>
            <textarea
              id="template-meta-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note about what this template is for..."
              rows={2}
              maxLength={240}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 outline-none text-sm text-slate-900 placeholder:text-slate-400 resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-700">Category</span>
            <div className="grid grid-cols-3 gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[38px] px-2 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                    category === cat
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="template-meta-tag-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Tags
            </label>
            <div className="flex items-center gap-2">
              <input
                id="template-meta-tag-input"
                type="text"
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    handleAddDraft();
                  }
                }}
                placeholder="Add a tag and press Enter"
                className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 outline-none text-xs text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={handleAddDraft}
                disabled={!tagDraft.trim()}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1 whitespace-nowrap disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="min-h-[30px] pl-2.5 pr-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-slate-700"
                    aria-label={`Remove tag ${tag}`}
                  >
                    <span>{tag}</span>
                    <X className="w-3 h-3 text-slate-300" />
                  </button>
                ))}
              </div>
            )}

            {suggestedTags.length > 0 && (
              <div className="space-y-1 pt-0.5">
                <span className="text-[11px] text-slate-500">Reuse existing tags:</span>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addTagsFromString(tag)}
                      className="min-h-[28px] px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {mode === 'edit' && onDelete && (
            <div className="pt-2 border-t border-slate-100">
              {confirmDelete ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-red-700">
                    Delete this saved template?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={onDelete}
                      className="min-h-[36px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete template
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
          >
            {mode === 'create' ? 'Save Template' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
};
