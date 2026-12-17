export type ComponentType =
  | 'client'
  | 'cdn'
  | 'api-gateway'
  | 'load-balancer'
  | 'microservice'
  | 'queue'
  | 'cache'
  | 'database'
  | 'external-api'
  | 'worker';

export type NodeStatus = 'healthy' | 'degraded' | 'down';

export type EdgeKind = 'sync' | 'async' | 'cache' | 'fallback' | 'replication';

export type ThemeMode = 'light' | 'dark';

export interface ArchNode {
  id: string;
  type: ComponentType;
  label: string;
  subtitle?: string;
  x: number;
  y: number;
  status: NodeStatus;
  baseLatencyMs: number;
  capacityRps: number;
  cacheHitRatio?: number;
}

export interface ArchEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  protocol?: string;
  kind: EdgeKind;
}

export interface StoryboardStep {
  id: string;
  title: string;
  description: string;
  highlightNodes: string[];
  highlightEdges: string[];
  chaosAction?: {
    nodeId: string;
    status: NodeStatus;
  };
}

export interface SimulationConfig {
  rps: number;
  globalLatencyMs: number;
  cacheHitRatio: number;
  retryEnabled: boolean;
  circuitBreakerEnabled: boolean;
  packetSpeed: number;
  running: boolean;
}

export interface ArchitectureTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  nodes: ArchNode[];
  edges: ArchEdge[];
  storyboard: StoryboardStep[];
  defaultSimConfig: Partial<SimulationConfig>;
}

export type PacketKind = 'request' | 'cache-hit' | 'retry' | 'error' | 'fallback' | 'async';

export interface SimPacket {
  id: number;
  edgeId: string;
  fromId: string;
  toId: string;
  progress: number; // 0..1
  speed: number; // progress per second
  kind: PacketKind;
  reverse?: boolean;
  latencyAccumMs: number;
  attempt: number;
  trail: Array<{ x: number; y: number }>;
}

export interface NodeLiveMetrics {
  rps: number;
  latencyMs: number;
  errorRate: number; // 0..1
  queueDepth: number; // 0..100
  circuitOpen: boolean;
  recentErrors: number;
  recentRequests: number;
  cacheHits: number;
  cacheMisses: number;
  pulse: number; // 0..1 visual hit pulse
}

export interface GlobalMetrics {
  totalRps: number;
  avgLatencyMs: number;
  p99LatencyMs: number;
  errorRate: number; // 0..1
  cacheHitRate: number; // 0..1
  activePackets: number;
  maxQueueDepth: number;
  circuitOpenCount: number;
  throughputHistory: number[];
  latencyHistory: number[];
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface ComponentSpec {
  type: ComponentType;
  name: string;
  shortLabel: string;
  description: string;
  accentLight: string;
  accentDark: string;
  tintLight: string;
  tintDark: string;
  defaultLatencyMs: number;
  defaultCapacityRps: number;
  defaultSubtitle: string;
}
