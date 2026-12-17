import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchEdge,
  ArchNode,
  ComponentType,
  GlobalMetrics,
  NodeStatus,
  SimulationConfig,
  StoryboardStep,
  ThemeMode,
} from './types/architecture';
import { ARCHITECTURE_TEMPLATES } from './data/templates';
import { COMPONENT_CATALOG } from './data/componentCatalog';
import {
  DslFormat,
  parseMermaidDsl,
  parseYamlDsl,
  serializeToMermaidDsl,
  serializeToYamlDsl,
} from './utils/dsl';
import {
  exportDiagramAsPng,
  exportDiagramAsSvg,
  startCanvasWebmRecording,
  VideoRecorderHandle,
} from './utils/exporter';
import {
  ArchitectureCanvas,
  ArchitectureCanvasHandle,
} from './components/ArchitectureCanvas';
import { TelemetryHud } from './components/TelemetryHud';
import { ChaosControlBar } from './components/ChaosControlBar';
import { InspectorDrawer } from './components/InspectorDrawer';
import { SidebarTab, StudioSidebar } from './components/StudioSidebar';
import { PresenterOverlay } from './components/PresenterOverlay';
import {
  ChevronDown,
  Download,
  FileCode2,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  Sun,
  Video,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

const INITIAL_METRICS: GlobalMetrics = {
  totalRps: 0,
  avgLatencyMs: 0,
  p99LatencyMs: 0,
  errorRate: 0,
  cacheHitRate: 0.7,
  activePackets: 0,
  maxQueueDepth: 0,
  circuitOpenCount: 0,
  throughputHistory: Array(28).fill(0),
  latencyHistory: Array(28).fill(0),
};

export default function App() {
  const initialTemplate = ARCHITECTURE_TEMPLATES[0];

  const [templateId, setTemplateId] = useState<string>(initialTemplate.id);
  const [diagramTitle, setDiagramTitle] = useState<string>(initialTemplate.name);
  const [nodes, setNodes] = useState<ArchNode[]>(() =>
    initialTemplate.nodes.map((n) => ({ ...n })),
  );
  const [edges, setEdges] = useState<ArchEdge[]>(() =>
    initialTemplate.edges.map((e) => ({ ...e })),
  );
  const [storyboard, setStoryboard] = useState<StoryboardStep[]>(() =>
    initialTemplate.storyboard.map((s) => ({
      ...s,
      highlightNodes: [...s.highlightNodes],
      highlightEdges: [...s.highlightEdges],
    })),
  );

  const [simConfig, setSimConfig] = useState<SimulationConfig>({
    rps: initialTemplate.defaultSimConfig.rps ?? 180,
    globalLatencyMs: 0,
    cacheHitRatio: initialTemplate.defaultSimConfig.cacheHitRatio ?? 0.65,
    retryEnabled: true,
    circuitBreakerEnabled: true,
    packetSpeed: 1,
    running: true,
  });

  const [theme, setTheme] = useState<ThemeMode>('light');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('palette');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<GlobalMetrics>(INITIAL_METRICS);

  // Two-way DSL state
  const [dslFormat, setDslFormat] = useState<DslFormat>('mermaid');
  const [dslText, setDslText] = useState<string>(() =>
    serializeToMermaidDsl(initialTemplate.nodes, initialTemplate.edges),
  );
  const [dslError, setDslError] = useState<string | null>(null);
  const editingDslRef = useRef(false);

  // Storyboard / Presenter state
  const [presenterMode, setPresenterMode] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);

  // Export & WebM recording state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const recorderRef = useRef<VideoRecorderHandle | null>(null);
  const canvasRef = useRef<ArchitectureCanvasHandle>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Keep DSL text in sync whenever canvas changes (unless user is typing in DSL editor)
  useEffect(() => {
    if (editingDslRef.current) {
      editingDslRef.current = false;
      return;
    }
    setDslText(
      dslFormat === 'mermaid'
        ? serializeToMermaidDsl(nodes, edges)
        : serializeToYamlDsl(nodes, edges),
    );
    setDslError(null);
  }, [nodes, edges, dslFormat]);

  // Apply chaosAction when a storyboard step becomes active
  useEffect(() => {
    if (activeStepIndex === null) return;
    const step = storyboard[activeStepIndex];
    if (step?.chaosAction) {
      const { nodeId, status } = step.chaosAction;
      setNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, status } : n)),
      );
    }
  }, [activeStepIndex, storyboard]);

  // Auto-play timer for Presenter Mode
  useEffect(() => {
    if (!presenterMode || !autoPlay || storyboard.length === 0) return;
    const id = window.setInterval(() => {
      setActiveStepIndex((prev) =>
        prev === null ? 0 : (prev + 1) % storyboard.length,
      );
    }, 4500);
    return () => window.clearInterval(id);
  }, [presenterMode, autoPlay, storyboard.length]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const loadTemplate = (id: string) => {
    const tpl = ARCHITECTURE_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setTemplateId(tpl.id);
    setDiagramTitle(tpl.name);
    setNodes(tpl.nodes.map((n) => ({ ...n })));
    setEdges(tpl.edges.map((e) => ({ ...e })));
    setStoryboard(
      tpl.storyboard.map((s) => ({
        ...s,
        highlightNodes: [...s.highlightNodes],
        highlightEdges: [...s.highlightEdges],
      })),
    );
    setSimConfig((prev) => ({
      ...prev,
      rps: tpl.defaultSimConfig.rps ?? 180,
      cacheHitRatio: tpl.defaultSimConfig.cacheHitRatio ?? 0.7,
      globalLatencyMs: 0,
      running: true,
    }));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setPresenterMode(false);
    setActiveStepIndex(null);
    setTemplateMenuOpen(false);
    window.setTimeout(() => canvasRef.current?.fitToView(), 40);
  };

  const handleDslTextChange = (nextText: string) => {
    setDslText(nextText);
    const result =
      dslFormat === 'mermaid'
        ? parseMermaidDsl(nextText, nodes)
        : parseYamlDsl(nextText, nodes);
    if (result.error) {
      setDslError(result.error);
      return;
    }
    setDslError(null);
    editingDslRef.current = true;
    setNodes(result.nodes);
    setEdges(result.edges);
  };

  const handleAddComponent = (type: ComponentType) => {
    const spec = COMPONENT_CATALOG[type];
    const count = nodes.filter((n) => n.type === type).length + 1;
    const id = `${type.replace(/-/g, '_')}_${Date.now().toString(36).slice(-3)}`;
    const maxX = nodes.reduce((m, n) => Math.max(m, n.x), 80);
    const newNode: ArchNode = {
      id,
      type,
      label: `${spec.name} ${count}`,
      subtitle: spec.defaultSubtitle,
      x: Math.min(1150, maxX > 900 ? 480 + (count * 35) % 240 : maxX + 40),
      y: 160 + ((nodes.length * 48) % 280),
      status: 'healthy',
      baseLatencyMs: spec.defaultLatencyMs,
      capacityRps: spec.defaultCapacityRps,
      cacheHitRatio: type === 'cache' ? 0.75 : undefined,
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
  };

  const handleMoveNode = useCallback((id: string, x: number, y: number) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, x, y } : n)));
  }, []);

  const handleUpdateNode = useCallback((id: string, patch: Partial<ArchNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  }, []);

  const handleSetNodeStatus = useCallback((id: string, status: NodeStatus) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, status } : n)),
    );
  }, []);

  const handleDeleteNode = useCallback((id: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((prev) => prev.filter((e) => e.from !== id && e.to !== id));
    setSelectedNodeId((curr) => (curr === id ? null : curr));
  }, []);

  const handleCreateEdge = useCallback((fromId: string, toId: string) => {
    setEdges((prev) => {
      if (prev.some((e) => e.from === fromId && e.to === toId)) return prev;
      const newEdge: ArchEdge = {
        id: `e_${fromId}_${toId}_${Date.now().toString(36).slice(-3)}`,
        from: fromId,
        to: toId,
        protocol: 'HTTPS',
        label: 'Request',
        kind: 'sync',
      };
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
      return [...prev, newEdge];
    });
  }, []);

  const handleUpdateEdge = useCallback((id: string, patch: Partial<ArchEdge>) => {
    setEdges((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const handleDeleteEdge = useCallback((id: string) => {
    setEdges((prev) => prev.filter((e) => e.id !== id));
    setSelectedEdgeId((curr) => (curr === id ? null : curr));
  }, []);

  const handleChaosMonkey = () => {
    const candidates = nodes.filter((n) => n.type !== 'client' && n.status === 'healthy');
    const pool = candidates.length > 0 ? candidates : nodes.filter((n) => n.type !== 'client');
    if (pool.length === 0) return;
    const victim = pool[Math.floor(Math.random() * pool.length)];
    const nextStatus: NodeStatus = Math.random() < 0.65 ? 'down' : 'degraded';
    handleSetNodeStatus(victim.id, nextStatus);
    showToast(
      `Chaos Monkey: ${victim.label} is now ${nextStatus.toUpperCase()}!`,
    );
  };

  const handleHealAll = () => {
    setNodes((prev) => prev.map((n) => ({ ...n, status: 'healthy' })));
    setSimConfig((prev) => ({ ...prev, globalLatencyMs: 0 }));
    showToast('All nodes restored to Healthy.');
  };

  const handleStartPresentation = () => {
    if (storyboard.length === 0) return;
    setPresenterMode(true);
    setActiveStepIndex(0);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setSidebarOpen(false);
  };

  const handleExitPresentation = () => {
    setPresenterMode(false);
    setAutoPlay(false);
    setActiveStepIndex(null);
    setSidebarOpen(true);
    window.setTimeout(() => canvasRef.current?.fitToView(), 60);
  };

  const handleAddStep = () => {
    const nextStep: StoryboardStep = {
      id: `step_${Date.now().toString(36)}`,
      title: `${storyboard.length + 1}. New Walkthrough Step`,
      description: 'Explain how traffic flows through these highlighted components.',
      highlightNodes: selectedNodeId ? [selectedNodeId] : nodes.slice(0, 2).map((n) => n.id),
      highlightEdges: [],
    };
    setStoryboard((prev) => [...prev, nextStep]);
    setActiveStepIndex(storyboard.length);
  };

  const handleUpdateStep = (index: number, patch: Partial<StoryboardStep>) => {
    setStoryboard((prev) =>
      prev.map((step, i) => {
        if (i !== index) return step;
        const merged = { ...step, ...patch };
        // Automatically highlight edges connecting highlighted nodes
        if (patch.highlightNodes) {
          const set = new Set(patch.highlightNodes);
          merged.highlightEdges = edges
            .filter((e) => set.has(e.from) && set.has(e.to))
            .map((e) => e.id);
        }
        return merged;
      }),
    );
  };

  const handleDeleteStep = (index: number) => {
    setStoryboard((prev) => prev.filter((_, i) => i !== index));
    if (activeStepIndex === index) setActiveStepIndex(null);
  };

  const handleExportPng = () => {
    setExportMenuOpen(false);
    const snap = canvasRef.current?.getSnapshotData();
    if (!snap) return;
    exportDiagramAsPng(diagramTitle, nodes, edges, snap.packets, snap.nodeMetrics, theme);
    showToast('Exported 2x Hi-Res PNG snapshot.');
  };

  const handleExportSvg = () => {
    setExportMenuOpen(false);
    const snap = canvasRef.current?.getSnapshotData();
    if (!snap) return;
    exportDiagramAsSvg(diagramTitle, nodes, edges, snap.nodeMetrics, theme);
    showToast('Exported crisp vector SVG diagram.');
  };

  const handleToggleWebmRecord = () => {
    setExportMenuOpen(false);
    if (isRecording) {
      recorderRef.current?.stop();
      recorderRef.current = null;
      return;
    }
    const canvas = canvasRef.current?.getCanvasElement();
    if (!canvas) return;
    setIsRecording(true);
    const handle = startCanvasWebmRecording(
      canvas,
      diagramTitle,
      8000,
      () => {
        setIsRecording(false);
        recorderRef.current = null;
        showToast('WebM animation downloaded!');
      },
      (err) => {
        setIsRecording(false);
        recorderRef.current = null;
        showToast(err);
      },
    );
    recorderRef.current = handle;
  };

  const activeStep =
    activeStepIndex !== null ? storyboard[activeStepIndex] ?? null : null;

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [nodes, selectedNodeId],
  );
  const selectedEdge = useMemo(
    () => (selectedEdgeId ? edges.find((e) => e.id === selectedEdgeId) ?? null : null),
    [edges, selectedEdgeId],
  );

  const hasChaosActive = useMemo(
    () => nodes.some((n) => n.status !== 'healthy') || simConfig.globalLatencyMs > 0,
    [nodes, simConfig.globalLatencyMs],
  );

  const isDark = theme === 'dark';

  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden ${
        isDark ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* TOP STUDIO HEADER */}
      <header
        className={`z-30 flex h-13 shrink-0 items-center justify-between border-b px-3.5 ${
          isDark
            ? 'border-slate-800 bg-slate-900/95'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? 'Hide Studio Panel' : 'Show Studio Panel'}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-500/10 hover:text-slate-900 dark:hover:text-white"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          {/* Brand Mark */}
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm">
              <Layers className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <h1 className="text-xs font-bold tracking-tight">
                System-Flow Studio
              </h1>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Interactive Architecture Explainer
              </p>
            </div>
          </div>

          <div className="mx-1 h-5 w-px bg-slate-300/60 dark:bg-slate-700" />

          {/* Template Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setTemplateMenuOpen((v) => !v);
                setExportMenuOpen(false);
              }}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                isDark
                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
              }`}
            >
              <span className="max-w-44 truncate">{diagramTitle}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {templateMenuOpen && (
              <div
                className={`absolute top-full left-0 z-50 mt-1.5 w-80 rounded-xl border p-1.5 shadow-xl ${
                  isDark
                    ? 'border-slate-700 bg-slate-900'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Architecture Templates
                </p>
                {ARCHITECTURE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => loadTemplate(tpl.id)}
                    className={`flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition ${
                      tpl.id === templateId
                        ? 'bg-blue-600/12 text-blue-600 dark:text-blue-400'
                        : isDark
                          ? 'hover:bg-slate-800'
                          : 'hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{tpl.name}</span>
                      <span className="rounded bg-slate-500/10 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-500">
                        {tpl.category}
                      </span>
                    </div>
                    <span className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                      {tpl.description}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {/* Zoom controls */}
          <div
            className={`hidden items-center rounded-lg border p-0.5 sm:flex ${
              isDark ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <button
              type="button"
              onClick={() => canvasRef.current?.zoomBy(0.85)}
              title="Zoom Out"
              className="rounded p-1 text-slate-500 hover:bg-slate-500/10 hover:text-slate-900 dark:hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => canvasRef.current?.fitToView()}
              title="Fit Diagram to View"
              className="rounded p-1 text-slate-500 hover:bg-slate-500/10 hover:text-slate-900 dark:hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => canvasRef.current?.zoomBy(1.18)}
              title="Zoom In"
              className="rounded p-1 text-slate-500 hover:bg-slate-500/10 hover:text-slate-900 dark:hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Presenter Mode Button */}
          <button
            type="button"
            onClick={presenterMode ? handleExitPresentation : handleStartPresentation}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              presenterMode
                ? 'border-blue-500 bg-blue-600 text-white'
                : isDark
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Presentation className="h-3.5 w-3.5" />
            {presenterMode ? 'Presenting' : 'Present'}
          </button>

          {/* Recording indicator or Export menu */}
          {isRecording ? (
            <button
              type="button"
              onClick={handleToggleWebmRecord}
              className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              Stop REC ({recordingSeconds}s)
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen((v) => !v);
                  setTemplateMenuOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>

              {exportMenuOpen && (
                <div
                  className={`absolute top-full right-0 z-50 mt-1.5 w-56 rounded-xl border p-1.5 shadow-xl ${
                    isDark
                      ? 'border-slate-700 bg-slate-900'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleToggleWebmRecord}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <Video className="h-4 w-4 text-red-500" />
                    <div>
                      <div className="font-semibold">Record WebM Video</div>
                      <div className="text-[10.5px] text-slate-500">
                        60fps animated clip (8s)
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <ImageIcon className="h-4 w-4 text-blue-500" />
                    <div>
                      <div className="font-semibold">High-Res PNG (2x)</div>
                      <div className="text-[10.5px] text-slate-500">
                        Crisp snapshot for slides
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSvg}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                    }`}
                  >
                    <FileCode2 className="h-4 w-4 text-emerald-500" />
                    <div>
                      <div className="font-semibold">Vector SVG</div>
                      <div className="text-[10.5px] text-slate-500">
                        Editable docs / RFC diagram
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title="Switch Light / Dark Canvas"
            className={`rounded-lg border p-1.5 transition ${
              isDark
                ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* MAIN STUDIO WORKSPACE */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <StudioSidebar
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            theme={theme}
            nodes={nodes}
            dslFormat={dslFormat}
            dslText={dslText}
            dslError={dslError}
            onDslFormatChange={setDslFormat}
            onDslTextChange={handleDslTextChange}
            onAddComponent={handleAddComponent}
            storyboard={storyboard}
            activeStepIndex={activeStepIndex}
            onSelectStep={(idx) => {
              setActiveStepIndex(idx);
              if (idx === null) canvasRef.current?.fitToView();
            }}
            onAddStep={handleAddStep}
            onUpdateStep={handleUpdateStep}
            onDeleteStep={handleDeleteStep}
            onStartPresentation={handleStartPresentation}
          />
        )}

        {/* CENTER INTERACTIVE CANVAS */}
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <ArchitectureCanvas
            ref={canvasRef}
            nodes={nodes}
            edges={edges}
            simConfig={simConfig}
            theme={theme}
            selectedNodeId={selectedNodeId}
            selectedEdgeId={selectedEdgeId}
            activeStep={activeStep}
            recordingBanner={isRecording ? `${diagramTitle} — System-Flow Studio` : undefined}
            onSelectNode={setSelectedNodeId}
            onSelectEdge={setSelectedEdgeId}
            onMoveNode={handleMoveNode}
            onCreateEdge={handleCreateEdge}
            onSetNodeStatus={handleSetNodeStatus}
            onDeleteNode={handleDeleteNode}
            onMetricsUpdate={setMetrics}
          />

          <TelemetryHud metrics={metrics} theme={theme} />

          {presenterMode && activeStepIndex !== null ? (
            <PresenterOverlay
              steps={storyboard}
              currentIndex={activeStepIndex}
              autoPlay={autoPlay}
              theme={theme}
              onSelectIndex={setActiveStepIndex}
              onToggleAutoPlay={() => setAutoPlay((v) => !v)}
              onExit={handleExitPresentation}
            />
          ) : (
            <ChaosControlBar
              config={simConfig}
              theme={theme}
              hasChaosActive={hasChaosActive}
              onChange={(patch) =>
                setSimConfig((prev) => ({ ...prev, ...patch }))
              }
              onTriggerChaosMonkey={handleChaosMonkey}
              onHealAll={handleHealAll}
            />
          )}

          {/* Toast Notification */}
          {toast && (
            <div className="pointer-events-none absolute top-4 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xl dark:bg-blue-600">
              {toast}
            </div>
          )}
        </main>

        {/* RIGHT CONTEXTUAL INSPECTOR */}
        {!presenterMode && (selectedNode || selectedEdge) && (
          <InspectorDrawer
            selectedNode={selectedNode}
            selectedEdge={selectedEdge}
            nodes={nodes}
            theme={theme}
            onClose={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            onUpdateNode={handleUpdateNode}
            onDeleteNode={handleDeleteNode}
            onUpdateEdge={handleUpdateEdge}
            onDeleteEdge={handleDeleteEdge}
          />
        )}
      </div>
    </div>
  );
}
