import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Steps',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Steps',
    'WorkStepState',
    'WorkStep',
    'StepsProps',
  ],
  purpose: 'What is being done now, step by step, with the time it has taken and Stop; when the work ends it folds into one line (“4 steps”) that opens to show what was done.',
  anatomy: [
    { part: 'Box', measure: 'Radius 10, the well, padding 10 × 12 px' },
    { part: 'Head', measure: 'A whole 10 px ring spinning inside its box, the title at 12 px weight 600 (“Working”), the seconds at 11 px in ink 3, tabular, at the end when startedAt is given; a quiet Stop (24 px) after them when onStop is' },
    { part: 'Steps', measure: 'Rows 5 px apart, 8 px under the head: a 14 px mark and the step’s words at 12 px', note: 'done: a tick in the success colour, words in ink 2; now: the 9 px ring, words in ink 1; next: a 5 px dot in the third fill, words in ink 3; failed: a warning sign in the danger colour, words in ink 1; stopped: a stop sign in ink 3, words in ink 1' },
    { part: 'Folded', measure: 'Over: no box, a 24 px disclosure “4 steps” at 11 px in ink 2 with a chevron, `took` beside it in ink 3; open, the list with its marks under it' },
  ],
  api: `import type { JSX, Ref } from 'react';

export function Steps(props: StepsProps): JSX.Element;

export type WorkStepState = 'done' | 'now' | 'next' | 'failed';

export type WorkStep = {
  id: string;
  label: string;
  state: WorkStepState;
};

export type StepsProps = {
  steps: readonly WorkStep[];
  /** Default messages.chat.working. */
  title?: string;
  /** The moment it started, as \`Date.now()\` has it. Left out, no seconds are shown. */
  startedAt?: number;
  /** Set once nothing goes on any more. The card is a line from then on, and the step in hand is marked with this end. */
  over?: 'done' | 'stopped' | 'failed';
  /** Shown after that line, in the consumer's own words: "38 s". */
  took?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  onStop?(): void;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `const steps: readonly WorkStep[] = [
  { id: 'read', label: 'Read the scene', state: 'done' },
  { id: 'ease', label: 'Eased its entrance', state: 'now' },
  { id: 'play', label: 'Played it through', state: 'next' },
];

function Doing({ startedAt, stop }: { startedAt: number; stop: () => void }) {
  return <Steps steps={steps} startedAt={startedAt} onStop={stop} />;
}`,
  contract: [
    'Each step has its own state; the component draws what it is given and never advances a step itself.',
    'The seconds count from startedAt, written into the head’s text once a second by a timer outside React (one text write, no render); they go when `over` is given, and `took` stands in their place.',
    'Stop calls onStop; it stands in the head while work goes on. As the work ends with the keyboard on it, the keyboard goes to the folded line.',
    'Over, the box folds to one line, “4 steps” (messages.chat.steps), a disclosure that opens to the list with its marks; a stopped or failed end keeps the step where it ended marked.',
    'The list is not a live region: a screen reader is told when a step begins by a polite announcement of that step’s words once (“Eased its entrance”), never the whole list each second.',
    'Never: guesses durations, shows a percentage it was not given, or animates the steps in and out.',
  ],
  states: [
    { state: 'rest', shows: 'The box with its head and steps.' },
    { state: 'hover', shows: 'Stop takes one step of fill; the folded line a well and ink 1.' },
    { state: 'focus', shows: 'Stop’s or the disclosure’s ring.' },
    { state: 'working', shows: 'The ring spinning in the head and on the step being done; the seconds counting.' },
    { state: 'done', shows: 'Folded to “4 steps” with a chevron; open, a tick before every step that is done.' },
    { state: 'stopped', shows: 'Folded; open, the steps done ticked, the one it stopped at marked with a stop sign, the rest in ink 3.' },
    { state: 'failed', shows: 'Folded; open, the failed step with a warning sign in the danger colour.' },
  ],
  keys: [
    { keys: '↵', does: 'On the folded line: open or close the list. On Stop: stop.' },
    { keys: 'Space', does: 'The same (a focused button keeps its own key).' },
  ],
  pointer: [
    'Press Stop: onStop.',
    'Press the folded line: open or close the list.',
  ],
  touch: [
    'The same component under the touch scope.',
    'Stop and the folded line 44 px tall; step words at 15 px.',
  ],
  a11y: {
    role: 'A group named by the title holding an ordered list; the folded line a disclosure button (aria-expanded).',
    name: '`label`, or the title (“Working”); over, with neither given, “4 steps”.',
    says: 'Each step once as it begins, politely (“Eased its entrance”); each step in the list “Eased its entrance, step 2 of 3, now” (messages.chat.stepOf).',
    notes: [
      'Reduced motion: the rings stand still; the words say the state.',
      'The seconds are aria-hidden while counting (they would be read each second); the took time is read once over.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-radius-xl',
    '--pu-fill-3',
    '--pu-accent',
    '--pu-success',
    '--pu-danger',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type',
    '--pu-type-sm',
    '--pu-weight-title',
    '--pu-duration-spin',
    '--pu-steps-pad',
    '--pu-steps-gap',
    '--pu-steps-mark',
    '--pu-steps-ring',
  ],
  doDont: [
    { do: 'Draw the ring as a whole circle of even thickness inside its box.', dont: 'Draw an arc that orbits outside the mark, or a border with one transparent side (it tapers).' },
    { do: 'Count the seconds by a text write once a second.', dont: 'Re-render the talk every second for the clock.' },
  ],
  size: 11435,
};
