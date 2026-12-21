// Icons compared as shapes. Every drawing (ours, or any SVG) becomes its ink: the area its fills cover and its lines
// cover at their width. The ink is normalised to one box (its larger side 12 px, centred on the 16 px grid) and laid
// on a grid of quarter pixels; two drawings are then as far apart as the farthest ink of either from the ink of the
// other (the Hausdorff distance between the two inks), in pixels of the 16 grid. Two copies of one drawing, whatever
// their grid, stroke or authoring (outlines or lines), come out within about a quarter pixel of each other.

import { parsePath, polylines, type Point } from './path.ts';

/** A filled area (its rings, under a fill rule) or lines of a width, in the drawing's own coordinates. */
export type Shape =
  | { kind: 'fill'; rings: Point[][]; evenOdd: boolean }
  | { kind: 'line'; runs: { points: Point[]; closed: boolean }[]; width: number };

/** The shapes of path data, filled or drawn as lines of a width. */
export function shapesOf(d: string, how: { fill?: boolean; evenOdd?: boolean; line?: number }): Shape[] {
  const runs = polylines(parsePath(d));
  const out: Shape[] = [];
  if (how.fill) out.push({ kind: 'fill', rings: runs.map((r) => r.points), evenOdd: how.evenOdd ?? false });
  if (how.line) out.push({ kind: 'line', runs, width: how.line });
  return out;
}

/** One of POP UI's icons as shapes: `line` drawn, `solid` filled and drawn, `fill` filled. */
export function shapesOfIcon(paths: { line?: string; solid?: string; fill?: string }, width = 1.5): Shape[] {
  return [
    ...(paths.line ? shapesOf(paths.line, { line: width }) : []),
    ...(paths.solid ? shapesOf(paths.solid, { fill: true, line: width }) : []),
    ...(paths.fill ? shapesOf(paths.fill, { fill: true }) : []),
  ];
}

/** The eight ways a drawing can be turned and mirrored (0 is as drawn). */
export const ORIENTATIONS = ['as drawn', 'turned 90°', 'turned 180°', 'turned 270°', 'mirrored', 'mirrored, turned 90°', 'mirrored, turned 180°', 'mirrored, turned 270°'] as const;

export function orient(shapes: readonly Shape[], o: number): Shape[] {
  const f = (p: Point): Point => {
    let { x, y } = p;
    if (o >= 4) x = -x;
    for (let k = 0; k < o % 4; k++) [x, y] = [-y, x];
    return { x, y };
  };
  return shapes.map((s) =>
    s.kind === 'fill'
      ? { ...s, rings: s.rings.map((r) => r.map(f)) }
      : { ...s, runs: s.runs.map((r) => ({ points: r.points.map(f), closed: r.closed })) },
  );
}

/** The grid: N cells a side over the 16 px box (quarter pixels); a finer grid measures a close pair again. */
export const N = 64;
export const FINE = 128;

export type Raster = {
  /** Cells a side. */
  n: number;
  /** 1 where there is ink. */
  cells: Uint8Array;
  /** The indices of the ink cells, in a fixed shuffled order (so a comparison that can stop early does). */
  ink: Int32Array;
  /** The ink's smaller side over its larger, before normalising. */
  aspect: number;
};

/** The ink of a drawing on the normalised grid of `n` cells a side, or null when it has none. */
export function rasterize(shapes: readonly Shape[], n = N): Raster | null {
  const CELL = 16 / n;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const grow = (p: Point, r: number) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    minX = Math.min(minX, p.x - r);
    minY = Math.min(minY, p.y - r);
    maxX = Math.max(maxX, p.x + r);
    maxY = Math.max(maxY, p.y + r);
  };
  for (const s of shapes) {
    if (s.kind === 'fill') for (const ring of s.rings) for (const p of ring) grow(p, 0);
    else for (const run of s.runs) for (const p of run.points) grow(p, s.width / 2);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (!(w > 0 || h > 0) || !Number.isFinite(w + h)) return null;
  const k = 12 / Math.max(w, h);
  const ox = 8 - ((minX + maxX) / 2) * k;
  const oy = 8 - ((minY + maxY) / 2) * k;
  const tx = (x: number) => x * k + ox;
  const ty = (y: number) => y * k + oy;
  const cells = new Uint8Array(n * n);

  for (const s of shapes) {
    if (s.kind === 'fill') {
      // Scanlines through the cells' centres: the crossings of every edge with its direction, then the fill rule.
      const edges: [number, number, number, number][] = [];
      for (const ring of s.rings)
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i] as Point;
          const b = ring[(i + 1) % ring.length] as Point;
          edges.push([tx(a.x), ty(a.y), tx(b.x), ty(b.y)]);
        }
      for (let j = 0; j < n; j++) {
        const y = (j + 0.5) * CELL;
        const cross: [number, number][] = [];
        for (const [x1, y1, x2, y2] of edges) {
          if (y1 <= y && y2 > y) cross.push([x1 + ((y - y1) / (y2 - y1)) * (x2 - x1), 1]);
          else if (y2 <= y && y1 > y) cross.push([x1 + ((y - y1) / (y2 - y1)) * (x2 - x1), -1]);
        }
        if (cross.length < 2) continue;
        cross.sort((p, q) => p[0] - q[0]);
        let wind = 0;
        for (let c = 0; c < cross.length - 1; c++) {
          const [x, dir] = cross[c] as [number, number];
          wind = s.evenOdd ? wind ^ 1 : wind + dir;
          if (wind === 0) continue;
          const xEnd = (cross[c + 1] as [number, number])[0];
          const from = Math.max(0, Math.ceil(x / CELL - 0.5));
          const to = Math.min(n - 1, Math.floor(xEnd / CELL - 0.5));
          for (let i = from; i <= to; i++) cells[j * n + i] = 1;
        }
      }
    } else {
      // A line covers every cell whose centre is within half its width of it (round caps and joins).
      const half = Math.max((s.width * k) / 2, CELL * 0.55);
      for (const run of s.runs) {
        const pts = run.points.map((p) => ({ x: tx(p.x), y: ty(p.y) }));
        if (run.closed && pts.length > 1) pts.push(pts[0] as Point);
        const segs = pts.length === 1 ? [[pts[0], pts[0]]] : pts.slice(1).map((p, i) => [pts[i], p]);
        for (const [a, b] of segs as [Point, Point][]) {
          const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - half) / CELL));
          const i1 = Math.min(n - 1, Math.ceil((Math.max(a.x, b.x) + half) / CELL));
          const j0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - half) / CELL));
          const j1 = Math.min(n - 1, Math.ceil((Math.max(a.y, b.y) + half) / CELL));
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy;
          for (let j = j0; j <= j1; j++)
            for (let i = i0; i <= i1; i++) {
              const cx = (i + 0.5) * CELL;
              const cy = (j + 0.5) * CELL;
              const t = len2 ? Math.max(0, Math.min(1, ((cx - a.x) * dx + (cy - a.y) * dy) / len2)) : 0;
              const ex = a.x + t * dx - cx;
              const ey = a.y + t * dy - cy;
              if (ex * ex + ey * ey <= half * half) cells[j * n + i] = 1;
            }
        }
      }
    }
  }
  const list: number[] = [];
  for (let c = 0; c < cells.length; c++) if (cells[c]) list.push(c);
  if (!list.length) return null;
  // A fixed shuffle, so the same drawing always gives the same order.
  let seed = 7;
  for (let i = list.length - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const r = seed % (i + 1);
    [list[i], list[r]] = [list[r] as number, list[i] as number];
  }
  return { n, cells, ink: Int32Array.from(list), aspect: Math.min(w, h) / Math.max(w, h) };
}

/** The exact distance, in pixels of the 16 grid, from every cell's centre to the nearest ink (squared distances
 *  worked out one axis at a time, after Felzenszwalb and Huttenlocher). */
export function distanceField(r: Raster): Float32Array {
  const N = r.n;
  const CELL = 16 / N;
  const INF = 1e12;
  const g = new Float64Array(N * N);
  for (let c = 0; c < N * N; c++) g[c] = r.cells[c] ? 0 : INF;
  const f = new Float64Array(N);
  const d = new Float64Array(N);
  const v = new Int32Array(N);
  const z = new Float64Array(N + 1);
  const pass = (get: (i: number) => number, set: (i: number, x: number) => void) => {
    for (let i = 0; i < N; i++) f[i] = get(i);
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < N; q++) {
      let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      while (s <= z[k]!) {
        k--;
        s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < N; q++) {
      while (z[k + 1]! < q) k++;
      d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
    }
    for (let i = 0; i < N; i++) set(i, d[i]!);
  };
  for (let x = 0; x < N; x++) pass((y) => g[y * N + x]!, (y, val) => (g[y * N + x] = val));
  for (let y = 0; y < N; y++) pass((x) => g[y * N + x]!, (x, val) => (g[y * N + x] = val));
  const out = new Float32Array(N * N);
  for (let c = 0; c < N * N; c++) out[c] = Math.sqrt(g[c]!) * CELL;
  return out;
}

/** The farthest any ink of `from` lies from the ink of `to` (given as its distance field), stopping early once it
 *  passes `cap` (the answer is then some value above `cap`). */
export function directed(from: Raster, to: Float32Array, cap = Infinity): number {
  let most = 0;
  for (let i = 0; i < from.ink.length; i++) {
    const d = to[from.ink[i]!]!;
    if (d > most) {
      most = d;
      if (most > cap) return most;
    }
  }
  return most;
}

/** Whether at least `least` of the ink of `from` lies within `within` px of the ink of `to` (given as its distance
 *  field), stopping as soon as too many cells lie farther. A copy with a small part added or taken away keeps
 *  most of its ink in place, though its farthest ink (directed) moves far. */
export function mostlyWithin(from: Raster, to: Float32Array, within: number, least: number): boolean {
  const allowed = Math.floor(from.ink.length * (1 - least));
  let far = 0;
  for (let i = 0; i < from.ink.length; i++)
    if (to[from.ink[i]!]! > within && ++far > allowed) return false;
  return true;
}

/** The distance within which a share `q` of the ink of `from` lies from the ink of `to`. */
export function quantile(from: Raster, to: Float32Array, q: number): number {
  const ds = Array.from(from.ink, (c) => to[c]!).sort((a, b) => a - b);
  return ds[Math.min(ds.length - 1, Math.floor(q * ds.length))] ?? 0;
}

/** The edge of a drawing's ink: its cells with a side that touches no ink (for a line, nearly all of it; for a
 *  solid shape, its outline alone, so two solid shapes are not alike only for filling the same middle). */
export function edgeOf(r: Raster): Raster {
  const { n, cells } = r;
  const edge = new Uint8Array(n * n);
  const list: number[] = [];
  for (const c of r.ink) {
    const i = c % n;
    const j = (c - i) / n;
    const open = i === 0 || j === 0 || i === n - 1 || j === n - 1 || !cells[c - 1] || !cells[c + 1] || !cells[c - n] || !cells[c + n];
    if (open) {
      edge[c] = 1;
      list.push(c);
    }
  }
  return { n, cells: edge, ink: Int32Array.from(list), aspect: r.aspect };
}
