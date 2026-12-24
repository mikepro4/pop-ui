import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Spinner',
  family: 'feedback',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Spinner',
    'SpinnerProps',
  ],
  purpose: 'Work going on with no shape to show and no share to count: a whole circle of even thickness inside its box, round which a brighter part travels. Inside a button, in place of an icon, in a toast. Never an arc that orbits outside its box.',
  anatomy: [
    { part: 'Box', measure: 'The icon’s box: sm 12, md 14, lg 16 px in the compact scope (14 · 16 · 20 comfortable, 16 · 20 · 24 touch)', note: 'Inside a Button or an IconButton it takes the icon’s place, concentric' },
    { part: 'Ring', measure: 'A whole circle of even thickness, 1.5 px (2 px at lg), its outer edge on the box’s and all of it inside; currentColor at 25%; corner-shape round' },
    { part: 'Light', measure: 'Over the ring and cut to it: a conic gradient of currentColor from transparent to full over three quarters of the circle, turning once in 700 ms (1,600 ms under reduced motion); the ring itself never breaks' },
  ],
  api: `import type { JSX } from 'react';
// IconSize: see Icons.

export function Spinner(props: SpinnerProps): JSX.Element;

export type SpinnerProps = {
  /** The icon's size in the scope. Default md. */
  size?: IconSize;
  /** What is loading, for a reader, when nothing beside it says so. Left out, it is decoration. */
  label?: string;
};`,
  example: `function Exporting() {
  return (
    <p>
      <Spinner size="sm" /> Exporting
      <Spinner label="Loading the fonts" />
    </p>
  );
}`,
  contract: [
    'The circle is whole at every moment: what turns is the brightness along it, never a gap; its thickness is the same all round; it is drawn inside its box, concentric with it.',
    'It takes the colour of the text round it (currentColor), so on the accent fill it is white and in a danger button the danger colour.',
    'It turns once in 700 ms, linear; under reduced motion it keeps turning at 1,600 ms (the one sign that work goes on), never stops.',
    'With a label it is role status and says its label once; without, it is hidden from readers and whatever beside it (a button’s busy state, a toast’s words) says what loads.',
    'Inside a Button or an IconButton that is loading, it replaces the icon or the word in place: the control keeps its width (Button’s contract).',
    'Never: an arc with a gap; a ring drawn outside or across its box’s edge; a spinner where a skeleton could show the shape; two spinners for one piece of work.',
  ],
  states: [
    { state: 'loading', shows: 'Its only state: the whole ring at 25%, its light turning.' },
  ],
  keys: [
    { keys: '—', does: 'None: a spinner is not interactive.' },
  ],
  pointer: [
    'None: the cursor over a loading control is progress (that control’s rule).',
  ],
  touch: [
    'The same component at the touch scope’s icon sizes.',
  ],
  a11y: {
    role: 'status when labelled (a polite live region); otherwise aria-hidden.',
    name: '`label`.',
    says: 'Its label once, politely (“Loading the fonts”); nothing when hidden.',
    notes: [
      'Reduced motion: slower, never still, since it is the only sign of the work.',
      'Contrast: the full light of currentColor meets its text’s contrast; the ring at 25% is decoration.',
    ],
  },
  tokens: [
    '--pu-icon-sm',
    '--pu-icon-md',
    '--pu-icon-lg',
    '--pu-radius-round',
    '--pu-duration-spin',
    '--pu-spinner-ring',
    '--pu-spinner-track',
    '--pu-spinner-sweep',
  ],
  doDont: [
    { do: 'Draw a whole circle and turn its light.', dont: 'Turn an arc with a gap, or a ring that orbits outside its box.' },
    { do: 'Put it in the control that does the work, in place of its icon.', dont: 'Lay a spinner over a whole panel.' },
  ],
  size: 210,
};
