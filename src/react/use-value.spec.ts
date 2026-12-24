import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'useValue',
  family: 'hooks',
  release: '0.0',
  entry: '/react',
  exports: [
    'useValue',
    'Commit',
    'GestureKind',
    'ValueEvents',
    'ValueSpec',
    'PointerHandlers',
    'UseValueOptions',
    'UseValue',
    'Messages',
    'MESSAGES',
    'MessagesProvider',
    'HoldCommits',
    'HOLD_MOST',
    'HoldCommitsProps',
    'keepEdits',
  ],
  purpose: 'The value contract as one hook: a scrub on a name or a letter, a drag along a track, the keys, typed sums and units, reset, and the three moments of every change (input while a gesture goes on, one commit when it ends, a cancel on Esc). Value, ValueRow and the Dial are built on it, and anybody can build their own control on it.',
  anatomy: [
    { part: 'scrubProps', measure: 'Pointer handlers and onDoubleClick for a name or a prefix: 1 step per 2 px (pixelsPerStep), 3 px of slop for a mouse or pen, 8 for a finger', note: 'The travel is divided by the scale the element is shown at' },
    { part: 'trackProps', measure: 'Pointer handlers, keys and onDoubleClick for a track: the value moves by the travel’s share of the element’s width times the range' },
    { part: 'inputProps', measure: 'The text shown, focus (selects all, remembers the value on entry), change (a draft), blur (commits), keys (↵, ⇥, Esc, ↑ ↓, PgUp, PgDn, ⌘ Z)' },
    { part: 'onKeyDown(event, across)', measure: 'The keys for an element of the consumer’s own; across makes ← → step as well' },
    { part: 'reset, set, cancel', measure: 'reset commits resetValue (gesture “reset”); set commits a value of its own (gesture “set”); cancel ends a live gesture as Esc does' },
    { part: 'shown, said, scrubbing, dragging', measure: 'The number as written (format, or the precision); the number with its unit’s name, for aria-valuetext; true while a scrub, or a drag along a track, goes on (set at its start and end only)' },
    { part: 'Messages', measure: 'Every built-in word of POP UI in one object, replaceable through MessagesProvider' },
  ],
  api: `import type { InputHTMLAttributes, JSX, KeyboardEvent, PointerEvent, ReactNode } from 'react';
// EaseMessages: see EaseLibrary.
// TimelineMessages: see Timeline.
// PictureMessages: see Lights.
// FrameMessages: see EditorShell.
// InspectorMessages: see Inspector.
// KeyMessages: see KeyHint.
// LayersMessages: see Layers.
// LookingMessages: see RestOptions.
// ChoiceMessages: see Select.
// ListsMessages: see Chips.
// MomentsMessages: see Markers and work area.
// NumbersMessages: see Pair.
// ColourMessages: see ColourPicker.
// PaletteMessages: see Palette.
// FeedbackMessages: see Readiness.
// PicturesMessages: see PictureField.
// MotionMessages: see StaggerPad.
// OverlaysMessages: see Toast.
// CommandMessages: see Command palette.
// ChatMessages: see Chat.
// ScenesMessages: see Scenes and acts.
// PlacesMessages: see SideNav.
// CanvasMessages: see View.
// TransitionsMessages: see TransitionLane.

export function useValue(options: UseValueOptions): UseValue;

/** One shape of commit for every component: a value, key moves, a light, a handle, a transform, an easing. */
export type Commit<T> = {
  value: T;
  /** The value when the gesture began. */
  from: T;
  /** The gesture's id, "scrub:12": its kind, a colon and a count. */
  gesture: string;
  /** What changed, in words a history can show: "Glow". */
  label: string;
};

/** The kinds of gesture a gesture id starts with. */
export type GestureKind = 'scrub' | 'drag' | 'key' | 'type' | 'reset' | 'step' | 'dial' | 'flick' | 'pad' | 'menu' | 'set' | 'rest';

/**
 * What a part tells of a value. One that stays in its place while what it edits changes (an inspector's row, and another
 * layer chosen) is given a \`key\` that names the thing, and not only the property, for two things may have the same number;
 * and what it tells is written to the thing it was drawn with, not to whatever is chosen by then:
 * \`<ValueRow key={layer.id + ' glow'} value={layer.glow} onCommit={(c) => setGlow(layer.id, c)} … />\`. An application that
 * chooses, removes or closes something by itself, or hears a press before the part does, calls \`keepEdits()\` first: what is
 * typed, and what a \`Dial\` goes on with, is kept then.
 */
export type ValueEvents<T> = {
  /**
   * Every move of a gesture: draw it, show others a ghost, store nothing. A part follows what you give it, at once:
   * if your store answers an input later than the next frame, the part draws that older value when it comes. Keep the
   * value you were last handed locally until your store answers, or leave inputs unanswered and apply the commit.
   */
  onInput?: (value: T, gesture: string) => void;
  /**
   * Once, when the gesture ends: one undo step, one command. By default a part follows what you give it, at once: if
   * your store applies a commit later than the next frame, a quick second gesture begins from the old value, and the
   * control goes back until the commit lands. Then wrap those parts in \`<HoldCommits>\`: inside it a part keeps its
   * commit, and begins its next gesture from it, for up to 400 ms while you give nothing new; the first different
   * value you give is drawn. An answer that leaves your value as it was (a limit you were already at, a rounding back,
   * a refusal) looks like silence to it: return \`false\` from \`onCommit\` for it, and the part goes back at once.
   *
   * Bind it to the thing that is drawn, and choose another thing at the click, as the package's lists do: chosen as the
   * pointer goes down, the next thing is drawn before what was typed for the last one is kept, and is renamed in its
   * place. A name may come for a thing that is gone: its adding was undone while the name was typed. Ignore it, or ⇧ ⌘ Z
   * cannot bring the thing back.
   */
  onCommit: (commit: Commit<T>) => void;
  /**
   * Esc, a lost pointer, or a gesture that came back where it began: put back \`from\`; nothing was committed. Inside
   * \`<HoldCommits>\`, a gesture begun from a commit you have not taken yet hands back what you gave as it began (or that
   * commit, once it has landed): never a value you have not accepted, however late the cancel.
   */
  onCancel?: (from: T, gesture: string) => void;
};

export type ValueSpec = {
  label: string;
  value: number;
  step: number;
  /** What a double-click on the name, Reset and the menu return to. Not defaultValue. NaN: there is nothing to go back to,
   *  and Reset is off. */
  resetValue: number;
  min?: number;
  max?: number;
  /** Written after the number: "px", "s", "%", "°". */
  unit?: string;
  /** Typed units turned into this value's unit: { ms: 0.001 } for a value in seconds. Added to the built-in ones. */
  units?: Readonly<Record<string, number>>;
  /** Decimals kept. Default: the step's decimals plus one. */
  precision?: number;
  format?: (value: number) => string;
};

export type PointerHandlers = {
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onPointerMove(event: PointerEvent<HTMLElement>): void;
  onPointerUp(event: PointerEvent<HTMLElement>): void;
  onPointerCancel(event: PointerEvent<HTMLElement>): void;
  onLostPointerCapture(event: PointerEvent<HTMLElement>): void;
};

export type UseValueOptions = ValueSpec & ValueEvents<number> & {
  disabled?: boolean;
  /** Several numbers at once, \`value\` one of them. A number typed, a reset or a paste sets them all, also when it is the
   *  one \`value\` has. */
  mixed?: boolean;
  /** Pixels of scrub for one step. Default 2. */
  pixelsPerStep?: number;
  /**
   * Called whenever a gesture shows a value without asking React to render: each move, each key step, a cancel.
   * For a part that writes the number (or a fill) to its own elements by ref, as the hook does for the field.
   */
  draw?: (value: number, written: string) => void;
};

export type UseValue = {
  /**
   * The value to draw: the one given; inside \`<HoldCommits>\`, for a moment the hook's own commit while the application
   * is silent about it (a store that applies commits late). A gesture begins from it. See \`onCommit\`.
   */
  value: number;
  /** True from the moment a scrub passes its slop to its end; set at those two moments only. */
  scrubbing: boolean;
  /** True from the moment a track drag passes its slop to its end; set at those two moments only. */
  dragging: boolean;
  /** The number as written; empty when mixed or when the value is not a finite number. */
  shown: string;
  /** The number with its unit's name: "0.64 seconds". For aria-valuetext. messages.noValue when the value is not a finite number. */
  said: string;
  /** On a name or a letter. */
  scrubProps: PointerHandlers & {
    onDoubleClick(): void;
  };
  /** On a track. */
  trackProps: PointerHandlers & {
    onDoubleClick(): void;
    onKeyDown(event: KeyboardEvent<HTMLElement>): void;
    onKeyUp(event: KeyboardEvent<HTMLElement>): void;
  };
  /** On the input of a field. */
  inputProps: InputHTMLAttributes<HTMLInputElement> & {
    ref: (element: HTMLInputElement | null) => void;
  };
  /** The keys, for an element of your own; \`across\` makes ← → step as well, and Home and End go to the limits. */
  onKeyDown(event: KeyboardEvent<HTMLElement>, across?: boolean): void;
  /** Commits resetValue (gesture "reset"). */
  reset(): void;
  /** A commit of its own: gesture "set", or the kind given ("menu" for a line of a menu). */
  set(value: number, label?: string, kind?: GestureKind): void;
  /** Ends a live gesture as Esc does. */
  cancel(): void;
};

export type Messages = {
  mixed: string;
  /** Said of a value that is not a finite number (the field shows a dash). */
  noValue: string;
  loading: string;
  addKeyframe: string;
  deleteKeyframe: string;
  keysElsewhere: string;
  /** Said of a value with a key at this moment. */
  keyHere: string;
  /** Said of a value that is not at its reset value. */
  changed: string;
  resetToDefault: string;
  copyValue: string;
  pasteValue: string;
  linkedTo: (name: string) => string;
  reset: (label: string) => string;
  notANumber: string;
  done: string;
  back: string;
  fine: (factor: number) => string;
  outOfRange: (min: number, max: number, set: number) => string;
  /** A part's own menu, by the part's name: "Glow menu". */
  menuOf: (label: string) => string;
  undo: (label: string) => string;
  redo: (label: string) => string;
  /** The word on a reset button. */
  resetWord: string;
  /** A close button's name (a popover's head). */
  close: string;
  /** The name of a sheet's grabber, a slider through its resting heights. */
  resizeSheet: string;
  /** A sheet's resting heights, as the grabber says them. */
  detents: Readonly<Record<'peek' | 'half' | 'full' | 'fit' | 'closed', string>>;
  /** A dial's step buttons: "Less glow by 0.01", "More glow by 0.01". */
  less: (label: string, by: string) => string;
  more: (label: string, by: string) => string;
  /** A dial's figure: what it is and what a press does. */
  dialFigure: (label: string, said: string) => string;
  /** The chip shown while a dial moves finely: "Fine × 0.1". */
  fineChip: (factor: number) => string;
  /** The number pad's line under its figure: the range and what the value was. */
  padRange: (min: string, max: string, was: string) => string;
  /** The number pad's keys that are not figures. */
  padDelete: string;
  padMinus: string;
  padPoint: string;
  /** Units' spoken names, for what a screen reader says: { s: 'seconds', px: 'pixels' }. */
  units: Readonly<Record<string, string>>;
  /** The easing parts' words to replace; theirs are in ease-messages.ts, read by those parts alone. */
  ease?: Partial<EaseMessages>;
  /** The timeline's words to replace; theirs are in timeline-messages.ts, read by its parts alone. */
  timeline?: Partial<TimelineMessages>;
  /** The picture's parts' words to replace; theirs are in picture-messages.ts, read by those parts alone. */
  picture?: Partial<PictureMessages>;
  /** The editor frame's words to replace; theirs are in frame-messages.ts, read by those parts alone. */
  frame?: Partial<FrameMessages>;
  /** The inspector's housing's words to replace; theirs are in inspector-messages.ts. */
  inspector?: Partial<InspectorMessages>;
  /** The keys' spoken names to replace, by platform, and the words of the sheet of keys; theirs are in keys-messages.ts and
   *  keys-sheet-messages.ts. */
  keys?: Partial<KeyMessages>;
  /** The layers' words to replace (Layers, LayerRow, LayersRail); theirs are in layers-messages.ts, read by those parts alone. */
  layers?: Partial<LayersMessages>;
  /** The words of choosing by looking (Tiles, Card, LibraryBrowser, RestOptions); theirs are in looking-messages.ts. */
  looking?: Partial<LookingMessages>;
  /** The words of choosing and typing (Segmented, Select, Switch, Checkbox, the text fields); theirs are in choice-messages.ts. */
  choices?: Partial<ChoiceMessages>;
  /** The words of Chips and ListItem; theirs are in lists-messages.ts. */
  lists?: Partial<ListsMessages>;
  /** The words of what stands on a timeline's moments (Markers, Beats); theirs are in moments-messages.ts. */
  moments?: Partial<MomentsMessages>;
  /** The words of the numbers in other shapes (Angle, Pair, ValueRange); theirs are in numbers-messages.ts. */
  numbers?: Partial<NumbersMessages>;
  /** The colour parts' words (Swatch, ColourPicker, ColourValue, Stops, Palette); theirs are in colour-messages.ts and
   *  palette-messages.ts. */
  colour?: Partial<ColourMessages & PaletteMessages>;
  /** The words of loading (ReadinessBadge, ReadinessList); theirs are in feedback-messages.ts. */
  feedback?: Partial<FeedbackMessages>;
  /** The words of PictureField, Focus and FontPicker; theirs are in pictures-messages.ts. */
  pictures?: Partial<PicturesMessages>;
  /** The words of SpringPad and StaggerPad; theirs are in motion-messages.ts. */
  motion?: Partial<MotionMessages>;
  /** The words of the surfaces that answer (Dialog, Confirm, Toast), and of the command palette; theirs are in overlays-messages.ts
   *  and command-messages.ts. */
  overlays?: Partial<OverlaysMessages & CommandMessages>;
  /** The words of a chat (what is said, what is typed, its window and its list); theirs are in chat-messages.ts. */
  chat?: Partial<ChatMessages>;
  /** The words of the Scenes view and the Minimap; theirs are in scenes-messages.ts. */
  scenes?: Partial<ScenesMessages>;
  /** The words of SideNav, TabBar and ToolRail; theirs are in places-messages.ts. */
  places?: Partial<PlacesMessages>;
  /** The words of the transitions over a film's strip; theirs are in transitions-messages.ts. */
  transitions?: Partial<TransitionsMessages>;
  /** The words of the parts that stand on a picture (CanvasView, SelectionBox, TurnHandle); theirs are in canvas-messages.ts. */
  canvas?: Partial<CanvasMessages>;
};

export const MESSAGES: Messages;

export function MessagesProvider(props: {
  messages: Partial<Messages>;
  children: ReactNode;
}): JSX.Element;

/**
 * Wrap the parts whose store applies a commit later than the next frame (after a tick, a round trip). Without it a
 * part follows what you give it at once: a quick second gesture would begin from the old value, and the control would
 * go back until the commit lands. Inside it, a part keeps drawing its commit, and begins its next gesture from it,
 * while you give nothing new, for up to \`ms\`. Give anything else and that is drawn. An answer that leaves your value
 * as it was (a limit you were already at, a rounding back, a refusal) looks like silence: return \`false\` from
 * \`onCommit\` for it. A store that echoes inputs late is drawn as it answers, inside or out.
 *
 * A store later than \`ms\` is drawn as it gives: at the bound the part goes back to what you still give (the value
 * from before), then forward as each commit lands (after two quick gestures, through the first to the second). A
 * gesture begun from a held commit and cancelled hands back what you gave as it began, or the commit once it has
 * landed: never a value you have not accepted, however late the cancel.
 */
export function HoldCommits(props: HoldCommitsProps): JSX.Element;

/** The longest a commit is held while the application stays silent (ms), counted from the first unanswered commit. */
export const HOLD_MOST = 400;

export type HoldCommitsProps = {
  /** The longest a commit is held while your store is silent, from the first one it has not answered. Default 400. */
  ms?: number;
  children?: ReactNode;
};

/**
 * Keeps what a person has done on a page and no press or key has ended yet, each as its one commit: what is typed in a
 * field, and what a \`Dial\` goes on with by itself (a scale let go with speed, a run of minus and plus). It is told and drawn
 * by the time this returns. What a hand still holds goes on, and a word an input method is building is kept as it ends.
 *
 * The next press on anything else does as much, and for a \`Dial\` the next key, where the part hears it before your page has
 * acted. Call this first where your page acts with neither (a timer, somebody else's change, an assistant's act), hears a
 * press sooner than the part does (a listener of its own on the window), or acts on a key it hears itself (a ⌘ S that saves:
 * of all keys, only the field's own and one that runs a command of \`useKeys\` keep what is typed); then choose, remove, close
 * or save. What your own variables hold is still from the last drawing: set your state from what it is by then,
 * \`setAll((all) => …)\`.
 *
 * Call it in an event's handler, React's too, or in a timer; not in a render, nor in an effect, where React draws nothing:
 * there it is told, and drawn only once the effects are over. With nothing going on, and with no document (on a server), it
 * does nothing.
 */
export function keepEdits(page?: Document | undefined): void;`,
  example: `// A control of your own on the same contract.
function SizeSlider() {
  const [size, setSize] = useState(50);
  const v = useValue({ label: 'Size', value: size, step: 1, min: 0, max: 100, resetValue: 50, unit: 'px',
    onInput: setSize, onCancel: setSize, onCommit: (c) => setSize(c.value) });
  return (
    <div role="slider" tabIndex={0} style={{ touchAction: 'pan-y' }} aria-label="Size"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={size} aria-valuetext={v.said} {...v.trackProps}>
      {v.shown}
    </div>
  );
}`,
  contract: [
    'A gesture is many inputs and exactly one commit. onInput(value, gesture) per move; onCommit({ value, from, gesture, label }) once at the end; onCancel(from, gesture) instead of the commit when Esc, pointercancel or a lost capture ends it. A gesture that ends where it began commits nothing.',
    'Gestures: a scrub (press, slop, travel, release); a track drag; one key press, or a held key’s repeats and the arrows held with it (one commit when the last is let go); a typing session (focus to ↵, ⇥ or blur); reset; set; a menu line.',
    'During a live scrub or drag, a keydown listener on the window in the capture phase takes Esc, stops it and prevents it, so that the same press does nothing else.',
    'The hook writes the shown number to the input by its ref while a gesture goes on; React state changes at the start and the end (scrubbing, dragging) and as a text is typed. The consumer’s onInput decides whether anything else renders.',
    'Steps: ⇧ ×10, ⌥ ×0.1 for a scrub and the keys, read from the event on every move and every key. Along a track ⇧ keeps the way it has gone and holds the value to every tenth step, and ⌥ makes the drag ten times finer. Values clamped to min and max and rounded to precision (the step’s decimals plus one by default).',
    'Typed text: numbers, sums, changes (+, *, /, --), shares (%) and units turned by `units` and the built-in table (s and ms; °, deg, rad, turn; px). Nothing else changes the value.',
    'The hook is controlled: `value` is required. The components give the uncontrolled form by defaultValue and call the hook with their own held value.',
    'MessagesProvider replaces any word; numbers are written with Intl.NumberFormat in the document’s language (a point or a comma), and typed numbers accept both.',
    'HoldCommits, round the parts, is for a store that applies a commit late: for up to `ms` (400) a part goes on drawing what it committed and begins its next gesture there, while the store gives nothing new. Return false from onCommit for a commit you do not apply.',
    'keepEdits keeps at once what no press or key has ended yet: a text being typed, a Dial still running. Call it before your page acts by itself (a timer, an autosave).',
    'Never: sends anything anywhere; commits on a move.',
  ],
  states: [
    { state: 'scrubbing', shows: 'scrubbing is true from the slop to the release; the component draws it (the name in the accent).' },
    { state: 'dragging', shows: 'A track drag: dragging is true from the slop to the release, and the element carries data-dragging meanwhile.' },
  ],
  keys: [
    { keys: '↑ ↓', does: 'A step up or down (in a focused field, input of the typing gesture).' },
    { keys: '⇧ ↑ ↓', does: 'Ten steps.' },
    { keys: '⌥ ↑ ↓', does: 'A tenth of a step.' },
    { keys: '← →', does: 'With across (a track): a step down or up.' },
    { keys: 'PgUp', does: 'Ten steps up, in a field too.' },
    { keys: 'PgDn', does: 'Ten steps down.' },
    { keys: 'Home', does: 'With across: the minimum.' },
    { keys: 'End', does: 'With across: the maximum.' },
    { keys: '↵', does: 'Keep what was typed; stay in the field with the number selected.' },
    { keys: '⇥', does: 'Keep, and let focus move on.' },
    { keys: 'Esc', does: 'Put the value back and leave the field; during a scrub or a drag, or while a key is held, cancel.' },
    { keys: '⌘ Z', does: 'In the field, with something typed or stepped and not kept: drop it and stay. Otherwise it is left to your history.' },
  ],
  pointer: [
    'Only the primary button starts a gesture; the right button is the menu’s.',
    'Scrub: 1 step per 2 px of travel in the element’s own CSS pixels (the travel divided by getBoundingClientRect().width / offsetWidth, so a panel drawn at 50% scrubs the same); 3 px of slop.',
    'Track: the value moves by the travel’s share of the element’s width times the range; nothing jumps to the press.',
    'Double-click: reset.',
    'The pointer is captured after the slop; a press that does not travel is left to be a click (it focuses the field).',
  ],
  touch: [
    'A touch pointer needs 8 px of travel before a scrub starts, and one that lands within 16 px of a side of the screen starts none (the system’s Back).',
    'A second touch pointer that lands during a scrub cancels it.',
    'Give the element that scrubs touch-action: none, and a track pan-y, so that a vertical swipe still scrolls: the hook sets no style.',
  ],
  a11y: {
    role: 'None of its own: it supplies the handlers; the element takes its role from the component (spinbutton or slider).',
    name: 'Given by the component from `label`.',
    says: '`said` is the value with its unit’s name (“0.64 seconds”), for aria-valuetext; a typed text that is not a number says messages.notANumber in a polite live region; a reset says messages.reset(label).',
    notes: [
      'Every change a pointer can make, the keys can make too: the rule a control built on the hook must keep.',
    ],
  },
  tokens: [],
  doDont: [
    { do: 'Store, undo and send on onCommit only; draw on onInput.', dont: 'Push a history step or a network message on every input.' },
    { do: 'Pass resetValue (where a double-click goes) and, for a component, defaultValue (the first value when uncontrolled) as two different things.', dont: 'Use defaultValue as the reset target: it is only where an uncontrolled value starts.' },
    { do: 'Give the same change by keys as by the pointer.', dont: 'Build a control on scrubProps alone, with no keys.' },
  ],
  size: 12672,
};
