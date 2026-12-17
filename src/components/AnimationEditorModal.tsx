import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  computeAnimatedLayerFrameState,
  DEFAULT_LAYER_ANIMATION,
  drawLayerWithFrameTransform,
  ELEMENT_ANIMATION_PRESETS,
  normalizeLayerAnimation,
  renderAnimatedSlideToCanvas,
} from '../engine/presentationEngine';
import { ensureAllDocumentImagesLoaded } from '../engine/canvasRenderer';
import { clearEditorDraft, loadEditorDraft, saveEditorDraft } from '../services/sessionState';
import { DesignDocument, DesignPage, LayerAnimationSpec, LayerItem } from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { AssetAnimationEditor } from './AnimationPickerPanel';
import { EditorPreviewStage } from './EditorPreviewStage';
import {
  drawEditorPreviewBackdrop,
  EditorBackdropMode,
  useDocumentBackdropCanvas,
} from './editorBackdropUtils';

interface AnimationEditorModalProps {
  layer: LayerItem;
  doc: DesignDocument;
  onApply: (animation: LayerAnimationSpec) => void;
  onApplyToAllOnSlide?: (animation: LayerAnimationSpec) => void;
  onPreviewSlide?: () => void;
  onClose: () => void;
}

type AnimationPreviewScope = 'focus' | 'slide';

interface AnimationEditorDraft {
  anim?: LayerAnimationSpec;
  previewZoom?: number;
  backdropMode?: EditorBackdropMode;
  viewScope?: AnimationPreviewScope;
}

export const AnimationEditorModal: React.FC<AnimationEditorModalProps> = ({
  layer,
  doc,
  onApply,
  onApplyToAllOnSlide,
  onPreviewSlide,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draftKey = `animate:${layer.id}`;
  const draftRef = useRef<AnimationEditorDraft | null>(loadEditorDraft(draftKey));
  const draft = draftRef.current;

  const initialRef = useRef<LayerAnimationSpec>(normalizeLayerAnimation(layer.animation));
  const [anim, setAnim] = useState<LayerAnimationSpec>(() =>
    draft?.anim ? normalizeLayerAnimation(draft.anim) : normalizeLayerAnimation(layer.animation)
  );
  const [previewZoom, setPreviewZoom] = useState<number>(draft?.previewZoom ?? 1);
  const [backdropMode, setBackdropMode] = useState<EditorBackdropMode>(
    draft?.backdropMode ?? 'canvas'
  );
  const [viewScope, setViewScope] = useState<AnimationPreviewScope>(draft?.viewScope ?? 'focus');
  const [playing, setPlaying] = useState<boolean>(true);
  const [showOriginal, setShowOriginal] = useState<boolean>(false);
  const [runNonce, setRunNonce] = useState<number>(0);
  const [startPhase, setStartPhase] = useState<'enter' | 'exit'>('enter');
  const [phaseLabel, setPhaseLabel] = useState<string>('Ready');
  const [renderTick, setRenderTick] = useState<number>(0);

  const elapsedRef = useRef<number>(0);
  const animRef = useRef(anim);
  animRef.current = anim;

  const { backdropCanvas, backdropTick } = useDocumentBackdropCanvas(doc, layer.id, backdropMode);

  useEffect(() => {
    let active = true;
    ensureAllDocumentImagesLoaded(doc).then(() => {
      if (active) setRenderTick((t) => t + 1);
    });
    return () => {
      active = false;
    };
  }, [doc]);

  useEffect(() => {
    saveEditorDraft(draftKey, {
      anim,
      previewZoom,
      backdropMode,
      viewScope,
    });
  }, [draftKey, anim, previewZoom, backdropMode, viewScope]);

  // Preview geometry for Focus mode (element-centered with generous motion margin) vs Slide mode
  const maxFocusDim = 900;
  const focusScale = maxFocusDim / Math.max(1, layer.width, layer.height);
  const innerW = Math.max(1, Math.round(layer.width * focusScale));
  const innerH = Math.max(1, Math.round(layer.height * focusScale));
  const rotRad = ((layer.rotation || 0) * Math.PI) / 180;
  const rotW = Math.abs(innerW * Math.cos(rotRad)) + Math.abs(innerH * Math.sin(rotRad));
  const rotH = Math.abs(innerW * Math.sin(rotRad)) + Math.abs(innerH * Math.cos(rotRad));
  const motionMargin = Math.max(Math.round(Math.max(innerW, innerH) * 0.34), 140);
  const focusW = Math.ceil(rotW) + motionMargin * 2;
  const focusH = Math.ceil(rotH) + motionMargin * 2;

  const slideMaxDim = 1280;
  const slideScale = Math.min(1.5, slideMaxDim / Math.max(1, doc.width, doc.height));
  const slideW = Math.max(1, Math.round(doc.width * slideScale));
  const slideH = Math.max(1, Math.round(doc.height * slideScale));

  const previewW = viewScope === 'slide' ? slideW : focusW;
  const previewH = viewScope === 'slide' ? slideH : focusH;

  const activeAnim = showOriginal ? initialRef.current : anim;
  const enterDur = activeAnim.enter !== 'none' ? activeAnim.durationMs : 0;
  const hasExit = Boolean(activeAnim.exit && activeAnim.exit !== 'none');
  const hasLoopEmphasis = activeAnim.emphasis !== 'none';
  const hasAnyMotion = activeAnim.enter !== 'none' || hasLoopEmphasis || hasExit;
  const holdDur = hasLoopEmphasis ? 1900 : hasExit ? 700 : 900;
  const exitDur = hasExit ? 520 : 0;
  const pauseDur = hasAnyMotion ? 450 : 0;
  const totalCycleMs = Math.max(400, enterDur + holdDur + exitDur + pauseDur);

  // Build synthetic page when previewing in Full Slide scope
  const previewSlidePage: DesignPage = useMemo(
    () => ({
      id: `${doc.id}-page-${doc.activePageIndex ?? 0}`,
      title: doc.title,
      background: doc.background,
      transparentBackground: doc.transparentBackground,
      layers: doc.layers.map((l) =>
        l.id === layer.id
          ? {
              ...l,
              animation: showOriginal ? initialRef.current : anim,
            }
          : l
      ),
    }),
    [doc, layer.id, anim, showOriginal]
  );

  // Render single frame at given cycle elapsed time
  const renderFrameAt = (elapsedMs: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== previewW || canvas.height !== previewH) {
      canvas.width = previewW;
      canvas.height = previewH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, previewW, previewH);

    const onAsync = () => setRenderTick((t) => t + 1);
    const curAnim = showOriginal ? initialRef.current : animRef.current;
    const cEnterDur = curAnim.enter !== 'none' ? curAnim.durationMs : 0;
    const cHasExit = Boolean(curAnim.exit && curAnim.exit !== 'none');
    const cHasEmphasis = curAnim.emphasis !== 'none';
    const cHoldDur = cHasEmphasis ? 1900 : cHasExit ? 700 : 900;
    const cExitDur = cHasExit ? 520 : 0;
    const cPauseDur = curAnim.enter !== 'none' || cHasEmphasis || cHasExit ? 450 : 0;
    const cycleTotal = Math.max(400, cEnterDur + cHoldDur + cExitDur + cPauseDur);
    const cycleT = elapsedMs % cycleTotal;

    if (viewScope === 'slide') {
      ctx.save();
      ctx.scale(slideScale, slideScale);
      const slideInExit = cExitDur > 0 && cycleT >= cEnterDur + cHoldDur;
      const slideExitElapsed = slideInExit ? cycleT - (cEnterDur + cHoldDur) : undefined;
      renderAnimatedSlideToCanvas(ctx, {
        docWidth: doc.width,
        docHeight: doc.height,
        page: previewSlidePage,
        elapsedMs:
          cExitDur > 0 && cycleT >= cEnterDur + cHoldDur + cExitDur
            ? cEnterDur + cHoldDur + cExitDur
            : cycleT + (curAnim.delayMs || 0),
        interactiveClickBuilds: false,
        exitElapsedMs: slideExitElapsed,
        onAsyncImageLoad: onAsync,
      });
      ctx.restore();
      return;
    }

    const insetX = (previewW - innerW) / 2;
    const insetY = (previewH - innerH) / 2;
    drawEditorPreviewBackdrop(
      ctx,
      previewW,
      previewH,
      doc,
      layer,
      insetX,
      insetY,
      innerW,
      innerH,
      backdropCanvas,
      backdropMode
    );

    const isInExit = cExitDur > 0 && cycleT >= cEnterDur + cHoldDur;
    const exitElapsedMs = isInExit ? cycleT - (cEnterDur + cHoldDur) : undefined;
    const localElapsedMs =
      cExitDur > 0 && cycleT >= cEnterDur + cHoldDur + cExitDur
        ? cEnterDur + cHoldDur + cExitDur
        : cycleT;

    const tf = computeAnimatedLayerFrameState(
      layer,
      curAnim,
      localElapsedMs,
      doc.width,
      doc.height,
      exitElapsedMs
    );

    ctx.save();
    ctx.translate(insetX, insetY);
    ctx.scale(focusScale, focusScale);
    ctx.translate(-layer.x, -layer.y);
    drawLayerWithFrameTransform(ctx, layer, tf, onAsync);
    ctx.restore();
  };

  // Continuous animation loop while modal is open & playing
  useEffect(() => {
    const startOffset =
      startPhase === 'exit' && hasExit ? enterDur + Math.max(0, holdDur - 120) : 0;

    if (!hasAnyMotion) {
      elapsedRef.current = 0;
      setPhaseLabel('Static');
      renderFrameAt(0);
      return;
    }

    if (!playing) {
      renderFrameAt(elapsedRef.current);
      return;
    }

    let rafId = 0;
    let startWall = performance.now() - startOffset;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startWall);
      elapsedRef.current = elapsed;
      renderFrameAt(elapsed);

      if (now - lastUiUpdate > 85) {
        lastUiUpdate = now;
        const cycleT = elapsed % totalCycleMs;
        if (showOriginal) {
          setPhaseLabel('Original');
        } else if (enterDur > 0 && cycleT < enterDur) {
          setPhaseLabel(`Entering ${(cycleT / 1000).toFixed(1)}s`);
        } else if (exitDur > 0 && cycleT >= enterDur + holdDur && cycleT < enterDur + holdDur + exitDur) {
          setPhaseLabel('Exiting');
        } else if (hasLoopEmphasis) {
          setPhaseLabel(`Emphasis · ${activeAnim.emphasis}`);
        } else {
          setPhaseLabel('Settled');
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playing,
    runNonce,
    showOriginal,
    viewScope,
    backdropMode,
    backdropCanvas,
    backdropTick,
    renderTick,
    previewW,
    previewH,
    anim,
  ]);

  const handleAnimChange = (nextAnim: LayerAnimationSpec) => {
    const prev = anim;
    setAnim(nextAnim);
    setPlaying(true);
    if (nextAnim.exit !== prev.exit && nextAnim.exit && nextAnim.exit !== 'none') {
      setStartPhase('exit');
    } else {
      setStartPhase('enter');
    }
    setRunNonce((n) => n + 1);
  };

  const handleReplay = () => {
    setStartPhase('enter');
    setPlaying(true);
    setRunNonce((n) => n + 1);
  };

  const handleConfirm = () => {
    clearEditorDraft(draftKey);
    onApply(anim);
  };

  const handleCancel = () => {
    clearEditorDraft(draftKey);
    onClose();
  };

  const handleReset = () => {
    const init = initialRef.current;
    setAnim(init);
    setStartPhase('enter');
    setPlaying(true);
    setRunNonce((n) => n + 1);
  };

  useBackHandler(true, handleConfirm, 52);

  const activePresetMeta = ELEMENT_ANIMATION_PRESETS.find((p) => p.id === anim.enter);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleConfirm();
      }}
    >
      <div
        className="w-full md:max-w-2xl bg-white rounded-t-3xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header matching Edit Image / Edit SVG viewer modals */}
        <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 gap-1.5 sm:gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="truncate">Animate · {layer.name}</span>
            </h2>
            <p className="hidden sm:block text-xs text-slate-500 truncate">
              {anim.enter === 'none' && anim.emphasis === 'none' && (!anim.exit || anim.exit === 'none')
                ? 'Choose an entrance, loop, or exit effect below'
                : `${activePresetMeta?.label ?? anim.enter} · ${(anim.durationMs / 1000).toFixed(2)}s · Live loop preview`}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setViewScope((s) => (s === 'focus' ? 'slide' : 'focus'))}
              className={`min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium whitespace-nowrap ${
                viewScope === 'slide'
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
              title="Switch between Element Focus and Full Slide framing"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {viewScope === 'slide' ? 'Full Slide' : 'Focus'}
              </span>
            </button>
            {viewScope === 'focus' && (
              <button
                type="button"
                onClick={() => setBackdropMode((m) => (m === 'canvas' ? 'checker' : 'canvas'))}
                className={`min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium whitespace-nowrap ${
                  backdropMode === 'canvas'
                    ? 'bg-blue-50 text-blue-600'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
                title="Toggle canvas backdrop behind element"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {backdropMode === 'canvas' ? 'Backdrop' : 'Checker'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewZoom((z) => (Math.abs(z - 1) < 0.03 ? 2 : 1))}
              className={`min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-medium whitespace-nowrap ${
                Math.abs(previewZoom - 1) >= 0.03
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
              title="Toggle 2x / Fit preview zoom"
            >
              <ZoomIn className="w-4 h-4" />
              <span className="font-mono tabular-nums">
                {Math.abs(previewZoom - 1) < 0.03 ? 'Fit' : `${Math.round(previewZoom * 100)}%`}
              </span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[38px] px-2.5 flex items-center gap-1 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              title="Reset to previous animation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              aria-label="Apply animation and close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Zoomable Live Animated Preview Stage */}
        <EditorPreviewStage
          canvasWidth={previewW}
          canvasHeight={previewH}
          zoom={previewZoom}
          onZoomChange={setPreviewZoom}
          onConfirm={handleConfirm}
          onCompareStart={() => setShowOriginal(true)}
          onCompareEnd={() => setShowOriginal(false)}
          stageClassName="h-[44dvh] min-h-[min(218px,44dvh)] sm:min-h-[min(286px,46dvh)] max-h-[540px] shrink-0"
          bottomLeftBadge={
            <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-mono tabular-nums">
              {phaseLabel}
            </span>
          }
        >
          {({ width, height }) => (
            <canvas
              ref={canvasRef}
              style={{ width, height }}
              className="block rounded-lg shadow-sm"
            />
          )}
        </EditorPreviewStage>

        {/* Playback Controls Strip */}
        <div className="px-3 sm:px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReplay}
              className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              disabled={!hasAnyMotion}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-45 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            {anim.enter === 'none' && anim.emphasis === 'none' && !hasExit && (
              <button
                type="button"
                onClick={() => handleAnimChange({ ...DEFAULT_LAYER_ANIMATION, enter: 'rise' })}
                className="min-h-[36px] px-2.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold whitespace-nowrap"
              >
                Try Rise
              </button>
            )}
          </div>
          {onPreviewSlide && (
            <button
              type="button"
              onClick={() => {
                clearEditorDraft(draftKey);
                onApply(anim);
                onPreviewSlide();
              }}
              className="min-h-[36px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-blue-600 fill-current" />
              Play Full Canvas
            </button>
          )}
        </div>

        {/* Animation Controls Body */}
        <div className="flex-1 min-h-0 p-4 space-y-4 bg-white border-t border-slate-200 overflow-y-auto">
          <AssetAnimationEditor
            animation={anim}
            layerName={layer.name}
            onChange={(nextAnim) => handleAnimChange(nextAnim)}
            onApplyToAllOnSlide={
              onApplyToAllOnSlide
                ? (a) => {
                    clearEditorDraft(draftKey);
                    onApplyToAllOnSlide(a);
                  }
                : undefined
            }
          />

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-2 pt-1 pb-safe">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium flex items-center gap-2"
            >
              <Check className="w-4 h-4" /> Apply Animation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
