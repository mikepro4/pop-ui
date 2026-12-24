import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'EaseGlyph',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'EaseGlyph',
    'EaseGlyphProps',
  ],
  purpose: 'The small picture of any easing, drawn from the model: the curve between two dashed lines at its start and end, with room for what goes past, and a dot that can run along it. EaseRow, EaseLibrary and a keyframe’s popover all show an easing by it, so easings are chosen by their picture.',
  anatomy: [
    { part: 'Box', measure: 'Its size from its place: 36 × 22 by default; 40 × 22 in an EaseRow; 30 × 18 in a strip; 34 × 20 in the library’s rows; 128 × 56 in a tile', note: 'Read from --pu-easeglyph-w and -h, which the place sets; measured by a ResizeObserver' },
    { part: 'Ends', measure: 'Two dashed lines at the values 0 and 1: 1 px, the ink at 12%, dashes of 2' },
    { part: 'Curve', measure: '1.5 px in currentColor, round caps and joins, read every 1.5 px; a cut drawn upright' },
    { part: 'Room', measure: '3 px inside the box; the values shown run from the least of −0.08 and the curve’s lowest less 0.06 to the most of 1.08 and its highest plus 0.06' },
    { part: 'Dot', measure: '5 px, a true circle, in the key colour; runs along the curve in 1,100 ms (80% moving, 20% resting at the end), only while run is true' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease, TimeModel: see Time model.

export function EaseGlyph(props: EaseGlyphProps): JSX.Element;

export type EaseGlyphProps = {
  ease: Ease;
  /** The dot runs along the curve (while the pointer rests on what holds it). */
  run?: boolean;
  /** Given: role img with this name. Left out: aria-hidden (what holds it names it). */
  label?: string;
  model?: TimeModel;
  ref?: Ref<HTMLSpanElement>;
};`,
  example: `function Picked({ ease }: { ease: Ease }) {
  const [rest, setRest] = useState(false);
  return (
    <button type="button" aria-label={'Easing: ' + ease} onPointerEnter={() => setRest(true)} onPointerLeave={() => setRest(false)}>
      <EaseGlyph ease={ease} run={rest} />
    </button>
  );
}`,
  contract: [
    'The curve is read from the time model’s easeAt (or the given model’s) at every 1.5 px of its width, closer where it bends sharply, so the picture is what plays.',
    'hold is drawn flat then upright at the end; steps(n) as n treads; a spring with its overshoot inside the room it keeps; a curve through points with its cuts upright.',
    'The path is worked out again only when the easing, the model or the box’s size changes; the dot is moved by the Web Animations API, never by React.',
    'Under reduced motion the dot does not run (the still curve says it all).',
    'Never: a size prop; a stroke that thickens when the box is drawn larger (the path is laid out in the box’s own pixels).',
  ],
  states: [
    { state: 'rest', shows: 'The curve in the ink of what holds it, the ends dashed.' },
    { state: 'hover', shows: 'None of its own: what holds it sets run, and its ink.' },
    { state: 'disabled', shows: 'None of its own: it is drawn at 40% with what holds it, which leaves run off.' },
  ],
  keys: [
    { keys: '—', does: 'None: a picture. What holds it has the keys.' },
  ],
  pointer: [
    'None of its own: what holds it (a row, a tile, a key’s popover) is pressed.',
  ],
  touch: [
    'The same picture. There is no rest under a finger: in the library’s tiles a tap sets run.',
  ],
  a11y: {
    role: 'aria-hidden by default; role img when given a label.',
    name: '`label`, such as “Out, expo”.',
    says: 'Nothing when hidden; its label otherwise.',
    notes: [
      'currentColor, so it takes the contrast of what holds it.',
    ],
  },
  tokens: [
    '--pu-key',
    '--pu-easeglyph-w',
    '--pu-easeglyph-h',
    '--pu-easeglyph-ends',
  ],
  doDont: [
    { do: 'Choose easings by their picture.', dont: 'Show a list of names alone.' },
    { do: 'Set the glyph’s size from its place (the two tokens).', dont: 'Pass a width and a height to each glyph.' },
  ],
  size: 3764,
};
