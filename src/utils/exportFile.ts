import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { FileSharer } from '@capgo/capacitor-file-sharer';

export type ExportAction = 'save' | 'share';
export type AndroidSaveFolder = 'downloads' | 'documents' | 'pictures' | 'movies';

interface PickedNativeFile {
  name: string;
  mimeType: string;
  size: number;
  path: string;
  uri: string;
}

interface DocumentSaverNative {
  saveFile(options: {
    path: string;
    filename: string;
    mimeType: string;
    initialFolder?: AndroidSaveFolder;
  }): Promise<{
    saved: boolean;
    cancelled: boolean;
    uri?: string;
    displayName?: string;
    locationLabel?: string;
  }>;
  pickFiles(options?: {
    multiple?: boolean;
    mimeTypes?: string[];
  }): Promise<{
    cancelled: boolean;
    files: PickedNativeFile[];
  }>;
  deleteTempFiles(options: { paths: string[] }): Promise<void>;
}

export const DocumentSaver = registerPlugin<DocumentSaverNative>('DocumentSaver');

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
  'video/mp4': 'mp4',
  'video/webm': 'webm',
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
  mp4: 'MP4 Video',
  webm: 'WebM Video',
  pdf: 'PDF Document',
  pptx: 'PowerPoint Presentation',
  docx: 'Word Document',
  json: 'LumaCanvas Project',
};

// Exact multiple of 3 bytes so every intermediate base64 chunk has zero '=' padding
const BLOB_CHUNK_BYTES = 3 * 256 * 1024; // 768 KB binary -> 1 MB base64
const BASE64_CHUNK_CHARS = 1024 * 1024; // multiple of 4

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
  const cleaned = (filename || 'export')
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();

  const expectedExt = getExpectedExtension(cleaned, mimeType);
  const withoutTrailingDots = cleaned.replace(/\.+$/, '') || 'export';
  const dotIdx = withoutTrailingDots.lastIndexOf('.');
  const base =
    dotIdx > 0 ? withoutTrailingDots.slice(0, dotIdx).trim() || 'export' : withoutTrailingDots;
  const currentExt =
    dotIdx > 0 ? withoutTrailingDots.slice(dotIdx + 1).toLowerCase() : '';

  const extMatches =
    currentExt === expectedExt ||
    (expectedExt === 'jpg' && currentExt === 'jpeg');

  return extMatches ? `${base}.${currentExt}` : `${base}.${expectedExt}`;
}

function makeAsciiCacheFilename(safeName: string, mimeType: string): string {
  const ext = getExpectedExtension(safeName, mimeType);
  const dotIdx = safeName.lastIndexOf('.');
  const rawBase = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const asciiBase =
    rawBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'export';
  return `${asciiBase}.${ext}`;
}

function sanitizeSubfolder(subfolder?: string): string {
  if (!subfolder) return '';
  return subfolder
    .split('/')
    .map((seg) => seg.replace(/[\\:*?"<>|]/g, '_').trim())
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/');
}

/**
 * Returns an Android 10+ Scoped Storage compliant MediaStore RELATIVE_PATH
 * matching FileSharerPlugin's collection selection rules so fallback saves
 * never throw IllegalArgumentException for invalid primary directories.
 */
function buildCompliantMediaStoreRelativePath(
  mimeType: string,
  folder: AndroidSaveFolder,
  subfolder?: string
): string {
  let rootDir = 'Download';
  if (mimeType.startsWith('image/') || folder === 'pictures') {
    rootDir = 'Pictures';
  } else if (mimeType.startsWith('video/') || folder === 'movies') {
    rootDir = 'Movies';
  } else if (mimeType.startsWith('audio/')) {
    rootDir = 'Music';
  } else if (folder === 'documents') {
    rootDir = 'Documents';
  }
  const cleanSub = sanitizeSubfolder(subfolder);
  return cleanSub ? `${rootDir}/${cleanSub}` : rootDir;
}

function stripDataUrlPrefix(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx !== -1) {
      return trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
    }
  }
  return trimmed.replace(/\s+/g, '');
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(stripDataUrlPrefix(reader.result));
      } else {
        reject(new Error('Failed to encode file data for export.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error || new Error('Failed to read export file data.'));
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

function isCancelError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /cancel|abort|dismiss/i.test(err);
  }
  const maybeErr = err as { message?: unknown; code?: unknown; name?: unknown };
  const text = `${String(maybeErr.message ?? '')} ${String(maybeErr.code ?? '')} ${String(maybeErr.name ?? '')}`;
  return /cancel|canceled|cancelled|abort|dismiss/i.test(text);
}

function isNoPickerError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybeErr = err as { message?: unknown; code?: unknown };
  const text = `${String(maybeErr.code ?? '')} ${String(maybeErr.message ?? '')}`;
  return /ERR_NO_DOCUMENT_PICKER|not implemented|unimplemented|plugin.*not available/i.test(text);
}

function getFriendlyErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return 'Could not complete file export.';
}

async function deleteCacheFileQuietly(cachePath: string): Promise<void> {
  try {
    await Filesystem.deleteFile({ path: cachePath, directory: Directory.Cache });
  } catch {
    // Cache is managed automatically by Android
  }
}

/**
 * Streams a Blob or base64 string into Capacitor's private Directory.Cache in
 * safe chunks so large 4K MP4 / PDF / PPTX exports never exhaust WebView RAM.
 * Requires zero Android storage permissions.
 */
async function writeExportDataToCache(
  data: Blob | string,
  cacheFilename: string
): Promise<{ cachePath: string; uri: string }> {
  const cachePath = `exports/${cacheFilename}`;

  if (data instanceof Blob) {
    if (data.size <= 0) {
      throw new Error('Cannot export an empty file.');
    }

    if (data.size <= BLOB_CHUNK_BYTES) {
      const base64 = await blobToBase64(data);
      const res = await Filesystem.writeFile({
        path: cachePath,
        data: base64,
        directory: Directory.Cache,
        recursive: true,
      });
      return { cachePath, uri: res.uri };
    }

    let firstUri = '';
    for (let offset = 0; offset < data.size; offset += BLOB_CHUNK_BYTES) {
      const slice = data.slice(offset, Math.min(data.size, offset + BLOB_CHUNK_BYTES));
      const chunkBase64 = await blobToBase64(slice);
      if (offset === 0) {
        const res = await Filesystem.writeFile({
          path: cachePath,
          data: chunkBase64,
          directory: Directory.Cache,
          recursive: true,
        });
        firstUri = res.uri;
      } else {
        await Filesystem.appendFile({
          path: cachePath,
          data: chunkBase64,
          directory: Directory.Cache,
        });
      }
    }
    if (!firstUri) {
      const stat = await Filesystem.getUri({ path: cachePath, directory: Directory.Cache });
      firstUri = stat.uri;
    }
    return { cachePath, uri: firstUri };
  }

  const base64 = stripDataUrlPrefix(data);
  if (!base64) {
    throw new Error('Cannot export an empty file.');
  }

  if (base64.length <= BASE64_CHUNK_CHARS) {
    const res = await Filesystem.writeFile({
      path: cachePath,
      data: base64,
      directory: Directory.Cache,
      recursive: true,
    });
    return { cachePath, uri: res.uri };
  }

  let firstUri = '';
  for (let offset = 0; offset < base64.length; offset += BASE64_CHUNK_CHARS) {
    const chunk = base64.slice(offset, offset + BASE64_CHUNK_CHARS);
    if (offset === 0) {
      const res = await Filesystem.writeFile({
        path: cachePath,
        data: chunk,
        directory: Directory.Cache,
        recursive: true,
      });
      firstUri = res.uri;
    } else {
      await Filesystem.appendFile({
        path: cachePath,
        data: chunk,
        directory: Directory.Cache,
      });
    }
  }
  if (!firstUri) {
    const stat = await Filesystem.getUri({ path: cachePath, directory: Directory.Cache });
    firstUri = stat.uri;
  }
  return { cachePath, uri: firstUri };
}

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
      const cacheFilename = makeAsciiCacheFilename(safeName, normalizedMime);
      const { cachePath, uri: cacheUri } = await writeExportDataToCache(data, cacheFilename);

      if (action === 'save') {
        // Primary modern Android flow (API 26–36+): open the native SAF Save-As file picker
        // (ACTION_CREATE_DOCUMENT) so the user picks the folder/filename and confirms the save.
        if (Capacitor.isPluginAvailable('DocumentSaver')) {
          try {
            const result = await DocumentSaver.saveFile({
              path: cacheUri,
              filename: safeName,
              mimeType: normalizedMime,
              initialFolder: androidFolder,
            });
            if (result.cancelled) {
              return { status: 'cancelled' };
            }
            if (result.saved) {
              return {
                status: 'saved',
                savedLocation: result.locationLabel || result.displayName || safeName,
              };
            }
            return { status: 'cancelled' };
          } catch (pickerErr) {
            if (isCancelError(pickerErr)) {
              await deleteCacheFileQuietly(cachePath);
              return { status: 'cancelled' };
            }
            if (!isNoPickerError(pickerErr)) {
              await deleteCacheFileQuietly(cachePath);
              return {
                status: 'error',
                message: getFriendlyErrorMessage(pickerErr),
              };
            }
            // Only fall through if the device literally has no document picker activity
          }
        }

        // Secondary fallback if DocumentSaver is missing (e.g. stripped ROM / older build)
        const compliantRelPath = buildCompliantMediaStoreRelativePath(
          normalizedMime,
          androidFolder,
          androidSubfolder
        );
        try {
          await FileSharer.save({
            filename: safeName,
            path: cacheUri,
            contentType: normalizedMime,
            title: title || safeName,
            android: {
              chooserTitle: 'Save file to device',
              saveDirectory: androidFolder,
              relativePath: compliantRelPath,
            },
          });
          await deleteCacheFileQuietly(cachePath);
          return {
            status: 'saved',
            savedLocation: `${compliantRelPath}/${safeName}`,
          };
        } catch (fallbackErr) {
          await deleteCacheFileQuietly(cachePath);
          if (isCancelError(fallbackErr)) {
            return { status: 'cancelled' };
          }
          return {
            status: 'error',
            message: getFriendlyErrorMessage(fallbackErr),
          };
        }
      }

      // action === 'share'
      // Prefer FileSharer.share() using the cached file URI because it preserves exact MIME types
      // (including video/mp4, .pptx, .docx, .svg, .webp), display filenames, ClipData, and URI grants.
      try {
        await FileSharer.share({
          filename: safeName,
          path: cacheUri,
          contentType: normalizedMime,
          title: title || safeName,
          android: {
            chooserTitle: 'Share or export file',
          },
        });
        return { status: 'shared' };
      } catch (fileSharerErr) {
        if (isCancelError(fileSharerErr)) {
          return { status: 'cancelled' };
        }
        // Fallback to official @capacitor/share plugin
        try {
          const canShare = await Share.canShare();
          if (!canShare.value) {
            return {
              status: 'error',
              message: 'Native sharing is not available on this device.',
            };
          }
          await Share.share({
            title: title || safeName,
            dialogTitle: 'Share or export file',
            files: [cacheUri],
          });
          return { status: 'shared' };
        } catch (shareErr) {
          if (isCancelError(shareErr)) {
            return { status: 'cancelled' };
          }
          return {
            status: 'error',
            message: getFriendlyErrorMessage(shareErr ?? fileSharerErr),
          };
        }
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
            if (isCancelError(shareErr)) {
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

    // Web Save to Files: open Save As file picker when supported, else trigger browser download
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
        if (isCancelError(pickerErr)) {
          return { status: 'cancelled' };
        }
        // If blocked inside an iframe or restricted context, fall through to <a download>
      }
    }

    triggerBlobDownload(blob, safeName);
    return { status: 'downloaded' };
  } catch (err) {
    if (isCancelError(err)) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: getFriendlyErrorMessage(err),
    };
  }
}
