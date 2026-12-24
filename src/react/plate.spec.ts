import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Plate',
  family: 'labels',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Plate',
    'PlateProps',
  ],
  purpose: 'The painted surface of a look, alone: fills as layered backgrounds, the border and the ring as masked lines that take gradients, shadows, and the blur of what lies under it. Any element can be drawn as one; no canvas, no WebGL.',
  anatomy: [
    { part: 'Element', measure: 'A div unless `render` gives another; inline-flex, centred, padding the look’s room in ems', note: 'isolation: isolate, so its lines stay inside it' },
    { part: 'Fills', measure: 'background: one gradient a layer, top first; a solid colour is a gradient of one colour so layers stack', note: 'A top light is a white gradient from the top to 58%, never a line along the top edge' },
    { part: 'Border', measure: 'The ::before, inset 0, padding the border’s width (at least 1 px), masked to its edge by mask-composite; a dashed one is a CSS dashed border, in one colour', note: 'Works over glass and no fill, where a padding-box and border-box pair cannot' },
    { part: 'Ring', measure: 'The ::after, inset by its gap and width, its radius the plate’s plus both: concentric and even all round' },
    { part: 'Shadows', measure: 'box-shadow: inner as inset, glow at no offset; an edge light is an inset line of white' },
    { part: 'Glass', measure: 'backdrop-filter: blur, saturate, brightness; its tint is a fill layer' },
    { part: 'Corners', measure: 'A pill and a circle: corner-shape round (true round ends); a radius: superellipse(1.6) when smooth, else round', note: 'Without corner-shape support every corner is drawn round at the same radius' },
  ],
  api: `import type { CSSProperties, HTMLAttributes, JSX, ReactNode, Ref } from 'react';
// LabelLook, LookColour: see Look.
// LookStates: see LookStates.
// RenderProp: see Value.

export function Plate(props: PlateProps): JSX.Element;

export type PlateProps = Omit<HTMLAttributes<HTMLElement>, 'children' | 'style'> & {
  /** One look, or a look with its states: as a button or a link it then shows each of them as it is in it. */
  look: LabelLook | LookStates;
  /** The colour it sits on, against which its hover, its press and its focus outline are worked out. Default the theme's. */
  ground?: LookColour;
  children?: ReactNode;
  /** Laid over the look's own custom properties. */
  style?: CSSProperties;
  /** Another element drawn as the plate: render={<section />}. */
  render?: RenderProp<{
    look: LabelLook;
  }>;
  ref?: Ref<HTMLElement>;
};`,
  contract: [
    'It draws only from the look’s custom properties; nothing per look is a rule, so every look shares one stylesheet. `style` is laid over them.',
    'The border and the ring are masked lines: even all the way round, following the corners, over glass as over a colour; never a line along one edge.',
    'A line is at least 1 px wide: at 14 px words a border of 0.03 em would be 0.4 px, and a straight edge that thin vanishes while its curves still show.',
    'Glass blurs only what is under the plate: a picture, a film, a page. Over a plain ground it shows its tint and nothing more.',
    'Given a look with its states (LookStates) it is drawn as at rest, and as a button or a link in the state it is in.',
    'It has no state and takes no press of its own. Drawn as a button or a link (render) it has a Label’s hover, press, focus outline and 40% when off, worked out from the look and `ground`; for words that are pressed use Label.',
    'Never: a canvas, a WebGL context or a picture file; a shadow by default (a plate lies flat unless the look says it floats).',
  ],
  states: [
    { state: 'rest', shows: 'The look as it is.' },
    { state: 'hover', shows: 'Drawn as a button or a link: a step of light or shade over the fills in 140 ms.' },
    { state: 'pressed', shows: 'Drawn as a button or a link: a further step, and a give to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'Drawn as a button or a link: an even 1.5 px outline 2 px outside the plate and its ring.' },
    { state: 'disabled', shows: 'At 40% when its element is disabled or aria-disabled.' },
  ],
  keys: [
    { keys: '⇥', does: 'Passes over it: a plate is not a stop unless the element it is drawn as is one.' },
  ],
  pointer: [
    'None of its own; the element it is drawn as keeps its own.',
  ],
  touch: [
    'The same component; nothing needs hover.',
  ],
  a11y: {
    role: 'None of its own: the element it is drawn as keeps its role (a section stays a section).',
    name: 'The element’s own.',
    says: 'Nothing beyond its content.',
    notes: [
      'Forced colours: gradients, glass and the ring step aside; ButtonFace under it and a 1 px line in ButtonText keep the plate seen.',
      'Reduced motion: no give on a press.',
    ],
  },
  tokens: [
    '--pu-corner-shape',
    '--pu-ground',
    '--pu-plate-hairline',
    '--pu-plate-step',
  ],
  doDont: [
    { do: 'Draw a card, a price box or a callout on a Plate when it should share a label’s look.', dont: 'Draw a plate with a canvas to get a gradient border: the mask does it in CSS.' },
    { do: 'Put glass over a picture that is dark or light enough under the words.', dont: 'Rely on glass to make words readable over a busy picture: it only blurs it.' },
  ],
  size: 5978,
};
