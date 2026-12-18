import { ensureAllDocumentImagesLoaded } from '../engine/canvasRenderer';
import {
  compileDocumentToSvgString,
  renderDocumentToExportCanvas,
} from '../engine/exportEngine';
import { ensureDocumentVideosLoaded } from '../engine/videoCache';
import { DesignDocument, ExportFormat } from '../types/studio';
import {
  embedJpegMetadata,
  embedPngMetadata,
  embedWebpMetadata,
  formatAttributionsText,
  formatAuthorsText,
  getDocumentAttributions,
} from './exportMetadata';
import {
  renderMp4VideoBlob,
  VideoCompressionPreset,
  VideoResolutionPreset,
} from './mp4Exporter';

export interface ExporterOptions {
  scale?: number;
  quality?: number;
  transparent?: boolean;
  includeBleedAndCropMarks?: boolean;
  resolution?: VideoResolutionPreset;
  fps?: 24 | 30 | 60;
  compression?: VideoCompressionPreset;
  perSlideDurationSec?: number;
  onProgress?: (progress: number, statusText?: string) => void;
}

export interface ExporterRegistration {
  extension: string;
  mimeType: string;
  handler: (doc: DesignDocument, options?: ExporterOptions) => Promise<Blob>;
}

const CORS_TAINT_MESSAGE =
  'Não foi possível exportar: uma imagem externa bloqueou a leitura do canvas por restrição CORS (canvas tainted). Substitua a imagem ou envie um arquivo local.';

function isTaintedCanvasError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'SecurityError') return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /tainted|cross-origin|securityerror/i.test(msg);
}

function getAllPageDocs(doc: DesignDocument, forceOpaque: boolean): DesignDocument[] {
  const activeIdx = doc.activePageIndex ?? 0;
  if (doc.pages && doc.pages.length > 0) {
    return doc.pages.map((page, idx) =>
      idx === activeIdx
        ? {
            ...doc,
            transparentBackground: forceOpaque ? false : doc.transparentBackground,
          }
        : {
            ...doc,
            background: page.background,
            transparentBackground: forceOpaque ? false : doc.transparentBackground,
            layers: page.layers,
          }
    );
  }
  return [
    {
      ...doc,
      transparentBackground: forceOpaque ? false : doc.transparentBackground,
    },
  ];
}

async function prepareRenderEnvironment(docs: DesignDocument[]): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  await Promise.all([
    ...docs.map((pageDoc) => ensureAllDocumentImagesLoaded(pageDoc, true)),
    ...docs.map((pageDoc) => ensureDocumentVideosLoaded(pageDoc)),
  ]);
}

async function canvasToBlobSafe(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  try {
    return await new Promise<Blob>((resolve, reject) => {
      try {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Falha ao codificar a imagem a partir do canvas.'));
            }
          },
          mimeType,
          quality
        );
      } catch (innerErr) {
        reject(innerErr);
      }
    });
  } catch (err) {
    if (isTaintedCanvasError(err)) {
      throw new Error(CORS_TAINT_MESSAGE);
    }
    throw err instanceof Error ? err : new Error(String(err));
  }
}

function canvasToDataUrlSafe(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): string {
  try {
    return canvas.toDataURL(mimeType, quality);
  } catch (err) {
    if (isTaintedCanvasError(err)) {
      throw new Error(CORS_TAINT_MESSAGE);
    }
    throw err instanceof Error ? err : new Error(String(err));
  }
}

async function renderRasterBlob(
  doc: DesignDocument,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  options: ExporterOptions = {}
): Promise<Blob> {
  const scale = Math.max(1, Math.min(3, Math.round(options.scale ?? 1)));
  const quality = Math.max(0.1, Math.min(1, options.quality ?? 0.92));
  const isJpeg = mimeType === 'image/jpeg';

  const exportDoc: DesignDocument = {
    ...doc,
    transparentBackground: isJpeg ? false : Boolean(options.transparent),
  };

  await prepareRenderEnvironment([exportDoc]);

  const canvas = renderDocumentToExportCanvas(
    exportDoc,
    scale,
    isJpeg,
    Boolean(options.includeBleedAndCropMarks)
  );

  const rawBlob = await canvasToBlobSafe(
    canvas,
    mimeType,
    mimeType === 'image/png' ? undefined : quality
  );

  if (mimeType === 'image/png') return embedPngMetadata(rawBlob, doc);
  if (mimeType === 'image/jpeg') return embedJpegMetadata(rawBlob, doc);
  return embedWebpMetadata(rawBlob, doc);
}

async function renderSvgBlob(
  doc: DesignDocument,
  options: ExporterOptions = {}
): Promise<Blob> {
  const scale = Math.max(1, Math.min(3, Math.round(options.scale ?? 1)));
  const exportDoc: DesignDocument = {
    ...doc,
    transparentBackground: options.transparent ?? doc.transparentBackground,
  };

  await prepareRenderEnvironment([exportDoc]);

  let svg = compileDocumentToSvgString(exportDoc);
  if (scale !== 1) {
    const scaledW = Math.max(1, Math.round(exportDoc.width * scale));
    const scaledH = Math.max(1, Math.round(exportDoc.height * scale));
    svg = svg.replace(
      /(<svg\b[^>]*?)\bwidth="[^"]*"\s+height="[^"]*"/,
      `$1width="${scaledW}" height="${scaledH}"`
    );
  }

  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}

async function renderPdfBlob(
  doc: DesignDocument,
  options: ExporterOptions = {}
): Promise<Blob> {
  const pageDocs = getAllPageDocs(doc, true);
  await prepareRenderEnvironment(pageDocs);

  const pdfScale = Math.max(1, Math.min(3, options.scale ?? 2));
  const quality = Math.max(0.4, Math.min(1, options.quality ?? 0.92));
  const includeBleed = Boolean(options.includeBleedAndCropMarks);

  const { jsPDF } = await import('jspdf');
  let pdf: InstanceType<typeof jsPDF> | null = null;

  for (let i = 0; i < pageDocs.length; i++) {
    const pageDoc = pageDocs[i];
    const canvas = renderDocumentToExportCanvas(pageDoc, pdfScale, true, includeBleed);
    const dataUrl = canvasToDataUrlSafe(canvas, 'image/jpeg', quality);

    const ptW = +(Math.max(72, (canvas.width / pdfScale) * 0.75)).toFixed(2);
    const ptH = +(Math.max(72, (canvas.height / pdfScale) * 0.75)).toFixed(2);
    const orientation = ptW >= ptH ? 'landscape' : 'portrait';

    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [ptW, ptH],
        compress: true,
      });
    } else {
      pdf.addPage([ptW, ptH], orientation);
    }

    pdf.addImage(dataUrl, 'JPEG', 0, 0, ptW, ptH, undefined, 'FAST');
  }

  if (!pdf) {
    throw new Error('Nenhuma página disponível para gerar o PDF.');
  }

  const attrsText = formatAttributionsText(doc);
  pdf.setProperties({
    title: doc.title || 'Projeto LumaCanvas',
    author: formatAuthorsText(doc),
    subject: attrsText ? `Credits: ${attrsText}` : 'Created with LumaCanvas Studio',
    keywords: getDocumentAttributions(doc)
      .map((a) => `${a.title} (${a.licenseBadge})`)
      .join(', '),
    creator: 'LumaCanvas Studio',
  });

  return pdf.output('blob');
}

async function renderPptxBlob(
  doc: DesignDocument,
  options: ExporterOptions = {}
): Promise<Blob> {
  const pageDocs = getAllPageDocs(doc, true);
  await prepareRenderEnvironment(pageDocs);

  const pptxScale = Math.max(1, Math.min(3, options.scale ?? 2));
  const quality = Math.max(0.4, Math.min(1, options.quality ?? 0.92));

  const PptxGenModule = await import('pptxgenjs');
  const PptxGenJS = PptxGenModule.default;
  const pres = new PptxGenJS();
  pres.title = doc.title || 'Projeto LumaCanvas';
  pres.author = formatAuthorsText(doc);
  const attrsText = formatAttributionsText(doc);
  pres.subject = attrsText ? `Credits: ${attrsText}` : 'Created with LumaCanvas Studio';
  if (attrsText) {
    pres.company = attrsText.slice(0, 200);
  }

  const baseW = Math.max(1, doc.width);
  const baseH = Math.max(1, doc.height);
  const aspect = baseW / baseH;
  const slideW = aspect >= 1 ? 10 : +(7.5 * aspect).toFixed(3);
  const slideH = aspect >= 1 ? +(10 / aspect).toFixed(3) : 7.5;

  pres.defineLayout({
    name: 'LUMACANVAS_CUSTOM',
    width: slideW,
    height: slideH,
  });
  pres.layout = 'LUMACANVAS_CUSTOM';

  for (const pageDoc of pageDocs) {
    const canvas = renderDocumentToExportCanvas(pageDoc, pptxScale, true, false);
    const dataUrl = canvasToDataUrlSafe(canvas, 'image/jpeg', quality);
    const slide = pres.addSlide();
    slide.addImage({
      data: dataUrl,
      x: 0,
      y: 0,
      w: slideW,
      h: slideH,
    });
  }

  const output = await pres.write({ outputType: 'blob' });
  if (output instanceof Blob) {
    return new Blob([output], {
      type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });
  }
  return new Blob([output as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

async function renderDocxBlob(
  doc: DesignDocument,
  options: ExporterOptions = {}
): Promise<Blob> {
  const pageDocs = getAllPageDocs(doc, true);
  await prepareRenderEnvironment(pageDocs);

  const docxScale = Math.max(1, Math.min(3, options.scale ?? 2));
  const { Document, ImageRun, Packer, PageOrientation, Paragraph } = await import('docx');

  const sections = await Promise.all(
    pageDocs.map(async (pageDoc) => {
      const canvas = renderDocumentToExportCanvas(pageDoc, docxScale, true, false);
      const pngBlob = await canvasToBlobSafe(canvas, 'image/png');
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

      const aspect = Math.max(0.1, pageDoc.width / Math.max(1, pageDoc.height));
      const maxDimPx = 792; // 8.25 in at 96 DPI
      const imgPxW =
        aspect >= 1 ? maxDimPx : Math.max(120, Math.round(maxDimPx * aspect));
      const imgPxH =
        aspect >= 1 ? Math.max(120, Math.round(maxDimPx / aspect)) : maxDimPx;

      // 1 px at 96 DPI = 15 twips (1440 twips/in / 96 px/in)
      const twipsW = Math.round(imgPxW * 15);
      const twipsH = Math.round(imgPxH * 15);

      return {
        properties: {
          page: {
            margin: { top: 0, right: 0, bottom: 0, left: 0 },
            size: {
              width: twipsW,
              height: twipsH,
              orientation:
                twipsW >= twipsH
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
          },
        },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0 },
            children: [
              new ImageRun({
                type: 'png',
                data: pngBytes,
                transformation: {
                  width: imgPxW,
                  height: imgPxH,
                },
              }),
            ],
          }),
        ],
      };
    })
  );

  const attrsText = formatAttributionsText(doc);
  const wordDoc = new Document({
    title: doc.title || 'Projeto LumaCanvas',
    creator: formatAuthorsText(doc),
    description: attrsText ? `Attributions: ${attrsText}` : 'Created with LumaCanvas Studio',
    sections,
  });

  const blob = await Packer.toBlob(wordDoc);
  return new Blob([blob], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

async function renderProjectJsonBlob(doc: DesignDocument): Promise<Blob> {
  const json = JSON.stringify(doc, null, 2);
  return new Blob([json], { type: 'application/json' });
}

export const EXPORTERS: Record<ExportFormat, ExporterRegistration> = {
  png: {
    extension: 'png',
    mimeType: 'image/png',
    handler: (doc, options) => renderRasterBlob(doc, 'image/png', options),
  },
  jpeg: {
    extension: 'jpg',
    mimeType: 'image/jpeg',
    handler: (doc, options) => renderRasterBlob(doc, 'image/jpeg', options),
  },
  webp: {
    extension: 'webp',
    mimeType: 'image/webp',
    handler: (doc, options) => renderRasterBlob(doc, 'image/webp', options),
  },
  svg: {
    extension: 'svg',
    mimeType: 'image/svg+xml',
    handler: (doc, options) => renderSvgBlob(doc, options),
  },
  pdf: {
    extension: 'pdf',
    mimeType: 'application/pdf',
    handler: (doc, options) => renderPdfBlob(doc, options),
  },
  docx: {
    extension: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    handler: (doc, options) => renderDocxBlob(doc, options),
  },
  pptx: {
    extension: 'pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    handler: (doc, options) => renderPptxBlob(doc, options),
  },
  mp4: {
    extension: 'mp4',
    mimeType: 'video/mp4',
    handler: (doc, options) =>
      renderMp4VideoBlob(doc, {
        resolution: options?.resolution ?? '1080p',
        fps: options?.fps ?? 30,
        compression: options?.compression ?? 'balanced',
        perSlideDurationSec: options?.perSlideDurationSec ?? 4,
        onProgress: options?.onProgress,
      }),
  },
  json: {
    extension: 'json',
    mimeType: 'application/json',
    handler: (doc) => renderProjectJsonBlob(doc),
  },
};

export function buildDefaultExportFilename(extension: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase() || 'bin';
  return `projeto-${year}${month}${day}-${hours}${minutes}.${cleanExt}`;
}

export async function exportWithRegistry(
  doc: DesignDocument,
  format: ExportFormat,
  options?: ExporterOptions
): Promise<{ blob: Blob; filename: string; mimeType: string; extension: string }> {
  const entry = EXPORTERS[format];
  if (!entry) {
    throw new Error(`Formato de exportação não suportado: ${format}`);
  }
  const blob = await entry.handler(doc, options);
  return {
    blob,
    extension: entry.extension,
    mimeType: entry.mimeType,
    filename: buildDefaultExportFilename(entry.extension),
  };
}
