import React, { useEffect } from 'react';
import { StoryboardStep, ThemeMode } from '../types/architecture';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Presentation,
  X,
} from 'lucide-react';

interface Props {
  steps: StoryboardStep[];
  currentIndex: number;
  autoPlay: boolean;
  theme: ThemeMode;
  onSelectIndex: (idx: number) => void;
  onToggleAutoPlay: () => void;
  onExit: () => void;
}

export const PresenterOverlay: React.FC<Props> = ({
  steps,
  currentIndex,
  autoPlay,
  theme,
  onSelectIndex,
  onToggleAutoPlay,
  onExit,
}) => {
  const step = steps[currentIndex];
  const isDark = theme === 'dark';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        onSelectIndex((currentIndex + 1) % steps.length);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onSelectIndex((currentIndex - 1 + steps.length) % steps.length);
      } else if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIndex, steps.length, onSelectIndex, onExit]);

  if (!step) return null;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center px-4">
      <div
        className={`pointer-events-auto w-full max-w-2xl rounded-2xl border p-4 shadow-2xl backdrop-blur-md ${
          isDark
            ? 'border-slate-700 bg-slate-900/95 text-slate-100'
            : 'border-slate-200 bg-white/95 text-slate-900'
        }`}
      >
        {/* Top bar */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-blue-600/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-blue-600 dark:text-blue-400">
              <Presentation className="h-3 w-3" />
              STEP {currentIndex + 1} / {steps.length}
            </span>
            {step.chaosAction && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                CHAOS: {step.chaosAction.nodeId} → {step.chaosAction.status.toUpperCase()}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-500/10 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            Exit
          </button>
        </div>

        <h3 className="text-base font-bold tracking-tight">{step.title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {step.description}
        </p>

        {/* Progress dots + Controls */}
        <div className="mt-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectIndex(i)}
                title={s.title}
                className={`h-2 rounded-full transition-all ${
                  i === currentIndex
                    ? 'w-7 bg-blue-600'
                    : 'w-2 bg-slate-300 hover:bg-slate-400 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleAutoPlay}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                autoPlay
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : isDark
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {autoPlay ? 'Auto-Playing' : 'Auto-Play'}
            </button>

            <button
              type="button"
              onClick={() =>
                onSelectIndex((currentIndex - 1 + steps.length) % steps.length)
              }
              className={`rounded-lg border p-1.5 transition ${
                isDark
                  ? 'border-slate-700 hover:bg-slate-800'
                  : 'border-slate-200 hover:bg-slate-100'
              }`}
              title="Previous Step (Left Arrow)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectIndex((currentIndex + 1) % steps.length)}
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
              title="Next Step (Right Arrow)"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
