import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw, X } from 'lucide-react';
import { clearEditorDraft, loadEditorDraft, saveEditorDraft } from '../services/sessionState';
import { ImageLayer } from '../types/studio';
import { useBackHandler } from '../utils/backStack';

interface CropModalProps {
  layer: ImageLayer;
  onApply: (crop: ImageLayer['crop'], newWidth: number, newHeight: number) => void;
  onClose: () => void;
}

const ASPECT_PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '3:4', ratio: 3 / 4 },
  { label: '9:16', ratio: 9 / 16 },
];

export const CropModal: React.FC<CropModalProps> = ({ layer, onApply, onClose }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const draftKey = `crop:${layer.id}`;
  const draftRef = useRef<{ crop?: ImageLayer['crop']; lockedRatio?: number | null } | null>(
    loadEditorDraft(draftKey)
  );
  const [crop, setCrop] = useState<ImageLayer['crop']>(draftRef.current?.crop ?? layer.crop);
  const [lockedRatio, setLockedRatio] = useState<number | null>(
    draftRef.current?.lockedRatio ?? null
  );

  useEffect(() => {
    saveEditorDraft(draftKey, { crop, lockedRatio });
  }, [draftKey, crop, lockedRatio]);

  const dragRef = useRef<{
    kind: 'move' | 'nw' | 'ne' | 'se' | 'sw';
    startX: number;
    startY: number;
    orig: ImageLayer['crop'];
  } | null>(null);

  const imgAspect = layer.naturalWidth / Math.max(1, layer.naturalHeight);

  const selectAspect = (ratio: number | null) => {
    setLockedRatio(ratio);
    if (!ratio) return;
    let w = crop.w;
    let h = (w * imgAspect) / ratio;
    if (h > 1) {
      h = 1;
      w = (h * ratio) / imgAspect;
    }
    if (w > 1) {
      w = 1;
      h = (w * imgAspect) / ratio;
    }
    const x = Math.max(0, Math.min(1 - w, crop.x + (crop.w - w) / 2));
    const y = Math.max(0, Math.min(1 - h, crop.y + (crop.h - h) / 2));
    setCrop({ x, y, w, h });
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      const rect = stage.getBoundingClientRect();
      const dx = (e.clientX - drag.startX) / Math.max(1, rect.width);
      const dy = (e.clientY - drag.startY) / Math.max(1, rect.height);
      const o = drag.orig;

      if (drag.kind === 'move') {
        setCrop({
          x: Math.max(0, Math.min(1 - o.w, o.x + dx)),
          y: Math.max(0, Math.min(1 - o.h, o.y + dy)),
          w: o.w,
          h: o.h,
        });
        return;
      }

      let x = o.x;
      let y = o.y;
      let w = o.w;
      let h = o.h;

      if (drag.kind.includes('e')) w = Math.max(0.08, Math.min(1 - o.x, o.w + dx));
      if (drag.kind.includes('s')) h = Math.max(0.08, Math.min(1 - o.y, o.h + dy));
      if (drag.kind.includes('w')) {
        const nextX = Math.max(0, Math.min(o.x + o.w - 0.08, o.x + dx));
        w = o.w + (o.x - nextX);
        x = nextX;
      }
      if (drag.kind.includes('n')) {
        const nextY = Math.max(0, Math.min(o.y + o.h - 0.08, o.y + dy));
        h = o.h + (o.y - nextY);
        y = nextY;
      }

      if (lockedRatio) {
        h = (w * imgAspect) / lockedRatio;
        if (y + h > 1) {
          h = 1 - y;
          w = (h * lockedRatio) / imgAspect;
        }
      }

      setCrop({ x, y, w, h });
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [lockedRatio, imgAspect]);

  const handleApply = () => {
    clearEditorDraft(draftKey);
    const croppedAspect = (crop.w * layer.naturalWidth) / Math.max(1, crop.h * layer.naturalHeight);
    const nextW = layer.width;
    const nextH = Math.max(24, Math.round(nextW / croppedAspect));
    onApply(crop, nextW, nextH);
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  useBackHandler(true, handleApply, 52);

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full md:max-w-xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden">
        <div className="flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <Crop className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">Crop Image</h2>
              <p className="hidden sm:block text-xs text-slate-500 truncate">Drag corners or slide frame to crop</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleApply}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
            aria-label="Apply crop and close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 bg-slate-900 p-3 sm:p-4 flex items-center justify-center overflow-hidden min-h-[min(228px,46dvh)] sm:min-h-[min(300px,50dvh)]">
          <div
            ref={stageRef}
            className="relative inline-block select-none touch-none max-w-full max-h-[49dvh] sm:max-h-[56dvh]"
            style={{ aspectRatio: `${layer.naturalWidth} / ${layer.naturalHeight}` }}
          >
            <img
              src={layer.srcDataUrl}
              alt={layer.name}
              className="w-full h-full object-contain opacity-35 block pointer-events-none"
            />

            {/* Active Crop Box */}
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                dragRef.current = {
                  kind: 'move',
                  startX: e.clientX,
                  startY: e.clientY,
                  orig: crop,
                };
              }}
              className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] cursor-move overflow-hidden"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
            >
              {/* Crisp bright portion of image inside crop */}
              <img
                src={layer.srcDataUrl}
                alt=""
                className="absolute max-w-none pointer-events-none"
                style={{
                  width: `${(1 / crop.w) * 100}%`,
                  height: `${(1 / crop.h) * 100}%`,
                  left: `${-(crop.x / crop.w) * 100}%`,
                  top: `${-(crop.y / crop.h) * 100}%`,
                }}
              />
              {/* Rule of thirds inside crop */}
              <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-0 bottom-0 left-1/3 border-l border-white/40" />
                <div className="absolute top-0 bottom-0 left-2/3 border-l border-white/40" />
                <div className="absolute left-0 right-0 top-1/3 border-t border-white/40" />
                <div className="absolute left-0 right-0 top-2/3 border-t border-white/40" />
              </div>
            </div>

            {/* Corner Crop Handles */}
            {(['nw', 'ne', 'se', 'sw'] as const).map((corner) => (
              <div
                key={corner}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  dragRef.current = {
                    kind: corner,
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: crop,
                  };
                }}
                className={`absolute w-9 h-9 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center touch-none z-10 ${
                  corner === 'nw' || corner === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                }`}
                style={{
                  left: `${(corner.includes('w') ? crop.x : crop.x + crop.w) * 100}%`,
                  top: `${(corner.includes('n') ? crop.y : crop.y + crop.h) * 100}%`,
                }}
              >
                <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow" />
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 space-y-3 bg-white border-t border-slate-200">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ASPECT_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => selectAspect(p.ratio)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  lockedRatio === p.ratio
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pb-safe">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCancel}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setLockedRatio(null);
                  setCrop({ x: 0, y: 0, w: 1, h: 1 });
                }}
                className="min-h-[44px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
            <button
              type="button"
              onClick={handleApply}
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Done Cropping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
