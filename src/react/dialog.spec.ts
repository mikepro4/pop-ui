import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Dialog, Confirm',
  family: 'overlays',
  release: '0.2',
  entry: '/react',
  exports: [
    'Dialog',
    'DialogProps',
    'ConfirmOptions',
    'ConfirmProps',
    'Confirm',
    'useConfirm',
  ],
  purpose: 'A decision over the window: a modal surface that holds focus until it is answered, with its title, a sentence, its content and its actions. Confirm is the one-question form with two answers, the verb of the action on one and Cancel on the other, asked from code and awaited.',
  anatomy: [
    { part: 'Scrim', measure: 'Black at 50% over the window in the dark theme, the ink at 24% in the light (--pu-scrim); a press that starts and ends on it is a way out when dismissible' },
    { part: 'Surface', measure: 'Narrow 400, medium 480 (default), wide 640 px, at most the window less 32; radius 16; the raised ground; the floating shadow; its middle above the window’s by a sixth of the room left', note: 'At a desk a dialog sets data-density="comfortable" on itself: a decision reads better at 13 px type and 32 px buttons than at an editor’s 12 and 24' },
    { part: 'Head', measure: '20 px in, 16 px from the top; the title 15 px weight 600 in ink 1; the close button an IconButton of 28 px at the end with its tooltip (Close, Esc), when dismissible; a Confirm has none' },
    { part: 'Body', measure: 'The sentence 13 px in ink 2 under the title, 4 px away; content after it, 16 px between blocks; it scrolls when the dialog is taller than the window less 96 px' },
    { part: 'Foot', measure: 'Actions at the end, 8 px apart, in the order you give them: the quiet one first, the one that completes it last; 20 px in, 20 px from the foot' },
    { part: 'Motion', measure: 'Opens in 200 ms from 0.97 and transparent; closes in 100 ms to 0.99 and transparent' },
    { part: 'Touch', measure: 'A sheet from the foot, as tall as what it holds and at most full, radius 20 at its top, the actions full width and stacked, the last (the completing one) nearest the thumb, above the home strip' },
  ],
  api: `import type { JSX, KeyboardEvent as ReactKeyboardEvent, ReactNode, Ref, RefObject } from 'react';

/**
 * A question or a form over the page. While it is open the rest of the page is inert, a notice that you draw yourself with
 * it: a press on that one lands on the scrim, which closes the dialog. What a Toaster shows stays in reach, over it.
 */
export function Dialog(props: DialogProps): JSX.Element;

export type DialogProps = {
  /** Whether it is there. The application's alone: a dialog never closes itself. */
  open: boolean;
  /** A way out was taken: Esc or the system's Back, a press begun and ended on the scrim, the close button or a pull down. */
  onClose(why: 'esc' | 'scrim' | 'close'): void;
  /** What it is about, in a few words. Its accessible name. */
  title: string;
  /** The sentence under the title. */
  text?: ReactNode;
  /** What stands between the sentence and the buttons: made anew at each opening, gone once it has closed. */
  children?: ReactNode;
  /** Its buttons: the quiet ones first, the one that does it last. */
  foot?: ReactNode;
  /** Why the last try did not work, over the buttons in the danger colour; read out once as it comes. */
  error?: ReactNode;
  /** 400, 480 or 640 px, and never more than the window less 32. Default medium. */
  width?: 'narrow' | 'medium' | 'wide';
  /** false: no Esc, no scrim, no close button; its own buttons are the way out. Default true. */
  dismissible?: boolean;
  /** alertdialog: a question that waits for its answer. Default dialog. */
  role?: 'dialog' | 'alertdialog';
  /** What has the focus as it opens. Default the dialog itself. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Attributes of yours that your stylesheet starts from ({ 'data-app': '' }). It is drawn at the end of the body, where they
   *  are not in force, and what the page round your application gives a heading would be its title's: it carries them itself.
   *  Theme and density come along by themselves. */
  scope?: Readonly<Record<\`data-\${string}\`, string>>;
  ref?: Ref<HTMLDivElement>;
};

export type ConfirmOptions = {
  /** The question, naming what it is about: "Delete 3 layers?" */
  title: string;
  /** What becomes of it. */
  text?: ReactNode;
  /** The verb that does it: "Delete". */
  confirm: string;
  /** The answer that changes nothing. Default messages.overlays.cancel. */
  cancel?: string;
  /** It takes something away: the danger tone, and the focus on the other answer. */
  danger?: boolean;
  /** Attributes of yours that your stylesheet starts from, as a Dialog's. */
  scope?: Readonly<Record<\`data-\${string}\`, string>>;
};

export type ConfirmProps = ConfirmOptions & {
  open: boolean;
  /** The answer: the verb (or ⌘ ↵) is true; the other button, Esc, the scrim, Back and a pull down are false. */
  onAnswer(yes: boolean): void;
  /** What was agreed to is running: the verb turns, and neither answer is taken. */
  loading?: boolean;
  /** Why it did not work, over the buttons: the question stays, to be tried again or left. */
  error?: ReactNode;
};

/** One question with two answers. To ask from code and wait for the answer: \`useConfirm\`. */
export function Confirm(props: ConfirmProps): JSX.Element;

/**
 * Asks, and waits for the answer: \`const [ask, question] = useConfirm()\`. Draw \`question\` anywhere in what asks, inside
 * your providers, and \`if (await ask({ title, confirm: 'Delete', danger: true })) …\`. One question at a time in a page,
 * whoever asks: the next waits its turn. When what asked has gone, its answer is no.
 */
export function useConfirm(): readonly [(options: ConfirmOptions) => Promise<boolean>, ReactNode];

// Not exported: what the types above are made of.

/** What a part made on the dialog asks of it besides (Confirm). Not part of the package's API. */
type DialogWays = {
  /** One of its own buttons is the way out, by this word: no close button is drawn. */
  way?: string;
  /** It is tried again: what the last try said is taken down, and its room is kept. */
  again?: boolean;
  /** Closed, for another that comes in its place once it has gone. */
  next?: boolean;
  /** Hears every key pressed in it, before what has the focus does. */
  onKey?(event: ReactKeyboardEvent<HTMLElement>): void;
  /** It has closed and is drawn no more. */
  onGone?(): void;
  /** Drawn whole by the part (the command palette), which is told whether it is a sheet: no head, no foot, its title said and not
   *  shown, and under a finger a full sheet. With the classes of its window, of that window's layer and of its sheet, and
   *  what the layer of either carries besides. */
  whole?: {
    className: string;
    layer: string;
    sheet: string;
    scope?: Readonly<Record<string, string>> | undefined;
    draw(sheet: boolean): ReactNode;
  };
};`,
  contract: [
    'Modal: role dialog (or alertdialog) with aria-modal; while open everything else is inert and cannot be scrolled (the layer stack); focus moves in (initialFocus, else the surface) and ⇥ is held inside; closing returns focus to what had it when it opened or, with that gone, to the nearest thing left that can take it.',
    'A notice that you draw yourself is inert with the rest of the page, so a press on it lands on the scrim and closes the dialog. What a Toaster shows stays in reach over it.',
    'Esc closes it as the top layer (onClose("esc")) when dismissible; a press that starts and ends on the scrim closes it (onClose("scrim")); a drag that starts inside and ends on the scrim does not. The close button and a pull down on its sheet are onClose("close").',
    'The dialog never closes itself: open is the consumer’s; onClose only asks.',
    'Confirm is an alertdialog, 400 px wide: Esc, the scrim, a pull down and Cancel answer no; the verb answers yes; with danger, Cancel has focus first and ↵ presses it; without, the verb has focus and ⌘ ↵ also answers yes. While busy both answers wait and Esc does nothing.',
    'useConfirm returns an ask function and an element to render: the question takes its messages, theme and density from where that element stands. One question at a time in a page, whoever asks: the next waits its turn. Asked with the element not drawn, or once what asked has gone, the answer is no.',
    'It is drawn at the end of the body, outside what your stylesheet starts from: scope carries attributes of yours there. Theme and density come along by themselves.',
    'One dialog at a time is the rule; a second opened over a first stacks as the new top layer, and Esc closes only it.',
    'What is pressed in it is not the application’s too: ⌫ over a question does not reach your shortcuts. And what was under way as it opened does not answer it: the ↵ that opened it, held or not, or the second press of a double click.',
  ],
  states: [
    { state: 'rest', shows: 'Open: the scrim, the surface with its head, body and foot.' },
    { state: 'focus', shows: 'The focused control’s ring; the surface itself shows none when it has focus on opening.' },
    { state: 'pressed', shows: 'The completing button pressed (Button’s look).' },
    { state: 'loading', shows: 'A Confirm with `loading`: the verb’s button keeps its width with a spinner inside, and Cancel is off with its reason (“It has begun: wait for it to end”).' },
    { state: 'error', shows: '`error` given: it stands in the danger colour over the buttons, which stay where they are, and is read out as it comes (role alert).' },
  ],
  keys: [
    { keys: 'Esc', does: 'Ask to close (in a Confirm: Cancel), when dismissible.' },
    { keys: '⇥', does: 'Through its controls, held inside.' },
    { keys: '↵', does: 'Press the focused button (so does Space).' },
    { keys: '⌘ ↵', does: 'A Confirm that does not destroy: answer yes from anywhere inside.' },
  ],
  pointer: [
    'A press on the scrim (that started there): out, when dismissible.',
    'Right click inside: its controls’ menus; elsewhere in it, inside a ContextMenuProvider, a menu with its way out. The browser’s only in text being typed, outside a provider.',
  ],
  touch: [
    'A sheet from the foot, as tall as what it holds, its actions full width, stacked, the completing one nearest the thumb; pulled down to cancel when dismissible.',
    'Its fields keep 16 px type and stay above the keyboard (Safe areas).',
  ],
  a11y: {
    role: 'dialog, or alertdialog (Confirm’s, or asked for by `role`), with aria-modal (the APG Dialog and Alert Dialog patterns).',
    name: 'The title (aria-labelledby); the description by aria-describedby.',
    says: 'As it opens: its role, its title as its name, the sentence as its description, then what has the focus (in a Confirm that deletes, Cancel). An error is an alert.',
    notes: [
      'Focus held and returned; the rest inert.',
      'Reduced motion: it appears and goes without scaling.',
    ],
  },
  tokens: [
    '--pu-scrim',
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-danger',
    '--pu-type',
    '--pu-type-title',
    '--pu-weight-title',
    '--pu-z-modal',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-open-scale',
    '--pu-close-scale',
    '--pu-ease-out',
    '--pu-safe-bottom',
    '--pu-dialog-narrow',
    '--pu-dialog-medium',
    '--pu-dialog-wide',
    '--pu-dialog-pad',
    '--pu-dialog-away',
    '--pu-dialog-why',
    '--pu-dialog-dim',
    '--pu-dialog-foot',
  ],
  doDont: [
    { do: 'Ask only for what cannot be undone, with the verb on the button.', dont: 'Ask “Are you sure?” before something ⌘ Z takes back.' },
    { do: 'Focus Cancel first when the action destroys.', dont: 'Put the focus on Delete, where a stray ↵ destroys.' },
    { do: 'Name the thing in the title.', dont: 'Title it “Warning”.' },
  ],
  size: 35416,
};
