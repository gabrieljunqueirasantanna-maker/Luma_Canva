import { getMediaBlob, saveMediaBlob } from '../services/storage';
import { DesignDocument, LayerItem, VideoLayer } from '../types/studio';

interface CachedVideoEntry {
  mediaId: string;
  video: HTMLVideoElement;
  objectUrl: string | null;
  ready: boolean;
  durationSec: number;
  loading: Promise<void> | null;
}

const videoCache = new Map<string, CachedVideoEntry>();

function collectVideoLayersFromList(layers: LayerItem[], out: VideoLayer[]): void {
  for (const l of layers) {
    if (l.type === 'video') {
      out.push(l);
    } else if (l.type === 'group') {
      collectVideoLayersFromList(l.children, out);
    }
  }
}

export function collectDocumentVideoLayers(doc: DesignDocument): VideoLayer[] {
  const out: VideoLayer[] = [];
  collectVideoLayersFromList(doc.layers, out);
  return out;
}

export function createPosterFromVideo(
  video: HTMLVideoElement,
  maxSide = 640
): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 360;
  const scale = Math.min(1, maxSide / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  try {
    ctx.drawImage(video, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.84);
  } catch {
    return '';
  }
}

export async function probeAndStoreVideoFile(file: File): Promise<{
  mediaId: string;
  durationSec: number;
  naturalWidth: number;
  naturalHeight: number;
  posterDataUrl: string;
}> {
  const mediaId = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const mime = file.type || 'video/mp4';

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };
    const timer = window.setTimeout(() => done(), 8000);
    video.onloadeddata = () => done();
    video.onerror = () => done(new Error('Could not decode video file'));
    video.load();
  });

  const rawDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 4;
  const naturalWidth = video.videoWidth || 1280;
  const naturalHeight = video.videoHeight || 720;

  await saveMediaBlob({
    id: mediaId,
    mimeType: mime,
    blob: file,
    durationSec: rawDuration,
    width: naturalWidth,
    height: naturalHeight,
    updatedAt: Date.now(),
  });

  // Seek briefly forward so black first-frame fades still yield a meaningful poster thumbnail
  const posterSeekTime = Math.min(0.25, rawDuration * 0.15);
  await seekVideoElement(video, posterSeekTime);
  const posterDataUrl = createPosterFromVideo(video);
  await seekVideoElement(video, 0);

  videoCache.set(mediaId, {
    mediaId,
    video,
    objectUrl,
    ready: video.readyState >= 2,
    durationSec: rawDuration,
    loading: null,
  });

  return {
    mediaId,
    durationSec: rawDuration,
    naturalWidth,
    naturalHeight,
    posterDataUrl,
  };
}

async function hydrateVideoEntry(layer: VideoLayer, onReady?: () => void): Promise<void> {
  const existing = videoCache.get(layer.mediaId);
  if (existing?.loading) {
    await existing.loading;
    return;
  }

  const video = existing?.video ?? document.createElement('video');
  video.muted = layer.muted;
  video.loop = layer.loop;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';

  const entry: CachedVideoEntry = existing ?? {
    mediaId: layer.mediaId,
    video,
    objectUrl: null,
    ready: false,
    durationSec: layer.durationSec || 4,
    loading: null,
  };

  const promise = (async () => {
    try {
      let src = entry.objectUrl;
      if (!src) {
        const stored = await getMediaBlob(layer.mediaId);
        if (stored?.blob) {
          src = URL.createObjectURL(stored.blob);
          entry.objectUrl = src;
        } else if (layer.srcUrl) {
          src = layer.srcUrl;
        }
      }
      if (!src) return;

      if (video.src !== src) {
        video.src = src;
      }

      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          resolve();
        };
        const timer = window.setTimeout(finish, 7000);
        if (video.readyState >= 2) {
          finish();
          return;
        }
        video.addEventListener('loadeddata', finish, { once: true });
        video.addEventListener('error', finish, { once: true });
        video.load();
      });

      entry.ready = video.readyState >= 2;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        entry.durationSec = video.duration;
      }
      if (entry.ready) {
        onReady?.();
      }
    } finally {
      entry.loading = null;
    }
  })();

  entry.loading = promise;
  videoCache.set(layer.mediaId, entry);
  await promise;
}

export function getCachedVideoSource(
  layer: VideoLayer,
  onReady?: () => void
): HTMLVideoElement | null {
  const entry = videoCache.get(layer.mediaId);
  if (entry && entry.ready && entry.video.readyState >= 2 && !entry.video.error) {
    return entry.video;
  }
  if (!entry || !entry.loading) {
    void hydrateVideoEntry(layer, onReady);
  }
  return entry?.video && entry.video.readyState >= 2 ? entry.video : null;
}

export async function ensureDocumentVideosLoaded(doc: DesignDocument): Promise<void> {
  const videos = collectDocumentVideoLayers(doc);
  await Promise.all(
    videos.map(async (layer) => {
      const existing = videoCache.get(layer.mediaId);
      if (existing?.ready && existing.video.readyState >= 2 && !existing.video.error) {
        return;
      }
      await hydrateVideoEntry(layer);
    })
  );
}

export async function seekVideoElement(
  video: HTMLVideoElement,
  targetTimeSec: number
): Promise<void> {
  if (!video || video.readyState < 1) return;
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.02), targetTimeSec));
  if (Math.abs(video.currentTime - clamped) < 0.015 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, 900);
    video.addEventListener('seeked', finish, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
}

export function computeEffectiveSlideDurationSec(
  layers: LayerItem[],
  defaultPerSlideSec: number,
  explicitPageDurationSec?: number
): number {
  const baseDur =
    explicitPageDurationSec && explicitPageDurationSec > 0
      ? explicitPageDurationSec
      : defaultPerSlideSec;
  const vids: VideoLayer[] = [];
  collectVideoLayersFromList(layers, vids);
  const visibleVids = vids.filter((v) => v.visible && v.opacity > 0.01);
  if (visibleVids.length === 0) return baseDur;

  let maxVideoSec = 0;
  for (const v of visibleVids) {
    const start = Math.max(0, v.trimStartSec || 0);
    const end = v.trimEndSec > start ? v.trimEndSec : v.durationSec || 0;
    const clipSec = Math.max(0, end - start);
    if (clipSec > maxVideoSec) maxVideoSec = clipSec;
  }
  return maxVideoSec > defaultPerSlideSec ? maxVideoSec : Math.max(defaultPerSlideSec, maxVideoSec);
}

export async function refreshCachedVideosAfterResume(doc: DesignDocument): Promise<void> {
  const vids = collectDocumentVideoLayers(doc);
  await Promise.all(
    vids.map(async (layer) => {
      const entry = videoCache.get(layer.mediaId);
      if (!entry || entry.video.readyState < 2 || entry.video.error) {
        await hydrateVideoEntry(layer);
      }
    })
  );
}
