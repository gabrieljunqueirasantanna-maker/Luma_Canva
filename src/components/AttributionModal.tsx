import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Scale,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useAttributionActions } from '../context/AttributionContext';
import { AssetAttributionInfo, getBadgeColorClasses } from '../data/attributions';
import { useBackHandler } from '../utils/backStack';
import { AttributionPlacement, buildAttributionCreditLine } from '../utils/magicAttribution';

interface AttributionModalProps {
  info: AssetAttributionInfo | null;
  onClose: () => void;
}

const PLACEMENTS: Array<{ id: AttributionPlacement; label: string; hint: string }> = [
  { id: 'auto', label: 'Auto', hint: 'Finds best quiet spot' },
  { id: 'bottom', label: 'Bottom', hint: 'Horizontal at bottom' },
  { id: 'left', label: 'Left Edge', hint: 'Sideways on left' },
  { id: 'right', label: 'Right Edge', hint: 'Sideways on right' },
];

export const AttributionModal: React.FC<AttributionModalProps> = ({ info, onClose }) => {
  const { applyMagicAttribution, hasProjectCanvas } = useAttributionActions();
  const [copied, setCopied] = useState(false);
  const [placement, setPlacement] = useState<AttributionPlacement>('auto');
  const [updateMetadata, setUpdateMetadata] = useState<boolean>(true);
  const [magicFeedback, setMagicFeedback] = useState<string | null>(null);

  useEffect(() => {
    setMagicFeedback(null);
    setCopied(false);
  }, [info]);

  useBackHandler(!!info, onClose, 70);

  if (!info || typeof document === 'undefined') return null;

  const creditPreview = buildAttributionCreditLine(info);

  const copyCredit = async () => {
    try {
      await navigator.clipboard.writeText(creditPreview);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in some preview contexts
    }
  };

  const handleMagicPlace = () => {
    const res = applyMagicAttribution(info, placement, updateMetadata);
    if (res.added && res.metadataUpdated) {
      setMagicFeedback('Attribution text placed on canvas & saved to file metadata.');
    } else if (res.added) {
      setMagicFeedback('Attribution text placed cleanly on canvas.');
    } else {
      setMagicFeedback('Open a project canvas first to place attribution.');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-60 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`License details for ${info.title}`}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
              <Scale className="w-4.5 h-4.5 text-slate-700" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 truncate">{info.title}</h2>
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${getBadgeColorClasses(
                    info.shortBadge
                  )}`}
                >
                  {info.shortBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {info.assetKind} · {info.author}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
            aria-label="Close license info"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Magic Attribution — available for ALL assets */}
          {hasProjectCanvas && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-50/90 via-indigo-50/60 to-white border border-blue-200/90 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Wand2 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span>Magic Attribution</span>
                      {!info.requiresAttribution && (
                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          Optional Credit
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Finds a discrete empty area &amp; picks high-contrast ink automatically
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {PLACEMENTS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPlacement(opt.id)}
                    title={opt.hint}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-colors ${
                      placement === opt.id
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{opt.label}</div>
                    <div
                      className={`text-[9px] mt-0.5 truncate ${
                        placement === opt.id ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {opt.id === 'auto'
                        ? 'Smart'
                        : opt.id === 'bottom'
                        ? 'Bottom'
                        : opt.id === 'left'
                        ? 'Side L'
                        : 'Side R'}
                    </div>
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200/90 cursor-pointer">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800">
                    Update project file metadata
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Embeds attribution into PNG, JPEG, WebP, SVG, PDF, PPTX, Word &amp; MP4 exports
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={updateMetadata}
                  onChange={(e) => setUpdateMetadata(e.target.checked)}
                  className="w-4 h-4 accent-blue-600 rounded shrink-0"
                />
              </label>

              <button
                type="button"
                onClick={handleMagicPlace}
                className="w-full min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                <span>Place Credit on Canvas ({PLACEMENTS.find((p) => p.id === placement)?.label})</span>
              </button>

              {magicFeedback && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{magicFeedback}</span>
                </div>
              )}
            </div>
          )}

          {/* License Name + Source Pull Location */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Attribution / License
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">{info.licenseName}</div>
            </div>

            <div className="pt-2 border-t border-slate-200/80 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Pulled From
                </div>
                <div className="text-xs font-medium text-slate-800 mt-0.5">{info.sourceName}</div>
                <div className="text-[11px] text-slate-500 truncate">{info.author}</div>
              </div>
              <a
                href={info.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Open Source</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Ready-to-copy credit line */}
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                {info.requiresAttribution ? 'Required Credit Line' : 'Suggested Credit Line'}
              </div>
              <div className="text-xs text-slate-800 break-words mt-0.5">{creditPreview}</div>
            </div>
            <button
              type="button"
              onClick={copyCredit}
              className="min-h-[36px] px-2.5 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-700 hover:bg-blue-50 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* What CAN and CAN'T be done */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>What You Can Do</span>
              </div>
              <ul className="space-y-1.5">
                {info.canDo.map((rule, i) => (
                  <li key={i} className="text-xs text-slate-700 leading-relaxed flex gap-1.5">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>What You Can&apos;t Do / Limits</span>
              </div>
              <ul className="space-y-1.5">
                {info.cannotDo.map((rule, i) => (
                  <li key={i} className="text-xs text-slate-700 leading-relaxed flex gap-1.5">
                    <span className="text-amber-600 font-bold">•</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <a
            href={info.licenseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-slate-600 hover:text-blue-600 inline-flex items-center gap-1"
          >
            <span>Read Full License Text</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

