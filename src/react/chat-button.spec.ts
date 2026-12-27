import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ChatButton',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'ChatButton',
    'ChatButtonState',
    'ChatButtonProps',
  ],
  purpose: 'The round button that opens the chat where there is no editor: a true circle, idle, working (a whole ring inside its own box) or unread (a small accent dot).',
  anatomy: [
    { part: 'Button', measure: '40 px true circle (border-radius 50% with corner-shape round); a ground of its own, 12% of ink 1 over the raised ground, seen against the panel it stands on; lifted by a shadow alone, no ring of light round it', note: 'Comfortable 48 px, touch 56 px' },
    { part: 'Icon', measure: 'A chat icon, or the consumer’s `icon`, at 16 px (comfortable 20, touch 24) in ink 1, centred' },
    { part: 'Working ring', measure: 'Inset 4 px, 1.5 px thick, the Spinner in the accent (its track whole at 25%, its light turning in --pu-duration-spin); concentric with the button, inside its box' },
    { part: 'Unread dot', measure: '9 px true circle in the accent at the button’s top end, 2 px in from the edges of its box (3 px at 48, 4 px at 56), cut out from the button by a 2 px gap of the button’s own ground' },
  ],
  api: `import type { JSX, Ref } from 'react';
// IconLike: see Menu.

export function ChatButton({ state, onPress, label, keys, more, icon, ref }: ChatButtonProps): JSX.Element;

export type ChatButtonState = 'idle' | 'working' | 'unread';

export type ChatButtonProps = {
  /** At rest, while an answer is being made, or while one waits to be read. Default idle. */
  state?: ChatButtonState;
  /** By a press, ↵ or Space. */
  onPress?(): void;
  /** Its name, and its tooltip's first words. Default "Open the chat". */
  label?: string;
  /** The key its tooltip shows, which is for the page to answer. Default ⌘ J; false for none. */
  keys?: string | false;
  /** One sentence in the tooltip, and its description: that it can be dragged, where the page lets it be. */
  more?: string;
  icon?: IconLike;
  ref?: Ref<HTMLButtonElement>;
};`,
  contract: [
    'A true circle: border-radius 50% with corner-shape round (POP UI’s corners are superellipses, so 50% alone would draw a squircle).',
    'Working is a whole ring inside the button’s own box, concentric and even all round; never an arc orbiting outside it.',
    'No hairline of light round the button: depth comes from its shadow alone.',
    'A press calls onPress, once for a double press or a key held down; the Chat folded to a button uses it to open. Where it stands is for whoever draws it.',
    '`more` is one sentence for what its name does not say, as an IconButton’s: that it can be dragged, where the page lets it be. It moves nothing by itself.',
    'Its size never changes between states; the dot hangs inside its box, out of the flow.',
    'Never: a badge with a count that pushes the icon off its centre; a pulse that grows past its box.',
  ],
  states: [
    { state: 'rest', shows: 'The circle with its icon.' },
    { state: 'hover', shows: 'One step lighter ground in 140 ms; the tooltip with its label, its key and `more` after 350 ms.' },
    { state: 'pressed', shows: 'Gives to 0.94 in 90 ms (not under a finger).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the circle (concentric).' },
    { state: 'working', shows: 'The whole ring turning inside it; its name and its tooltip end in “working”.' },
    { state: 'unread', shows: 'The 9 px accent dot at its top end, inside its box; its name and its tooltip end in “new answer”.' },
  ],
  keys: [
    { keys: '↵', does: 'Press it.' },
    { keys: 'Space', does: 'Press it.' },
    { keys: '⌘ J', does: 'Not its own: the Chat binds it, or the page; the tooltip shows it (`keys`, false for none).' },
  ],
  pointer: [
    'Press: onPress. Rest: its tooltip, with `more` under its name.',
    'It has no menu of its own: a right click is for what it stands in.',
  ],
  touch: [
    'The same button at 56 px. A Chat stands it 16 px from the screen’s foot and side, over the home strip.',
  ],
  a11y: {
    role: 'button (the APG Button pattern).',
    name: '`label`, default messages.chat.open; unread adds “, new answer”; working “, working”.',
    says: '“Open the chat, new answer, button, ⌘ J.” `more` is its description, read after it, with or without the tooltip.',
    notes: [
      'The ring and the dot are decoration; the name says the state.',
      'Reduced motion: the ring’s light turns slower (1,600 ms), as the Spinner’s.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-ink-1',
    '--pu-accent',
    '--pu-radius-round',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-focus-ring',
    '--pu-icon-lg',
    '--pu-z-sticky',
    '--pu-chatbutton-size',
    '--pu-chatbutton-shadow',
    '--pu-chatbutton-ring-inset',
    '--pu-duration-spin',
    '--pu-chatbutton-dot',
    '--pu-chatbutton-ground',
    '--pu-chatbutton-dot-in',
  ],
  doDont: [
    { do: 'Keep the working ring inside the circle, whole and even.', dont: 'Draw an arc that orbits outside the button.' },
    { do: 'Give it depth by its shadow.', dont: 'Draw a white hairline round it.' },
  ],
  size: 10214,
};
