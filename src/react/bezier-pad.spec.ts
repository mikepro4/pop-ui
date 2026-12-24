import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'BezierPad',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'BezierPad',
    'BezierPadProps',
  ],
  purpose: 'One curve’s two handles on a square, with their four numbers under it: the pad an EaseRow opens and a StaggerPad draws its pace on. It snaps to thirds of the time and to level, and the keys move it as finely as the pointer does.',
  anatomy: [
    { part: 'Pad', measure: 'As wide as its place, 200 × 132 by default (the ratio kept), 12 px of room inside; the square from 0 to 1 in the ink at 4% with a 1 px ring at 10%' },
    { part: 'Range', measure: 'Values from −0.35 to 1.35, and further where the curve or a handle goes further (0.1 past it), so a handle past the square stays in sight' },
    { part: 'Grid', measure: 'Two upright lines at a third and two thirds of the time: 1 px, the ink at 6%' },
    { part: 'Curve', measure: '1.75 px in ink 1, read every 1.5 px' },
    { part: 'Arms', measure: '1 px in the key colour at 60%, from the corner to its handle' },
    { part: 'Handles', measure: '10 px across (r 5) in the key colour with a 1.5 px ring of black at 55%, on a 22 px target (comfortable 32); 12 px under the pointer; touch: 16 px on 44', note: 'Handles of the path kind (see Handles)' },
    { part: 'Numbers', measure: 'Four Value fields of at most 72 px, 6 apart: x1, y1, x2, y2 with their letters as prefixes; x from 0 to 1, y from −4 to 4, step 0.01', note: 'Two a row where the pad is under 300 px wide, and under a finger' },
  ],
  api: `import type { JSX, Ref } from 'react';
// Ease: see Time model.
// Commit: see useValue.
// MenuEntry: see Menu.

export function BezierPad(props: BezierPadProps): JSX.Element;

export type BezierPadProps = {
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see \`ValueEvents.onCommit\` (return \`false\` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** Its accessible name. Default "Curve". */
  label?: string;
  /** Snap to thirds and level within 6 px. Default true; ⌃ frees one drag. */
  snap?: boolean;
  /** The four numbers under the pad. Default true. */
  numbers?: boolean;
  /** Several curves at once: the pad stands empty and says so. */
  mixed?: boolean;
  /** Its right-click menu; a default is given; false: none of its own. */
  menu?: readonly MenuEntry[] | false;
  /** Which easings may be pasted here, or set by a line of its own menu. Left out, every one. */
  allows?(ease: Ease): boolean;
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};`,
  example: `function Curve() {
  const [ease, setEase] = useState<Ease>('cubic-bezier(0.65, 0, 0.35, 1)');
  const history = useHistory();
  return (
    <BezierPad ease={ease} onInput={setEase} onCancel={setEase}
      onCommit={(c) => { setEase(c.value); history.record(c, setEase); }} />
  );
}`,
  contract: [
    'A handle drag (usePointerDrag, units of the pad, the scale divided out) moves x within 0 to 1 and y within −4 to 4; onInput each frame with the spelled curve (four decimals); one onCommit on release (gesture "drag:n", labelled by `label`, default “Curve”); Esc cancels.',
    'Snapping (default on): x to a third or two thirds of the time, y to the level of its own key (0 for the first handle, 1 for the second) within 6 px; ⌃ held during a drag frees it.',
    'Keys on a handle: arrows 0.01, ⇧ 0.1, ⌥ 0.001; ← → move x, ↑ ↓ move y; each press one commit, a held key one commit on key up.',
    'The four numbers are Values: each typed, scrubbed or stepped change is one commit of the whole curve.',
    'A spring, steps, hold, a curve through points or a smooth one: the curve is drawn without handles, and an 11 px line stands where the numbers were and says what it is (“A spring: set it by its feel”). A straight line has its handles, in the corners.',
    '`allows` says of an easing whether it may be set here by a paste or by a line of its menu: where one may not, the line is not there, and pasted it is said to be nothing to paste. A curve made with the handles or the numbers is told as ever, for your onCommit to refuse.',
    'Never: a curve whose x goes outside 0 to 1 (a time going back); a commit per move.',
  ],
  states: [
    { state: 'rest', shows: 'The curve, its arms and handles in the key colour, the numbers under it.' },
    { state: 'hover', shows: 'A handle grows to 12 px; the arrow.' },
    { state: 'pressed', shows: 'The handle held fills ink 1; the arrow kept.' },
    { state: 'focus', shows: 'A focused handle: an even 1.5 px accent ring round it.' },
    { state: 'dragging', shows: 'The curve and the numbers follow at once; the snap’s line in the accent while it holds.' },
    { state: 'disabled', shows: 'At 40%, no drag; the reason in words under it, and as its description.' },
    { state: 'mixed', shows: 'The pad stands empty and says “Mixed”.' },
  ],
  keys: [
    { keys: '← →', does: 'On a handle: its time by 0.01 (⇧ 0.1, ⌥ 0.001).' },
    { keys: '↑ ↓', does: 'On a handle: its value by 0.01 (⇧ 0.1, ⌥ 0.001).' },
    { keys: '⇥', does: 'The first handle, the second, then the four numbers (whose keys are Value’s).' },
    { keys: 'Esc', does: 'During a drag, or while an arrow is held: cancel it.' },
    { keys: '⌃ ⌘ C', does: 'On a handle: copy the easing.' },
    { keys: '⌃ ⌘ V', does: 'On a handle: paste an easing, one commit.' },
    { keys: '⇧ F10', does: 'On a handle: the easing’s menu.' },
  ],
  pointer: [
    'Drag a handle: the curve follows; snapping to thirds and level; ⌃ held during the drag frees it.',
    'Double-click a handle: back to its key’s corner (a straight arm), one commit.',
    'Right click on the pad: Copy easing, Paste easing, Copy as CSS, a separator, Linear, Hold; none with menu={false}. On a number: the number’s own menu.',
  ],
  touch: [
    'Handles 16 px drawn on 44 px targets; the numbers, two a row, open the Dial.',
    'A second finger during a handle’s drag cancels it.',
    'A long press on the pad: its menu.',
  ],
  a11y: {
    role: 'A group named by `label`; each handle a slider of two values said together (role slider with aria-valuetext).',
    name: '“Handle leaving the keyframe before” and “Handle arriving at the keyframe” (messages.ease).',
    says: 'A handle’s value as “time 0.16, value 1.00”; after a drag the same words in a polite live region.',
    notes: [
      'A slider’s aria-valuenow is the handle’s time, from 0 to 1; its value is in aria-valuetext beside it.',
    ],
  },
  tokens: [
    '--pu-key',
    '--pu-ink-1',
    '--pu-focus-ring',
    '--pu-accent',
    '--pu-bezierpad-handle',
    '--pu-bezierpad-box',
    '--pu-bezierpad-grid',
  ],
  doDont: [
    { do: 'Give the same change by the four numbers and the keys as by the handles.', dont: 'Leave a curve that can only be dragged.' },
    { do: 'Store the spelled curve on the commit.', dont: 'Store the handles’ pixels.' },
  ],
  size: 52766,
};
