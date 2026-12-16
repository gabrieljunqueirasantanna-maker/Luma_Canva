import React, { useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { exportDesignDocument, PRINT_BLEED_PX } from '../engine/exportEngine';
import { DesignDocument, ExportFormat } from '../types/studio';

interface ExportModalProps {
  doc: DesignDocument;
  onClose: () => void;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'png', label: 'PNG', desc: 'Lossless · Transparency' },
  { id: 'jpeg', label: 'JPEG', desc: 'Compact Photo' },
  { id: 'webp', label: 'WebP', desc: 'Modern Web Image' },
  { id: 'svg', label: 'SVG', desc: 'Editable Vectors' },
  { id: 'pdf', label: 'PDF Print', desc: 'Multi-page Document' },
  { id: 'json', label: 'Project JSON', desc: 'Portable Backup' },
];

export const ExportModal: React.FC<ExportModalProps> = ({ doc, onClose }) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(1);
  const [quality, setQuality] = useState<number>(92);
  const [transparent, setTransparent] = useState<boolean>(doc.transparentBackground);
  const [includeBleedAndCropMarks, setIncludeBleedAndCropMarks] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pageCount = Math.max(1, doc.pages?.length ?? 1);
  const canShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const isRaster = format === 'png' || format === 'jpeg' || format === 'webp';
  const supportsBleed = format === 'pdf' || format === 'png' || format === 'jpeg';
  const effectiveScale = format === 'pdf' ? Math.min(2, scale) : scale;
  const extraBleed = supportsBleed && includeBleedAndCropMarks ? PRINT_BLEED_PX * 2 : 0;

  const triggerExport = async (mode: 'download' | 'share') => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await exportDesignDocument(doc, format, {
        scale: effectiveScale,
        quality: quality / 100,
        transparent,
        includeBleedAndCropMarks: supportsBleed && includeBleedAndCropMarks,
      });

      if (mode === 'share' && canShareFiles) {
        const file = new File([result.blob], result.filename, { type: result.mime });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: doc.title,
            files: [file],
          });
          onClose();
          return;
        }
      }

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full md:max-w-md bg-white dark:bg-[#121826] rounded-t-3xl md:rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col pb-safe">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Export Design</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {isRaster || format === 'pdf'
                ? `${Math.round((doc.width + extraBleed) * effectiveScale)} × ${Math.round(
                    (doc.height + extraBleed) * effectiveScale
                  )} px${format === 'pdf' ? ` · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : ''}`
                : `${doc.width} × ${doc.height} px`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                className={`p-3 rounded-xl border text-left transition-colors min-h-[48px] ${
                  format === f.id
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-600/20 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap">{f.label}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{f.desc}</div>
              </button>
            ))}
          </div>

          {(isRaster || format === 'pdf') && (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Resolution Scale</div>
                <div className={`grid ${format === 'pdf' ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl`}>
                  {(format === 'pdf' ? [1, 2] : [1, 2, 3]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScale(s)}
                      className={`py-2 text-xs font-mono font-medium rounded-lg tabular-nums ${
                        effectiveScale === s
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              {(format === 'jpeg' || format === 'webp' || format === 'pdf') && (
                <div>
                  <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                    <span>Compression Quality</span>
                    <span className="font-mono tabular-nums">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}
            </div>
          )}

          {(format === 'png' || format === 'webp' || format === 'svg') && (
            <label className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 cursor-pointer min-h-[44px]">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Transparent Background</span>
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          )}

          {supportsBleed && (
            <label className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 cursor-pointer min-h-[44px]">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">Print Crop Marks &amp; Bleed</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Adds {PRINT_BLEED_PX}px print trim margin</div>
              </div>
              <input
                type="checkbox"
                checked={includeBleedAndCropMarks}
                onChange={(e) => setIncludeBleedAndCropMarks(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {canShareFiles && (
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerExport('share')}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerExport('download')}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {busy
                ? 'Rendering...'
                : format === 'pdf' && pageCount > 1
                ? `Download ${pageCount}-Page PDF`
                : `Download ${format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
