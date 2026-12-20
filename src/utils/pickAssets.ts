import { Capacitor } from '@capacitor/core';
import { DocumentSaver } from './exportFile';

export const ASSET_FILE_ACCEPT =
  'image/*,image/svg+xml,video/*,.svg,.png,.jpg,.jpeg,.webp,.gif,.avif,.heic,.heif,.bmp,.mp4,.webm,.mov,.m4v,.mkv';

export const ASSET_MIME_TYPES = ['image/*', 'image/svg+xml', 'video/*'];

const IMAGE_EXT_RE = /\.(png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif|ico|tiff?)$/i;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|3gp|ogv)$/i;
const SVG_EXT_RE = /\.svg$/i;

export type AssetKind = 'svg' | 'video' | 'image' | 'unknown';

export function inferAssetKind(file: File): AssetKind {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const name = (file.name || '').toLowerCase();

  if (mime === 'image/svg+xml' || SVG_EXT_RE.test(name)) {
    return 'svg';
  }
  if (mime.startsWith('video/') || VIDEO_EXT_RE.test(name)) {
    return 'video';
  }
  if (mime.startsWith('image/') || IMAGE_EXT_RE.test(name)) {
    return 'image';
  }
  return 'unknown';
}

export function inferMimeFromFilename(name: string, fallback = ''): string {
  const cleanedFallback = fallback.split(';')[0].trim().toLowerCase();
  if (cleanedFallback && cleanedFallback !== 'application/octet-stream') {
    return cleanedFallback;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.jfif')) {
    return 'image/jpeg';
  }
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.heic')) return 'image/heic';
  if (lower.endsWith('.heif')) return 'image/heif';
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  return cleanedFallback;
}

export type NativePickAssetsResult =
  | { status: 'picked'; files: File[]; cleanup: () => Promise<void> }
  | { status: 'cancelled' }
  | { status: 'unavailable' }
  | { status: 'error'; message: string };

export function shouldUseNativeAssetPicker(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('DocumentSaver');
}

function isUnavailablePickerError(err: unknown): boolean {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err ?? '');
  const combined = `${code} ${message}`.toLowerCase();
  return (
    combined.includes('err_no_document_picker') ||
    combined.includes('unimplemented') ||
    combined.includes('not implemented') ||
    combined.includes('does not have web implementation')
  );
}

export async function pickAssetsNative(): Promise<NativePickAssetsResult> {
  if (!shouldUseNativeAssetPicker()) {
    return { status: 'unavailable' };
  }

  try {
    const result = await DocumentSaver.pickFiles({
      multiple: true,
      mimeTypes: ASSET_MIME_TYPES,
    });

    if (result.cancelled || !Array.isArray(result.files) || result.files.length === 0) {
      return { status: 'cancelled' };
    }

    const tempPaths = result.files.map((item) => item.uri || item.path).filter(Boolean);
    const cleanup = async () => {
      if (tempPaths.length === 0) return;
      try {
        await DocumentSaver.deleteTempFiles({ paths: tempPaths });
      } catch {
        // Android manages cache automatically if cleanup fails
      }
    };

    const files: File[] = [];
    for (const item of result.files) {
      const sourceRef = item.uri || item.path;
      if (!sourceRef) continue;
      const webUrl = Capacitor.convertFileSrc(sourceRef);
      const response = await fetch(webUrl);
      if (!response.ok) {
        continue;
      }
      const blob = await response.blob();
      const mimeType = inferMimeFromFilename(item.name, item.mimeType || blob.type);
      files.push(new File([blob], item.name, { type: mimeType }));
    }

    if (files.length === 0) {
      await cleanup();
      return { status: 'error', message: 'Could not read the selected file(s).' };
    }

    return { status: 'picked', files, cleanup };
  } catch (err) {
    if (isUnavailablePickerError(err)) {
      return { status: 'unavailable' };
    }
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Could not open the device file picker.';
    return { status: 'error', message };
  }
}
