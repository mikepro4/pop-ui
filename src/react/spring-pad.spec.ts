import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'SpringPad',
  family: 'time',
  release: '0.4',
  entry: '/draft',
  exports: [
    'SpringPad',
    'SpringPadProps',
    'feltOf',
    'springByFeel',
    'springFacts',
    'SpringFacts',
  ],
  purpose: 'A spring set by the two things a person means: how long it feels and how much it bounces. When it settles is worked out and shown, and the spring is stored in the time model’s one spelling, spring(settles, bounce), so nothing a piece holds changes. Between keys closer than it settles, it says it is squeezed and offers to settle on the key.',
  anatomy: [
    { part: 'Graph', measure: 'As wide as its place, 320 × 150 by default (the ratio kept, never taller than 300 px or 60% of the window), 14 px of room inside; the lines of 0 and 1 (1 px, the ink at 12%, the 1 dashed); the curve 1.75 px in ink 1, read every 1.5 px; a 7 px dot running along it (a true circle, the key colour)' },
    { part: 'Feels mark', measure: 'An upright 1 px line in the accent at the felt length, “feels” in 10 px ink 2 beside its top' },
    { part: 'Settles mark', measure: 'An upright 1 px line in the key colour at the settling time (or at the key when squeezed), “settles” or “the key” in 10 px ink 2 beside its foot' },
    { part: 'Controls', measure: 'Two ValueRows as tracks: Feels from 0.1 to 2 s (further where the spring given is already past it), step 0.01; Bounce from 0 to 0.9, step 0.01' },
    { part: 'Read-out', measure: 'One line of 11 px tabular in ink 3: Feels 0.36 s · Settles 0.60 s · Past 4.6% · the stored spelling in the mono face, with a button that copies it' },
    { part: 'Squeezed', measure: 'With a span shorter than it settles: the Settles mark stands at the key, and under the read-out a quiet Button (24 px), Settle on the key, whose tooltip says why', note: 'With a span its line keeps its room whether or not the button is there' },
    { part: 'Touch', measure: 'Two Dials (Feels, Bounce) under the graph; the read-out a 13 px line under them' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease, Spring: see Time model.
// Commit: see useValue.

export function SpringPad(props: SpringPadProps): JSX.Element;

export type SpringPadProps = {
  /** A spring(settles, bounce). Any other easing is shown as a spring that lands where it does, and stays what it is
   *  until something is changed; that first change commits a spring. */
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** The seconds between the keys it arrives at: the picture ends at the key, and a spring that settles later is
   *  squeezed to land on it. */
  span?: number;
  /** Its accessible name, and its commits' label. Default "Spring". */
  label?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** How long a spring feels, in seconds. */
export function feltOf(spring: Spring): number;

/** The spring that feels \`felt\` seconds with this bounce: its settling time worked out, held to 0.05 to 10 s, four decimals. */
export function springByFeel(felt: number, bounce: number): Spring;

/**
 * What a spring of this bounce does on its way: \`past\`, how far beyond its place it goes (a share of the move);
 * \`peakAt\`, when it is farthest (a share of its settling time); \`within2\`, from when on it stays within 2% of its
 * place (a share of its settling time); and \`feltShare\`. Read from the very shape the model plays, so what a pad says
 * of a spring is what it draws. A spring that never goes past its place is farthest at its end: past 0 at 1.
 */
export function springFacts(bounce: number): SpringFacts;

/** What a spring does on its way to its place, each as a share: see springFacts. */
export type SpringFacts = {
  past: number;
  peakAt: number;
  within2: number;
  feltShare: number;
};`,
  example: `function Bounce({ span }: { span: number }) {
  const [ease, setEase] = useState<Ease>('spring(0.6, 0.3)');
  const history = useHistory();
  return (
    <SpringPad ease={ease} span={span} onInput={setEase} onCancel={setEase}
      onCommit={(c) => { setEase(c.value); history.record(c, setEase); }} />
  );
}`,
  contract: [
    'The spring is the time model’s: damping ratio ζ = 1 − bounce; in time measured in its settling durations, u is the least root of e^(−u) × min(1 + u, 1 ÷ √(1 − ζ²)) = 0.001 (found by halving, 60 rounds); the free spring is 1 − e^(−uq)(cos(ω q) + (u ÷ ω) sin(ω q)) with ω = (u ÷ ζ)√(1 − ζ²), and 1 − e^(−uq)(1 + uq) when ζ is 1; the thousandth it lacks at q = 1 is carried in as q², so it is exactly 1 at its settling time.',
    'Feels is how long the spring seems to take: felt = settles × 2πζ ÷ u. A person sets Feels and Bounce; the stored spelling is spring(settles, bounce) with settles = felt ÷ (2πζ ÷ u), held to 0.05 to 10 s and written to four decimals by spellSpring, so a felt length set comes back within 0.0001 s times the felt share.',
    'Each control is one gesture: a drag of Feels or Bounce gives onInput each frame and one onCommit on release (gesture "drag:n", labelled by `label`, default “Spring”); a step by the keys and a number set on a Dial are one commit each; Esc cancels with onCancel(from).',
    'With span: the graph ends at the key; a spring that settles later than span is squeezed (the time model reads it squeezed: p × span ÷ the smaller of settles and span), shown by the Settles mark at the key and said in Settle on the key’s tooltip and description, and Settle on the key commits spring(span, bounce), keeping the bounce, the felt length following.',
    'A spelling that is not a spring is shown as a spring with no bounce, one that settles on the key when there is a span and feels 0.36 s when there is none, with “Not a spring. A change makes it one.” in place of the read-out; the first change commits a spring, labelled “Changed to a spring”.',
    'A drag of the picture sets both at once: sideways the felt length, a tenth for each 6 px, up and down the bounce, 0.1 for each 8 px; ⌥ is ten times finer, and ⇧ holds each to whole tenths.',
    'The dot runs by the Web Animations API, outside React; it stands at the end under reduced motion, during a gesture, while disabled and while out of view.',
    'Never: a bounce below 0 or above 0.9; a settling time outside 0.05 to 10 s; a stored spelling that changes when nothing was changed.',
  ],
  states: [
    { state: 'rest', shows: 'The curve with its dot running, the Feels mark in the accent and the Settles mark in the key colour, the read-out.' },
    { state: 'hover', shows: 'A control’s track one step of fill; the stored spelling’s copy button shows (under a finger it always does).' },
    { state: 'pressed', shows: 'A track gives to 0.97 in 90 ms at a desk.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the focused control.' },
    { state: 'dragging', shows: 'The curve, the marks and the read-out follow at once; the dot stops at the end while dragged.' },
    { state: 'disabled', shows: 'The picture and its line at 40%, the controls as they are when off, no gesture; the reason in words under them, and as the description.' },
    { state: 'error', shows: 'Squeezed: the Settles mark stands at the key and Settle on the key is shown, its tooltip saying why; no warning line.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'On a control: a step more or less (⇧ ten, ⌥ a tenth), one commit per press, a held key one commit on key up.' },
    { keys: '← →', does: 'On a control: a step down or up, as ↑ ↓.' },
    { keys: 'PgUp PgDn', does: 'On a control: ten steps up or down.' },
    { keys: 'Home', does: 'On a control: its least.' },
    { keys: 'End', does: 'On a control: its most.' },
    { keys: '↵', does: 'In a Dial’s number, under a finger: keep what was typed.' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: cancel it.' },
    { keys: '⌃ ⌘ C', does: 'Copy the easing (its stored spelling).' },
    { keys: '⌃ ⌘ V', does: 'Paste an easing, one commit.' },
    { keys: '⇧ F10', does: 'The easing’s menu.' },
  ],
  pointer: [
    'Drag the picture: right it feels longer, left shorter, up bouncier, down calmer.',
    'Drag a control’s track: Feels or Bounce; the curve follows.',
    'Double-click a control’s name or its track: back to its reset value (Feels 0.36 s, Bounce 0.3), one commit.',
    'Right click: Copy easing, Paste easing, Copy as CSS, a separator, Linear, Hold. On a control: the value’s own menu.',
  ],
  touch: [
    'Two Dials and the picture: Feels and Bounce on Dials under the graph (each committing at rest, as the Dial does), the read-out in 13 px under them.',
    'A finger’s drag on the picture begins sideways; up or down it scrolls the page.',
    'Settle on the key is a 44 px button. A long press opens the easing’s menu.',
  ],
  a11y: {
    role: 'A group named by `label`, holding two sliders (Feels, Bounce), the copy button, and Settle on the key when squeezed; the graph is an image named by what the spring is.',
    name: '“Spring: feels 0.36 seconds, bounce 0.3” for the graph; the sliders messages.motion.feels and messages.motion.bounce.',
    says: 'After each commit: “Spring, feels 0.36 seconds, settles 0.60 seconds, bounce 0.3”; when squeezed, also “Squeezed to land on the key: it settles in 0.60 s, the key is at 0.40 s”.',
    notes: [
      'Reduced motion: the dot does not run.',
    ],
  },
  tokens: [
    '--pu-accent',
    '--pu-key',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type-sm',
    '--pu-font-mono',
    '--pu-focus-ring',
    '--pu-springpad-graph',
    '--pu-springpad-ends',
    '--pu-springpad-dot',
    '--pu-springpad-graph-most',
  ],
  doDont: [
    { do: 'Let people set how long a spring feels, and show when it settles.', dont: 'Ask for the settling time: bounce 0 is 98% there at 63% of it, so 0.4 s typed looks like 0.25 s.' },
    { do: 'Store spring(settles, bounce), the model’s one spelling.', dont: 'Store the felt length: the time model reads the settling time.' },
  ],
  size: 59392,
};
