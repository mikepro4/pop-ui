import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Shape glyphs',
  family: 'foundations',
  release: '0.3',
  entry: '/icons',
  exports: [
    'ShapeGlyph',
    'ShapeGlyphId',
    'ShapeGroup',
    'ShapeForm',
    'ShapeGlyphInfo',
    'SHAPE_GLYPHS',
    'SHAPE_GROUPS',
    'shapePath',
    'ShapeGlyphProps',
  ],
  purpose: 'Thirty shapes in five groups (basic, polygons, stars and flowers, signs, lines), most drawn by a formula with its numbers set: a triangle is a polygon of three sides, a sparkle a star of four points cut deep. The glyphs for a shape picker and a layer’s kind, and the outline for anybody who draws the shape itself.',
  anatomy: [
    { part: 'Box', measure: 'A 24 × 24 drawing box with about 2.5 px of margin; shown at 16 px, or with `size` at the scope’s icon sizes (12 · 14 · 16 compact, 14 · 16 · 20 comfortable, 16 · 20 · 24 touch)' },
    { part: 'Stroke', measure: '1.5 px on screen at any size (vector-effect: non-scaling-stroke), round joins and caps, currentColor; no fill', note: 'The same weight as every icon' },
    { part: 'Groups', measure: 'Basic 9 (box, rounded box, squircle, pill, oval, ring, half, quarter, arc) · Polygons 5 (triangle, diamond, pentagon, hexagon, octagon) · Stars and flowers 8 (star, sparkle, six points, eight points, burst, seal, flower, daisy) · Signs 6 (arrow, chevron, cross, heart, drop, bubble) · Lines 2 (line, arrow line)' },
    { part: 'Formulas', measure: 'Points at angles clockwise from the top round the middle (12, 12) at radius 9.5; a star alternates the outer radius and inside × radius; a flower is quadratic petals reaching 1.5 × the radius from an inner 0.42; the squircle is |x|^0.5 sampled at 48 points; the six signs are drawn outlines; numbers rounded to 0.01' },
  ],
  api: `import type { ReactElement } from 'react';
// IconSize: see Icons.

export function ShapeGlyph({ id, size, label, className }: ShapeGlyphProps): ReactElement;

export type ShapeGlyphId = 'box' | 'rounded' | 'squircle' | 'pill' | 'oval' | 'ring' | 'half' | 'quarter' | 'arc' | 'triangle' | 'diamond' | 'pentagon' | 'hexagon' | 'octagon' | 'star' | 'sparkle' | 'star6' | 'star8' | 'burst' | 'seal' | 'flower' | 'daisy' | 'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble' | 'line' | 'arrow-line';

export type ShapeGroup = 'basic' | 'polygons' | 'stars' | 'signs' | 'lines';

/**
 * A shape by its formula: every glyph is one of these with its numbers set.
 * - box: a square; \`corners\` is their radius on the 24 box, or 'whole' for a pill (as wide as the box, 0.6 as tall).
 * - squircle: |x|^0.5, sampled at 48 points.
 * - oval: a circle; \`slice\` keeps that share of it: a half or more rests on its flat side, a quarter or less opens
 *   from its corner at the bottom left. A slice is made as large as the box holds.
 * - ring: an oval with a hole \`inside\` times its radius (0.5 when left out), sliced the same way.
 * - polygon: \`sides\` points round the middle, the first at the top, turned clockwise by \`turn\` degrees.
 * - star: \`points\` points, the inner ones at \`inside\` times the radius.
 * - flower: \`petals\` quadratic petals reaching 1.5 times the radius from an inner circle of 0.42.
 * - arrow, chevron, cross, heart, drop, bubble: drawn outlines.
 * - line: a diagonal, with an arrow's \`head\` at its top end.
 * Points are placed round the middle (12, 12) at radius 9.5; a polygon or star is then centred on its own box.
 */
export type ShapeForm = {
  readonly form: 'box';
  readonly corners?: number | 'whole';
} | {
  readonly form: 'squircle';
} | {
  readonly form: 'oval';
  readonly slice?: number;
} | {
  readonly form: 'ring';
  readonly inside?: number;
  readonly slice?: number;
} | {
  readonly form: 'polygon';
  readonly sides: number;
  readonly turn?: number;
} | {
  readonly form: 'star';
  readonly points: number;
  readonly inside: number;
} | {
  readonly form: 'flower';
  readonly petals: number;
} | {
  readonly form: 'arrow' | 'chevron' | 'cross' | 'heart' | 'drop' | 'bubble';
} | {
  readonly form: 'line';
  readonly head?: boolean;
};

/** A glyph: its id, its plain name (said and shown), its group, and its shape. */
export type ShapeGlyphInfo = {
  readonly id: ShapeGlyphId;
  readonly name: string;
  readonly group: ShapeGroup;
  readonly shape: ShapeForm;
};

/** The thirty, in their groups' order. */
export const SHAPE_GLYPHS: readonly ShapeGlyphInfo[];

/** The five groups, in the order a picker lays them out. */
export const SHAPE_GROUPS: readonly {
  readonly id: ShapeGroup;
  readonly name: string;
}[];

/**
 * The outline of a shape as SVG path data, in a box (by default 0 0 24 24, the glyphs' own, where straight sides sit
 * on the grid that is crisp at 16 px). Pure and server-safe; the same numbers always give the same string.
 */
export function shapePath(shape: ShapeForm, box?: {
  x: number;
  y: number;
  w: number;
  h: number;
}): string;

export type ShapeGlyphProps = {
  id: ShapeGlyphId;
  size?: IconSize;
  /** Given: role img with this name (the shape's own name, as SHAPE_GLYPHS gives it, is the usual one). */
  label?: string;
  className?: string;
};`,
  example: `import { ShapeGlyph, shapePath } from '@mikepro4/pop-ui/icons';

const outline = shapePath({ form: 'star', points: 5, inside: 0.4 }, { x: 0, y: 0, w: 320, h: 320 });

function Star() {
  return (
    <figure>
      <svg viewBox="0 0 320 320" width={320} height={320} aria-hidden="true"><path d={outline} fill="currentColor" /></svg>
      <figcaption><ShapeGlyph id="star" size="sm" /> Star</figcaption>
    </figure>
  );
}`,
  contract: [
    'Every glyph is a form with its numbers set (the star is star 5 at inside 0.4, the sparkle star 4 at 0.28, the seal star 20 at 0.86); shapePath draws the same outline at any box, so a consumer’s shape layer and its glyph never differ.',
    'The stroke is 1.5 px on screen whatever the size (non-scaling), as every icon’s; a glyph is aria-hidden unless given a label.',
    'Straight edges (the box, the cross, the pill’s sides) are placed for 16 px, where the edges of the 1.5 px line fall on whole or half pixels.',
    'The names are plain (“Six points”, “Daisy”), never a form’s jargon.',
    'Never: a stroke thinner than the icons’.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: a glyph is not interactive; the button that holds it has the keys.' },
  ],
  pointer: [],
  touch: [
    'The same, at the touch scope’s icon sizes.',
  ],
  a11y: {
    role: 'aria-hidden, or role img with its label.',
    name: 'The shape’s name: “Six points”.',
    says: 'Its label, where it is given one.',
    notes: [
      'currentColor: it takes the ink of the control that holds it, and its contrast with it.',
    ],
  },
  tokens: [
    '--pu-icon-sm',
    '--pu-icon-md',
    '--pu-icon-lg',
    '--pu-fill-chosen',
    '--pu-well-hover',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-radius-control',
    '--pu-focus-ring',
    '--pu-type-sm',
  ],
  doDont: [
    { do: 'Draw your shape layer with shapePath, so it matches its glyph.', dont: 'Draw a star of your own beside a glyph that shows another.' },
    { do: 'Keep the stroke at 1.5 px on screen.', dont: 'Scale a 24 px drawing into 16 px and let its line thin to 1 px.' },
  ],
  size: 2843,
};
