import React from 'react';
import { GlobalMetrics, ThemeMode } from '../types/architecture';
import { Activity, AlertOctagon, DatabaseZap, Gauge, ShieldAlert } from 'lucide-react';

interface Props {
  metrics: GlobalMetrics;
  theme: ThemeMode;
}

function MiniSparkline({
  values,
  color,
  height = 24,
}: {
  values: number[];
  color: string;
  height?: number;
}) {
  const width = 92;
  const max = Math.max(10, ...values);
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(1, values.length - 1)) * width;
      const y = height - (v / max) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export const TelemetryHud: React.FC<Props> = ({ metrics, theme }) => {
  const isDark = theme === 'dark';
  const errPct = Math.round(metrics.errorRate * 1000) / 10;
  const hitPct = Math.round(metrics.cacheHitRate * 100);

  return (
    <div className="pointer-events-none absolute top-3.5 right-3.5 z-10 flex flex-col items-end gap-2">
      {/* Metrics Panel */}
      <div
        className={`pointer-events-auto rounded-xl border px-3.5 py-2.5 shadow-sm backdrop-blur-md ${
          isDark
            ? 'border-slate-800 bg-slate-900/90 text-slate-100'
            : 'border-slate-200/90 bg-white/92 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-4">
          {/* RPS */}
          <div className="flex flex-col">
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              <Activity className="h-3 w-3 text-blue-500" />
              Throughput
            </span>
            <div className="flex items-baseline gap-1 font-mono">
              <span className="text-base font-semibold tabular-nums">
                {metrics.totalRps}
              </span>
              <span className="text-[10px] text-slate-500">rps</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-300/40 dark:bg-slate-700/70" />

          {/* P99 Latency */}
          <div className="flex flex-col">
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              <Gauge className="h-3 w-3 text-amber-500" />
              P99 Latency
            </span>
            <div className="flex items-baseline gap-1 font-mono">
              <span
                className={`text-base font-semibold tabular-nums ${
                  metrics.p99LatencyMs > 180
                    ? 'text-red-500'
                    : metrics.p99LatencyMs > 95
                      ? 'text-amber-500'
                      : ''
                }`}
              >
                {metrics.p99LatencyMs}
              </span>
              <span className="text-[10px] text-slate-500">ms</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-300/40 dark:bg-slate-700/70" />

          {/* Error Rate */}
          <div className="flex flex-col">
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              <AlertOctagon className="h-3 w-3 text-red-500" />
              Errors
            </span>
            <div className="flex items-baseline gap-0.5 font-mono">
              <span
                className={`text-base font-semibold tabular-nums ${
                  errPct >= 10
                    ? 'text-red-500'
                    : errPct >= 2
                      ? 'text-amber-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {errPct.toFixed(1)}
              </span>
              <span className="text-[10px] text-slate-500">%</span>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-300/40 dark:bg-slate-700/70" />

          {/* Cache Hit */}
          <div className="flex flex-col">
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              <DatabaseZap className="h-3 w-3 text-emerald-500" />
              Cache Hit
            </span>
            <div className="flex items-baseline gap-0.5 font-mono">
              <span className="text-base font-semibold tabular-nums">{hitPct}</span>
              <span className="text-[10px] text-slate-500">%</span>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-slate-300/40 sm:block dark:bg-slate-700/70" />

          {/* Sparkline */}
          <div className="hidden flex-col sm:flex">
            <span className="text-[9px] font-medium tracking-wider text-slate-400 uppercase">
              P99 Trend
            </span>
            <MiniSparkline
              values={metrics.latencyHistory}
              color={metrics.p99LatencyMs > 160 ? '#ef4444' : '#3b82f6'}
            />
          </div>
        </div>

        {/* Active Chaos Warnings */}
        {(metrics.circuitOpenCount > 0 || metrics.maxQueueDepth > 25) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2 dark:border-slate-800">
            {metrics.circuitOpenCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-purple-600 dark:text-purple-300">
                <ShieldAlert className="h-3 w-3" />
                {metrics.circuitOpenCount} CIRCUIT BREAKER OPEN
              </span>
            )}
            {metrics.maxQueueDepth > 25 && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                QUEUE BACKPRESSURE {metrics.maxQueueDepth}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* Compact Packet Legend */}
      <div
        className={`pointer-events-auto flex items-center gap-3 rounded-lg border px-2.5 py-1 text-[10px] font-medium backdrop-blur-md ${
          isDark
            ? 'border-slate-800 bg-slate-900/80 text-slate-300'
            : 'border-slate-200/90 bg-white/85 text-slate-600'
        }`}
      >
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-blue-500" /> Sync
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Cache Hit
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-orange-500" /> Async
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500" /> Retry
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-purple-500" /> Fallback
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-500" /> Error
        </span>
      </div>
    </div>
  );
};
