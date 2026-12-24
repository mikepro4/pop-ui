import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useHistory',
  family: 'hooks',
  release: '0.1',
  entry: '/react',
  exports: [
    'useHistory',
    'Step',
    'History',
    'HistoryOptions',
    'UndoStep',
  ],
  purpose: 'An undo stack made of commits: one step a gesture, each named, for a consumer that has no history of its own. A consumer with its own commands sends its commits there instead.',
  anatomy: [
    { part: 'Steps', measure: 'A list of { label, undo, redo, gesture }, with an index; at most `limit` (default 100), the oldest dropped' },
    { part: 'Joining', measure: 'A step whose gesture equals the last step’s joins it: the first from, the last value' },
    { part: 'Keys', measure: '⌘ Z and ⇧ ⌘ Z (Ctrl Z, Ctrl Shift Z and Ctrl Y off a Mac), when `keys` is given' },
    { part: 'Live region', measure: 'Says messages.undo(label) or messages.redo(label) after each' },
  ],
  api: `import type { RefObject } from 'react';
// Commit: see useValue.

export function useHistory(options?: HistoryOptions): History;

export type Step = {
  label: string;
  undo(): void;
  redo(): void;
  gesture?: string;
};

export type History = {
  /** Adds a step after the current one and drops every step after it. A step of the last step's gesture joins it. Gives
   *  back the undo of this step alone. */
  push(step: Step): UndoStep;
  /** A step made from a commit: undo applies from, redo applies value; labelled by the commit. Gives back the undo of
   *  this step alone. */
  record<T>(commit: Commit<T>, apply: (value: T) => void): UndoStep;
  undo(): Step | null;
  redo(): Step | null;
  canUndo: boolean;
  canRedo: boolean;
  /** "Glow": for the button's tooltip, "Undo Glow". */
  undoLabel: string | null;
  redoLabel: string | null;
  steps: readonly Step[];
  /** How many steps are done: steps before it can be undone, steps from it on can be redone. */
  index: number;
  clear(): void;
};

export type HistoryOptions = {
  /** The most steps kept; the oldest are dropped. Default 100. */
  limit?: number;
  /** Bind the undo keys: on the whole document (true) or while focus is inside the element. In a modal layer (a Dialog, a
   *  modal Sheet) the document's take back what was done since it opened, and nothing that waits under it. */
  keys?: boolean | RefObject<HTMLElement | null>;
};

/**
 * Undoes one step, that very one, and says whether it did. False, with nothing changed, while other steps are done over
 * it, and once it has been undone some other way or is no longer kept. For a toast's Undo: \`history.undo\` would undo
 * whatever came last.
 *
 * What a server has to hear goes in the step's own \`undo\` and \`redo\`: ⌘ Z runs them after a later change too, and once the
 * toast has left. Where the act changed the very value that is typed over, ⌘ Z gives the act's value back, and the older
 * one is out of reach.
 */
export type UndoStep = () => boolean;`,
  example: `function GlowWithUndo() {
  const [glow, setGlow] = useState(0.4);
  const history = useHistory({ keys: true });
  return (
    <>
      <ValueRow label="Glow" value={glow} min={0} max={2} step={0.01} resetValue={0}
        onInput={setGlow} onCancel={setGlow}
        onCommit={(c) => { setGlow(c.value); history.record(c, setGlow); }} />
      <button type="button" disabled={!history.canUndo} onClick={() => history.undo()}>
        {history.undoLabel ? 'Undo ' + history.undoLabel : 'Undo'}
      </button>
    </>
  );
}`,
  contract: [
    'push adds a step after the current one and drops every step after it (no branches). push and record give back the undo of that very step, for a toast’s Undo.',
    'record(commit, apply) makes the step { label: commit.label, gesture: commit.gesture, undo: () => apply(commit.from), redo: () => apply(commit.value) }.',
    'A step with the same gesture as the last one joins it (a run of the Dial’s plus presses, a held key): one step, the first from, the last value.',
    'undo and redo call the step’s function and return the step; null when there is none. A commit recorded while they run is not a new step.',
    'With keys: ⌘ Z undoes and ⇧ ⌘ Z redoes (Ctrl on Windows and Linux, and Ctrl Y). An editable text that has the keyboard keeps them for its own undo; a POP UI field with nothing uncommitted passes them on.',
    'It holds no document, sends nothing and is not shared between people: a consumer with commands or collaboration keeps its own history and gives it commits.',
    'The consumer re-renders once per push, undo, redo or clear (commit rate, never per move).',
    'Never: stores inputs; makes a step for a view change (zoom, scroll, selection) unless the consumer pushes one.',
  ],
  states: [],
  keys: [
    { keys: '⌘ Z', does: 'Undo, with `keys`: from anywhere in the document (true), or while focus is inside the element whose ref is given.' },
    { keys: '⇧ ⌘ Z', does: 'Redo, from the same places.' },
    { keys: '⌘ Y', does: 'Redo as well on Windows and Linux (Ctrl Y); not on a Mac.' },
  ],
  pointer: [
    'None: the consumer draws Undo and Redo buttons from canUndo, canRedo and the labels.',
  ],
  touch: [
    'The same hook. A phone has no ⌘ Z, so draw the Undo and Redo buttons there.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: '“Undo Glow” and “Redo Glow” in a polite live region after each.',
    notes: [
      'The labels are the commits’ labels: a consumer names its steps by naming its values.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Record commits, never inputs.', dont: 'Push a step from onInput: a drag would fill the stack.' },
    { do: 'Use the consumer’s own history where it has one (commands, collaboration).', dont: 'Keep two histories that both answer ⌘ Z.' },
  ],
  size: 4438,
};
