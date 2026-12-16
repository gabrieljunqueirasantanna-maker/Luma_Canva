import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  Pointer,
  Repeat,
  RotateCcw,
  Timer,
  Wand2,
} from 'lucide-react';
import { ensureAllDocumentImagesLoaded, renderDocumentToCanvas } from '../engine/canvasRenderer';
import {
  computeSlideSchedule,
  getSlideClickBuildCount,
  normalizePageTransition,
  PAGE_TRANSITION_PRESETS,
  renderAnimatedSlideToCanvas,
  renderPageTransitionFrame,
} from '../engine/presentationEngine';
import {
  DesignDocument,
  DesignPage,
  LayerItem,
  PageAnimationPresetId,
  PageTransitionSpec,
  PresentationModeKind,
} from '../types/studio';
import { useBackHandler } from '../utils/backStack';
import { PresentationAnimatePanel } from './PresentationAnimatePanel';

interface PresentationModalProps {
  doc: DesignDocument;
  pages: DesignPage[];
  initialPageIndex: number;
  initialMode?: PresentationModeKind;
  onClose: () => void;
  onUpdatePageLayers?: (pageId: string, nextLayers: LayerItem[]) => void;
  onApplyCombinationPreset?: (
    presetId: PageAnimationPresetId,
    applyToAllPages: boolean,
    pairRecommendedTransition: boolean,
    targetPageId?: string
  ) => void;
  onUpdatePageTransition?: (
    transition: PageTransitionSpec,
    applyToAllPages?: boolean,
    targetPageId?: string
  ) => void;
}

interface LaserDot {
  x: number;
  y: number;
  time: number;
}

export const PresentationModal: React.FC<PresentationModalProps> = ({
  doc,
  pages,
  initialPageIndex,
  initialMode = 'standard',
  onClose,
  onUpdatePageLayers,
  onApplyCombinationPreset,
  onUpdatePageTransition,
}) => {
  const safePages = useMemo(
    () =>
      pages.length > 0
        ? pages
        : [
            {
              id: 'page-1',
              title: 'Page 1',
              background: doc.background,
              transparentBackground: doc.transparentBackground,
              layers: doc.layers,
              guides: doc.guides,
              transition: doc.activeTransition,
              durationSec: doc.pageDurationSec,
              notes: doc.pageNotes,
              animationPresetId: doc.pageAnimationPresetId,
            },
          ],
    [pages, doc]
  );

  const [mode, setMode] = useState<PresentationModeKind>(initialMode);
  const [slideIndex, setSlideIndex] = useState<number>(() =>
    Math.max(0, Math.min(safePages.length - 1, initialPageIndex))
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(initialMode === 'autoplay');
  const [loopDeck, setLoopDeck] = useState<boolean>(true);
  const [laserEnabled, setLaserEnabled] = useState<boolean>(false);
  const [showOverview, setShowOverview] = useState<boolean>(false);
  const [animateOpen, setAnimateOpen] = useState<boolean>(false);
  const [selectedAnimIds, setSelectedAnimIds] = useState<string[]>([]);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [hudVisible, setHudVisible] = useState<boolean>(true);
  const [timerSec, setTimerSec] = useState<number>(0);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const [clickBuildState, setClickBuildState] = useState<{ step: number; total: number }>({
    step: 0,
    total: 0,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const stageInnerRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const playbackRef = useRef<{
    slideStartTs: number;
    clickStep: number;
    clickStepStartMs: number;
    transitioning: {
      active: boolean;
      fromIdx: number;
      toIdx: number;
      startTs: number;
      durationMs: number;
      reverse: boolean;
      fromCanvas: HTMLCanvasElement;
      toCanvas: HTMLCanvasElement;
    } | null;
  }>({
    slideStartTs: performance.now(),
    clickStep: 0,
    clickStepStartMs: 0,
    transitioning: null,
  });

  const laserDotsRef = useRef<LaserDot[]>([]);
  const pointerDownRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const handleExit = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [onClose]);

  useBackHandler(true, handleExit, 60);
  useBackHandler(showOverview, () => setShowOverview(false), 62);
  useBackHandler(animateOpen, () => setAnimateOpen(false), 62);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const el = stageInnerRef.current;
    if (!el) return;
    const updateBox = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setStageBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    updateBox();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateBox);
      return () => window.removeEventListener('resize', updateBox);
    }
    const ro = new ResizeObserver(updateBox);
    ro.observe(el);
    return () => ro.disconnect();
  }, [animateOpen, showOverview, mode]);

  const fittedStageStyle = useMemo<React.CSSProperties>(() => {
    if (stageBox.w > 0 && stageBox.h > 0 && doc.width > 0 && doc.height > 0) {
      const scale = Math.min(stageBox.w / doc.width, stageBox.h / doc.height);
      return {
        width: `${Math.max(120, Math.floor(doc.width * scale))}px`,
        height: `${Math.max(90, Math.floor(doc.height * scale))}px`,
      };
    }
    return { aspectRatio: `${doc.width} / ${doc.height}`, width: '100%' };
  }, [doc.height, doc.width, stageBox.h, stageBox.w]);

  const currentPage = safePages[slideIndex] ?? safePages[0];
  const nextPage = slideIndex + 1 < safePages.length ? safePages[slideIndex + 1] : null;
  const currentClickTotal = useMemo(
    () => (mode === 'autoplay' ? 0 : getSlideClickBuildCount(currentPage.layers)),
    [currentPage.layers, mode]
  );

  useEffect(() => {
    setClickBuildState({ step: 0, total: currentClickTotal });
    playbackRef.current.slideStartTs = performance.now();
    playbackRef.current.clickStep = 0;
    playbackRef.current.clickStepStartMs = 0;
  }, [slideIndex, currentClickTotal]);

  useEffect(() => {
    const validIds = new Set(currentPage.layers.map((l) => l.id));
    setSelectedAnimIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [currentPage.id, currentPage.layers]);

  const bumpHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      if (!showOverview && mode !== 'presenter' && !animateOpen) {
        setHudVisible(false);
      }
    }, 3400);
  }, [animateOpen, mode, showOverview]);

  useEffect(() => {
    bumpHud();
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    };
  }, [bumpHud]);

  // Presenter timer
  useEffect(() => {
    if (timerPaused) return;
    const id = window.setInterval(() => {
      setTimerSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerPaused]);

  // Preload all slide images
  useEffect(() => {
    let active = true;
    const preload = async () => {
      for (const pg of safePages) {
        if (!active) break;
        await ensureAllDocumentImagesLoaded({ ...doc, ...pg });
      }
    };
    preload().catch(() => {});
    return () => {
      active = false;
    };
  }, [doc, safePages]);

  const buildStaticSlideCanvas = useCallback(
    (pg: DesignPage): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      c.width = doc.width;
      c.height = doc.height;
      const ctx = c.getContext('2d');
      if (ctx) {
        renderDocumentToCanvas(ctx, {
          ...doc,
          background: pg.background,
          transparentBackground: pg.transparentBackground,
          layers: pg.layers,
        });
      }
      return c;
    },
    [doc]
  );

  const jumpToSlide = useCallback(
    (targetIdx: number, reverse = false) => {
      const clamped = Math.max(0, Math.min(safePages.length - 1, targetIdx));
      if (clamped === slideIndex && !playbackRef.current.transitioning?.active) {
        playbackRef.current.slideStartTs = performance.now();
        playbackRef.current.clickStep = 0;
        playbackRef.current.clickStepStartMs = 0;
        setClickBuildState({ step: 0, total: getSlideClickBuildCount(safePages[clamped].layers) });
        return;
      }

      const incomingPage = safePages[clamped];
      const outgoingPage = safePages[slideIndex];
      const tr = normalizePageTransition(reverse ? outgoingPage.transition : incomingPage.transition);

      if (tr.kind !== 'none' && safePages.length > 1) {
        const fromCanvas = buildStaticSlideCanvas(outgoingPage);
        const toCanvas = buildStaticSlideCanvas(incomingPage);
        playbackRef.current.transitioning = {
          active: true,
          fromIdx: slideIndex,
          toIdx: clamped,
          startTs: performance.now(),
          durationMs: tr.durationMs,
          reverse,
          fromCanvas,
          toCanvas,
        };
      } else {
        playbackRef.current.transitioning = null;
      }

      setSlideIndex(clamped);
    },
    [buildStaticSlideCanvas, safePages, slideIndex]
  );

  const handleNext = useCallback(() => {
    bumpHud();
    if (mode !== 'autoplay') {
      const totalClicks = getSlideClickBuildCount(currentPage.layers);
      if (playbackRef.current.clickStep < totalClicks) {
        const nextStep = playbackRef.current.clickStep + 1;
        playbackRef.current.clickStep = nextStep;
        playbackRef.current.clickStepStartMs = performance.now() - playbackRef.current.slideStartTs;
        setClickBuildState({ step: nextStep, total: totalClicks });
        return;
      }
    }
    if (slideIndex + 1 < safePages.length) {
      jumpToSlide(slideIndex + 1, false);
    } else if (loopDeck && safePages.length > 1) {
      jumpToSlide(0, false);
    } else {
      setIsPlaying(false);
    }
  }, [bumpHud, currentPage.layers, jumpToSlide, loopDeck, mode, safePages.length, slideIndex]);

  const handlePrev = useCallback(() => {
    bumpHud();
    if (playbackRef.current.clickStep > 0 && mode !== 'autoplay') {
      const prevStep = playbackRef.current.clickStep - 1;
      playbackRef.current.clickStep = prevStep;
      setClickBuildState({ step: prevStep, total: currentClickTotal });
      return;
    }
    if (slideIndex > 0) {
      jumpToSlide(slideIndex - 1, true);
    } else if (loopDeck && safePages.length > 1) {
      jumpToSlide(safePages.length - 1, true);
    }
  }, [bumpHud, currentClickTotal, jumpToSlide, loopDeck, mode, safePages.length, slideIndex]);

  const handleReplaySlide = useCallback(() => {
    bumpHud();
    playbackRef.current.transitioning = null;
    playbackRef.current.slideStartTs = performance.now();
    playbackRef.current.clickStep = 0;
    playbackRef.current.clickStepStartMs = 0;
    setClickBuildState({ step: 0, total: currentClickTotal });
  }, [bumpHud, currentClickTotal]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'BrowserBack') {
        e.preventDefault();
        handleExit();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key.toLowerCase() === 'r') {
        handleReplaySlide();
      } else if (e.key.toLowerCase() === 'l') {
        setLaserEnabled((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleExit, handleNext, handlePrev, handleReplaySlide]);

  // Main 60fps animation & transition loop
  useEffect(() => {
    let rafId = 0;
    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        if (canvas.width !== doc.width) canvas.width = doc.width;
        if (canvas.height !== doc.height) canvas.height = doc.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const trState = playbackRef.current.transitioning;
          if (trState && trState.active) {
            const p = (now - trState.startTs) / Math.max(150, trState.durationMs);
            if (p >= 1) {
              playbackRef.current.transitioning = null;
              playbackRef.current.slideStartTs = now;
              playbackRef.current.clickStep = 0;
              playbackRef.current.clickStepStartMs = 0;
            } else {
              const fromPg = safePages[trState.fromIdx] ?? currentPage;
              const toPg = safePages[trState.toIdx] ?? currentPage;
              const trSpec = normalizePageTransition(
                trState.reverse ? fromPg.transition : toPg.transition
              );
              renderPageTransitionFrame(
                ctx,
                doc.width,
                doc.height,
                trState.fromCanvas,
                trState.toCanvas,
                fromPg,
                toPg,
                p,
                trSpec,
                trState.reverse
              );
              rafId = window.requestAnimationFrame(renderFrame);
              return;
            }
          }

          const elapsedMs = now - playbackRef.current.slideStartTs;
          renderAnimatedSlideToCanvas(ctx, {
            docWidth: doc.width,
            docHeight: doc.height,
            page: currentPage,
            elapsedMs,
            currentClickStep: playbackRef.current.clickStep,
            clickStepStartMs: playbackRef.current.clickStepStartMs,
            interactiveClickBuilds: mode !== 'autoplay',
          });

          // Autoplay progression check
          if (isPlaying && safePages.length > 1) {
            const slideDurMs = Math.max(2000, (currentPage.durationSec ?? 5) * 1000);
            if (elapsedMs >= slideDurMs) {
              if (slideIndex + 1 < safePages.length) {
                jumpToSlide(slideIndex + 1, false);
              } else if (loopDeck) {
                jumpToSlide(0, false);
              } else {
                setIsPlaying(false);
              }
            }
          }
        }
      }

      // Render fading laser pointer trail
      const lc = laserCanvasRef.current;
      if (lc) {
        const lctx = lc.getContext('2d');
        if (lctx) {
          lctx.clearRect(0, 0, lc.width, lc.height);
          const dots = laserDotsRef.current.filter((d) => now - d.time < 420);
          laserDotsRef.current = dots;
          if (dots.length > 0) {
            for (let i = 1; i < dots.length; i++) {
              const a = dots[i - 1];
              const b = dots[i];
              const alpha = Math.max(0, 1 - (now - b.time) / 420);
              lctx.strokeStyle = `rgba(239, 68, 68, ${(alpha * 0.85).toFixed(3)})`;
              lctx.lineWidth = Math.max(2, 7 * alpha);
              lctx.lineCap = 'round';
              lctx.beginPath();
              lctx.moveTo(a.x, a.y);
              lctx.lineTo(b.x, b.y);
              lctx.stroke();
            }
            const head = dots[dots.length - 1];
            lctx.save();
            lctx.fillStyle = '#FFFFFF';
            lctx.shadowColor = '#EF4444';
            lctx.shadowBlur = 18;
            lctx.beginPath();
            lctx.arc(head.x, head.y, 6, 0, Math.PI * 2);
            lctx.fill();
            lctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentPage, doc.height, doc.width, isPlaying, jumpToSlide, loopDeck, mode, safePages, slideIndex]);

  // Presenter View next-slide thumbnail canvas
  useEffect(() => {
    if (mode !== 'presenter' || !nextPage) return;
    const c = nextPreviewCanvasRef.current;
    if (!c) return;
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      renderDocumentToCanvas(ctx, {
        ...doc,
        background: nextPage.background,
        transparentBackground: nextPage.transparentBackground,
        layers: nextPage.layers,
      });
    }
  }, [doc, mode, nextPage]);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        Promise.resolve(rootRef.current.requestFullscreen())
          .then(() => setIsFullscreen(true))
          .catch(() => {});
      } else if (document.fullscreenElement && document.exitFullscreen) {
        Promise.resolve(document.exitFullscreen())
          .then(() => setIsFullscreen(false))
          .catch(() => {});
      }
    } catch {
      // ignore if fullscreen blocked inside iframe
    }
  };

  const pushLaserPoint = (clientX: number, clientY: number) => {
    const lc = laserCanvasRef.current;
    if (!lc) return;
    const rect = lc.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (lc.width !== Math.round(rect.width)) lc.width = Math.round(rect.width);
    if (lc.height !== Math.round(rect.height)) lc.height = Math.round(rect.height);
    laserDotsRef.current.push({
      x: clientX - rect.left,
      y: clientY - rect.top,
      time: performance.now(),
    });
  };

  const formatClock = (totalSec: number) => {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const trLabel =
    PAGE_TRANSITION_PRESETS.find((t) => t.id === (currentPage.transition?.kind ?? 'none'))?.label ??
    'None';

  const hudShow = hudVisible || mode === 'presenter' || showOverview || animateOpen;

  const visualLayersOnSlide = useMemo(
    () => currentPage.layers.filter((l) => l.visible && l.type !== 'adjustment'),
    [currentPage.layers]
  );

  const slideScheduleMap = useMemo(() => {
    const sched = computeSlideSchedule(currentPage.layers, false);
    const map = new Map<string, { rank: number; startOffsetMs: number; enter: string }>();
    sched.forEach((s, i) => {
      map.set(s.layerId, {
        rank: i + 1,
        startOffsetMs: s.startOffsetMs,
        enter: s.anim.enter,
      });
    });
    return map;
  }, [currentPage.layers]);

  const hitTestSlideElement = useCallback(
    (clientX: number, clientY: number): LayerItem | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const docX = ((clientX - rect.left) / rect.width) * doc.width;
      const docY = ((clientY - rect.top) / rect.height) * doc.height;

      for (let i = currentPage.layers.length - 1; i >= 0; i -= 1) {
        const l = currentPage.layers[i];
        if (!l.visible || l.type === 'adjustment') continue;
        const cx = l.x + l.width / 2;
        const cy = l.y + l.height / 2;
        const rad = (-l.rotation * Math.PI) / 180;
        const dx = docX - cx;
        const dy = docY - cy;
        const rx = dx * Math.cos(rad) - dy * Math.sin(rad) + cx;
        const ry = dx * Math.sin(rad) + dy * Math.cos(rad) + cy;
        const hw = Math.max(24, l.width / 2 + 12);
        const hh = Math.max(24, l.height / 2 + 12);
        if (Math.abs(rx - cx) <= hw && Math.abs(ry - cy) <= hh) {
          return l;
        }
      }
      return null;
    },
    [currentPage.layers, doc.height, doc.width]
  );

  return (
    <div
      ref={rootRef}
      onMouseMove={bumpHud}
      onPointerDown={bumpHud}
      onTouchStart={bumpHud}
      className="fixed inset-0 z-50 bg-[#080B12] text-white flex flex-col overflow-hidden select-none"
    >
      {/* Top Floating Bar — Back button always stays visible & tappable */}
      <header
        className={`h-14 pt-safe px-2.5 sm:px-5 border-b flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 transition-colors duration-200 z-20 ${
          hudShow
            ? 'bg-slate-950/90 backdrop-blur-md border-slate-800/80 pointer-events-auto'
            : 'bg-transparent border-transparent pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleExit();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto relative z-10 min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-slate-900/95 border border-slate-700/80 hover:bg-slate-800 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shadow-md shrink-0"
            title="Back to editor (Esc)"
            aria-label="Back to editor"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back</span>
          </button>
          <div
            className={`min-w-0 hidden md:block transition-opacity duration-200 ${
              hudShow ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="text-xs font-semibold text-white truncate max-w-[180px]">{doc.title}</div>
            <div className="text-[10px] text-slate-400">
              Slide {slideIndex + 1}/{safePages.length} · Transition: {trLabel}
            </div>
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          className={`flex items-center p-0.5 rounded-xl bg-slate-900 border border-slate-800 min-w-0 max-w-full overflow-x-auto transition-opacity duration-200 ${
            hudShow ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          {(
            [
              { id: 'standard', label: 'Present', mobileLabel: 'Present' },
              { id: 'autoplay', label: 'Autoplay', mobileLabel: 'Auto' },
              { id: 'presenter', label: 'Presenter', mobileLabel: 'Presenter' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setIsPlaying(m.id === 'autoplay');
              }}
              className={`min-h-[34px] px-2 sm:px-3 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                mode === m.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span className="sm:hidden">{m.mobileLabel}</span>
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          ))}
        </div>

        <div
          className={`flex items-center gap-1 sm:gap-1.5 shrink-0 transition-opacity duration-200 ${
            hudShow ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setAnimateOpen((v) => {
                const next = !v;
                if (next) {
                  setIsPlaying(false);
                  setLaserEnabled(false);
                  if (selectedAnimIds.length === 0 && visualLayersOnSlide.length > 0) {
                    setSelectedAnimIds([visualLayersOnSlide[0].id]);
                  }
                }
                return next;
              });
            }}
            className={`min-h-[40px] min-w-[38px] sm:px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
              animateOpen
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
            title="Select elements, animate & offset transitions"
            aria-label="Animate elements"
          >
            <Wand2 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Animate</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAnimateOpen(false);
              setLaserEnabled((v) => !v);
            }}
            className={`hidden sm:flex min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 whitespace-nowrap ${
              laserEnabled
                ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
            title="Laser Pointer (L)"
            aria-label="Toggle Laser Pointer"
          >
            <Pointer className="w-4 h-4 shrink-0" />
            <span>Laser</span>
          </button>
          <button
            type="button"
            onClick={() => setShowOverview((v) => !v)}
            className={`min-h-[40px] min-w-[38px] sm:px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
              showOverview
                ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
            title="All Slides Grid"
            aria-label="Toggle All Slides Grid"
          >
            <Grid className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Slides</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 items-center justify-center"
            title="Toggle Fullscreen"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Area (Fullscreen Stage + Optional Presenter / Animate Panel) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Slide Stage */}
        <div
          ref={stageRef}
          onPointerDown={(e) => {
            pointerDownRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
            if (laserEnabled && !animateOpen) pushLaserPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (laserEnabled && !animateOpen && (e.buttons > 0 || e.pointerType === 'mouse')) {
              pushLaserPoint(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            const down = pointerDownRef.current;
            pointerDownRef.current = null;
            if (!down) return;
            const dx = e.clientX - down.x;
            const dy = e.clientY - down.y;
            if (Math.abs(dx) > 52 && Math.abs(dx) > Math.abs(dy) * 1.2) {
              if (dx < 0) handleNext();
              else handlePrev();
              return;
            }
            if (animateOpen && Math.hypot(dx, dy) < 12) {
              const hit = hitTestSlideElement(e.clientX, e.clientY);
              if (hit) {
                if (multiSelectMode || e.shiftKey) {
                  setSelectedAnimIds((prev) =>
                    prev.includes(hit.id) ? prev.filter((id) => id !== hit.id) : [...prev, hit.id]
                  );
                } else {
                  setSelectedAnimIds([hit.id]);
                }
              } else if (!multiSelectMode && !e.shiftKey) {
                setSelectedAnimIds([]);
              }
              return;
            }
            if (!laserEnabled && Math.hypot(dx, dy) < 12) {
              handleNext();
            }
          }}
          className={`flex-1 min-h-0 relative flex items-center justify-center ${
            animateOpen ? 'p-1.5 sm:p-3' : 'p-3 sm:p-6'
          } ${
            animateOpen
              ? 'cursor-default'
              : laserEnabled
              ? 'cursor-crosshair'
              : 'cursor-pointer'
          }`}
        >
          <div ref={stageInnerRef} className="w-full h-full flex items-center justify-center min-h-0">
            <div
              className="relative shadow-2xl rounded-lg overflow-hidden bg-slate-900 shrink-0"
              style={fittedStageStyle}
            >
              <canvas ref={canvasRef} className="w-full h-full block object-contain" />
              <canvas
                ref={laserCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />
            {animateOpen && (
              <svg
                viewBox={`0 0 ${doc.width} ${doc.height}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {visualLayersOnSlide.map((layer) => {
                  const isSel = selectedAnimIds.includes(layer.id);
                  const sched = slideScheduleMap.get(layer.id);
                  const hasAnim = sched && sched.enter !== 'none';
                  if (!isSel && !hasAnim) return null;
                  const cx = layer.x + layer.width / 2;
                  const cy = layer.y + layer.height / 2;
                  const strokeW = Math.max(2, doc.width * 0.003);
                  const badgeW = Math.max(70, doc.width * 0.085);
                  const badgeH = Math.max(24, doc.height * 0.036);
                  const fontSize = Math.max(12, Math.round(badgeH * 0.56));
                  return (
                    <g
                      key={layer.id}
                      transform={
                        layer.rotation !== 0 ? `rotate(${layer.rotation} ${cx} ${cy})` : undefined
                      }
                    >
                      <rect
                        x={layer.x}
                        y={layer.y}
                        width={layer.width}
                        height={layer.height}
                        fill={isSel ? 'rgba(59, 130, 246, 0.08)' : 'none'}
                        stroke={isSel ? '#3B82F6' : 'rgba(148, 163, 184, 0.65)'}
                        strokeWidth={isSel ? strokeW * 1.35 : strokeW}
                        strokeDasharray={isSel ? undefined : `${strokeW * 3} ${strokeW * 2}`}
                        rx={strokeW * 2}
                      />
                      {sched && (
                        <g transform={`translate(${layer.x}, ${Math.max(0, layer.y - badgeH - 4)})`}>
                          <rect
                            x={0}
                            y={0}
                            width={hasAnim ? badgeW * 1.45 : badgeW * 0.72}
                            height={badgeH}
                            rx={badgeH * 0.35}
                            fill={isSel ? '#2563EB' : 'rgba(15, 23, 42, 0.88)'}
                          />
                          <text
                            x={badgeH * 0.45}
                            y={badgeH * 0.68}
                            fill="#FFFFFF"
                            fontSize={fontSize}
                            fontWeight="700"
                            fontFamily="system-ui, sans-serif"
                          >
                            {hasAnim
                              ? `#${sched.rank} · ${(sched.startOffsetMs / 1000).toFixed(1)}s`
                              : `#${sched.rank}`}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            )}
            </div>
          </div>

          {/* Click Build Indicator Badge */}
          {!animateOpen && clickBuildState.total > 0 && clickBuildState.step < clickBuildState.total && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-900/85 border border-slate-700 text-[11px] font-medium text-slate-200 pointer-events-none">
              Tap or press Space for step {clickBuildState.step + 1} of {clickBuildState.total}
            </div>
          )}
        </div>

        {/* Animate Studio Panel (when Animate is open) */}
        {animateOpen && (
          <PresentationAnimatePanel
            layers={currentPage.layers}
            activePage={currentPage}
            totalPages={safePages.length}
            selectedIds={selectedAnimIds}
            multiSelect={multiSelectMode}
            onToggleMultiSelect={() => setMultiSelectMode((v) => !v)}
            onSelectIds={setSelectedAnimIds}
            onSelectAll={() => setSelectedAnimIds(visualLayersOnSlide.map((l) => l.id))}
            onClearSelection={() => setSelectedAnimIds([])}
            onApplyLayers={(nextLayers, replay = true) => {
              onUpdatePageLayers?.(currentPage.id, nextLayers);
              if (replay) {
                playbackRef.current.transitioning = null;
                playbackRef.current.slideStartTs = performance.now();
                playbackRef.current.clickStep = 0;
                playbackRef.current.clickStepStartMs = 0;
              }
            }}
            onApplyPreset={(presetId, applyAll, pairTr) => {
              onApplyCombinationPreset?.(presetId, applyAll, pairTr, currentPage.id);
            }}
            onUpdateTransition={(trSpec, applyAll) => {
              onUpdatePageTransition?.(trSpec, applyAll, currentPage.id);
            }}
            onReplaySlide={handleReplaySlide}
            onClose={() => setAnimateOpen(false)}
          />
        )}

        {/* Presenter Sidebar (only in Presenter mode when Animate isn't open) */}
        {mode === 'presenter' && !animateOpen && (
          <aside className="lg:w-96 bg-[#111723] border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col gap-4 max-h-[42dvh] lg:max-h-none overflow-y-auto shrink-0">
            <div className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-900 border border-slate-800">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-blue-400" />
                <span className="font-mono text-lg font-bold tabular-nums">
                  {formatClock(timerSec)}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTimerPaused((p) => !p)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  {timerPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => setTimerSec(0)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  Reset
                </button>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Next Slide
              </div>
              {nextPage ? (
                <button
                  type="button"
                  onClick={() => jumpToSlide(slideIndex + 1)}
                  className="w-full rounded-xl overflow-hidden border border-slate-700 bg-slate-950 hover:border-blue-500 transition-colors text-left"
                >
                  <div
                    className="w-full bg-slate-900"
                    style={{ aspectRatio: `${doc.width} / ${doc.height}` }}
                  >
                    <canvas ref={nextPreviewCanvasRef} className="w-full h-full block" />
                  </div>
                  <div className="px-3 py-1.5 text-[11px] text-slate-300 flex items-center justify-between">
                    <span>
                      Slide {slideIndex + 2}: {nextPage.title}
                    </span>
                    <span className="text-slate-500">{nextPage.durationSec ?? 5}s</span>
                  </div>
                </button>
              ) : (
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/60 text-xs text-slate-400 text-center">
                  End of Presentation
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col min-h-[100px]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Speaker Notes
              </div>
              <div className="flex-1 p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap overflow-y-auto">
                {currentPage.notes?.trim()
                  ? currentPage.notes
                  : 'No speaker notes on this slide. Add notes in Canvas → Motion → Timing.'}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Slide Overview Filmstrip Drawer */}
      {showOverview && (
        <div className="bg-slate-950/95 border-t border-slate-800 px-4 py-3 overflow-x-auto flex items-center gap-3 shrink-0 z-20">
          {safePages.map((pg, idx) => (
            <SlideOverviewThumb
              key={pg.id}
              doc={doc}
              page={pg}
              index={idx}
              active={idx === slideIndex}
              onSelect={() => {
                jumpToSlide(idx, idx < slideIndex);
                setShowOverview(false);
              }}
            />
          ))}
        </div>
      )}

      {/* Bottom Transport Controls (hidden on mobile during Animate Mode to maximize slide viewer) */}
      <footer
        className={`h-14 pb-safe px-2 sm:px-6 bg-slate-950/90 backdrop-blur-md border-t border-slate-800/80 ${
          animateOpen ? 'hidden lg:flex' : 'flex'
        } items-center justify-between gap-1 sm:gap-2 shrink-0 transition-opacity duration-200 z-20 ${
          hudShow ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            className="min-h-[38px] min-w-[36px] sm:min-h-[40px] sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            aria-label="Previous slide"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Prev</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (mode !== 'autoplay') {
                setMode('autoplay');
                setIsPlaying(true);
              } else {
                setIsPlaying((p) => !p);
              }
            }}
            className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-4 h-4 shrink-0" /> : <Play className="w-4 h-4 fill-current shrink-0" />}
            <span className="hidden min-[380px]:inline">{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[38px] min-w-[36px] sm:min-h-[40px] sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            aria-label="Next slide"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap">
          <MonitorPlay className="w-4 h-4 text-blue-400 hidden sm:inline" />
          <span>
            {slideIndex + 1}/{safePages.length}
          </span>
          {currentPage.durationSec && (
            <span className="hidden sm:inline-flex items-center gap-1 text-slate-400">
              · <Clock className="w-3 h-3" /> {currentPage.durationSec}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleReplaySlide}
            className="min-h-[38px] min-w-[36px] sm:min-h-[40px] sm:px-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1 whitespace-nowrap"
            title="Replay current slide animations (R)"
            aria-label="Replay current slide"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Replay</span>
          </button>
          <button
            type="button"
            onClick={() => setLoopDeck((v) => !v)}
            className={`min-h-[38px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border flex items-center justify-center ${
              loopDeck
                ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
            title="Loop Presentation"
            aria-label="Toggle Loop Presentation"
          >
            <Repeat className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAnimateOpen(false);
              setLaserEnabled((v) => !v);
            }}
            className={`sm:hidden min-h-[38px] min-w-[36px] rounded-xl border flex items-center justify-center ${
              laserEnabled
                ? 'bg-rose-600/20 border-rose-500 text-rose-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
            title="Laser Pointer"
            aria-label="Toggle Laser Pointer"
          >
            <Pointer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="sm:hidden min-h-[38px] min-w-[36px] rounded-xl bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800 flex items-center justify-center"
            title="Toggle Fullscreen"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </footer>
    </div>
  );
};

interface SlideOverviewThumbProps {
  doc: DesignDocument;
  page: DesignPage;
  index: number;
  active: boolean;
  onSelect: () => void;
}

const SlideOverviewThumb: React.FC<SlideOverviewThumbProps> = ({
  doc,
  page,
  index,
  active,
  onSelect,
}) => {
  const cRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = cRef.current;
    if (!c) return;
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      renderDocumentToCanvas(ctx, {
        ...doc,
        background: page.background,
        transparentBackground: page.transparentBackground,
        layers: page.layers,
      });
    }
  }, [doc, page]);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`shrink-0 w-36 rounded-xl overflow-hidden border-2 transition-all text-left bg-slate-900 ${
        active ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-slate-700 hover:border-slate-500'
      }`}
    >
      <div className="w-full bg-slate-950" style={{ aspectRatio: `${doc.width} / ${doc.height}` }}>
        <canvas ref={cRef} className="w-full h-full block" />
      </div>
      <div className="px-2 py-1 text-[10px] font-semibold text-slate-200 flex items-center justify-between">
        <span className="truncate">Slide {index + 1}</span>
        <span className="text-slate-400 shrink-0">{page.durationSec ?? 5}s</span>
      </div>
    </button>
  );
};
