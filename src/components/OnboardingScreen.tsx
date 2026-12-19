import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Code2, EyeOff, Lock, ServerOff } from 'lucide-react';
import imgHarvest from '../assets/images/onboarding_data_harvest_1797691058205.jpg';
import imgCloudRisk from '../assets/images/onboarding_cloud_risk_1797691057660.jpg';
import imgLocalPrivate from '../assets/images/onboarding_local_private_1797691059931.jpg';
import imgFreeOpenSource from '../assets/images/onboarding_free_opensource_1797691058445.jpg';

export const ONBOARDING_STORAGE_KEY = 'lumacanvas_onboarding_v1_seen';

interface OnboardingScreenProps {
  onComplete: () => void;
}

interface SlideMeta {
  id: string;
  chapter: string;
  kicker: string;
  headline: string;
  body: string;
  image: string;
  imageAlt: string;
  fallbackIcon: React.ReactNode;
  accentBg: string;
}

const SLIDES: SlideMeta[] = [
  {
    id: 'harvest',
    chapter: '01',
    kicker: 'The awkward truth about giant apps',
    headline: 'Big software loves your designs a little too much.',
    body: 'Ever notice how a "free" design app magically knows what fonts to sell you and trains next year\'s AI on everyone\'s late-night flyers? Your creativity shouldn\'t be someone else\'s harvest.',
    image: imgHarvest,
    imageAlt: 'Editorial illustration of a magnifying glass vacuuming posters into a sale tag and robot conveyor belt',
    fallbackIcon: <EyeOff className="w-12 h-12 text-blue-600" />,
    accentBg: 'from-blue-50 to-orange-50',
  },
  {
    id: 'servers',
    chapter: '02',
    kicker: 'Your drafts deserve better roommates',
    headline: 'Putting everything on a stranger\'s server is asking for drama.',
    body: 'Client logos, unreleased posters, family photos, and embarrassing rough drafts pile up in remote clouds. One leak, one policy update, or one sudden lock-out—and your privacy pays the bill.',
    image: imgCloudRisk,
    imageAlt: 'Editorial illustration of overflowing folders stuck inside a leaky cloud dripping onto server racks',
    fallbackIcon: <ServerOff className="w-12 h-12 text-amber-600" />,
    accentBg: 'from-amber-50 to-rose-50',
  },
  {
    id: 'local',
    chapter: '03',
    kicker: 'How LumaCanvas actually works',
    headline: 'Everything stays right here. Local, offline, and yours.',
    body: 'No mandatory accounts, no sneaky uploads, no cloud hostages. Your projects, fonts, cutouts, and video exports stay right on your device—ready offline whenever you need them.',
    image: imgLocalPrivate,
    imageAlt: 'Editorial illustration of a cozy miniature vault studio resting safely on a phone and tablet with a padlock',
    fallbackIcon: <Lock className="w-12 h-12 text-emerald-600" />,
    accentBg: 'from-emerald-50 to-blue-50',
  },
  {
    id: 'opensource',
    chapter: '04',
    kicker: 'No catch hiding in the footer',
    headline: 'Completely free. Zero ads. Open source.',
    body: 'No subscription traps, no surprise renewal emails, and no pop-ups begging you to upgrade mid-brushstroke. The source code is open for anyone to inspect, remix, and trust.',
    image: imgFreeOpenSource,
    imageAlt: 'Editorial illustration of designers sharing blueprints, cutting a subscription ribbon, and silencing a megaphone',
    fallbackIcon: <Code2 className="w-12 h-12 text-blue-600" />,
    accentBg: 'from-blue-50 to-emerald-50',
  },
];

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onComplete }) => {
  const [step, setStep] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [eulaView, setEulaView] = useState<'legal' | 'honest'>('legal');
  const [compareView, setCompareView] = useState<'cloud' | 'local'>('cloud');
  const [privacyTab, setPrivacyTab] = useState<'stays' | 'zero'>('stays');
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const slide = SLIDES[step];
  const isLast = step === SLIDES.length - 1;

  const goNext = useCallback(() => {
    if (isLast) {
      onComplete();
    } else {
      setStep((s) => Math.min(SLIDES.length - 1, s + 1));
    }
  }, [isLast, onComplete]);

  const goPrev = useCallback(() => {
    setStep((s) => Math.max(0, s - 1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, onComplete]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartXRef.current;
    const dy = touch.clientY - touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0 && !isLast) {
        goNext();
      } else if (dx > 0 && step > 0) {
        goPrev();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] h-[100dvh] w-full flex flex-col bg-[#F8FAFC] text-slate-900 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to LumaCanvas"
    >
      {/* Clean Single-Row Top Bar */}
      <header className="pt-safe shrink-0 bg-[#F8FAFC]/90 backdrop-blur-md border-b border-slate-200/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-12 sm:h-14 flex items-center justify-between gap-4">
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            LumaCanvas
          </span>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
              {slide.chapter} / 0{SLIDES.length}
            </span>
            <button
              type="button"
              onClick={onComplete}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 whitespace-nowrap shrink-0"
            >
              Skip
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — No-Scroll Vertical Fit on Portrait Phones, Balanced 2-Column Split on Desktop */}
      <main
        className="flex-1 min-h-0 overflow-hidden lg:overflow-y-auto studio-dot-grid"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="h-full max-w-6xl mx-auto px-4 sm:px-8 py-3 sm:py-8 lg:py-12 flex items-center">
          <div
            key={slide.id}
            className="w-full h-full lg:h-auto flex flex-col justify-center lg:justify-normal lg:grid lg:grid-cols-12 gap-3 sm:gap-6 lg:gap-12 lg:items-stretch animate-[onboard-fade-in_220ms_cubic-bezier(0.16,1,0.3,1)]"
          >
            {/* Editorial Illustration Plate */}
            <div className="flex-1 min-h-0 max-h-[36dvh] sm:max-h-[42dvh] lg:max-h-none lg:flex-none lg:col-span-6 flex items-stretch">
              <div
                className={`w-full h-full lg:min-h-[420px] rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200/90 bg-[#F1F5F9] flex items-center justify-center shadow-sm ${
                  failedImages[slide.id] ? `bg-gradient-to-br ${slide.accentBg}` : ''
                }`}
              >
                {failedImages[slide.id] ? (
                  <div className="p-4 sm:p-8 flex flex-col items-center justify-center gap-2 sm:gap-3 text-center">
                    {slide.fallbackIcon}
                    <span className="font-display font-semibold text-xs sm:text-sm text-slate-700">
                      {slide.kicker}
                    </span>
                  </div>
                ) : (
                  <img
                    src={slide.image}
                    alt={slide.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [slide.id]: true }))
                    }
                    className="w-full h-full object-contain lg:object-cover select-none"
                    draggable={false}
                  />
                )}
              </div>
            </div>

            {/* Witty Copy & Interactive Moment */}
            <div className="shrink-0 lg:col-span-6 flex flex-col justify-center gap-2.5 sm:gap-5 lg:gap-6">
              <div className="space-y-1.5 sm:space-y-3">
                <p className="text-[11px] sm:text-sm font-semibold text-blue-600">
                  {slide.kicker}
                </p>
                <h1
                  className="font-display font-bold text-slate-900 tracking-tight leading-[1.08]"
                  style={{
                    fontSize: 'clamp(1.3rem, 3.2vw, 2.75rem)',
                    textWrap: 'balance',
                  }}
                >
                  {slide.headline}
                </h1>
                <p className="text-[13px] sm:text-base leading-[1.42] sm:leading-relaxed text-slate-600 max-w-[54ch]">
                  {slide.body}
                </p>
              </div>

              {/* Slide-Specific Playful Interactive Element */}
              {slide.id === 'harvest' && (
                <div className="pt-2.5 sm:pt-4 border-t border-slate-200/90 space-y-2 sm:space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-700 whitespace-nowrap">
                      Fine print decoder
                    </span>
                    <div className="flex items-center gap-0.5 p-0.5 sm:p-1 rounded-lg bg-slate-200/80 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEulaView('legal')}
                        className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                          eulaView === 'legal'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Legalese
                      </button>
                      <button
                        type="button"
                        onClick={() => setEulaView('honest')}
                        className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                          eulaView === 'honest'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Plain English
                      </button>
                    </div>
                  </div>
                  <p className="text-[12.5px] sm:text-sm leading-[1.4] sm:leading-relaxed text-slate-800">
                    {eulaView === 'legal'
                      ? '“You grant us a worldwide, royalty-free license to analyze creative metadata to personalize offers and enhance automated features.”'
                      : '“Thanks for the free moodboard! We’ll guess what you sell, pitch you paid packs, and let our algorithms study your style.”'}
                  </p>
                </div>
              )}

              {slide.id === 'servers' && (
                <div className="pt-2.5 sm:pt-4 border-t border-slate-200/90 space-y-1.5 sm:space-y-3">
                  <div className="flex items-center gap-0.5 p-0.5 sm:p-1 rounded-lg bg-slate-200/80 w-fit">
                    <button
                      type="button"
                      onClick={() => setCompareView('cloud')}
                      className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                        compareView === 'cloud'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Big cloud app
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareView('local')}
                      className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                        compareView === 'local'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      LumaCanvas
                    </button>
                  </div>
                  <dl className="divide-y divide-slate-200/80 text-xs sm:text-sm">
                    <div className="py-1.5 sm:py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-500">On remote servers</dt>
                      <dd className="font-mono text-[11px] sm:text-xs font-semibold text-slate-900 text-right tabular-nums">
                        {compareView === 'cloud' ? 'Every draft & revision' : '0 bytes'}
                      </dd>
                    </div>
                    <div className="py-1.5 sm:py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Account required</dt>
                      <dd className="font-mono text-[11px] sm:text-xs font-semibold text-slate-900 text-right">
                        {compareView === 'cloud' ? 'Email, login, tracking' : 'None'}
                      </dd>
                    </div>
                    <div className="py-1.5 sm:py-2 flex items-center justify-between gap-3">
                      <dt className="text-slate-500">If their server leaks</dt>
                      <dd className="font-mono text-[11px] sm:text-xs font-semibold text-slate-900 text-right">
                        {compareView === 'cloud' ? 'Your whole folder' : 'Not our problem'}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {slide.id === 'local' && (
                <div className="pt-2.5 sm:pt-4 border-t border-slate-200/90 space-y-2 sm:space-y-3">
                  <div className="flex items-center gap-0.5 p-0.5 sm:p-1 rounded-lg bg-slate-200/80 w-fit">
                    <button
                      type="button"
                      onClick={() => setPrivacyTab('stays')}
                      className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                        privacyTab === 'stays'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      What stays local
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrivacyTab('zero')}
                      className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                        privacyTab === 'zero'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      What gets sent
                    </button>
                  </div>
                  <p className="text-[12.5px] sm:text-sm leading-[1.4] sm:leading-relaxed text-slate-800">
                    {privacyTab === 'stays'
                      ? 'Canvases, layers, custom fonts, palettes, cutouts, and MP4 exports live directly in your device’s storage—ready offline anytime.'
                      : 'No design files, no analytics, no ad IDs, and no sneaky AI training batches. You decide when and where to export.'}
                  </p>
                </div>
              )}

              {slide.id === 'opensource' && (
                <div className="pt-2.5 sm:pt-4 border-t border-slate-200/90 grid grid-cols-3 gap-2.5 sm:gap-5">
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                      $0
                    </div>
                    <p className="text-[11px] sm:text-xs leading-[1.35] sm:leading-relaxed text-slate-600">
                      Free forever. No sneaky auto-renewals.
                    </p>
                  </div>
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                      0 ads
                    </div>
                    <p className="text-[11px] sm:text-xs leading-[1.35] sm:leading-relaxed text-slate-600">
                      No upgrade pop-ups mid-brushstroke.
                    </p>
                  </div>
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="font-display text-sm sm:text-lg font-bold text-slate-900 leading-tight">
                      Open source
                    </div>
                    <p className="text-[11px] sm:text-xs leading-[1.35] sm:leading-relaxed text-slate-600">
                      Inspect it, fork it, make it yours.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Compact Sticky Bottom Controls (Thumb-Friendly, Safe-Area Aware) */}
      <footer className="pb-safe shrink-0 bg-[#F8FAFC]/95 backdrop-blur-md border-t border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Interactive Step Progress Segments */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Onboarding steps">
            {SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === step}
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStep(idx)}
                className="min-h-[44px] px-0.5 flex items-center justify-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-200 ${
                    idx === step
                      ? 'w-7 bg-blue-600'
                      : idx < step
                      ? 'w-3.5 bg-blue-300'
                      : 'w-3.5 bg-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Primary Navigation Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {step > 0 && (
              <button
                type="button"
                onClick={goPrev}
                className="min-h-[44px] px-3 sm:px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={goNext}
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap shadow-sm"
            >
              <span>{isLast ? 'Start designing' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
