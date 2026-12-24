import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Talk',
  family: 'chat',
  release: '0.3',
  entry: '/draft',
  exports: [
    'Talk',
    'TurnState',
    'Attachment',
    'ChangeLine',
    'Turn',
    'TalkHandlers',
    'TalkProps',
    'nextOf',
  ],
  purpose: 'The list of turns, kept at the latest while the reader is there: what the person said, an answer with what changed and one Undo, a long answer that folds, a question with its replies, an answer that failed or was stopped with the way on, and the turns of work (steps, choices, jobs) drawn by their own parts. Away from the end it stays still while an answer arrives, and a screen reader hears each finished answer once.',
  anatomy: [
    { part: 'List', measure: 'A column, 16 px between turns; 14 px top, 12 px sides, 12 px bottom' },
    { part: 'Said', measure: 'At the end side, at most 86% wide; the third fill, corners 12 12 4 12, 7 × 10 px padding; the reading size 12.5 px at 1.5', note: 'What went with it as chips (24 px) over it; “Back to here” (24 px, quiet) at its start side on hover or focus, out of the flow, so nothing moves' },
    { part: 'Answer', measure: 'Its text at the reading size, ink at 86%; change lines 26 px tall (a tick in the success colour, the label cut, where at 11 px in ink 3), parted by straight hairlines; the undo line 24 px: “3 changes, one step” at 11 px and Undo this (24 px, the well)' },
    { part: 'Fold', measure: 'An answer taller than 12 lines is held at 12 lines with a fade over its last 3 em; “Show all of it” (24 px, quiet) under it; open, “Show less”' },
    { part: 'Arriving', measure: 'After the last word a 6 px dot in ink 3 that breathes once a second (still under reduced motion)' },
    { part: 'Question', measure: 'Replies as rows 30 px tall on the well, radius 8, 4 px apart, each with an 18 px number tile; “Or type your own answer.” at 11 px under them' },
    { part: 'Failed or stopped', measure: 'The answer’s end in a box (radius 10, padding 10 10 10 12): failed on the danger soft ground with a 12 px warning in the danger colour, stopped on the well with a stop sign; its reason in one sentence; Try again or Go on, and Undo what was done, as 24 px buttons' },
    { part: 'Foot', measure: 'Copy (24 px IconButton), the steps folded (“4 steps”), the time taken and the consumer’s short foot text at 11 px in ink 3, tabular', note: 'Quiet (hidden) until the answer is hovered or focused, except on the last answer' },
    { part: 'Latest', measure: 'A 24 px pill, an arrow down and “Latest”, in the middle of the list’s foot and 8 px over it, out of the flow', note: 'Shown only when the reader is away from the end and something new has come' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// WorkStep: see Steps.
// Suggestion: see Suggestions.
// RestOption: see RestOptions.
// Job: see JobRows.
// MenuEntry: see Menu.
// RenderProp: see Value.

/** A talk in its turns. It goes along with the newest words as long as the person does, and stands still otherwise. */
export function Talk(props: TalkProps): JSX.Element;

/** An answer arrives, and then it has one of three ends. */
export type TurnState = 'arriving' | 'done' | 'failed' | 'stopped';

/** What was sent along with the person's words, drawn as a chip: \`thumb\`, or else \`icon\`, and then its label. */
export type Attachment = {
  id: string;
  label: string;
  icon?: ReactNode;
  thumb?: ReactNode;
};

/** A single thing that is different since an answer: what it is called, and where it is. */
export type ChangeLine = {
  id: string;
  label: string;
  where?: string;
};

/**
 * One turn of a talk. Its \`id\` is its own for as long as it lives: by it the talk tells what has come from what was here.
 * Given another \`id\` it is another turn: the person who has just sent it is taken down to it once more, and an answer is
 * heard twice. So a turn that a server names later keeps the \`id\` it came with.
 */
export type Turn = {
  kind: 'said';
  id: string;
  text: string;
  attachments?: readonly Attachment[];
} | {
  kind: 'answer';
  id: string;
  by: string;
  state: TurnState;
  text: string;
  changes?: readonly ChangeLine[];
  undoable?: boolean;
  undone?: boolean;
  /** For an answer that did not finish: why, and what has become of its work. */
  reason?: string;
  took?: string;
  foot?: string;
  steps?: readonly WorkStep[];
  /** What could be said after it (\`nextOf\`). The package has none of its own to add. */
  next?: readonly Suggestion[];
} | {
  kind: 'question';
  id: string;
  by: string;
  text: string;
  replies: readonly string[];
  answered?: string;
} | {
  kind: 'steps';
  id: string;
  steps: readonly WorkStep[];
  startedAt?: number;
  title?: string;
} | {
  kind: 'choices';
  id: string;
  by: string;
  text: string;
  options: readonly RestOption[];
  kept?: string | null;
  note?: string;
  next?: readonly Suggestion[];
} | {
  kind: 'jobs';
  id: string;
  by: string;
  text: string;
  jobs: readonly Job[];
  next?: readonly Suggestion[];
} | {
  kind: 'custom';
  id: string;
  label: string;
  render(): ReactNode;
  next?: readonly Suggestion[];
};

/** What is called for a press in the talk, the id of the turn first. Only other turns, handed in, change what is seen. */
export type TalkHandlers = {
  onBackTo?(turn: string): void;
  onUndo?(turn: string): void;
  onRedo?(turn: string): void;
  onRetry?(turn: string): void;
  onGoOn?(turn: string): void;
  onReply?(turn: string, reply: string): void;
  onGoTo?(turn: string, change: ChangeLine): void;
  onStop?(turn: string): void;
  onPreview?(turn: string, option: RestOption | null): void;
  onKeep?(turn: string, option: RestOption): void;
  onUnkeep?(turn: string): void;
  onRefer?(turn: string, option: RestOption): void;
  onJobStop?(turn: string, job: string): void;
  onJobAction?(turn: string, job: string): void;
  /** Told once the text is on the clipboard, never when the browser refused it. */
  onCopy?(turn: string, text: string): void;
};

export type TalkProps = TalkHandlers & {
  /** The turns of one talk, the oldest first. Another talk is another \`Talk\`: give each a \`key\`, or a turn of one is taken
   *  for the turn of the other that has the same \`id\`. */
  turns: readonly Turn[];
  /** What assistive technology calls the list. Left out, it is \`messages.chat.chat\`. */
  label?: string;
  /** What to draw before anybody has said anything. There is no start of the package's own. */
  empty?: ReactNode;
  /** An answer longer than this many lines is held at them. Default 12. */
  foldAt?: number;
  /** Draws the words of whoever answers, for a consumer who reads more in them than the talk does (talk-text.ts). It is
   *  asked once for the same words: another function in its place draws no turn again. What it throws takes the whole
   *  talk with it, up to the nearest error boundary of the page: catch in it what a half written text can do. */
  renderText?(text: string, turn: string): ReactNode;
  /** Adds lines at the end of a turn's menu. With \`false\` that turn has no menu at all. (On a link in a turn the browser
   *  shows its own, which copies the address or opens it.) */
  menu?(turn: Turn): readonly MenuEntry[] | false;
  /** The turns are on their way: three skeletons stand for them until the first is here. */
  loading?: boolean;
  /** The list itself, which scrolls. */
  ref?: Ref<HTMLDivElement>;
  render?: RenderProp<{
    arriving: boolean;
  }>;
};

/**
 * What to offer under a talk: what came with its newest turn, and only that. Once the person has spoken, while an
 * answer is on its way, and after one that failed or was stopped, it is an empty list.
 */
export function nextOf(turns: readonly Turn[]): readonly Suggestion[];`,
  example: `function Thread() {
  const [turns, setTurns] = useState<readonly Turn[]>([
    { kind: 'said', id: 't1', text: 'Make the opening calmer.' },
    { kind: 'answer', id: 't2', by: 'Ada', state: 'done', text: 'The first scene now eases in over a second.',
      changes: [{ id: 'c1', label: 'Slowed the title to 4 s', where: 'Scene 1' }], undoable: true, took: '19 s',
      next: [{ id: 'n1', text: 'Ease the ending the same way', why: 'The ending still cuts in at once.' }] },
  ]);
  const mark = (id: string, undone: boolean) =>
    setTurns((all) => all.map((t) => (t.id === id && t.kind === 'answer' ? { ...t, undone } : t)));
  return <Talk turns={turns} onUndo={(id) => mark(id, true)} onRedo={(id) => mark(id, false)} />;
}`,
  contract: [
    'Controlled: the turns come in and Talk draws them; it never adds, removes, reorders or edits a turn itself. Every press is told by its handler with the turn’s id, and a control whose handler is not given is not drawn.',
    'Kept at the latest only while the reader is there: within 40 px of the end, whatever comes keeps the end in view, also when the window is made lower; scrolled up, nothing moves, and “Latest” appears to go down. Nothing moves either while a press is held on the talk or a menu is open on a turn. A new said turn always brings the end into view (the person just sent it).',
    'A turn is known by its id: keep it while the text grows, and what a person has selected in it stays selected. The fold is measured once the turn is done, never while it arrives; an answer that is done in view stays open, and folds once it has left the view.',
    'A screen reader hears each finished answer once: the list is a log with aria-live off and aria-busy while a turn arrives; a separate polite live region says messages.chat.said(by) and the text when the turn becomes done, failed or stopped (with its reason), never a token at a time.',
    'An answer that changed something is one step: Undo this calls onUndo(turn), and with undone it reads Redo this (onRedo) and its lines are struck through. Its changes are drawn once it has ended.',
    '“Back to here” on a said turn calls onBackTo(turn): what that means (the piece back to before it, the message back in the field, later turns folded away) is the consumer’s.',
    'Failed and stopped are an answer’s own end: its `reason`, or messages.chat.ended when none is given, Try again (onRetry) or Go on (onGoOn), and Undo what was done (onUndo) when the answer is undoable.',
    'Steps, choices and jobs turns are drawn by Steps, ChoiceTurn and JobRows with the handlers given here; a custom turn is drawn by its own render and named by its label.',
    'Suggestions are never drawn by the talk: nextOf(turns) gives the last turn’s next when that turn is done (an answer, choices, jobs or a custom turn), and nothing in every other case, for the Suggestions above the field.',
    'Copy writes the turn’s text to the clipboard (navigator.clipboard) and swaps the icon to a tick for 1.4 s; onCopy is told. Where the browser refuses, a warning stands there for 4 s and the text is left selected.',
    'The default renderText draws paragraphs (a blank line between) and values in backticks as quiet chips; nothing else is interpreted: no links, no markup, no HTML. A consumer with markdown passes renderText.',
    'A right click on a turn opens its menu: Copy (what is selected, else the whole text), Back to here on a said turn, Undo this or Redo this, then `menu`; on a change line Go to it comes first, on a reply Send it. A choice has its own menu, and a link in a turn the browser’s.',
    'Never: fetches, streams or parses a model’s output; reads the clock except for the steps’ seconds; scrolls the reader away from what they are reading, unless they have just said something.',
  ],
  states: [
    { state: 'rest', shows: 'The turns; the answers’ feet quiet but the last one’s.' },
    { state: 'hover', shows: 'A said turn shows Back to here at its start side; an answer shows its foot; a change line takes the well in 140 ms.' },
    { state: 'focus', shows: 'The list itself can be focused (one tab stop) and scrolls by keys; a focused control inside a turn shows its ring and brings its turn’s quiet parts out.' },
    { state: 'loading', shows: 'Three skeleton turns (a said turn and two answers of two and four lines), still under reduced motion; the list says aria-busy.' },
    { state: 'arriving', shows: 'An answer growing at its end with the breathing dot after the last word; data-arriving on the list; the foot is not drawn until it is done.' },
    { state: 'done', shows: 'The answer whole, with its changes, undo line and foot; folded at 12 lines when longer.' },
    { state: 'failed', shows: 'The answer’s end on the danger soft ground: the warning, its reason, Try again and Undo what was done.' },
    { state: 'stopped', shows: 'The answer’s end on the well: the stop sign, “Stopped after 2 of 4 steps. What was done stays.” (the consumer’s words), Go on and Undo what was done.' },
    { state: 'empty', shows: 'No turns: `empty` (the consumer’s start), or nothing.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'With the keyboard in the list: scroll by a line.' },
    { keys: 'PgUp PgDn', does: 'With the keyboard in the list: scroll by a screen.' },
    { keys: 'Home', does: 'With the keyboard in the list: the first turn.' },
    { keys: 'End', does: 'With the keyboard in the list: the latest, and following again.' },
    { keys: '⇥', does: 'Through the controls of the turns, in order (change lines, Undo this, replies, Copy).' },
    { keys: '↵', does: 'On a reply: send it (onReply). On a change line: go to it (onGoTo).' },
    { keys: '⇧ F10', does: 'With the keyboard in a turn: its menu; the Menu key does the same. On a link it is the browser’s.' },
  ],
  pointer: [
    'Press a change line: onGoTo; press a reply: onReply; press Undo this, Try again, Go on, Back to here: their handlers.',
    'Wheel and two fingers scroll the list; scrolling away from the end stops following until the reader is back within 40 px.',
    'Press “Latest”: the end, and following again.',
    'Drag across text: selects it as text.',
    'Right click on a turn: its menu at the pointer.',
  ],
  touch: [
    'Text at 15 px; change lines, replies and buttons 44 px tall; Back to here and the foot always shown (no hover).',
    'A long press on a turn opens its menu as a sheet of lines; on its words it selects them, and on a link it is the phone’s own menu.',
  ],
  a11y: {
    role: 'log (aria-live off, aria-busy while an answer arrives or `loading`), one tab stop, holding one article per turn; a visually hidden polite live region beside it for finished answers.',
    name: '`label`, default messages.chat.chat; each article “You said” (messages.chat.you) or messages.chat.said(by) (“Ada said”), messages.chat.answering(by) while it arrives, a custom turn its label.',
    says: 'When an answer is done: “Ada said: The first scene now eases in over a second. 1 change.” Failed: its reason. Nothing while it arrives but aria-busy.',
    notes: [
      'Change lines are buttons named “Slowed the title to 4 s, Scene 1: go to it” (messages.chat.goTo).',
      'The fold is a disclosure (aria-expanded on Show all of it); the folded text stays in the accessible tree, so a screen reader reads it whole.',
      'Reduced motion: the arriving dot does not breathe; following the end jumps instead of scrolling smoothly.',
    ],
  },
  tokens: [
    '--pu-fill-3',
    '--pu-well',
    '--pu-well-hover',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-success',
    '--pu-danger',
    '--pu-danger-soft',
    '--pu-line',
    '--pu-hairline',
    '--pu-radius-asset',
    '--pu-radius-xl',
    '--pu-radius-control',
    '--pu-corner-shape',
    '--pu-control-sm',
    '--pu-type',
    '--pu-type-sm',
    '--pu-font-mono',
    '--pu-icon-sm',
    '--pu-duration-fast',
    '--pu-duration-pulse',
    '--pu-focus-ring',
    '--pu-talk-type',
    '--pu-talk-leading',
    '--pu-talk-gap',
    '--pu-talk-pad',
    '--pu-talk-said-max',
    '--pu-talk-said-radius',
    '--pu-talk-change',
    '--pu-talk-reply',
    '--pu-talk-answer-ink',
    '--pu-talk-follow',
    '--pu-talk-lines',
    '--pu-talk-acts',
    '--pu-talk-back',
    '--pu-talk-back-place',
    '--pu-talk-back-press',
    '--pu-talk-said-areas',
    '--pu-talk-said-corner',
  ],
  doDont: [
    { do: 'Keep the reader where they are while an answer arrives; follow the end only when they are at it.', dont: 'Jump to the end on every token: a long report cannot be read while it is written.' },
    { do: 'Announce an answer once, when it is done.', dont: 'Leave the log polite: a screen reader would read every token.' },
    { do: 'Make an answer one step: one Undo for all it changed.', dont: 'Offer an undo per change line: the person asked for one thing.' },
    { do: 'End a failed answer in place, with the way on.', dont: 'Show a toast or a dialog for a failed answer, away from where it was asked.' },
  ],
  size: 50259,
};
