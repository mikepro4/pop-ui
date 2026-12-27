import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Timeline',
  family: 'time',
  release: '0.1',
  entry: '/react',
  exports: [
    'Timeline',
    'KindHue',
    'TimelineRow',
    'BarSpan',
    'TimelineTarget',
    'TimelineProps',
    'TimelineFoot',
    'TimelineParts',
    'timelineLines',
    'TIMELINE_MESSAGES',
    'TimelineMessages',
    'TimelineGroup',
    'GroupMove',
  ],
  purpose: 'The container of time: a head with the transport in its middle, a ruler, a column of names, rows of keys and bars in lanes, the playhead that follows the pointer exactly, zoom by the trackpad and the keys. Every change of keys or bars goes out as input while the gesture goes on and one commit when it ends; a scrub draws at most once a frame, with no React render per move.',
  anatomy: [
    { part: 'Surface', measure: 'The panel’s ground (--pu-ground-panel), radius 12, and the floating shadow with its thin ring of the line; none of them with `flush`, inside a surface of yours', note: 'As tall as its host; with `resizable`, a grip on its top edge sets the height, from 120 to 720 px' },
    { part: 'Head', measure: '40 px: three columns (1fr · auto · 1fr), 16 px between, 8 px sides; buttons 28 px with 4 px between, the transport’s 8; dividers 1 × 16 px with 6 px each side', note: 'Start: the consumer’s slot. Middle: Transport, always centred. End: the consumer’s slot, Snapping, a divider, Zoom out, the read-out (48 px: Fit or 250%), Zoom in, a divider, Fold' },
    { part: 'Head giving way', measure: 'By its own width (a container query): under 780 px the read-out and the speed go into ⋯ More; under 700 px Snapping and the zoom’s − and + follow. The transport stays centred; nothing in the head changes size or place with a press' },
    { part: 'Corner', measure: 'The top of the name column on the ruler’s row: the label (11 px weight 500, ink 2, cut) and the length (11 px tabular, ink 3; not with cornerLength false)' },
    { part: 'Name column', measure: '200 px (`namesWidth`), dragged by its edge from 160 px to 360 (--pu-timeline-names-most; a 6 px grip, col-resize, an accent line on hover); sticky at the left, drawn over every lane', note: 'Touch: 128 px, fixed' },
    { part: 'Rows', measure: 'look bars: a bar’s row 24 px, a track’s 20; blocks 32 and 24; dope 20 and 16. Straight (radius 0), a hairline over each: the ink at 4% inside one bar’s rows, the line colour where a new bar begins. A row that says its own `height` has that, from 16 px to 160: its bar fills it, its keys and its name stand in its middle', note: 'Touch: 44 px every row, and none lower' },
    { part: 'Name cell', measure: 'Indent 14 px a level; the twist a 20 × 20 target (a 12 px chevron turning 90° in 200 ms); the row’s icon in an 18 × 18 well tinted 16% with its hue; the name 12 px (a bar’s weight 500 in ink 1, a group’s 600, a track’s 11 px in ink 2); after it the number (`ordinal`) of a row beside others of its name, 11 px in ink 3, whole where the name is cut; a track shows its value at the playhead (11 px tabular, ink 3) and its diamond (Keyframe, 20 × 20)', note: 'Touch: neither the value nor the diamond stands in the column' },
    { part: 'Lane', measure: 'As wide as the room times the zoom, with 12 px kept at each end before 0 and after the length' },
    { part: 'Folded row', measure: 'At its foot a 4 px diamond at 80% for each moment that has a key beneath it, one however many keys stand there; not pressable' },
    { part: 'Marquee', measure: 'The accent at 10% with an even 1 px ring of the accent line, radius 3' },
    { part: 'Snap guide', measure: 'A 1 px line in the accent through the lanes while a drag holds to something' },
    { part: 'Folded', measure: 'The head alone (40 px); `strip` (a FoldStrip of the whole length by default) takes the end column where snapping and zoom were; Fold stays at the far right', note: 'Touch: no strip here, since the transport has its own' },
    { part: 'Foot', measure: '`foot`: a line of yours under the rows, its name in the column and its lane on the same seconds, as tall as a row or as what you put in it' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// Ease, Key, KeyMove, TimeClock, TimeModel: see Time model.
// Commit, Messages: see useValue.
// MenuEntry: see Menu.
// RulerProps: see Ruler.
// BarProps, KeyProps, TrackProps: see Track, Bar, Key.
// PlayheadProps: see Playhead.
// TransportProps: see Transport.
// KeyPopoverProps: see KeyPopover.
// FoldStripProps: see FoldStrip.
// EaseMessages: see EaseLibrary.

/** The Timeline, with its parts as Timeline.Ruler, Timeline.Track, Timeline.Bar, Timeline.Key, Timeline.Playhead, Timeline.Transport, Timeline.KeyPopover and Timeline.FoldStrip. */
export const Timeline: ((props: TimelineProps) => JSX.Element) & TimelineParts;

/** A kind's hue: one of the foundations' slots, as its attribute value or as a number (as the timeline takes it). */
export type KindHue = KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type TimelineRow = TrackRow | BarRow | GroupRow;

/** Layers of one moment: one row while the rows are by moment. */
export type TimelineGroup = {
  /** Unique among the rows' ids too. */
  id: string;
  name: string;
  /** Beside another group of its name: a row's number. */
  ordinal?: number;
  /** Its row's own height, as a row says it. */
  height?: number | string;
  icon?: ReactNode;
  /** Its moment, in seconds: the groups stand in the order of their moments. */
  t: number;
  /** The rows in it, by id: bars, tracks that stand by themselves, folders. What stands under one of them comes with it.
   *  One that two groups name is the earlier one's. */
  ids: readonly string[];
  /** Whether its layers show. Left out, the timeline keeps it, folded at first. */
  open?: boolean;
};

/** A whole group as a gesture leaves it: its layers, all of them moved by as much. */
export type GroupMove = {
  group: string;
  /** Seconds it has moved. */
  by: number;
  /** Where each of its bars now stands: one pinned at its end has its \`to\` as it was. A locked bar and one pinned at both
   *  ends stay, and are not here. */
  bars: readonly BarSpan[];
  /** Where each key of its tracks now stands, for \`applyMoves\`: leave them out if your keys follow their bar. */
  keys: readonly KeyMove[];
};

/** A bar as a gesture leaves it; edge says which part was dragged. */
export type BarSpan = {
  row: string;
  from: number;
  to: number;
  edge: 'move' | 'start' | 'end';
};

/** What a right click, ⇧ F10 or a long press landed on. */
export type TimelineTarget = {
  on: 'key';
  row: string;
  keys: readonly string[];
} | {
  on: 'bar';
  row: string;
} | {
  on: 'lane';
  row: string;
  t: number;
} | {
  on: 'name';
  row: string;
} | {
  on: 'ruler';
  t: number;
}
/** A marker's flag (Markers), and its moment. */
 | {
  on: 'marker';
  marker: string;
  t: number;
};

export type TimelineProps = {
  /** Draws its loading state until the consumer's data is ready; the head and the transport keep working. */
  loading?: boolean;
  /** Seconds the lanes show. */
  length: number;
  /** Frames a second of the piece: every drag and every step lands on its frames. */
  fps: number;
  /** Beats a minute: faint beats on the ruler. */
  tempo?: number;
  /** The playhead at rest. */
  time: number;
  /** Once when a scrub ends (snapped to a frame), a press on a key, a step or a jump. */
  onTime(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  /** At most once a frame while the playhead is dragged: draw the picture here, outside React. */
  onTimeInput?(t: number): void;
  /**
   * Where the peek line stands, over the ruler or the lanes, in seconds: a mouse only, at most once a frame, and only as
   * it changes. null at once as the mouse leaves or a press begins. It draws nothing anew by itself: show the picture of
   * that moment here, outside React, and put back the playhead's at null. An \`onPeek\` that is taken away while the mouse
   * rests there hears no null: whoever takes it away puts back the playhead's itself.
   */
  onPeek?(t: number | null): void;
  /** A player's moment (createClock): the playhead follows it without React while it plays. */
  clock?: TimeClock;
  /** 1 fits the length to the lanes; up to 16. */
  zoom?: number;
  defaultZoom?: number;
  /** Once, 180 ms after the last pinch event or at a press of − + ⇧ 1. Never history. */
  onZoom?(zoom: number): void;
  rows: readonly TimelineRow[];
  /**
   * How the rows stand: a row a layer, as \`rows\` has them (default); or \`moment\`, a row for each of \`groups\`, in the order
   * of their moments, unfolding to its layers, and under them the rows that are in none. The rows are the same either way.
   */
  rowsBy?: 'layer' | 'moment';
  /** What comes together in the scene, for the rows by moment. */
  groups?: readonly TimelineGroup[];
  /** Where a drag of a whole group has its layers now, at most once a frame. */
  onGroupInput?(move: GroupMove, gesture: string): void;
  /** Given: a group's bar can be dragged, all its layers as one gesture and one step. Apply its bars and its keys; \`from\`
   *  puts them back. */
  onGroupCommit?(c: Commit<GroupMove>): void;
  onGroupCancel?(from: GroupMove, gesture: string): void;
  /** A bar's or a group's twist, of \`groups\` too. */
  onOpen?(row: string, open: boolean): void;
  /** Key ids and bar row ids, unique across the timeline. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  onKeysInput?(moves: readonly KeyMove[], gesture: string): void;
  /**
   * Given: keys can be moved, added, copied, eased and deleted. Left out: the timeline only shows them. A gesture's
   * \`from\` puts back the rows as they stood before its first input, whether you applied its inputs or not. A key
   * committed from its popover or sheet stays drawn where it went for up to 400 ms while you have not drawn rows that
   * carry the commit; a store slower than that sees the key go back once, at 400 ms, and come forward once when it
   * draws them.
   */
  onKeysCommit?(c: Commit<readonly KeyMove[]>): void;
  /** from: the moves that put back every key the inputs moved. */
  onKeysCancel?(from: readonly KeyMove[], gesture: string): void;
  onBarInput?(bar: BarSpan, gesture: string): void;
  onBarCommit?(c: Commit<BarSpan>): void;
  onBarCancel?(from: BarSpan, gesture: string): void;
  /** The easing a key added by K, a double-click or the diamond arrives with. Default 'linear'. */
  newKeyEase?: Ease;
  /** Ids for new keys. Default crypto.randomUUID. */
  newId?(): string;
  snapping?: boolean;
  defaultSnapping?: boolean;
  onSnapping?(on: boolean): void;
  folded?: boolean;
  onFold?(folded: boolean): void;
  /** The name column's width at a desk, from 160 px to --pu-timeline-names-most; told once when its edge is let go. */
  namesWidth?: number;
  onNamesWidth?(px: number): void;
  look?: 'bars' | 'blocks' | 'dope';
  /** The menu of what was pointed at; null: the default lines. */
  menu?(target: TimelineTarget, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
  model?: TimeModel;
  /** The head's two sides; false: no head (the transport is then placed by the consumer). */
  head?: {
    start?: ReactNode;
    end?: ReactNode;
  } | false;
  /** Its button that folds it, at the head's end, with the hairline before it. false: what it stands in folds it. */
  foldButton?: boolean;
  /** What the folded head shows where snapping and zoom were. Default a FoldStrip of the whole length. */
  strip?: ReactNode;
  /** A row of your own; null draws it as usual. */
  renderRow?(row: TimelineRow, parts: TimelineParts): ReactNode | null;
  /** Its accessible name, and the corner's words. Default: the timeline's word for it. */
  label?: string;
  /** The length after the corner's words. false where it is said elsewhere (a field that sets it). */
  cornerLength?: boolean;
  /** A line of your own under the rows, on the same seconds: words that are spoken, a waveform. */
  foot?: TimelineFoot;
  /** Drawn inside a surface of yours: no ground, ring or shadow of its own. */
  flush?: boolean;
  /** A grip on the top edge that resizes it (between --pu-timeline-height-least and -most). Left out, its height is your layout's. */
  resizable?: boolean;
  /** Its height in px while resizable; told once when the grip is let go or stepped. */
  height?: number;
  defaultHeight?: number;
  onHeight?(px: number): void;
  /** Ruler, Playhead, Transport, KeyPopover, and what stands on its moments (Markers, Beats). */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
};

/**
 * The line under the rows. Its name stands in the names' column; what is in its lane is yours, and so is every press on it and
 * every key pressed in it. Second \`t\` stands at \`calc(var(--pu-timeline-inset) + var(--pu-timeline-pps) * t)\` from the lane's
 * left. It is as tall as a row, or as what you put in it.
 */
export type TimelineFoot = {
  name: string;
  icon?: ReactNode;
  lane: ReactNode;
};

export type TimelineParts = {
  Ruler: (props: RulerProps) => JSX.Element | null;
  Track: (props: TrackProps) => JSX.Element;
  Bar: (props: BarProps) => JSX.Element;
  Key: (props: KeyProps) => JSX.Element;
  Playhead: (props: PlayheadProps) => JSX.Element | null;
  Transport: (props: TransportProps) => JSX.Element;
  KeyPopover: (props: KeyPopoverProps) => JSX.Element | null;
  FoldStrip: (props: FoldStripProps) => JSX.Element;
};

/**
 * The lines of the menu of what was pointed at, unbound. The words default to the English ones; the Timeline passes
 * those in force where it is drawn.
 */
export function timelineLines(target: TimelineTarget, words?: TimelineWords, base?: Pick<Messages, 'addKeyframe'>): readonly MenuEntry[];

export const TIMELINE_MESSAGES: TimelineMessages;

export type TimelineMessages = {
  timeline: string;
  /** The transport's toolbar. */
  transport: string;
  play: string;
  pause: string;
  /** Play armed while getting ready. */
  playWhenReady: string;
  toStart: string;
  /** Why Previous keyframe is off. */
  noKeyBefore: string;
  /** Why Next keyframe is off. */
  noKeyAfter: string;
  loopOn: string;
  loopOff: string;
  timeAtPlayhead: string;
  snapping: string;
  zoomIn: string;
  zoomOut: string;
  more: string;
  fold: string;
  unfold: string;
  whereInTime: string;
  keyframe: string;
  keyframes: (count: number) => string;
  /** Keys too close to tell apart at this zoom, drawn as one run: "Opacity, 4 keyframes from 1.20 to 1.31 seconds". */
  runOf: (row: string, count: number, from: string, to: string) => string;
  kinds: KindWords;
  cannotFollow: string;
  chosen: (count: number) => string;
  stretchKeys: string;
  addKeys: string;
  deleteKeys: string;
  pasteKeys: string;
  /** Why Paste easing is off. */
  noEasingCopied: string;
  duplicateKeys: string;
  keyTime: string;
  moveBar: string;
  /** The label of the commit that moves a group (\`rowsBy="moment"\`), and how many layers it is said to hold. */
  moveGroup: string;
  layersIn: (count: number) => string;
  /** The number of a row beside others of its name: "#2". */
  ordinal: (place: number) => string;
  barStart: string;
  barEnd: string;
  /** A bar's description: "from 0.40 to 3.00 seconds". */
  span: (from: string, to: string) => string;
  bar: string;
  value: string;
  time: string;
  arrives: string;
  /** The KeyPopover's name: "Keyframe of Opacity at 0.90 seconds" or "3 keyframes of Opacity". */
  keyOf: (row: string, count: number, seconds: string) => string;
  framesShort: string;
  /** The playhead said: "2.17 seconds, frame 52". */
  atFrame: (seconds: string, frame: number) => string;
  /** The FoldStrip said: "2.17 seconds of 12.00, part 2 of 6". */
  ofSpans: (seconds: string, length: string, span: number, spans: number) => string;
  secondsAndFrames: string;
  timecode: string;
  copy: string;
  paste: string;
  duplicate: string;
  delete: string;
  selectRowKeys: string;
  addKeyHere: string;
  open: string;
  close: string;
  /** A beat bar on the ruler: "bar 3". */
  beatBar: (n: number) => string;
  /** The key popover's six quick easings. */
  picks: Readonly<Record<'linear' | 'out' | 'in' | 'inOut' | 'hold' | 'spring', string>>;
  /** The edge that resizes the timeline. */
  height: string;
  /** The edge of the name column. */
  namesWidth: string;
};

// Not exported: what the types above are made of.

type KindSlot = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'group';

/** A value over time. Here as on a bar and a group:
 *  \`ordinal\`: the number that tells a row from the others of its name, drawn after the name ("#2") and said with it. It is yours to
 *  count; left out, the name stands alone.
 *  \`height\`: a height of the row's own, in px or as a length of CSS ("var(--strip)"), from --pu-timeline-sub-dope (16 px, 44 under a
 *  finger) to 160. Left out, it is as tall as its kind is in the look. */
type TrackRow = {
  kind: 'track';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  depth?: number;
  hue?: Hue;
  keys: readonly Key[];
  unit?: string;
  format?(value: number): string;
};

type BarRow = {
  kind: 'bar';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  depth?: number;
  hue?: Hue;
  icon?: ReactNode;
  from: number;
  to: number;
  open?: boolean;
  locked?: boolean;
  /**
   * What a move of its group leaves in place, with the rows by moment. \`end\`, for a layer that lasts to the scene's end: it
   * begins later or earlier with its keys, and its end stays and holds nothing back, down to a bar of one frame. Its keys
   * hold the group as any others do: one that stands at the scene's end lets nothing go later. \`both\`, for what repeats
   * under a layer: it stays whole, with its keys, and is not counted as a layer, nor in the group's span. By itself a
   * pinned bar is dragged as any other.
   */
  pinned?: 'end' | 'both';
  hidden?: boolean;
  actions?: ReactNode;
};

type GroupRow = {
  kind: 'group';
  id: string;
  name: string;
  ordinal?: number;
  height?: number | string;
  icon?: ReactNode;
  depth?: number;
  open: boolean;
};

/** Every word a part of the timeline says: its own and those it shares with the easing parts. */
type TimelineWords = TimelineMessages & Pick<EaseMessages, Shared>;

/** The kinds of easing a key's name says, by the model's kind. */
type KindWords = Readonly<Record<'linear' | 'hold' | 'curve' | 'spring' | 'steps' | 'points' | 'smooth', string>>;

/** A row's kind hue: one of the foundations' slots (styles/kinds.ts), as its attribute value or as a number. */
type Hue = KindSlot | 1 | 2 | 3 | 4 | 5 | 6 | 7;

type Shared = (typeof SHARED)[number];

/** The easing parts' words the timeline says too. */
const SHARED: readonly ['copyEasing', 'easeIn', 'easeOut', 'easing', 'easyEase', 'fit', 'hold', 'keyAt', 'keyValue', 'linear', 'moveKeys', 'nextKey', 'pasteEasing', 'previousKey', 'secondsShort', 'selectEveryKey', 'snappingOff', 'snappingOn', 'softer', 'speed', 'stronger'];`,
  contract: [
    'Controlled: rows, time, selected (or defaultSelected), zoom (or defaultZoom), snapping, folded. The Timeline never writes rows: every change of keys or bars goes out as input and one Commit, and nothing stays moved after a gesture unless the rows change (a consumer that ignores a commit sees the keys go back).',
    'A key drag starts after 3 px of travel (8 for a finger, and only on what is chosen); all chosen keys move together, drawn by a translate at most once a frame, on frames of fps, and stop together at 0 and at length; onKeysInput(moves, gesture) each frame; on release one onKeysCommit({ value, from, gesture: "drag:n", label: messages.ease.moveKeys }). A drag that ends where it began commits nothing, and tells onKeysCancel if inputs were sent; a press without travel chooses the key and moves the playhead to it (onTime(t, "key")).',
    'Snapping (on by default) holds a dragged key, a bar’s end or a moved bar’s start within 6 px of the playhead, a key, another bar’s ends, 0 and the end, or what Markers and Beats bring, and draws the guide. ⇧ held while the drag goes on holds to the playhead only; ⌃ lets go of everything but the frames.',
    '⌥ with the drag, two or more keys chosen: their times stretch about the earliest of them (about the farthest, when the earliest is the one in hand), label messages.timeline.stretchKeys. Copies are made by ⌘ D, or ⌘ C and ⌘ V, never by a modifier on a drag.',
    'A key that lands within SAME_MOMENT of another key of its row takes its place: the commit lists the other as deleted, and from brings it back.',
    'A track row’s name cell holds the diamond (Keyframe, with its words “Add a keyframe” and “Delete the keyframe”). Its menu has that line, Keyframe before (,), Keyframe after (.) and, with a key here, Easing… (the key’s popover).',
    'Rows of one name: give each its `ordinal`, the number you count it by (“Glow #1”, “Glow #2”). It is drawn after the name and said with it wherever the row is named: its bar, its keys, its diamond, its menu, the popover of a key. messages.timeline.ordinal writes it. Left out, a name stands alone, as it does where no other row has it.',
    'A row of its own height, a film’s main strip among its layers: `height` on a track, a bar or a group, in px or as a length of CSS (“var(--strip)”), held to what any row has at the least (16 px, 44 under a finger) and 160 px. Under a finger no row is lower than its target, whatever your page sets `--pu-timeline-row` and its like to for a desk. The rows under it, the marquee, the keyboard’s way from row to row and which of many are drawn all go by it. It is read again as the row says another, and as a token it is written with changes; so is what every row has by the look.',
    'K (on the row in focus, else the one under the pointer) and a press on a track’s diamond: a key at the playhead, snapped to a frame, with the model’s value there and newKeyEase; with a key already here, the same press deletes it. A double-click on an empty stretch of a track’s lane adds a key there. Each is one commit.',
    '⌫ deletes the chosen keys; ⌘ C keeps them (rows, times relative to the first, values, easings) inside the Timeline and writes them to the clipboard as JSON; ⌘ V adds what the Timeline kept, the first on the playhead, in the same rows, leaving out what would fall past the end; ⌘ D does both at once, a frame on where the copy would land on its source. Each change is one commit.',
    'The keys of easing act on the chosen keys, one commit each: ⇧ F9 eases the side arriving at each, ⇧ ⌘ F9 the side leaving it (written on the next key, which holds that easing), F9 both; H holds (again: back to what they were), ] and [ make the arriving easing a step stronger and softer within its own family (`stronger`, of the time model); ⌃ ⌘ C copies the first one’s easing and ⌃ ⌘ V gives it to all of them.',
    'Bars: the body drags (move), the 7 px at each end trims (start, end); on frames, or on what holds them; held inside 0 and length, an end never nearer the other than one frame; onBarInput each frame, one onBarCommit on release; a locked bar does not move. Whether a bar’s keys follow it is the consumer’s, from the span and the edge.',
    'rowsBy="moment" with groups: one row for each group, in the order of their moments (t), with a bar from the first of its layers to the last, a small tick at its head where each of them comes, their keys at its foot, and how many they are in its name cell; its twist unfolds it to them, and what is in no group stands under them all. The rows are the same as by layer: what stands under a row of a group comes with it, an id that two groups name is the earlier one’s, one that is not there is left out. It is unfolded by `open`, or by the Timeline where that is left out; onOpen is told either way.',
    'A group moves as one: its bar is dragged as a bar’s body is, and snaps by its start; onGroupInput(move, gesture) at most once a frame and one onGroupCommit, or onGroupCancel with where it stood. A GroupMove holds every bar and every key where it now stands; none goes past 0 or the length, and all stop together. What is taken away while it is moved is in no input and no commit after that; the group itself gone, it ends as a cancel. A locked layer stays, with its keys. A bar with pinned: "end", for a layer that lasts to the scene’s end, begins later or earlier with its keys while its end stays and holds nothing back, down to a bar of one frame; its keys still hold the group to the length. One with pinned: "both", for what repeats under a layer, stays whole with its keys, and is in neither the count nor the span. By itself a pinned bar is dragged as any other. A group’s own t is best written on the commit, so that the rows keep their order under the hand.',
    'The playhead: a press in the ruler or on its flag scrubs; the line, the flag, the clock and each track’s value move by a CSS variable and a few text writes a frame, outside React; onTimeInput(t) at most once a frame; onTime(t, "scrub") once on release, snapped to a frame. While a clock plays, its listen() moves the playhead the same way; time is where it rests.',
    'React draws a row again when something of its own changes: its data, what is chosen in it, whether it has a key at the playhead. So a play or a pause draws no row, a step those whose diamond changes, a press the row it chooses in and the one chosen in before. Rows and groups made anew with the same in them count as the same, and a row, a key or a group that you change must be a new object: one changed in place is drawn as it was. A `format`, `actions` or a drawing of renderRow made anew is another one. By moment, a group’s own row is drawn with one of its layers that changes. A track’s value and the flag’s time are written in a box of their own, whose room only grows while the playhead moves, so no name goes to and fro as it plays.',
    'onPeek tells where the peek line stands, over the ruler or the lanes: seconds, a mouse only, at most once a frame and only as it changes; null at once as the mouse leaves, a press begins or the timeline is folded. Nothing is drawn anew for it, and `time` is not touched.',
    'Exactly under the pointer: the playhead, the peek line, a dragged key and the marquee are placed in the Timeline’s own pixels, every distance divided by getBoundingClientRect().width ÷ offsetWidth, so they sit under the pointer at any scale the Timeline is drawn at.',
    'Zoom from 1 (the length fits the lanes) to 16: a pinch or ⌘ with the wheel about the fingers (useTrackpad), − and + by 1.5 and ⇧ 1 back to 1, about the playhead; two fingers sideways pan; a sideways swipe with nowhere to go is swallowed. onZoom once when the gesture ends; a zoom is never a step of history. The lanes’ scroller sets contain: inline-size.',
    'A foot of the consumer’s own stands under the rows on the same seconds (spoken words, a waveform): no press on it and no key pressed in it is the Timeline’s.',
    'Past 40 rows only those in view, six either side and the row in focus are drawn, in a space of the whole height.',
    'The name column is drawn over every lane: keys, bars, their tags and the marquee pass under it when scrolled, never over it.',
    'A right click on a key, a bar, an empty lane, a name or the ruler opens that thing’s menu at the pointer: timelineLines(target), changed by menu(target, lines) when given; a key or a bar that is not chosen is chosen first. The transport and the strip open the ruler’s. Never the browser’s, except in a field of yours.',
    'Never: plays by itself (the clock is the consumer’s); renders React per move of a scrub or per frame of play; eases a key while it is dragged.',
    'Space, ⇧ Space and ⇧ L run its Transport’s onPlay and onLoop (Timeline.Transport inside it); a timeline without a Transport leaves those keys to the page. When the clock stops (Player.onStop) the consumer sets time to where it rests, so the playhead and the clock agree.',
  ],
  states: [
    { state: 'rest', shows: 'Rows with their bars and keys; a chosen key wears a 3 px accent ring outside its 1.5 px ring of the ground; a chosen bar takes its hue at 44% with an even 1.5 px accent ring inside.' },
    { state: 'hover', shows: 'The row’s name cell a little lighter (the ink at 4% over the ground) in 140 ms; a key 2 px larger in a lighter key colour; a bar’s hue rises from 34% to 40% and its two end grips show; under a mouse the peek line stands with its own time.' },
    { state: 'pressed', shows: 'A pressed key or bar is chosen at once (its ring); the head’s buttons give to 0.97 in 90 ms.' },
    { state: 'focus', shows: 'The key, the bar or the name in focus carries an even 1.5 px accent ring inside its edge.' },
    { state: 'dragging', shows: 'Keys: lifted by a shadow, a tag in the accent with the time (“1.12 s”) 1 px above the key held; bars: the accent ring, a shadow, the time of the moving end; the snap guide while it holds. The peek line hides.' },
    { state: 'scrubbing', shows: 'data-scrub on the root: the playhead and its flag follow the pointer, the peek line hides, the clock counts.' },
    { state: 'disabled', shows: 'Without onKeysCommit keys only show, and their menus hold only what reads (Copy, Select its keyframes, Select every keyframe); without onBarCommit bars have no end grips and take no drag.' },
    { state: 'keyed', shows: 'A track row with a key at the playhead: its diamond filled in the key colour.' },
    { state: 'between', shows: 'A track row with keys elsewhere: the diamond with its dot; its value written at the playhead in the key colour.' },
    { state: 'loading', shows: 'With `loading`, each lane one still bar over 40% of its width that breathes once in 1.6 s; the names, the head and the transport work.' },
    { state: 'empty', shows: 'A length that is no positive number: data-empty on the root, and lanes of one frame.' },
  ],
  keys: [
    { keys: 'Space', does: 'Play or pause, by the Transport inside it, with focus on a key or a row as well (a key takes ↵ for its popover, never Space); a focused button of the head keeps its own key.' },
    { keys: '⇧ Space', does: 'Play from the start.' },
    { keys: '← →', does: 'The playhead a frame back or on (⇧ for ten). With focus on a key that has chosen keys, or on a bar: moves the chosen keys, or that bar, a frame (⇧ ten), one commit when the key is let go, however long it was held.' },
    { keys: '← →', does: 'With focus on a row’s name: → opens a folded row, ← folds an open one or goes to the row it sits under; on any other name, the playhead.' },
    { keys: '↵', does: 'On a group’s name, by moment: chooses its layers and puts the keyboard on its bar, where ← → move all of it a frame (⇧ ten), one commit when the key is let go.' },
    { keys: 'PgUp PgDn', does: 'A second back or on.' },
    { keys: 'Home', does: 'To the start.' },
    { keys: 'End', does: 'To the end.' },
    { keys: ',', does: 'To the keyframe before, on the row in focus or under the pointer, else on any row; focus goes to that key.' },
    { keys: '.', does: 'To the keyframe after, the same way.' },
    { keys: '↑ ↓', does: 'To the name of the row above or below.' },
    { keys: 'K', does: 'Add a keyframe at the playhead on the row in focus, else the one under the pointer; with a key here, delete it.' },
    { keys: '⌘ A', does: 'Every keyframe.' },
    { keys: '⌫', does: 'Delete the chosen keyframes (⌦ too).' },
    { keys: 'Esc', does: 'During a drag: cancel it, and nothing else hears the press. Otherwise: choose nothing.' },
    { keys: '⌘ C', does: 'Copy the chosen keyframes.' },
    { keys: '⌘ V', does: 'Paste them with the first on the playhead.' },
    { keys: '⌘ D', does: 'Duplicate the chosen keyframes to the playhead (a frame on, when it stands on the first of them).' },
    { keys: '↵', does: 'On a keyframe: its popover (value, time, how it arrives).' },
    { keys: 'F9', does: 'Easy ease on the chosen keys.' },
    { keys: '⇧ F9', does: 'Ease in: the side arriving at each chosen key.' },
    { keys: '⇧ ⌘ F9', does: 'Ease out: the side leaving each chosen key.' },
    { keys: 'H', does: 'Hold on the chosen keys; again, back to what they were.' },
    { keys: ']', does: 'The chosen keys’ easing a step stronger.' },
    { keys: '[', does: 'A step softer.' },
    { keys: '⌃ ⌘ C', does: 'Copy the easing of the chosen key.' },
    { keys: '⌃ ⌘ V', does: 'Paste the easing onto every chosen key, as one step.' },
    { keys: '⌘ +', does: 'Zoom in about the playhead (+ alone as well).' },
    { keys: '⌘ −', does: 'Zoom out (− alone as well).' },
    { keys: '⇧ 1', does: 'Fit: the whole length in the lanes.' },
    { keys: '⇧ L', does: 'Loop on or off (the transport).' },
    { keys: '⇧ F10', does: 'The menu of what has the keyboard: a key, a bar, a row’s name, the ruler.' },
    { keys: '← → Home End ↵', does: 'On the names’ edge: 8 px narrower or wider (⇧ 40), the least, the most, back to 200 px.' },
    { keys: '↑ ↓ Home End ↵', does: 'On the top edge of a resizable timeline: 16 px taller or lower (⇧ 80), the least, the most, back to its first height.' },
  ],
  pointer: [
    'Ruler or flag: press and drag to scrub; the playhead lands on a frame on release.',
    'A key: press chooses it alone and moves the playhead to it; ⇧ Click or ⌘ Click adds or takes away; drag moves every chosen key (3 px slop); while it goes on ⇧ snaps to the playhead only, ⌥ stretches, ⌃ frees.',
    'An empty stretch of a lane: drag draws the marquee, choosing every key within 5 px of it (⇧ adds); a press without travel chooses nothing; a double-click on a track’s lane adds a key there.',
    'A bar: press chooses it alone (one of several chosen: as it is let go without a pull); ⇧ Click or ⌘ Click adds or takes away; drag the body to move it, the 7 px at either end to trim; ⌥ Click on a row’s name chooses every key of the row, or under it; ⌥ Click on a twist opens or folds every row.',
    'A group’s bar, by moment: a press chooses its layers (⇧ Click or ⌘ Click adds or takes them away), a drag moves all of them. ⌥ Click on its twist unfolds or folds every group.',
    'Double-click a key: its popover.',
    'The name column’s edge: drag from 160 to 360 px; a double-click returns it to 200. A width given as `names` stands from the first drawing on, a server’s too.',
    'Right click a key, a bar, a lane, a name, the ruler or the transport: its menu, never the browser’s.',
    'Pinch, or ⌘ with the wheel: zoom about the fingers (over the names and the head, about the playhead). Two fingers sideways: along time. Up and down: the rows.',
    'Rest a mouse over the lanes: the peek line and its time exactly under the pointer; the playhead stays. onPeek is told that moment, and null as it leaves or presses.',
    'The top edge, with `resizable`: drag it up and the timeline grows by as much; a double-click returns it to its first height. onHeight is told once, on release.',
  ],
  touch: [
    'Its touch form: the head is two lines, the play strip (Transport’s touch form with FoldStrip as its scrub) and under it a row of tools of 44 px, 8 apart (Add a keyframe, Delete keyframes, Easing) with More and Fold at its end; folded on the rail of a dock it is one line, the play strip and More; opening a bar by its twist folds the others.',
    'Rows 44 px with a straight line between, names in a fixed 128 px column, every key a 44 px target drawn about 12 px. Where targets overlap, a press takes the key whose mark is nearest; Keyframe before and Keyframe after are lines of More, or tools from 780 px of width.',
    'A tap chooses a key or a bar, and a tap on a chosen key opens its sheet; a drag on what is chosen moves it, the time shown in a loupe 112 px above the finger (beside it where there is no room); a drag anywhere else in the lanes scrolls the rows and the time (touch-action pan-x pan-y, none on what is chosen).',
    'A tap on a group’s bar, by moment, chooses its layers, and a drag on it then moves them all.',
    'Two fingers are always the view: a pinch zooms time about the fingers, never a key’s size; a second finger during a key drag cancels it and the key goes back. A double tap on the lanes, off the keys, fits.',
    'A long press (450 ms, under 8 px) on what has a menu: that menu as a sheet of lines.',
    'No drag and no pinch starts in the outer 16 px of the screen’s sides.',
  ],
  a11y: {
    role: 'A group holding the head and a treegrid (the APG Treegrid pattern): each row a row with its level and whether it is open, its name a rowheader, its keys and its bar gridcells, each a focusable item (aria-roledescription “keyframe” or “bar”, aria-selected), never a native button, so Space keeps the timeline’s meaning (play) and ↵ opens a key’s popover; the ruler is the playhead’s slider (see Playhead); the names’ edge and the top edge are separators.',
    name: '`label` (default messages.timeline.timeline, “Timeline”).',
    says: 'A key: “Opacity, keyframe at 0.90 seconds, 100%, eased” (messages.ease.keyAt with the kind of its easing). In a polite live region: a chosen set, “3 keyframes chosen”; a commit, its label, “Move keyframes”; after a drag, where it came to as well, “Move keyframes, 1.25 seconds”.',
    notes: [
      'The names, the keys and the bars share one tab stop (a roving tabindex): ↑ ↓ move between rows, , and . between keys, moving the playhead. A track’s diamond is a button with a tab stop of its own.',
      'A group’s row is a row as any other: a level, whether it is open, a name said with how many layers it holds (messages.timeline.layersIn), and its bar a gridcell described by its count and its span.',
      'A folded row with keys under it says how many marks its lane shows, one for each moment that has any, as its name’s description: “Title, 4 keyframes” (messages.timeline.keyframes). The marks themselves are not read one by one.',
      'The keys move, add, delete, ease and copy keys, move bars, zoom and size the edges. Stretching keys and trimming a bar’s ends are the pointer’s alone: build a field for a bar’s start and end if your users need one.',
      'Reduced motion: the chrome’s transitions take no time; the playhead still follows play.',
      'Forced colours: keys in CanvasText with Highlight for chosen; the playhead in Highlight.',
    ],
  },
  tokens: [
    '--pu-ground-panel',
    '--pu-radius-asset',
    '--pu-corner-shape',
    '--pu-shadow-float',
    '--pu-line',
    '--pu-hairline',
    '--pu-ink-1',
    '--pu-ink-2',
    '--pu-ink-3',
    '--pu-key',
    '--pu-accent',
    '--pu-accent-line',
    '--pu-accent-soft',
    '--pu-well',
    '--pu-well-hover',
    '--pu-control-md',
    '--pu-type',
    '--pu-type-sm',
    '--pu-icon-sm',
    '--pu-kind-*',
    '--pu-duration-fast',
    '--pu-duration-open',
    '--pu-ease-out',
    '--pu-focus-ring',
    '--pu-timeline-head',
    '--pu-timeline-names',
    '--pu-timeline-names-most',
    '--pu-timeline-inset',
    '--pu-timeline-row',
    '--pu-timeline-sub',
    '--pu-timeline-indent',
    '--pu-timeline-snap',
    '--pu-timeline-row-line',
    '--pu-timeline-ruler',
    '--pu-timeline-key-ring',
    '--pu-timeline-chosen-ring',
    '--pu-timeline-bar-inset',
    '--pu-timeline-at',
    '--pu-timeline-peek',
    '--pu-timeline-guide',
    '--pu-timeline-guide-on',
    '--pu-timeline-bar-tint',
    '--pu-timeline-bar-tint-hover',
    '--pu-timeline-bar-tint-chosen',
    '--pu-timeline-lane-tint',
    '--pu-timeline-line-tint',
    '--pu-timeline-hidden',
    '--pu-timeline-bar-radius',
    '--pu-timeline-ring-weight',
    '--pu-timeline-pill',
    '--pu-timeline-count-type',
    '--pu-timeline-loupe-pad',
    '--pu-timeline-loupe-radius',
    '--pu-timeline-loupe-type',
    '--pu-timeline-height',
    '--pu-timeline-height-least',
    '--pu-timeline-height-most',
    '--pu-timeline-pps',
    '--pu-timeline-row-blocks',
    '--pu-timeline-sub-blocks',
    '--pu-timeline-row-dope',
    '--pu-timeline-sub-dope',
    '--pu-timeline-key-hit',
    '--pu-timeline-diamond',
    '--pu-timeline-circle',
    '--pu-timeline-square',
    '--pu-timeline-bar-edge',
    '--pu-timeline-head-areas',
    '--pu-timeline-head-columns',
    '--pu-timeline-edge',
    '--pu-timeline-edge-place',
    '--pu-timeline-line',
    '--pu-timeline-peek-line',
    '--pu-timeline-peek-ruler',
    '--pu-timeline-beat',
    '--pu-timeline-key-mark',
    '--pu-timeline-key-hover',
    '--pu-timeline-grip',
    '--pu-timeline-mark',
  ],
  doDont: [
    { do: 'Apply each commit to your rows and record it (history.record(c, apply)); draw the picture from onTimeInput and the clock.', dont: 'Set React state on onTimeInput or on every frame of play: every move of the pointer would then draw your page again.' },
    { do: 'Give what you put in the head’s start and end the head’s own spacing: 28 px buttons, 4 px between, a divider with 6 px each side between groups.', dont: 'Let two targets touch, or put a delete beside a frequent button without a divider.' },
    { do: 'Leave the line between two rows to the timeline: a straight hairline.', dont: 'Draw a line of your own along one edge of a rounded row, or a coloured bar down a row’s left side.' },
    { do: 'Map your kinds to the seven hues once and use the same in the layers list.', dont: 'Give a row a colour of its own outside the kind hues.' },
  ],
  size: 100733,
};
