import { useEffect, useRef, useState } from 'react';
import {
  ensureAllDocumentImagesLoaded,
  renderDocumentBackdropForLayer,
} from '../engine/canvasRenderer';
import { DesignDocument, LayerItem } from '../types/studio';

export type EditorBackdropMode = 'canvas' | 'checker';

export function useDocumentBackdropCanvas(
  doc: DesignDocument | undefined,
  targetLayerId: string,
  backdropMode: EditorBackdropMode
): {
  backdropCanvas: HTMLCanvasElement | null;
  backdropTick: number;
  bumpBackdropTick: () => void;
} {
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const [backdropTick, setBackdropTick] = useState(0);

  useEffect(() => {
    if (!doc || backdropMode !== 'canvas') return;
    let active = true;
    ensureAllDocumentImagesLoaded(doc).then(() => {
      if (active) setBackdropTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [doc, backdropMode]);

  useEffect(() => {
    if (!doc || backdropMode !== 'canvas') {
      offscreenRef.current = null;
      return;
    }

    const maxSide = 1400;
    const scale = Math.min(1, maxSide / Math.max(1, doc.width, doc.height));
    const bw = Math.max(1, Math.round(doc.width * scale));
    const bh = Math.max(1, Math.round(doc.height * scale));

    const canvas = offscreenRef.current ?? document.createElement('canvas');
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    ctx.scale(scale, scale);
    renderDocumentBackdropForLayer(ctx, doc, targetLayerId, 'canvas', () => {
      setBackdropTick((t) => t + 1);
    });
    ctx.restore();

    offscreenRef.current = canvas;
  }, [doc, targetLayerId, backdropMode, backdropTick]);

  return {
    backdropCanvas: offscreenRef.current,
    backdropTick,
    bumpBackdropTick: () => setBackdropTick((t) => t + 1),
  };
}

export function drawEditorPreviewBackdrop(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  doc: DesignDocument | undefined,
  layer: Pick<LayerItem, 'x' | 'y' | 'width' | 'height'>,
  insetX: number,
  insetY: number,
  drawW: number,
  drawH: number,
  backdropCanvas: HTMLCanvasElement | null,
  backdropMode: EditorBackdropMode
): void {
  // Draw neutral surround checkerboard (used both in checker mode and outside artboard edges)
  const cell = 14;
  ctx.save();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = '#E2E8F0';
  for (let y = 0; y < canvasH; y += cell) {
    for (let x = 0; x < canvasW; x += cell) {
      if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  ctx.restore();

  if (backdropMode === 'canvas' && doc && backdropCanvas) {
    const sx = drawW / Math.max(1, layer.width);
    const sy = drawH / Math.max(1, layer.height);
    const uniformScale = drawW >= drawH ? sx : sy;
    ctx.save();
    ctx.translate(insetX + drawW / 2, insetY + drawH / 2);
    ctx.scale(uniformScale, uniformScale);
    ctx.translate(-(layer.x + layer.width / 2), -(layer.y + layer.height / 2));
    ctx.drawImage(backdropCanvas, 0, 0, doc.width, doc.height);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1 / Math.max(0.05, uniformScale);
    ctx.strokeRect(0, 0, doc.width, doc.height);
    ctx.restore();
  }
}
