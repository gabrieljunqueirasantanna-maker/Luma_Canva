import React, { useEffect, useMemo, useRef, useState } from 'react';
import { paintFillToCss } from '../data/palettes';
import { ensureAllDocumentImagesLoaded, renderDocumentToCanvas } from '../engine/canvasRenderer';
import { DesignDocument, TemplatePreset } from '../types/studio';

const previewCache = new Map<string, string>();
const MAX_CONCURRENT_RENDERS = 3;
let activeRenderCount = 0;
const renderQueue: Array<() => void> = [];

function enqueuePreviewRender(task: () => Promise<void>): () => void {
  let cancelled = false;

  const run = () => {
    if (cancelled) {
      drainQueue();
      return;
    }
    activeRenderCount += 1;
    task()
      .catch(() => {
        // ignore preview render failures
      })
      .finally(() => {
        activeRenderCount = Math.max(0, activeRenderCount - 1);
        drainQueue();
      });
  };

  if (activeRenderCount < MAX_CONCURRENT_RENDERS) {
    run();
  } else {
    renderQueue.push(run);
  }

  return () => {
    cancelled = true;
  };
}

function drainQueue(): void {
  while (activeRenderCount < MAX_CONCURRENT_RENDERS && renderQueue.length > 0) {
    const next = renderQueue.shift();
    if (next) next();
  }
}

function buildCacheKey(
  id: string,
  width: number,
  height: number,
  layerCount: number,
  updatedAt?: number,
  maxDim = 300
): string {
  return `${id}:${width}x${height}:L${layerCount}:U${updatedAt ?? 0}:M${maxDim}`;
}

async function renderPreviewDataUrl(doc: DesignDocument, maxDim: number): Promise<string> {
  await ensureAllDocumentImagesLoaded(doc);
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font readiness rejections
    }
  }

  const scale = Math.min(maxDim / Math.max(1, doc.width), maxDim / Math.max(1, doc.height), 1);
  const w = Math.max(1, Math.round(doc.width * scale));
  const h = Math.max(1, Math.round(doc.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.save();
  ctx.scale(scale, scale);
  renderDocumentToCanvas(ctx, doc);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

function templateToPreviewDoc(tpl: TemplatePreset): DesignDocument {
  return {
    id: tpl.id,
    title: tpl.title,
    width: tpl.width,
    height: tpl.height,
    background: tpl.background,
    transparentBackground: false,
    layers: tpl.layers,
    updatedAt: 0,
  };
}

interface TemplatePreviewProps {
  template: TemplatePreset;
  maxDim?: number;
  className?: string;
}

export const TemplatePreview: React.FC<TemplatePreviewProps> = ({
  template,
  maxDim = 300,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cacheKey = useMemo(
    () =>
      buildCacheKey(
        `tpl:${template.id}`,
        template.width,
        template.height,
        template.layers.length,
        undefined,
        maxDim
      ),
    [template.id, template.width, template.height, template.layers.length, maxDim]
  );

  const [dataUrl, setDataUrl] = useState<string | null>(() => previewCache.get(cacheKey) ?? null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    setDataUrl(previewCache.get(cacheKey) ?? null);
  }, [cacheKey]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (previewCache.has(cacheKey)) {
      setInView(true);
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cacheKey]);

  useEffect(() => {
    if (!inView) return;
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setDataUrl(cached);
      return;
    }

    let disposed = false;
    const cancelTask = enqueuePreviewRender(async () => {
      const previewDoc = templateToPreviewDoc(template);
      const url = await renderPreviewDataUrl(previewDoc, maxDim);
      if (url && !disposed) {
        previewCache.set(cacheKey, url);
        setDataUrl(url);
      }
    });

    return () => {
      disposed = true;
      cancelTask();
    };
  }, [inView, cacheKey, template, maxDim]);

  const bgCss = useMemo(() => paintFillToCss(template.background), [template.background]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden select-none ${className}`}
      style={{
        aspectRatio: `${template.width} / ${template.height}`,
        background: bgCss,
      }}
    >
      {dataUrl && (
        <img
          src={dataUrl}
          alt={template.title}
          loading="lazy"
          draggable={false}
          className="w-full h-full object-cover block"
        />
      )}
    </div>
  );
};

interface DocumentPreviewProps {
  doc: DesignDocument;
  maxDim?: number;
  className?: string;
}

export const DocumentPreview: React.FC<DocumentPreviewProps> = ({
  doc,
  maxDim = 320,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cacheKey = useMemo(
    () =>
      buildCacheKey(
        `doc:${doc.id}`,
        doc.width,
        doc.height,
        doc.layers.length,
        doc.updatedAt,
        maxDim
      ),
    [doc.id, doc.width, doc.height, doc.layers.length, doc.updatedAt, maxDim]
  );

  const [renderedUrl, setRenderedUrl] = useState<string | null>(
    () => doc.thumbnailDataUrl || previewCache.get(cacheKey) || null
  );
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (doc.thumbnailDataUrl) {
      setRenderedUrl(doc.thumbnailDataUrl);
      return;
    }
    setRenderedUrl(previewCache.get(cacheKey) ?? null);
  }, [doc.thumbnailDataUrl, cacheKey]);

  useEffect(() => {
    if (doc.thumbnailDataUrl || previewCache.has(cacheKey)) {
      setInView(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [doc.thumbnailDataUrl, cacheKey]);

  useEffect(() => {
    if (doc.thumbnailDataUrl || !inView) return;
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setRenderedUrl(cached);
      return;
    }
    let disposed = false;
    const cancelTask = enqueuePreviewRender(async () => {
      const url = await renderPreviewDataUrl(doc, maxDim);
      if (url && !disposed) {
        previewCache.set(cacheKey, url);
        setRenderedUrl(url);
      }
    });
    return () => {
      disposed = true;
      cancelTask();
    };
  }, [doc, inView, cacheKey, maxDim]);

  const bgCss = useMemo(
    () =>
      doc.transparentBackground
        ? 'repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 14px 14px'
        : paintFillToCss(doc.background),
    [doc.transparentBackground, doc.background]
  );

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden select-none ${className}`}
      style={{
        aspectRatio: `${doc.width} / ${doc.height}`,
        background: bgCss,
      }}
    >
      {renderedUrl && (
        <img
          src={renderedUrl}
          alt={doc.title}
          loading="lazy"
          draggable={false}
          className="w-full h-full object-cover block"
        />
      )}
    </div>
  );
};
