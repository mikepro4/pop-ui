import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'PlainLights',
  family: 'picture',
  release: '0.1',
  entry: '/react',
  exports: [
    'PlainLights',
    'PlainLightsProps',
    'drawLights',
    'fieldAt',
    'lightsToFrame',
    'frameToLights',
    'channelsOf',
    'colourAt',
    'colourOfLight',
    'hexOfColour',
    'sequenceStops',
    'lightAt',
    'outlineOf',
    'paintLights',
    'Place',
  ],
  purpose: 'Lights’ own small renderer: soft elliptical lights summed into one field and read through a colour sequence, or as paint, drawn on a 2D canvas at a low resolution and smoothed by the browser. No engine and no shader; with it Lights draws a picture before you give it a renderer of your own.',
  anatomy: [
    { part: 'Canvas', measure: 'Fills its box; drawn at `cells` across the longer side (160 by default, 1,024 at most) and as many down as the ratio gives; scaled up by the browser with smoothing' },
    { part: 'Field', measure: 'Σ strength × exp(−½ × q^(edge ÷ 2)) over the lights that are on, where q = u² ÷ rx² + v² ÷ ry², (u, v) the place in the light’s own turned axes, u less (bend + sBend × v) × v²', note: 'At one radius a light has fallen to 0.61 at any edge: where the control draws its outline' },
    { part: 'Sequence reading', measure: 'The field held to 0 to 1 picks a colour of the sequence, mixed in OKLab through a table of 256 colours made once per sequence' },
    { part: 'Paint reading', measure: 'Each light’s colour weighted by its share of the positive field over the ground; shadows (strength below 0) darken toward black by their share' },
    { part: 'While dragged', measure: 'In Lights, or with `rough`: half the cells across while the gesture goes on; full when it ends' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Light, LightsValue: see Lights.

export function PlainLights(props: PlainLightsProps): JSX.Element;

export type PlainLightsProps = {
  value: LightsValue;
  /** Cells across the longer side. Default 160. */
  cells?: number;
  /** The frame's width over its height. Default the box's. */
  ratio?: number;
  /** Fewer cells while a gesture goes on. */
  rough?: boolean;
  /** Its accessible name. Default what it draws: "Combined gradient of 3 lights, through a sequence". */
  label?: string;
  ref?: Ref<HTMLCanvasElement>;
};

/** The same drawing into a canvas of yours (a worker's OffscreenCanvas too). */
export function drawLights(canvas: LightsCanvas, value: LightsValue, options?: {
  cells?: number;
  ratio?: number;
}): void;

/** The field at a place of the frame, in shares: what the control ticks on the sequence. */
export function fieldAt(value: LightsValue, ratio: number, at: Place): number;

/** A place of the arrangement to shares of the frame. */
export function lightsToFrame(value: LightsValue, ratio: number, at: Place): Place;

/** A place in shares of the frame to the arrangement's units. */
export function frameToLights(value: LightsValue, ratio: number, at: Place): Place;

/**
 * Reads a colour to 8-bit channels. Read: #rgb, #rgba, #rrggbb and #rrggbbaa; rgb() and rgba() (numbers or
 * percentages, in the legacy form with commas or the modern one with a slash before the alpha); hsl() and hsla() (the
 * hue a number or an angle in deg, grad, rad or turn); transparent (black); and CSS's 148 names. An alpha is checked
 * and not drawn. Not read: currentcolor, and the other functions such as oklch(), lch(), lab() and color(); for those
 * null, said once in development. The same in a page and in Node, so the same value draws the same pixels everywhere.
 */
export function channelsOf(colour: unknown): [number, number, number] | null;

/** The colour the picture has at a place of the frame, in shares, as #rrggbb. */
export function colourAt(value: LightsValue, ratio: number, at: Place): string;

/** A light's own colour, as #rrggbb: as paint, the colour it is given; through a sequence, the sequence's colour at its
 *  own strength. What its body and its swatch show: it does not change as other lights move. */
export function colourOfLight(value: LightsValue, light: Light): string;

/** A colour as the lights draw it, as #rrggbb: what it reads as, or the fallback (a light white, the ground black). */
export function hexOfColour(colour: unknown, as?: 'light' | 'ground'): string;

/**
 * A sequence's stops as the lights draw them: each at 0 to 1 with its colour as #rrggbb, in order; a stop that cannot
 * be read left out; none at all, the ground. What the picture is read through, and what a bar of it shows.
 */
export function sequenceStops(sequence: LightsValue['sequence'], ground?: unknown): (readonly [number, string])[];

/** One light's part of the field at a place of the arrangement, at the arrangement's edge; 0 when it is off. */
export function lightAt(light: Light, edge: number, at: Place): number;

/**
 * The outline of a light at \`radii\` radii (1: where it has fallen to 0.61), bends included, as \`steps\` places of the
 * arrangement going once round.
 */
export function outlineOf(light: Light, radii?: number, steps?: number): Place[];

/**
 * The picture into r, g, b, a bytes (\`out\`, width × height × 4), each cell read at its middle. What drawLights puts
 * into the canvas; for tests and for a renderer of your own that wants the pixels.
 */
export function paintLights(value: LightsValue, ratio: number, width: number, height: number, out: Uint8ClampedArray): void;

/** A place: in shares of the frame (0 to 1 across and down), or in the arrangement's units (x 0 to aspect, y 0 to 1). */
export type Place = {
  x: number;
  y: number;
};

// Not exported: what the types above are made of.

/** What drawLights needs of a canvas: a page's canvas, a worker's OffscreenCanvas, or anything shaped so. */
type LightsCanvas = {
  width: number;
  height: number;
  /** A canvas in a page: its box, which gives the ratio when none is given. */
  clientWidth?: number;
  clientHeight?: number;
  getContext(kind: '2d'): unknown;
};`,
  example: `function Still({ value }: { value: LightsValue }) {
  return (
    <div style={{ aspectRatio: '16 / 9' }}>
      <PlainLights value={value} ratio={16 / 9} label="The ground of the title card" />
    </div>
  );
}`,
  contract: [
    'It draws exactly the field named in its anatomy and nothing else: no engine, shader, noise or grain; worked out by arithmetic alone, so the same value gives the same cells in a page, a worker and Node. A light with a number that is not finite is left out, and said once in development.',
    'It draws after mount into a box of its final size (server markup holds the empty canvas), so nothing jumps and nothing mismatches.',
    'A change of value draws at most once a frame (requestAnimationFrame), and a value that draws the same picture as the last draws nothing. In Lights’ picture it follows a drag from the control’s own copy, without a render.',
    'fieldAt, lightsToFrame and frameToLights are the geometry Lights uses for its outlines, ticks and handles: one place for it.',
    'Never: a canvas per light; a draw on the server; a draw per pointer event beyond one a frame.',
  ],
  states: [
    { state: 'rest', shows: 'The field at its full cells.' },
    { state: 'dragging', shows: 'In Lights, or with `rough`: half the cells across, smoothed; full again once the gesture has ended.' },
    { state: 'loading', shows: 'Before the first draw: the box’s ground (the sunken ground), never a spinner.' },
  ],
  keys: [
    { keys: '—', does: 'None: a picture. The Lights control over it has the keys.' },
  ],
  pointer: [
    'None: it takes no pointer (pointer-events none); what is drawn over it is pressed.',
  ],
  touch: [
    'The same renderer; the cells stay as many as at a desk.',
  ],
  a11y: { role: 'img.', name: '`label`, default what it draws: “Combined gradient of 3 lights, through a sequence” (lights switched off are not counted).', says: 'Its name only; the lights are said by the control.' },
  tokens: [
    '--pu-ground-sunken',
  ],
  doDont: [
    { do: 'Use it to make Lights work with no renderer of your own, in docs, demos and tests.', dont: 'Expect an engine’s look from it: it is plain on purpose.' },
    { do: 'Pass rough while a gesture goes on if your devices are slow.', dont: 'Raise cells past 320 on the main thread.' },
  ],
  size: 7805,
};
