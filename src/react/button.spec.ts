import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Button',
  family: 'values',
  release: '0.1',
  entry: '/react',
  exports: [
    'Button',
    'ButtonTone',
    'ButtonProps',
  ],
  purpose: 'A press with a word: plain for most actions, chosen (the accent) for the one thing to do next, quiet where many sit together, dangerous for what cannot be taken back. Its word stands in the middle; loading keeps its width; its height comes from the scope and the place, never a size prop.',
  anatomy: [
    { part: 'Button', measure: '--pu-button-h tall: 24 px in the compact scope (a bar may set its own), 32 comfortable, 44 under touch; at least as wide as it is tall', note: 'A place that wants another height sets --pu-button-h; nothing passes a size' },
    { part: 'Padding', measure: '10 px each side in compact, 16 comfortable, 16 touch: equal, so the word stands in the middle' },
    { part: 'Word', measure: 'The label role: 12 px weight 500 (13 comfortable, 15 touch), one line, never wrapped' },
    { part: 'Icon', measure: 'Before the word, 12 px in compact (the icon’s small size), 6 px from it; an icon after the word (a chevron for a menu) 2 px nearer the edge', note: 'The icon and the word are centred together' },
    { part: 'Corners', measure: '--pu-radius-control as a superellipse: 7 px in compact; a full pill at comfortable heights' },
    { part: 'Tones', measure: 'plain: fill 2 (7%), hover fill 3; chosen: --pu-accent-fill with white words and icon, hover --pu-accent-fill-hover; quiet: no fill until hover, then fill 2; danger: the danger soft ground with the danger ink' },
    { part: 'Loading', measure: 'The word and icon at 0 opacity, a whole-circle spinner of the icon’s size (12 px in compact) in the middle; the width held' },
  ],
  api: `import type { ButtonHTMLAttributes, JSX, ReactNode, Ref } from 'react';
// IconLike: see Menu.
// RenderProp: see Value.

export function Button(props: ButtonProps): JSX.Element;

export type ButtonTone = 'plain' | 'chosen' | 'quiet' | 'danger';

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'disabled'> & {
  /** The word: one or two words, sentence case. */
  children: ReactNode;
  /** Default plain. One chosen button on a surface at most. */
  tone?: ButtonTone;
  icon?: IconLike;
  /** After the word: a chevron on a button that opens a menu. */
  iconEnd?: IconLike;
  /** Its key and one sentence, shown in its tooltip after 350 ms. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  more?: string;
  /** A toggle: aria-pressed, the chosen fill while on. */
  pressed?: boolean;
  /** Keeps its width, takes no press, stays focusable, says it is busy. */
  loading?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason in its tooltip). */
  disabled?: boolean | string;
  /** As wide as its container. */
  wide?: boolean;
  /** Another element drawn as the button: render={<a href="/projects" />}. */
  render?: RenderProp<{
    tone: ButtonTone;
    loading: boolean;
    disabled: boolean;
  }>;
  ref?: Ref<HTMLButtonElement>;
};`,
  example: `function Share({ send }: { send: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <Button tone="quiet" onClick={() => window.history.back()}>Cancel</Button>
      <Button tone="chosen" loading={busy} keys="⌘ ↵" onClick={async () => { setBusy(true); await send(); setBusy(false); }}>Share</Button>
      <Button render={<a href="/projects" />}>All projects</Button>
    </div>
  );
}`,
  contract: [
    'A press runs onClick once; a press that slides off the button before release runs nothing (the browser’s click rule).',
    'Loading: the width and colours are held, the word gives way to a whole-circle spinner inside the button, the press does nothing, the button stays focusable and says aria-busy.',
    'disabled={true}: natively disabled. disabled="a reason": focusable, aria-disabled, no press, the reason in its tooltip and its description (no information lives only in a tooltip: the reason is the description too).',
    'pressed makes it a toggle (aria-pressed) whose on state is the chosen fill; its word does not change (a word that changes with the state belongs on an IconButton’s tooltip or in a Segmented).',
    'Its height is --pu-button-h from the scope; a place that wants another sets the token. Nothing moves when its state changes.',
    'render draws another element (a link) with the button’s look and states; the element keeps its own semantics. A link has no native disabled: it is aria-disabled and its click is stopped.',
    'It has no menu of its own: a right click is for what is round it.',
    'Never: a size prop; a word on two lines; a dot or a count that pushes the word off the middle (they hang off the word, out of the flow); two chosen buttons side by side.',
  ],
  states: [
    { state: 'rest', shows: 'Its tone’s fill and ink.' },
    { state: 'hover', shows: 'One step of fill in 140 ms (quiet gains a fill).' },
    { state: 'pressed', shows: 'Gives to 0.97 in 90 ms and takes the pressed fill; a toggle that is on keeps the chosen fill.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside its edge (from the keyboard only).' },
    { state: 'disabled', shows: 'The whole button at 40%, no hover; the reason in the tooltip when given.' },
    { state: 'loading', shows: 'The whole-circle spinner in the middle, the width held, the cursor progress.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it.' },
    { keys: 'Space', does: 'Press it (a focused button keeps its own key; the application’s Play gives way).' },
  ],
  pointer: [
    'Press: onClick. Rest 350 ms: its tooltip, when it has keys or a sentence or a reason (at once when the keyboard comes to it).',
    'Right click: the menu of what is round it, or the browser’s.',
  ],
  touch: [
    'The same component at 44 px, with 15 px words. Keep 8 px between it and any other target.',
    'No tooltip shows under a finger: write a reason that must be seen beside the button.',
  ],
  a11y: {
    role: 'button (the APG Button pattern); a toggle with aria-pressed; a link drawn as one keeps role link.',
    name: 'Its words.',
    says: 'Its words; while loading, “Loading” after them (messages.loading) and aria-busy. The reason and the sentence (`more`) are its description, and `keys` its aria-keyshortcuts.',
    notes: [
      'Reduced motion: no press scale; the spinner turns slower (the foundations).',
      'Forced colours: ButtonText on ButtonFace with an edge, a toggle that is on and the focus ring in Highlight.',
    ],
  },
  tokens: [
    '--pu-control-sm',
    '--pu-control-md',
    '--pu-target',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-fill-2',
    '--pu-fill-3',
    '--pu-press',
    '--pu-fill-chosen',
    '--pu-accent',
    '--pu-on-accent',
    '--pu-danger',
    '--pu-danger-soft',
    '--pu-ink-1',
    '--pu-ink-off',
    '--pu-focus-ring',
    '--pu-weight-label',
    '--pu-type',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-ease-colour',
    '--pu-button-h',
    '--pu-button-pad',
    '--pu-button-gap',
  ],
  doDont: [
    { do: 'Use one chosen button for the thing to do next.', dont: 'Make every button chosen, or put two side by side.' },
    { do: 'Keep the word in the middle, the padding equal.', dont: 'Keep room at one side for a count or a dot.' },
    { do: 'Put a destructive button behind a divider, apart from frequent ones.', dont: 'Set Delete beside Save with nothing between.' },
  ],
  size: 7712,
};
