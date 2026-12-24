import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Transport',
  family: 'time',
  release: '0.1',
  entry: '/draft',
  exports: [
    'Transport',
    'TransportProps',
    'PlayState',
    'TransportReady',
  ],
  purpose: 'Play and its neighbours in the middle of the timeline’s head: to the start, the keyframe before, Play (a true circle of 32 px that turns into Pause in place), the keyframe after, loop, the clock you can type and scrub, and the speed. Buttons are 28 px with 8 px between. Under a finger it is the play strip.',
  anatomy: [
    { part: 'Cluster', measure: 'A row with 8 px between every target, centred in the head’s middle column' },
    { part: 'Buttons', measure: 'IconButtons of 28 px (the bar’s size), icons 14 px: To the start, Keyframe before, Keyframe after, and Loop when onLoop is given' },
    { part: 'Play', measure: '32 px, a true circle (border-radius 50% with corner-shape round), ink 1 with the inverse ink’s icon; Pause takes its place at the same size; plays when ready: the accent with a white icon; getting ready, plays when ready and waiting: a whole 2 px ring inside its edge (the brighter part the share)' },
    { part: 'Loop on', measure: 'The chosen fill (one step) on its button, as every pressed IconButton' },
    { part: 'Clock', measure: '104 px fixed, 28 px tall, the well, radius 7; the field for the time (tabular, right-aligned, ew-resize) takes what is left beside “/”, the length in ink 2 and “s” in ink 3 11 px' },
    { part: 'Speed', measure: 'With onRate: at least 40 px, 28 tall, 11 px weight 500 tabular in ink 3: “1×”; a press opens a menu of 0.25×, 0.5×, 1×, 2×' },
    { part: 'Touch', measure: 'The play strip: Play 44 px, the scrub (FoldStrip) and the time in 15 px tabular, 8 px apart; `start` (your Undo and Redo) before them. The other buttons, the typed clock and the speed are not in it' },
  ],
  api: `import type { JSX, ReactNode } from 'react';
// TimeClock: see Time model.

export function Transport(props: TransportProps): JSX.Element;

export type TransportProps = {
  playing: boolean;
  onPlay(playing: boolean): void;
  loop?: boolean;
  onLoop?(loop: boolean): void;
  /** 0.25, 0.5, 1 or 2. Without onRate the speed is not shown. */
  rate?: number;
  onRate?(rate: number): void;
  /** Read from the Timeline inside one; required outside. */
  time?: number;
  length?: number;
  fps?: number;
  onTime?(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  clock?: TimeClock;
  /** The keyframes before and after; inside a Timeline, its own. */
  onPreviousKey?(): void;
  onNextKey?(): void;
  /** Under the touch scope: what stands before Play in the play strip (Undo, Redo). */
  start?: ReactNode;
  /** What Play needs to know of loading. Absent, everything is ready. */
  ready?: TransportReady;
};

/** Play's five states, written as data-play on Play: ready, getting ready, plays when ready, playing, waiting mid-play. */
export type PlayState = 'ready' | 'getting' | 'when-ready' | 'playing' | 'waiting';

/** The three numbers of loading Play reads: every soon need ready, the share loaded (0 to 1), the seconds left or null. */
export type TransportReady = {
  soonReady: boolean;
  share: number;
  left: number | null;
};`,
  example: `function Player({ length }: { length: number }) {
  const player = useMemo(() => createClock({ length, fps: 30, loop: true }), [length]);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [time, setTime] = useState(0);
  useEffect(() => player.onStop((t) => { setPlaying(false); setTime(t); }), [player]);
  return (
    <Transport playing={playing} onPlay={(on) => { setPlaying(on); if (on) player.play(); else player.pause(); }}
      loop={loop} onLoop={(on) => { setLoop(on); player.setLoop(on); }}
      time={time} length={length} fps={30} clock={player} onTime={(t) => { setTime(t); player.seek(t); }} />
  );
}`,
  contract: [
    'Play calls onPlay(!playing) and turns into Pause in the same place at the same size; nothing beside it moves (the clock has a fixed width, the figures are tabular).',
    'The clock: typed (sums and units as Value takes them, “1.5”, “+12f”, “90f”), stepped (↑ ↓ a frame, ⇧ ten) or scrubbed sideways (1 frame per 4 px, after 3 px of travel, 8 for a finger). ↵ keeps what was typed (onTime(t, "jump")); Esc, or leaving the field, drops it. A step calls onTime(t, "step"), a scrub onTime(t, "scrub") once when it ends; while playing it is written from the clock outside React.',
    'To the start jumps to 0 (onTime(0, "jump")). Inside a Timeline the keyframe buttons go to the key before or after on any row (onTime(t, "key")); standing alone they call onPreviousKey and onNextKey, and are disabled without them.',
    'Loop calls onLoop; its on state is the chosen fill. A line of the speed’s menu calls onRate.',
    'Play has five states, drawn in the same 32 px circle: ready (the play icon); getting ready (ready.soonReady false: a whole 2 px ring inside the circle’s edge, its brighter part the share, never an arc with a gap); plays when ready (pressed or Space while getting ready: the ring goes on, Play takes the accent and its name becomes “Play when ready”; onPlay(true) is called the moment soonReady turns true; a second press gives it up); playing (Pause); waiting mid-play (playing while soonReady has turned false: Pause with the ring; the consumer’s clock holds). Without ready, only ready and playing occur.',
    'Its words are messages.timeline: Play, Pause, Play when ready, To the start, Keyframe before, Keyframe after, Loops: on, Loops: off, Speed.',
    'Never: placed in a window’s top bar; two of its targets touching; Play changing size or place with its state.',
  ],
  states: [
    { state: 'rest', shows: 'Play in ink 1; buttons in ink 2; the clock in its well.' },
    { state: 'hover', shows: 'One step of fill on a button in 140 ms; the clock’s well one step up.' },
    { state: 'pressed', shows: 'A button gives to 0.97 in 90 ms, Play too; nothing under a finger.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring inside each target; Play’s ring a true circle inside it.' },
    { state: 'scrubbing', shows: 'The clock scrubbed: its figures follow, the cursor ew-resize.' },
    { state: 'disabled', shows: 'Keyframe before and Keyframe after at 40% when there is none that way; inside a Timeline the reason is in the tooltip.' },
    { state: 'loading', shows: 'Getting ready, plays when ready or waiting mid-play: the whole ring inside Play’s circle, its brighter part the share; Play keeps its size and place.' },
  ],
  keys: [
    { keys: 'Space', does: 'Inside a Timeline, with focus anywhere in it: play or pause (a focused button keeps its own key); while getting ready it arms Play (plays when ready), and a second Space gives that up.' },
    { keys: '⇧ Space', does: 'Inside a Timeline: play from the start.' },
    { keys: 'Home', does: 'Inside a Timeline: to the start.' },
    { keys: ',', does: 'Inside a Timeline: to the keyframe before.' },
    { keys: '.', does: 'Inside a Timeline: to the keyframe after.' },
    { keys: '⇧ L', does: 'Inside a Timeline: loop on or off (with onLoop).' },
    { keys: '↵', does: 'In the clock: keep what was typed.' },
    { keys: '↑ ↓', does: 'In the clock: a frame on or back (⇧ ten).' },
    { keys: 'Esc', does: 'In the clock: back to the time, and leave the field.' },
  ],
  pointer: [
    'Press a button: its action; rest 350 ms: its tooltip with the name and the key.',
    'The clock: press without travel to type, its figures all chosen; drag sideways to scrub.',
    'Right click: inside a Timeline, the ruler’s menu; alone, none, and never the browser’s but in the clock’s field.',
  ],
  touch: [
    'Its touch form is the play strip: Play 44 px (a true circle), the moment as a scrub bar (FoldStrip’s touch form) and the time in 15 px; what you give as `start` before them; 8 px apart.',
  ],
  a11y: {
    role: 'A toolbar (role toolbar) of buttons; Play a button whose name changes (no aria-pressed); Loop a toggle button (aria-pressed); the clock a spinbutton; in the play strip the scrub is a slider.',
    name: 'The toolbar “Transport”; each button by its message; the clock “Time at the playhead”.',
    says: 'Play’s name is Play, Pause or Play when ready, as its state is; the clock’s value text is “2.17 seconds”.',
    notes: [
      'Reduced motion: no press scale.',
    ],
  },
  tokens: [
    '--pu-control-md',
    '--pu-control-lg',
    '--pu-radius-round',
    '--pu-radius-control',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-ink-inverse',
    '--pu-well',
    '--pu-well-hover',
    '--pu-fill-chosen',
    '--pu-focus-ring',
    '--pu-type',
    '--pu-type-sm',
    '--pu-duration-fast',
    '--pu-duration-press',
    '--pu-press-scale',
    '--pu-transport-gap',
    '--pu-transport-clock',
    '--pu-transport-now',
    '--pu-transport-play',
  ],
  doDont: [
    { do: 'Keep the transport in the timeline’s head, centred.', dont: 'Put Play in the window’s top bar.' },
    { do: 'Keep 8 px between the transport’s targets.', dont: 'Pack the buttons 2 px apart as in a panel’s head.' },
    { do: 'Make Play a true circle (corner-shape round).', dont: 'Leave border-radius: 50% alone under a superellipse: a squircle.' },
  ],
  size: 36575,
};
