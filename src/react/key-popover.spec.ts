import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'KeyPopover',
  family: 'time',
  release: '0.1',
  entry: '/draft',
  exports: [
    'KeyPopover',
    'KeyPopoverProps',
    'KeyEasingSlot',
  ],
  purpose: 'A key’s value, its moment and how it arrives, in a popover beside the key: opened by a double-click on a key, or ↵. Its controls commit as they change; under a finger it is a sheet.',
  anatomy: [
    { part: 'Surface', measure: 'Popover’s: the raised ground, 8 px inset, 248 px wide' },
    { part: 'Head', measure: 'The row’s name (12 px weight 600) and the moment (11 px tabular, ink 3), “0.90 s”; for several keys “3 keyframes” and the row’s name' },
    { part: 'Value', measure: 'A ValueRow in the row’s unit and format, stepping by 1 from 10 up and by 0.01 below; Mixed when the chosen keys differ' },
    { part: 'Time', measure: 'A ValueRow in seconds, step one frame, the first chosen key’s moment; 12f typed is twelve frames' },
    { part: 'Arrives', measure: 'Its word (11 px), then six quick picks of 34 × 28, 4 apart: Linear, Ease out, Ease in, Ease in and out, Hold, Spring, bouncy', note: 'Or what you draw there instead (easing): an EaseRow or an EaseLibrary, handed the keys’ easing, a pick and a preview' },
    { part: 'Touch', measure: 'A sheet fitted to its content, titled by the head’s words; rows 52 px, the picks 44 × 44, 8 apart' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// Anchor: see Menu.
// Commit: see useValue.
// Ease, KeyMove: see Time model.

export function KeyPopover(props: KeyPopoverProps): JSX.Element | null;

export type KeyPopoverProps = {
  /** The row and the keys it shows; several keys share it. */
  row: string;
  keys: readonly string[];
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Beside the first key by default. */
  anchor?: Anchor;
  /** Inside a Timeline: its onKeysCommit. */
  onCommit?(c: Commit<readonly KeyMove[]>): void;
  /**
   * What stands under Arrives in place of the six quick picks: an EaseRow, an EaseLibrary or a control of your own.
   */
  easing?: (slot: KeyEasingSlot) => ReactNode;
};

/** What a part that picks an easing is handed in the popover: the easing the keys arrive with (null when they differ). */
export type KeyEasingSlot = {
  ease: Ease | null;
  onPick(ease: Ease): void;
  onPreview(ease: Ease | null): void;
};`,
  example: `// The Timeline opens it by itself (a double-click or ↵ on a key). Opened from a control of your own, at the key:
function FirstKey({ rows, onKeys }: { rows: readonly TimelineRow[]; onKeys: (c: Commit<readonly KeyMove[]>) => void }) {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(0);
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} rows={rows} onKeysCommit={onKeys}
      head={{ start: <Button tone="quiet" onClick={() => setOpen(true)}>First key</Button> }}>
      <Timeline.Ruler />
      <Timeline.KeyPopover row="opacity" keys={['a']} open={open} onOpenChange={setOpen} />
    </Timeline>
  );
}`,
  contract: [
    'Stands inside a Timeline, which opens one by itself; outside it, or with no such key, it draws nothing.',
    'Built on Popover: focus moves to Value on opening and returns to the key on closing; Esc closes it after a field inside has used its own Esc; a press outside closes it.',
    'Each control commits as it would anywhere, as KeyMove lists through onCommit, or the Timeline’s onKeysCommit when it is left out: the value (labelled “Keyframe value”), the time (“Keyframe time”, moving every chosen key by the same amount, held inside 0 and the length), the easing (“Easing”). With neither, its controls are off. Closing commits nothing.',
    'While a value or a time is scrubbed or stepped the timeline draws it, and hands it to its onKeysInput; Esc goes to its onKeysCancel.',
    'With several keys chosen: the head says how many; Value is Mixed when they differ and a typed value sets them all; Arrives applies to all.',
    'Resting on a quick pick, or focusing it, shows it on the keys in the timeline; leaving puts back what was; a press keeps it.',
    'A key just added shows the easing it was added with: the Timeline’s newKeyEase, linear by default.',
    'Never: an OK button (its controls have already committed).',
  ],
  states: [
    { state: 'rest', shows: 'Closed; the key at rest.' },
    { state: 'focus', shows: 'Value focused with its ring when it opens.' },
    { state: 'mixed', shows: 'Value says Mixed when the chosen keys differ.' },
    { state: 'disabled', shows: 'With no commit to send to: its fields and its picks off.' },
  ],
  keys: [
    { keys: '↵', does: 'On a key of the timeline: open. In a field: keep what was typed. On a quick pick: set it.' },
    { keys: 'Space', does: 'On a quick pick: set it.' },
    { keys: 'Esc', does: 'Close (after a field has put its value back), focus to the key.' },
    { keys: '⇥', does: 'Through Value, Time and the quick picks; past the last, close and go on.' },
  ],
  pointer: [
    'Double-click a key: open beside it.',
    'Rest on a quick pick: the keys wear it; press: kept.',
    'Press outside: close.',
  ],
  touch: [
    'A sheet fitted to its content, titled “Opacity · 0.90 s” or “3 keyframes · Opacity”; Value and Time open the Dial; the quick picks are 44 px targets, 8 apart.',
    'Opened by a tap on a chosen key or by Easing in the timeline’s tools.',
  ],
  a11y: { role: 'dialog: Popover’s, non-modal; under a finger Sheet’s, modal. The quick picks a group of buttons.', name: '“Keyframe of Opacity at 0.90 seconds”, or “3 keyframes of Opacity”.', says: 'Each quick pick by its name (“Ease out”), pressed when every key arrives with it.' },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-asset',
    '--pu-shadow-float',
    '--pu-panel-pad',
    '--pu-type-title',
    '--pu-type-sm',
    '--pu-ink-3',
    '--pu-keypopover-width',
  ],
  doDont: [
    { do: 'Commit each change as it is made.', dont: 'Hold changes until the popover closes.' },
    { do: 'Show the moment in the head, in the ruler’s format.', dont: 'Repeat the row’s name inside every control.' },
  ],
  size: 56234,
};
