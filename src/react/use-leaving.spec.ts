import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useLeaving',
  family: 'hooks',
  release: '0.3',
  entry: '/draft',
  exports: [
    'useLeaving',
    'LeavingOptions',
  ],
  purpose: 'How a floating part of your own is seen to go, as a Menu, a Popover or a Select’s list is. The part is gone the moment it is closed, with the keyboard and the presses; what a person sees fade is a picture of it, inert and unheard, left where it stood.',
  anatomy: [
    { part: 'Picture', measure: 'A copy at the part’s own place, last in what held it, there for --pu-duration-close (100 ms): it fades and draws in to --pu-close-scale (0.99)', note: 'Set either on your part to have it go otherwise' },
    { part: 'What goes', measure: 'With `goes`, the parts of it that fade, each by a selector, and whether it draws in too', note: 'A dim fades where it stands; the page over it draws in' },
    { part: 'Stills', measure: 'An image as it is, a canvas and a film by their last picture; a frame, a player and an element of your own by their room alone' },
  ],
  api: `import type { RefObject } from 'react';

/**
 * How a floating part of your own is seen to go, as a \`Menu\` is. Call it in the component that is there only while the part is
 * open: as that goes, a picture of \`surface\`, inert and unheard, is left where it stood for --pu-duration-close, fading as it
 * draws in to --pu-close-scale. The part itself is out of the page at once. Call it before the component's other effects: as they
 * end they may take from the part what it is drawn by.
 */
export function useLeaving(surface: RefObject<HTMLElement | null>, options?: LeavingOptions): void;

export type LeavingOptions = {
  /** What stays the same from one opening to the next: a ref of the component that opens the part. One that is open again is then
   *  not seen under its last picture. Left out: \`surface\`, which is another each time. */
  part?: object;
  /** What goes, inside the part and by selector: it fades, and where \`shrinks\` it draws in too. Left out: the part itself, which
   *  does both. */
  goes?: readonly {
    at: string;
    shrinks?: boolean;
  }[];
};`,
  contract: [
    'Call it in the component that is there only while the part is open: as that goes, the picture is left. A component that stays, with its surface shown or not, leaves none.',
    'Call it before the component’s other effects: as they end they may take from the part what it is drawn by (a theme, a scope, its place), and the picture is of the part as it stood.',
    'The part floats: it is placed (absolute or fixed), so that a second one beside it moves nothing. The picture has its classes and its own styles, and stands in the same parent: a rule that places the part places it too.',
    'Nothing waits for it. The part’s element is out of the page and its effects have ended; a press lands on what was under it, and nothing has to ask whether it is still there.',
    'The picture does nothing: it is inert and hidden from readers, has no id, no name and no handler, and nothing in it loads, plays or sounds again.',
    '`part` stays the same from one opening to the next (a ref of the component that opens it). Open again while it is seen to go, the part takes the picture’s place at once.',
    'With less motion asked for the time is 0, and there is no picture. Nor is there one where the page goes with the part.',
    'Never: a part kept in the page, closed, to be seen to go; a picture that takes a press, the keyboard or a name.',
  ],
  states: [
    { state: 'open', shows: 'Nothing of its own: the part is as you draw it.' },
    { state: 'closed', shows: 'The picture for 100 ms, fading as it draws in; then nothing.' },
  ],
  keys: [
    { keys: '—', does: 'None. Close the part on Esc yourself; the keyboard is back where you put it at once.' },
  ],
  pointer: [
    'Nothing: a press goes through the picture to what is under it.',
  ],
  touch: [
    'The same.',
  ],
  a11y: {
    role: 'None: the picture is hidden from readers and inert.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'Reduced motion: the part is there and gone, with no picture.',
    ],
  },
  tokens: [
    '--pu-duration-close',
    '--pu-close-scale',
  ],
  doDont: [
    { do: 'Close the part at once and let its picture go.', dont: 'Hold the part open until its last frame: the next press would land on what is closed.' },
    { do: 'Name what fades and what draws in, where the part is a dim with a page over it.', dont: 'Draw a dim in: its edges would show at the window’s sides.' },
  ],
  size: 1743,
};
