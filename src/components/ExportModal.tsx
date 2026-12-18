import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  CheckCircle2,
  Film,
  FolderOpen,
  FolderOutput,
  HardDriveDownload,
  Loader2,
  Scale,
  Share2,
  X,
} from 'lucide-react';
import { PRINT_BLEED_PX } from '../engine/exportEngine';
import { DesignDocument, ExportFormat } from '../types/studio';
import { AndroidSaveFolder, ExportAction, exportFile } from '../utils/exportFile';
import { exportWithRegistry } from '../utils/exporters';
import {
  computeExportVideoDimensions,
  computeVideoTimelineSummary,
  VIDEO_COMPRESSION_SPECS,
  VIDEO_RESOLUTION_SPECS,
  VideoCompressionPreset,
  VideoResolutionPreset,
} from '../utils/mp4Exporter';

interface ExportModalProps {
  doc: DesignDocument;
  onClose: () => void;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string }> = [
  { id: 'png', label: 'PNG', desc: 'Lossless · Transparency' },
  { id: 'jpeg', label: 'JPEG', desc: 'Compact Photo' },
  { id: 'webp', label: 'WebP', desc: 'Modern Web Image' },
  { id: 'svg', label: 'SVG', desc: 'Editable Vectors' },
  { id: 'mp4', label: 'MP4 Video', desc: 'Up to 4K · Animations' },
  { id: 'pdf', label: 'PDF', desc: 'Multi-page Document' },
  { id: 'docx', label: 'WORD', desc: 'Word (.docx)' },
  { id: 'pptx', label: 'PPTX', desc: 'PowerPoint Slides' },
  { id: 'json', label: 'JSON', desc: 'Project Backup' },
];

const ANDROID_FOLDERS: Array<{ id: AndroidSaveFolder; label: string; hint: string }> = [
  { id: 'downloads', label: 'Downloads', hint: 'Easy access in Files' },
  { id: 'documents', label: 'Documents', hint: 'PDFs, Word & Slides' },
  { id: 'pictures', label: 'Pictures', hint: 'Gallery & Photos' },
];

const VIDEO_RES_LIST: VideoResolutionPreset[] = ['480p', '720p', '1080p', '1440p', '2160p'];
const VIDEO_COMP_LIST: VideoCompressionPreset[] = ['compact', 'balanced', 'high', 'max'];

export const ExportModal: React.FC<ExportModalProps> = ({ doc, onClose }) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(92);
  const [transparent, setTransparent] = useState<boolean>(doc.transparentBackground);
  const [includeBleedAndCropMarks, setIncludeBleedAndCropMarks] = useState<boolean>(false);

  // Canva-style MP4 Video export settings
  const [videoResolution, setVideoResolution] = useState<VideoResolutionPreset>('1080p');
  const [videoCompression, setVideoCompression] = useState<VideoCompressionPreset>('balanced');
  const [videoFps, setVideoFps] = useState<24 | 30 | 60>(30);
  const [perSlideDurationSec, setPerSlideDurationSec] = useState<number>(4);
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoStatus, setVideoStatus] = useState<string>('');

  const [androidFolder, setAndroidFolder] = useState<AndroidSaveFolder>('downloads');
  const [androidSubfolder, setAndroidSubfolder] = useState<string>('LumaCanvas');
  const [savePickerMode, setSavePickerMode] = useState<'folder' | 'system'>('folder');
  const [folderPickerOpen, setFolderPickerOpen] = useState<boolean>(false);
  const [activeAction, setActiveAction] = useState<ExportAction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isNative = Capacitor.isNativePlatform();
  const busy = activeAction !== null;
  const pageCount = Math.max(1, doc.pages?.length ?? 1);
  const attributionCount = doc.attributions?.length ?? 0;
  const canWebShare =
    !isNative &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function';

  const isVideo = format === 'mp4';
  const isRaster = format === 'png' || format === 'jpeg' || format === 'webp';
  const isMultiPageDoc = format === 'pdf' || format === 'docx' || format === 'pptx';
  const supportsScale = format !== 'json' && !isVideo;
  const supportsQuality =
    format === 'jpeg' || format === 'webp' || format === 'pdf' || format === 'pptx';
  const supportsTransparency = format === 'png' || format === 'webp' || format === 'svg';
  const supportsBleed = format === 'pdf' || format === 'png' || format === 'jpeg';
  const extraBleed = supportsBleed && includeBleedAndCropMarks ? PRINT_BLEED_PX * 2 : 0;

  const videoDims = useMemo(
    () => computeExportVideoDimensions(doc.width, doc.height, videoResolution),
    [doc.width, doc.height, videoResolution]
  );

  const videoTimeline = useMemo(
    () => computeVideoTimelineSummary(doc, perSlideDurationSec),
    [doc, perSlideDurationSec]
  );

  const selectedMeta = FORMATS.find((f) => f.id === format);
  const activeFolderLabel =
    ANDROID_FOLDERS.find((f) => f.id === androidFolder)?.label ?? 'Downloads';

  const handleExport = async (requestedAction: ExportAction, forceSystemPicker = false) => {
    if (busy) return;
    setActiveAction(requestedAction);
    setErrorMsg(null);
    setSuccessMsg(null);
    setVideoProgress(0);
    setVideoStatus('');

    try {
      const rendered = await exportWithRegistry(doc, format, {
        scale,
        quality: quality / 100,
        transparent,
        includeBleedAndCropMarks: supportsBleed && includeBleedAndCropMarks,
        resolution: videoResolution,
        fps: videoFps,
        compression: videoCompression,
        perSlideDurationSec,
        onProgress: (p, text) => {
          setVideoProgress(p);
          if (text) setVideoStatus(text);
        },
      });

      const effectiveAction: ExportAction =
        isNative && requestedAction === 'save' && (forceSystemPicker || savePickerMode === 'system')
          ? 'share'
          : requestedAction;

      const result = await exportFile({
        data: rendered.blob,
        filename: rendered.filename,
        mimeType: rendered.mimeType,
        title: doc.title || rendered.filename,
        action: effectiveAction,
        androidFolder,
        androidSubfolder,
      });

      if (result.status === 'saved') {
        setFolderPickerOpen(false);
        setSuccessMsg(
          result.savedLocation
            ? `Salvo em: ${result.savedLocation}`
            : `Arquivo salvo: ${rendered.filename}`
        );
      } else if (result.status === 'shared') {
        setFolderPickerOpen(false);
        setSuccessMsg(
          isNative
            ? `Arquivo pronto (${rendered.filename}). Escolha "Salvar no dispositivo", Arquivos ou Drive.`
            : `Compartilhado: ${rendered.filename}`
        );
      } else if (result.status === 'downloaded') {
        setSuccessMsg(`Download concluído: ${rendered.filename}`);
      } else if (result.status === 'cancelled') {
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
      setActiveAction(null);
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
              {isVideo
                ? `${videoDims.width} × ${videoDims.height} px · ${videoTimeline.totalDurationSec.toFixed(1)}s MP4 (${pageCount} ${pageCount === 1 ? 'slide' : 'slides'})`
                : isRaster || isMultiPageDoc || format === 'svg'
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
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  setFormat(f.id);
                  if (f.id === 'pdf' || f.id === 'docx' || f.id === 'pptx' || f.id === 'json') {
                    setAndroidFolder('documents');
                  } else if (f.id === 'mp4' || f.id === 'png' || f.id === 'jpeg' || f.id === 'webp') {
                    setAndroidFolder('downloads');
                  }
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`p-2.5 rounded-xl border text-left transition-colors min-h-[52px] disabled:opacity-60 ${
                  format === f.id
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-600/20 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold whitespace-nowrap flex items-center gap-1.5">
                  {f.id === 'mp4' && <Film className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  <span>{f.label}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {f.desc}
                </div>
              </button>
            ))}
          </div>

          {isVideo && (
            <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80">
              {/* Resolution Picker up to 4K */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  <span>Video Resolution</span>
                  <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                    {videoDims.width} × {videoDims.height}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {VIDEO_RES_LIST.map((res) => {
                    const active = videoResolution === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        disabled={busy}
                        onClick={() => setVideoResolution(res)}
                        className={`py-2 px-1 rounded-xl border text-center transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="text-[11px] font-bold">
                          {res === '2160p' ? '4K' : res === '1440p' ? '2K' : res}
                        </div>
                        <div
                          className={`text-[9px] truncate ${
                            active ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {VIDEO_RESOLUTION_SPECS[res].badge}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Slide / Image Duration */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  <span>Duration per Image / Slide</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 tabular-nums">
                    {perSlideDurationSec}s · Total {videoTimeline.totalDurationSec.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={0.5}
                  disabled={busy}
                  value={perSlideDurationSec}
                  onChange={(e) => setPerSlideDurationSec(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                  Slides with videos longer than {perSlideDurationSec}s automatically extend to the video&apos;s full duration. Presentation effects &amp; animated cliparts are included.
                </p>
              </div>

              {/* Compression & FPS */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Compression &amp; Quality
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {VIDEO_COMP_LIST.map((comp) => {
                    const spec = VIDEO_COMPRESSION_SPECS[comp];
                    const active = videoCompression === comp;
                    return (
                      <button
                        key={comp}
                        type="button"
                        disabled={busy}
                        onClick={() => setVideoCompression(comp)}
                        className={`p-2 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50 dark:bg-blue-600/20 text-slate-900 dark:text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{spec.label}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {spec.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Frame Rate
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                  {([24, 30, 60] as const).map((fpsVal) => (
                    <button
                      key={fpsVal}
                      type="button"
                      disabled={busy}
                      onClick={() => setVideoFps(fpsVal)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold ${
                        videoFps === fpsVal
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {fpsVal} fps
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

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

          {attributionCount > 0 && (
            <div className="px-3 py-2 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 flex items-center gap-2 text-[11px] text-blue-800 dark:text-blue-200">
              <Scale className="w-3.5 h-3.5 shrink-0" />
              <span>
                File metadata includes {attributionCount}{' '}
                {attributionCount === 1 ? 'asset attribution' : 'asset attributions'}.
              </span>
            </div>
          )}

          {/* Android APK Destination Folder Selector */}
          {isNative && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setFolderPickerOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Save Destination Folder
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                      {savePickerMode === 'system'
                        ? 'System Folder Picker (Android Files)'
                        : `${activeFolderLabel}${androidSubfolder.trim() ? `/${androidSubfolder.trim()}` : ''}`}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                  {folderPickerOpen ? 'Hide' : 'Choose'}
                </span>
              </button>

              {folderPickerOpen && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {ANDROID_FOLDERS.map((folder) => {
                      const active = savePickerMode === 'folder' && androidFolder === folder.id;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSavePickerMode('folder');
                            setAndroidFolder(folder.id);
                          }}
                          className={`p-2 rounded-lg border text-left transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-600/20 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="text-[11px] font-semibold">{folder.label}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {folder.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {savePickerMode === 'folder' && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Subfolder (inside {activeFolderLabel})
                      </label>
                      <input
                        type="text"
                        disabled={busy}
                        value={androidSubfolder}
                        onChange={(e) => setAndroidSubfolder(e.target.value)}
                        placeholder="LumaCanvas"
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSavePickerMode('system')}
                    className={`w-full min-h-[38px] px-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors ${
                      savePickerMode === 'system'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-600/20 text-blue-700 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <FolderOutput className="w-3.5 h-3.5" />
                      Always open System Folder Picker (Files / Drive)
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {busy && isVideo && (
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-900 dark:text-blue-200">
                <span className="truncate">{videoStatus || 'Preparing MP4 video...'}</span>
                <span className="font-mono tabular-nums shrink-0">
                  {Math.round(videoProgress * 100)}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-blue-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-150"
                  style={{ width: `${Math.max(4, Math.round(videoProgress * 100))}%` }}
                />
              </div>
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

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('save')}
              className="min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {activeAction === 'save' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <HardDriveDownload className="w-4 h-4 shrink-0" />
              )}
              <span>{activeAction === 'save' ? 'Saving...' : 'Save to Files'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport('share')}
              className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
              title={
                isNative
                  ? 'Share or save via Android chooser'
                  : canWebShare
                  ? `Share ${selectedMeta?.label ?? format.toUpperCase()}`
                  : `Download ${selectedMeta?.label ?? format.toUpperCase()}`
              }
            >
              {activeAction === 'share' ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Share2 className="w-4 h-4 shrink-0" />
              )}
              <span>
                {activeAction === 'share'
                  ? 'Preparing...'
                  : `Share ${selectedMeta?.label ?? format.toUpperCase()}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
