// The kind hues by slot, for code that lists them (a legend, a settings page that maps your kinds to slots): the
// attribute value that sets --pu-kind inside an element, the token, and the hue's plain name. The kinds are yours:
// map each of your kinds to a slot once and use the same slot in every view. The tests hold this to the stylesheet.

export type KindSlot = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'group';

export type KindHue = {
  /** The value of data-pu-kind-hue. */
  readonly slot: KindSlot;
  /** The role to read when you draw the hue yourself. */
  readonly token: `--pu-kind-${KindSlot}`;
  /** What the hue looks like, in the dark theme and the light. */
  readonly hue: string;
};

export const KIND_HUES: readonly KindHue[] = [
  { slot: '1', token: '--pu-kind-1', hue: 'blue' },
  { slot: '2', token: '--pu-kind-2', hue: 'violet' },
  { slot: '3', token: '--pu-kind-3', hue: 'pink' },
  { slot: '4', token: '--pu-kind-4', hue: 'green' },
  { slot: '5', token: '--pu-kind-5', hue: 'teal' },
  { slot: '6', token: '--pu-kind-6', hue: 'white in dark, grey in light' },
  { slot: '7', token: '--pu-kind-7', hue: 'orange' },
  { slot: 'group', token: '--pu-kind-group', hue: 'the ink, faded' },
];

/** How a hue is shown: a small round dot before the word, or a tint of the whole fill. Never a line along one edge,
 *  never the only sign of the kind (its icon or its name is always beside it), never for a state. */
export const KIND_SHOWN = { dot: 'pu-kind-dot', tint: 'pu-kind-tint' } as const;
