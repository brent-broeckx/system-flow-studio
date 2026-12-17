import React from 'react';
import { SimulationConfig, ThemeMode } from '../types/architecture';
import {
  Flame,
  HeartPulse,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface Props {
  config: SimulationConfig;
  theme: ThemeMode;
  hasChaosActive: boolean;
  onChange: (patch: Partial<SimulationConfig>) => void;
  onTriggerChaosMonkey: () => void;
  onHealAll: () => void;
}

export const ChaosControlBar: React.FC<Props> = ({
  config,
  theme,
  hasChaosActive,
  onChange,
  onTriggerChaosMonkey,
  onHealAll,
}) => {
  const isDark = theme === 'dark';

  return (
    <div
      className={`pointer-events-auto absolute bottom-3.5 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center gap-3 rounded-2xl border px-3.5 py-2 shadow-lg backdrop-blur-md ${
        isDark
          ? 'border-slate-700/80 bg-slate-900/95 text-slate-100'
          : 'border-slate-200 bg-white/95 text-slate-800'
      }`}
    >
      {/* Play / Pause */}
      <button
        type="button"
        onClick={() => onChange({ running: !config.running })}
        className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
          config.running
            ? 'bg-blue-600 text-white hover:bg-blue-700'
            : 'bg-emerald-600 text-white hover:bg-emerald-700'
        }`}
      >
        {config.running ? (
          <>
            <Pause className="h-3.5 w-3.5" />
            Pause
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5" />
            Simulate
          </>
        )}
      </button>

      <div className="h-6 w-px bg-slate-300/50 dark:bg-slate-700" />

      {/* RPS Slider */}
      <label className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          <span>Traffic</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {config.rps} RPS
          </span>
        </div>
        <input
          type="range"
          min={20}
          max={800}
          step={10}
          value={config.rps}
          onChange={(e) => onChange({ rps: Number(e.target.value) })}
          className="h-1.5 w-24 cursor-pointer"
        />
      </label>

      {/* Latency Injection */}
      <label className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          <span>+Latency</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            +{config.globalLatencyMs}ms
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={400}
          step={10}
          value={config.globalLatencyMs}
          onChange={(e) => onChange({ globalLatencyMs: Number(e.target.value) })}
          className="h-1.5 w-24 cursor-pointer"
        />
      </label>

      {/* Cache Hit Ratio */}
      <label className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-medium text-slate-500 dark:text-slate-400">
          <span>Cache Hit</span>
          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
            {Math.round(config.cacheHitRatio * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(config.cacheHitRatio * 100)}
          onChange={(e) => onChange({ cacheHitRatio: Number(e.target.value) / 100 })}
          className="h-1.5 w-24 cursor-pointer"
        />
      </label>

      <div className="h-6 w-px bg-slate-300/50 dark:bg-slate-700" />

      {/* Resilience Toggles */}
      <button
        type="button"
        onClick={() => onChange({ retryEnabled: !config.retryEnabled })}
        title="Toggle Automatic Retries"
        className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
          config.retryEnabled
            ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
            : 'border-slate-300/60 text-slate-500 hover:bg-slate-500/10 dark:border-slate-700'
        }`}
      >
        <RefreshCw className="h-3 w-3" />
        Retries
      </button>

      <button
        type="button"
        onClick={() =>
          onChange({ circuitBreakerEnabled: !config.circuitBreakerEnabled })
        }
        title="Toggle Circuit Breakers"
        className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
          config.circuitBreakerEnabled
            ? 'border-purple-500/40 bg-purple-500/15 text-purple-700 dark:text-purple-300'
            : 'border-slate-300/60 text-slate-500 hover:bg-slate-500/10 dark:border-slate-700'
        }`}
      >
        <ShieldCheck className="h-3 w-3" />
        Circuit Breaker
      </button>

      <div className="h-6 w-px bg-slate-300/50 dark:bg-slate-700" />

      {/* Chaos Monkey & Heal */}
      <button
        type="button"
        onClick={onTriggerChaosMonkey}
        title="Randomly kill or degrade a critical node"
        className="flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-600"
      >
        <Flame className="h-3.5 w-3.5" />
        Chaos Monkey
      </button>

      {hasChaosActive && (
        <button
          type="button"
          onClick={onHealAll}
          title="Restore all nodes to Healthy"
          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
        >
          <HeartPulse className="h-3.5 w-3.5" />
          Heal All
        </button>
      )}
    </div>
  );
};
