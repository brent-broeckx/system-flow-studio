import {
  ArchEdge,
  ArchNode,
  GlobalMetrics,
  NodeLiveMetrics,
  PacketKind,
  SimPacket,
  SimulationConfig,
} from '../types/architecture';

export interface SimulationState {
  packets: SimPacket[];
  nodeMetrics: Map<string, NodeLiveMetrics>;
  globalMetrics: GlobalMetrics;
  nextPacketId: number;
  spawnAccumulator: number;
  metricsTimer: number;
  latencySamples: number[];
  totalCompleted: number;
  totalErrors: number;
  totalCacheHits: number;
  totalCacheLookups: number;
}

export function createSimulationState(nodes: ArchNode[]): SimulationState {
  const nodeMetrics = new Map<string, NodeLiveMetrics>();
  for (const n of nodes) {
    nodeMetrics.set(n.id, makeEmptyNodeMetrics());
  }
  return {
    packets: [],
    nodeMetrics,
    globalMetrics: {
      totalRps: 0,
      avgLatencyMs: 0,
      p99LatencyMs: 0,
      errorRate: 0,
      cacheHitRate: 0,
      activePackets: 0,
      maxQueueDepth: 0,
      circuitOpenCount: 0,
      throughputHistory: Array(28).fill(0),
      latencyHistory: Array(28).fill(0),
    },
    nextPacketId: 1,
    spawnAccumulator: 0,
    metricsTimer: 0,
    latencySamples: [],
    totalCompleted: 0,
    totalErrors: 0,
    totalCacheHits: 0,
    totalCacheLookups: 0,
  };
}

function makeEmptyNodeMetrics(): NodeLiveMetrics {
  return {
    rps: 0,
    latencyMs: 0,
    errorRate: 0,
    queueDepth: 0,
    circuitOpen: false,
    recentErrors: 0,
    recentRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    pulse: 0,
  };
}

export function stepSimulation(
  state: SimulationState,
  nodes: ArchNode[],
  edges: ArchEdge[],
  config: SimulationConfig,
  dt: number,
): void {
  const clampedDt = Math.min(dt, 0.08);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // Ensure every node has a metrics entry
  for (const n of nodes) {
    if (!state.nodeMetrics.has(n.id)) {
      state.nodeMetrics.set(n.id, makeEmptyNodeMetrics());
    }
    const m = state.nodeMetrics.get(n.id)!;
    m.pulse = Math.max(0, m.pulse - clampedDt * 3.2);
  }

  // Clean up deleted nodes
  for (const key of state.nodeMetrics.keys()) {
    if (!nodeMap.has(key)) state.nodeMetrics.delete(key);
  }

  if (!config.running) return;

  // Build adjacency list
  const outgoing = new Map<string, ArchEdge[]>();
  const incomingCount = new Map<string, number>();
  for (const n of nodes) {
    outgoing.set(n.id, []);
    incomingCount.set(n.id, 0);
  }
  for (const e of edges) {
    if (nodeMap.has(e.from) && nodeMap.has(e.to)) {
      outgoing.get(e.from)!.push(e);
      incomingCount.set(e.to, (incomingCount.get(e.to) ?? 0) + 1);
    }
  }

  // Identify entry nodes (clients, or root nodes with 0 incoming)
  let entryNodes = nodes.filter((n) => n.type === 'client');
  if (entryNodes.length === 0) {
    entryNodes = nodes.filter((n) => (incomingCount.get(n.id) ?? 0) === 0);
  }

  // Spawn rate mapped visually (keep particle count smooth & legible between 1 and ~180 active packets)
  const visualPacketsPerSec = Math.max(1.2, Math.min(28, config.rps / 14));
  state.spawnAccumulator += visualPacketsPerSec * clampedDt;

  const MAX_PACKETS = 180;
  while (state.spawnAccumulator >= 1 && state.packets.length < MAX_PACKETS && entryNodes.length > 0) {
    state.spawnAccumulator -= 1;
    const entry = entryNodes[Math.floor(Math.random() * entryNodes.length)];
    if (entry.status === 'down') continue;

    const outEdges = outgoing.get(entry.id) ?? [];
    if (outEdges.length === 0) continue;

    const chosenEdge = outEdges[Math.floor(Math.random() * outEdges.length)];
    const m = state.nodeMetrics.get(entry.id)!;
    m.recentRequests += 1;
    m.pulse = 1;

    spawnPacket(state, chosenEdge, 'request', config, 0, 1, false);
  }

  // Advance packets
  const surviving: SimPacket[] = [];

  for (const pkt of state.packets) {
    const targetNode = nodeMap.get(pkt.toId);
    const sourceNode = nodeMap.get(pkt.fromId);
    if (!targetNode || !sourceNode) continue;

    // Slow down packets traveling toward degraded nodes or with global latency
    const latencyFactor =
      1 /
      (1 +
        config.globalLatencyMs / 260 +
        (targetNode.status === 'degraded' ? 0.9 : 0));
    pkt.progress += pkt.speed * latencyFactor * clampedDt;

    if (pkt.progress < 1) {
      surviving.push(pkt);
      continue;
    }

    // Packet arrived at targetNode (or returned to sourceNode if reverse)
    if (pkt.reverse) {
      // Returned cache hit or error pulse completed
      const srcM = state.nodeMetrics.get(pkt.fromId);
      if (srcM) srcM.pulse = Math.max(srcM.pulse, 0.7);
      continue;
    }

    const tm = state.nodeMetrics.get(targetNode.id)!;
    tm.recentRequests += 1;
    tm.pulse = 1;

    // Calculate hop latency
    const loadRatio = tm.rps / Math.max(1, targetNode.capacityRps);
    const overloadPenalty = loadRatio > 0.85 ? (loadRatio - 0.85) * 90 : 0;
    const statusPenalty = targetNode.status === 'degraded' ? targetNode.baseLatencyMs * 2.6 + 65 : 0;
    const hopLatency =
      targetNode.baseLatencyMs +
      config.globalLatencyMs * 0.35 +
      overloadPenalty +
      statusPenalty +
      Math.random() * 6;
    const totalLatency = pkt.latencyAccumMs + hopLatency;

    // Check if target is DOWN or Circuit Breaker is OPEN
    const isCircuitOpen = config.circuitBreakerEnabled && tm.circuitOpen;
    const isDown = targetNode.status === 'down';
    const isDegradedFail =
      targetNode.status === 'degraded' && Math.random() < 0.24;

    if (isDown || isCircuitOpen || isDegradedFail) {
      tm.recentErrors += 1;
      state.totalErrors += 1;
      state.totalCompleted += 1;
      state.latencySamples.push(totalLatency + (isCircuitOpen ? 4 : 180));

      // Check if source node has a fallback edge we haven't taken yet
      const sourceOut = outgoing.get(pkt.fromId) ?? [];
      const fallbackEdge = sourceOut.find(
        (e) => e.kind === 'fallback' && e.to !== targetNode.id,
      );

      if (fallbackEdge && pkt.kind !== 'fallback') {
        const fbTarget = nodeMap.get(fallbackEdge.to);
        if (fbTarget && fbTarget.status !== 'down') {
          spawnPacket(state, fallbackEdge, 'fallback', config, totalLatency, pkt.attempt, false);
          continue;
        }
      }

      // Retry logic if enabled and circuit isn't open
      if (config.retryEnabled && !isCircuitOpen && pkt.attempt < 2 && surviving.length < MAX_PACKETS) {
        const origEdge = edges.find((e) => e.id === pkt.edgeId);
        if (origEdge) {
          spawnPacket(state, origEdge, 'retry', config, totalLatency + 40, pkt.attempt + 1, false);
        }
      } else if (surviving.length < MAX_PACKETS) {
        // Bounce an error packet back to caller
        const origEdge = edges.find((e) => e.id === pkt.edgeId);
        if (origEdge) {
          spawnPacket(state, origEdge, 'error', config, totalLatency, pkt.attempt, true);
        }
      }
      continue;
    }

    // Cache hit / miss handling
    if (targetNode.type === 'cache') {
      state.totalCacheLookups += 1;
      const effectiveHitRatio =
        targetNode.cacheHitRatio !== undefined
          ? (targetNode.cacheHitRatio * 0.4 + config.cacheHitRatio * 0.6)
          : config.cacheHitRatio;

      if (Math.random() < effectiveHitRatio) {
        tm.cacheHits += 1;
        state.totalCacheHits += 1;
        state.totalCompleted += 1;
        state.latencySamples.push(totalLatency);
        // Bounce a green cache-hit response back to caller
        const origEdge = edges.find((e) => e.id === pkt.edgeId);
        if (origEdge && surviving.length < MAX_PACKETS) {
          spawnPacket(state, origEdge, 'cache-hit', config, totalLatency, 1, true);
        }
        continue;
      } else {
        tm.cacheMisses += 1;
      }
    }

    // Queue backpressure handling
    const targetOut = outgoing.get(targetNode.id) ?? [];
    if (targetNode.type === 'queue') {
      const consumerEdges = targetOut;
      const healthyConsumers = consumerEdges.filter((e) => {
        const c = nodeMap.get(e.to);
        return c && c.status === 'healthy';
      });
      const degradedConsumers = consumerEdges.filter((e) => {
        const c = nodeMap.get(e.to);
        return c && c.status === 'degraded';
      });

      if (healthyConsumers.length === 0 && consumerEdges.length > 0) {
        // Backpressure builds up when consumers are degraded/down!
        const delta = degradedConsumers.length > 0 ? 4.5 : 8.5;
        tm.queueDepth = Math.min(100, tm.queueDepth + delta);
        if (degradedConsumers.length === 0) {
          // Messages buffered in queue; stop here
          state.totalCompleted += 1;
          state.latencySamples.push(totalLatency);
          continue;
        }
      } else if (loadRatio > 0.85) {
        tm.queueDepth = Math.min(100, tm.queueDepth + 3.2);
      } else {
        tm.queueDepth = Math.max(0, tm.queueDepth - 2.2);
      }
    }

    // Forward packet to downstream edges
    const nonFallbackOut = targetOut.filter((e) => e.kind !== 'fallback');
    if (nonFallbackOut.length === 0) {
      state.totalCompleted += 1;
      state.latencySamples.push(totalLatency);
      continue;
    }

    // Load balancer picks one healthy target (failover away from down targets)
    if (targetNode.type === 'load-balancer') {
      const healthyTargets = nonFallbackOut.filter((e) => {
        const dest = nodeMap.get(e.to);
        const destM = state.nodeMetrics.get(e.to);
        return (
          dest &&
          dest.status !== 'down' &&
          !(config.circuitBreakerEnabled && destM?.circuitOpen)
        );
      });
      const pool = healthyTargets.length > 0 ? healthyTargets : nonFallbackOut;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (surviving.length < MAX_PACKETS) {
        spawnPacket(state, chosen, pkt.kind, config, totalLatency, 1, false);
      }
      continue;
    }

    // Fan-out: separate cache, async/replication, and sync edges
    const cacheEdges = nonFallbackOut.filter((e) => e.kind === 'cache');
    const asyncEdges = nonFallbackOut.filter((e) => e.kind === 'async' || e.kind === 'replication');
    const syncEdges = nonFallbackOut.filter((e) => e.kind === 'sync');

    // If there is a cache edge AND sync edges, route a portion to cache first
    if (cacheEdges.length > 0 && syncEdges.length > 0) {
      if (Math.random() < 0.65) {
        const ce = cacheEdges[Math.floor(Math.random() * cacheEdges.length)];
        if (surviving.length < MAX_PACKETS) {
          spawnPacket(state, ce, 'request', config, totalLatency, 1, false);
        }
      } else {
        const se = syncEdges[Math.floor(Math.random() * syncEdges.length)];
        if (surviving.length < MAX_PACKETS) {
          spawnPacket(state, se, 'request', config, totalLatency, 1, false);
        }
      }
    } else if (cacheEdges.length > 0) {
      const ce = cacheEdges[Math.floor(Math.random() * cacheEdges.length)];
      if (surviving.length < MAX_PACKETS) {
        spawnPacket(state, ce, 'request', config, totalLatency, 1, false);
      }
    } else if (syncEdges.length > 0) {
      // Fan out to up to 2 sync dependencies
      const targets =
        syncEdges.length <= 2
          ? syncEdges
          : [syncEdges[Math.floor(Math.random() * syncEdges.length)]];
      for (const se of targets) {
        if (surviving.length < MAX_PACKETS) {
          spawnPacket(state, se, pkt.kind === 'fallback' ? 'fallback' : 'request', config, totalLatency, 1, false);
        }
      }
    }

    // Always fire async / replication edges probabilistically so they stay lively
    for (const ae of asyncEdges) {
      if (Math.random() < 0.7 && surviving.length < MAX_PACKETS) {
        spawnPacket(state, ae, 'async', config, totalLatency, 1, false);
      }
    }
  }

  state.packets = surviving;

  // Periodic metrics aggregation (every 0.45s)
  state.metricsTimer += clampedDt;
  if (state.metricsTimer >= 0.45) {
    const windowSec = state.metricsTimer;
    state.metricsTimer = 0;

    // Scale factor from visual packets to configured RPS
    const scale = Math.max(1, config.rps / Math.max(1.2, visualPacketsPerSec));

    let maxQueue = 0;
    let cbOpenCount = 0;

    for (const n of nodes) {
      const m = state.nodeMetrics.get(n.id)!;
      const instantRps = (m.recentRequests / windowSec) * scale;
      m.rps = m.rps * 0.55 + instantRps * 0.45;
      const instantErr = m.recentRequests > 0 ? m.recentErrors / m.recentRequests : 0;
      m.errorRate = m.errorRate * 0.5 + instantErr * 0.5;

      // Circuit breaker state machine
      if (!config.circuitBreakerEnabled) {
        m.circuitOpen = false;
      } else if (n.status === 'down' && m.recentErrors >= 1) {
        m.circuitOpen = true;
      } else if (m.errorRate > 0.45 && m.recentRequests >= 2) {
        m.circuitOpen = true;
      } else if (n.status === 'healthy' && m.circuitOpen) {
        // Half-open recovery
        m.circuitOpen = false;
      }

      if (m.circuitOpen) cbOpenCount++;

      // Slowly drain queue if node is healthy and consumers are healthy
      if (n.type === 'queue') {
        const consumerEdges = outgoing.get(n.id) ?? [];
        const allHealthy = consumerEdges.every((e) => nodeMap.get(e.to)?.status === 'healthy');
        if (allHealthy && m.rps < n.capacityRps * 0.85) {
          m.queueDepth = Math.max(0, m.queueDepth - 4);
        }
        maxQueue = Math.max(maxQueue, m.queueDepth);
      } else {
        m.queueDepth = 0;
      }

      const loadRatio = m.rps / Math.max(1, n.capacityRps);
      m.latencyMs =
        n.status === 'down'
          ? 0
          : Math.round(
              n.baseLatencyMs +
                config.globalLatencyMs * 0.35 +
                (n.status === 'degraded' ? n.baseLatencyMs * 2.5 + 60 : 0) +
                (loadRatio > 0.85 ? (loadRatio - 0.85) * 90 : 0),
            );

      m.recentRequests = 0;
      m.recentErrors = 0;
    }

    // Global aggregates
    const samples = state.latencySamples.slice().sort((a, b) => a - b);
    const avgLat =
      samples.length > 0
        ? samples.reduce((s, v) => s + v, 0) / samples.length
        : state.globalMetrics.avgLatencyMs;
    const p99Lat =
      samples.length > 0
        ? samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.99))]
        : state.globalMetrics.p99LatencyMs;

    const errRate =
      state.totalCompleted > 0 ? state.totalErrors / state.totalCompleted : 0;
    const hitRate =
      state.totalCacheLookups > 0
        ? state.totalCacheHits / state.totalCacheLookups
        : config.cacheHitRatio;

    const effectiveTotalRps = Math.round(
      nodes
        .filter((n) => n.type === 'client')
        .reduce((acc, n) => acc + (state.nodeMetrics.get(n.id)?.rps ?? 0), 0) ||
        config.rps,
    );

    const nextThroughput = [...state.globalMetrics.throughputHistory.slice(1), effectiveTotalRps];
    const nextLatency = [...state.globalMetrics.latencyHistory.slice(1), Math.round(p99Lat)];

    state.globalMetrics = {
      totalRps: effectiveTotalRps,
      avgLatencyMs: Math.round(avgLat),
      p99LatencyMs: Math.round(p99Lat),
      errorRate: state.globalMetrics.errorRate * 0.4 + errRate * 0.6,
      cacheHitRate: hitRate,
      activePackets: state.packets.length,
      maxQueueDepth: Math.round(maxQueue),
      circuitOpenCount: cbOpenCount,
      throughputHistory: nextThroughput,
      latencyHistory: nextLatency,
    };

    state.latencySamples = [];
    state.totalCompleted = 0;
    state.totalErrors = 0;
    state.totalCacheHits = 0;
    state.totalCacheLookups = 0;
  }
}

function spawnPacket(
  state: SimulationState,
  edge: ArchEdge,
  kind: PacketKind,
  config: SimulationConfig,
  latencyAccumMs: number,
  attempt: number,
  reverse: boolean,
): void {
  const baseSpeed = (0.72 + Math.random() * 0.25) * config.packetSpeed;
  state.packets.push({
    id: state.nextPacketId++,
    edgeId: edge.id,
    fromId: edge.from,
    toId: edge.to,
    progress: 0,
    speed: kind === 'cache-hit' ? baseSpeed * 1.4 : kind === 'error' ? baseSpeed * 1.25 : baseSpeed,
    kind,
    reverse,
    latencyAccumMs,
    attempt,
    trail: [],
  });
}
