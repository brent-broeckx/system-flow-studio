import yaml from 'js-yaml';
import {
  ArchEdge,
  ArchNode,
  ComponentType,
  EdgeKind,
  NodeStatus,
} from '../types/architecture';
import { COMPONENT_CATALOG, COMPONENT_TYPE_LIST } from '../data/componentCatalog';

export type DslFormat = 'mermaid' | 'yaml';

export interface DslParseResult {
  nodes: ArchNode[];
  edges: ArchEdge[];
  error?: string;
}

const VALID_TYPES = new Set<string>(COMPONENT_TYPE_LIST);
const VALID_KINDS = new Set<string>(['sync', 'async', 'cache', 'fallback', 'replication']);
const VALID_STATUS = new Set<string>(['healthy', 'degraded', 'down']);

function normalizeType(raw?: string): ComponentType {
  if (!raw) return 'microservice';
  const cleaned = raw.trim().toLowerCase().replace(/_/g, '-');
  if (VALID_TYPES.has(cleaned)) return cleaned as ComponentType;
  if (cleaned === 'gw' || cleaned === 'gateway') return 'api-gateway';
  if (cleaned === 'lb') return 'load-balancer';
  if (cleaned === 'db' || cleaned === 'postgres' || cleaned === 'mysql') return 'database';
  if (cleaned === 'redis') return 'cache';
  if (cleaned === 'kafka' || cleaned === 'broker') return 'queue';
  if (cleaned === 'service' || cleaned === 'svc') return 'microservice';
  if (cleaned === 'external' || cleaned === '3rd-party') return 'external-api';
  return 'microservice';
}

function normalizeKind(raw?: string, arrow?: string): EdgeKind {
  if (raw) {
    const cleaned = raw.trim().toLowerCase();
    if (VALID_KINDS.has(cleaned)) return cleaned as EdgeKind;
  }
  if (arrow === '-.->') return 'async';
  if (arrow === '==>') return 'fallback';
  if (arrow === '~~>') return 'replication';
  return 'sync';
}

function normalizeStatus(raw?: string): NodeStatus {
  if (raw && VALID_STATUS.has(raw.trim().toLowerCase())) {
    return raw.trim().toLowerCase() as NodeStatus;
  }
  return 'healthy';
}

/**
 * Computes clean left-to-right layered coordinates for nodes that don't have
 * existing positions, while preserving positions of nodes already on canvas.
 */
function autoLayoutMissing(
  nodes: ArchNode[],
  edges: ArchEdge[],
  existingMap: Map<string, ArchNode>,
): ArchNode[] {
  const missing = nodes.filter((n) => !existingMap.has(n.id) && (n.x === 0 && n.y === 0));
  if (missing.length === 0) return nodes;

  const incomingCount = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const n of nodes) {
    incomingCount.set(n.id, 0);
    outgoing.set(n.id, []);
  }
  for (const e of edges) {
    if (incomingCount.has(e.to)) {
      incomingCount.set(e.to, (incomingCount.get(e.to) ?? 0) + 1);
    }
    outgoing.get(e.from)?.push(e.to);
  }

  // Topological layering via BFS
  const layer = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if ((incomingCount.get(n.id) ?? 0) === 0 || n.type === 'client') {
      layer.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0 && nodes.length > 0) {
    layer.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLayer = layer.get(curr) ?? 0;
    for (const next of outgoing.get(curr) ?? []) {
      const candidate = currLayer + 1;
      if ((layer.get(next) ?? -1) < candidate && candidate < 12) {
        layer.set(next, candidate);
        queue.push(next);
      }
    }
  }

  const byLayer = new Map<number, ArchNode[]>();
  for (const n of nodes) {
    const l = layer.get(n.id) ?? 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l)!.push(n);
  }

  return nodes.map((n) => {
    const prev = existingMap.get(n.id);
    if (prev) {
      return { ...n, x: prev.x, y: prev.y };
    }
    if (n.x !== 0 || n.y !== 0) return n;
    const l = layer.get(n.id) ?? 0;
    const colNodes = byLayer.get(l) ?? [n];
    const idx = colNodes.findIndex((item) => item.id === n.id);
    const totalHeight = (colNodes.length - 1) * 135;
    return {
      ...n,
      x: 80 + l * 255,
      y: Math.max(70, 260 - totalHeight / 2 + idx * 135),
    };
  });
}

export function serializeToMermaidDsl(nodes: ArchNode[], edges: ArchEdge[]): string {
  const lines: string[] = [
    '# System-Flow DSL (Mermaid-style)',
    '# Nodes: node <id> [<type>] "<label>" ("<subtitle>") (@x,y)',
    '# Edges: <from> --> |<protocol>: <label>| <to>   (--> sync, -.-> async, ==> fallback, ~~> replication)',
    '',
  ];

  for (const n of nodes) {
    const sub = n.subtitle ? ` ("${n.subtitle}")` : '';
    const statusTag = n.status !== 'healthy' ? ` !${n.status}` : '';
    lines.push(
      `node ${n.id} [${n.type}] "${n.label}"${sub}${statusTag} @${Math.round(n.x)},${Math.round(n.y)}`,
    );
  }

  lines.push('');

  for (const e of edges) {
    const arrow =
      e.kind === 'async'
        ? '-.->'
        : e.kind === 'fallback'
          ? '==>'
          : e.kind === 'replication'
            ? '~~>'
            : '-->';
    const parts = [e.protocol, e.label].filter(Boolean);
    const kindHint = e.kind === 'cache' ? ' [cache]' : '';
    const mid = parts.length > 0 ? ` |${parts.join(': ')}|` : '';
    lines.push(`${e.from} ${arrow}${mid} ${e.to}${kindHint}`);
  }

  return lines.join('\n');
}

export function parseMermaidDsl(
  text: string,
  existingNodes: ArchNode[],
): DslParseResult {
  const existingMap = new Map(existingNodes.map((n) => [n.id, n]));
  const nodeMap = new Map<string, ArchNode>();
  const edges: ArchEdge[] = [];

  const lines = text.split(/\r?\n/);

  const ensureNode = (id: string) => {
    if (nodeMap.has(id)) return;
    const prev = existingMap.get(id);
    if (prev) {
      nodeMap.set(id, { ...prev });
      return;
    }
    const spec = COMPONENT_CATALOG.microservice;
    nodeMap.set(id, {
      id,
      type: 'microservice',
      label: id.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      subtitle: spec.defaultSubtitle,
      x: 0,
      y: 0,
      status: 'healthy',
      baseLatencyMs: spec.defaultLatencyMs,
      capacityRps: spec.defaultCapacityRps,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('//') || raw.startsWith('graph ') || raw.startsWith('flowchart ')) {
      continue;
    }

    // Node declaration: node id [type] "Label" ("Subtitle") !status @x,y
    if (raw.startsWith('node ')) {
      const match = raw.match(
        /^node\s+([a-zA-Z0-9_-]+)\s*(?:\[([^\]]+)\])?\s*"([^"]+)"(?:\s*\("([^"]*)"\))?(?:\s*!([a-zA-Z-]+))?(?:\s*@(-?\d+)\s*,\s*(-?\d+))?$/,
      );
      if (!match) {
        return {
          nodes: existingNodes,
          edges: [],
          error: `Line ${i + 1}: Invalid node syntax. Expected: node id [type] "Label"`,
        };
      }
      const [, id, rawType, label, subtitle, rawStatus, rawX, rawY] = match;
      const type = normalizeType(rawType);
      const spec = COMPONENT_CATALOG[type];
      const prev = existingMap.get(id);
      const x = rawX !== undefined ? Number(rawX) : prev ? prev.x : 0;
      const y = rawY !== undefined ? Number(rawY) : prev ? prev.y : 0;
      nodeMap.set(id, {
        id,
        type,
        label,
        subtitle: subtitle ?? prev?.subtitle ?? spec.defaultSubtitle,
        x,
        y,
        status: rawStatus ? normalizeStatus(rawStatus) : prev?.status ?? 'healthy',
        baseLatencyMs: prev?.baseLatencyMs ?? spec.defaultLatencyMs,
        capacityRps: prev?.capacityRps ?? spec.defaultCapacityRps,
        cacheHitRatio: prev?.cacheHitRatio ?? (type === 'cache' ? 0.75 : undefined),
      });
      continue;
    }

    // Edge declaration: from --> |PROTO: Label| to [kind]
    const edgeMatch = raw.match(
      /^([a-zA-Z0-9_-]+)\s*(-->|-\.->|==>|~~>)\s*(?:\|([^|]*)\|)?\s*([a-zA-Z0-9_-]+)(?:\s*\[([a-zA-Z-]+)\])?$/,
    );
    if (edgeMatch) {
      const [, from, arrow, pipeContent, to, rawKind] = edgeMatch;
      ensureNode(from);
      ensureNode(to);
      let protocol: string | undefined;
      let label: string | undefined;
      if (pipeContent) {
        const idx = pipeContent.indexOf(':');
        if (idx !== -1) {
          protocol = pipeContent.slice(0, idx).trim() || undefined;
          label = pipeContent.slice(idx + 1).trim() || undefined;
        } else {
          label = pipeContent.trim() || undefined;
        }
      }
      edges.push({
        id: `e_${from}_${to}_${edges.length + 1}`,
        from,
        to,
        protocol,
        label,
        kind: normalizeKind(rawKind, arrow),
      });
      continue;
    }

    return {
      nodes: existingNodes,
      edges: [],
      error: `Line ${i + 1}: Unrecognized statement "${raw.slice(0, 42)}"`,
    };
  }

  const parsedNodes = autoLayoutMissing(Array.from(nodeMap.values()), edges, existingMap);
  return { nodes: parsedNodes, edges };
}

export function serializeToYamlDsl(nodes: ArchNode[], edges: ArchEdge[]): string {
  const doc = {
    nodes: nodes.map((n) => ({
      id: n.id,
      type: n.type,
      label: n.label,
      ...(n.subtitle ? { subtitle: n.subtitle } : {}),
      ...(n.status !== 'healthy' ? { status: n.status } : {}),
      latencyMs: n.baseLatencyMs,
      capacityRps: n.capacityRps,
      x: Math.round(n.x),
      y: Math.round(n.y),
    })),
    edges: edges.map((e) => ({
      from: e.from,
      to: e.to,
      ...(e.protocol ? { protocol: e.protocol } : {}),
      ...(e.label ? { label: e.label } : {}),
      kind: e.kind,
    })),
  };

  return yaml.dump(doc, { indent: 2, lineWidth: 100, noRefs: true });
}

interface RawYamlDoc {
  nodes?: Array<Record<string, unknown>>;
  edges?: Array<Record<string, unknown>>;
}

export function parseYamlDsl(
  text: string,
  existingNodes: ArchNode[],
): DslParseResult {
  try {
    const parsed = yaml.load(text) as RawYamlDoc | null;
    if (!parsed || typeof parsed !== 'object') {
      return { nodes: existingNodes, edges: [], error: 'YAML document must contain nodes and edges.' };
    }
    const existingMap = new Map(existingNodes.map((n) => [n.id, n]));
    const nodes: ArchNode[] = [];
    const seenIds = new Set<string>();

    for (const raw of parsed.nodes ?? []) {
      const id = String(raw.id ?? '').trim();
      if (!id || seenIds.has(id)) continue;
      seenIds.add(id);
      const type = normalizeType(typeof raw.type === 'string' ? raw.type : undefined);
      const spec = COMPONENT_CATALOG[type];
      const prev = existingMap.get(id);
      nodes.push({
        id,
        type,
        label: String(raw.label ?? id),
        subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : prev?.subtitle ?? spec.defaultSubtitle,
        status: normalizeStatus(typeof raw.status === 'string' ? raw.status : undefined),
        baseLatencyMs: typeof raw.latencyMs === 'number' ? raw.latencyMs : prev?.baseLatencyMs ?? spec.defaultLatencyMs,
        capacityRps: typeof raw.capacityRps === 'number' ? raw.capacityRps : prev?.capacityRps ?? spec.defaultCapacityRps,
        cacheHitRatio: typeof raw.cacheHitRatio === 'number' ? raw.cacheHitRatio : prev?.cacheHitRatio,
        x: typeof raw.x === 'number' ? raw.x : prev?.x ?? 0,
        y: typeof raw.y === 'number' ? raw.y : prev?.y ?? 0,
      });
    }

    const edges: ArchEdge[] = [];
    for (const raw of parsed.edges ?? []) {
      const from = String(raw.from ?? '').trim();
      const to = String(raw.to ?? '').trim();
      if (!from || !to) continue;
      if (!seenIds.has(from)) {
        seenIds.add(from);
        const spec = COMPONENT_CATALOG.microservice;
        nodes.push({
          id: from,
          type: 'microservice',
          label: from,
          subtitle: spec.defaultSubtitle,
          x: 0,
          y: 0,
          status: 'healthy',
          baseLatencyMs: spec.defaultLatencyMs,
          capacityRps: spec.defaultCapacityRps,
        });
      }
      if (!seenIds.has(to)) {
        seenIds.add(to);
        const spec = COMPONENT_CATALOG.microservice;
        nodes.push({
          id: to,
          type: 'microservice',
          label: to,
          subtitle: spec.defaultSubtitle,
          x: 0,
          y: 0,
          status: 'healthy',
          baseLatencyMs: spec.defaultLatencyMs,
          capacityRps: spec.defaultCapacityRps,
        });
      }
      edges.push({
        id: `e_${from}_${to}_${edges.length + 1}`,
        from,
        to,
        protocol: typeof raw.protocol === 'string' ? raw.protocol : undefined,
        label: typeof raw.label === 'string' ? raw.label : undefined,
        kind: normalizeKind(typeof raw.kind === 'string' ? raw.kind : undefined),
      });
    }

    return {
      nodes: autoLayoutMissing(nodes, edges, existingMap),
      edges,
    };
  } catch (err) {
    return {
      nodes: existingNodes,
      edges: [],
      error: err instanceof Error ? err.message : 'Invalid YAML syntax',
    };
  }
}
