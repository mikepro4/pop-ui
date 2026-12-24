import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'JobRows',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'JobRows',
    'JobState',
    'Job',
    'JobRowsProps',
  ],
  purpose: 'Long work as rows: what each job is, its named state (waiting and for what, its turn, making, done, failed and why, stopped), and the one thing to do about it always in the same place, Stop while it makes.',
  anatomy: [
    { part: 'List', measure: 'One group on the well, radius 10; rows straight (no radius), parted by a hairline border-top between every two' },
    { part: 'Row', measure: 'Columns 20 px · 1fr · the action; 10 px between; 8 × 10 px padding; at least 40 px tall (comfortable 48, touch 56)' },
    { part: 'Sign', measure: '20 px: a whole 12 px ring spinning while making, a tick in the success colour done, a warning sign in the danger colour failed, a clock in ink 2 waiting and queued, a stop sign in ink 3 stopped' },
    { part: 'Words', measure: 'The job’s `picture` first where it has one (24 px); its title at 12 px weight 500 in ink 1, cut; under it at 11 px the state word in ink 2, a middle dot and the consumer’s line in ink 3; failed: why at 11 px in ink 2 on a line of its own under both' },
    { part: 'Progress', measure: 'When given: a 2 px line at the foot of the words, out of the flow, the accent on a faint track, straight ends' },
    { part: 'Action', measure: 'One Button (24 px) at the end; its column as wide as the widest action that has stood in the list, so a row never shifts when its job changes state; past 45% of the list a word takes a second line', note: 'Making: Stop (plain) with a stop sign, where onStop is given; otherwise the consumer’s one action' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// ButtonTone: see Button.
// MenuEntry: see Menu.

/** Jobs that take a while, each a row with how it is, how far it has come, and a single button. */
export function JobRows(props: JobRowsProps): JSX.Element;

export type JobState = 'waiting' | 'queued' | 'making' | 'done' | 'failed' | 'stopped';

export type Job = {
  id: string;
  title: string;
  state: JobState;
  /** The consumer's own words about it, on the line of its state: "about a minute left". */
  line?: string;
  /** The reason, if it failed. It has a line of its own. */
  why?: string;
  /** How much of it is made, from 0 to 1. Left out, the ring alone says that it goes on. */
  progress?: number;
  /** What its button says. (While the job is being made the button is Stop.) Left out, there is no other button. */
  action?: string;
  actionTone?: ButtonTone;
  /** Stands before its words, cut to a square of 24 px. */
  picture?: ReactNode;
};

export type JobRowsProps = {
  jobs: readonly Job[];
  /** Called to stop one that is being made. Left out, nothing can be stopped. */
  onStop?(job: string): void;
  /** Called by the button of any other. Left out, only Stop is ever drawn. */
  onAction?(job: string): void;
  menu?(job: Job): readonly MenuEntry[] | false;
  /** Default messages.chat.working. */
  label?: string;
  /** Draws this many skeleton rows in place of \`jobs\`, for as long as they are on their way. */
  loading?: number;
};`,
  example: `const jobs: readonly Job[] = [
  { id: 'a', title: 'Square cut', state: 'making', line: 'began 0:41 ago', progress: 0.6 },
  { id: 'b', title: 'Tall cut', state: 'failed', why: 'The font could not be loaded.', action: 'Try again' },
];

function Renders({ stop, retry }: { stop: (id: string) => void; retry: (id: string) => void }) {
  return <JobRows label="Renders" jobs={jobs} onStop={stop} onAction={retry} />;
}`,
  contract: [
    'Each job has one named state and one action, always in the same place: Stop while making (onStop), otherwise the job’s own action (onAction) or none. The action column keeps the width of the widest action it has held, so nothing moves when a job changes state. A press counts for what the button did when the person went for it: one on its way to Stop as the job fails is not a Try again.',
    'The state words come from messages.chat.jobState; the consumer’s line follows the word (“Waiting · for your yes”, “Making · began 0:41 ago”).',
    'A failed job says why on its own line; a stopped job says it was stopped; a done job keeps its row until the consumer takes it out of `jobs`.',
    'Progress, when given, is drawn as a straight 2 px line while the job is making; without it, the spinning ring alone says it is making. Jobs that differ only in their progress are written by style: no row is drawn again.',
    'Rows are straight and parted by a real border-top hairline; the group around them is the rounded thing.',
    'Never: starts, stops or retries anything itself; invents a state; puts two buttons on a row (the rest is in its menu, from `menu`).',
  ],
  states: [
    { state: 'rest', shows: 'Rows with their signs, words and actions.' },
    { state: 'hover', shows: 'The row takes no fill (its action does); the action one step of fill in 140 ms; a title that is cut says itself whole in a tooltip.' },
    { state: 'focus', shows: 'The focused action’s ring; the row none.' },
    { state: 'loading', shows: 'As many skeleton rows as `loading` says, as tall as a row, while the consumer’s jobs are not known yet.' },
    { state: 'waiting', shows: 'A clock in ink 2, “Waiting” and the consumer’s line (what for); its action (Allow) when the person can unblock it.' },
    { state: 'queued', shows: 'A clock in ink 2, “Queued”.' },
    { state: 'working', shows: 'Making: the ring spinning inside its 20 px box, the progress line when known, Stop.' },
    { state: 'done', shows: 'A tick in the success colour, “Done”, the consumer’s action (Show).' },
    { state: 'failed', shows: 'A warning sign in the danger colour, “Failed”, why under it, the consumer’s action (Try again).' },
    { state: 'stopped', shows: 'A stop sign in ink 3, “Stopped”, the consumer’s action or none.' },
  ],
  keys: [
    { keys: '⇥', does: 'From one row’s action to the next.' },
    { keys: '↵', does: 'Press the focused action.' },
    { keys: 'Space', does: 'Press the focused action.' },
    { keys: '⇧ F10', does: 'The menu of the row whose action has focus, where `menu` gives lines (the Menu key as well).' },
  ],
  pointer: [
    'Press the action: onStop or onAction.',
    'Right click on a row: its menu, where `menu` gives lines; never the browser’s.',
  ],
  touch: [
    'The same component under the touch scope.',
    'Rows at least 56 px, actions 44 px tall, 15 px titles; a long press on a row opens its menu as a sheet of lines.',
  ],
  a11y: {
    role: 'list of listitems; each row’s action a button named with the job (“Stop Square cut”, “Try again, Tall cut”).',
    name: '`label`, default messages.chat.working.',
    says: '“Square cut, Making, began 0:41 ago, 60%.” A state change is said politely once (“Tall cut failed: The font could not be loaded.”).',
    notes: [
      'Progress is a progressbar in the row, named by the job’s title, from 0 to 100.',
      'As a job with the keyboard on its action goes, the keyboard moves to the action of the row that takes its place.',
      'Reduced motion: the ring is still, the word says it.',
    ],
  },
  tokens: [
    '--pu-well',
    '--pu-line',
    '--pu-hairline',
    '--pu-radius-xl',
    '--pu-accent',
    '--pu-success',
    '--pu-danger',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-type',
    '--pu-type-sm',
    '--pu-icon-sm',
    '--pu-duration-spin',
    '--pu-jobs-row',
    '--pu-jobs-sign',
    '--pu-jobs-pad',
    '--pu-jobs-progress',
  ],
  doDont: [
    { do: 'Name every state in words, and say why a job failed.', dont: 'Tell the state by a colour or a spinner alone.' },
    { do: 'Keep the action in the same place, as wide as the widest.', dont: 'Let a row shift when Stop becomes Show.' },
    { do: 'Part the rows with straight lines inside one rounded group.', dont: 'Draw each row as its own rounded well with a line along one edge.' },
  ],
  size: 33353,
};
