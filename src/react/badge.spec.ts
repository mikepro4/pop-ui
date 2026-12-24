import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Badge',
  family: 'feedback',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Badge',
    'BadgeProps',
  ],
  purpose: 'A count, a word or a dot on something: how many, what state, of which kind. Never a button. Its word stands in the middle of its pill, and on an icon or a tab it hangs off the corner without moving the thing it marks.',
  anatomy: [
    { part: 'Pill', measure: '16 px tall (comfortable 20, touch 22); padding 6 px each side, equal (comfortable 8); a true pill (corner-shape round); at least as wide as tall', note: 'The word stands in the middle: nothing is kept at one side; one too long for its place is cut with dots' },
    { part: 'Word', measure: '11 px weight 500 (comfortable 12, touch 13), one line, never wrapped' },
    { part: 'Count', measure: 'Tabular figures, 10 px weight 600 (touch 12); over max (99) it says “99+”; with a max over it, 10,000 and more are written short (“133k”)' },
    { part: 'Dot', measure: '6 px true circle (touch 8); alone, or hung at the anchor’s top end' },
    { part: 'On an anchor', measure: 'Placed out of the flow at the anchor’s top end, 4 px over both its edges, a word or a count 14 px tall (touch 20) and higher still over a low anchor, so that its foot stays off the anchor’s word; the anchor neither moves nor grows' },
    { part: 'Tones', measure: 'neutral: the fill 2 with ink 2; key: the key soft fill with the key colour; a kind: its hue tinted 20% with ink 1; info, success, warning, danger: their soft grounds with their colours; a dot is the colour alone' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// KindHue: see Timeline.

export function Badge(props: BadgeProps): JSX.Element | null;

export type BadgeProps = {
  /** A word or two: "Draft". Leave out for a count or a dot. */
  children?: ReactNode;
  /** How many. None (0) draws nothing. */
  count?: number;
  /** Over it the count says max+. Default 99; Infinity writes every count, a long one short ("133k"). */
  max?: number;
  dot?: boolean;
  /** neutral (default) for words and counts; key for what is keyed in time; the statuses for status only. */
  tone?: 'neutral' | 'key' | 'info' | 'success' | 'warning' | 'danger';
  /** Of this kind: its hue tinted (instead of a tone). */
  kind?: KindHue;
  /** Hung off its parent's top end, out of the flow (the parent sets position: relative): a tab, a button, a word. */
  on?: boolean;
  /** The count is not known yet: a breathing well of the badge's least size stands in its place. */
  loading?: boolean;
  /** What it means, for a reader, when the words alone do not say it: "3 unread". It is said in place of them. */
  label?: string;
  ref?: Ref<HTMLSpanElement>;
};`,
  example: `function ChatTab({ unread }: { unread: number }) {
  return (
    <span style={{ position: 'relative' }}>
      Chat
      <Badge on count={unread} label={unread + ' unread'} />
    </span>
  );
}`,
  contract: [
    'A badge says; it never acts: no press, no focus, no hover of its own. Something pressable that looks like a badge is a Button or a chip.',
    'The word is in the middle of its pill: equal padding both sides; a dot or a count never takes room at one side of a word.',
    'A count over max says max+; wherever less than the whole count is drawn (99+, 133k, a dot) a reader is given the whole of it, or `label`. A count of 0 draws nothing.',
    'on places it out of the flow at its parent’s top end: the parent’s size and the place of its word do not change when the badge appears or its count grows. Hung so, it lets every press through to what it marks.',
    'Colour is rationed: neutral for words and counts, the key colour for keyed in time, a kind’s hue for “of this kind”, a status colour for a status; never the accent (it says chosen) and never a colour for decoration.',
    'Never: a badge as the only sign of something (its label or the thing’s own name says it too); a line along an edge; a size prop.',
  ],
  states: [
    { state: 'rest', shows: 'The pill in its tone, the word or count centred; or the dot.' },
    { state: 'keyed', shows: 'tone key: the key soft fill with the key colour (a tab whose view holds keys).' },
    { state: 'error', shows: 'tone danger: the danger soft ground with the danger colour (“Failed”).' },
    { state: 'loading', shows: 'A count not yet known: a well of the pill’s least size, breathing slowly (Skeleton), hidden from readers; hung with on, the anchor does not change when the count arrives.' },
  ],
  keys: [
    { keys: '—', does: 'None: a badge is not interactive.' },
  ],
  pointer: [
    'None of its own: presses go to what it marks.',
  ],
  touch: [
    'The same component at 22 px with 13 px words; a dot 8 px; it is never a target.',
  ],
  a11y: {
    role: 'None of its own (a span); its words are read with what it marks. `label` is visually hidden words said in place of its own, which are then hidden from readers.',
    name: 'Its words, or `label`.',
    says: '“Chat, 3 unread”: the anchor’s name, then the badge’s label; a dot says its label, or its count; one with neither is hidden from readers.',
    notes: [
      'A count that changes while seen is said by the consumer’s live region, not by the badge (a badge that spoke on every change would interrupt).',
    ],
  },
  tokens: [
    '--pu-fill-2',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-key',
    '--pu-key-soft',
    '--pu-kind',
    '--pu-kind-tint',
    '--pu-info',
    '--pu-info-soft',
    '--pu-success',
    '--pu-success-soft',
    '--pu-warning',
    '--pu-warning-soft',
    '--pu-danger',
    '--pu-danger-soft',
    '--pu-radius-round',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-badge-h',
    '--pu-badge-pad',
    '--pu-badge-dot',
    '--pu-badge-over',
    '--pu-badge-on-h',
    '--pu-badge-type',
    '--pu-badge-count',
    '--pu-badge-fill',
    '--pu-badge-ink',
    '--pu-badge-ground',
  ],
  doDont: [
    { do: 'Hang a count off a tab or an icon with on.', dont: 'Put the count in the word’s flow so the word slides off the middle.' },
    { do: 'Keep status tones for status.', dont: 'Colour a badge to make it noticed.' },
  ],
  size: 1313,
};
