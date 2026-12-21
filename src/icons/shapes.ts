// The thirty shape glyphs as data, with no React, and the formula they are drawn by. Every glyph is a ShapeForm
// with its numbers set; shapePath draws a form's outline in any box, so a shape layer drawn with it and its glyph
// never differ. On the glyphs' own 24 × 24 box the shapes reach 2.5 to 21.5, and every straight side that runs along
// an axis is moved to the nearest place where, at 16 px (the default size), the edges of the 1.5 px line fall on
// half pixels. ShapeGlyph (shape-glyph.ts) draws a glyph with that line at any size.

export type ShapeGlyphId =
  | 'box' | 'rounded' | 'squircle' | 'pill' | 'oval' | 'ring' | 'half' | 'quarter' | 'arc'
  | 'triangle' | 'diamond' | 'pentagon' | 'hexagon' | 'octagon'
  | 'star' | 'sparkle' | 'star6' | 'star8' | 'burst' | 'seal' | 'flower' | 'daisy'
  | 'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble'
  | 'line' | 'arrow-line';

export type ShapeGroup = 'basic' | 'polygons' | 'stars' | 'signs' | 'lines';

/**
 * A shape by its formula: every glyph is one of these with its numbers set.
 * - box: a square; `corners` is their radius on the 24 box, or 'whole' for a pill (as wide as the box, 0.6 as tall).
 * - squircle: |x|^0.5, sampled at 48 points.
 * - oval: a circle; `slice` keeps that share of it: a half or more rests on its flat side, a quarter or less opens
 *   from its corner at the bottom left. A slice is made as large as the box holds.
 * - ring: an oval with a hole `inside` times its radius (0.5 when left out), sliced the same way.
 * - polygon: `sides` points round the middle, the first at the top, turned clockwise by `turn` degrees.
 * - star: `points` points, the inner ones at `inside` times the radius.
 * - flower: `petals` quadratic petals reaching 1.5 times the radius from an inner circle of 0.42.
 * - arrow, chevron, cross, heart, drop, bubble: drawn outlines.
 * - line: a diagonal, with an arrow's `head` at its top end.
 * Points are placed round the middle (12, 12) at radius 9.5; a polygon or star is then centred on its own box.
 */
export type ShapeForm =
  | { readonly form: 'box'; readonly corners?: number | 'whole' }
  | { readonly form: 'squircle' }
  | { readonly form: 'oval'; readonly slice?: number }
  | { readonly form: 'ring'; readonly inside?: number; readonly slice?: number }
  | { readonly form: 'polygon'; readonly sides: number; readonly turn?: number }
  | { readonly form: 'star'; readonly points: number; readonly inside: number }
  | { readonly form: 'flower'; readonly petals: number }
  | { readonly form: 'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble' }
  | { readonly form: 'line'; readonly head?: boolean };

/** A glyph: its id, its plain name (said and shown), its group, and its shape. */
export type ShapeGlyphInfo = { readonly id: ShapeGlyphId; readonly name: string; readonly group: ShapeGroup; readonly shape: ShapeForm };

/** The five groups, in the order a picker lays them out. */
export const SHAPE_GROUPS: readonly { readonly id: ShapeGroup; readonly name: string }[] = [
  { id: 'basic', name: 'Basic' },
  { id: 'polygons', name: 'Polygons' },
  { id: 'stars', name: 'Stars and flowers' },
  { id: 'signs', name: 'Signs' },
  { id: 'lines', name: 'Lines' },
];

/** The thirty, in their groups' order. */
export const SHAPE_GLYPHS: readonly ShapeGlyphInfo[] = [
  { id: 'box', name: 'Box', group: 'basic', shape: { form: 'box' } },
  { id: 'rounded', name: 'Rounded box', group: 'basic', shape: { form: 'box', corners: 4.75 } },
  { id: 'squircle', name: 'Squircle', group: 'basic', shape: { form: 'squircle' } },
  { id: 'pill', name: 'Pill', group: 'basic', shape: { form: 'box', corners: 'whole' } },
  { id: 'oval', name: 'Oval', group: 'basic', shape: { form: 'oval' } },
  { id: 'ring', name: 'Ring', group: 'basic', shape: { form: 'ring' } },
  { id: 'half', name: 'Half', group: 'basic', shape: { form: 'oval', slice: 0.5 } },
  { id: 'quarter', name: 'Quarter', group: 'basic', shape: { form: 'oval', slice: 0.25 } },
  { id: 'arc', name: 'Arc', group: 'basic', shape: { form: 'ring', inside: 0.6, slice: 0.25 } },
  { id: 'triangle', name: 'Triangle', group: 'polygons', shape: { form: 'polygon', sides: 3 } },
  { id: 'diamond', name: 'Diamond', group: 'polygons', shape: { form: 'polygon', sides: 4 } },
  { id: 'pentagon', name: 'Pentagon', group: 'polygons', shape: { form: 'polygon', sides: 5 } },
  { id: 'hexagon', name: 'Hexagon', group: 'polygons', shape: { form: 'polygon', sides: 6 } },
  { id: 'octagon', name: 'Octagon', group: 'polygons', shape: { form: 'polygon', sides: 8, turn: 22.5 } },
  { id: 'star', name: 'Star', group: 'stars', shape: { form: 'star', points: 5, inside: 0.4 } },
  { id: 'sparkle', name: 'Sparkle', group: 'stars', shape: { form: 'star', points: 4, inside: 0.28 } },
  { id: 'star6', name: 'Six points', group: 'stars', shape: { form: 'star', points: 6, inside: 0.58 } },
  { id: 'star8', name: 'Eight points', group: 'stars', shape: { form: 'star', points: 8, inside: 0.5 } },
  { id: 'burst', name: 'Burst', group: 'stars', shape: { form: 'star', points: 12, inside: 0.66 } },
  { id: 'seal', name: 'Seal', group: 'stars', shape: { form: 'star', points: 20, inside: 0.86 } },
  { id: 'flower', name: 'Flower', group: 'stars', shape: { form: 'flower', petals: 5 } },
  { id: 'daisy', name: 'Daisy', group: 'stars', shape: { form: 'flower', petals: 8 } },
  { id: 'arrow', name: 'Arrow', group: 'signs', shape: { form: 'arrow' } },
  { id: 'chevron', name: 'Chevron', group: 'signs', shape: { form: 'chevron' } },
  { id: 'cross', name: 'Cross', group: 'signs', shape: { form: 'cross' } },
  { id: 'heart', name: 'Heart', group: 'signs', shape: { form: 'heart' } },
  { id: 'drop', name: 'Drop', group: 'signs', shape: { form: 'drop' } },
  { id: 'bubble', name: 'Bubble', group: 'signs', shape: { form: 'bubble' } },
  { id: 'line', name: 'Line', group: 'lines', shape: { form: 'line' } },
  { id: 'arrow-line', name: 'Arrow line', group: 'lines', shape: { form: 'line', head: true } },
];

/** One step of an outline: move, line, arc (rx ry large sweep x y), quadratic, cubic, close. */
type Op =
  | readonly ['M' | 'L', number, number]
  | readonly ['A', number, number, 0 | 1, 0 | 1, number, number]
  | readonly ['Q', number, number, number, number]
  | readonly ['C', number, number, number, number, number, number]
  | readonly ['Z'];

const R = 9.5;
const LO = 2.5;
const HI = 21.5;

/** The drawn outlines, on the 24 box. */
const DRAWN: Readonly<Record<'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble', readonly Op[]>> = {
  arrow: [['M', 2.625, 9.375], ['L', 13.125, 9.375], ['L', 13.125, 4.875], ['L', 21.625, 12], ['L', 13.125, 19.125], ['L', 13.125, 14.625], ['L', 2.625, 14.625], ['Z']],
  chevron: [['M', 4, 4.125], ['L', 11.5, 4.125], ['L', 19, 11.625], ['L', 11.5, 19.125], ['L', 4, 19.125], ['L', 11.5, 11.625], ['Z']],
  cross: [['M', 8.625, 1.875], ['L', 14.625, 1.875], ['L', 14.625, 8.625], ['L', 21.375, 8.625], ['L', 21.375, 14.625], ['L', 14.625, 14.625], ['L', 14.625, 21.375], ['L', 8.625, 21.375], ['L', 8.625, 14.625], ['L', 1.875, 14.625], ['L', 1.875, 8.625], ['L', 8.625, 8.625], ['Z']],
  heart: [['M', 12, 20.5], ['C', 5, 15.5, 2.5, 11.5, 2.5, 8.2], ['A', 4.7, 4.7, 0, 1, 12, 6.6], ['A', 4.7, 4.7, 0, 1, 21.5, 8.2], ['C', 21.5, 11.5, 19, 15.5, 12, 20.5], ['Z']],
  drop: [['M', 12, 2.5], ['C', 12, 2.5, 5, 10.2, 5, 14.6], ['A', 7, 7, 0, 0, 19, 14.6], ['C', 19, 10.2, 12, 2.5, 12, 2.5], ['Z']],
  bubble: [['M', 4.969, 3.375], ['L', 18.875, 3.375], ['A', 2.5, 2.5, 0, 1, 21.375, 5.827], ['L', 21.375, 13.673], ['A', 2.5, 2.5, 0, 1, 18.875, 16.125], ['L', 10.875, 16.125], ['L', 6.375, 20.625], ['L', 6.375, 16.125], ['L', 4.969, 16.125], ['A', 2.5, 2.5, 0, 1, 2.625, 13.673], ['L', 2.625, 5.827], ['A', 2.5, 2.5, 0, 1, 4.969, 3.375], ['Z']],
};

/** A point at an angle (radians, clockwise from the top) round the middle. */
const at = (angle: number, r: number): [number, number] => [12 + r * Math.sin(angle), 12 - r * Math.cos(angle)];
const closed = (points: readonly (readonly [number, number])[]): Op[] => [...points.map(([x, y], i): Op => [i ? 'L' : 'M', x, y]), ['Z']];

/** Whether a step ends where a line goes. */
const sameEnd = (op: Op, line: Op) => op.length > 2 && Math.abs((op.at(-2) as number) - (line[1] as number)) < 1e-9 && Math.abs((op.at(-1) as number) - (line[2] as number)) < 1e-9;

/** A box with round corners of radius r (straight edges at its sides). */
function roundBox(l: number, t: number, r_: number, b: number, r: number): Op[] {
  if (r <= 0) return closed([[l, t], [r_, t], [r_, b], [l, b]]);
  const ops: Op[] = [
    ['M', l + r, t], ['L', r_ - r, t], ['A', r, r, 0, 1, r_, t + r], ['L', r_, b - r], ['A', r, r, 0, 1, r_ - r, b],
    ['L', l + r, b], ['A', r, r, 0, 1, l, b - r], ['L', l, t + r], ['A', r, r, 0, 1, l + r, t], ['Z'],
  ];
  // A side shorter than nothing (a pill's ends, a circle's every side) is left out.
  return ops.filter((op, i) => !(op[0] === 'L' && i > 0 && sameEnd(ops[i - 1]!, op)));
}

/** A slice of a disc or a ring: centre, outer and inner radius, from and to (radians, clockwise from the top). */
function sector(cx: number, cy: number, r: number, inner: number, a0: number, a1: number): Op[] {
  const p = (a: number, rr: number): [number, number] => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)];
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(a0, r);
  const [x1, y1] = p(a1, r);
  if (!inner) return [['M', cx, cy], ['L', x0, y0], ['A', r, r, large, 1, x1, y1], ['Z']];
  const [u1, v1] = p(a1, inner);
  const [u0, v0] = p(a0, inner);
  return [['M', x0, y0], ['A', r, r, large, 1, x1, y1], ['L', u1, v1], ['A', inner, inner, large, 0, u0, v0], ['Z']];
}

/** The nearest place on the 24 box where, at 16 px, the edges of a 1.5 px line fall on half pixels. */
const onGrid = (v: number) => 0.375 + Math.round((v - 0.375) / 0.75) * 0.75;

/** Every point of an outline moved. */
function moved(ops: readonly Op[], f: (x: number, y: number) => [number, number], scale: [number, number] = [1, 1]): Op[] {
  return ops.map((op): Op => {
    switch (op[0]) {
      case 'M':
      case 'L':
        return [op[0], ...f(op[1], op[2])];
      case 'A':
        return ['A', op[1] * scale[0], op[2] * scale[1], op[3], op[4], ...f(op[5], op[6])];
      case 'Q':
        return ['Q', ...f(op[1], op[2]), ...f(op[3], op[4])];
      case 'C':
        return ['C', ...f(op[1], op[2]), ...f(op[3], op[4]), ...f(op[5], op[6])];
      default:
        return op;
    }
  });
}

/** The box round an outline's end points (and for a slice, the arc's extremes, passed in). */
function boxOf(points: readonly (readonly [number, number])[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
}

/** A polygon or star: centred on its own box, then every side along an axis moved onto the grid. */
function centred(points: [number, number][]): Op[] {
  const b = boxOf(points);
  const dx = 12 - (b.l + b.r) / 2;
  const dy = 12 - (b.t + b.b) / 2;
  const p = points.map(([x, y]): [number, number] => [x + dx, y + dy]);
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i]!;
    const c = p[(i + 1) % n]!;
    if (Math.abs(a[0] - c[0]) < 1e-9) a[0] = c[0] = onGrid(a[0]);
    if (Math.abs(a[1] - c[1]) < 1e-9) a[1] = c[1] = onGrid(a[1]);
  }
  return closed(p);
}

/** A slice of an oval or a ring, as large as the box holds, with its straight sides on the grid. */
function slice(share: number, inside: number): Op[] {
  const sweep = share * 2 * Math.PI;
  const a0 = share >= 0.5 ? -Math.PI / 2 : 0;
  const a1 = a0 + sweep;
  // The slice's box at radius 1 round (0, 0): its corner, its arc's ends and every quarter point it passes.
  const pts: [number, number][] = [[0, 0]];
  for (const a of [a0, a1]) pts.push([Math.sin(a), -Math.cos(a)]);
  for (let q = Math.ceil(a0 / (Math.PI / 2)); q * (Math.PI / 2) <= a1 + 1e-9; q++) pts.push([Math.sin((q * Math.PI) / 2), -Math.cos((q * Math.PI) / 2)]);
  const b = boxOf(pts);
  const lo = onGrid(LO);
  const hi = onGrid(HI);
  const r = (hi - lo) / Math.max(b.r - b.l, b.b - b.t);
  let cx = 12 - ((b.l + b.r) / 2) * r;
  let cy = 12 - ((b.t + b.b) / 2) * r;
  // The straight sides: a radius that runs across lies at the centre's height, one that runs up or down at its x.
  for (const a of [a0, a1]) {
    if (Math.abs(Math.abs(Math.sin(a)) - 1) < 1e-9) cy = onGrid(cy);
    if (Math.abs(Math.abs(Math.cos(a)) - 1) < 1e-9) cx = onGrid(cx);
  }
  return sector(cx, cy, r, inside * r, a0, a1);
}

/** The outline of a form on the 24 box. */
function outline(shape: ShapeForm): Op[] {
  switch (shape.form) {
    case 'box': {
      const lo = onGrid(LO);
      const hi = onGrid(HI);
      if (shape.corners === 'whole') {
        const h = (HI - LO) * 0.6;
        const t = onGrid(12 - h / 2);
        const b = onGrid(12 + h / 2);
        return roundBox(lo, t, hi, b, (b - t) / 2);
      }
      return roundBox(lo, lo, hi, hi, shape.corners ?? 0);
    }
    case 'squircle':
      return closed(Array.from({ length: 48 }, (_, i): [number, number] => {
        const t = (i / 48) * 2 * Math.PI;
        const p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5;
        return [12 + R * p(Math.cos(t)), 12 + R * p(Math.sin(t))];
      }));
    case 'oval':
      if (!shape.slice || shape.slice >= 1) return [['M', 12, LO], ['A', R, R, 1, 1, 12, HI], ['A', R, R, 1, 1, 12, LO], ['Z']];
      return slice(shape.slice, 0);
    case 'ring': {
      const inside = shape.inside ?? 0.5;
      if (!shape.slice || shape.slice >= 1) {
        const r = R * inside;
        return [['M', 12, LO], ['A', R, R, 1, 1, 12, HI], ['A', R, R, 1, 1, 12, LO], ['Z'], ['M', 12, 12 - r], ['A', r, r, 1, 0, 12, 12 + r], ['A', r, r, 1, 0, 12, 12 - r], ['Z']];
      }
      return slice(shape.slice, inside);
    }
    case 'polygon': {
      const turn = ((shape.turn ?? 0) * Math.PI) / 180;
      return centred(Array.from({ length: shape.sides }, (_, i) => at(turn + (i * 2 * Math.PI) / shape.sides, R)));
    }
    case 'star':
      return centred(Array.from({ length: shape.points * 2 }, (_, i) => at((i * Math.PI) / shape.points, i % 2 ? R * shape.inside : R)));
    case 'flower': {
      const step = (2 * Math.PI) / shape.petals;
      const ops: Op[] = [['M', ...at(-step / 2, R * 0.42)]];
      for (let i = 0; i < shape.petals; i++) ops.push(['Q', ...at(i * step, R * 1.5), ...at(i * step + step / 2, R * 0.42)]);
      ops.push(['Z']);
      return ops;
    }
    case 'line':
      return shape.head
        ? [['M', 3.875, 20.125], ['L', 19.875, 4.125], ['M', 11.375, 4.125], ['L', 19.875, 4.125], ['L', 19.875, 12.625]]
        : [['M', 4, 20], ['L', 20, 4]];
    default:
      return [...DRAWN[shape.form]];
  }
}

/** Numbers rounded to 0.01, as the spec writes them. */
const num = (v: number) => String(Math.round(v * 100) / 100);

/**
 * The outline of a shape as SVG path data, in a box (by default 0 0 24 24, the glyphs' own, where straight sides sit
 * on the grid that is crisp at 16 px). Pure and server-safe; the same numbers always give the same string.
 */
export function shapePath(shape: ShapeForm, box?: { x: number; y: number; w: number; h: number }): string {
  let ops = outline(shape);
  if (box && !(box.x === 0 && box.y === 0 && box.w === 24 && box.h === 24)) {
    const sx = box.w / 24;
    const sy = box.h / 24;
    ops = moved(ops, (x, y) => [box.x + x * sx, box.y + y * sy], [sx, sy]);
  }
  return ops
    .map((op) => {
      if (op[0] === 'Z') return 'Z';
      if (op[0] === 'A') return `A${num(op[1])} ${num(op[2])} 0 ${op[3]} ${op[4]} ${num(op[5])} ${num(op[6])}`;
      return op[0] + (op.slice(1) as number[]).map(num).join(' ');
    })
    .join('');
}
