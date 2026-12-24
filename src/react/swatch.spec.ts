import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Swatch',
  family: 'colour',
  release: '0.5',
  entry: '/draft',
  exports: [
    'Swatch',
    'SwatchProps',
  ],
  purpose: 'A colour shown as a small shape: a squircle in a row, a true circle on a picture or in a picker, over a checker where it is not opaque, ringed in the accent when it follows a named colour. Shown alone it is a picture with a name; given onPress it is a button or one of a radio group.',
  anatomy: [
    { part: 'Shape', measure: 'Its size from its place (--pu-swatch-size): 16 px in the compact scope, 20 in the comfortable, 44 under the touch scope, and what a part that holds it sets (24 in the picker); a squircle of radius 5 at 16 px (the superellipse, × 0.8 where unsupported), or a true circle (corner-shape round)', note: 'Drawn at its place’s size, never squeezed' },
    { part: 'Fill', measure: 'The colour; where it is not opaque, laid over a checker of 4 px squares (the theme’s ink at 14% and 4%), the opaque colour in its start half so both are seen' },
    { part: 'Edge', measure: 'An even 1 px ring of the theme’s ink at 16% inside, so a colour near the ground’s still has an edge' },
    { part: 'Linked', measure: 'An even 1.5 px accent ring 2 px outside the shape (the ground showing between)' },
    { part: 'Chosen', measure: 'An even 2 px ring of ink 1 2 px outside the shape; chosen and linked: the ink ring outside, the accent ring inside it' },
    { part: 'Target', measure: 'A pressable swatch’s target is at least 20 px (comfortable 32, touch 44) whatever its drawn size' },
  ],
  api: `import type { JSX, Ref } from 'react';
// MenuEntry: see Menu.
// RenderProp: see Value.

export function Swatch(props: SwatchProps): JSX.Element;

export type SwatchProps = {
  /** Any colour CSS reads. One that POP UI reads too (hex, rgb(), hsl(), oklab(), oklch()) and that is not opaque is
   *  drawn over a checker. */
  value: string;
  /** What it is called: the palette's name, or the code. Its accessible name and its tooltip. */
  label: string;
  /** Default squircle; circle on a picture and in a picker. */
  shape?: 'squircle' | 'circle';
  /** It follows a named colour, \`label\`: the accent ring. */
  linked?: boolean;
  /** One of a group's choices, chosen: the ink ring (a radio, aria-checked). */
  chosen?: boolean;
  /** Several colours under one swatch: it is split along its diagonal, \`value\` and the colour given here (with true,
   *  the checker stands for the others), and its name is messages.mixed. */
  mixed?: boolean | string;
  /** image (default without onPress), button (default with it), or radio (one of a radiogroup the consumer draws). */
  kind?: 'image' | 'button' | 'radio';
  /** A press, ↵ or Space. */
  onPress?(): void;
  /** Its own menu; false: only what a context-menu provider says of a swatch. Left out, its surface's answers. */
  menu?: readonly MenuEntry[] | false;
  /** true, or the reason as words (then it stays focusable, the reason in its tooltip). */
  disabled?: boolean | string;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{
    chosen: boolean;
    linked: boolean;
  }>;
};`,
  example: `function Choices({ colours, chosen, choose }: { colours: readonly PaletteColour[]; chosen: string | null; choose: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Ground">
      {colours.map((c) => (
        <Swatch key={c.id} kind="radio" shape="circle" value={c.value} label={c.name} chosen={c.id === chosen} onPress={() => choose(c.id)} />
      ))}
    </div>
  );
}`,
  contract: [
    'It draws a colour and says it: `label` is its accessible name, the palette’s name when it has one, else its code: give the one or the other. With `mixed` its name is messages.mixed.',
    'Without onPress it is an image (role img) and takes no focus; with it a button, or a radio when kind is radio, whose press calls onPress once. In a radiogroup the swatches share one tab stop, and the arrows move the focus and choose nothing.',
    'Linked and chosen are rings all the way round, outside the shape, never a line along one edge; the shape’s own size never changes between states.',
    'Its size comes from the place (the scope and --pu-swatch-size), never from a prop.',
    'A colour POP UI reads (hex, rgb(), hsl(), oklab(), oklch()) is drawn as it would be kept, brought in to sRGB; any other text is given to CSS as it is, with no checker but under transparent.',
    'Never: a shadow under it; a colour drawn without its edge ring; the browser’s colour picker on a press.',
  ],
  states: [
    { state: 'rest', shows: 'The colour with its inner ring; a squircle or a circle; a checker under a colour that is not opaque.' },
    { state: 'hover', shows: 'A pressable swatch: a ground 3 px past the shape, one step of fill, in 140 ms; its name, and its code when that is not the name, in a tooltip after 350 ms.' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms (not under the touch scope).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring 2 px outside (a linked or a chosen one keeps its ring and gains the focus ring 2 px outside it).' },
    { state: 'disabled', shows: 'At 40%, no press; given a reason, it stays focusable and says it in its tooltip.' },
    { state: 'linked', shows: 'The accent ring 2 px outside: it follows a named colour.' },
    { state: 'mixed', shows: 'Several colours under one swatch: the shape split diagonally, `value` in one half and the colour given as `mixed` in the other (the checker with true), with “Mixed” as its name.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it (a button or a radio).' },
    { keys: 'Space', does: 'Press it.' },
    { keys: '← → ↑ ↓', does: 'In a radiogroup: the focus to the swatch before or after, round from the last to the first; nothing is chosen.' },
    { keys: 'Home', does: 'In a radiogroup: the focus to the first swatch.' },
    { keys: 'End', does: 'In a radiogroup: the focus to the last swatch.' },
    { keys: '⇧ F10', does: 'Its menu, when it has one.' },
  ],
  pointer: [
    'Press: onPress. Rest 350 ms on a pressable one: its name and code.',
    'Right click: its menu, or its surface’s, never the browser’s.',
  ],
  touch: [
    'The same at 44 px; a long press opens its menu, when it has one, as a sheet of lines.',
  ],
  a11y: {
    role: 'img when it only shows; button, or radio inside the consumer’s radiogroup, when pressed.',
    name: '`label`: the palette’s name or the code (“Lagoon”, “#3CB4C8”); “Mixed” when mixed.',
    says: 'Its name and its role; a radio its aria-checked. A pressable one that is linked has messages.linkedTo(label) (“Follows Lagoon”) as its description, and the reason it is disabled after it.',
    notes: [
      'The edge ring marks the shape of a colour near the ground’s. It is decoration: the name carries the colour.',
      'Forced colours: the shape keeps its colour (forced-color-adjust: none) inside a CanvasText ring.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-ink-1',
    '--pu-ground-panel',
    '--pu-well-hover',
    '--pu-radius-md',
    '--pu-corner-shape',
    '--pu-focus-ring',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-swatch-size',
    '--pu-swatch-edge',
    '--pu-swatch-check-a',
    '--pu-swatch-check-b',
    '--pu-swatch-ring-gap',
    '--pu-swatch-rings',
    '--pu-swatch-corner',
    '--pu-swatch-colour',
    '--pu-swatch-whole',
    '--pu-swatch-other',
    '--pu-swatch-checker',
    '--pu-swatch-away',
    '--pu-swatch-ring',
  ],
  doDont: [
    { do: 'Name every swatch by its palette name or its code.', dont: 'Leave a colour to be seen only.' },
    { do: 'Use a true circle on a picture and in a picker, a squircle in a row.', dont: 'Round one with border-radius of your own: under a superellipse it stays a squircle.' },
  ],
  size: 30470,
};
