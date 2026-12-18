import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { ensureAllDocumentImagesLoaded } from '../engine/canvasRenderer';
import {
  renderAnimatedSlideToCanvas,
  renderPageTransitionFrame,
} from '../engine/presentationEngine';
import {
  collectDocumentVideoLayers,
  computeEffectiveSlideDurationSec,
  ensureDocumentVideosLoaded,
  getCachedVideoSource,
  seekVideoElement,
} from '../engine/videoCache';
import { DesignDocument, DesignPage } from '../types/studio';
import { buildXmpPacket, getDocumentAttributions } from './exportMetadata';

export type VideoResolutionPreset = '480p' | '720p' | '1080p' | '1440p' | '2160p';
export type VideoCompressionPreset = 'compact' | 'balanced' | 'high' | 'max';

export interface Mp4ExportOptions {
  resolution?: VideoResolutionPreset;
  fps?: 24 | 30 | 60;
  compression?: VideoCompressionPreset;
  perSlideDurationSec?: number;
  onProgress?: (progress: number, statusText?: string) => void;
}

export const VIDEO_RESOLUTION_SPECS: Record<
  VideoResolutionPreset,
  { label: string; badge: string; longEdge: number }
> = {
  '480p': { label: '480p SD', badge: 'Smallest', longEdge: 854 },
  '720p': { label: '720p HD', badge: 'Social Fast', longEdge: 1280 },
  '1080p': { label: '1080p Full HD', badge: 'Recommended', longEdge: 1920 },
  '1440p': { label: '1440p 2K QHD', badge: 'Crisp Detail', longEdge: 2560 },
  '2160p': { label: '2160p 4K UHD', badge: 'Ultra 4K', longEdge: 3840 },
};

export const VIDEO_COMPRESSION_SPECS: Record<
  VideoCompressionPreset,
  { label: string; desc: string; bitsPerPixelPerSec: number }
> = {
  compact: { label: 'Compact', desc: 'Smallest file size · Fast sharing', bitsPerPixelPerSec: 0.06 },
  balanced: { label: 'Balanced', desc: 'Canva Standard · Great clarity', bitsPerPixelPerSec: 0.11 },
  high: { label: 'High Quality', desc: 'Sharp edges & smooth motion', bitsPerPixelPerSec: 0.18 },
  max: { label: 'Studio Master', desc: 'Maximum bitrate · Near lossless', bitsPerPixelPerSec: 0.28 },
};

export function computeExportVideoDimensions(
  docWidth: number,
  docHeight: number,
  resolution: VideoResolutionPreset
): { width: number; height: number } {
  const longEdge = VIDEO_RESOLUTION_SPECS[resolution]?.longEdge ?? 1920;
  const dw = Math.max(16, docWidth);
  const dh = Math.max(16, docHeight);
  const scale = longEdge / Math.max(dw, dh);
  // H.264 requires even pixel dimensions
  const w = Math.max(64, Math.round((dw * scale) / 2) * 2);
  const h = Math.max(64, Math.round((dh * scale) / 2) * 2);
  return { width: w, height: h };
}

export function buildDocumentPagesForExport(doc: DesignDocument): DesignPage[] {
  const activeIdx = doc.activePageIndex ?? 0;
  if (doc.pages && doc.pages.length > 0) {
    return doc.pages.map((p, idx) =>
      idx === activeIdx
        ? {
            ...p,
            background: doc.background,
            transparentBackground: false,
            layers: doc.layers,
            transition: doc.activeTransition ?? p.transition,
            durationSec: doc.pageDurationSec ?? p.durationSec,
          }
        : {
            ...p,
            transparentBackground: false,
          }
    );
  }
  return [
    {
      id: 'page-1',
      title: doc.title || 'Slide 1',
      background: doc.background,
      transparentBackground: false,
      layers: doc.layers,
      transition: doc.activeTransition,
      durationSec: doc.pageDurationSec,
      animationPresetId: doc.pageAnimationPresetId,
    },
  ];
}

export function computeVideoTimelineSummary(
  doc: DesignDocument,
  perSlideDurationSec: number
): {
  slideDurationsSec: number[];
  totalDurationSec: number;
} {
  const pages = buildDocumentPagesForExport(doc);
  const slideDurationsSec = pages.map((page) =>
    computeEffectiveSlideDurationSec(page.layers, perSlideDurationSec, undefined)
  );
  const totalDurationSec = slideDurationsSec.reduce((sum, s) => sum + s, 0);
  return { slideDurationsSec, totalDurationSec };
}

async function syncSlideVideosAtTime(page: DesignPage, localTimeSec: number): Promise<void> {
  const docLike: DesignDocument = {
    id: page.id,
    title: page.title,
    width: 1000,
    height: 1000,
    background: page.background,
    transparentBackground: false,
    layers: page.layers,
    updatedAt: 0,
  };
  const vids = collectDocumentVideoLayers(docLike);
  await Promise.all(
    vids.map(async (layer) => {
      if (!layer.visible || layer.opacity <= 0.01) return;
      const el = getCachedVideoSource(layer);
      if (!el) return;
      const start = Math.max(0, layer.trimStartSec || 0);
      const end = layer.trimEndSec > start ? layer.trimEndSec : layer.durationSec || 4;
      const span = Math.max(0.1, end - start);
      const pos = layer.loop
        ? start + (localTimeSec % span)
        : start + Math.min(Math.max(0, span - 0.02), localTimeSec);
      await seekVideoElement(el, pos);
    })
  );
}

// Adobe XMP UUID: BE7ACFCB-97A9-42E8-9C71-999491E3AFAC
const XMP_UUID_BYTES = new Uint8Array([
  0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8,
  0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac,
]);

function appendMp4XmpUuidBox(mp4Buffer: ArrayBuffer, doc: DesignDocument): ArrayBuffer {
  const attrs = getDocumentAttributions(doc);
  if (attrs.length === 0) return mp4Buffer;
  const xmpBytes = new TextEncoder().encode(buildXmpPacket(doc));
  const boxSize = 8 + 16 + xmpBytes.length;
  const box = new Uint8Array(boxSize);
  const view = new DataView(box.buffer);
  view.setUint32(0, boxSize, false);
  box[4] = 0x75; // 'u'
  box[5] = 0x75; // 'u'
  box[6] = 0x69; // 'i'
  box[7] = 0x64; // 'd'
  box.set(XMP_UUID_BYTES, 8);
  box.set(xmpBytes, 24);

  const combined = new Uint8Array(mp4Buffer.byteLength + boxSize);
  combined.set(new Uint8Array(mp4Buffer), 0);
  combined.set(box, mp4Buffer.byteLength);
  return combined.buffer;
}

async function pickSupportedAvcConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoEncoder.isConfigSupported !== 'function') {
    return null;
  }
  const pixelCount = width * height;
  // Level 5.1 covers 4K, Level 4.2/4.0 covers 1080p, Level 3.1 covers 720p/480p
  const codecs =
    pixelCount > 2100000
      ? ['avc1.640033', 'avc1.4d0033', 'avc1.420033', 'avc1.64002a']
      : ['avc1.640028', 'avc1.4d0028', 'avc1.42001f', 'avc1.42E01E'];

  for (const codec of codecs) {
    const cfg: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: Math.round(bitrate),
      framerate: fps,
    };
    try {
      const check = await VideoEncoder.isConfigSupported(cfg);
      if (check.supported) return cfg;
    } catch {
      // Try next profile
    }
  }
  return null;
}

export async function renderMp4VideoBlob(
  doc: DesignDocument,
  options: Mp4ExportOptions = {}
): Promise<Blob> {
  const resolution = options.resolution ?? '1080p';
  const fps = options.fps ?? 30;
  const compression = options.compression ?? 'balanced';
  const perSlideDurationSec = Math.max(1, Math.min(60, options.perSlideDurationSec ?? 4));
  const onProgress = options.onProgress;

  onProgress?.(0.02, 'Loading images, fonts & videos...');

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const pages = buildDocumentPagesForExport(doc);
  const pageDocs: DesignDocument[] = pages.map((p) => ({
    ...doc,
    background: p.background,
    transparentBackground: false,
    layers: p.layers,
  }));

  await Promise.all([
    ...pageDocs.map((pd) => ensureAllDocumentImagesLoaded(pd, true)),
    ...pageDocs.map((pd) => ensureDocumentVideosLoaded(pd)),
  ]);

  const { width, height } = computeExportVideoDimensions(doc.width, doc.height, resolution);
  const bpp = VIDEO_COMPRESSION_SPECS[compression]?.bitsPerPixelPerSec ?? 0.11;
  const targetBitrate = Math.max(800_000, Math.min(45_000_000, width * height * bpp * (fps / 30)));

  const { slideDurationsSec, totalDurationSec } = computeVideoTimelineSummary(
    doc,
    perSlideDurationSec
  );
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = width;
  renderCanvas.height = height;
  const rctx = renderCanvas.getContext('2d');
  if (!rctx) throw new Error('Canvas 2D context unavailable for video export.');

  // Helper canvases for slide transitions (from / to)
  const fromCanvas = document.createElement('canvas');
  fromCanvas.width = width;
  fromCanvas.height = height;
  const fctx = fromCanvas.getContext('2d')!;

  const toCanvas = document.createElement('canvas');
  toCanvas.width = width;
  toCanvas.height = height;
  const tctx = toCanvas.getContext('2d')!;

  const scaleX = width / Math.max(1, doc.width);
  const scaleY = height / Math.max(1, doc.height);

  // Build lookup boundaries for slides
  const slideStarts: number[] = [];
  let accum = 0;
  for (let i = 0; i < pages.length; i++) {
    slideStarts.push(accum);
    accum += slideDurationsSec[i];
  }

  const drawFrameAtTime = async (timeSec: number) => {
    let slideIdx = pages.length - 1;
    for (let i = 0; i < pages.length; i++) {
      if (timeSec < slideStarts[i] + slideDurationsSec[i]) {
        slideIdx = i;
        break;
      }
    }

    const page = pages[slideIdx];
    const localSec = Math.max(0, timeSec - slideStarts[slideIdx]);
    const localMs = localSec * 1000;
    const prevPage = slideIdx > 0 ? pages[slideIdx - 1] : null;
    const transition = page.transition;
    const transMs =
      prevPage && transition && transition.kind !== 'none'
        ? Math.min(transition.durationMs || 700, slideDurationsSec[slideIdx] * 600)
        : 0;

    if (prevPage && transition && transition.kind !== 'none' && localMs < transMs) {
      await Promise.all([
        syncSlideVideosAtTime(prevPage, slideDurationsSec[slideIdx - 1]),
        syncSlideVideosAtTime(page, localSec),
      ]);

      fctx.save();
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.fillStyle = '#FFFFFF';
      fctx.fillRect(0, 0, width, height);
      fctx.scale(scaleX, scaleY);
      renderAnimatedSlideToCanvas(fctx, {
        docWidth: doc.width,
        docHeight: doc.height,
        page: prevPage,
        elapsedMs: slideDurationsSec[slideIdx - 1] * 1000,
      });
      fctx.restore();

      tctx.save();
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.fillStyle = '#FFFFFF';
      tctx.fillRect(0, 0, width, height);
      tctx.scale(scaleX, scaleY);
      renderAnimatedSlideToCanvas(tctx, {
        docWidth: doc.width,
        docHeight: doc.height,
        page,
        elapsedMs: localMs,
      });
      tctx.restore();

      rctx.save();
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.fillStyle = '#FFFFFF';
      rctx.fillRect(0, 0, width, height);
      rctx.scale(scaleX, scaleY);
      renderPageTransitionFrame(
        rctx,
        doc.width,
        doc.height,
        fromCanvas,
        toCanvas,
        prevPage,
        page,
        Math.min(1, localMs / Math.max(1, transMs)),
        transition,
        false
      );
      rctx.restore();
    } else {
      await syncSlideVideosAtTime(page, localSec);
      rctx.save();
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.fillStyle = '#FFFFFF';
      rctx.fillRect(0, 0, width, height);
      rctx.scale(scaleX, scaleY);
      renderAnimatedSlideToCanvas(rctx, {
        docWidth: doc.width,
        docHeight: doc.height,
        page,
        elapsedMs: localMs,
      });
      rctx.restore();
    }
  };

  const encoderConfig = await pickSupportedAvcConfig(width, height, fps, targetBitrate);

  if (encoderConfig && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width,
        height,
      },
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    let encoderError: Error | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });
    encoder.configure(encoderConfig);

    const frameDurationUs = Math.round(1_000_000 / fps);
    for (let f = 0; f < totalFrames; f++) {
      if (encoderError) throw encoderError;
      const tSec = f / fps;
      await drawFrameAtTime(tSec);

      // Avoid overflowing encoder queue on high-res 4K exports
      while (encoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 4));
      }

      const timestampUs = f * frameDurationUs;
      const vf = new VideoFrame(renderCanvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });
      const isKeyFrame = f === 0 || f % Math.max(1, fps * 2) === 0;
      encoder.encode(vf, { keyFrame: isKeyFrame });
      vf.close();

      if (f % 3 === 0 || f === totalFrames - 1) {
        onProgress?.(
          0.08 + 0.88 * ((f + 1) / totalFrames),
          `Encoding ${resolution.toUpperCase()} (${f + 1}/${totalFrames} frames)`
        );
      }
    }

    await encoder.flush();
    encoder.close();
    if (encoderError) throw encoderError;

    muxer.finalize();
    onProgress?.(0.99, 'Finalizing MP4 container...');
    const finalBuf = appendMp4XmpUuidBox(target.buffer, doc);
    return new Blob([finalBuf], { type: 'video/mp4' });
  }

  // Fallback for environments without WebCodecs H.264: real-time MediaRecorder
  if (typeof renderCanvas.captureStream === 'function' && typeof MediaRecorder !== 'undefined') {
    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const pickedMime =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const stream = renderCanvas.captureStream(fps);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: pickedMime,
      videoBitsPerSecond: Math.round(targetBitrate),
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: pickedMime.split(';')[0] || 'video/mp4' }));
    });
    recorder.start(200);

    const startWall = performance.now();
    for (let f = 0; f < totalFrames; f++) {
      const tSec = f / fps;
      await drawFrameAtTime(tSec);
      const targetWall = startWall + tSec * 1000;
      const waitMs = Math.max(0, targetWall - performance.now());
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
      onProgress?.(
        0.08 + 0.88 * ((f + 1) / totalFrames),
        `Recording frame ${f + 1}/${totalFrames}`
      );
    }
    recorder.stop();
    const outBlob = await donePromise;
    return pickedMime.includes('mp4') ? outBlob : new Blob([outBlob], { type: 'video/mp4' });
  }

  throw new Error('MP4 video encoding is not supported by this browser/WebView.');
}
