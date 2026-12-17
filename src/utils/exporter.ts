import {
  ArchEdge,
  ArchNode,
  NodeLiveMetrics,
  SimPacket,
  ThemeMode,
} from '../types/architecture';
import { COMPONENT_CATALOG, NODE_HEIGHT, NODE_WIDTH } from '../data/componentCatalog';
import { computeEdgeCurve, evalCubicBezier, evalCubicTangent, renderArchitectureCanvas } from '../canvas/renderer';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function computeBounds(nodes: ArchNode[]) {
  if (nodes.length === 0) {
    return { minX: 0, minY: 0, width: 960, height: 540 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + NODE_WIDTH);
    maxY = Math.max(maxY, n.y + NODE_HEIGHT);
  }
  const pad = 72;
  return {
    minX: minX - pad,
    minY: minY - pad - 24,
    width: Math.max(720, maxX - minX + pad * 2),
    height: Math.max(440, maxY - minY + pad * 2 + 24),
  };
}

export function exportDiagramAsPng(
  title: string,
  nodes: ArchNode[],
  edges: ArchEdge[],
  packets: SimPacket[],
  nodeMetrics: Map<string, NodeLiveMetrics>,
  theme: ThemeMode,
): void {
  const bounds = computeBounds(nodes);
  const scale = 2;
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.round(bounds.width * scale);
  offscreen.height = Math.round(bounds.height * scale);
  const ctx = offscreen.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);
  renderArchitectureCanvas(ctx, bounds.width, bounds.height, {
    nodes,
    edges,
    packets,
    nodeMetrics,
    camera: { x: -bounds.minX, y: -bounds.minY, zoom: 1 },
    theme,
    selectedNodeId: null,
    selectedEdgeId: null,
    hoveredNodeId: null,
    activeStep: null,
    connectingFromId: null,
    pointerWorld: null,
    timeSec: 0,
    exportBanner: title,
  });

  offscreen.toBlob((blob) => {
    if (!blob) return;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'architecture';
    triggerDownload(blob, `${slug}.png`);
  }, 'image/png');
}

export function exportDiagramAsSvg(
  title: string,
  nodes: ArchNode[],
  edges: ArchEdge[],
  nodeMetrics: Map<string, NodeLiveMetrics>,
  theme: ThemeMode,
): void {
  const bounds = computeBounds(nodes);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const isDark = theme === 'dark';

  const bg = isDark ? '#0b1120' : '#f8fafc';
  const cardBg = isDark ? '#131c31' : '#ffffff';
  const cardBorder = isDark ? '#26344f' : '#cbd5e1';
  const textPrimary = isDark ? '#f1f5f9' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#475569';
  const pillBg = isDark ? '#1e293b' : '#ffffff';
  const pillBorder = isDark ? '#334155' : '#cbd5e1';

  const edgeColor = (kind: ArchEdge['kind']) => {
    if (kind === 'cache') return isDark ? '#fb7185' : '#e11d48';
    if (kind === 'async') return isDark ? '#fbbf24' : '#d97706';
    if (kind === 'fallback') return isDark ? '#a78bfa' : '#7c3aed';
    if (kind === 'replication') return isDark ? '#34d399' : '#059669';
    return isDark ? '#64748b' : '#94a3b8';
  };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" viewBox="${Math.round(bounds.minX)} ${Math.round(bounds.minY)} ${Math.round(bounds.width)} ${Math.round(bounds.height)}">`,
  );
  parts.push(`<defs>`);
  parts.push(
    `<pattern id="dotGrid" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="${isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.22)'}"/></pattern>`,
  );
  parts.push(`</defs>`);
  parts.push(
    `<rect x="${Math.round(bounds.minX)}" y="${Math.round(bounds.minY)}" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" fill="${bg}"/>`,
  );
  parts.push(
    `<rect x="${Math.round(bounds.minX)}" y="${Math.round(bounds.minY)}" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" fill="url(#dotGrid)"/>`,
  );

  // Title banner
  parts.push(
    `<g transform="translate(${Math.round(bounds.minX + 20)}, ${Math.round(bounds.minY + 18)})">` +
      `<rect width="320" height="32" rx="8" fill="${cardBg}" stroke="${cardBorder}" stroke-width="1"/>` +
      `<text x="14" y="21" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="13" font-weight="600" fill="${textPrimary}">${escapeXml(title)}</text>` +
      `</g>`,
  );

  // Edges
  for (const edge of edges) {
    const from = nodeMap.get(edge.from);
    const to = nodeMap.get(edge.to);
    if (!from || !to) continue;
    const curve = computeEdgeCurve(from, to);
    const color = edgeColor(edge.kind);
    const dash =
      edge.kind === 'async' || edge.kind === 'replication'
        ? ' stroke-dasharray="7 5"'
        : edge.kind === 'fallback'
          ? ' stroke-dasharray="3 4"'
          : '';
    parts.push(
      `<path d="M ${curve.sx} ${curve.sy} C ${curve.cx1} ${curve.cy1}, ${curve.cx2} ${curve.cy2}, ${curve.ex} ${curve.ey}" fill="none" stroke="${color}" stroke-width="2"${dash}/>`,
    );

    const tan = evalCubicTangent(curve, 0.99);
    const ang = Math.atan2(tan.dy, tan.dx);
    const hl = 9;
    const p1x = curve.ex - hl * Math.cos(ang - Math.PI / 6.5);
    const p1y = curve.ey - hl * Math.sin(ang - Math.PI / 6.5);
    const p2x = curve.ex - hl * Math.cos(ang + Math.PI / 6.5);
    const p2y = curve.ey - hl * Math.sin(ang + Math.PI / 6.5);
    parts.push(
      `<polygon points="${curve.ex},${curve.ey} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${color}"/>`,
    );

    const pillText = [edge.protocol, edge.label].filter(Boolean).join(' · ');
    if (pillText) {
      const mid = evalCubicBezier(curve, 0.5);
      const pw = pillText.length * 6.4 + 14;
      parts.push(
        `<rect x="${(mid.x - pw / 2).toFixed(1)}" y="${(mid.y - 9).toFixed(1)}" width="${pw.toFixed(1)}" height="18" rx="5" fill="${pillBg}" stroke="${pillBorder}" stroke-width="1"/>`,
      );
      parts.push(
        `<text x="${mid.x.toFixed(1)}" y="${(mid.y + 3.5).toFixed(1)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="500" fill="${textSecondary}">${escapeXml(pillText)}</text>`,
      );
    }
  }

  // Nodes
  for (const node of nodes) {
    const spec = COMPONENT_CATALOG[node.type];
    const accent = isDark ? spec.accentDark : spec.accentLight;
    const tint = isDark ? spec.tintDark : spec.tintLight;
    const m = nodeMetrics.get(node.id);
    const border =
      node.status === 'down'
        ? '#ef4444'
        : node.status === 'degraded'
          ? '#f59e0b'
          : cardBorder;
    const metricLine =
      node.status === 'down'
        ? 'OFFLINE · 0 RPS'
        : `${Math.round(m?.rps ?? 0)} rps · ${m?.latencyMs ?? node.baseLatencyMs}ms`;

    parts.push(`<g transform="translate(${Math.round(node.x)}, ${Math.round(node.y)})">`);
    parts.push(
      `<rect width="${NODE_WIDTH}" height="${NODE_HEIGHT}" rx="11" fill="${cardBg}" stroke="${border}" stroke-width="${node.status === 'healthy' ? 1.4 : 2.2}"/>`,
    );
    parts.push(`<rect x="1" y="6" width="4" height="${NODE_HEIGHT - 12}" rx="2" fill="${accent}"/>`);
    parts.push(`<rect x="13" y="15" width="34" height="34" rx="8" fill="${tint}"/>`);
    parts.push(
      `<text x="30" y="36" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="700" fill="${accent}">${escapeXml(spec.shortLabel.slice(0, 4))}</text>`,
    );
    parts.push(
      `<text x="55" y="26" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="12.5" font-weight="600" fill="${textPrimary}">${escapeXml(node.label)}</text>`,
    );
    if (node.subtitle) {
      parts.push(
        `<text x="55" y="42" font-family="IBM Plex Sans, system-ui, sans-serif" font-size="10.5" fill="${textSecondary}">${escapeXml(node.subtitle)}</text>`,
      );
    }
    parts.push(
      `<text x="55" y="62" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="${textSecondary}">${escapeXml(metricLine)}</text>`,
    );
    const dotColor =
      node.status === 'down' ? '#ef4444' : node.status === 'degraded' ? '#f59e0b' : '#10b981';
    parts.push(`<circle cx="${NODE_WIDTH - 12}" cy="13" r="3.6" fill="${dotColor}"/>`);
    parts.push(`</g>`);
  }

  parts.push(`</svg>`);

  const blob = new Blob([parts.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'architecture';
  triggerDownload(blob, `${slug}.svg`);
}

export interface VideoRecorderHandle {
  stop: () => void;
}

export function startCanvasWebmRecording(
  canvas: HTMLCanvasElement,
  title: string,
  durationMs: number,
  onFinished: () => void,
  onError: (msg: string) => void,
): VideoRecorderHandle | null {
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    onError('WebM recording is not supported in this browser.');
    return null;
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) {
    onError('No supported WebM codec found in this browser.');
    return null;
  }

  try {
    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mimeType });
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'system-flow';
      triggerDownload(blob, `${slug}-demo.webm`);
      onFinished();
    };

    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      onError('Recording failed while encoding WebM stream.');
    };

    recorder.start(250);
    const timer = window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, durationMs);

    return {
      stop: () => {
        window.clearTimeout(timer);
        if (recorder.state === 'recording') recorder.stop();
      },
    };
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Unable to start WebM recording.');
    return null;
  }
}
