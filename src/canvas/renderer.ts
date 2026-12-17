import {
  ArchEdge,
  ArchNode,
  CameraState,
  ComponentType,
  NodeLiveMetrics,
  PacketKind,
  SimPacket,
  StoryboardStep,
  ThemeMode,
} from '../types/architecture';
import { COMPONENT_CATALOG, NODE_HEIGHT, NODE_WIDTH } from '../data/componentCatalog';

export interface RenderOptions {
  nodes: ArchNode[];
  edges: ArchEdge[];
  packets: SimPacket[];
  nodeMetrics: Map<string, NodeLiveMetrics>;
  camera: CameraState;
  theme: ThemeMode;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  hoveredNodeId: string | null;
  activeStep: StoryboardStep | null;
  connectingFromId: string | null;
  pointerWorld: { x: number; y: number } | null;
  timeSec: number;
  exportBanner?: string;
}

export interface EdgeCurve {
  sx: number;
  sy: number;
  cx1: number;
  cy1: number;
  cx2: number;
  cy2: number;
  ex: number;
  ey: number;
}

export function computeEdgeCurve(from: ArchNode, to: ArchNode): EdgeCurve {
  const fromCx = from.x + NODE_WIDTH / 2;
  const fromCy = from.y + NODE_HEIGHT / 2;
  const toCx = to.x + NODE_WIDTH / 2;
  const toCy = to.y + NODE_HEIGHT / 2;

  const dx = toCx - fromCx;
  const dy = toCy - fromCy;

  let sx: number;
  let sy: number;
  let ex: number;
  let ey: number;
  let cx1: number;
  let cy1: number;
  let cx2: number;
  let cy2: number;

  if (Math.abs(dx) >= Math.abs(dy) * 0.72) {
    // Horizontal connection (left/right ports)
    const dir = dx >= 0 ? 1 : -1;
    sx = dir > 0 ? from.x + NODE_WIDTH : from.x;
    sy = fromCy;
    ex = dir > 0 ? to.x : to.x + NODE_WIDTH;
    ey = toCy;
    const handle = Math.max(48, Math.min(140, Math.abs(ex - sx) * 0.48));
    cx1 = sx + dir * handle;
    cy1 = sy;
    cx2 = ex - dir * handle;
    cy2 = ey;
  } else {
    // Vertical connection (top/bottom ports)
    const dir = dy >= 0 ? 1 : -1;
    sx = fromCx;
    sy = dir > 0 ? from.y + NODE_HEIGHT : from.y;
    ex = toCx;
    ey = dir > 0 ? to.y : to.y + NODE_HEIGHT;
    const handle = Math.max(42, Math.min(120, Math.abs(ey - sy) * 0.48));
    cx1 = sx;
    cy1 = sy + dir * handle;
    cx2 = ex;
    cy2 = ey - dir * handle;
  }

  return { sx, sy, cx1, cy1, cx2, cy2, ex, ey };
}

export function evalCubicBezier(curve: EdgeCurve, t: number): { x: number; y: number } {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * curve.sx + 3 * mt2 * t * curve.cx1 + 3 * mt * t2 * curve.cx2 + t2 * t * curve.ex,
    y: mt2 * mt * curve.sy + 3 * mt2 * t * curve.cy1 + 3 * mt * t2 * curve.cy2 + t2 * t * curve.ey,
  };
}

export function evalCubicTangent(curve: EdgeCurve, t: number): { dx: number; dy: number } {
  const mt = 1 - t;
  const dx =
    3 * mt * mt * (curve.cx1 - curve.sx) +
    6 * mt * t * (curve.cx2 - curve.cx1) +
    3 * t * t * (curve.ex - curve.cx2);
  const dy =
    3 * mt * mt * (curve.cy1 - curve.sy) +
    6 * mt * t * (curve.cy2 - curve.cy1) +
    3 * t * t * (curve.ey - curve.cy2);
  return { dx, dy };
}

function getPalette(theme: ThemeMode) {
  if (theme === 'dark') {
    return {
      bg: '#0b1120',
      dot: 'rgba(148, 163, 184, 0.16)',
      cardBg: '#131c31',
      cardBorder: '#26344f',
      cardShadow: 'rgba(2, 6, 23, 0.55)',
      textPrimary: '#f1f5f9',
      textSecondary: '#94a3b8',
      edgeDefault: '#475569',
      edgeCache: '#fb7185',
      edgeAsync: '#fbbf24',
      edgeFallback: '#a78bfa',
      edgeReplication: '#34d399',
      pillBg: '#1e293b',
      pillBorder: '#334155',
      pillText: '#cbd5e1',
    };
  }
  return {
    bg: '#f8fafc',
    dot: 'rgba(100, 116, 139, 0.22)',
    cardBg: '#ffffff',
    cardBorder: '#cbd5e1',
    cardShadow: 'rgba(15, 23, 42, 0.08)',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    edgeDefault: '#94a3b8',
    edgeCache: '#e11d48',
    edgeAsync: '#d97706',
    edgeFallback: '#7c3aed',
    edgeReplication: '#059669',
    pillBg: '#ffffff',
    pillBorder: '#cbd5e1',
    pillText: '#334155',
  };
}

function getPacketColor(kind: PacketKind, theme: ThemeMode): string {
  switch (kind) {
    case 'cache-hit':
      return theme === 'dark' ? '#34d399' : '#059669';
    case 'retry':
      return theme === 'dark' ? '#fbbf24' : '#d97706';
    case 'error':
      return theme === 'dark' ? '#f87171' : '#dc2626';
    case 'fallback':
      return theme === 'dark' ? '#c084fc' : '#7c3aed';
    case 'async':
      return theme === 'dark' ? '#fb923c' : '#ea580c';
    default:
      return theme === 'dark' ? '#38bdf8' : '#2563eb';
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawComponentIcon(
  ctx: CanvasRenderingContext2D,
  type: ComponentType,
  cx: number,
  cy: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (type) {
    case 'client': {
      // Laptop / monitor
      drawRoundedRect(ctx, cx - 8, cy - 6, 16, 10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy + 7);
      ctx.lineTo(cx + 10, cy + 7);
      ctx.stroke();
      break;
    }
    case 'cdn': {
      // Globe
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 3.6, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.stroke();
      break;
    }
    case 'api-gateway': {
      // Shield / gate
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8.5);
      ctx.lineTo(cx + 7.5, cy - 5);
      ctx.lineTo(cx + 7.5, cy + 1.5);
      ctx.quadraticCurveTo(cx + 7.5, cy + 7, cx, cy + 9);
      ctx.quadraticCurveTo(cx - 7.5, cy + 7, cx - 7.5, cy + 1.5);
      ctx.lineTo(cx - 7.5, cy - 5);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'load-balancer': {
      // Split arrows
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx - 1, cy);
      ctx.lineTo(cx + 6, cy - 5.5);
      ctx.moveTo(cx - 1, cy);
      ctx.lineTo(cx + 6, cy + 5.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 7, cy - 5.5, 1.8, 0, Math.PI * 2);
      ctx.arc(cx + 7, cy + 5.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'microservice': {
      // Hexagon
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * 8;
        const py = cy + Math.sin(a) * 8;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'queue': {
      // Stacked horizontal pipes/messages
      for (const dy of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy + dy);
        ctx.lineTo(cx + 8, cy + dy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 7.5);
      ctx.lineTo(cx + 8.5, cy - 5);
      ctx.lineTo(cx + 5, cy - 2.5);
      ctx.stroke();
      break;
    }
    case 'cache': {
      // Lightning bolt
      ctx.beginPath();
      ctx.moveTo(cx + 1.5, cy - 8.5);
      ctx.lineTo(cx - 5.5, cy + 1);
      ctx.lineTo(cx, cy + 1);
      ctx.lineTo(cx - 1.5, cy + 8.5);
      ctx.lineTo(cx + 5.5, cy - 1);
      ctx.lineTo(cx, cy - 1);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'database': {
      // Cylinder
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5.5, 7, 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 5.5);
      ctx.lineTo(cx - 7, cy + 5.5);
      ctx.ellipse(cx, cy + 5.5, 7, 2.8, 0, Math.PI, 0, true);
      ctx.lineTo(cx + 7, cy - 5.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, 7, 2.5, 0, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'external-api': {
      // Cloud
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 6);
      ctx.lineTo(cx + 5.5, cy + 6);
      ctx.arc(cx + 5.5, cy + 2, 4, Math.PI / 2, -Math.PI / 2, true);
      ctx.arc(cx + 0.5, cy - 2, 5, 0, Math.PI, true);
      ctx.arc(cx - 5, cy + 2, 4, -Math.PI / 2, Math.PI / 2, true);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'worker': {
      // Gear / cog
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 5.2, cy + Math.sin(a) * 5.2);
        ctx.lineTo(cx + Math.cos(a) * 8.2, cy + Math.sin(a) * 8.2);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

export function renderArchitectureCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: RenderOptions,
): void {
  const palette = getPalette(opts.theme);
  const { camera, nodes, edges, packets, nodeMetrics, activeStep, timeSec } = opts;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  // 1. Clear background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Engineering dot grid (screen-space aligned with camera)
  const gridSpacing = 28 * camera.zoom;
  if (gridSpacing >= 8) {
    const offsetX = ((camera.x % gridSpacing) + gridSpacing) % gridSpacing;
    const offsetY = ((camera.y % gridSpacing) + gridSpacing) % gridSpacing;
    ctx.fillStyle = palette.dot;
    const dotSize = Math.max(1.1, Math.min(2, camera.zoom * 1.4));
    for (let gx = offsetX; gx < width; gx += gridSpacing) {
      for (let gy = offsetY; gy < height; gy += gridSpacing) {
        ctx.fillRect(gx, gy, dotSize, dotSize);
      }
    }
  }

  // Transform into world space
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.zoom, camera.zoom);

  const highlightNodeSet = activeStep ? new Set(activeStep.highlightNodes) : null;
  const highlightEdgeSet = activeStep ? new Set(activeStep.highlightEdges) : null;

  const curveMap = new Map<string, EdgeCurve>();

  // 3. Draw Edges
  for (const edge of edges) {
    const from = nodeMap.get(edge.from);
    const to = nodeMap.get(edge.to);
    if (!from || !to) continue;

    const curve = computeEdgeCurve(from, to);
    curveMap.set(edge.id, curve);

    const isSelected = opts.selectedEdgeId === edge.id;
    const isHighlighted = !highlightEdgeSet || highlightEdgeSet.has(edge.id);

    ctx.save();
    ctx.globalAlpha = isHighlighted ? 1 : 0.16;

    let stroke = palette.edgeDefault;
    if (edge.kind === 'cache') stroke = palette.edgeCache;
    else if (edge.kind === 'async') stroke = palette.edgeAsync;
    else if (edge.kind === 'fallback') stroke = palette.edgeFallback;
    else if (edge.kind === 'replication') stroke = palette.edgeReplication;

    // Base curve
    ctx.beginPath();
    ctx.moveTo(curve.sx, curve.sy);
    ctx.bezierCurveTo(curve.cx1, curve.cy1, curve.cx2, curve.cy2, curve.ex, curve.ey);
    ctx.strokeStyle = isSelected ? '#2563eb' : stroke;
    ctx.lineWidth = isSelected ? 3 : isHighlighted && highlightEdgeSet ? 2.6 : 1.9;

    if (edge.kind === 'async' || edge.kind === 'replication') {
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -timeSec * 22;
    } else if (edge.kind === 'fallback') {
      ctx.setLineDash([3, 4]);
    } else {
      ctx.setLineDash([]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead at end
    const tan = evalCubicTangent(curve, 0.99);
    const angle = Math.atan2(tan.dy, tan.dx);
    const headLen = 9;
    ctx.fillStyle = isSelected ? '#2563eb' : stroke;
    ctx.beginPath();
    ctx.moveTo(curve.ex, curve.ey);
    ctx.lineTo(
      curve.ex - headLen * Math.cos(angle - Math.PI / 6.5),
      curve.ey - headLen * Math.sin(angle - Math.PI / 6.5),
    );
    ctx.lineTo(
      curve.ex - headLen * Math.cos(angle + Math.PI / 6.5),
      curve.ey - headLen * Math.sin(angle + Math.PI / 6.5),
    );
    ctx.closePath();
    ctx.fill();

    // Protocol + Label pill at curve midpoint
    const pillText = edge.protocol && edge.label
      ? `${edge.protocol} · ${edge.label}`
      : edge.protocol || edge.label || '';
    if (pillText) {
      const mid = evalCubicBezier(curve, 0.5);
      ctx.font = '500 9.5px "IBM Plex Mono", monospace';
      const displayPill = truncateText(ctx, pillText, 128);
      const textW = ctx.measureText(displayPill).width;
      const pw = textW + 10;
      const ph = 16;
      drawRoundedRect(ctx, mid.x - pw / 2, mid.y - ph / 2, pw, ph, 4);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#2563eb' : palette.pillBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = palette.pillText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(displayPill, mid.x, mid.y + 0.5);
    }

    ctx.restore();
  }

  // 4. Connection draft line (when user drags from a node's output port)
  if (opts.connectingFromId && opts.pointerWorld) {
    const src = nodeMap.get(opts.connectingFromId);
    if (src) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(src.x + NODE_WIDTH, src.y + NODE_HEIGHT / 2);
      ctx.lineTo(opts.pointerWorld.x, opts.pointerWorld.y);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Animated Packets with motion trails
  for (const pkt of packets) {
    const curve = curveMap.get(pkt.edgeId);
    if (!curve) continue;
    const isHighlighted = !highlightEdgeSet || highlightEdgeSet.has(pkt.edgeId);
    const t = pkt.reverse ? 1 - pkt.progress : pkt.progress;
    const pos = evalCubicBezier(curve, Math.max(0, Math.min(1, t)));
    const color = getPacketColor(pkt.kind, opts.theme);

    ctx.save();
    ctx.globalAlpha = isHighlighted ? 1 : 0.14;

    // Soft trail behind packet
    for (let i = 1; i <= 3; i++) {
      const dt = pkt.reverse ? t + i * 0.032 : t - i * 0.032;
      if (dt < 0 || dt > 1) continue;
      const tp = evalCubicBezier(curve, dt);
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(1.5, 4.4 - i * 0.9), 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = (isHighlighted ? 0.35 : 0.06) * (1 - i * 0.25);
      ctx.fill();
    }

    // Main glowing particle
    ctx.globalAlpha = isHighlighted ? 1 : 0.16;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, pkt.kind === 'error' ? 5.2 : 4.4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = opts.theme === 'dark' ? 10 : 6;
    ctx.fill();

    // Inner bright core
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  }

  // 6. Draw Nodes (ByteByteGo-style crisp cards)
  for (const node of nodes) {
    const spec = COMPONENT_CATALOG[node.type];
    const metrics = nodeMetrics.get(node.id);
    const isSelected = opts.selectedNodeId === node.id;
    const isHovered = opts.hoveredNodeId === node.id;
    const isHighlighted = !highlightNodeSet || highlightNodeSet.has(node.id);

    const accent = opts.theme === 'dark' ? spec.accentDark : spec.accentLight;
    const tint = opts.theme === 'dark' ? spec.tintDark : spec.tintLight;

    ctx.save();
    ctx.globalAlpha = isHighlighted ? 1 : 0.22;

    // Pulse ring when active traffic hits node
    if (metrics && metrics.pulse > 0.05 && node.status !== 'down') {
      ctx.save();
      drawRoundedRect(
        ctx,
        node.x - 4 * metrics.pulse,
        node.y - 4 * metrics.pulse,
        NODE_WIDTH + 8 * metrics.pulse,
        NODE_HEIGHT + 8 * metrics.pulse,
        14,
      );
      ctx.strokeStyle = node.status === 'degraded' ? '#f59e0b' : accent;
      ctx.globalAlpha = metrics.pulse * 0.28 * (isHighlighted ? 1 : 0.2);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Card shadow + background
    ctx.save();
    ctx.shadowColor = palette.cardShadow;
    ctx.shadowBlur = isSelected ? 18 : 10;
    ctx.shadowOffsetY = 4;
    drawRoundedRect(ctx, node.x, node.y, NODE_WIDTH, NODE_HEIGHT, 11);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();

    // Card border (color-coded for selection or chaos state)
    drawRoundedRect(ctx, node.x, node.y, NODE_WIDTH, NODE_HEIGHT, 11);
    let borderColor = palette.cardBorder;
    let borderWidth = 1.4;
    if (node.status === 'down') {
      borderColor = '#ef4444';
      borderWidth = 2.2;
    } else if (metrics?.circuitOpen) {
      borderColor = '#a855f7';
      borderWidth = 2.2;
    } else if (node.status === 'degraded') {
      borderColor = '#f59e0b';
      borderWidth = 2.2;
    } else if (isSelected) {
      borderColor = '#2563eb';
      borderWidth = 2.4;
    } else if (isHovered) {
      borderColor = accent;
      borderWidth = 1.8;
    }
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();

    // Left accent bar
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(node.x + 11, node.y + 1);
    ctx.lineTo(node.x + 5, node.y + 1);
    ctx.quadraticCurveTo(node.x + 1, node.y + 1, node.x + 1, node.y + 11);
    ctx.lineTo(node.x + 1, node.y + NODE_HEIGHT - 11);
    ctx.quadraticCurveTo(node.x + 1, node.y + NODE_HEIGHT - 1, node.x + 5, node.y + NODE_HEIGHT - 1);
    ctx.lineTo(node.x + 5, node.y + 1);
    ctx.fillStyle = node.status === 'down' ? '#ef4444' : node.status === 'degraded' ? '#f59e0b' : accent;
    ctx.fill();
    ctx.restore();

    // Icon badge
    const iconBoxX = node.x + 13;
    const iconBoxY = node.y + 15;
    drawRoundedRect(ctx, iconBoxX, iconBoxY, 34, 34, 8);
    ctx.fillStyle = tint;
    ctx.fill();
    drawComponentIcon(ctx, node.type, iconBoxX + 17, iconBoxY + 17, accent);

    // Node Title & Subtitle
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '600 12.5px "IBM Plex Sans", sans-serif';
    const maxTextW = NODE_WIDTH - 64;
    ctx.fillText(truncateText(ctx, node.label, maxTextW), node.x + 55, node.y + 14);

    if (node.subtitle) {
      ctx.fillStyle = palette.textSecondary;
      ctx.font = '400 10.5px "IBM Plex Sans", sans-serif';
      ctx.fillText(truncateText(ctx, node.subtitle, maxTextW), node.x + 55, node.y + 31);
    }

    // Bottom live metrics strip inside card
    const rpsVal = Math.round(metrics?.rps ?? 0);
    const latVal = metrics?.latencyMs ?? node.baseLatencyMs;
    ctx.font = '500 9.5px "IBM Plex Mono", monospace';
    ctx.fillStyle = palette.textSecondary;
    const metricText =
      node.status === 'down'
        ? 'OFFLINE · 0 RPS'
        : `${rpsVal} rps · ${latVal}ms`;
    ctx.fillText(metricText, node.x + 55, node.y + 53);

    // Queue depth backpressure bar for Queue nodes
    if (node.type === 'queue' && metrics && metrics.queueDepth > 2) {
      const barX = node.x + 13;
      const barY = node.y + NODE_HEIGHT - 8;
      const barW = NODE_WIDTH - 26;
      drawRoundedRect(ctx, barX, barY, barW, 4, 2);
      ctx.fillStyle = opts.theme === 'dark' ? '#1e293b' : '#e2e8f0';
      ctx.fill();
      drawRoundedRect(ctx, barX, barY, (barW * Math.min(100, metrics.queueDepth)) / 100, 4, 2);
      ctx.fillStyle = metrics.queueDepth > 65 ? '#ef4444' : '#f59e0b';
      ctx.fill();
    }

    // Top-right status pill (DOWN / DEGRADED / CB OPEN / Healthy dot)
    if (node.status === 'down') {
      drawStatusBadge(ctx, node.x + NODE_WIDTH - 6, node.y - 9, 'DOWN', '#ef4444', '#ffffff');
    } else if (metrics?.circuitOpen) {
      drawStatusBadge(ctx, node.x + NODE_WIDTH - 6, node.y - 9, 'CB OPEN', '#9333ea', '#ffffff');
    } else if (node.status === 'degraded') {
      drawStatusBadge(ctx, node.x + NODE_WIDTH - 6, node.y - 9, 'SLOW', '#f59e0b', '#0f172a');
    } else {
      ctx.beginPath();
      ctx.arc(node.x + NODE_WIDTH - 12, node.y + 13, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    }

    // Output port handle when hovered or selected (drag to connect!)
    if (isHovered || isSelected) {
      const portX = node.x + NODE_WIDTH;
      const portY = node.y + NODE_HEIGHT / 2;
      ctx.beginPath();
      ctx.arc(portX, portY, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#2563eb';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  ctx.restore();

  // Optional clean title/watermark banner during export
  if (opts.exportBanner) {
    ctx.save();
    ctx.fillStyle = opts.theme === 'dark' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    drawRoundedRect(ctx, 18, 16, 330, 34, 8);
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '600 13px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.exportBanner, 30, 33);
    ctx.restore();
  }
}

function drawStatusBadge(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  topY: number,
  text: string,
  bg: string,
  fg: string,
) {
  ctx.save();
  ctx.font = '700 9px "IBM Plex Mono", monospace';
  const w = ctx.measureText(text).width + 10;
  const h = 16;
  drawRoundedRect(ctx, rightX - w, topY, w, h, 4);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rightX - w / 2, topY + h / 2 + 0.5);
  ctx.restore();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 2 && ctx.measureText(s + '…').width > maxWidth) {
    s = s.slice(0, -1);
  }
  return s + '…';
}
