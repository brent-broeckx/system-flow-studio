import React, { useState } from 'react';
import {
  ArchNode,
  ComponentType,
  StoryboardStep,
  ThemeMode,
} from '../types/architecture';
import { COMPONENT_CATALOG, COMPONENT_TYPE_LIST } from '../data/componentCatalog';
import { DslFormat } from '../utils/dsl';
import {
  Boxes,
  Check,
  Code2,
  Copy,
  Film,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';

export type SidebarTab = 'palette' | 'dsl' | 'storyboard';

interface Props {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  theme: ThemeMode;
  nodes: ArchNode[];
  dslFormat: DslFormat;
  dslText: string;
  dslError: string | null;
  onDslFormatChange: (fmt: DslFormat) => void;
  onDslTextChange: (text: string) => void;
  onAddComponent: (type: ComponentType) => void;
  storyboard: StoryboardStep[];
  activeStepIndex: number | null;
  onSelectStep: (index: number | null) => void;
  onAddStep: () => void;
  onUpdateStep: (index: number, patch: Partial<StoryboardStep>) => void;
  onDeleteStep: (index: number) => void;
  onStartPresentation: () => void;
}

export const StudioSidebar: React.FC<Props> = ({
  activeTab,
  onTabChange,
  theme,
  nodes,
  dslFormat,
  dslText,
  dslError,
  onDslFormatChange,
  onDslTextChange,
  onAddComponent,
  storyboard,
  activeStepIndex,
  onSelectStep,
  onAddStep,
  onUpdateStep,
  onDeleteStep,
  onStartPresentation,
}) => {
  const isDark = theme === 'dark';
  const [copied, setCopied] = useState(false);

  const handleCopyDsl = () => {
    navigator.clipboard.writeText(dslText).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <aside
      className={`flex h-full w-80 shrink-0 flex-col border-r ${
        isDark
          ? 'border-slate-800 bg-slate-900 text-slate-100'
          : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      {/* Tabs */}
      <div
        className={`grid grid-cols-3 border-b p-1.5 ${
          isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50'
        }`}
      >
        {(
          [
            { id: 'palette', label: 'Blocks', icon: Boxes },
            { id: 'dsl', label: 'DSL / YAML', icon: Code2 },
            { id: 'storyboard', label: 'Story', icon: Film },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              activeTab === id
                ? isDark
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: COMPONENT PALETTE */}
      {activeTab === 'palette' && (
        <div className="flex-1 overflow-y-auto p-3.5">
          <div className="mb-3">
            <h3 className="text-xs font-semibold">Architecture Components</h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Click any block to add it. Drag the blue port on a card&apos;s right edge to wire connections.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {COMPONENT_TYPE_LIST.map((type) => {
              const spec = COMPONENT_CATALOG[type];
              const accent = isDark ? spec.accentDark : spec.accentLight;
              const tint = isDark ? spec.tintDark : spec.tintLight;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onAddComponent(type)}
                  className={`group flex flex-col items-start rounded-xl border p-2.5 text-left transition ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/70 hover:border-slate-600 hover:bg-slate-800/80'
                      : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold"
                      style={{ backgroundColor: tint, color: accent }}
                    >
                      {spec.shortLabel}
                    </span>
                    <Plus className="h-3.5 w-3.5 text-slate-400 opacity-0 transition group-hover:opacity-100" />
                  </div>
                  <span className="mt-2 text-xs font-semibold">{spec.name}</span>
                  <span className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {spec.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: TWO-WAY DSL / YAML EDITOR */}
      {activeTab === 'dsl' && (
        <div className="flex flex-1 flex-col overflow-hidden p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1 rounded-lg bg-slate-500/10 p-0.5">
              <button
                type="button"
                onClick={() => onDslFormatChange('mermaid')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  dslFormat === 'mermaid'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Flow DSL
              </button>
              <button
                type="button"
                onClick={() => onDslFormatChange('yaml')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  dslFormat === 'yaml'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                YAML
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopyDsl}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-500/10 hover:text-slate-800 dark:hover:text-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
            Live two-way sync: edit text below or drag nodes on canvas.
          </p>

          <textarea
            value={dslText}
            onChange={(e) => onDslTextChange(e.target.value)}
            spellCheck={false}
            className={`flex-1 resize-none rounded-xl border p-3 font-mono text-[11px] leading-relaxed outline-none ${
              dslError
                ? 'border-red-500/70'
                : isDark
                  ? 'border-slate-700 bg-slate-950 text-slate-200 focus:border-blue-500'
                  : 'border-slate-200 bg-slate-50 text-slate-800 focus:border-blue-600'
            }`}
          />

          {dslError ? (
            <div className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 font-mono text-[10.5px] text-red-600 dark:text-red-300">
              {dslError}
            </div>
          ) : (
            <div className="mt-2 flex items-center justify-between text-[10.5px] text-emerald-600 dark:text-emerald-400">
              <span>● Synced with canvas</span>
              <span className="font-mono text-slate-400">{nodes.length} nodes</span>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STORYBOARD WALKTHROUGH */}
      {activeTab === 'storyboard' && (
        <div className="flex flex-1 flex-col overflow-hidden p-3.5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold">Presenter Storyboard</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Highlight paths &amp; guide camera focus.
              </p>
            </div>
            <button
              type="button"
              onClick={onAddStep}
              className="flex items-center gap-1 rounded-lg border border-slate-300/70 px-2 py-1 text-[11px] font-semibold transition hover:bg-slate-500/10 dark:border-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Step
            </button>
          </div>

          <button
            type="button"
            onClick={onStartPresentation}
            disabled={storyboard.length === 0}
            className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            Launch Presenter Mode
          </button>

          <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
            {storyboard.map((step, idx) => {
              const isActive = activeStepIndex === idx;
              return (
                <div
                  key={step.id}
                  onClick={() => onSelectStep(isActive ? null : idx)}
                  className={`cursor-pointer rounded-xl border p-3 transition ${
                    isActive
                      ? 'border-blue-500 bg-blue-500/10'
                      : isDark
                        ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <input
                      type="text"
                      value={step.title}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateStep(idx, { title: e.target.value })
                      }
                      className="w-full bg-transparent text-xs font-semibold outline-none"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteStep(idx);
                      }}
                      className="rounded p-1 text-slate-500 transition hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={step.description}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateStep(idx, { description: e.target.value })
                    }
                    className={`mt-1.5 w-full resize-none bg-transparent text-[11px] leading-relaxed outline-none ${
                      isActive
                        ? isDark
                          ? 'text-slate-200'
                          : 'text-slate-800'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <div className="mt-2 flex flex-wrap gap-1">
                    {nodes.map((n) => {
                      const included = step.highlightNodes.includes(n.id);
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const next = included
                              ? step.highlightNodes.filter((id) => id !== n.id)
                              : [...step.highlightNodes, n.id];
                            onUpdateStep(idx, { highlightNodes: next });
                          }}
                          className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] transition ${
                            included
                              ? 'bg-blue-600 text-white'
                              : isDark
                                ? 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                                : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {n.id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
};
