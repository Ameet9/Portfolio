import type { GraphDiagram } from '../../data/book/types';

export interface Point {
  x: number;
  y: number;
}

export interface LaidOutNode extends Point {
  id: string;
  lines: string[];
  label: string;
  type: string;
  info?: string;
}

export interface LaidOutEdge {
  key: string;
  from: LaidOutNode;
  to: LaidOutNode;
  dashed: boolean;
  startArrow: boolean;
  endArrow: boolean;
  label: string[];
  step: number;
  path: string;
  labelAt: Point;
  /** Ids of unrelated nodes the line passes through. Empty in a good layout. */
  hits: string[];
}

export interface GraphLayout {
  width: number;
  height: number;
  nodes: LaidOutNode[];
  edges: LaidOutEdge[];
  groups: { label: string; titleX: number; x: number; y: number; w: number; h: number }[];
}

export const NODE_W = 104;
export const NODE_H = 50;
/** Room for the step number to the left of an edge label. */
export const BADGE_SPACE = 20;
const CHAR_W = 6;
const LINE_H = 13;
const PAD = 16;

export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && `${last} ${word}`.length <= max)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  // Very long words, such as a row of bits, are cut into pieces.
  return lines.flatMap((line) => line.match(/.{1,18}/g) ?? [line]);
}

/** Where a line from the centre of a node towards `to` leaves its box. */
function border(node: Point, to: Point): Point {
  const dx = to.x - node.x;
  const dy = to.y - node.y;
  if (!dx && !dy) return { x: node.x, y: node.y };
  const w = NODE_W / 2 + 3;
  const h = NODE_H / 2 + 3;
  const scale = Math.min(w / Math.abs(dx || 1e-9), h / Math.abs(dy || 1e-9));
  return { x: node.x + dx * scale, y: node.y + dy * scale };
}

const curvePoint = (a: Point, c: Point, b: Point, t: number): Point => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y,
});

interface Box extends Point {
  w: number;
  h: number;
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));

export const textWidth = (text: string) => text.length * CHAR_W;

const labelSize = (lines: string[]) => ({
  w: Math.max(0, ...lines.map((l) => l.length)) * CHAR_W + 6,
  h: lines.length * LINE_H + 2,
});

export function layoutGraph(
  diagram: Pick<GraphDiagram, 'nodes' | 'edges' | 'groups'>,
): GraphLayout {
  const raw = diagram.nodes.map((text) => {
    const [id, label, position, type, ...info] = text.split('|');
    const [col, row] = position.split(',').map(Number);
    return { id, label, col, row, type, info: info.join('|') || undefined };
  });
  const byId = new Map(raw.map((n) => [n.id, n]));

  const rawEdges = diagram.edges.map((text) => {
    const [link, label = '', step = ''] = text.split('|');
    const match = /^([^>~=-]+)([>~=-])(.+)$/.exec(link);
    if (!match) throw new Error(`Bad edge: ${text}`);
    const [, a, kind, b] = match;
    const from = byId.get(a);
    const to = byId.get(b);
    if (!from || !to) throw new Error(`Unknown node in edge: ${text}`);
    return { from, to, kind, label: label ? wrap(label, 14) : [], step: Number(step) || 0 };
  });

  // Widen the grid until labels fit between neighbours.
  let pitchX = 122;
  let pitchY = 88;
  for (const e of rawEdges) {
    const dx = Math.abs(e.to.col - e.from.col);
    const dy = Math.abs(e.to.row - e.from.row);
    if (!e.label.length) continue;
    const size = labelSize(e.label);
    if (dy < 0.4 && dx > 0)
      pitchX = Math.max(
        pitchX,
        Math.min(205, (NODE_W + size.w + (e.step ? BADGE_SPACE : 0) + 26) / dx),
      );
    if (dx < 0.4 && dy > 0) pitchY = Math.max(pitchY, Math.min(112, (NODE_H + size.h + 24) / dy));
  }

  const minCol = Math.min(...raw.map((n) => n.col));
  const minRow = Math.min(...raw.map((n) => n.row));
  const groupPad = diagram.groups?.length ? 14 : 0;
  const top = PAD + groupPad + (diagram.groups?.length ? 14 : 0);
  const place = (col: number, row: number): Point => ({
    x: PAD + groupPad + NODE_W / 2 + (col - minCol) * pitchX,
    y: top + NODE_H / 2 + (row - minRow) * pitchY,
  });

  const nodes: LaidOutNode[] = raw.map((n) => ({
    id: n.id,
    label: n.label,
    lines: wrap(n.label, n.type === 'queue' ? 12 : 14),
    type: n.type,
    info: n.info,
    ...place(n.col, n.row),
  }));
  const laidOut = new Map(nodes.map((n) => [n.id, n]));

  const nodeBoxes: Box[] = nodes.map((n) => ({ x: n.x, y: n.y, w: NODE_W, h: NODE_H }));
  const groups = (diagram.groups ?? []).map((text) => {
    const [label, box] = text.split('|');
    const [c1, r1, c2, r2] = box.split(',').map(Number);
    const start = place(c1, r1);
    const end = place(c2, r2);
    return {
      label,
      titleX: start.x - NODE_W / 2 - 3,
      x: start.x - NODE_W / 2 - 12,
      y: start.y - NODE_H / 2 - 24,
      w: end.x - start.x + NODE_W + 24,
      h: end.y - start.y + NODE_H + 36,
    };
  });

  // Group titles take part, so that edge labels stay clear of them.
  const labelBoxes: Box[] = groups.map((g) => {
    const w = textWidth(g.label);
    return { x: g.x + 9 + w / 2, y: g.y + 9, w, h: 14 };
  });
  const pairs = new Set(rawEdges.map((e) => `${e.from.id}>${e.to.id}`));

  const edges: LaidOutEdge[] = rawEdges.map((e, index) => {
    const from = laidOut.get(e.from.id)!;
    const to = laidOut.get(e.to.id)!;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    // Unit vector to the right of the direction of travel.
    const side = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
    const hasOpposite = pairs.has(`${e.to.id}>${e.from.id}`);
    // Arrows between the same two nodes run side by side.
    const same = (other: typeof e) => other.from === e.from && other.to === e.to;
    const lane = rawEdges.slice(0, index).filter(same).length;
    const lanes = rawEdges.filter(same).length;
    const shift = hasOpposite ? 12 + lane * 24 : (lane - (lanes - 1) / 2) * 24;
    const a0 = { x: from.x + side.x * shift, y: from.y + side.y * shift };
    const b0 = { x: to.x + side.x * shift, y: to.y + side.y * shift };

    const others = nodes.filter((n) => n.id !== from.id && n.id !== to.id);
    const tryBend = (bend: number) => {
      const c = { x: (a0.x + b0.x) / 2 + side.x * bend, y: (a0.y + b0.y) / 2 + side.y * bend };
      const a = border(a0, c);
      const b = border(b0, c);
      const hits = new Set<string>();
      for (let t = 0.03; t < 1; t += 0.03) {
        const p = curvePoint(a, c, b, t);
        for (const n of others) {
          if (Math.abs(p.x - n.x) < NODE_W / 2 + 2 && Math.abs(p.y - n.y) < NODE_H / 2 + 2)
            hits.add(n.id);
        }
      }
      return { a, b, c, hits: [...hits] };
    };

    let best = tryBend(0);
    for (const bend of [40, -40, 80, -80, 120, -120, 165, -165, 210, -210, 260, -260]) {
      if (!best.hits.length) break;
      const next = tryBend(bend);
      if (next.hits.length < best.hits.length) best = next;
    }

    const { a, b, c, hits } = best;
    const size = labelSize(e.label);
    let labelAt = curvePoint(a, c, b, 0.5);
    if (e.label.length || e.step) {
      const w = Math.max(size.w, 16);
      const h = Math.max(size.h, 16);
      const badge = e.label.length && e.step ? BADGE_SPACE : 0;
      let lowest = Infinity;
      for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
        const p = curvePoint(a, c, b, t);
        const box = { x: p.x - badge / 2, y: p.y, w: w + badge, h };
        const cost =
          [...nodeBoxes, ...labelBoxes].reduce((sum, other) => sum + overlap(box, other), 0) +
          Math.abs(t - 0.5) * 20;
        if (cost < lowest) {
          lowest = cost;
          labelAt = p;
        }
      }
      labelBoxes.push({ x: labelAt.x - badge / 2, y: labelAt.y, w: w + badge, h });
    }

    return {
      key: `${index}`,
      from,
      to,
      dashed: e.kind === '~',
      startArrow: e.kind === '=',
      endArrow: e.kind !== '-',
      label: e.label,
      step: e.step,
      path: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${c.x.toFixed(1)} ${c.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
      labelAt,
      hits,
    };
  });

  // Move a group title when an arrow runs through it.
  for (const g of groups) {
    const w = textWidth(g.label);
    const crossed = (x: number) =>
      edges.some((e) => {
        const [x1, y1, cx, cy, x2, y2] = e.path.match(/-?[\d.]+/g)!.map(Number);
        for (let t = 0; t <= 1; t += 0.02) {
          const p = curvePoint({ x: x1, y: y1 }, { x: cx, y: cy }, { x: x2, y: y2 }, t);
          if (p.x > x - 5 && p.x < x + w + 5 && p.y > g.y && p.y < g.y + 18) return true;
        }
        return false;
      });
    const places = [g.titleX, g.x + g.w - w - 12, g.x + (g.w - w) / 2];
    g.titleX = places.find((x) => !crossed(x)) ?? g.titleX;
  }

  // Curves may leave the grid, so measure them as well.
  const xs = nodes.flatMap((n) => [n.x - NODE_W / 2, n.x + NODE_W / 2]);
  const ys = nodes.flatMap((n) => [n.y - NODE_H / 2, n.y + NODE_H / 2]);
  for (const e of edges) {
    const [, x1, y1, cx, cy, x2, y2] = /M(\S+) (\S+) Q(\S+) (\S+) (\S+) (\S+)/
      .exec(e.path)!
      .map(Number);
    const mid = curvePoint({ x: x1, y: y1 }, { x: cx, y: cy }, { x: x2, y: y2 }, 0.5);
    xs.push(mid.x);
    ys.push(mid.y);
  }
  for (const g of groups) {
    xs.push(g.x, g.x + g.w);
    ys.push(g.y, g.y + g.h);
  }
  const dx = PAD / 2 - Math.min(...xs);
  const dy = PAD / 2 - Math.min(...ys);
  if (dx > 0 || dy > 0) {
    const mx = Math.max(0, dx);
    const my = Math.max(0, dy);
    for (const n of nodes) {
      n.x += mx;
      n.y += my;
    }
    for (const g of groups) {
      g.x += mx;
      g.titleX += mx;
      g.y += my;
    }
    for (const e of edges) {
      e.labelAt = { x: e.labelAt.x + mx, y: e.labelAt.y + my };
      let i = 0;
      e.path = e.path.replace(/-?\d+(\.\d+)?/g, (n) =>
        (Number(n) + (i++ % 2 ? my : mx)).toFixed(1),
      );
    }
  }

  return {
    width: Math.max(...xs) + Math.max(0, dx) + PAD / 2,
    height: Math.max(...ys) + Math.max(0, dy) + PAD / 2,
    nodes,
    edges,
    groups,
  };
}
