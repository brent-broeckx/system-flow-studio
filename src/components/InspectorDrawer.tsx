import React from 'react';
import {
  ArchEdge,
  ArchNode,
  ComponentType,
  EdgeKind,
  NodeStatus,
  ThemeMode,
} from '../types/architecture';
import { COMPONENT_CATALOG, COMPONENT_TYPE_LIST } from '../data/componentCatalog';
import { Trash2, X } from 'lucide-react';

interface Props {
  selectedNode: ArchNode | null;
  selectedEdge: ArchEdge | null;
  nodes: ArchNode[];
  theme: ThemeMode;
  onClose: () => void;
  onUpdateNode: (id: string, patch: Partial<ArchNode>) => void;
  onDeleteNode: (id: string) => void;
  onUpdateEdge: (id: string, patch: Partial<ArchEdge>) => void;
  onDeleteEdge: (id: string) => void;
}

export const InspectorDrawer: React.FC<Props> = ({
  selectedNode,
  selectedEdge,
  nodes,
  theme,
  onClose,
  onUpdateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
}) => {
  if (!selectedNode && !selectedEdge) return null;

  const isDark = theme === 'dark';
  const inputCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none transition ${
    isDark
      ? 'border-slate-700 bg-slate-800/90 text-slate-100 focus:border-blue-500'
      : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600'
  }`;

  return (
    <aside
      className={`flex h-full w-72 shrink-0 flex-col border-l ${
        isDark
          ? 'border-slate-800 bg-slate-900 text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div
        className={`flex items-center justify-between border-b px-4 py-3 ${
          isDark ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div>
          <p className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            {selectedNode ? 'Component Inspector' : 'Connection Inspector'}
          </p>
          <h2 className="text-sm font-semibold">
            {selectedNode ? selectedNode.label : 'Edge Properties'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-500/10 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {selectedNode && (
          <>
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Label
              </label>
              <input
                type="text"
                value={selectedNode.label}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { label: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Subtitle / Tech Stack
              </label>
              <input
                type="text"
                value={selectedNode.subtitle ?? ''}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { subtitle: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Component Type
              </label>
              <select
                value={selectedNode.type}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    type: e.target.value as ComponentType,
                  })
                }
                className={inputCls}
              >
                {COMPONENT_TYPE_LIST.map((t) => (
                  <option key={t} value={t}>
                    {COMPONENT_CATALOG[t].name}
                  </option>
                ))}
              </select>
            </div>

            {/* Chaos Status */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Health / Chaos State
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['healthy', 'degraded', 'down'] as NodeStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateNode(selectedNode.id, { status: st })}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold capitalize transition ${
                      selectedNode.status === st
                        ? st === 'healthy'
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : st === 'degraded'
                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'border-red-500 bg-red-500/15 text-red-600 dark:text-red-400'
                        : isDark
                          ? 'border-slate-700 text-slate-400 hover:bg-slate-800'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-500">
                  Base Latency (ms)
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={selectedNode.baseLatencyMs}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      baseLatencyMs: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className={inputCls}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-slate-500">
                  Capacity (RPS)
                </label>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  step={50}
                  value={selectedNode.capacityRps}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      capacityRps: Math.max(50, Number(e.target.value)),
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>

            {selectedNode.type === 'cache' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Node Cache Hit Target</span>
                  <span className="font-mono">
                    {Math.round((selectedNode.cacheHitRatio ?? 0.75) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((selectedNode.cacheHitRatio ?? 0.75) * 100)}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      cacheHitRatio: Number(e.target.value) / 100,
                    })
                  }
                  className="w-full"
                />
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onDeleteNode(selectedNode.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-500/20 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Component
              </button>
            </div>
          </>
        )}

        {selectedEdge && (
          <>
            <div className="rounded-lg border border-slate-200/70 bg-slate-500/5 px-3 py-2 font-mono text-[11px] dark:border-slate-800">
              {nodes.find((n) => n.id === selectedEdge.from)?.label ?? selectedEdge.from}{' '}
              →{' '}
              {nodes.find((n) => n.id === selectedEdge.to)?.label ?? selectedEdge.to}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Protocol
              </label>
              <input
                type="text"
                placeholder="HTTPS, gRPC, Kafka, SQL, RESP"
                value={selectedEdge.protocol ?? ''}
                onChange={(e) =>
                  onUpdateEdge(selectedEdge.id, { protocol: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Action / Label
              </label>
              <input
                type="text"
                placeholder="e.g., Charge Card"
                value={selectedEdge.label ?? ''}
                onChange={(e) =>
                  onUpdateEdge(selectedEdge.id, { label: e.target.value })
                }
                className={inputCls}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-slate-500">
                Flow Kind
              </label>
              <select
                value={selectedEdge.kind}
                onChange={(e) =>
                  onUpdateEdge(selectedEdge.id, {
                    kind: e.target.value as EdgeKind,
                  })
                }
                className={inputCls}
              >
                <option value="sync">Synchronous Request</option>
                <option value="async">Async Event / Queue</option>
                <option value="cache">Cache Lookup</option>
                <option value="fallback">Fallback / Failover Route</option>
                <option value="replication">Async Replication (WAL)</option>
              </select>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onDeleteEdge(selectedEdge.id)}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-500/20 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Connection
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
