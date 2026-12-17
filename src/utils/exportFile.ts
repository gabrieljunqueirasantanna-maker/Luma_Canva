import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export interface ExportFileParams {
  data: Blob | string;
  filename: string;
  mimeType: string;
  title?: string;
}

export interface ExportFileResult {
  status: 'shared' | 'cancelled' | 'downloaded' | 'error';
  message?: string;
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

export async function exportFile({
  data,
  filename,
  mimeType,
  title,
}: ExportFileParams): Promise<ExportFileResult> {
  try {
    const safeName = sanitizeExportFilename(filename, mimeType);

    if (Capacitor.isNativePlatform()) {
      const base64Data =
        data instanceof Blob ? await blobToBase64(data) : stripDataUrlPrefix(data);

      if (!base64Data) {
        return {
          status: 'error',
          message: 'Arquivo vazio para exportação.',
        };
      }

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
          dialogTitle: 'Exportar arquivo',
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

    const blob = data instanceof Blob ? data : stringToBlob(data, mimeType);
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
