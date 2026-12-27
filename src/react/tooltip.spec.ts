import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Tooltip',
  family: 'overlays',
  release: '0.1',
  entry: '/react',
  exports: [
    'Tooltip',
    'TooltipProps',
    'TIP_CLEARS',
  ],
  purpose: 'A control’s name, its key and, when wanted, one sentence of what it does, shown after the pointer rests 350 ms (at once on keyboard focus), on any side. An IconButton draws its own.',
  anatomy: [
    { part: 'Box', measure: '4 px top and bottom, 7 px sides; radius 6; the raised ground; the floating shadow; at most 240 px wide (the window less 16)', note: '8 px from its control; flips to the other side when it does not fit' },
    { part: 'Name', measure: '11 px weight 500 in ink 1' },
    { part: 'Keys', measure: 'Tiles 15 px tall (comfortable 18), at least as wide, 3 px sides, radius 4 (comfortable 6), on fill 3, 10 px weight 500 in ink 2 (comfortable 11), 2 px apart; 6 px after the name. A key with no form on this platform is not written' },
    { part: 'Sentence', measure: '11 px weight 400 in ink 2, leading 1.4, at most 200 px wide; 3 px under the name' },
    { part: 'Motion', measure: 'In 140 ms, rising 4 px from its side; out at once' },
  ],
  api: `import type { JSX, ReactElement } from 'react';
// Align, Side: see Menu.

export function Tooltip(props: TooltipProps): JSX.Element;

export type TooltipProps = {
  /** The control's name: one or two words. */
  label: string;
  /** As the key table writes them: "⇧ ⌘ Z". Shown as the platform writes them. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  /**
   * One sentence of what it does. Or lines under the name, each with its keys if it has them: what a part says about
   * itself in several lines (a row's name: "Add a keyframe" with K, then its sentence, then why it is disabled).
   */
  more?: string | readonly TooltipLine[];
  /** A side, or the start or end of the line as the control's direction reads it (start is the left in a left-to-right
   *  page, the right in a right-to-left one). Default top. */
  side?: Side | 'start' | 'end';
  align?: Align;
  /**
   * Where it goes when the side asked for has no room, in place of the side facing it: for a control whose facing side
   * holds something it must not cover (a row's name: below it, rather than over the row's own control).
   */
  fallback?: Side;
  /** The rest before it shows, in ms. Default 350. */
  delay?: number;
  /** label: it repeats the control's own name (an icon button), so it is not read twice. description (the default):
   *  joined to the control by aria-describedby while it shows. */
  kind?: 'label' | 'description';
  disabled?: boolean;
  /** Shown whatever the pointer does (an icon button's name after a long press), or never when false. */
  open?: boolean;
  /** The one element it belongs to; it must take a ref and pass its props on. */
  children: ReactElement;
};

/** Written on a bar not much taller than its controls (a toast): a tooltip over or under one of them clears the whole bar,
 *  and does not end on its edge. */
export const TIP_CLEARS = "data-pu-tip-clears";

// Not exported: what the types above are made of.

/** A line under a tooltip's name: words, or words with the keys that do them. */
type TooltipLine = string | {
  words: string;
  keys?: string;
  otherKeys?: string;
};`,
  contract: [
    'It opens after the pointer rests `delay` ms on its control (350 by default), at once on focus by the keyboard, and never on a touch. A text that is pressed to be typed in shows none, and neither does one that is given the focus again as ↵ or Esc ends a typing in it: nobody came to it by a key.',
    'Moving from one control to the next while a tooltip shows, or within 400 ms of one closing, opens the next at once: no second wait along a row of icons.',
    'It closes at once when the pointer leaves, on a press, as soon as something is typed in its control, on Esc, when a scroll moves its control, and when the window changes size. A control that is moved by anything else (what is drawn before it, the application) takes it along.',
    'What is wrong with a control, or why it is off, which the parts say by a tooltip themselves, is said for as long as the control has the focus, typed in too.',
    'Sent away by Esc, or by typing, it stays away until its control is left and come back to. What comes under a pointer that has not moved since its press was not pointed at, and shows none.',
    'It takes no press: it lets the pointer through to whatever is under it.',
    '`TIP_CLEARS` is the name of an attribute, and no measure. Over or under a control in a bar that carries it (a toast does) the tooltip stands 8 px from the bar, and not from the control.',
    'kind="label": aria-hidden (the control’s own name is the same words); kind="description": joined to the control by aria-describedby while it shows.',
    'It wraps its one child, which must take a ref and pass its props on: it gives it a ref and, for kind="description", aria-describedby while it shows. It hears the control through listeners on the control itself, replaces no handler of the child, and draws no element round it.',
    '`open` shows it whatever the pointer does, and Esc then leaves it be; open={false} keeps it away.',
    'Its key tiles are written by the same small formatter KeyHint uses.',
    'Never: opens for a finger by itself. What a person on a phone must know stands elsewhere too.',
  ],
  states: [
    { state: 'rest', shows: 'Closed.' },
    { state: 'hover', shows: 'After 350 ms of rest: open, beside its control on the side asked for or the one that fits.' },
    { state: 'focus', shows: 'Keyboard focus: open at once.' },
    { state: 'disabled', shows: 'Never opens.' },
  ],
  keys: [
    { keys: 'Esc', does: 'Close it, and nothing else; in a dialog’s head, or on a tile being tried on in a popover, the same Esc closes that too.' },
  ],
  pointer: [
    'Rest 350 ms: open; leave: close at once; press: close.',
  ],
  touch: [
    'None by itself: a finger does not rest. An IconButton shows its name over it on a long press, unless it has a menu, which opens in its place.',
    'The sentence (`more`) is not shown to a finger: say what must be known on the page too. An IconButton gives its own `more` as its description at all times.',
  ],
  a11y: {
    role: 'tooltip (the APG Tooltip pattern).',
    name: 'Its text.',
    says: 'kind label: nothing more than the control’s own name; kind description: its words as the control’s description, while it shows.',
    notes: [
      'Shown on keyboard focus, so a keyboard user sees what a pointer user sees.',
      'It stays while the pointer is over its control and goes with Esc.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-sm',
    '--pu-type-sm',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-tooltip-delay',
    '--pu-duration-fast',
    '--pu-ease-out',
    '--pu-z-tooltip',
    '--pu-tooltip-radius',
  ],
  doDont: [
    { do: 'Give every icon button a tooltip with its name and its key.', dont: 'Leave an icon to explain itself.' },
    { do: 'Open beside a panel toward the picture (to the side asked for).', dont: 'Cover the next control in a row with a tooltip that opens above it.' },
  ],
  size: 7539,
};
