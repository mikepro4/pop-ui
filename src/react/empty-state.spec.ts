import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'EmptyState',
  family: 'feedback',
  release: '0.3',
  entry: '/draft',
  exports: [
    'EmptyState',
    'EmptyStateProps',
  ],
  purpose: 'What a place shows when it has nothing to show: what is missing in a few words, one sentence that names the next step, and the one thing to do. In a panel or a list it is small and quiet; a window-sized place gives it a picture made of the product above the words.',
  anatomy: [
    { part: 'Panel form', measure: 'Centred in its place; 24 px above and below, 16 px at the sides; 4 px between its parts; the icon tile 24 px (touch 44; radius --pu-radius-control, the fill 2, the icon 14 px in ink 2), 8 px over the title' },
    { part: 'Window form', measure: 'Centred, 48 px above and below, 24 px at the sides (touch 16); 8 px between its parts; the picture slot above (at most 560 px wide, 16 px under it); the icon tile 32 px (touch 44)' },
    { part: 'Title', measure: 'Panel: 12 px weight 600 in ink 1 (touch 15); window: 15 px (touch 17); at most two lines, balanced, and cut after them' },
    { part: 'Sentence', measure: 'Panel: 12 px in ink 2 (touch 15); window: 13 px (touch 15); at most 44 characters wide, wrapped prettily' },
    { part: 'Actions', measure: '12 px above: one Button (the chosen tone in a window, plain in a panel) and at most a second, quiet one, 8 px apart, on lines of their own where they do not fit side by side' },
  ],
  api: `import type { JSX, ReactElement, ReactNode, Ref } from 'react';
// IconComponent: see Icons.

export function EmptyState(props: EmptyStateProps): JSX.Element;

export type EmptyStateProps = {
  /** What is missing, at most five words: "No keys yet". */
  title: string;
  /** One sentence, at most sixteen words, naming the next step. */
  text?: ReactNode;
  /** Above the title: decoration. */
  icon?: IconComponent | ReactElement;
  /** A window-sized place's picture made of the product (outlines of what will come). Decoration, unless it has a name of
   *  its own (alt, aria-label). */
  picture?: ReactNode;
  /** The one thing to do: a Button, chosen in a window and plain in a panel. It does the next step itself. */
  action?: ReactNode;
  /** At most a second, quiet one. */
  secondary?: ReactNode;
  /** panel (default): a panel, a list, a menu's body. window: a whole page's place. A place, not a density. */
  place?: 'panel' | 'window';
  /** The title's heading level, to fit the page's outline. Default 3 in a panel, 2 in a window. */
  level?: 2 | 3 | 4;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function NoKeys({ addMotion }: { addMotion: () => void }) {
  return (
    <EmptyState title="No keys yet" text="Press the diamond beside a value, or add a motion."
      action={<Button onClick={addMotion}>Add a motion</Button>} />
  );
}`,
  contract: [
    'It shows only when the place is known to be empty: while what goes there is loading, the place shows skeletons of its own shapes (Skeleton), never an EmptyState and never a spinner; a failed load says so where it failed (an error in place with Try again), not that nothing is there.',
    'Its words are the consumer’s; POP UI ships none. The rules it is measured by in development (a warning, never a failure): a title of at most five words, a sentence of at most sixteen, at most two actions. Words in quotation marks count as one.',
    'A search that found nothing is an EmptyState with the words that were looked for in its title (“Nothing called “glas””) and the way on as its action; the field stays as it was.',
    'The picture slot is as wide as its place, 560 px at most, and adds no ground and no shadow; it is decoration (aria-hidden) unless the element given has a name of its own (alt, aria-label, aria-labelledby).',
    'The action is the next step itself, run at once (New asset makes one); it never opens a tour.',
    'Never: a spinner; an EmptyState over content that is still loading; clip art or a grey box as its picture; more than two actions; a size prop.',
  ],
  states: [
    { state: 'empty', shows: 'Its only state: the icon or picture, the title, the sentence, the action, centred in its place.' },
    { state: 'rest', shows: 'The action at rest; the rest of the part takes no state.' },
    { state: 'focus', shows: 'The action’s own ring; the part draws none.' },
  ],
  keys: [
    { keys: '⇥', does: 'To the action, then the second one.' },
    { keys: '↵ Space', does: 'Press the focused action, where it is a Button.' },
  ],
  pointer: [
    'Press the action: the next step.',
    'It has no menu of its own: a right click on its ground is for the place it stands in (the panel, the list).',
  ],
  touch: [
    'The same: the touch scope’s sizes (the title 17 px in a window, 15 in a panel, the action 44 px); in a window’s place 16 px are left at each side.',
  ],
  a11y: {
    role: 'A group (no landmark of its own) with its title as a heading at `level`.',
    name: 'Its title.',
    says: 'Read in place with its place: “No keys yet, heading level 3. Press the diamond beside a value, or add a motion. Add a motion, button.” It has no live region: where a list becomes empty after a find, the application says so.',
    notes: [
      'The picture is aria-hidden unless named.',
    ],
  },
  tokens: [
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-fill-2',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-type',
    '--pu-type-title',
    '--pu-weight-title',
    '--pu-icon-md',
    '--pu-empty-pad',
    '--pu-empty-gap',
    '--pu-empty-icon',
    '--pu-empty-text',
    '--pu-empty-picture',
  ],
  doDont: [
    { do: 'Say what goes here and the one next step, in the place it is missing.', dont: 'Show “No data” or a grey box.' },
    { do: 'Show skeletons while the place loads, and the EmptyState only once it is known to be empty.', dont: 'Flash “Nothing here yet” before the list arrives.' },
    { do: 'Give a window-sized place a picture of what will come, made of the product.', dont: 'Use clip art or a stock picture.' },
  ],
  size: 741,
};
