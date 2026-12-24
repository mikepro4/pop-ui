import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'AnswererChip',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'AnswererChip',
    'AnswererState',
    'AnswererChipProps',
  ],
  purpose: 'Who answers, by name, with its state in a word when it is not simply ready (connecting, not connected, update needed, offline) and a dot or a whole ring that says it at a glance. A press opens the consumer’s sheet about it.',
  anatomy: [
    { part: 'Chip', measure: '24 px tall (comfortable 32, touch 44), a full pill, 7 px before the sign and 8 px at the end, the well; as wide as its words, and never wider than its place', note: 'One line; where there is no room what follows the name is cut first, then the name' },
    { part: 'Dot', measure: 'connected: a 6 px true circle in the success colour; working: a whole 9 px ring, 1.5 px thick, inside its box: the Spinner in the accent (its track whole, its light turning in --pu-duration-spin); connecting: 6 px in the warning colour breathing; not connected and offline: a 6 px hollow ring of ink 3, 1.5 px thick; update needed: 6 px in the warning colour' },
    { part: 'Words', measure: 'The name at 11 px weight 500 in ink 2 (ink 1 when not connected or in need of an update), then a middle dot and the detail or the state word', note: 'A chevron of 12 px in ink 3 when it opens a sheet' },
    { part: 'Sheet', measure: 'A Popover above the chip (`side`), titled messages.chat.whoAnswers, holding the consumer’s `sheet`' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Side: see Menu.

export function AnswererChip(props: AnswererChipProps): JSX.Element;

export type AnswererState = 'connected' | 'working' | 'connecting' | 'not-connected' | 'update' | 'offline';

export type AnswererChipProps = {
  /** Who answers, by name: "Ada". */
  name: string;
  state: AnswererState;
  /** After the name while it is connected or working; in every other state the word for the state stands there. */
  detail?: string;
  /** One sentence for its tooltip. */
  more?: string;
  /** What a press opens: yours, about whoever answers. Left out, the chip takes no press. */
  sheet?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  /** On which side the sheet and the tooltip stand. Default top. */
  side?: Side;
  ref?: Ref<HTMLElement>;
};`,
  example: `function WhoAnswers({ state }: { state: AnswererState }) {
  return (
    <AnswererChip name="Ada" detail="Large model" state={state}
      sheet={<p>Answers on this computer. Change the model here.</p>} />
  );
}`,
  contract: [
    'The chip always names who answers (`name`); the detail or the state word follows it and is cut first.',
    'Each state has one dot and one word (messages.chat.answerer): connected and working show the detail instead of a word; the others show their word (“Connecting…”, “Not connected”, “Update needed”, “Offline”).',
    'The working ring is a whole circle of even thickness inside its own box, concentric with it, never an arc outside it.',
    'A press opens `sheet` in a Popover (controlled by open, or uncontrolled), and another closes it; with no sheet the chip is not a button but a status (role status, no press).',
    'A change of state is said once, politely (“Ada, not connected”). Work that ends is not announced, nor is work that starts again within 3 seconds.',
    'Never: connects, signs in or picks a model itself; changes its width with its state beyond the words’ own (the dot’s box is the same 9 px in every state, so the name never moves).',
  ],
  states: [
    { state: 'rest', shows: 'The well, the dot, the name and the detail or word.' },
    { state: 'hover', shows: 'With a sheet, the well’s hover and ink 1 in 140 ms; with or without, the tooltip “Ada · Connected” and its sentence after 350 ms.' },
    { state: 'pressed', shows: 'With a sheet, gives to 0.97 (not under a finger); open, it keeps the hover fill (aria-expanded).' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside the pill.' },
    { state: 'connected', shows: 'A green dot, the name and the detail.' },
    { state: 'working', shows: 'The whole ring turning inside its box, the name and the detail.' },
    { state: 'connecting', shows: 'An amber dot breathing, “Ada · Connecting…”.' },
    { state: 'not-connected', shows: 'A hollow ring, “Ada · Not connected” in ink 1.' },
    { state: 'update', shows: 'An amber dot, “Ada · Update needed” in ink 1.' },
    { state: 'offline', shows: 'A hollow ring, “Ada · Offline”.' },
  ],
  keys: [
    { keys: '↵', does: 'Open its sheet, or close it.' },
    { keys: 'Space', does: 'The same.' },
    { keys: 'Esc', does: 'Close the sheet and return focus to the chip.' },
  ],
  pointer: [
    'Press: the sheet. Rest: the tooltip with the state and its sentence.',
    'It has no menu of its own: a right click is for what it stands in.',
  ],
  touch: [
    'The same chip at 44 px; its sheet is a Sheet fitted to its content.',
  ],
  a11y: {
    role: 'button with aria-haspopup="dialog" and aria-expanded when it has a sheet; role status otherwise.',
    name: '“Ada, Large model: Connected” (the name, the detail while it is connected or working, the state word); `more` is its description.',
    says: 'A change of state once, politely: “Ada, update needed”.',
    notes: [
      'The dot is decoration: the state is in the name.',
      'Reduced motion: the ring and the breathing stand still.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-success',
    '--pu-warning',
    '--pu-accent',
    '--pu-radius-round',
    '--pu-corner-shape',
    '--pu-control-sm',
    '--pu-type-sm',
    '--pu-weight-label',
    '--pu-duration-fast',
    '--pu-duration-pulse',
    '--pu-answerer-dot',
    '--pu-answerer-ring',
    '--pu-duration-spin',
  ],
  doDont: [
    { do: 'Name who answers.', dont: 'Say “agent”, or show only the model.' },
    { do: 'Say the state in a word when something is to do.', dont: 'Leave a dot alone to explain that nothing answers.' },
  ],
  size: 33255,
};
