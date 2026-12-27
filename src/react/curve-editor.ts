'use client';
// CurveEditor: the graph of values over time. Several values overlaid in their tints, the one in hand with its keys and
// the handles of the segment in hand; its value or its speed; the segment's numbers both ways (the stored four, and
// After Effects' influence and speed); keys joined or broken; snapping; several keys eased at once; zoom and pan by the
// trackpad and the fingers; the library docked beside it. It never writes the tracks: every change goes out as KeyMove
// lists, inputs while a gesture goes on and one commit when it ends. A drag is drawn from the editor's own copy, by
// ref, with the value range held still, so the key stays under the pointer; React draws its start and its end.
//
// In the Timeline's lanes (curve-lanes.ts: CurvesView) the time is theirs: their scale, their scroll, their playhead
// and their switch for snapping. What stands by them is drawn again by ref as they scroll and zoom, and only what is
// near the view.
import {
  createElement as h,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import { toCSS } from '../time/css.ts';
import { bezierOf, kindOf, spell } from '../time/ease.ts';
import { applyMoves, commitMoves } from '../time/moves.ts';
import { PRESETS } from '../time/presets.ts';
import { springOf } from '../time/spring.ts';
import { SAME_MOMENT } from '../time/track.ts';
import type { Bezier, Ease, Key, KeyMove, TimeClock, TimeModel } from '../time/types.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { sameData, useCommitHold } from './commit-hold.ts';
import { HANDLES, pullOf, type HandleAt as Side } from './canvas-transform.ts';
import { isComposed } from './composed.ts';
import { boxOf, scaleKeys, shiftKeys, type BoxRow } from './curve-box.ts';
import { ChevronDownIcon } from '../icons/icons.ts';
import { ICONS } from './curve-icons.ts';
import { CurveStageContext, LIBRARY_WIDE } from './curve-lanes.ts';
import { placeHandles, placeKeys, rangeOf, secondsPerPx, tOf, timeLines, trackPath, unitsPerPx, vOf, xOf, yOf, type Frame, type HandleAt, type Placed, type Range, type Seen, type Wear } from './curve-layout.ts';
import {
  easeEvery,
  easeKeys,
  easeMove,
  easyEase,
  flatten,
  four,
  handlesOf,
  joinKey,
  joinMoves,
  moveKeys,
  onFrame,
  ordered,
  segmentInto,
  setSegment,
  speedsOf,
  stepOf,
  STRAIGHT,
  strongerEvery,
  toggleHold,
  valueRounder,
  withSpeed,
  type Ends,
} from './curve-math.ts';
import { watchBox } from './ease-draw.ts';
import { EaseGlyph } from './ease-glyph.ts';
import { choicesOf, namedEases } from './ease-choices.ts';
import { EaseLibrary, focusFind, type EaseChoices, type EaseLibraryProps, type OwnEase } from './ease-library.ts';
import { EASE_KEYS, EASE_KEYS_ELSEWHERE, copyText, isKeys, pasteEase } from './ease-menu.ts';
import { densityAt } from './density.ts';
import { DialField, type DialFieldProps } from './dial-field.ts';
import { easeTitle, trim } from './ease-words.ts';
import { nextGesture } from './gesture.ts';
import { endsRun, escapedKey } from './key-steps.ts';
import { IconButton } from './icon-button.ts';
import { askKeys } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useMessages } from './messages-provider.ts';
import type { KindSlot } from '../styles/kinds.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Sheet } from './sheet.ts';
import type { SnapTarget } from './snap.ts';
import type { TimelinePull } from './timeline-context.ts';
import { INSET } from './timeline-math.ts';
import type { Commit } from './types.ts';
import { keepTyped } from './typing.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest, usePointerDrag, type DragAt } from './use-pointer-drag.ts';
import { useTouchView } from './use-touch-view.ts';
import { useTrackpad } from './use-trackpad.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, useMenuPlace, Value, type MenuPlace } from './value.ts';

export type CurveTrack = {
  id: string;
  name: string;
  unit: string;
  /** The value's tint: the ink, or a kind hue's slot (styles/kinds.ts); by order when left out: ink 1, then the hues. */
  tint?: 'ink' | KindSlot;
  keys: readonly Key[];
  /** Where the value cannot go, drawn hatched beyond: [0, 100] for an opacity. */
  clip?: readonly [number, number];
};

export type CurveSnap = { frames?: boolean; keys?: boolean; level?: boolean };

/** The easings it offers are those a key may arrive by: `own` and `allows` are of those. */
export type CurveEditorProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** Draws its loading state (the graph's lines and a still curve) until the consumer's tracks are ready; what shows and copies in the head works, and what changes an easing waits. */
  loading?: boolean;
  tracks: readonly CurveTrack[];
  /** The value in hand. */
  active?: string;
  onActive?(id: string): void;
  /** The seconds the graph spans, and the piece's rate. */
  length: number;
  fps: number;
  time?: number;
  clock?: TimeClock;
  mode?: 'value' | 'speed';
  defaultMode?: 'value' | 'speed';
  onMode?(mode: 'value' | 'speed'): void;
  /** Default all on; false: none. ⌃ frees one drag. */
  snap?: CurveSnap | false;
  /** The box round several chosen keys, whose sides stretch them. Default true; none under a finger. */
  box?: boolean;
  /** Key ids, unique across the tracks. */
  selected?: readonly string[];
  defaultSelected?: readonly string[];
  onSelect?(ids: string[]): void;
  /** As a hand, a key held down or a number goes; and as an easing of the library is rested on (`rest:n`), which is no
   *  choice until its commit: apply it and take it back at `onCancel`, and keep it in no history. */
  onInput?(moves: readonly KeyMove[], gesture: string): void;
  /** One gesture's end; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<readonly KeyMove[]>): void;
  /** from: the moves that put back every key the inputs moved. */
  onCancel?(from: readonly KeyMove[], gesture: string): void;
  /** The library docked at the start: open at first, or never. Default true. */
  library?: boolean;
  onSave?(saved: OwnEase): void;
  zoom?: number;
  onZoom?(zoom: number): void;
  model?: TimeModel;
  label?: string;
  ref?: Ref<HTMLDivElement>;
};


const SNAP_PX = 6;
const ZOOM: readonly [number, number] = [1, 12];
const LEAST_HIT = 10;
/** The box stands this far out of its keys, so that a handle and a key at the same corner are two things to press. */
const BOX_OUT = 12;
/** Half of what a handle of the box is drawn, its ring too, and half of what of it is hit. */
const [SIDE, SIDE_HIT] = [6, 10];
const NOTE_MS = 2400;
/** The room the read-out keeps to the graph's end; it stands over the pointer, not under it. */
const READ_WIDE = 180;
const FIRST_BOX = { w: 640, h: 240 } as const;
/** How tall the graph is in the Timeline's lanes until it is measured there. */
const LANES_TALL = 178;

const NONE: ReadonlySet<string> = new Set();

type Mode = 'value' | 'speed';
type Hit = { what: 'key'; id: string } | { what: 'handle'; which: 0 | 1 } | { what: 'side'; at: Side } | { what: 'box' } | { what: 'graph' };
/** An easing rested on in the library, one gesture: the keys it is worn by as they were, and the moves that say so. */
type Rest = { row: string; was: ReadonlyMap<string, Key>; back: () => readonly CurveTrack[]; gesture: string; moves: KeyMove[] };
/** The tracks as they are without what is worn. */
const unworn = (tracks: readonly CurveTrack[], rest: Rest | null): readonly CurveTrack[] => {
  const wears = (k: Key): boolean => (rest?.was.get(k.id)?.ease ?? k.ease) !== k.ease;
  if (!rest || !tracks.some((t) => t.id === rest.row && t.keys.some(wears))) return tracks;
  return tracks.map((t) => (t.id === rest.row ? { ...t, keys: t.keys.map((k) => (wears(k) ? { ...k, ease: rest.was.get(k.id)!.ease } : k)) } : t));
};
type Live = {
  hit: Hit;
  gesture: string;
  base: readonly CurveTrack[];
  moves: KeyMove[];
  frame: Frame;
  range: Range;
  start: { t: number; v: number };
  /** A handle's in the lanes: from where the pointer took it, in their pixels, to where it stood. It is under the pointer
   *  however they are zoomed and scrolled meanwhile. */
  grab?: number | undefined;
  alt: boolean;
  scroll: number;
  /** The keys that move with the one in hand, itself among them. */
  moving: ReadonlySet<string>;
  /** The box's: the tracks with keys in it as they stood, each with its range held still. */
  rows?: readonly BoxRow[] | undefined;
  /** A key's, in the lanes: it lands by the Timeline's one rule for what is dragged, and is drawn as its drags are. */
  pull: TimelinePull | null;
  /** A gesture's: what its cancel puts back the moves onto (commit-hold.ts), decided as it began. */
  back?: () => readonly CurveTrack[];
};
/** What is left for its return when another view of the Timeline takes its place. */
type Left = { active: string | undefined; mode: Mode; hidden: ReadonlySet<string>; overlay: boolean; library: boolean };

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const two = (n: number): string => (Number.isFinite(n) ? n.toFixed(2) : '—');
const isTyping = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
/** The still curve shown while the tracks are awaited. */
const waitingPath = (f: Frame): string => {
  const [low, high] = [f.height * 0.7, f.height * 0.3];
  return `M${xOf(f, 0)} ${low}C${f.width * 0.35} ${low} ${f.width * 0.45} ${high} ${xOf(f, f.length)} ${high}`;
};
/** Above and below what a value can be. */
const clipBoxes = (f: Frame, r: Range, clip: readonly [number, number]): { y: number; height: number }[] => [
  { y: 0, height: Math.max(0, yOf(f, r, clip[1])) },
  { y: yOf(f, r, clip[0]), height: Math.max(0, f.height - yOf(f, r, clip[0])) },
];
/** Attributes written by ref. */
const write = (el: Element | null | undefined, values: Readonly<Record<string, string | number>>): void => {
  for (const name in values) el?.setAttribute(name, String(values[name]));
};
const tintOf = (track: CurveTrack, index: number): string => {
  const tint = track.tint ?? (index === 0 ? 'ink' : (String(((index - 1) % 7) + 1) as KindSlot));
  return tint === 'ink' ? 'ink' : String(tint);
};

export function CurveEditor(props: CurveEditorProps): JSX.Element {
  const { length, fps, loading = false } = props;
  // In the Timeline's lanes, or a panel of its own.
  const stage = useContext(CurveStageContext);
  const tl = stage?.tl;
  const left = tl?.kept.get('curves') as Left | undefined;
  const messages = useMessages();
  const words = useEaseWords();
  const label = props.label ?? words.curves;
  const latest = useLatest(props);
  // Drawn, and every gesture's base: the tracks given, or as a commit of the editor's leaves them while the application
  // is silent (commit-hold.ts). Held as tracks: the commit's moves applied to the tracks they were made from.
  const kept = useCommitHold<readonly CurveTrack[]>(() => root.current?.ownerDocument.defaultView);
  // An easing rested on in the library is worn over them, so of an application that applies inputs they are read without it.
  const rest = useRef<Rest | null>(null);
  const resting = rest.current;
  const read = kept.read(props.tracks);
  const tracks = useMemo(() => unworn(read, resting), [read, resting]);
  const baseNow = (): readonly CurveTrack[] => unworn(kept.read(latest.current.tracks), rest.current);
  const sendCommit = (base: readonly CurveTrack[], c: Commit<readonly KeyMove[]>): void => {
    kept.keep({ value: applyMoves(base, c.value), from: base });
    const answer = latest.current.onCommit(c);
    kept.answer(answer);
    return answer;
  };
  const hatch = `${useId().replace(/[^a-zA-Z0-9_-]/g, '')}-hatch`;
  const snapAsk = props.snap === false ? null : { frames: true, keys: true, level: true, ...(props.snap ?? {}) };

  // ------------------------------------------------------------------------------------------------ state
  const [activeOwn, setActiveOwn] = useState<string | undefined>(left?.active);
  const active = tracks.find((t) => t.id === (props.active ?? activeOwn))?.id ?? tracks[0]?.id;
  const track = tracks.find((t) => t.id === active);
  const [modeOwn, setModeOwn] = useState<Mode>(left?.mode ?? props.defaultMode ?? 'value');
  const mode = props.mode ?? modeOwn;
  const [selOwn, setSelOwn] = useState<readonly string[]>(props.defaultSelected ?? []);
  const selected = props.selected ?? selOwn;
  const [inHandOwn, setInHand] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(left?.hidden ?? new Set());
  const [overlay, setOverlay] = useState(left?.overlay ?? true);
  const [snapOwn, setSnapOwn] = useState(snapAsk !== null);
  const snapOn = tl ? tl.snapping : snapOwn;
  const [zoomOwn, setZoomOwn] = useState(1);
  const zoom = clamp(props.zoom ?? zoomOwn, ZOOM[0], ZOOM[1]);
  const canDock = props.library !== false && (!stage || (stage.docks && !stage.folded));
  const [libOpen, setLibOpen] = useState(left?.library ?? props.library !== false);
  const [worn, setWorn] = useState<Ease | null>(null);
  const [note, setNote] = useState('');
  const [naming, setNaming] = useState<string | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>(FIRST_BOX);
  const [touch, setTouch] = useState(false);
  const [dragging, setDragging] = useState<'key' | 'handle' | 'box' | null>(null);
  const [, setSettled] = useState(0);
  const [sheet, setSheet] = useState(false);
  const menu = useMenuPlace();
  const menuOn = useRef<{ on: 'key' | 'graph'; from: HTMLElement | null }>({ on: 'graph', from: null });
  const held = useRef<Map<string, Ease>>(new Map());

  const root = useRef<HTMLDivElement | null>(null);
  const area = useRef<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  const activePath = useRef<SVGPathElement | null>(null);
  const keyMarks = useRef(new Map<string, SVGGElement>());
  const handleMarks = useRef<(SVGGElement | null)[]>([null, null]);
  const armLines = useRef<(SVGLineElement | null)[]>([null, null]);
  const bandRect = useRef<SVGRectElement | null>(null);
  const snapLine = useRef<SVGLineElement | null>(null);
  /** The box: its line, then its handles in the order of `sides`. */
  const boxMark = useRef<SVGGElement | null>(null);
  const readout = useRef<HTMLSpanElement | null>(null);
  const live = useRef<Live | null>(null);
  const playhead = useRef<SVGLineElement | null>(null);
  const footNumbers = useRef<HTMLDivElement | null>(null);
  // Of the lanes: the graph's height as measured, and what of it follows their scale besides the value in hand.
  const tall = useRef(LANES_TALL);
  const graphBox = useRef<HTMLDivElement | null>(null);
  const linePaths = useRef<(SVGPathElement | null)[]>([]);
  const otherPaths = useRef(new Map<string, SVGPathElement>());
  const clipRects = useRef<(SVGRectElement | null)[]>([]);
  const byRef = useRef<Record<'before' | 'waiting' | 'zero' | 'squeezed', SVGElement | null>>({ before: null, waiting: null, zero: null, squeezed: null });
  const doc = (): Document | undefined => root.current?.ownerDocument;

  const keys = useMemo(() => (track ? ordered(track) : []), [track]);
  /** The chosen of some keys. */
  const chosenOf = (of: readonly Key[]): ReadonlySet<string> => {
    const everywhere = new Set(selected);
    return new Set(of.map((k) => k.id).filter((id) => everywhere.has(id)));
  };
  /** What is chosen of this value: a key chosen in another's graph, or in another row of a timeline, is moved from here by
   *  the box alone. */
  const chosen = useMemo(() => chosenOf(keys), [keys, selected]);
  const roundValue = useMemo(() => valueRounder(keys, track?.clip), [keys, track?.clip]);
  const firstChosen = keys.find((k) => chosen.has(k.id))?.id;
  const inHand = keys.some((k) => k.id === inHandOwn) ? inHandOwn! : (firstChosen ?? keys[1]?.id ?? keys[0]?.id ?? null);
  const inHandIndex = keys.findIndex((k) => k.id === inHand);
  const segIndex = inHandIndex > 0 ? inHandIndex : keys.length > 1 ? 1 : -1;
  const seg = segIndex > 0 ? segmentInto(keys, segIndex) : null;
  const chosenOrHand = (): ReadonlySet<string> => (chosen.size > 0 ? chosen : new Set(inHand ? [inHand] : []));
  /** What is tried on, by the keys it would be kept on: those drawn with it, told of and committed. */
  const wear: Wear | null = worn === null ? null : { keys: new Set(easeKeys(keys, chosenOrHand()).map((k) => k.id)), ease: worn };
  const wornBy = wear ? [...wear.keys].join(' ') : '';
  const segWorn = wear && seg && wear.keys.has(seg.b.id) ? wear.ease : null;
  const segEase = seg ? (segWorn ?? seg.b.ease) : 'linear';
  const segHandles = seg ? bezierOf(segEase) : null;

  // ------------------------------------------------------------------------------------------- geometry
  const span = length > 0 ? length : 1;
  const frame: Frame = tl ? { width: tl.pps * span + 2 * INSET, height: tall.current, length: span, pad: INSET } : { width: Math.max(1, box.w * zoom), height: Math.max(1, box.h), length: span };
  /** As it stands this moment: the lanes are zoomed, and the timeline dragged taller, ahead of React. */
  const frameNow = (): Frame => (tl ? { ...frame, width: tl.lanes.width(), height: tall.current } : frame);
  /** What of the lanes is drawn (they may be sixteen times as wide as their view): the view, and half of it on either side. */
  const seenNow = (): Seen | undefined => {
    if (!tl) return undefined;
    const [from, room] = [tl.lanes.start(), tl.lanes.room()];
    return [from - room / 2, from + room * 1.5];
  };
  const rangeNow = useMemo(() => rangeOf(keys, mode, props.model, wear), [keys, mode, props.model, worn, wornBy]);
  /** While a key or a handle moves, the range stands still. */
  const frozen = useRef<Range | null>(null);
  const range = frozen.current ?? rangeNow;
  const others = useMemo(
    () =>
      overlay
        ? tracks
            .map((t, i) => ({ t, i }))
            .filter(({ t }) => t.id !== active && !hidden.has(t.id) && t.keys.length > 0)
            .map(({ t, i }) => {
              const ks = ordered(t);
              const r = live.current?.rows?.find((x) => x.row === t.id)?.range ?? rangeOf(ks, mode, props.model);
              return { id: t.id, tint: tintOf(t, i), keys: ks, range: r, d: trackPath(ks, frame, r, mode, props.model, null, undefined, seenNow()) };
            })
        : [],
    [tracks, active, hidden, overlay, mode, props.model, frame.width, frame.height, frame.length, dragging],
  );

  // The box round the chosen keys: those of every value that is drawn, each in its own range.
  const rowsOf = (from: readonly CurveTrack[], own = range): BoxRow[] => {
    if (props.box === false || loading) return [];
    return from.flatMap((t) => {
      const drawn = t.id === active ? own : others.find((o) => o.id === t.id)?.range;
      const mine = chosenOf(t.keys);
      if (!drawn || !mine.size) return [];
      const ks = ordered(t);
      return [{ row: t.id, keys: ks, chosen: mine, range: drawn, clip: t.clip, round: valueRounder(ks, t.clip) }];
    });
  };
  const rows = useMemo(() => rowsOf(tracks), [tracks, selected, range, others, active, loading, props.box]);
  /** The handles it has: the sides where the keys stand at more than one moment, top and bottom where at more than one
   *  value (the speed graph moves no value), the corners where both; while one is pulled, those it had. With none there
   *  is no box. */
  const spread = boxOf(live.current?.rows ?? rows);
  const sides = HANDLES.filter((at) => {
    const { x, y } = pullOf(at);
    return (!x || spread.to - spread.from > SAME_MOMENT) && (!y || (mode === 'value' && spread.high - spread.low > 1e-6));
  });
  /** Where it is drawn: its sides stand inside the graph for a key at its very start or end too. */
  const boxAt = (of: readonly BoxRow[], f: Frame): { x: number; y: number; width: number; height: number } => {
    const at = of.flatMap((r) => placeKeys(r.keys, f, r.range, mode, props.model).filter((p) => r.chosen.has(p.id)));
    const xs = at.map((p) => p.x);
    const ys = at.map((p) => p.y);
    const x = Math.max(SIDE, Math.min(...xs) - BOX_OUT);
    const y = Math.min(...ys) - BOX_OUT;
    return { x, y, width: Math.min(f.width - SIDE, Math.max(...xs) + BOX_OUT) - x, height: Math.max(...ys) + BOX_OUT - y };
  };
  const sideAt = (b: ReturnType<typeof boxAt>, at: Side): [number, number] => [b.x + (b.width * (pullOf(at).x + 1)) / 2, b.y + (b.height * (pullOf(at).y + 1)) / 2];
  const spotOf = (b: ReturnType<typeof boxAt>, at: Side): string => `translate(${sideAt(b, at).join(' ')})`;
  /** What a stretch comes to: the new length and its share of what it was ("1.20 s, 150%"); up and down the share alone,
   *  since values in one box may be in many units. */
  const readOf = (of: readonly BoxRow[], moves: readonly KeyMove[], at: Side): string => {
    const [was, is, { x, y }] = [boxOf(of), boxOf(of, moves), pullOf(at)];
    const wide = is.to - is.from;
    const said = [];
    if (x) said.push(words.stretched(Math.round((wide / (was.to - was.from)) * 100), two(wide)));
    if (y) said.push(words.stretched(Math.round(((is.high - is.low) / (was.high - was.low)) * 100)));
    return said.join(' · ');
  };

  useBrowserLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    return watchBox(el, (w, hh) => {
      if (w > 0 && hh > 0) setBox((now) => (now.w === w && now.h === hh ? now : { w, h: hh }));
      setTouch(densityAt(el) === 'touch');
    });
  }, []);

  // ------------------------------------------------------------------------------------------- changes out
  /** Keyframes a change could not keep joined (a neighbour that cannot carry the speed): said with the commit. */
  const unjoined = useRef<string[]>([]);
  const say = (said: string): void => {
    const s = seg;
    const t = track;
    const what = unjoined.current.length ? `${said}. ${words.cannotJoin}` : said;
    unjoined.current = [];
    setNote(what);
    announce(s && t ? words.segmentSaid(what, t.name, two(s.a.t), two(s.b.t)) : what, doc());
  };
  /** Keys moved, `of` among them. Moved in time in the lanes they are said as the rows say it: the moment it came to, and
   *  what stands there (a marker, the beat). */
  const sayMoved = (what: string, c: { value: readonly KeyMove[]; from: readonly KeyMove[] }, of: string | null): void => {
    const at = (moves: readonly KeyMove[]): number | undefined => moves.find((m) => m.key === of)?.t;
    const to = at(c.value);
    if (!tl || to === undefined || to === at(c.from)) return say(what);
    setNote(what);
    tl.say(what, to);
  };
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);

  /** Where a gesture begins: the tracks as they are now, with what was rested on in the library put back. */
  const begin = (): readonly CurveTrack[] => {
    const base = baseNow();
    endRest();
    return base;
  };
  /** One commit of moves made from the tracks as they are now; none while there are none to go by. */
  const commitNow = (moves: readonly KeyMove[], what: string, kind: 'key' | 'menu' | 'set'): unknown => {
    if (loading || moves.length === 0) return;
    const base = begin();
    const c = commitMoves(base, moves);
    if (c.value.length === 0) return;
    const answer = sendCommit(base, { value: c.value, from: c.from, gesture: nextGesture(kind), label: what }) as unknown;
    say(what);
    return answer;
  };
  const row = track?.id ?? '';

  /** A gesture taken back: the moves that put back every key its inputs moved, as it was when it began. */
  const giveBack = ({ base, back = () => base, moves, gesture }: Pick<Live, 'base' | 'back' | 'moves' | 'gesture'>): void => latest.current.onCancel?.(commitMoves(back(), moves).from, gesture);

  // ------------------------------------------------------------------------------------------- tried on
  /** An easing whose rest ended for the keys it was on, with the pointer still over it: a move there begins another. */
  const under = useRef<Ease | null>(null);
  const keysOf = (all: readonly CurveTrack[], id: string): readonly Key[] => all.find((t) => t.id === id)?.keys ?? [];
  /** What was rested on is put back, and told once: the easings, on the keys as they stand by now. */
  const endRest = (): void => {
    const r = rest.current;
    const now = new Map(r ? keysOf(baseNow(), r.row).map((k) => [k.id, k]) : []);
    rest.current = null;
    under.current = null;
    setWorn(null);
    if (!r) return;
    const from = commitMoves(r.back(), r.moves).from.flatMap((move) => (now.has(move.key) ? { ...move, t: now.get(move.key)!.t, v: now.get(move.key)!.v } : []));
    latest.current.onCancel?.(from, r.gesture);
  };
  /** The rest is of these keys and no others. */
  const restsOn = (ids: ReadonlySet<string>): boolean => {
    const r = rest.current;
    return r !== null && r.row === row && r.was.size === ids.size && [...ids].every((id) => r.was.has(id));
  };
  /** An easing of the library rested on: an input for every key it would be kept on, one gesture until it is left or kept,
   *  or other keys are chosen. It begins only here, by the pointer moving or the focus arriving on one. */
  const wearEase = (e: Ease | null): void => {
    if (e === null) return endRest();
    if (loading || live.current) return;
    if (keyRun.current) {
      escaped.escaped();
      settleKeys();
    }
    const base = baseNow();
    const on = easeKeys(ordered({ id: row, keys: keysOf(base, row) }), chosenOrHand());
    if (!restsOn(new Set(on.map((k) => k.id)))) endRest();
    under.current = null;
    if (!on.length) return;
    rest.current ??= { row, was: new Map(on.map((k) => [k.id, k])), back: kept.start(base), gesture: nextGesture('rest'), moves: [] };
    setWorn(e);
    const r = rest.current;
    r.moves = on.map((k) => easeMove(row, k, e));
    latest.current.onInput?.(r.moves, r.gesture);
  };
  /** One of the library pressed: the commit of the gesture it was rested on in; with no rest, of the keys chosen now, one of its own. */
  const keepEase = (e: Ease): unknown => {
    if (loading) return false;
    const r = rest.current;
    const said = easeTitle(e, words, PRESETS, namedEases(props));
    under.current = null;
    if (!r) return setEveryEase(e, said, 'set');
    const base = baseNow();
    r.moves = keysOf(base, r.row).filter((k) => r.was.has(k.id)).map((k) => easeMove(r.row, k, e));
    const c = commitMoves(base, r.moves);
    // The one it had: nothing comes of it.
    if (sameData(c.value, c.from)) return endRest();
    rest.current = null;
    setWorn(null);
    const answer = sendCommit(base, { value: c.value, from: c.from, gesture: r.gesture, label: said }) as unknown;
    say(said);
    return answer;
  };

  // ------------------------------------------------------------------------------------------- choosing
  const choose = (ids: string[]): void => {
    if (!latest.current.selected) setSelOwn(ids);
    latest.current.onSelect?.(ids);
  };
  const setActive = (next: string): void => {
    if (!latest.current.active) setActiveOwn(next);
    latest.current.onActive?.(next);
    setInHand(null);
  };
  const setMode = (next: Mode): void => {
    if (!latest.current.mode) setModeOwn(next);
    latest.current.onMode?.(next);
  };
  const toggleSnap = (): void => (tl ? tl.setSnapping(!snapOn) : setSnapOwn((on) => !on));
  const setZoom = (next: number, commit = true): void => {
    const z = clamp(next, ZOOM[0], ZOOM[1]);
    if (latest.current.zoom === undefined) setZoomOwn(z);
    if (commit) latest.current.onZoom?.(z);
  };
  const stepKey = (by: 1 | -1): void => {
    if (keys.length === 0) return;
    const at = inHandIndex < 0 ? 0 : clamp(inHandIndex + by, 0, keys.length - 1);
    const next = keys[at]!;
    setInHand(next.id);
    choose([next.id]);
    bring(next.t);
    keyMarks.current.get(next.id)?.focus({ preventScroll: true });
  };
  /** In the lanes: a moment out of view, or at its very edge, is brought to the middle of it. */
  const bring = (t: number): void => {
    if (!tl) return;
    const [x, from, room] = [xOf(frameNow(), t), tl.lanes.start(), tl.lanes.room()];
    if (x < from + INSET || x > from + room - INSET) tl.lanes.go(x - room / 2);
  };

  // ------------------------------------------------------------------------------------------- painting a drag
  /** Each stretch that wears what is tried on, as it was. */
  const beforePath = (f: Frame): string => keys.flatMap((k, i) => (wear?.keys.has(k.id) ? trackPath(keys, f, range, mode, props.model, null, i, seenNow()) : [])).join(' ');
  /** Nothing in hand: the tracks as they are drawn, or as `more` has them (the arrows' run). */
  const atRest = (more: Partial<Live> = {}): Live => ({ hit: { what: 'graph' }, gesture: '', base: tracks, moves: [], frame: frameNow(), range, start: { t: 0, v: 0 }, alt: false, scroll: 0, moving: NONE, pull: null, ...more });
  const paint = (live: Live, numbers = true): void => {
    const now = applyMoves(live.base, live.moves);
    const keysNow = (id: string): Key[] => ordered(now.find((x) => x.id === id)!);
    // The other values the box moves the keys of, and in a panel again as React has them (in the lanes `redraw` does that).
    for (const o of others) {
      const d = live.moves.some((m) => m.row === o.id) ? trackPath(keysNow(o.id), live.frame, o.range, mode, props.model, null, undefined, seenNow()) : tl ? null : o.d;
      if (d) write(otherPaths.current.get(o.id), { d });
    }
    if (boxMark.current) {
      const b = boxAt(rows.map((r) => ({ ...r, keys: keysNow(r.row) })), live.frame);
      [...boxMark.current.children].forEach((el, i) => write(el, i ? { transform: spotOf(b, sides[i - 1]!) } : b));
    }
    const t = now.find((x) => x.id === row);
    if (!t) return;
    const ks = ordered(t);
    activePath.current?.setAttribute('d', trackPath(ks, live.frame, live.range, mode, latest.current.model, wear, undefined, seenNow()));
    for (const p of placeKeys(ks, live.frame, live.range, mode, latest.current.model)) keyMarks.current.get(p.id)?.setAttribute('transform', `translate(${p.x} ${p.y})`);
    const index = ks.findIndex((k) => k.id === seg?.b.id);
    const hs = index > 0 ? placeHandles(ks, index, live.frame, live.range, mode, segWorn) : null;
    hs?.forEach((p, i) => {
      handleMarks.current[i]?.setAttribute('transform', `translate(${p.x} ${p.y})`);
      write(armLines.current[i], { x1: p.ax, y1: p.ay, x2: p.x, y2: p.y });
    });
    const s = index > 0 ? segmentInto(ks, index) : null;
    if (s) {
      const [from, to] = [xOf(live.frame, s.a.t), xOf(live.frame, s.b.t)];
      write(bandRect.current, { x: from, width: Math.max(0, to - from) });
      write(byRef.current.squeezed, { x: (from + to) / 2 });
    }
    const inputs = numbers ? footNumbers.current?.querySelectorAll('input') : undefined;
    if (s && inputs) {
      const hh = handlesOf(s.b.ease);
      inputs.forEach((input, i) => {
        if (i < 4) input.value = String(hh[i]);
      });
    }
  };
  /** The stretch and the size last drawn in the lanes: a scroll within it draws nothing. */
  const drawn = useRef<{ seen: Seen; width: number; height: number } | null>(null);
  /** In the lanes, whatever stands by their scale, their scroll and the graph's height, drawn again as they are now. */
  const redraw = (scrolled = false): void => {
    const el = svg.current;
    const seen = seenNow();
    if (!stage || !tl || !el || !seen) return;
    const f = frameNow();
    const was = drawn.current;
    if (scrolled && was && was.width === f.width && was.height === f.height && was.seen[0] <= tl.lanes.start() && was.seen[1] >= tl.lanes.start() + tl.lanes.room()) return;
    drawn.current = { seen, width: f.width, height: f.height };
    write(el, { width: f.width, height: f.height, viewBox: `0 0 ${f.width} ${f.height}` });
    stage.lines(f, fps, seen).forEach((d, i) => write(linePaths.current[i], { d }));
    for (const o of others) write(otherPaths.current.get(o.id), { d: trackPath(o.keys, f, o.range, mode, props.model, null, undefined, seen) });
    write(byRef.current.zero, { y1: yOf(f, range, 0), y2: yOf(f, range, 0) });
    write(byRef.current.waiting, { d: waitingPath(f) });
    if (wear?.keys.size) write(byRef.current.before, { d: beforePath(f) });
    if (track?.clip) clipBoxes(f, range, track.clip).forEach((box, i) => write(clipRects.current[i], box));
    const l = live.current;
    if (l) l.frame = f;
    paint(l ?? atRest(keyRun.current ? { base: keyRun.current.base, moves: keyRun.current.moves } : {}), false);
  };
  const redrawNow = useLatest(redraw);
  useBrowserLayoutEffect(() => tl?.lanes.listen(() => redrawNow.current(true)), [tl?.lanes]);
  useBrowserLayoutEffect(() => {
    if (!tl || !graphBox.current) return;
    return watchBox(graphBox.current, (_, high) => {
      if (high > 0) tall.current = high;
      redrawNow.current(true);
    });
  }, [Boolean(tl)]);
  const showSnap = (f: Frame, at: { x?: number; y?: number } | null): void => {
    const line = snapLine.current;
    if (!line) return;
    if (!at) {
      line.setAttribute('data-off', '');
      return;
    }
    line.removeAttribute('data-off');
    write(line, { x1: at.x ?? 0, x2: at.x ?? f.width, y1: at.y ?? 0, y2: at.y ?? f.height });
  };

  // ------------------------------------------------------------------------------------------- the pointer
  const hitRadius = (): number => {
    const el = svg.current;
    const hit = el ? parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--pu-handle-hit') ?? '') : NaN;
    return Math.max(LEAST_HIT, Number.isFinite(hit) ? hit / 2 : 0);
  };
  const hitAt = (x: number, y: number, finger = false): Hit => {
    const reach = hitRadius();
    const f = frameNow();
    const hs = seg && segHandles && segWorn === null ? placeHandles(keys, segIndex, f, range, mode) : null;
    let best = { what: 'graph' } as Hit;
    let bestD = reach;
    hs?.forEach((p, i) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= bestD) {
        bestD = d;
        best = { what: 'handle', which: i as 0 | 1 };
      }
    });
    if (best.what === 'handle') return best;
    for (const p of placeKeys(keys, f, range, mode, props.model)) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= bestD) {
        bestD = d;
        best = { what: 'key', id: p.id };
      }
    }
    if (!boxMark.current || finger) return best;
    const b = boxAt(rows, f);
    for (const at of sides) {
      const [across, down] = sideAt(b, at).map((n, i) => Math.abs((i ? y : x) - n)) as [number, number];
      const d = Math.hypot(across, down);
      if (Math.max(across, down) > SIDE_HIT || (best.what !== 'graph' && d >= bestD)) continue;
      bestD = d;
      best = { what: 'side', at };
    }
    if (best.what === 'graph' && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) return { what: 'box' };
    return best;
  };
  /** The same by the window's own measures. */
  const hitOn = (el: Element, x: number, y: number): Hit => {
    const r = el.getBoundingClientRect();
    const scale = (el.clientWidth > 0 ? r.width / el.clientWidth : 1) || 1;
    return hitAt((x - r.left) / scale, (y - r.top) / scale);
  };
  // In the lanes it is a part on the moments: what is dragged there holds to the keys of every value it has (not each has
  // a row), and a press its keys or handles are in reach of is theirs, so a finger's two taps there do not fit the lanes.
  const onLanes = useLatest({
    targets: (): SnapTarget[] => tracks.flatMap((t) => t.keys.map((k) => ({ kind: 'key' as const, t: k.t, id: k.id }))),
    press: (event: PointerEvent): boolean => {
      const el = svg.current;
      if (!el?.contains(event.target as Node)) return false;
      const drawn = el.getBoundingClientRect();
      const scale = drawn.width / frameNow().width || 1;
      return hitAt((event.clientX - drawn.left) / scale, (event.clientY - drawn.top) / scale).what !== 'graph';
    },
  });
  const joinLanes = tl?.add;
  useBrowserLayoutEffect(() => joinLanes?.({ targets: () => onLanes.current.targets(), press: (event) => onLanes.current.press(event) }), [joinLanes]);
  /** What was pressed. A drag takes the rest as it begins: a press that comes to nothing leaves the graph as it was. */
  const pressed = useRef<{ hit: Hit; alt: boolean; grab?: number | undefined } | null>(null);

  /** Snapping a key's time: onto frames, and onto other values' keys within 6 px. Returns the time and the line, if held. */
  const snapTime = (t: number, f: Frame, free: boolean, skip: ReadonlySet<string>): { t: number; x?: number } => {
    if (!snapAsk || !snapOn || free) return { t };
    if (snapAsk.keys) {
      let best: number | null = null;
      for (const other of latest.current.tracks)
        for (const k of other.keys) {
          if (skip.has(k.id)) continue;
          if (Math.abs(xOf(f, k.t) - xOf(f, t)) <= SNAP_PX && (best === null || Math.abs(k.t - t) < Math.abs(best - t))) best = k.t;
        }
      if (best !== null) return { t: best, x: xOf(f, best) };
    }
    return { t: snapAsk.frames ? onFrame(t, fps) : t };
  };

  /**
   * Where a moment that stood at `from` is brought by the hand, and what draws it once it is known where it came to:
   * stopped by a key beside it, it does not stand where the guide would be. In the lanes it lands where it would in the
   * rows: by the Timeline's rule, on a frame. While the hand asks for no other frame, one that stood between two keeps its
   * own moment: a drag straight up moves no time.
   */
  const bringTo = ({ pull, frame: f, moving }: Live, from: number, at: DragAt, still: boolean): { t: number; show(is: number): void } => {
    if (pull) {
      const landing = still ? null : pull.land(from + pull.by(at), at);
      const own = !landing || (landing.kind === 'frame' && landing.t === onFrame(from, fps));
      const t = own ? from : onFrame(landing.t, fps);
      return { t, show: (is) => pull.show(is, !own && Math.abs(is - t) < SAME_MOMENT ? { ...landing, t } : { t: is, kind: 'frame', guide: null }, at) };
    }
    const { t, x } = still ? { t: from, x: undefined } : snapTime(from + at.dx * secondsPerPx(f), f, at.ctrlKey, moving);
    return { t, show: (is) => showSnap(f, x !== undefined && Math.abs(is - t) < SAME_MOMENT ? { x } : null) };
  };
  /** The read-out beside the pointer, and over it, within what is seen of the graph; none without a word. */
  const tell = (at?: DragAt, said = ''): void => {
    const el = readout.current;
    if (!el) return;
    el.hidden = !at;
    if (!at) return;
    el.textContent = said;
    const from = tl ? tl.lanes.start() : 0;
    el.style.left = `${Math.min(at.x + from - live.current!.scroll + 12, from + (tl ? tl.lanes.room() : box.w) - READ_WIDE)}px`;
    el.style.top = `${Math.max(0, at.y - 30)}px`;
  };
  const dragMove = (at: DragAt): void => {
    const l = live.current;
    if (!l || !track) return;
    const f = l.frame;
    const t0 = l.base.find((x) => x.id === row);
    if (!t0) return;
    const ks = ordered(t0);
    if (l.hit.what === 'graph') {
      // A finger on the empty graph pans along time.
      if (scroller.current) scroller.current.scrollLeft = l.scroll - at.dx;
      return;
    }
    const { hit, rows: held } = l;
    if (hit.what !== 'handle') {
      const side = hit.what === 'side' ? pullOf(hit.at) : null;
      const from = l.start.t;
      const up = mode === 'value' ? -at.dy * unitsPerPx(f, held ? { low: 0, high: 1 } : l.range) : 0;
      // (Top and bottom alone bring no moment anywhere.)
      const to = side?.x === 0 ? null : bringTo(l, from, at, !side && at.shiftKey);
      const t = to?.t ?? from;
      l.moves = !held
        ? moveKeys(row, ks, l.moving, t - from, up, 1 / fps, frame.length, roundValue)
        : hit.what === 'side'
          ? scaleKeys(held, hit.at, { t, y: l.start.v + up }, at.altKey, fps, frame.length)
          : shiftKeys(held, t - from, up, fps, frame.length);
      const is = held && boxOf(held, l.moves);
      to?.show(is ? (side && side.x > 0 ? is.to : is.from) : l.moves.find((m) => m.key === (hit as { id: string }).id)!.t);
      if (hit.what === 'side') tell(at, readOf(held!, l.moves, hit.at));
    } else {
      const s = segmentInto(ks, segIndex);
      if (!s) return;
      const which = hit.which;
      const hh = handlesOf(s.b.ease);
      const pointerT = tOf(f, tl && l.grab !== undefined ? at.x + tl.lanes.start() + l.grab : xOf(f, l.start.t) + at.dx);
      const pointerV = vOf(f, l.range, yOf(f, l.range, l.start.v) + at.dy);
      let next: Bezier;
      let line: { x?: number; y?: number } | null = null;
      if (mode === 'value') {
        let x = s.dt > 0 ? (pointerT - s.a.t) / s.dt : hh[which * 2]!;
        let y = s.dv !== 0 ? (pointerV - s.a.v) / s.dv : hh[which * 2 + 1]!;
        if (snapAsk?.level !== false && snapOn && !at.ctrlKey) {
          for (const third of [1 / 3, 2 / 3])
            if (Math.abs(xOf(f, s.a.t + third * s.dt) - xOf(f, s.a.t + x * s.dt)) <= SNAP_PX) {
              x = third;
              line = { x: xOf(f, s.a.t + third * s.dt) };
            }
          const level = which === 0 ? 0 : 1;
          if (s.dv !== 0 && Math.abs(yOf(f, l.range, s.a.v + level * s.dv) - yOf(f, l.range, s.a.v + y * s.dv)) <= SNAP_PX) {
            y = level;
            line = { y: yOf(f, l.range, s.a.v + level * s.dv) };
          }
        }
        x = clamp(x, 0, 1);
        y = clamp(y, -4, 4);
        next = which === 0 ? [x, y, hh[2], hh[3]] : [hh[0], hh[1], x, y];
      } else {
        const share = s.dt > 0 ? clamp(which === 0 ? (pointerT - s.a.t) / s.dt : (s.b.t - pointerT) / s.dt, 0, 1) : 0;
        let speed = pointerV;
        if (snapOn && !at.ctrlKey && Math.abs(yOf(f, l.range, 0) - yOf(f, l.range, speed)) <= SNAP_PX) {
          speed = 0;
          line = { y: yOf(f, l.range, 0) };
        }
        next = withSpeed(s, hh, which === 0 ? 'out' : 'in', share, speed);
      }
      // Each move works the change out again from the start of the drag: what it could not keep joined is this move's.
      unjoined.current = [];
      l.moves = setSegment(row, ks, segIndex, next.map(four) as unknown as Bezier, which === 0 ? 'out' : 'in', l.alt || at.altKey, unjoined.current);
      showSnap(f, line);
    }
    paint(l);
    latest.current.onInput?.(l.moves, l.gesture);
  };

  const endDrag = (): void => {
    tell();
    live.current?.pull?.end();
    live.current = null;
    frozen.current = null;
    setDragging(null);
    setSettled((n) => n + 1);
    snapLine.current?.setAttribute('data-off', '');
  };

  const drag = usePointerDrag<SVGSVGElement & HTMLElement>({
    disabled: loading,
    onPress: (at) => {
      pressed.current = null;
      if (!track) return;
      unjoined.current = [];
      const hit = hitAt(at.x, at.y, at.pointerType === 'touch');
      // What is typed is kept first: a number of its own is the key in hand's, and the press may take another in hand.
      keepTyped(svg.current);
      const taken = tl && hit.what === 'handle' ? placeHandles(keys, segIndex, frameNow(), range, mode)?.[hit.which] : undefined;
      pressed.current = { hit, alt: at.altKey, grab: tl && taken ? taken.x - at.x - tl.lanes.start() : undefined };
      if (hit.what === 'key') {
        setInHand(hit.id);
        if (at.altKey) return;
        const one = touch || !at.shiftKey;
        if (one && !chosen.has(hit.id)) choose([hit.id]);
        else if (!one) choose(chosen.has(hit.id) ? selected.filter((s) => s !== hit.id) : [...selected, hit.id]);
      }
    },
    onStart: (at) => {
      if (!pressed.current || !track) return false;
      const { hit, alt, grab } = pressed.current;
      if (hit.what === 'graph' && at.pointerType !== 'touch') return false;
      // An arrow still held ends as the hand takes over. What is dragged is taken from where that leaves it.
      if (keyRun.current) {
        escaped.escaped();
        settleKeys();
      }
      const base = begin();
      const now = ordered(base.find((t) => t.id === track.id) ?? track);
      const standing = base === tracks ? range : rangeOf(now, mode, props.model, wear);
      const f = frameNow();
      const key = hit.what === 'key' ? now.find((k) => k.id === hit.id) : undefined;
      // The box's: its keys as they stand now, and the side of it, or its start, that the hand brings somewhere.
      const mine = hit.what === 'side' || hit.what === 'box' ? rowsOf(base, standing) : undefined;
      const spans = mine?.length ? boxOf(mine) : undefined;
      const side = hit.what === 'side' ? pullOf(hit.at) : { x: -1, y: 0 };
      const handle = hit.what === 'handle' && seg ? placeHandles(now, segIndex, f, standing, mode)?.[hit.which] : undefined;
      if (hit.what !== 'graph' && !key && !handle && !spans) return false;
      const start = handle ? { t: tOf(f, handle.x), v: vOf(f, standing, handle.y) } : spans ? { t: side.x > 0 ? spans.to : spans.from, v: side.y > 0 ? spans.low : spans.high } : { t: key?.t ?? 0, v: key?.v ?? 0 };
      // Of the chosen keys those of this value go along; the others stand where they are, for it to hold to.
      const moving = mine ? chosenOf(mine.flatMap((r) => r.keys)) : key && chosen.has(key.id) ? chosenOf(now) : new Set(key && [key.id]);
      const pull = tl && (key || (spans && side.x)) && svg.current ? tl.pull('key', moving, svg.current as SVGSVGElement & HTMLElement) : null;
      live.current = { hit, gesture: at.gesture, base, back: kept.start(base), moves: [], frame: f, range: standing, start, grab, alt, scroll: tl ? tl.lanes.start() : (scroller.current?.scrollLeft ?? 0), moving, pull, rows: mine };
      frozen.current = standing;
      if (hit.what !== 'graph') setDragging(hit.what === 'side' ? 'box' : hit.what);
      return true;
    },
    onMove: dragMove,
    onEnd: (at, moved) => {
      const l = live.current;
      const hit = pressed.current?.hit;
      if (!hit) return;
      endDrag();
      if (!moved) {
        if (hit.what === 'key' && at.altKey) {
          const k = keys.find((x) => x.id === hit.id);
          if (k) toggleJoinOf(k, 'set');
        } else if (hit.what === 'graph' || hit.what === 'box') choose([]);
        return;
      }
      if (!l) return;
      const c = commitMoves(l.base, l.moves);
      // A drag that came back where it began is told as a cancel: one commit or one cancel a gesture.
      if (l.moves.length === 0 || c.value.length === 0) {
        giveBack(l);
        return;
      }
      const bent = l.hit.what === 'handle';
      const what = l.hit.what === 'side' ? words.stretchKeys : words.moveKeys;
      sendCommit(l.base, { value: c.value, from: c.from, gesture: l.gesture, label: bent ? words.easing : what });
      if (l.hit.what === 'side') say(words.easeSaid(what, readOf(l.rows!, l.moves, l.hit.at)));
      else sayMoved(bent ? easeTitle(spell(handlesOf(l.moves.find((m) => m.key === seg?.b.id)?.ease ?? 'linear')), words, PRESETS, namedEases(props)) : what, c, l.hit.what === 'key' ? l.hit.id : l.moves[0]!.key);
    },
    onCancel: () => {
      const l = live.current;
      if (!l) return;
      paint({ ...l, moves: [] });
      endDrag();
      if (l.moves.length) giveBack(l);
    },
  });
  const svgRef = useMemo(
    () => (el: SVGSVGElement | null) => {
      svg.current = el;
      return drag.ref(el as (SVGSVGElement & HTMLElement) | null);
    },
    [drag.ref],
  );

  // ------------------------------------------------------------------------------------------- the view
  /** Where a zoom about a point puts the scroll: the time under the point stays under it. */
  const pendingScroll = useRef<number | null>(null);
  const zoomAbout = (factor: number, x: number): void => {
    const sc = scroller.current;
    const now = latest.current.zoom ?? zoomNow.current;
    const next = clamp(now * factor, ZOOM[0], ZOOM[1]);
    if (!sc || next === now) return;
    const f0: Frame = { width: box.w * now, height: box.h, length: frame.length };
    const t = tOf(f0, sc.scrollLeft + x);
    const f1: Frame = { ...f0, width: box.w * next };
    pendingScroll.current = xOf(f1, t) - x;
    zoomNow.current = next;
    setZoom(next, false);
  };
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  useBrowserLayoutEffect(() => {
    if (pendingScroll.current !== null && scroller.current) {
      scroller.current.scrollLeft = Math.max(0, pendingScroll.current);
      pendingScroll.current = null;
    }
  });
  useTrackpad(area, scroller, (factor, at) => zoomAbout(factor, at.x), [], { onEnd: () => latest.current.onZoom?.(zoomNow.current) });
  useTouchView(area, {
    zoom: (factor, at) => zoomAbout(factor, at.x - (scroller.current?.offsetLeft ?? 0)),
    pan: (dx) => {
      if (scroller.current) scroller.current.scrollLeft -= dx;
    },
    start: () => drag.cancel(),
    end: () => latest.current.onZoom?.(zoomNow.current),
  });
  const fit = (): void => {
    if (tl) return tl.lanes.fit();
    setZoom(1);
    if (scroller.current) scroller.current.scrollLeft = 0;
  };

  // The playhead: at `time`, or following the clock outside React.
  useEffect(() => {
    const clock = props.clock;
    const line = playhead.current;
    if (!clock || !line) return;
    const draw = (t: number): void => {
      const x = xOf(frameOf.current, t);
      write(line, { x1: x, x2: x });
      line.removeAttribute('data-off');
    };
    draw(clock.now());
    return clock.listen(draw);
  }, [props.clock]);
  const frameOf = useRef(frame);
  frameOf.current = frame;

  // ------------------------------------------------------------------------------------------- commands
  const ease = (ends: Ends, kind: 'key' | 'menu' = 'key'): unknown => commitNow(easyEase(row, keys, chosenOrHand(), ends), ends === 'both' ? words.easyEase : ends === 'in' ? words.easeIn : words.easeOut, kind);
  // An easing chosen by its name, or a step along its family, is one that is allowed; what shapes a curve is told as a hand's is.
  const may = (e: Ease): boolean => props.allows?.(e) !== false;
  const allowed = (moves: readonly KeyMove[]): readonly KeyMove[] => moves.filter(({ ease: e }) => e === undefined || may(e));
  const setEveryEase = (e: Ease, what: string, kind: 'key' | 'menu' | 'set' = 'key'): unknown => commitNow(allowed(easeEvery(row, keys, chosenOrHand(), e)), what, kind);
  const hold = (kind: 'key' | 'menu' = 'key'): void => {
    if (loading) return;
    const r = toggleHold(row, keys, chosenOrHand(), held.current);
    // (What it gives back was the key's own: that is not chosen.)
    const moves = r.moves.filter((move) => allowed([move]).length || held.current.get(move.key) === move.ease);
    if (!moves.length) return;
    held.current = r.kept;
    commitNow(moves, words.hold, kind);
  };
  const doFlatten = (kind: 'key' | 'menu' = 'key'): unknown => commitNow(flatten(row, keys, chosenOrHand()), words.flatten, kind);
  const doStronger = (by: 1 | -1): unknown => commitNow(allowed(strongerEvery(row, keys, chosenOrHand(), by)), by > 0 ? words.stronger : words.softer, 'key');
  const toggleJoinOf = (k: Key, kind: 'key' | 'menu' | 'set'): void => {
    const cannot: string[] = [];
    const moves = joinKey(row, keys, k.id, !k.tie, cannot);
    if (cannot.length) {
      setNote(words.cannotJoin);
      announce(words.cannotJoin, doc());
      return;
    }
    commitNow(moves, k.tie ? words.breakKey : words.joinKey, kind);
  };
  const toggleJoin = (kind: 'key' | 'menu' | 'set' = 'set'): void => {
    const k = keys.find((x) => x.id === inHand);
    if (k) toggleJoinOf(k, kind);
  };
  /** In the lanes, as in the rows they stand for: K puts a key of the value in hand at the playhead, or takes it away. */
  const keyHere = (): void => {
    if (!tl || !track || loading) return;
    const t = clamp(onFrame(tl.bus.now(), fps), 0, frame.length);
    const here = keys.find((x) => Math.abs(x.t - t) < 0.5 / fps);
    if (here) return void commitNow([{ row, key: here.id, t: here.t, deleted: true }], messages.deleteKeyframe, 'key');
    const id = tl.newKey();
    const v = keys.length ? (props.model ?? tl.model).valueAt(track, t) : clamp(0, track.clip?.[0] ?? 0, track.clip?.[1] ?? 0);
    commitNow([{ row, key: id, t, v, ease: tl.newKeyEase }], messages.addKeyframe, 'key');
    setInHand(id);
  };
  const deleteChosen = (): void => {
    const gone = keys.filter((x) => chosen.has(x.id));
    if (!tl || !gone.length || loading) return;
    // The keyboard goes on from the key that stands where they stood.
    const next = keys.find((x) => !chosen.has(x.id) && x.t > gone[0]!.t) ?? keys.filter((x) => !chosen.has(x.id)).pop();
    commitNow(gone.map((x) => ({ row, key: x.id, t: x.t, deleted: true as const })), tl.words.deleteKeys, 'key');
    choose([]);
    setInHand(next?.id ?? null);
    (next ? keyMarks.current.get(next.id) : stopHere())?.focus({ preventScroll: true });
  };
  /** Where the keyboard stands when no key asks for it: the value in hand in the list; folded, the key in hand. */
  const stopHere = (): HTMLElement | null | undefined => {
    for (const at of ['[role="option"][tabindex="0"]', '.pu-curves__key[tabindex="0"]', 'button']) {
      const el = root.current?.querySelector<HTMLElement>(at);
      if (el) return el;
    }
  };
  const copyEase = (): void => {
    if (seg) copyText(seg.b.ease, doc(), words.copied);
  };
  const pasteOnto = (kind: 'key' | 'menu' = 'key'): void => pasteEase(doc(), words, (e) => setEveryEase(e, words.pasteEasing, kind), props.allows);
  const toggleLibrary = (): void => {
    if (!canDock) return;
    if (touch) {
      setSheet((s) => !s);
      return;
    }
    setLibOpen((open) => !open);
  };
  // In the lanes the library is docked at their start, and they give it the room; and what was open, in hand and shown
  // here waits for the view's return.
  const libraryBox = useRef<HTMLDivElement | null>(null);
  const docked = Boolean(tl && canDock && libOpen);
  useBrowserLayoutEffect(() => {
    if (!tl || !docked) return;
    tl.lanes.dock(libraryBox.current?.offsetWidth || LIBRARY_WIDE);
    return () => tl.lanes.dock(0);
  }, [tl?.lanes, docked]);
  // The keyboard comes with the view, when it was on one of the rows: to the same key, where it is in hand. And it stays
  // in the view when the list or the library it is in goes.
  useBrowserLayoutEffect(() => tl?.takeKeyboard((key) => (key ? keyMarks.current.get(key) : null) ?? stopHere()), [docked, Boolean(stage?.folded)]);
  useEffect(() => {
    tl?.kept.set('curves', { active: activeOwn, mode: modeOwn, hidden, overlay, library: libOpen } satisfies Left);
  });
  // E puts the keyboard in the library's find field, once it is drawn and shown.
  const findAfterOpen = useRef(false);
  useBrowserLayoutEffect(() => {
    if (findAfterOpen.current && libOpen) focusFind(root.current);
    findAfterOpen.current = false;
  }, [libOpen]);

  /** The keys as one gesture: a press an input, the release the commit; moves of the chosen keys or a handle. Arrows
   *  held together are one gesture: each moves on from where the others left the keys, and it commits once, at the last
   *  release. */
  const keyRun = useRef<{ down: Set<string>; base: readonly CurveTrack[]; back: () => readonly CurveTrack[]; moves: KeyMove[]; gesture: string; what: string; frames: number } | null>(null);
  // After every render with no gesture going on, what a gesture painted by ref is painted again from the tracks drawn
  // (what the application gives, or inside <HoldCommits> a commit it has not applied yet), as Value, the Dial and Handle
  // do: React redraws only what its props change, so a commit refused by leaving the tracks as they were, or not
  // applied, would leave a key where the gesture left it. Every gesture's end renders once, so this runs after it.
  useBrowserLayoutEffect(() => {
    if (tl) return redraw();
    if (live.current || keyRun.current) return;
    paint(atRest(), false);
  });
  // Arrows still down when Esc took their run back: their repeats start nothing until a key is freshly pressed.
  const [escaped] = useState(escapedKey);
  const settleKeys = (): void => {
    const r = keyRun.current;
    keyRun.current = null;
    if (!r) return;
    setSettled((n) => n + 1);
    const c = commitMoves(r.base, r.moves);
    // Arrows that came back where they began (→ then ←) leave every key as it was: a cancel, not a commit.
    if (c.value.length && !sameData(c.value, c.from)) {
      sendCommit(r.base, { value: c.value, from: c.from, gesture: r.gesture, label: r.what });
      if (r.what === words.stretchKeys) say(words.easeSaid(r.what, readOf(rowsOf(r.base), r.moves, 'e')));
      else sayMoved(r.what, c, inHand);
    } else giveBack(r);
  };
  const keyStep = (key: string, what: string, make: (now: readonly Key[], run: NonNullable<typeof keyRun.current>) => KeyMove[]): void => {
    if (loading) return;
    // A stretch is worked out from where the keys stood: it is no part of a move.
    if (keyRun.current && (keyRun.current.what === words.stretchKeys) !== (what === words.stretchKeys)) settleKeys();
    if (!keyRun.current) {
      const base = begin();
      keyRun.current = { down: new Set(), base, back: kept.start(base), moves: [], gesture: nextGesture('key'), what, frames: 0 };
    }
    const r = keyRun.current;
    r.down.add(key);
    // Keys moved in time and in value by arrows held together are keys moved, as a drag says it.
    if (r.what !== what) r.what = words.moveKeys;
    const now = applyMoves(r.base, r.moves).find((t) => t.id === row);
    if (!now) return;
    r.moves = joinMoves(r.moves, make(ordered(now), r));
    paint(atRest({ base: r.base, moves: r.moves }));
    latest.current.onInput?.(r.moves, r.gesture);
  };
  const cancelKeys = (): boolean => {
    const r = keyRun.current;
    keyRun.current = null;
    if (!r) return false;
    escaped.escaped();
    paint(atRest({ base: r.base }));
    setSettled((n) => n + 1);
    if (r.moves.length) giveBack(r);
    return true;
  };

  // Another value stands in the graph now (the application chose it, or gives its tracks in another order): a drag of the
  // one before is given up, and an arrow held over it has come as far as it goes.
  useBrowserLayoutEffect(() => {
    drag.cancel();
    if (keyRun.current) escaped.escaped();
    settleKeys();
  }, [row]);
  // Other keys are chosen now, or another is in hand, under a pointer that still rests on an easing: the rest is over, and
  // what it was tried on is put back. Nothing begins here: what is told may choose again.
  useBrowserLayoutEffect(() => {
    if (!wear || restsOn(wear.keys)) return;
    endRest();
    under.current = wear.ease;
  });
  // Its tracks are waited for: what was going on in those there were is put back.
  useBrowserLayoutEffect(() => {
    if (!loading) return;
    drag.cancel();
    if (rest.current) endRest();
    cancelKeys();
  }, [loading]);

  // The editor going (another view chosen by a key while a drag or an arrow is held) ends what was going on in it: told
  // as a cancel, as Esc would tell it, so an application that applies inputs is not left with half a gesture.
  useEffect(
    () => () => {
      if (rest.current) endRest();
      const going = live.current ?? keyRun.current;
      live.current?.pull?.end();
      live.current = null;
      keyRun.current = null;
      if (going?.moves.length) giveBack(going);
    },
    [],
  );

  /** A key the arrows' run cannot go on after (key-steps.ts, endsRun): it commits, and the keys still down then start
   *  nothing until freshly pressed. */
  const heedKeys = (event: { key: string; metaKey: boolean }): void => {
    if (!keyRun.current || !endsRun(event)) return;
    settleKeys();
    escaped.escaped();
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    heedKeys(event);
    if (isTyping(event.target)) return;
    // While the hand has a key or a handle the keys wait. Esc, which the hand hears first, has ended that by now.
    if (live.current) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape') {
      if (cancelKeys()) {
        event.preventDefault();
        return;
      }
      if (worn) {
        endRest();
        event.preventDefault();
        return;
      }
      if (selected.length) {
        choose([]);
        event.preventDefault();
      }
      return;
    }
    if (isMenuKey(event)) {
      event.preventDefault();
      const focusedKey = (event.target as Element).closest?.('[data-pu-key]');
      openMenu(focusedKey ? 'key' : inHand ? 'key' : 'graph', placeAt((event.target as Element) ?? root.current!));
      return;
    }
    const k = event.key;
    const target = event.target as Element;
    const onHandle = target.closest?.('[data-pu-handle]');
    const is = askKeys(event.nativeEvent, doc());
    if (k === 'F9' && !event.altKey) {
      event.preventDefault();
      ease(event.shiftKey ? (event.metaKey || event.ctrlKey ? 'out' : 'in') : 'both');
      return;
    }
    if (isKeys(event, EASE_KEYS.copy, doc())) {
      event.preventDefault();
      copyEase();
      return;
    }
    if (isKeys(event, EASE_KEYS.paste, doc())) {
      event.preventDefault();
      pasteOnto();
      return;
    }
    if (is('⌘ A')) {
      event.preventDefault();
      choose(keys.map((x) => x.id));
      return;
    }
    if (is('⇧ 3')) {
      event.preventDefault();
      setMode(mode === 'value' ? 'speed' : 'value');
      return;
    }
    if (is('⇧ 1')) {
      event.preventDefault();
      fit();
      return;
    }
    if (is('H')) return void (event.preventDefault(), hold());
    if (is(']')) return void (event.preventDefault(), doStronger(1));
    if (is('[')) return void (event.preventDefault(), doStronger(-1));
    if (is(EASE_KEYS.library)) {
      event.preventDefault();
      findAfterOpen.current = !libOpen;
      toggleLibrary();
      return;
    }
    if (is(',')) return void (event.preventDefault(), stepKey(-1));
    if (is('.')) return void (event.preventDefault(), stepKey(1));
    if (tl && is('K')) return void (event.preventDefault(), keyHere());
    if (tl && (is('Backspace') || is('Delete'))) return void (event.preventDefault(), deleteChosen());
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const dir = arrows[k];
    if (!dir || event.metaKey || event.ctrlKey || !track) return;
    const stretches = dir[0] !== 0 && event.altKey && event.shiftKey && !onHandle && sides.includes('e');
    // In a Timeline an arrow is the playhead's, unless a key is chosen or has the keyboard.
    if (tl && !stretches && !onHandle && !chosen.size && !target.closest?.('[data-pu-key]')) return;
    event.preventDefault();
    if (escaped.ignores(event)) return;
    if (onHandle && seg) {
      const which = Number((onHandle as HTMLElement).dataset.puHandle) as 0 | 1;
      const by = event.shiftKey ? 0.1 : event.altKey ? 0.001 : 0.01;
      keyStep(k, words.easing, (ks) => {
        const s = segmentInto(ks, segIndex);
        if (!s) return [];
        const hh = handlesOf(s.b.ease);
        const next: Bezier = which === 0 ? [clamp(hh[0] + dir[0] * by, 0, 1), clamp(hh[1] + dir[1] * by, -4, 4), hh[2], hh[3]] : [hh[0], hh[1], clamp(hh[2] + dir[0] * by, 0, 1), clamp(hh[3] + dir[1] * by, -4, 4)];
        unjoined.current = [];
        return setSegment(row, ks, segIndex, next.map(four) as unknown as Bezier, which === 0 ? 'out' : 'in', false, unjoined.current);
      });
      return;
    }
    if (stretches) {
      // The last of the keys a frame out or in, the others keeping their share of the way to the first.
      keyStep(k, words.stretchKeys, (_, run) => {
        const of = rowsOf(run.base);
        const { to } = boxOf(of);
        const moves = scaleKeys(of, 'e', { t: to + (run.frames + dir[0]) / fps, y: 0 }, false, fps, frame.length);
        run.frames = Math.round((boxOf(of, moves).to - to) * fps);
        return moves;
      });
      return;
    }
    const moving = chosenOrHand();
    if (moving.size === 0) return;
    if (dir[0] !== 0) {
      const frames = event.shiftKey ? 10 : 1;
      keyStep(k, words.moveKeys, (ks) => moveKeys(row, ks, moving, (dir[0] * frames) / fps, 0, 1 / fps, frame.length, roundValue));
    } else {
      const unit = stepOf(keys, track.clip);
      const by = unit * (event.shiftKey ? 10 : event.altKey ? 0.1 : 1) * dir[1];
      keyStep(k, words.keyValue, (ks) => moveKeys(row, ks, moving, 0, by, 1 / fps, frame.length, roundValue));
    }
  };

  const keyUp = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    heedKeys(event);
    const r = keyRun.current;
    if (r?.down.delete(event.key) && r.down.size === 0) settleKeys();
  };
  const blur = (event: { relatedTarget: EventTarget | null }): void => {
    if (event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget)) return;
    if (keyRun.current) escaped.escaped();
    settleKeys();
  };

  // ------------------------------------------------------------------------------------------- the menus
  const openMenu = (on: 'key' | 'graph', place: MenuPlace): void => {
    const at = doc()?.activeElement;
    menuOn.current = { on, from: at instanceof HTMLElement ? at : root.current };
    menu.open(place);
  };
  // A number, or an easing of its library, is the deeper thing: its hold and its right click are its own menu's, and the
  // editor's is not opened over it.
  const deeper = (target: EventTarget | null): boolean => Boolean((target as Element | null)?.closest?.('.pu-value, [data-pu-item]'));
  const { handlers: longPress } = useLongPress((at) => {
    if (at.pointerType !== 'mouse') drag.cancel();
    const el = svg.current;
    if (!el) return openMenu('graph', placeOf(at));
    const hit = hitOn(el, at.x, at.y);
    if (hit.what === 'key') {
      setInHand(hit.id);
      if (!chosen.has(hit.id)) choose([hit.id]);
    }
    openMenu(hit.what === 'key' || hit.what === 'handle' ? 'key' : 'graph', placeOf(at));
  }, { yieldInside: true });
  const press = {
    ...longPress,
    onContextMenu: (event: Parameters<typeof longPress.onContextMenu>[0]) => {
      if (!deeper(event.target)) longPress.onContextMenu(event);
    },
  };
  const keyMenu = (): MenuEntry[] => {
    const k = keys.find((x) => x.id === inHand);
    const lines: MenuEntry[] = [];
    if (canDock) lines.push({ id: 'library', label: words.everyEasing, keys: 'E', onSelect: () => toggleLibrary() });
    lines.push(
      { id: 'easy', label: words.easyEase, keys: 'F9', onSelect: () => ease('both', 'menu') },
      { id: 'in', label: words.easeIn, keys: '⇧ F9', onSelect: () => ease('in', 'menu') },
      { id: 'out', label: words.easeOut, keys: '⇧ ⌘ F9', onSelect: () => ease('out', 'menu') },
      ...(may('linear') ? [{ id: 'linear', label: words.linear, onSelect: () => setEveryEase('linear', words.linear, 'menu') }] : []),
      ...(may('hold') ? [{ id: 'hold', label: words.hold, keys: 'H', onSelect: () => hold('menu') }] : []),
      { type: 'separator' },
      { id: 'join', label: k?.tie ? words.breakKey : words.joinKey, keys: '⌥ Click', disabled: !k, onSelect: () => toggleJoin('menu') },
      { id: 'copy', label: words.copyEasing, keys: EASE_KEYS.copy, otherKeys: EASE_KEYS_ELSEWHERE.copy, disabled: !seg, onSelect: copyEase },
      { id: 'paste', label: words.pasteEasing, keys: EASE_KEYS.paste, otherKeys: EASE_KEYS_ELSEWHERE.paste, onSelect: () => pasteOnto('menu') },
      { id: 'css', label: words.copyAsCss, disabled: !seg, onSelect: () => seg && copyText(toCSS(seg.b.ease, seg.dt), doc(), words.copied) },
    );
    // Its name is typed in the foot.
    if (props.onSave && !stage?.folded) lines.push({ id: 'keep', label: words.keepAs, disabled: !seg, onSelect: () => setNaming('') });
    return lines;
  };
  const graphMenu = (): MenuEntry[] => [
    { id: 'fit', label: words.fit, keys: '⇧ 1', onSelect: fit },
    { id: 'mode', label: mode === 'value' ? words.showSpeed : words.showValue, keys: '⇧ 3', onSelect: () => setMode(mode === 'value' ? 'speed' : 'value') },
    { id: 'snap', label: words.snappingOn, checked: snapOn, disabled: !snapAsk, onSelect: toggleSnap },
    { type: 'separator' },
    { id: 'all', label: words.selectEveryKey, keys: '⌘ A', onSelect: () => choose(keys.map((x) => x.id)) },
    { id: 'overlay', label: words.everyValue, checked: overlay, onSelect: () => setOverlay((o) => !o) },
  ];

  // ------------------------------------------------------------------------------------------- the foot's numbers
  const numberBase = useRef<{ gesture: string; base: readonly CurveTrack[]; back: () => readonly CurveTrack[] } | null>(null);
  const segmentFrom = (gesture: string): readonly CurveTrack[] => {
    if (numberBase.current?.gesture !== gesture) {
      const base = begin();
      numberBase.current = { gesture, base, back: kept.start(base) };
    }
    return numberBase.current.base;
  };
  const movesFor = (base: readonly CurveTrack[], make: (h: Bezier, s: NonNullable<typeof seg>) => Bezier, moved: 'out' | 'in' | 'both'): KeyMove[] => {
    const t = base.find((x) => x.id === row);
    if (!t) return [];
    const ks = ordered(t);
    const s = segmentInto(ks, segIndex);
    if (!s) return [];
    unjoined.current = [];
    return setSegment(row, ks, segIndex, make(handlesOf(s.b.ease), s), moved, false, unjoined.current);
  };
  const numberField = (key: string, p: { label: string; prefix?: string; unit?: string; value: number; min?: number; max?: number; step: number; precision?: number; reset: number; moved: 'out' | 'in'; make: (h: Bezier, v: number, s: NonNullable<typeof seg>) => Bezier; off?: string | boolean }) => {
    const { reset, moved, make, off, ...own } = p;
    const given: DialFieldProps = {
      ...own,
      resetValue: reset,
      onInput: (v, gesture) => latest.current.onInput?.(movesFor(segmentFrom(gesture), (hh, s) => make(hh, v, s), moved), gesture),
      onCommit: (c) => {
        const begun = numberBase.current?.gesture === c.gesture ? numberBase.current : null;
        const base = begun ? begun.base : begin();
        numberBase.current = null;
        const moves = movesFor(base, (hh, s) => make(hh, c.value, s), moved);
        const done = commitMoves(base, moves);
        if (done.value.length) {
          const answer = sendCommit(base, { value: done.value, from: done.from, gesture: c.gesture, label: words.easing });
          say(words.easing);
          return answer;
        }
        if (begun) giveBack({ ...begun, moves });
      },
      onCancel: (_v, gesture) => {
        const begun = numberBase.current?.gesture === gesture ? numberBase.current : null;
        numberBase.current = null;
        if (begun) giveBack({ ...begun, moves: movesFor(begun.base, (hh) => hh, moved) });
      },
    };
    if (off || loading) given.disabled = off || true;
    return h(DialField, { key, ...given });
  };

  // ------------------------------------------------------------------------------------------- drawing
  const seen = seenNow();
  const placed: Placed[] = useMemo(() => placeKeys(keys, frame, range, mode, props.model), [props.model, keys, frame.width, frame.height, frame.length, range, mode]);
  const handles: HandleAt[] | null = seg && segHandles ? placeHandles(keys, segIndex, frame, range, mode, segWorn) : null;
  const lines = useMemo(() => (tl ? [] : timeLines(frame, fps)), [Boolean(tl), frame.width, frame.length, fps]);
  const activeD = useMemo(() => trackPath(keys, frame, range, mode, props.model, wear, undefined, seen), [keys, frame.width, frame.height, frame.length, range, mode, props.model, worn, wornBy]);
  const beforeD = wear?.keys.size ? beforePath(frame) : null;
  const activeIndex = tracks.findIndex((t) => t.id === active);
  const tint = track ? tintOf(track, activeIndex) : 'ink';
  const spring = seg ? springOf(segEase) : null;
  const squeezed = Boolean(seg && spring && seg.dt < spring.duration);
  const handleNames = [words.handleLeaving, words.handleArriving];
  const unit = track?.unit ?? '';
  const drawnBox = sides[0] && !touch ? boxAt(rows, frame) : null;
  const moreKeys = rows.flatMap((r) => [...r.chosen]).length;

  const graph = h(
    'svg',
    {
      ref: svgRef,
      className: 'pu-curves__svg',
      width: frame.width,
      height: frame.height,
      viewBox: `0 0 ${frame.width} ${frame.height}`,
      'data-tint': tint,
      role: 'group',
      'aria-label': track ? track.name : label,
    },
    h(
      'defs',
      null,
      h('pattern', { id: hatch, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, h('line', { className: 'pu-curves__hatch', x1: 0, y1: 0, x2: 0, y2: 6 })),
    ),
    h(
      'g',
      { className: 'pu-curves__lines', 'aria-hidden': true },
      stage && seen ? stage.lines(frame, fps, seen).map((d, i) => h('path', { key: i, ref: (el: SVGPathElement | null) => void (linePaths.current[i] = el), className: i === 1 ? 'pu-curves__line pu-curves__line--strong' : 'pu-curves__line', d })) : null,
      lines.map((l, i) => h('line', { key: i, className: l.frame ? 'pu-curves__line' : l.strong ? 'pu-curves__line pu-curves__line--strong' : 'pu-curves__line', x1: l.x, x2: l.x, y1: 0, y2: frame.height, 'data-frame': l.frame ? '' : undefined })),
      mode === 'speed' ? h('line', { ref: (el: SVGLineElement | null) => void (byRef.current.zero = el), className: 'pu-curves__zero', x1: 0, x2: '100%', y1: yOf(frame, range, 0), y2: yOf(frame, range, 0) }) : null,
    ),
    track?.clip && mode === 'value'
      ? h(
          'g',
          { className: 'pu-curves__clip', 'aria-hidden': true, fill: `url(#${hatch})` },
          clipBoxes(frame, range, track.clip).map((box$, i) => h('rect', { key: i, ref: (el: SVGRectElement | null) => void (clipRects.current[i] = el), x: 0, width: '100%', ...box$ })),
        )
      : null,
    seg ? h('rect', { ref: bandRect, className: 'pu-curves__band', 'aria-hidden': true, x: xOf(frame, seg.a.t), width: Math.max(0, xOf(frame, seg.b.t) - xOf(frame, seg.a.t)), y: 0, height: '100%' }) : null,
    squeezed && seg ? h('text', { ref: (el: SVGTextElement | null) => void (byRef.current.squeezed = el), className: 'pu-curves__squeezed', x: (xOf(frame, seg.a.t) + xOf(frame, seg.b.t)) / 2, y: 12, textAnchor: 'middle' }, words.squeezed) : null,
    others.map((o) => h('path', { key: o.id, ref: (el: SVGPathElement | null) => void (el ? otherPaths.current.set(o.id, el) : otherPaths.current.delete(o.id)), className: 'pu-curves__other', d: o.d, 'data-tint': o.tint, 'aria-hidden': true })),
    beforeD ? h('path', { ref: (el: SVGPathElement | null) => void (byRef.current.before = el), className: 'pu-curves__before', d: beforeD, 'aria-hidden': true }) : null,
    loading
      ? h('path', { ref: (el: SVGPathElement | null) => void (byRef.current.waiting = el), className: 'pu-curves__waiting', d: waitingPath(frame), 'aria-hidden': true })
      : h('path', { ref: activePath, className: 'pu-curves__curve', d: activeD, 'aria-hidden': true }),
    h('line', { ref: snapLine, className: 'pu-curves__snap', 'data-off': '', x1: 0, x2: 0, y1: 0, y2: 0, 'aria-hidden': true }),
    handles
      ? handles.map((p, i) => h('line', { key: `arm${i}`, ref: (el: SVGLineElement | null) => void (armLines.current[i] = el), className: 'pu-curves__arm', x1: p.ax, y1: p.ay, x2: p.x, y2: p.y, 'aria-hidden': true }))
      : null,
    drawnBox
      ? h(
          'g',
          { ref: boxMark },
          h('rect', { className: 'pu-curves__box-line', ...drawnBox, 'aria-hidden': true }),
          sides.map((at) =>
            h(
              'g',
              {
                key: at,
                className: 'pu-curves__pull',
                transform: spotOf(drawnBox, at),
                role: 'img',
                'aria-label': words.stretchFrom(moreKeys, at),
                'data-pu-pull': at,
              },
              h('rect', { className: 'pu-curves__hit' }),
              h('rect', { className: 'pu-curves__mark' }),
            ),
          ),
        )
      : null,
    placed.map((p) => {
      const k = keys.find((x) => x.id === p.id)!;
      const isChosen = chosen.has(p.id);
      return h(
        'g',
        {
          key: p.id,
          ref: (el: SVGGElement | null) => {
            if (el) keyMarks.current.set(p.id, el);
            else keyMarks.current.delete(p.id);
          },
          className: 'pu-curves__key',
          transform: `translate(${p.x} ${p.y})`,
          role: 'button',
          tabIndex: p.id === inHand ? 0 : -1,
          'aria-pressed': isChosen,
          'aria-label': words.keyAt(track?.name ?? '', two(k.t), `${trim(k.v)}${unit}`, words.kindNames[kindOf(k.ease)]),
          'data-pu-key': p.id,
          'data-reach': '',
          'data-shape': p.shape,
          'data-tie': p.tie ? '' : undefined,
          'data-chosen': isChosen ? '' : undefined,
          'data-pu-cursor': 'arrow',
          onFocus: () => setInHand(p.id),
          // A button that says it is pressed: ↵ and Space choose it (⇧ adds it, or takes it away), as a press does.
          onKeyDown: (event: ReactKeyboardEvent<SVGGElement>) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            setInHand(p.id);
            if (event.shiftKey) choose(isChosen ? selected.filter((x) => x !== p.id) : [...selected, p.id]);
            else choose(isChosen && selected.length === 1 ? [] : [p.id]);
          },
        },
        h('circle', { className: 'pu-curves__hit' }),
        h('rect', { className: 'pu-curves__mark' }),
        p.tie ? h('line', { className: 'pu-curves__tie', x1: -6, x2: 6, y1: 0, y2: 0 }) : null,
      );
    }),
    handles && segHandles
      ? handles.map((p, i) =>
          h(
            'g',
            {
              key: `handle${i}`,
              ref: (el: SVGGElement | null) => void (handleMarks.current[i] = el),
              className: 'pu-curves__handle',
              transform: `translate(${p.x} ${p.y})`,
              role: 'slider',
              tabIndex: 0,
              'aria-label': handleNames[i],
              'aria-valuemin': 0,
              'aria-valuemax': 1,
              'aria-valuenow': segHandles[i * 2],
              'aria-valuetext': words.handleAt(two(segHandles[i * 2]!), two(segHandles[i * 2 + 1]!)),
              'data-pu-handle': String(i),
              'data-reach': '',
              'data-held': dragging === 'handle' && live.current?.hit.what === 'handle' && live.current.hit.which === i ? '' : undefined,
              'data-pu-cursor': 'arrow',
              // The nearer one's, as a press is: in a narrow graph the two stand closer than their rooms are wide.
              onDoubleClick: (event: ReactMouseEvent) => {
                if (!seg || !svg.current) return;
                const hit = hitOn(svg.current, event.clientX, event.clientY);
                const which = hit.what === 'handle' ? hit.which : i;
                const hh = handlesOf(seg.b.ease);
                const next: Bezier = which === 0 ? [0, 0, hh[2], hh[3]] : [hh[0], hh[1], 1, 1];
                unjoined.current = [];
                commitNow(setSegment(row, keys, segIndex, next, which === 0 ? 'out' : 'in', false, unjoined.current), words.easing, 'set');
              },
            },
            h('circle', { className: 'pu-curves__hit' }),
            h('circle', { className: 'pu-curves__ring' }),
            h('circle', { className: 'pu-curves__knob' }),
          ),
        )
      : null,
    tl
      ? null
      : h('line', {
          ref: playhead,
          className: 'pu-curves__playhead',
          'data-off': props.time === undefined && !props.clock ? '' : undefined,
          x1: xOf(frame, props.time ?? 0),
          x2: xOf(frame, props.time ?? 0),
          y1: 0,
          y2: frame.height,
          'aria-hidden': true,
        }),
  );

  // The head.
  const button = (key: string, icon: keyof typeof ICONS, name: string, keysOf: string | undefined, onClick: () => void, more: Partial<Parameters<typeof IconButton>[0]> = {}) =>
    h(IconButton, { key, icon: ICONS[icon], label: name, ...(keysOf ? { keys: keysOf } : {}), onClick, side: 'bottom', ...more } as Parameters<typeof IconButton>[0]);
  const inHandKey = keys.find((k) => k.id === inHand);
  const modes = h(
    'div',
    { className: 'pu-curves__modes', role: 'group', 'aria-label': words.speedGraph },
    (['value', 'speed'] as const).map((m) =>
      h('button', { key: m, type: 'button', className: 'pu-curves__mode', ...pressKeys, 'aria-pressed': mode === m, onClick: () => setMode(m) }, m === 'value' ? words.valueGraph : words.speedGraph),
    ),
  );
  const divider = h('span', { className: 'pu-curves__divider', 'aria-hidden': true });
  const toolbar = h(
    'div',
    { className: 'pu-curves__tools', role: 'toolbar', 'aria-label': words.tools },
    button('easy', 'easy', words.easyEase, 'F9', () => ease('both')),
    may('linear') ? button('linear', 'linear', words.linear, undefined, () => setEveryEase('linear', words.linear)) : null,
    may('hold') ? button('hold', 'hold', words.hold, 'H', () => hold()) : null,
    button('flatten', 'flatten', words.flatten, undefined, () => doFlatten()),
    divider,
    button('joined', 'joined', words.joined, '⌥ Click', () => toggleJoin(), { pressed: Boolean(inHandKey?.tie), disabled: !inHandKey }),
    button('copy', 'copy', words.copyEasing, EASE_KEYS.copy, copyEase, { otherKeys: EASE_KEYS_ELSEWHERE.copy, disabled: !seg }),
    button('paste', 'paste', words.pasteEasing, EASE_KEYS.paste, () => pasteOnto(), { otherKeys: EASE_KEYS_ELSEWHERE.paste }),
  );
  const libraryButton = canDock ? button('lib', 'library', words.everyEasing, 'E', toggleLibrary, { pressed: touch ? sheet : libOpen }) : null;
  const noted = h('span', { className: 'pu-curves__note', 'aria-hidden': true }, note);
  const head = h(
    'div',
    { className: 'pu-curves__head' },
    h('span', { className: 'pu-curves__title' }, label),
    modes,
    divider,
    toolbar,
    noted,
    h(
      'div',
      { className: 'pu-curves__view', role: 'toolbar', 'aria-label': words.zoom },
      snapAsk ? button('snap', 'snap', snapOn ? words.snappingOn : words.snappingOff, undefined, toggleSnap, { pressed: snapOn }) : null,
      button('fit', 'fit', words.fit, '⇧ 1', fit),
      h('span', { className: 'pu-curves__zoom', 'aria-label': words.zoom }, `${Math.round(zoom * 100)}%`),
      libraryButton,
    ),
  );

  // The list of values, and its folded form.
  const list = h(
    'div',
    { className: 'pu-curves__list', role: 'listbox', 'aria-label': words.values },
    tracks.map((t, i) => {
      const shown = !hidden.has(t.id);
      return h(
        'div',
        {
          key: t.id,
          role: 'option',
          'aria-selected': t.id === active,
          className: 'pu-curves__value',
          'data-tint': tintOf(t, i),
          'data-empty': t.keys.length === 0 ? '' : undefined,
          tabIndex: t.id === active ? 0 : -1,
          onClick: () => setActive(t.id),
          onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
            const at = tracks.findIndex((x) => x.id === active);
            const next = event.key === 'ArrowDown' ? tracks[at + 1] : event.key === 'ArrowUp' ? tracks[at - 1] : undefined;
            if (next) {
              event.preventDefault();
              event.stopPropagation();
              setActive(next.id);
              (event.currentTarget.parentElement?.children[tracks.indexOf(next)] as HTMLElement | undefined)?.focus();
            }
          },
        },
        h(IconButton, {
          icon: shown ? ICONS.eye : ICONS.eyeOff,
          label: shown ? words.hide(t.name) : words.show(t.name),
          pressed: shown,
          tabIndex: -1,
          className: 'pu-curves__eye',
          onClick: (event) => {
            event.stopPropagation();
            setHidden((now) => {
              const next = new Set(now);
              if (next.has(t.id)) next.delete(t.id);
              else next.add(t.id);
              return next;
            });
          },
        } as Parameters<typeof IconButton>[0]),
        h('span', { className: 'pu-curves__mark-tint', 'aria-hidden': true }),
        h('span', { className: 'pu-curves__value-name' }, t.name),
        h('span', { className: 'pu-curves__value-unit' }, stage ? stage.value(t) : t.unit),
      );
    }),
  );
  const select = h(
    'span',
    { className: 'pu-curves__choose' },
    h(
      'select',
      { className: 'pu-curves__select', 'aria-label': words.values, value: active ?? '', onChange: (event: { target: { value: string } }) => setActive(event.target.value) },
      tracks.map((t) => h('option', { key: t.id, value: t.id }, t.name)),
    ),
    h(ChevronDownIcon, null),
  );

  const library = canDock && libOpen && !touch
    ? h(
        'div',
        {
          ref: libraryBox,
          className: 'pu-curves__library',
          onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
            if (under.current !== null && event.pointerType !== 'touch' && (event.target as Element).closest('[data-pu-item]')) wearEase(under.current);
          },
        },
        h(EaseLibrary, {
          layout: 'dock',
          ...(seg ? { value: seg.b.ease } : {}),
          onPreview: wearEase,
          onPick: keepEase as (e: Ease) => void,
          ...choicesOf(props),
          ...(props.onSave ? { onSave: props.onSave } : {}),
        }),
      )
    : null;

  const sp = seg && segHandles ? speedsOf(seg, segHandles) : null;
  const perSecond = words.perSecond(unit || '');
  const foot = h(
    'div',
    { className: 'pu-curves__foot' },
    seg && track
      ? h(
          Fragment,
          null,
          h('span', { className: 'pu-curves__segment' }, words.segment(track.name, trim(seg.a.v), trim(seg.b.v), unit, two(seg.a.t), two(seg.b.t))),
          h('span', { className: 'pu-curves__ease' }, h(EaseGlyph, { ease: segEase }), h('span', { className: 'pu-curves__ease-name' }, easeTitle(segEase, words, PRESETS, namedEases(props)))),
          segHandles
            ? h(
                'div',
                // Left to right in any page, and told so, as the speeds are: a field puts its letter, its unit and its room
                // where the page's direction says.
                { ref: footNumbers, className: 'pu-curves__numbers', dir: 'ltr' },
                (['x1', 'y1', 'x2', 'y2'] as const).map((prefix, i) =>
                  numberField(prefix, {
                    label: `${words.curve} ${prefix}`,
                    prefix,
                    value: segHandles[i]!,
                    min: i % 2 === 0 ? 0 : -4,
                    max: i % 2 === 0 ? 1 : 4,
                    step: 0.01,
                    precision: 4,
                    reset: STRAIGHT[i]!,
                    moved: i < 2 ? 'out' : 'in',
                    make: (hh, v) => {
                      const next = [...hh] as [number, number, number, number];
                      next[i] = v;
                      return next;
                    },
                  }),
                ),
              )
            : null,
          sp
            ? h(
                'div',
                { className: 'pu-curves__speeds', dir: 'ltr' },
                (['out', 'in'] as const).flatMap((end) => {
                  const speed = sp[`${end}Speed`];
                  return [
                    h('span', { key: end, className: 'pu-curves__speeds-word' }, words[end]),
                    numberField(`${end}-influence`, { label: `${words[end]} ${words.influence}`, unit: '%', value: Math.round(sp[`${end}Influence`] * 1000) / 10, min: 0.1, max: 100, step: 1, precision: 1, reset: 100 / 3, moved: end, make: (hh, v, s) => withSpeed(s, hh, end, v / 100, speedsOf(s, hh)[`${end}Speed`]) }),
                    numberField(`${end}-speed`, { label: `${words[end]} ${words.speed}`, unit: perSecond, value: Number.isFinite(speed) ? speed : 0, step: 1, reset: 0, moved: end, off: seg.dv === 0, make: (hh, v, s) => withSpeed(s, hh, end, end === 'out' ? hh[0] : 1 - hh[2], v) }),
                  ];
                }),
              )
            : null,
        )
      : null,
    naming !== null
      ? h('input', {
          className: 'pu-curves__naming',
          'aria-label': words.easeName,
          autoFocus: true,
          value: naming,
          onChange: (event: { target: { value: string } }) => setNaming(event.target.value),
          onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
            if (isComposed(event.nativeEvent)) return;
            if (event.key === 'Enter' && seg && naming.trim()) {
              event.preventDefault();
              props.onSave?.({ name: naming.trim(), ease: seg.b.ease });
              setNaming(null);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              setNaming(null);
            }
          },
          onBlur: () => setNaming(null),
        })
      : null,
    tl ? noted : null,
  );

  const tools = h(
    'div',
    { className: 'pu-curves__touch-tools', role: 'toolbar', 'aria-label': words.tools },
    button('before', 'before', words.previousKey, ',', () => stepKey(-1)),
    button('after', 'after', words.nextKey, '.', () => stepKey(1)),
    button('easy2', 'easy', words.easyEase, 'F9', () => ease('both')),
    canDock ? button('lib2', 'library', words.everyEasing, 'E', toggleLibrary, { pressed: sheet }) : null,
  );

  const empty = track && track.keys.length === 0 ? h('p', { className: 'pu-curves__empty' }, stage?.empty ?? words.noKeys(track.name)) : null;

  const read$ = drawnBox ? h('span', { ref: readout, className: 'pu-curves__read', hidden: true, 'aria-hidden': true }) : null;

  const parts = tl
    ? h(
        Fragment,
        null,
        h('div', { className: 'pu-curves__side' }, h('div', { className: 'pu-curves__head' }, modes, libraryButton), toolbar, stage?.folded ? h('p', { className: 'pu-curves__folded' }, note || stage.folded) : list),
        library,
        h('div', { ref: graphBox, className: 'pu-curves__graph' }, graph, empty, read$),
        stage?.folded ? null : foot,
      )
    : h(
        Fragment,
        null,
        head,
        h(
          'div',
          { className: 'pu-curves__main' },
          library,
          h('div', { className: 'pu-curves__values' }, list, select),
          h(
            'div',
            { ref: area, className: 'pu-curves__graph' },
            h('div', { ref: scroller, className: 'pu-curves__scroller' }, graph),
            empty,
            read$,
          ),
        ),
        tools,
        foot,
      );

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: joinRefs(root, props.ref),
        className: 'pu-curves',
        role: 'group',
        'aria-label': label,
        'aria-busy': loading || undefined,
        'data-mode': mode,
        'data-dragging': dragging ?? undefined,
        'data-library': library ? '' : undefined,
        'data-loading': loading ? '' : undefined,
        'data-lanes': tl ? '' : undefined,
        'data-folded': stage?.folded ? '' : undefined,
        // Only its own: keys, presses and right clicks inside what it opened (a number's dial, drawn elsewhere) are not
        // the editor's.
        ...ownEvents({ onKeyDown, onKeyUp: keyUp, onBlur: blur, ...press }),
      } as Record<string, unknown>,
      parts,
    ),
    touch && canDock
      ? h(Sheet, {
          modal: true,
          closable: true,
          detents: ['full'],
          detent: sheet ? 'full' : 'closed',
          onDetent: (d) => {
            if (d !== 'closed') return;
            endRest();
            setSheet(false);
          },
          title: words.everyEasing,
          children: h(EaseLibrary, {
            layout: 'sheet',
            ...choicesOf(props),
            ...(seg ? { value: seg.b.ease } : {}),
            onPreview: wearEase,
            onPick: (e: Ease) => {
              const answer = keepEase(e);
              setSheet(false);
              return answer as void;
            },
          }),
        })
      : null,
    menu.place ? partMenu(menuOn.current.on === 'key' ? keyMenu() : graphMenu(), menu.place, menuNamed(messages, label), menuOn.current.from, menu.close) : null,
  );
}

