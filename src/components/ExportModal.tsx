import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { CheckCircle2, Download, Loader2, Share2, X } from 'lucide-react';
import { PRINT_BLEED_PX } from '../engine/exportEngine';
import { DesignDocument, ExportFormat } from '../types/studio';
import { exportFile } from '../utils/exportFile';
import { exportWithRegistry } from '../utils/exporters';

interface ExportModalProps {
  doc: DesignDocument;
  onClose: () => void;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'png', label: 'PNG', desc: 'Lossless · Transparency' },
  { id: 'jpeg', label: 'JPEG', desc: 'Compact Photo' },
  { id: 'webp', label: 'WebP', desc: 'Modern Web Image' },
  { id: 'svg', label: 'SVG', desc: 'Editable Vectors' },
  { id: 'pdf', label: 'PDF', desc: 'Multi-page Document' },
  { id: 'docx', label: 'WORD', desc: 'Word (.docx)' },
  { id: 'pptx', label: 'PPTX', desc: 'PowerPoint Slides' },
  { id: 'json', label: 'JSON', desc: 'Project Backup' },
];

export const ExportModal: React.FC<ExportModalProps> = ({ doc, onClose }) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(92);
  const [transparent, setTransparent] = useState<boolean>(doc.transparentBackground);
  const [includeBleedAndCropMarks, setIncludeBleedAndCropMarks] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isNative = Capacitor.isNativePlatform();
  const pageCount = Math.max(1, doc.pages?.length ?? 1);
  const canWebShare =
    !isNative &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function';

  const isRaster = format === 'png' || format === 'jpeg' || format === 'webp';
  const isMultiPageDoc = format === 'pdf' || format === 'docx' || format === 'pptx';
  const supportsScale = format !== 'json';
  const supportsQuality =
    format === 'jpeg' || format === 'webp' || format === 'pdf' || format === 'pptx';
  const supportsTransparency = format === 'png' || format === 'webp' || format === 'svg';
  const supportsBleed = format === 'pdf' || format === 'png' || format === 'jpeg';
  const extraBleed = supportsBleed && includeBleedAndCropMarks ? PRINT_BLEED_PX * 2 : 0;

  const selectedMeta = FORMATS.find((f) => f.id === format);

  const handleExport = async (preferWebShare = false) => {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const rendered = await exportWithRegistry(doc, format, {
        scale,
        quality: quality / 100,
        transparent,
        includeBleedAndCropMarks: supportsBleed && includeBleedAndCropMarks,
      });

      if (!isNative && preferWebShare && canWebShare) {
        const file = new File([rendered.blob], rendered.filename, {
          type: rendered.mimeType,
        });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: doc.title || rendered.filename,
              files: [file],
            });
            setSuccessMsg(`Compartilhado: ${rendered.filename}`);
            return;
          } catch (shareErr) {
            if (
              shareErr instanceof Error &&
              (shareErr.name === 'AbortError' || /cancel|abort/i.test(shareErr.message))
            ) {
              return;
            }
            throw shareErr;
          }
        }
      }

      const result = await exportFile({
        data: rendered.blob,
        filename: rendered.filename,
        mimeType: rendered.mimeType,
        title: doc.title || rendered.filename,
      });

      if (result.status === 'shared') {
        setSuccessMsg(
          `Arquivo pronto (${rendered.filename}). Escolha Salvar no dispositivo, Drive, Arquivos ou outro app.`
        );
      } else if (result.status === 'downloaded') {
        setSuccessMsg(`Download concluído: ${rendered.filename}`);
      } else if (result.status === 'cancelled') {
        // Silent cancel when user dismisses the Android share sheet
        setSuccessMsg(null);
      } else if (result.status === 'error') {
        setErrorMsg(result.message || 'Não foi possível exportar o arquivo.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'Erro inesperado ao gerar o arquivo de exportação.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full md:max-w-lg bg-white dark:bg-[#121826] rounded-t-3xl md:rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col pb-safe">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Export Design
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {isRaster || isMultiPageDoc || format === 'svg'
                ? `${Math.round((doc.width + extraBleed) * scale)} × ${Math.round(
                    (doc.height + extraBleed) * scale
                  )} px${
                    isMultiPageDoc
                      ? ` · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`
                      : ''
                  }`
                : `${doc.width} × ${doc.height} px`}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close export dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  setFormat(f.id);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`p-2.5 rounded-xl border text-left transition-colors min-h-[52px] disabled:opacity-60 ${
                  format === f.id
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-600/20 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap">{f.label}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {f.desc}
                </div>
              </button>
            ))}
          </div>

          {supportsScale && (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Resolution Scale
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  {[1, 2, 3].map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => setScale(s)}
                      className={`py-2 text-xs font-mono font-medium rounded-lg tabular-nums disabled:opacity-60 ${
                        scale === s
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>

              {supportsQuality && (
                <div>
                  <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300 mb-1">
                    <span>Compression Quality</span>
                    <span className="font-mono tabular-nums">{quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    disabled={busy}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              )}
            </div>
          )}

          {supportsTransparency && (
            <label className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 cursor-pointer min-h-[44px]">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Transparent Background
              </span>
              <input
                type="checkbox"
                disabled={busy}
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          )}

          {supportsBleed && (
            <label className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 cursor-pointer min-h-[44px]">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Print Crop Marks &amp; Bleed
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Adds {PRINT_BLEED_PX}px print trim margin
                </div>
              </div>
              <input
                type="checkbox"
                disabled={busy}
                checked={includeBleedAndCropMarks}
                onChange={(e) => setIncludeBleedAndCropMarks(e.target.checked)}
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          )}

          {isNative && (
            <div className="p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 text-xs text-blue-800 dark:text-blue-200">
              Escolha Salvar no dispositivo, Drive, Arquivos ou outro app
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {canWebShare && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleExport(true)}
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport(false)}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isNative ? (
                <Share2 className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {busy
                ? 'Exportando...'
                : isNative
                ? `Exportar ${selectedMeta?.label ?? format.toUpperCase()}`
                : isMultiPageDoc && pageCount > 1
                ? `Export ${selectedMeta?.label ?? format.toUpperCase()} (${pageCount} pages)`
                : `Export ${selectedMeta?.label ?? format.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
