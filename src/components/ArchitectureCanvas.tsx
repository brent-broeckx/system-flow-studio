import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import {
  ArchEdge,
  ArchNode,
  CameraState,
  GlobalMetrics,
  NodeLiveMetrics,
  NodeStatus,
  SimPacket,
  SimulationConfig,
  StoryboardStep,
  ThemeMode,
} from '../types/architecture';
import { NODE_HEIGHT, NODE_WIDTH } from '../data/componentCatalog';
import {
  createSimulationState,
  SimulationState,
  stepSimulation,
} from '../simulation/engine';
import {
  computeEdgeCurve,
  evalCubicBezier,
  renderArchitectureCanvas,
} from '../canvas/renderer';
import { AlertTriangle, CheckCircle2, Trash2, ZapOff } from 'lucide-react';

export interface ArchitectureCanvasHandle {
  fitToView: (targetNodeIds?: string[]) => void;
  zoomBy: (factor: number) => void;
  getCanvasElement: () => HTMLCanvasElement | null;
  getSnapshotData: () => {
    packets: SimPacket[];
    nodeMetrics: Map<string, NodeLiveMetrics>;
  };
}

interface Props {
  nodes: ArchNode[];
  edges: ArchEdge[];
  simConfig: SimulationConfig;
  theme: ThemeMode;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  activeStep: StoryboardStep | null;
  recordingBanner?: string;
  onSelectNode: (id: string | null) => void;
  onSelectEdge: (id: string | null) => void;
  onMoveNode: (id: string, x: number, y: number) => void;
  onCreateEdge: (fromId: string, toId: string) => void;
  onSetNodeStatus: (id: string, status: NodeStatus) => void;
  onDeleteNode: (id: string) => void;
  onMetricsUpdate: (metrics: GlobalMetrics) => void;
}

export const ArchitectureCanvas = forwardRef<ArchitectureCanvasHandle, Props>(
  function ArchitectureCanvas(
    {
      nodes,
      edges,
      simConfig,
      theme,
      selectedNodeId,
      selectedEdgeId,
      activeStep,
      recordingBanner,
      onSelectNode,
      onSelectEdge,
      onMoveNode,
      onCreateEdge,
      onSetNodeStatus,
      onDeleteNode,
      onMetricsUpdate,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Keep latest props in refs so the 60fps loop never restarts unnecessarily
    const nodesRef = useRef(nodes);
    const edgesRef = useRef(edges);
    const simConfigRef = useRef(simConfig);
    const themeRef = useRef(theme);
    const selectedNodeRef = useRef(selectedNodeId);
    const selectedEdgeRef = useRef(selectedEdgeId);
    const activeStepRef = useRef(activeStep);
    const recordingBannerRef = useRef(recordingBanner);
    const onMetricsUpdateRef = useRef(onMetricsUpdate);

    nodesRef.current = nodes;
    edgesRef.current = edges;
    simConfigRef.current = simConfig;
    themeRef.current = theme;
    selectedNodeRef.current = selectedNodeId;
    selectedEdgeRef.current = selectedEdgeId;
    activeStepRef.current = activeStep;
    recordingBannerRef.current = recordingBanner;
    onMetricsUpdateRef.current = onMetricsUpdate;

    const simStateRef = useRef<SimulationState>(createSimulationState(nodes));
    const cameraRef = useRef<CameraState>({ x: 40, y: 40, zoom: 0.9 });
    const targetCameraRef = useRef<CameraState | null>(null);
    const hoveredNodeRef = useRef<string | null>(null);
    const connectingFromRef = useRef<string | null>(null);
    const pointerWorldRef = useRef<{ x: number; y: number } | null>(null);

    const dragModeRef = useRef<
      | { kind: 'none' }
      | { kind: 'pan'; startX: number; startY: number; camX: number; camY: number }
      | { kind: 'node'; nodeId: string; offsetX: number; offsetY: number }
      | { kind: 'connect'; fromId: string }
    >({ kind: 'none' });

    const [cursorStyle, setCursorStyle] = useState<string>('grab');
    const [cameraVersion, setCameraVersion] = useState(0);

    const computeFitCamera = (targetNodeIds?: string[]): CameraState => {
      const container = containerRef.current;
      const w = container?.clientWidth ?? 1100;
      const h = container?.clientHeight ?? 680;
      const list =
        targetNodeIds && targetNodeIds.length > 0
          ? nodesRef.current.filter((n) => targetNodeIds.includes(n.id))
          : nodesRef.current;

      if (list.length === 0) return { x: 40, y: 40, zoom: 1 };

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of list) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + NODE_WIDTH);
        maxY = Math.max(maxY, n.y + NODE_HEIGHT);
      }
      const padX = targetNodeIds ? 130 : 90;
      const padY = targetNodeIds ? 140 : 110;
      const boxW = Math.max(260, maxX - minX + padX * 2);
      const boxH = Math.max(200, maxY - minY + padY * 2);
      const zoom = Math.max(0.45, Math.min(1.22, Math.min(w / boxW, h / boxH)));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      return {
        x: w / 2 - cx * zoom,
        y: h / 2 - cy * zoom - 12,
        zoom,
      };
    };

    useImperativeHandle(ref, () => ({
      fitToView: (targetNodeIds?: string[]) => {
        targetCameraRef.current = computeFitCamera(targetNodeIds);
      },
      zoomBy: (factor: number) => {
        const container = containerRef.current;
        const cx = (container?.clientWidth ?? 1000) / 2;
        const cy = (container?.clientHeight ?? 600) / 2;
        const cam = cameraRef.current;
        const nextZoom = Math.max(0.35, Math.min(2.0, cam.zoom * factor));
        const worldX = (cx - cam.x) / cam.zoom;
        const worldY = (cy - cam.y) / cam.zoom;
        targetCameraRef.current = {
          x: cx - worldX * nextZoom,
          y: cy - worldY * nextZoom,
          zoom: nextZoom,
        };
      },
      getCanvasElement: () => canvasRef.current,
      getSnapshotData: () => ({
        packets: simStateRef.current.packets,
        nodeMetrics: simStateRef.current.nodeMetrics,
      }),
    }));

    // Initial fit on mount
    useEffect(() => {
      const id = window.setTimeout(() => {
        cameraRef.current = computeFitCamera();
        setCameraVersion((v) => v + 1);
      }, 30);
      return () => window.clearTimeout(id);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Smoothly focus camera when storyboard step changes
    useEffect(() => {
      if (activeStep && activeStep.highlightNodes.length > 0) {
        targetCameraRef.current = computeFitCamera(activeStep.highlightNodes);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeStep?.id]);

    // 60fps simulation + HiDPI render loop
    useEffect(() => {
      let rafId = 0;
      let lastTs = performance.now();
      let metricsPushAccum = 0;

      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        // Smooth camera easing
        if (targetCameraRef.current) {
          const t = targetCameraRef.current;
          const c = cameraRef.current;
          const ease = 1 - Math.pow(0.0012, dt);
          c.x += (t.x - c.x) * ease;
          c.y += (t.y - c.y) * ease;
          c.zoom += (t.zoom - c.zoom) * ease;
          if (
            Math.abs(t.x - c.x) < 0.4 &&
            Math.abs(t.y - c.y) < 0.4 &&
            Math.abs(t.zoom - c.zoom) < 0.002
          ) {
            cameraRef.current = { ...t };
            targetCameraRef.current = null;
            setCameraVersion((v) => v + 1);
          }
        }

        // Step traffic/chaos simulation
        stepSimulation(
          simStateRef.current,
          nodesRef.current,
          edgesRef.current,
          simConfigRef.current,
          dt,
        );

        // Push global metrics to React HUD at ~3Hz to keep UI snappy
        metricsPushAccum += dt;
        if (metricsPushAccum >= 0.35) {
          metricsPushAccum = 0;
          onMetricsUpdateRef.current({ ...simStateRef.current.globalMetrics });
        }

        // Render canvas
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (canvas && container) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = container.clientWidth;
          const ch = container.clientHeight;
          if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
            canvas.width = Math.round(cw * dpr);
            canvas.height = Math.round(ch * dpr);
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.scale(dpr, dpr);
            renderArchitectureCanvas(ctx, cw, ch, {
              nodes: nodesRef.current,
              edges: edgesRef.current,
              packets: simStateRef.current.packets,
              nodeMetrics: simStateRef.current.nodeMetrics,
              camera: cameraRef.current,
              theme: themeRef.current,
              selectedNodeId: selectedNodeRef.current,
              selectedEdgeId: selectedEdgeRef.current,
              hoveredNodeId: hoveredNodeRef.current,
              activeStep: activeStepRef.current,
              connectingFromId: connectingFromRef.current,
              pointerWorld: pointerWorldRef.current,
              timeSec: now / 1000,
              exportBanner: recordingBannerRef.current,
            });
            ctx.restore();
          }
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }, []);

    const screenToWorld = (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cam = cameraRef.current;
      return {
        x: (sx - cam.x) / cam.zoom,
        y: (sy - cam.y) / cam.zoom,
      };
    };

    const hitTestNode = (wx: number, wy: number): ArchNode | null => {
      for (let i = nodesRef.current.length - 1; i >= 0; i--) {
        const n = nodesRef.current[i];
        if (wx >= n.x && wx <= n.x + NODE_WIDTH && wy >= n.y && wy <= n.y + NODE_HEIGHT) {
          return n;
        }
      }
      return null;
    };

    const hitTestOutputPort = (wx: number, wy: number): ArchNode | null => {
      for (let i = nodesRef.current.length - 1; i >= 0; i--) {
        const n = nodesRef.current[i];
        const px = n.x + NODE_WIDTH;
        const py = n.y + NODE_HEIGHT / 2;
        if (Math.hypot(wx - px, wy - py) <= 11) {
          return n;
        }
      }
      return null;
    };

    const hitTestEdge = (wx: number, wy: number): ArchEdge | null => {
      const nodeMap = new Map(nodesRef.current.map((n) => [n.id, n]));
      for (const e of edgesRef.current) {
        const from = nodeMap.get(e.from);
        const to = nodeMap.get(e.to);
        if (!from || !to) continue;
        const curve = computeEdgeCurve(from, to);
        for (let step = 1; step < 18; step++) {
          const pt = evalCubicBezier(curve, step / 18);
          if (Math.hypot(wx - pt.x, wy - pt.y) < 12) {
            return e;
          }
        }
      }
      return null;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      targetCameraRef.current = null;
      const world = screenToWorld(e.clientX, e.clientY);
      pointerWorldRef.current = world;

      // 1. Check output port drag-to-connect
      const portNode = hitTestOutputPort(world.x, world.y);
      if (portNode) {
        dragModeRef.current = { kind: 'connect', fromId: portNode.id };
        connectingFromRef.current = portNode.id;
        setCursorStyle('crosshair');
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // 2. Check node click/drag
      const hitNode = hitTestNode(world.x, world.y);
      if (hitNode) {
        onSelectNode(hitNode.id);
        onSelectEdge(null);
        dragModeRef.current = {
          kind: 'node',
          nodeId: hitNode.id,
          offsetX: world.x - hitNode.x,
          offsetY: world.y - hitNode.y,
        };
        setCursorStyle('grabbing');
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }

      // 3. Check edge click
      const hitEdge = hitTestEdge(world.x, world.y);
      if (hitEdge) {
        onSelectEdge(hitEdge.id);
        onSelectNode(null);
        return;
      }

      // 4. Pan canvas
      onSelectNode(null);
      onSelectEdge(null);
      dragModeRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
      };
      setCursorStyle('grabbing');
      e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const world = screenToWorld(e.clientX, e.clientY);
      pointerWorldRef.current = world;

      const drag = dragModeRef.current;
      if (drag.kind === 'pan') {
        cameraRef.current.x = drag.camX + (e.clientX - drag.startX);
        cameraRef.current.y = drag.camY + (e.clientY - drag.startY);
        setCameraVersion((v) => v + 1);
        return;
      }

      if (drag.kind === 'node') {
        const snap = 10;
        const nx = Math.round((world.x - drag.offsetX) / snap) * snap;
        const ny = Math.round((world.y - drag.offsetY) / snap) * snap;
        onMoveNode(drag.nodeId, nx, ny);
        return;
      }

      if (drag.kind === 'connect') {
        const target = hitTestNode(world.x, world.y);
        hoveredNodeRef.current = target && target.id !== drag.fromId ? target.id : null;
        return;
      }

      // Idle hover cursor
      const port = hitTestOutputPort(world.x, world.y);
      if (port) {
        hoveredNodeRef.current = port.id;
        setCursorStyle('crosshair');
        return;
      }
      const node = hitTestNode(world.x, world.y);
      hoveredNodeRef.current = node?.id ?? null;
      if (node) {
        setCursorStyle('pointer');
      } else {
        setCursorStyle('grab');
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragModeRef.current;
      if (drag.kind === 'connect') {
        const world = screenToWorld(e.clientX, e.clientY);
        const target = hitTestNode(world.x, world.y);
        if (target && target.id !== drag.fromId) {
          onCreateEdge(drag.fromId, target.id);
        }
        connectingFromRef.current = null;
      }
      dragModeRef.current = { kind: 'none' };
      setCursorStyle('grab');
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      targetCameraRef.current = null;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const cam = cameraRef.current;
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      const nextZoom = Math.max(0.35, Math.min(2.1, cam.zoom * factor));
      const worldX = (mx - cam.x) / cam.zoom;
      const worldY = (my - cam.y) / cam.zoom;
      cameraRef.current = {
        x: mx - worldX * nextZoom,
        y: my - worldY * nextZoom,
        zoom: nextZoom,
      };
      setCameraVersion((v) => v + 1);
    };

    // Floating quick-chaos bar positioned directly above the selected node
    const selectedNode = selectedNodeId
      ? nodes.find((n) => n.id === selectedNodeId) ?? null
      : null;
    const cam = cameraRef.current;
    // Reference cameraVersion so floating pill re-aligns during pan/zoom
    void cameraVersion;
    const quickBarPos = selectedNode
      ? {
          left: selectedNode.x * cam.zoom + cam.x + (NODE_WIDTH * cam.zoom) / 2,
          top: selectedNode.y * cam.zoom + cam.y - 44,
        }
      : null;

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none"
          style={{ cursor: cursorStyle }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
        />

        {/* One-Click Chaos Quick Bar for Selected Node */}
        {selectedNode && quickBarPos && !activeStep && (
          <div
            className={`pointer-events-auto absolute z-20 flex -translate-x-1/2 items-center gap-1 rounded-lg border px-1.5 py-1 shadow-lg backdrop-blur-md transition-opacity ${
              theme === 'dark'
                ? 'border-slate-700 bg-slate-900/95 text-slate-200'
                : 'border-slate-200 bg-white/95 text-slate-700'
            }`}
            style={{ left: quickBarPos.left, top: Math.max(12, quickBarPos.top) }}
          >
            <button
              type="button"
              onClick={() => onSetNodeStatus(selectedNode.id, 'healthy')}
              title="Set Healthy"
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                selectedNode.status === 'healthy'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'hover:bg-slate-500/10'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Healthy
            </button>
            <button
              type="button"
              onClick={() => onSetNodeStatus(selectedNode.id, 'degraded')}
              title="Inject Latency / Degrade Node"
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                selectedNode.status === 'degraded'
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                  : 'hover:bg-slate-500/10'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Degrade
            </button>
            <button
              type="button"
              onClick={() => onSetNodeStatus(selectedNode.id, 'down')}
              title="Kill Node (Trigger Retries / Circuit Breaker / Fallback)"
              className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
                selectedNode.status === 'down'
                  ? 'bg-red-500/20 text-red-600 dark:text-red-400'
                  : 'hover:bg-slate-500/10'
              }`}
            >
              <ZapOff className="h-3.5 w-3.5" />
              Kill
            </button>
            <div className="mx-0.5 h-4 w-px bg-slate-400/30" />
            <button
              type="button"
              onClick={() => onDeleteNode(selectedNode.id)}
              title="Delete Node"
              className="rounded p-1 text-red-500 transition hover:bg-red-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  },
);
