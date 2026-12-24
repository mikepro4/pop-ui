import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Toast',
  family: 'overlays',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Toaster',
    'ToastTone',
    'ToastOptions',
    'Toasts',
    'useToast',
    'ToasterProps',
    'OVERLAYS_MESSAGES',
    'OverlaysMessages',
  ],
  purpose: 'One line that says what just happened and goes by itself, with Undo when it can be taken back. Done first, undone if wanted, in place of asking “are you sure?”.',
  anatomy: [
    { part: 'Region', measure: 'The bottom centre of the window, 24 px above its foot (touch 8), over the `bottom` you give (a dock, a tab bar) and the safe strip, beside the `end` you give (a panel); raised clear of a sheet, a menu, a dialog’s buttons and the field being typed in' },
    { part: 'Toast', measure: 'As wide as its line, at most 480 px and the window less 32; 36 px tall (touch 48), with a text as tall as its two lines; radius 12 (touch 16); the raised ground; the floating shadow; 12 px in at its start, 6 px at its end' },
    { part: 'Icon', measure: 'For a tone other than neutral: 14 px in its status colour (the only colour in a toast), 8 px before the words' },
    { part: 'Line', measure: '12 px in ink 1 (touch 15), one line, cut with an ellipsis; a cut one is shown whole in a tooltip while the pointer rests on it, or for 2.4 s on a finger’s hold' },
    { part: 'Text', measure: 'Where one is given: the small size in ink 3, 1 px under the title, cut likewise' },
    { part: 'Undo', measure: 'A quiet Button with the word Undo (messages.overlays.undo), 8 px after the line; its tooltip shows ⌘ Z while the key is its own. An `action` stands in the same place' },
    { part: 'Close', measure: 'An IconButton of 24 px (touch 44) at the end with its tooltip (Dismiss, Esc)' },
    { part: 'Stack', measure: 'At most three, 8 px apart, the newest nearest the edge; the oldest leaves when a fourth arrives, one that stays until closed last' },
  ],
  api: `import type { JSX, ReactNode } from 'react';

/**
 * Where toasts are drawn, and what useToast reads. Mount it once, near the root. Two of them keep two stacks.
 *
 * Its toasts stay in reach over an open Dialog, Sheet or popover, and a press on one closes none of them. A notice that you
 * draw yourself does not: under a modal surface the rest of the page is inert, so a press on it lands on the scrim.
 */
export function Toaster(props: ToasterProps): JSX.Element;

export type ToastTone = 'neutral' | 'success' | 'danger' | 'warning' | 'info';

export type ToastOptions = {
  /** What happened, in a few words: "Layer deleted". One line. */
  title: string;
  /** Draft, and may still change. A second, quieter line under it: what follows from it, or where to find it. Said with it. */
  text?: string;
  tone?: ToastTone;
  /** ms. Default 5000, or 8000 with an action or undo, and for a failure. 0 stays until closed. */
  duration?: number;
  /**
   * Puts that very act back: draws Undo and lets ⌘ Z do the same while the toast shows. One that takes time gives back a
   * promise, and the toast waits for it. \`false\`, at once or in the end, or an error: it can no longer be done, and the
   * toast says so. With useHistory give what \`record\` or \`push\` gave back; \`history.undo\` itself would undo whatever came
   * last. What a server has to hear goes in the step's own undo and redo: told here alone, it never hears of a ⌘ Z pressed
   * after a later change, or once the toast has left.
   */
  undo?: () => unknown;
  /** One other action, instead of undo. */
  action?: {
    label: string;
    run(): void;
  };
  /** Work goes on ("Exporting"): a spinner in place of the icon, and it stays until its result comes under the same id. */
  loading?: boolean;
  /** A toast with the id of one shown replaces it. */
  id?: string;
};

export type Toasts = {
  /** Shows a toast and gives its id. */
  show(options: ToastOptions | string): string;
  /** Closes the toast of that id; with none, every one. */
  dismiss(id?: string): void;
};

/** The toasts of the Toaster this is under: \`show\` a line, \`dismiss\` it. The same object for the Toaster's life. */
export function useToast(): Toasts;

export type ToasterProps = {
  children?: ReactNode;
  /** Pixels above the window's foot to keep clear (a dock, a tab bar). */
  bottom?: number;
  /** Draft, and may still change. Pixels at the window's end side to keep clear (the right; the left in a right-to-left page):
   *  a panel that is open there. The toasts stand in the middle of what is left. */
  end?: number;
  /** Draft, and may still change. 2: where the toasts have little room (a phone), a title, and the text under it, may each take
   *  a second line before it is cut. Default 1. */
  lines?: 1 | 2;
  /** Names the region. Default messages.overlays.notifications. */
  label?: string;
};

export const OVERLAYS_MESSAGES: OverlaysMessages;

export type OverlaysMessages = {
  /** The answer that changes nothing. */
  cancel: string;
  /** Why the quiet answer waits while the action runs, in its tooltip. */
  working: string;
  /** Where the toasts stand, for a reader: a place of the page that F6 goes to. */
  notifications: string;
  /** A toast's way back. */
  undo: string;
  /** Puts a toast away before its time. */
  dismiss: string;
  /** In place of the line whose Undo was pressed: other changes were made after it, and they go back in order. */
  undoLater: string;
  /** The same, when it cannot be done any more. */
  notUndone: string;
};`,
  contract: [
    'show returns the toast’s id; a toast stays 5 s, or 8 s with undo, an action or the danger tone; one with `loading`, or a duration of 0, stays until it is closed or replaced. Time stops while the pointer, a press or the keyboard is on the toasts and while the page is hidden, and at least 1.5 s are left when it starts again; what is shown meanwhile waits for its turn, the last three.',
    'Undo runs undo() once and closes the toast. A promise is waited for, with a spinner in Undo. `false` or an error keeps the toast, which then says “It can no longer be undone”, or “Undo the later changes first” when later steps of a useHistory stand over its own.',
    'With useHistory give as undo what `push` or `record` gave back, which takes back that very step; history.undo would undo whatever came last.',
    'While its toast shows, ⌘ Z runs the last act’s undo and no step of a history too: the Toaster hears the key first, in the capture phase, and stops it. It leaves the key alone in a field with something of its own to undo, in a dialog opened since, and when later steps stand over that act.',
    'At most three show; a fourth makes the oldest leave. A toast with a shown id replaces it, and the same words said again with nothing to press are one toast.',
    'A title is one line and never wraps; what does not fit is cut with an ellipsis, and still read whole. `text` (a draft) is a second, quieter line under it, said with it. With `lines` 2 on the Toaster (a draft) each may take two lines where the toasts have 512 px or less.',
    '`end` (a draft) keeps the window’s end side clear for a panel that is open there: the toasts stand in the middle of what is left, and are never left less than 240 px.',
    'Status toasts are role status (said politely, after what is being said); a danger toast is role alert. The region is a landmark that F6 reaches, so a keyboard can reach Undo.',
    'The store is the Toaster’s own state, reached through context by useToast: no module-level singleton; two Toasters on one page are two stores. Without a Toaster over it useToast throws in development and shows nothing in production.',
    'A press on a toast is outside no open Dialog, Sheet or popover, and its button works over them. One that comes down on a toast as its time runs out still counts: the toast stands again for it. For 350 ms after it has gone, a press where it stood does nothing.',
    'A notice that you draw yourself is inert under a modal surface as the rest of the page is, and a press on it lands on the scrim: show it with useToast.',
    'Never: a third thing to say; focus taken as it appears; a menu or a sheet closed by a press on it.',
  ],
  states: [
    { state: 'rest', shows: 'The toast at its place with its line, Undo and close.' },
    { state: 'hover', shows: 'Time stops; Undo and close take their hover fills.' },
    { state: 'pressed', shows: 'Undo pressed (Button’s look), then the toast leaves.' },
    { state: 'focus', shows: 'Undo or close focused (F6 goes straight to the newest toast’s Undo, else its close): its ring; time stops.' },
    { state: 'error', shows: 'tone danger: the danger icon; role alert; it stays 8 s even without an action.' },
    { state: 'loading', shows: '`loading`: a whole-circle Spinner in place of the icon; it stays until its result comes under the same id.' },
  ],
  keys: [
    { keys: '⌘ Z', does: 'While its toast shows: the last act’s undo, once.' },
    { keys: 'F6', does: 'To the newest toast’s Undo, else its close; again, back to where the keyboard was.' },
    { keys: '⇥', does: 'Through the toasts’ buttons; past the last, back to where the keyboard was.' },
    { keys: 'Esc', does: 'With focus in a toast: dismiss it.' },
  ],
  pointer: [
    'Rest on a toast: time stops; a cut line is shown whole.',
    'Press Undo: undo and close. Press close: close.',
    'Right click: a ContextMenuProvider’s menu where there is one; never the browser’s.',
  ],
  touch: [
    '8 px over the `bottom` you give and the safe strip; 48 px tall; Undo and close 44 px targets 8 px apart.',
    'A swipe down of 20 px dismisses it; a tap elsewhere does nothing to it.',
    'A finger held on a cut line shows it whole.',
  ],
  a11y: {
    role: 'A named region holding a list; each toast’s words are a live region, role status, or alert for danger.',
    name: 'The region by `label` (default messages.overlays.notifications).',
    says: 'Its line, a moment after it appears, and again when it is replaced: politely, or at once for danger. Undo and Dismiss are buttons described by the line.',
    notes: [
      'It never takes focus when it appears; F6 reaches it.',
      'Its time stands still under the pointer and the keyboard; give a duration of 0 to one that must wait.',
      'Reduced motion: it appears and goes without sliding.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-shadow-float',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-ink-1',
    '--pu-success',
    '--pu-danger',
    '--pu-warning',
    '--pu-info',
    '--pu-type',
    '--pu-icon-md',
    '--pu-z-toast',
    '--pu-safe-bottom',
    '--pu-duration-open',
    '--pu-duration-close',
    '--pu-ease-out',
    '--pu-toast-h',
    '--pu-toast-most',
    '--pu-toast-gap',
    '--pu-toast-above',
  ],
  doDont: [
    { do: 'Do the thing and offer Undo in a toast.', dont: 'Ask in a dialog before something that can be taken back.' },
    { do: 'Say what happened in a few words.', dont: 'Write a paragraph in a toast, or a second line.' },
    { do: 'Replace a running message by its id (Exporting, then Exported).', dont: 'Stack three toasts about one export.' },
  ],
  size: 36356,
};
