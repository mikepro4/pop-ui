// A reader of SVG path data, for the icons' tests and their provenance check: every command of the path grammar
// (M L H V C S Q T A Z, absolute and relative), with curves and arcs flattened into short straight pieces.
// It is not a renderer: it gives the geometry back, and the tests and the check measure it.

export type Point = { x: number; y: number };

/** A straight piece exactly as written (from an L, H, V or a closing Z), or a run of points along a curve. */
export type Piece = { kind: 'straight'; from: Point; to: Point } | { kind: 'curve'; points: Point[] };

export type Subpath = { pieces: Piece[]; closed: boolean; start: Point };

const COMMAND = /[MmLlHhVvCcSsQqTtAaZz]/;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

/** How many numbers each command takes per repetition. */
const ARITY: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Splits a path's data into commands with their numbers; an arc's two flags may be written without separators. */
export function tokenize(d: string): { cmd: string; args: number[] }[] {
  const out: { cmd: string; args: number[] }[] = [];
  let i = 0;
  let current: { cmd: string; args: number[] } | null = null;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i] ?? '')) i++;
  };
  while (true) {
    skip();
    if (i >= d.length) break;
    const c = d[i] ?? '';
    if (COMMAND.test(c)) {
      current = { cmd: c, args: [] };
      out.push(current);
      i++;
      continue;
    }
    if (!current) throw new Error(`path data must start with a command: "${d}"`);
    const lower = current.cmd.toLowerCase();
    // An arc's fourth and fifth numbers are flags: one character each, "0" or "1".
    if (lower === 'a') {
      const slot = current.args.length % 7;
      if (slot === 3 || slot === 4) {
        if (c !== '0' && c !== '1') throw new Error(`an arc flag must be 0 or 1 in "${d}"`);
        current.args.push(Number(c));
        i++;
        continue;
      }
    }
    const m = NUMBER.exec(d.slice(i));
    if (!m) throw new Error(`cannot read "${d.slice(i, i + 12)}" in "${d}"`);
    current.args.push(Number(m[0]));
    i += m[0].length;
  }
  for (const t of out) {
    const n = ARITY[t.cmd.toLowerCase()] ?? 0;
    if (n === 0 ? t.args.length !== 0 : t.args.length === 0 || t.args.length % n !== 0)
      throw new Error(`${t.cmd} takes ${n} numbers at a time, given ${t.args.length} in "${d}"`);
  }
  return out;
}

const STEPS = 24;

function cubic(p0: Point, p1: Point, p2: Point, p3: Point): Point[] {
  const out: Point[] = [];
  for (let k = 1; k <= STEPS; k++) {
    const t = k / STEPS;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

function quadratic(p0: Point, p1: Point, p2: Point): Point[] {
  const out: Point[] = [];
  for (let k = 1; k <= STEPS; k++) {
    const t = k / STEPS;
    const u = 1 - t;
    out.push({ x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y });
  }
  return out;
}

/** An elliptical arc from its endpoints to its centre (the SVG specification's appendix on arcs), then sampled. */
function arc(from: Point, rx: number, ry: number, angle: number, large: number, sweep: number, to: Point): Point[] {
  if (from.x === to.x && from.y === to.y) return [];
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx === 0 || ry === 0) return [to];
  const phi = (angle * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (from.x - to.x) / 2;
  const dy = (from.y - to.y) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const grow = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (grow > 1) {
    rx *= Math.sqrt(grow);
    ry *= Math.sqrt(grow);
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx1 = (k * rx * y1) / ry;
  const cy1 = (-k * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from.x + to.x) / 2;
  const cy = sin * cx1 + cos * cy1 + (from.y + to.y) / 2;
  const angleOf = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const theta = angleOf(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = angleOf((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const steps = Math.max(4, Math.ceil((Math.abs(delta) / (Math.PI / 2)) * STEPS));
  const out: Point[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = theta + (delta * s) / steps;
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    out.push({ x: cos * ex - sin * ey + cx, y: sin * ex + cos * ey + cy });
  }
  out[out.length - 1] = { ...to };
  return out;
}

/** Reads path data into subpaths of straight pieces and flattened curves, in absolute coordinates. */
export function parsePath(d: string): Subpath[] {
  const subs: Subpath[] = [];
  let sub: Subpath | null = null;
  let at: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  // The last control point, for S and T.
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;

  const open = () => {
    if (!sub) {
      sub = { pieces: [], closed: false, start: { ...at } };
      subs.push(sub);
    }
    return sub;
  };
  const straight = (to: Point) => {
    open().pieces.push({ kind: 'straight', from: { ...at }, to: { ...to } });
    at = to;
  };
  const curve = (points: Point[], end: Point) => {
    open().pieces.push({ kind: 'curve', points: [{ ...at }, ...points] });
    at = end;
  };

  for (const { cmd, args } of tokenize(d)) {
    const rel = cmd === cmd.toLowerCase();
    const lower = cmd.toLowerCase();
    const n = ARITY[lower] ?? 0;
    if (lower === 'z') {
      const s = open();
      if (at.x !== start.x || at.y !== start.y) straight({ ...start });
      s.closed = true;
      at = { ...start };
      sub = null;
      lastCubic = lastQuad = null;
      continue;
    }
    for (let k = 0; k < args.length; k += n) {
      const a = args.slice(k, k + n) as number[];
      const ox = rel ? at.x : 0;
      const oy = rel ? at.y : 0;
      const pt = (x: number, y: number): Point => ({ x: ox + x, y: oy + y });
      let nextCubic: Point | null = null;
      let nextQuad: Point | null = null;
      switch (lower) {
        case 'm': {
          const p = pt(a[0] ?? 0, a[1] ?? 0);
          if (k === 0) {
            at = p;
            start = { ...p };
            sub = null;
            open();
          } else straight(p); // more pairs after a moveto are lines
          break;
        }
        case 'l':
          straight(pt(a[0] ?? 0, a[1] ?? 0));
          break;
        case 'h':
          straight({ x: ox + (a[0] ?? 0), y: at.y });
          break;
        case 'v':
          straight({ x: at.x, y: oy + (a[0] ?? 0) });
          break;
        case 'c': {
          const c1 = pt(a[0] ?? 0, a[1] ?? 0);
          const c2 = pt(a[2] ?? 0, a[3] ?? 0);
          const end = pt(a[4] ?? 0, a[5] ?? 0);
          curve(cubic(at, c1, c2, end), end);
          nextCubic = c2;
          break;
        }
        case 's': {
          const c1: Point = lastCubic ? { x: 2 * at.x - lastCubic.x, y: 2 * at.y - lastCubic.y } : { ...at };
          const c2 = pt(a[0] ?? 0, a[1] ?? 0);
          const end = pt(a[2] ?? 0, a[3] ?? 0);
          curve(cubic(at, c1, c2, end), end);
          nextCubic = c2;
          break;
        }
        case 'q': {
          const c = pt(a[0] ?? 0, a[1] ?? 0);
          const end = pt(a[2] ?? 0, a[3] ?? 0);
          curve(quadratic(at, c, end), end);
          nextQuad = c;
          break;
        }
        case 't': {
          const c: Point = lastQuad ? { x: 2 * at.x - lastQuad.x, y: 2 * at.y - lastQuad.y } : { ...at };
          const end = pt(a[0] ?? 0, a[1] ?? 0);
          curve(quadratic(at, c, end), end);
          nextQuad = c;
          break;
        }
        case 'a': {
          const end = pt(a[5] ?? 0, a[6] ?? 0);
          const points = arc(at, a[0] ?? 0, a[1] ?? 0, a[2] ?? 0, a[3] ?? 0, a[4] ?? 0, end);
          if (points.length) curve(points, end);
          else at = end;
          break;
        }
      }
      lastCubic = nextCubic;
      lastQuad = nextQuad;
    }
  }
  return subs;
}

/** Every subpath as one run of points (a straight piece gives its two ends; a curve its samples). */
export function polylines(subs: readonly Subpath[]): { points: Point[]; closed: boolean }[] {
  return subs.map((s) => {
    const points: Point[] = [{ ...s.start }];
    for (const p of s.pieces) {
      if (p.kind === 'straight') points.push({ ...p.to });
      else points.push(...p.points.slice(1));
    }
    return { points, closed: s.closed };
  });
}

/** The straight pieces that run exactly along an axis and are longer than `least` (a dot drawn as a 0.01 line is not an edge). */
export function axisPieces(subs: readonly Subpath[], least = 0.5): { axis: 'x' | 'y'; at: number; from: number; to: number }[] {
  const out: { axis: 'x' | 'y'; at: number; from: number; to: number }[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  for (const s of subs)
    for (const p of s.pieces) {
      if (p.kind !== 'straight') continue;
      const { from, to } = p;
      if (near(from.x, to.x) && Math.abs(to.y - from.y) >= least) out.push({ axis: 'x', at: from.x, from: Math.min(from.y, to.y), to: Math.max(from.y, to.y) });
      else if (near(from.y, to.y) && Math.abs(to.x - from.x) >= least) out.push({ axis: 'y', at: from.y, from: Math.min(from.x, to.x), to: Math.max(from.x, to.x) });
    }
  return out;
}

/** The box round every point of the path data (curves by their samples), before any stroke is added. */
export function bounds(subs: readonly Subpath[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const line of polylines(subs))
    for (const p of line.points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
  return { minX, minY, maxX, maxY };
}
