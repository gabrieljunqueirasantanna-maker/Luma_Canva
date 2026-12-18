import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { FileSharer } from '@capgo/capacitor-file-sharer';

export type ExportAction = 'save' | 'share';
export type AndroidSaveFolder = 'downloads' | 'documents' | 'pictures';

export interface ExportFileParams {
  data: Blob | string;
  filename: string;
  mimeType: string;
  title?: string;
  action?: ExportAction;
  androidFolder?: AndroidSaveFolder;
  androidSubfolder?: string;
}

export interface ExportFileResult {
  status: 'saved' | 'shared' | 'cancelled' | 'downloaded' | 'error';
  message?: string;
  savedLocation?: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/json': 'json',
};

const EXT_TO_PICKER_DESC: Record<string, string> = {
  png: 'PNG Image',
  jpg: 'JPEG Image',
  webp: 'WebP Image',
  svg: 'SVG Vector',
  pdf: 'PDF Document',
  pptx: 'PowerPoint Presentation',
  docx: 'Word Document',
  json: 'LumaCanvas Project',
};

function getExpectedExtension(filename: string, mimeType: string): string {
  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  if (MIME_TO_EXT[normalizedMime]) {
    return MIME_TO_EXT[normalizedMime];
  }
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < filename.length - 1) {
    return filename.slice(dotIdx + 1).toLowerCase();
  }
  return 'bin';
}

export function sanitizeExportFilename(filename: string, mimeType: string): string {
  const cleaned = (filename || 'arquivo')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  const expectedExt = getExpectedExtension(cleaned, mimeType);
  const withoutTrailingDots = cleaned.replace(/\.+$/, '') || 'arquivo';
  const dotIdx = withoutTrailingDots.lastIndexOf('.');
  const base =
    dotIdx > 0 ? withoutTrailingDots.slice(0, dotIdx).trim() || 'arquivo' : withoutTrailingDots;
  const currentExt =
    dotIdx > 0 ? withoutTrailingDots.slice(dotIdx + 1).toLowerCase() : '';

  const extMatches =
    currentExt === expectedExt ||
    (expectedExt === 'jpg' && currentExt === 'jpeg');

  return extMatches ? `${base}.${currentExt}` : `${base}.${expectedExt}`;
}

function sanitizeSubfolder(subfolder?: string): string {
  if (!subfolder) return '';
  return subfolder
    .split('/')
    .map((seg) => seg.replace(/[\\:*?"<>|]/g, '_').trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/');
}

function stripDataUrlPrefix(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx !== -1) {
      return trimmed.slice(commaIdx + 1);
    }
  }
  return trimmed;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(stripDataUrlPrefix(reader.result));
      } else {
        reject(new Error('Falha ao converter arquivo para base64.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error || new Error('Erro ao ler os dados do arquivo.'));
    };
    reader.readAsDataURL(blob);
  });
}

function stringToBlob(data: string, mimeType: string): Blob {
  const base64 = stripDataUrlPrefix(data);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function isShareCancelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /cancel/i.test(err);
  }
  const maybeErr = err as { message?: unknown; code?: unknown; name?: unknown };
  const text = `${String(maybeErr.message ?? '')} ${String(maybeErr.code ?? '')} ${String(maybeErr.name ?? '')}`;
  return /cancel|canceled|cancelled|abort|dismiss/i.test(text);
}

function getFriendlyErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return 'Não foi possível concluir a exportação do arquivo.';
}

const FOLDER_DISPLAY_LABEL: Record<AndroidSaveFolder, string> = {
  downloads: 'Downloads',
  documents: 'Documents',
  pictures: 'Pictures',
};

function triggerBlobDownload(blob: Blob, safeName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } finally {
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 4000);
  }
}

type SaveFilePickerWindow = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
};

export async function exportFile({
  data,
  filename,
  mimeType,
  title,
  action = 'save',
  androidFolder = 'downloads',
  androidSubfolder = 'LumaCanvas',
}: ExportFileParams): Promise<ExportFileResult> {
  try {
    const safeName = sanitizeExportFilename(filename, mimeType);
    const normalizedMime = mimeType.split(';')[0].trim().toLowerCase() || 'application/octet-stream';

    if (Capacitor.isNativePlatform()) {
      const base64Data =
        data instanceof Blob ? await blobToBase64(data) : stripDataUrlPrefix(data);

      if (!base64Data) {
        return {
          status: 'error',
          message: 'Arquivo vazio para exportação.',
        };
      }

      if (action === 'save') {
        const cleanSubfolder = sanitizeSubfolder(androidSubfolder);
        const targetLabel = `${FOLDER_DISPLAY_LABEL[androidFolder]}${
          cleanSubfolder ? `/${cleanSubfolder}` : ''
        }/${safeName}`;

        try {
          await FileSharer.save({
            filename: safeName,
            base64Data,
            contentType: normalizedMime,
            title: title || safeName,
            android: {
              chooserTitle: 'Salvar arquivo no dispositivo',
              saveDirectory: androidFolder,
              ...(cleanSubfolder ? { relativePath: cleanSubfolder } : {}),
            },
          });
          return {
            status: 'saved',
            savedLocation: targetLabel,
          };
        } catch (saveErr) {
          if (isShareCancelError(saveErr)) {
            return { status: 'cancelled' };
          }
          // Fallback to Capacitor Filesystem Directory.Documents if MediaStore save is rejected
          try {
            const docPath = cleanSubfolder ? `${cleanSubfolder}/${safeName}` : safeName;
            await Filesystem.writeFile({
              path: docPath,
              data: base64Data,
              directory: Directory.Documents,
              recursive: true,
            });
            return {
              status: 'saved',
              savedLocation: `Documents/${docPath}`,
            };
          } catch (docErr) {
            return {
              status: 'error',
              message: getFriendlyErrorMessage(docErr ?? saveErr),
            };
          }
        }
      }

      // action === 'share' (uses Cache + Share sheet so user can also pick Drive / Files / Android System Picker)
      const writeResult = await Filesystem.writeFile({
        path: `exports/${safeName}`,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      const canShare = await Share.canShare();
      if (!canShare.value) {
        return {
          status: 'error',
          message: 'O compartilhamento nativo não está disponível neste dispositivo.',
        };
      }

      try {
        await Share.share({
          title: title || safeName,
          dialogTitle: 'Exportar / Salvar em pasta do sistema',
          files: [writeResult.uri],
        });
        return { status: 'shared' };
      } catch (shareErr) {
        if (isShareCancelError(shareErr)) {
          return { status: 'cancelled' };
        }
        return {
          status: 'error',
          message: getFriendlyErrorMessage(shareErr),
        };
      }
    }

    // Web platform
    const blob = data instanceof Blob ? data : stringToBlob(data, normalizedMime);

    if (action === 'share') {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], safeName, { type: normalizedMime });
        const canShareFiles =
          typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
        if (canShareFiles) {
          try {
            await navigator.share({
              title: title || safeName,
              files: [file],
            });
            return { status: 'shared' };
          } catch (shareErr) {
            if (isShareCancelError(shareErr)) {
              return { status: 'cancelled' };
            }
            return {
              status: 'error',
              message: getFriendlyErrorMessage(shareErr),
            };
          }
        }
      }
      // Browser cannot natively share files -> fallback to file download
      triggerBlobDownload(blob, safeName);
      return { status: 'downloaded' };
    }

    // Web Save to Files: try File System Access API folder picker when available, else <a download>
    const pickerWin = typeof window !== 'undefined' ? (window as SaveFilePickerWindow) : null;
    if (pickerWin && typeof pickerWin.showSaveFilePicker === 'function') {
      const ext = getExpectedExtension(safeName, normalizedMime);
      try {
        const handle = await pickerWin.showSaveFilePicker({
          suggestedName: safeName,
          types: [
            {
              description: EXT_TO_PICKER_DESC[ext] || 'Exported File',
              accept: {
                [normalizedMime]: [`.${ext}`],
              },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return {
          status: 'saved',
          savedLocation: safeName,
        };
      } catch (pickerErr) {
        if (isShareCancelError(pickerErr)) {
          return { status: 'cancelled' };
        }
        // If blocked inside an iframe or restricted browser context, fall through to <a download>
      }
    }

    triggerBlobDownload(blob, safeName);
    return { status: 'downloaded' };
  } catch (err) {
    if (isShareCancelError(err)) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: getFriendlyErrorMessage(err),
    };
  }
}

