import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Sheet',
  family: 'shell',
  release: '0.1',
  entry: '/react',
  exports: [
    'Sheet',
    'Detent',
    'SheetProps',
    'SheetPage',
    'useSheetStack',
  ],
  purpose: 'The phone’s surface: a sheet from the foot of the screen with a grabber and resting heights (peek, half, full, or its content’s own), pulled down to close, with a stack of pages to drill into. Modal or not. It is what a panel, a menu and a popover become under the touch scope.',
  anatomy: [
    { part: 'Sheet', measure: 'Full width, and 560 px in the middle of a window of 640 px or more; top corners 20 px under touch; the sheet ground (#141416 in the dark theme) with its shadow (dark: a 1 px ring of the line, and 0 −16px 40px of black at 45%)' },
    { part: 'Grabber', measure: 'A bar of 36 × 5 px, a true pill, in the ink at 28%, on 96 × 16 px of its own in the middle of a strip of 16 px, all of which drags the sheet', note: 'Under a finger pressed over 44 px from the sheet’s edge, down over the title; with no head, or at peek, over 24 px, down to what the sheet holds, and at full with no head over its own 16 px, since the body scrolls there. A button of your own in the title loses its presses in those middle 96 px under a finger' },
    { part: 'Head', measure: '44 px: back (44) · the title 17 px weight 600 centred · Done (at least 44, 15 px weight 600)', note: 'Hidden at peek; none without a title or a Back' },
    { part: 'Body', measure: '8 px under the head, 16 px in from the sides under touch; its foot above the home strip by the safe inset and 8 px', note: 'Scrolls only at full or fit' },
    { part: 'Detents', measure: 'peek: 120 px over the home strip; half: half of what lies under a top bar of 44 px; full: all of that but a 120 px strip of the picture (modal: all of the screen but 12 px); fit: the content’s own height. None is taller than full; `heights` sets the first three' },
    { part: 'Motion', measure: 'Opens and moves between detents in 240 ms on the out curve; closes in 160 ms; a page of the stack slides in 220 ms' },
    { part: 'Scrim', measure: 'Behind a modal sheet: black at 50% in the dark theme, the ink at 24% in the light; clear with scrim={false}' },
    { part: 'Side', measure: 'With `side`: a 340 px panel at the end side, below the bar, 8 px from the side and the foot, with no grabber; "auto" only in a window wider than tall and under 640 px tall' },
  ],
  api: `import type { JSX, ReactNode, Ref, RefObject } from 'react';

export const Sheet: ((props: SheetProps) => JSX.Element | null) & {
  Stack: (props: StackProps) => JSX.Element;
};

export type Detent = 'peek' | 'half' | 'full' | 'fit';

export type SheetProps = {
  /** Controlled: the detent is the state, closed included. */
  detent?: Detent | 'closed';
  defaultDetent?: Detent | 'closed';
  onDetent?(detent: Detent | 'closed'): void;
  /** The resting places it may take. Default peek, half, full. */
  detents?: readonly Detent[];
  /** Pulled down from its lowest detent, it closes. */
  closable?: boolean;
  heights?: Partial<Record<'peek' | 'half' | 'full', number>>;
  title?: ReactNode;
  /** Its accessible name when the title is not plain words. */
  label?: string;
  onBack?(): void;
  /** The head's last button; false for none. Default messages.done. */
  done?: string | false;
  onDone?(): void;
  /** Over everything, with a scrim: a dialog that holds focus. */
  modal?: boolean;
  /** false: a modal sheet leaves the page as bright as it is, to be looked at while something is chosen for it. A press beside
   *  the sheet still closes it. */
  scrim?: boolean;
  /** Turned, a panel at the side; 'auto' when the screen is wider than tall. */
  side?: boolean | 'auto';
  /** Its foot this far above the screen's foot (a tab bar's height). */
  bottom?: number;
  /** An element that gets --pu-sheet-under (the sheet's height) on every move, so a picture refits under the finger. */
  drive?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

export type SheetPage = {
  id: string;
  title: ReactNode;
  body: ReactNode;
};

/** The stack of the sheet a part sits in: push to drill in, pop to come back. */
export function useSheetStack(): StackApi;

// Not exported: what the types above are made of.

type StackProps = {
  root: SheetPage;
  done?: string | false;
  onDone?(): void;
};

type StackApi = {
  push(page: SheetPage): void;
  pop(): void;
  depth: number;
};`,
  contract: [
    'The detent is its state (closed included): controlled by detent and onDetent, uncontrolled by defaultDetent. onDetent is called for every change, also when a drag returns to the same detent.',
    'Dragged by the strip its grabber stands in or by its head; by its body too below full; at full or fit the body scrolls, and only a pull down from its top is the sheet’s. A field in it never starts a drag. 8 px of travel decide; past the ends it gives at a quarter of the travel.',
    'On release it goes to the detent nearest to where it would be 160 ms later at the release’s speed; closed counts as one of them, at 0, if closable. A tap on the grabber goes up one detent, and from the top back to half (or, without half, to the lowest); a tap beside it is nothing, so that one meant for Done never moves the sheet.',
    'The sheet moves by a CSS variable written on each move, outside React; `drive` writes --pu-sheet-under on the given element the same way, so the picture above refits under the finger.',
    'Modal: role dialog with aria-modal; focus moves into it (its first control, or the title) and is held there; everything else is inert (the layer stack); Esc and a press on its scrim close it, `closable` or not; closing returns focus to what opened it. A history step (or CloseWatcher where there is one) lets the system’s Back close the top sheet.',
    'Its heights come from the visual viewport and the safe insets: with the keyboard up it stands above it, keeps its detent, worked out again for the room left, and keeps the focused field in view.',
    'The head’s last button (Done) calls onDone; without that it closes a modal or closable sheet and lowers another to its lowest detent. `done={false}` leaves it out.',
    'Sheet.Stack, with useSheetStack inside it: push slides a page in from the end side, pop slides back, in 220 ms; Back stands in the head’s first place.',
    'Never: scrolls the page behind it (overscroll contained); starts a drag by a finger in the outer 16 px of the screen’s sides, where the system’s own swipes begin; listens to anything while it is closed.',
  ],
  states: [
    { state: 'rest', shows: 'At its detent; at peek the grabber and the top of its content, the head hidden.' },
    { state: 'pressed', shows: 'Done and back take the pressed fill (12%) at once.' },
    { state: 'focus', shows: 'Its controls show their rings; the sheet itself none.' },
    { state: 'dragging', shows: 'It follows the finger exactly, no transition; past an end it gives at a quarter.' },
  ],
  keys: [
    { keys: 'Esc', does: 'A modal or closable sheet: close it and return focus. Otherwise: down to its lowest detent, and from there the key is for what is under it.' },
    { keys: '⇥', does: 'Moves among its controls; held inside a modal sheet.' },
    { keys: '↑ →', does: 'With the grabber focused: up one detent.' },
    { keys: '↓ ←', does: 'With the grabber focused: down one detent, and from the lowest closed, when closable.' },
  ],
  pointer: [
    'A mouse drags its grabber and head as a finger does (a sheet at a desk, in a narrow window).',
    'A press on the scrim closes a modal sheet.',
    'Wheel scrolls its body at full or fit.',
  ],
  touch: [
    'It is the phone form.',
    'Pull down to lower it a detent, and to close it from the lowest when closable; a tap on the grabber raises it a detent.',
    'Its body scrolls by the browser (overscroll contained) only at full or fit; at the top of its list a pull down moves the sheet.',
    'Every target in its head 44 px; its content ends 8 px above the home strip.',
  ],
  a11y: {
    role: 'Modal: dialog (the APG Dialog pattern, aria-modal). Not modal: a region. The grabber is a slider.',
    name: '`label`, or its title.',
    says: 'Its name and role as focus moves into it, when modal. The grabber: “Resize the sheet”, a vertical slider whose value text is the detent (“peek”, “half”, “full”, “fitted”), stepped by the arrow keys.',
    notes: [
      'Focus held and returned (modal); the rest inert.',
      'Reduced motion: it jumps to each detent; pages do not slide.',
    ],
  },
  tokens: [
    '--pu-ground-sheet',
    '--pu-radius-3xl',
    '--pu-line',
    '--pu-shadow-float',
    '--pu-scrim',
    '--pu-sheet-peek',
    '--pu-sheet-grab',
    '--pu-target',
    '--pu-gap',
    '--pu-type-title',
    '--pu-type',
    '--pu-press',
    '--pu-duration-sheet',
    '--pu-duration-sheet-close',
    '--pu-duration-page',
    '--pu-ease-out',
    '--pu-safe-bottom',
    '--pu-z-modal',
    '--pu-sheet-h',
    '--pu-sheet-bottom',
    '--pu-sheet-dim',
    '--pu-sheet-under',
  ],
  doDont: [
    { do: 'Keep a strip of the picture above a full sheet (120 px): the picture never leaves.', dont: 'Cover the picture whole with a non-modal sheet.' },
    { do: 'Give it a title: it is its name, and the head with Done comes with it.', dont: 'Leave out both `title` and `label`: the sheet then has no name.' },
    { do: 'Say `closable` where a pull down should put it away.', dont: 'Leave a sheet that is not closable with no other way out.' },
  ],
  size: 13425,
};
