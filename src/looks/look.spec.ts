import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Look',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'LabelLook',
    'LookColour',
    'LookStop',
    'LookPaint',
    'LookFill',
    'LookLine',
    'LookRing',
    'LookShadow',
    'LookShape',
    'LookWords',
    'LookIcon',
    'Readable',
    'lookVars',
    'lookCss',
    'lookJsx',
    'stepOf',
    'readable',
    'parseLook',
    'PLATE_RULES',
    'LOOK_MOST',
    'LOOK_RANGES',
    'readLook',
    'LookFault',
    'LookGlass',
    'sampleLook',
    'LookVars',
    'PLAIN_LOOKS',
    'PlainLook',
  ],
  purpose: 'A look is the data of a painted label: layered fills, a border and a ring that take gradients, shadows, glass, light, the words and an icon. It is a plain object that can be stored, sent and copied, written out as CSS custom properties, as a CSS rule and as JSX, and its words checked for contrast on the ground they sit on.',
  anatomy: [
    { part: 'shape', measure: 'corners: pill, circle or a radius in ems; smooth (a superellipse) or round, for a radius; room across and down in ems' },
    { part: 'fills', measure: 'Up to 8 layers, top first, each a paint (one colour, or a linear, radial or conic gradient of 2 to 32 stops) and an opacity' },
    { part: 'border and ring', measure: 'A line inside the edge, unbroken or dashed (dashed in one colour), and a second a gap outside it, each with a paint and an opacity; never thinner than 1 px when drawn' },
    { part: 'shadows', measure: 'Up to 8: drop, inner or glow, top first, each with across, down, blur, spread in ems, a colour and an opacity' },
    { part: 'glass, light', measure: 'Blur, saturation and brightness of what lies under it; a soft top light and an edge light from 0 to 1' },
    { part: 'words and icon', measure: 'Size in px, weight, tracking in ems, capitals, a sans or mono face, a colour; an icon by name before or after the words in its own colour, its size and gap in ems; or a dot that hangs off the words' },
  ],
  api: `// ColourStop: see Stops.

/** Every length in ems of the words' size, which is the one length in px. Version 1. */
export type LabelLook = {
  v: 1;
  shape: LookShape;
  /** The top one first. */
  fills: readonly LookFill[];
  /** Inside the edge. */
  border: LookLine | null;
  /** Outside it, a gap away. */
  ring: LookRing | null;
  /** The top one first. */
  shadows: readonly LookShadow[];
  /** What is done to whatever lies under the plate. */
  glass: LookGlass | null;
  /** Light falling from above, and light along the whole edge, 0 to 1. */
  light: {
    top: number;
    edge: number;
  };
  words: LookWords;
  icon: LookIcon | null;
  /** The ground it was made for. */
  ground: 'dark' | 'light' | 'both';
};

/** A colour: #rrggbb, or #rrggbbaa. What is read may be any spelling parseColour knows; it is kept as hex. */
export type LookColour = string;

/** A place from 0 to 1 and the colour there: the same pair Stops edits. */
export type LookStop = ColourStop;

/** Angles in degrees, 0 up and on by the clock; places from 0 to 1 across and down the plate. */
export type LookPaint = {
  kind: 'solid';
  colour: LookColour;
} | {
  kind: 'linear';
  angle: number;
  stops: readonly LookStop[];
} | {
  kind: 'radial';
  x: number;
  y: number;
  stops: readonly LookStop[];
} | {
  kind: 'conic';
  angle: number;
  x: number;
  y: number;
  stops: readonly LookStop[];
};

export type LookFill = {
  paint: LookPaint;
  opacity: number;
};

/** Dashed takes one colour: CSS has no dashed line that runs through several. */
export type LookLine = {
  width: number;
  paint: LookPaint;
  opacity: number;
  style: 'solid' | 'dashed';
};

export type LookRing = {
  width: number;
  gap: number;
  paint: LookPaint;
  opacity: number;
};

/** \`off\`: kept and not drawn. */
export type LookShadow = {
  kind: 'drop' | 'inner' | 'glow';
  x: number;
  y: number;
  blur: number;
  spread: number;
  colour: LookColour;
  opacity: number;
  off?: boolean;
};

export type LookShape = {
  corners: 'pill' | 'circle' | number;
  smooth: boolean;
  padX: number;
  padY: number;
};

export type LookWords = {
  size: number;
  weight: number;
  tracking: number;
  caps: boolean;
  family: 'sans' | 'mono';
  colour: LookColour;
};

/** \`name\` is one your \`iconFor\` draws; 'dot' is a dot that hangs off the words, which keep the middle. */
export type LookIcon = {
  name: string;
  side: 'start' | 'end';
  colour: LookColour;
  size: number;
  gap: number;
};

export type Readable = {
  /** The words' contrast with the worst colour under them, 1 to 21. */
  words: number;
  icon: number | null;
  /** 24 px, or 18.66 px at 700: 3 : 1 is enough. */
  large: boolean;
  /** The words at 4.5 : 1 (3 when large) and the icon at 3 : 1. */
  passes: boolean;
};

/**
 * The look as the custom properties the plate's rules read. \`ground\` is the colour it sits on, against which its hover,
 * its press and its focus outline are worked out; left out, they follow the theme.
 */
export function lookVars(look: LabelLook, ground?: LookColour): LookVars;

/** The look as rules a page can paste, on a class of its own: its custom properties, then the plate's rules. They need
 *  nothing of POP UI. */
export function lookCss(look: LabelLook, ground: LookColour, className?: string): string;

/** The look as JSX for Label; \`press\` adds an onClick. */
export function lookJsx(look: LabelLook, words: string, press?: boolean): string;

/**
 * What a state lays over the fills: light on a dark plate, shade on a light one, as #rrggbbaa. At least \`least\` of light
 * (three quarters of that of shade), and more, up to two and a half times, until it stands \`ratio\` : 1 from the plate.
 * Where a press would leave the words harder to read than they must be and the other way would not, it goes the other way.
 */
export function stepOf(look: LabelLook, ground: LookColour, least: number, ratio: number): string;

/** The words and the icon against the worst colour that can lie under them, over the ground. A picture under glass is not
 *  known here: give the colour of its worst part. */
export function readable(look: LabelLook, ground: LookColour): Readable;

/** A look read from JSON, checked field by field; null when it is not one. readLook says why. */
export const parseLook: (json: unknown) => LabelLook | null;

/**
 * The plate's stylesheet: the same rules for every look, and the rules lookCss writes. A plate that is a button or a link
 * takes the pointer, the press and the keyboard here; none of it is written in a look.
 */
export const PLATE_RULES: string;

/** The most of each a look holds. More is refused, never cut: a cut look would be another one. */
export const LOOK_MOST: {
  readonly fills: 8;
  readonly shadows: 8;
  readonly stops: 32;
};

/** The range of every number of a look, by its field. What is read outside it is brought to its nearer end. */
export const LOOK_RANGES: {
  readonly corners: readonly [0, 20];
  readonly pad: readonly [0, 8];
  readonly opacity: readonly [0, 1];
  readonly place: readonly [0, 1];
  readonly width: readonly [0, 2];
  readonly gap: readonly [0, 2];
  readonly offset: readonly [-8, 8];
  readonly blur: readonly [0, 8];
  readonly spread: readonly [-4, 4];
  readonly saturate: readonly [0, 4];
  readonly brightness: readonly [0, 4];
  readonly amount: readonly [0, 1];
  readonly size: readonly [4, 400];
  readonly weight: readonly [1, 1000];
  readonly tracking: readonly [-0.5, 2];
  readonly iconSize: readonly [0.1, 4];
};

/**
 * A look from what somebody pasted (its JSON as text) or stored (the object), or what is wrong with it. Whatever is given,
 * it answers and never throws; what it gives back holds the fields of a look and nothing more.
 */
export function readLook(given: unknown): {
  look: LabelLook;
  fault?: undefined;
} | {
  look: null;
  fault: LookFault;
};

/** Why a look was not read. \`field\` is where, as a path ('fills.0.paint.stops.2.1'); \`words\` says it whole, in English. */
export type LookFault = {
  field: string;
  why: 'text' | 'version' | 'missing' | 'kind' | 'colour' | 'many' | 'few';
  words: string;
};

export type LookGlass = {
  blur: number;
  saturate: number;
  brightness: number;
};

/** So many colours of a gradient, evenly from 0 to 1, as the plate's CSS draws it: given to Stops as its \`sample\`, the
 *  bar shows what the plate will. */
export function sampleLook(stops: readonly LookStop[], count: number): string[];

/** A look as custom properties, for an element's style. */
export type LookVars = {
  [name: \`--pu-plate-\${string}\`]: string;
};

export const PLAIN_LOOKS: readonly PlainLook[];

export type PlainLook = {
  id: string;
  name: string;
  look: LabelLook;
};`,
  example: `const look: LabelLook = {
  v: 1,
  shape: { corners: 'pill', smooth: false, padX: 1.1, padY: 0.6 },
  fills: [{ paint: { kind: 'linear', angle: 90, stops: [[0, '#4F46E5'], [1, '#9333EA']] }, opacity: 1 }],
  border: null,
  ring: null,
  shadows: [{ kind: 'drop', x: 0, y: 0.15, blur: 0.45, spread: 0, colour: '#7C3AED', opacity: 0.45 }],
  glass: null,
  light: { top: 0, edge: 0.14 },
  words: { size: 15, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#FFFFFF' },
  icon: { name: 'arrow-right', side: 'end', colour: '#FFFFFF', size: 0.95, gap: 0.35 },
  ground: 'both',
};

const check = readable(look, '#FFFFFF');
const css = check.passes ? lookCss(look, '#FFFFFF', 'try-it') : '';
const stored = JSON.stringify(look);
const again = parseLook(JSON.parse(stored));`,
  contract: [
    'A look is data only: no function, no element, no class name. JSON.stringify then parseLook gives back the same look, its numbers brought into LOOK_RANGES, its stops in order, and any other field dropped; parseLook answers null for what is not a look, and readLook says why.',
    'Every length is in ems of the words’ size, so a look scales with the words; the words’ size is the one length in px.',
    'Fills are listed top first, as CSS paints backgrounds; shadows top first, as box-shadow lists them.',
    'lookVars writes custom properties only; the plate’s rules never change from look to look, so a thousand looks share one stylesheet.',
    'readable takes the worst of every colour that can lie under the words, through its gradients, its glass, its top light and an inner shadow that reaches them, over the ground: 4.5 : 1 for the words (3 : 1 when large: 24 px, or 18.66 px at 700) and 3 : 1 for the icon.',
    '`ground` is only what the look says it was made for: nothing holds it. For a look made for both, ask readable on black and on white.',
    'The states (hover, pressed, focus, disabled, busy) are never written in a look: they are worked out from it (Label, through stepOf), or are given beside it (LookStates).',
    'Never: a value outside its range from parseLook; more layers or stops than LOOK_MOST (such a look is refused, never cut); a colour that is not hex.',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None: a look is data.' },
  ],
  pointer: [
    'None of its own: a look is data.',
  ],
  touch: [
    'None of its own: a look is data.',
  ],
  a11y: {
    role: 'None: data. Its words and icon are given their roles by Label.',
    name: 'None of its own.',
    says: 'Nothing; readable gives the contrast, as numbers, and whether it passes.',
    notes: [
      'A look that cannot be read is still a look: ask readable, on the ground it will sit on, before you use one.',
    ],
  },
  tokens: [
    '--pu-font-sans',
    '--pu-font-mono',
  ],
  doDont: [
    { do: 'Store a look as it is and copy it as JSON; write it as CSS only at the edge of a page.', dont: 'Keep a look as a class name or as a string of CSS: it can no longer be edited by a control.' },
    { do: 'Say the ground a look was made for, and check it there.', dont: 'Ship a white label as working on white.' },
    { do: 'Write lengths in ems so a look sits as well at 12 px as at 40.', dont: 'Write lengths in pixels: a hero button and a tag then need two looks.' },
  ],
  size: 8746,
};
