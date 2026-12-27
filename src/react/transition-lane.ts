'use client';
// TransitionLane: the transitions between the scenes of a film, on the cuts of its strip. A child of a ScenesView. Each
// cut has a chip as wide as the frames both of its scenes are seen: its edge makes them more or fewer, its body moves
// the cut, a press chooses it, and from it open its length, its easing and its kind. The kinds are yours, and so is
// what plays: here is only what they are, how long and how they ease.
//
// The transitions are one value, changed from several places: a drag, held keys, a menu, a card. All of them go through
// one place (whole-value.ts), one gesture at a time. The lengths of the two scenes at a cut are the view's to tell
// (film-lane.ts). What a hand moves is drawn outside React (transition-hands.ts).
import { createElement as h, Fragment, useContext, useEffect, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Tempo } from '../time/beats.ts';
import { PRESETS } from '../time/presets.ts';
import type { Ease } from '../time/types.ts';
import { announce } from './announce.ts';
import { paintGlyph } from './ease-glyph.ts';
import { choicesOf, namedEases } from './ease-choices.ts';
import type { EaseChoices, EaseLibraryProps } from './ease-library.ts';
import { copyText, EASE_KEYS, easeLines, isKeys, isPlain, pasteEase } from './ease-menu.ts';
import { easeTitle } from './ease-words.ts';
import { FilmLaneContext, OverStripContext, type FilmLane, type FilmPlace } from './film-lane.ts';
import { keySteps } from './key-steps.ts';
import { nextGesture } from './gesture.ts';
import { pressedAway } from './layers.ts';
import { guardLift } from './lift-guard.ts';
import { hasCommand } from './match-keys.ts';
import type { MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { scrollToShow } from './scene-camera.ts';
import type { SceneSnapAt } from './scene-hands.ts';
import type { FilmStage } from './scene-stage.ts';
import { SceneTip, type TipWords } from './scene-tip.ts';
import { clamp } from './timeline-math.ts';
import { TransitionCard } from './transition-card.ts';
import { lookOf, TransitionChip, writeLook, type JoinKind } from './transition-chip.ts';
import { joinHands, type JoinsNow } from './transition-hands.ts';
import { joinLines } from './transition-lines.ts';
import { changedJoin, cutAt, cutRoom, cutsOf, filmLength, joinsSince, offBeats, onBeat, sceneLeast, soonerBy, startsOf, withJoin, type Cut, type CutMove, type Join, type JoinHeld } from './transition-math.ts';
import { useTransitionsMessages } from './transitions-messages.ts';
import type { Commit, ValueEvents } from './types.ts';
import { keepTyped } from './typing.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest } from './use-pointer-drag.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, type MenuPlace } from './value.ts';
import { useWhole } from './whole-value.ts';

export type { CutMove, Join } from './transition-math.ts';
export type { JoinKind } from './transition-chip.ts';

/** The easings it offers are those a transition may have: `own` and `allows` are of those. */
export type TransitionLaneProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** The transitions, each by the scene it comes after; a cut that is not named is a plain one. */
  joins: readonly Join[];
  /** The kinds you offer, for their names and to choose among. */
  kinds: readonly JoinKind[];
  /** The transitions as a gesture changes them, then its one commit or its one cancel. Left out, they are only shown. */
  onJoinsInput?(joins: readonly Join[], gesture: string): void;
  onJoinsCommit?(commit: Commit<readonly Join[]>): void;
  onJoinsCancel?(from: readonly Join[], gesture: string): void;
  /** A cut moved: the lengths of the scenes at its two sides, their sum kept. Left out, a chip's body does not drag. */
  onCutInput?(cut: CutMove, gesture: string): void;
  onCutCommit?(commit: Commit<CutMove>): void;
  onCutCancel?(from: CutMove, gesture: string): void;
  /** The scene whose cut is chosen; kept here when left out. */
  selected?: string | null;
  onSelect?(scene: string | null): void;
  /** Opens your own picker of kinds for a cut (it answers with new `joins`). Left out, the kinds are a list here. */
  onChooseKind?(scene: string): void;
  /** A kind or an easing is tried on: play it round the cut; null, what was is back. */
  onPreview?(join: Join | null): void;
  /** Play this cut: from a second before it to a second after. */
  onPlay?(scene: string): void;
  /** Your own picture of a kind on its chip, in place of its easing's. Keep it the same function between renders. */
  renderKind?(kind: JoinKind): ReactNode;
  /** Changes a transition's menu: given POP UI's lines, returns the ones to show, or null for none. */
  menu?(join: Join, lines: readonly MenuEntry[]): readonly MenuEntry[] | null;
};

/** The easing a transition begins with. */
const FIRST_EASE: Ease = 'in-out';
/** Drawn this far beyond the view, counted in steps of STEP, as the scenes are. */
const DRAWN = 480;
const STEP = 80;
/** How much of a cut's two sides is shown when the keys come to it. */
const BESIDE = 72;
/** The easings kept last that are offered again. */
const RECENT_KEPT = 8;

/** Inside a ScenesView only: chips over its cuts, read from its scenes, where they stand and its frames a second. */
export function TransitionLane(props: TransitionLaneProps): JSX.Element | null {
  const lane = useContext(FilmLaneContext);
  return lane && lane.scenes.length > 1 ? h(Lane, { ...props, lane }) : null;
}
/** The view draws it over its strip. */
TransitionLane.filmPlace = 'strip' as FilmPlace;

/** What is open from a chip, and, a menu, where. */
type Shown = { what: 'menu' | 'card' | 'library'; scene: string; at?: MenuPlace };

function Lane(props: TransitionLaneProps & { lane: FilmLane }): JSX.Element | null {
  const { lane, kinds } = props;
  const { stage, scenes, overlap, timed, places, fps, tempo, touch } = lane;
  const { camera } = stage;
  const words = useTransitionsMessages();
  const easeWords = useEaseWords();
  const messages = useMessages();
  const latest = useLatest(props);
  const doc = (): Document | undefined => stage.scroller?.ownerDocument;
  const edits = props.onJoinsCommit !== undefined;
  const moves = props.onCutCommit !== undefined;

  // ----------------------------------------------------------------------------------------- the transitions
  const easings = choicesOf(props);
  /** The easing a transition begins with: one it may have. */
  const firstEase = props.allows?.(FIRST_EASE) === false ? (PRESETS.find(({ ease }) => props.allows?.(ease))?.ease ?? FIRST_EASE) : FIRST_EASE;
  /** What a cut has on it in a list of them, or what the first length it is given makes of it. */
  const joinOf = (joins: readonly Join[], scene: string): Join => joins.find((join) => join.scene === scene) ?? { scene, kind: kinds[0]?.id ?? '', frames: 0, ease: firstEase };
  const kindOf = (join: Join | undefined): JoinKind | undefined => kinds.find(({ id }) => id === join?.kind);
  const nameOf = (join: Join | undefined, frames: number): string => (frames ? (kindOf(join)?.name ?? join?.kind ?? '') : words.cut);
  /** The commit under way: what is said of it is what it changed. */
  const told = useRef<Commit<readonly Join[]> | null>(null);
  const labelOf = (from: readonly Join[], next: readonly Join[]): string => {
    const change = changedJoin(from, next);
    const had = change?.was?.frames ?? 0;
    if (!change || (change.now.kind === (change.was?.kind ?? change.now.kind) && change.now.frames > had)) return words.lengthen;
    if (change.now.frames === 0 && had) return words.noTransition;
    if (change.was && change.now.kind !== change.was.kind) return words.changeKind;
    return change.now.frames < had ? words.shorten : words.changeEasing;
  };
  const say = (joins: readonly Join[]): void => {
    const commit = told.current;
    const change = commit && changedJoin(commit.from, joins);
    if (!change) return;
    const [was, now] = [commit.from, joins].map((list) => filmLength(scenes, cutsOf(scenes, list, fps), fps)) as [number, number];
    const { label } = commit;
    const left = label === words.changeEasing ? easeTitle(change.now.ease, easeWords, PRESETS, namedEases(props)) : label === words.changeKind ? nameOf(change.now, 1) : change.now.frames ? words.frames(change.now.frames) : '';
    announce(words.changed(label, left, was === now ? undefined : now), doc());
  };
  /** What the gesture in hand changes, of all that the list holds. */
  const hand = useRef<JoinHeld | null>(null);
  const { run, value, reached } = useWhole<readonly Join[]>({
    value: props.joins,
    events: {
      ...(props.onJoinsInput ? { onInput: props.onJoinsInput } : {}),
      onCommit: (commit) => {
        told.current = commit;
        return props.onJoinsCommit?.(commit);
      },
      ...(props.onJoinsCancel ? { onCancel: props.onJoinsCancel } : {}),
    },
    label: labelOf,
    off: !edits,
    onto: (on, was, now) => (hand.current ? joinsSince(on, was, now, hand.current, latest.current.lane.scenes) : on),
    paint: () => place(),
    say,
    view: () => doc()?.defaultView,
  });
  const cuts = useMemo(() => cutsOf(scenes, value, fps), [scenes, value, fps]);
  const byScene = useMemo(() => new Map(cuts.map((cut) => [cut.scene.id, cut])), [cuts]);
  const off = useMemo(() => offBeats(cuts, startsOf(scenes), tempo, fps), [cuts, scenes, tempo, fps]);
  /** One transition of the list changed, and no other. */
  const having = (scene: string, change: Partial<Join>) => (joins: readonly Join[]): readonly Join[] => withJoin(joins, { ...joinOf(joins, scene), ...change }, latest.current.lane.scenes);
  /** The list with the part in hand at `next`, from where the gesture began; null for one that has had its end. */
  const taking = <K extends JoinHeld['part']>(scene: string, part: K, next: Join[K], gesture: string): readonly Join[] | null => {
    const from = run.take(gesture);
    if (!from) return null;
    hand.current = { fresh: joinOf([], scene), part };
    return having(scene, { [part]: next })(from);
  };
  /** The events of a control that holds one part of one transition. */
  const partOf = <K extends JoinHeld['part']>(scene: string, part: K): ValueEvents<Join[K]> => ({
    onInput: (next, gesture) => {
      const joins = taking(scene, part, next, gesture);
      if (joins) run.input(joins, gesture);
    },
    onCommit: (c) => {
      const joins = taking(scene, part, c.value, c.gesture);
      if (joins) run.commit(joins, c.gesture);
      // They are held as a whole for a store that is late, not one part of one.
      return false as unknown as void;
    },
    onCancel: (_from, gesture) => run.cancel(gesture),
  });

  // ---------------------------------------------------------------------------------------------- tried on
  /** The transition as it is tried on, over what it is. */
  const worn = useRef<Join | null>(null);
  const wear = (join: Join | null): void => {
    if (join === null && worn.current === null) return;
    worn.current = join;
    place();
    latest.current.onPreview?.(join);
  };
  /** One commit of a change made at a press; then what was tried on is over. */
  const keep = (scene: string, change: Partial<Join>, kind: 'menu' | 'set' = 'set'): boolean => {
    const taken = run.set(having(scene, change), kind);
    wear(null);
    return taken;
  };
  /** A kind for a cut that has no length gives it one: half a second, as far as its scenes go. */
  const asKind = (scene: string, kind: string): Partial<Join> => {
    const { frames, most } = byScene.get(scene) ?? { frames: 0, most: 0 };
    return { kind, frames: frames || Math.min(most, Math.max(1, Math.round(fps / 2))) };
  };

  const [starred, setStarred] = useState<readonly string[]>([]);
  const [recent, setRecent] = useState<readonly Ease[]>([]);
  /** An easing of the library kept: `false` when the application did not take it. The one it has, picked again, is kept as it is. */
  const keepEase = (scene: string, ease: Ease): boolean => {
    const taken = keep(scene, { ease }) || joinOf(run.now(), scene).ease === ease;
    if (taken) setRecent((had) => [ease, ...had.filter((one) => one !== ease)].slice(0, RECENT_KEPT));
    return taken;
  };

  // ------------------------------------------------------------------------------------- chosen, and the keys' place
  const [ownChosen, setOwnChosen] = useState<string | null>(null);
  const given = props.selected === undefined ? ownChosen : props.selected;
  const chosen = given !== null && byScene.has(given) ? given : null;
  const chosenNow = useLatest(chosen);
  const choose = (scene: string | null): void => {
    if (scene === chosenNow.current) return;
    if (latest.current.selected === undefined) setOwnChosen(scene);
    latest.current.onSelect?.(scene);
  };
  /** The chip the keyboard is on, or was. */
  const [cursor, setCursor] = useState<string | null>(null);
  const openAt = scenes.findIndex(({ id }) => id === lane.open);
  const stop = cursor !== null && byScene.has(cursor) ? cursor : (chosen ?? cuts[clamp(openAt, 0, cuts.length - 1)]!.scene.id);
  const [shown, setShown] = useState<Shown | null>(null);
  const shownCut = shown ? byScene.get(shown.scene) : undefined;

  // --------------------------------------------------------------------------------------------- as it is drawn
  const [cells] = useState(() => new Map<string, HTMLElement>());
  const band = useRef<HTMLSpanElement | null>(null);
  /** The least a scene may be wide for a chip to stand at its end: the density's. */
  const [room, setRoom] = useState(48);
  /** The cuts as they stand on the strip now: as given, or as the gesture in hand has them; and what that was read from. */
  const live = useRef<{ joins: readonly Join[]; drawn: readonly unknown[]; given: readonly Cut[]; tempo: Tempo | undefined; cuts: Map<string, Cut>; off: number[] | null } | null>(null);
  const liveNow = () => {
    const joins = reached.current ?? value;
    const { drawn } = camera;
    const had = live.current;
    if (had && had.joins === joins && had.drawn === drawn && had.given === cuts && had.tempo === tempo) return had;
    // A length held by the hand is on the strip before it is given back.
    const as = scenes.map((scene, i) => ({ ...scene, seconds: drawn[i]?.seconds ?? scene.seconds }));
    const next = cutsOf(as, joins, fps);
    return (live.current = { joins, drawn, given: cuts, tempo, cuts: new Map(next.map((cut) => [cut.scene.id, cut])), off: offBeats(next, startsOf(as), tempo, fps) });
  };
  /** The chips were last drawn with something in hand or tried on, which React does not know of. */
  const byHand = useRef(false);
  /** The chip in hand, and whether it was a mark's as it was taken: it stands where it was until it is let go. */
  const taken = useRef<{ scene: string; seam: boolean } | null>(null);
  /** Everything at its place, as the strip and the gesture in hand have it now. */
  const place = (): void => {
    // The strip is given the scenes after what stands over it is drawn, and paints then: until it does, they are not its own.
    if (camera.given !== timed) return;
    const now = liveNow();
    const { held } = hands;
    const hand = held !== null || reached.current !== null || worn.current !== null;
    const whole = hand || byHand.current;
    byHand.current = hand;
    if (!held) taken.current = null;
    else if (taken.current?.scene !== held.scene) taken.current = { scene: held.scene, seam: Boolean(cells.get(held.scene)?.hasAttribute('data-seam')) };
    for (const [scene, el] of cells) {
      const cut = now.cuts.get(scene);
      if (!cut) continue;
      const { i, frames } = cut;
      const look = lookOf(camera.places, i, camera.drawn, frames, fps, overlap, room);
      if (taken.current?.scene === scene) look.seam = taken.current.seam;
      writeLook(el, look, now.off?.[i]);
      // Where the strip only goes by, what the chips say is as React drew it.
      if (!whole) continue;
      const holding = held?.scene === scene ? held.what : null;
      if (holding) el.setAttribute('data-dragging', holding);
      else el.removeAttribute('data-dragging');
      const tried = worn.current?.scene === scene ? worn.current : cut.join;
      paintGlyph(el.querySelector('.pu-easeglyph'), tried?.ease ?? firstEase);
      const name = el.querySelector('.pu-transitions__name');
      const said = nameOf(tried ?? joinOf(value, scene), tried?.frames ? tried.frames : frames);
      if (name && name.textContent !== said) name.textContent = said;
      const edge = el.querySelector('.pu-transitions__edge');
      edge?.setAttribute('aria-valuenow', String(frames));
      edge?.setAttribute('aria-valuetext', words.frames(frames));
    }
    const over = held?.what === 'edge' ? now.cuts.get(held.scene) : undefined;
    if (!band.current) return;
    band.current.hidden = !over;
    if (!over) return;
    const { x, width } = cutAt(camera.places, over.i, camera.drawn, over.frames, fps, overlap);
    band.current.style.left = `${x - width}px`;
    band.current.style.width = `${width}px`;
  };
  const placer = useLatest(place);

  // ---------------------------------------------------------------------------------------------- the hands
  /** How many seconds sooner a cut falls as the film plays than the moment the strip has for it: by each transition before
   *  it. Where the scenes overlap, that moment is the film's already, and is the next scene's first: the cut, which is where
   *  the one before it ends, falls later, by its own transition. */
  const sooner = (i: number): number => {
    const now = [...liveNow().cuts.values()];
    return overlap ? -(now[i]?.frames ?? 0) / fps : (soonerBy(now, fps)[i] ?? 0);
  };
  /** A moment of the strip that has the cut on a beat of the film as it plays. */
  const onTempo = (i: number, seconds: number, { pps, keys }: Pick<SceneSnapAt, 'pps' | 'keys'>): number => onBeat(seconds - sooner(i), tempo, { pps, fps, keys }) + sooner(i);
  const now = useLatest<JoinsNow>({
    lane,
    cuts,
    chosen,
    lengthens: edits,
    moves,
    words,
    lands: (i, seconds, at) => {
      const own = lane.snap?.(seconds, { what: 'cut', scene: scenes[i]?.id ?? '', fps, px: (other) => Math.abs(other - seconds) * at.pps, ...at });
      return own !== undefined && Number.isFinite(own) && own !== seconds ? own : onTempo(i, seconds, at);
    },
    onBegin: () => {
      steps.leave();
      run.settle();
    },
    onAgain: (scene) => {
      byPress.current = true;
      act(scene);
    },
    onTap: (scene) => {
      // What this opens has the keyboard before the finger is up, and may stand in the lane's place: the mouse press that
      // a browser makes of a lift neither takes the keyboard back out of it nor presses what came under the finger.
      const view = doc()?.defaultView;
      if (scene === chosen && view) guardLift(view, { on: cells.get(scene) ?? null, inside: () => view.document.querySelector('.pu-transitions__card')?.closest('.pu-sheet, .pu-popover') ?? null });
      tapped(scene);
    },
    onFrames: (scene, frames, how, gesture) => {
      if (how === 'cancel') return run.cancel(gesture);
      const joins = taking(scene, 'frames', frames, gesture);
      if (joins) run[how](joins, gesture);
    },
    onCut: (cut, from, how, gesture) => tellCut(cut, from, how, gesture),
  });
  const [hands] = useState(() => joinHands(() => now.current));
  /** Chosen by it; chosen already, it asks what it is to be. */
  const tapped = (scene: string): void => {
    setCursor(scene);
    if (scene !== chosen) return choose(scene);
    if (edits && props.onChooseKind) props.onChooseKind(scene);
    else act(scene);
  };
  const tellCut = (cut: CutMove, from: CutMove, how: 'input' | 'commit' | 'cancel', gesture: string): void => {
    const lengthsNow = [{ scene: cut.scene, seconds: cut.seconds }, { scene: cut.next, seconds: cut.nextSeconds }];
    lane.tell(lengthsNow, how, (was) => {
      const p = latest.current;
      if (how === 'input') return p.onCutInput?.(cut, gesture);
      if (how === 'cancel') return p.onCutCancel?.({ scene: cut.scene, seconds: was(cut.scene) ?? from.seconds, next: cut.next, nextSeconds: was(cut.next) ?? from.nextSeconds }, gesture);
      const answer = p.onCutCommit?.({ value: cut, from, gesture, label: words.moveCut }) as unknown;
      if (answer !== false) queueMicrotask(() => announce(movedSaid(cut), doc()));
      return answer;
    });
  };
  /** The keys step the edge or the cut `aim` says, by whole frames from where it stood: a press, or a key held down, is one gesture. */
  const aim = useRef<{ what: 'edge' | 'cut'; scene: string } | null>(null);
  const [steps] = useState(() => {
    const told = (by: number, how: 'input' | 'commit' | 'cancel', gesture: string): void => {
      if (aim.current) hands.step(aim.current.what, aim.current.scene, by, how, gesture);
    };
    return keySteps<number>(() => ({
      input: (by, gesture) => told(by, 'input', gesture),
      commit: ({ value: by, gesture }) => told(by, 'commit', gesture),
      cancel: (_from, gesture) => told(0, 'cancel', gesture),
      label: () => '',
    }));
  });
  const stepBy = (what: 'edge' | 'cut', { scene: { id }, most }: Cut, by: number, { key, repeat }: { key: string; repeat: boolean }): void => {
    if (aim.current?.what !== what || aim.current.scene !== id) steps.settle();
    aim.current = { what, scene: id };
    const { back, on } = hands.room(what, id);
    const next = (at: number): number => clamp(at + by, -back, on);
    if (steps.live() || next(0) !== 0) return steps.step(key, 0, next, repeat);
    // As far as it goes already: nothing begins, and it is said.
    if (!repeat && (what === 'cut' || by > 0)) announce(what === 'cut' ? words.noRoom : words.atMost(most), doc());
  };
  /** The same from a line of the menu: one commit. */
  const nudge = (what: 'edge' | 'cut', scene: string, by: number): void => hands.step(what, scene, by, 'commit', nextGesture('menu'));
  const movedSaid = (cut: CutMove): string => {
    const i = byScene.get(cut.scene)?.i ?? 0;
    const as = scenes.map((scene) => (scene.id === cut.scene ? { ...scene, seconds: cut.seconds } : scene.id === cut.next ? { ...scene, seconds: cut.nextSeconds } : scene));
    const beat = offBeats(cutsOf(as, value, fps), startsOf(as), tempo, fps)?.[i];
    const said = words.cutMoved(words.moveCut, i + 1, cut.seconds, i + 2, cut.nextSeconds);
    return beat === undefined ? said : `${said}. ${beat === 0 ? words.onTheBeat : words.offTheBeat(beat)}`;
  };
  useEffect(
    () => () => {
      steps.cancel();
      hands.cancel();
      hands.dispose();
    },
    [hands, steps],
  );
  useBrowserLayoutEffect(() => {
    lane.rule({
      least: (scene) => sceneLeast(cuts, scene),
      lands: (scene, seconds, at) => (scene < cuts.length ? onTempo(scene, seconds, at) : seconds),
    });
    return () => lane.rule(null);
  });

  // ------------------------------------------------------------------------------------- what opens from a chip
  const open = (what: Shown['what'], scene: string, at?: MenuPlace): void => {
    hands.cancel();
    setCursor(scene);
    choose(scene);
    setShown({ what, scene, ...(at ? { at } : {}) });
  };
  /** What was tried on there is put back by what it was tried on in, as that goes. */
  const close = (): void => setShown(null);
  /** ↵, a double click, a second tap: what there is to set; where nothing is, a look at it. */
  const act = (scene: string): void => (edits ? open('card', scene) : props.onPlay?.(scene));
  const linesFor = (cut: Cut): readonly MenuEntry[] => {
    const { id } = cut.scene;
    const join = joinOf(value, id);
    const lines = joinLines({
      cut,
      words,
      kinds,
      kind: cut.frames ? join.kind : null,
      edits,
      room: moves ? cutRoom(cuts, cut.i, fps) : null,
      off: off?.[cut.i],
      easing: easeLines({ ease: join.ease, words: easeWords, doc, openLibrary: () => open('library', id), set: (ease) => void keep(id, { ease }, 'menu'), allows: props.allows }),
      onEdit: () => open('card', id),
      onChooseKind: props.onChooseKind && (() => props.onChooseKind?.(id)),
      onKind: (kind) => void keep(id, asKind(id, kind), 'menu'),
      onPlay: props.onPlay && (() => props.onPlay?.(id)),
      onLonger: (by) => nudge('edge', id, by),
      onMove: (by) => nudge('cut', id, by),
      onNone: () => void keep(id, { frames: 0 }, 'menu'),
    });
    return props.menu ? (props.menu(join, lines) ?? []) : lines;
  };
  const hasMenu = (scene: string | null): boolean => {
    const cut = scene === null ? undefined : byScene.get(scene);
    return cut !== undefined && linesFor(cut).length > 0;
  };
  const openMenu = (scene: string, at: MenuPlace): void => {
    if (hasMenu(scene)) open('menu', scene, at);
  };
  // Its scene left the film, or is its last now: what was open from it goes with it.
  useEffect(() => {
    if (shown && !shownCut) close();
  });

  // ------------------------------------------------------------------------------------------------- pressed
  const joinAt = (target: EventTarget | null): string | null => (target as Element | null)?.closest('[data-pu-join]')?.getAttribute('data-pu-join') ?? null;
  const held = useLongPress(
    (where) => {
      const scene = joinAt(where.target);
      if (scene !== null) openMenu(scene, placeOf(where));
    },
    // One with no menu lets the hold go by, to what is round the strip; and one of two fingers holds nothing.
    { accept: (where) => !stage.two && hasMenu(joinAt(where.target)) },
  );
  /** The last press was a finger's. */
  const finger = useRef(false);
  /** The last press has opened its chip: the double click it may end does not do so again. */
  const byPress = useRef(false);
  const onPointerDown = (event: ReactPointerEvent<HTMLElement>): void => {
    if (stage.two && event.pointerType === 'touch') return;
    held.handlers.onPointerDown(event);
    const on = event.target as Element;
    const scene = joinAt(on);
    // A finger may be on its way along the strip: what it lands on is chosen as it lifts. A mouse chooses as it goes
    // down, which is before any click: what is typed elsewhere is kept first, and may take this very cut away.
    // ⌃ with a press is a Mac's right click: the menu's.
    const chooses = event.pointerType !== 'touch' && event.button === 0 && !(event.ctrlKey && hasCommand(on.ownerDocument));
    if (scene !== null && chooses) keepTyped(on);
    const cell = scene === null ? undefined : cells.get(scene);
    if (scene === null || !cell) return;
    // One that is chosen already is opened as the mouse lets go of it, where it has not been dragged, and where the press
    // has not closed something that was open over it (its card, a menu): that is all such a press does.
    const again = chooses && scene === chosenNow.current && !pressedAway(event.nativeEvent, on);
    byPress.current = false;
    if (chooses) {
      setCursor(scene);
      choose(scene);
    }
    hands.press(event.nativeEvent, cell, scene, on.closest('[data-pu-edge]') !== null, again);
  };
  /** A press on a scene chooses none: a mouse's as it goes down, a finger's as it lifts, for it may be scrubbing. */
  const beside = useLatest((event: Event): void => {
    if (joinAt(event.target) === null && (event.target as Element).closest('[data-pu-scene]')) choose(null);
  });
  useEffect(() => {
    const strip = stage.scroller;
    if (!strip) return;
    const down = (event: PointerEvent): void => {
      finger.current = event.pointerType === 'touch';
      if (!finger.current) beside.current(event);
    };
    const click = (event: MouseEvent): void => {
      if (finger.current) beside.current(event);
    };
    strip.addEventListener('pointerdown', down);
    strip.addEventListener('click', click);
    return () => {
      strip.removeEventListener('pointerdown', down);
      strip.removeEventListener('click', click);
    };
  }, [stage, beside]);

  // --------------------------------------------------------------------------------------------------- the keys
  /** The chip to hand the keyboard to once it is drawn. */
  const wanted = useRef<string | null>(null);
  const walkTo = (i: number): void => {
    const cut = cuts[i];
    if (!cut) return;
    const { x, width } = cutAt(camera.places, i, camera.drawn, cut.frames, fps, overlap);
    stage.scrollTo(scrollToShow(x - width, x, stage.scroll(), camera.room, Math.min(BESIDE, Math.max(0, (camera.room - width) / 2))));
    wanted.current = cut.scene.id;
    setCursor(cut.scene.id);
    choose(cut.scene.id);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented) return;
    const target = event.target as Element;
    const cut = byScene.get(joinAt(target) ?? '');
    if (!cut) return;
    const { i, frames } = cut;
    const { id } = cut.scene;
    const { key, repeat, shiftKey: shift, altKey: alt } = event;
    const take = (then: () => void): void => {
      event.preventDefault();
      event.stopPropagation();
      then();
    };
    const is = (keys: string): boolean => isKeys(event, keys, doc());
    steps.heed(event);
    // While a hand has hold of something on the strip the keys wait (Esc is the hand's own).
    if (hands.busy || lane.busy()) return take(() => {});
    if (key === 'Escape' && steps.live()) return take(() => steps.cancel());
    // As a hold does, the key goes by one that has no menu, to what is round the strip.
    if (isMenuKey(event)) return hasMenu(id) ? take(() => openMenu(id, placeAt(cells.get(id) ?? target))) : undefined;
    const command = event.metaKey || event.ctrlKey;
    const along = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    if (along && alt && !shift && !command && edits) return take(() => stepBy('edge', cut, -along, event));
    if (along && shift && !alt && !command && moves) return take(() => stepBy('cut', cut, along, event));
    const { ease } = joinOf(value, id);
    if (is(EASE_KEYS.copy)) return take(() => void (frames && copyText(ease, doc(), easeWords.copied)));
    if (is(EASE_KEYS.paste) && edits) return take(() => void (frames && pasteEase(doc(), easeWords, (next) => void keep(id, { ease: next }), props.allows)));
    if (shift || !isPlain(event)) return;
    if (target.closest('[data-pu-edge]')) {
      const by = along ? -along : key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : key === 'End' ? Infinity : key === 'Home' ? -Infinity : 0;
      if (by) return take(() => stepBy('edge', cut, by, event));
      if (key === 'Escape' || key === 'F2') return take(() => cells.get(id)?.focus({ preventScroll: true }));
    }
    if (along) return take(() => walkTo(i + along));
    if (key === 'Home' || key === 'End') return take(() => walkTo(key === 'Home' ? 0 : cuts.length - 1));
    if (key === 'Enter') return take(() => void (!repeat && act(id)));
    if (key === ' ' && props.onPlay) return take(() => void (!repeat && props.onPlay?.(id)));
    if (key === 'Escape' && chosen !== null) return take(() => choose(null));
    if (!edits) return;
    if (key === 'F2') return take(() => cells.get(id)?.querySelector<HTMLElement>('[data-pu-edge]')?.focus({ preventScroll: true }));
    if (key === 'Backspace' || key === 'Delete') return take(() => void keep(id, { frames: 0 }));
    if (is(EASE_KEYS.library) && frames) return take(() => open('library', id));
  };

  // ------------------------------------------------------------------------------------------------ as it is drawn
  useBrowserLayoutEffect(
    () =>
      stage.listen(() => {
        placer.current();
        hands.scrolled();
      }),
    [stage, hands, placer],
  );
  // As scenes come or go the chips are seen on their way with them.
  useBrowserLayoutEffect(() => {
    stage.cuts = cells;
    return () => {
      if (stage.cuts === cells) stage.cuts = null;
    };
  }, [stage, cells]);
  const grid = useRef<HTMLDivElement | null>(null);
  useBrowserLayoutEffect(() => {
    const given = parseFloat(grid.current?.ownerDocument.defaultView?.getComputedStyle(grid.current).getPropertyValue('--pu-transition-room') ?? '');
    setRoom(given > 0 ? given : touch ? 116 : 48);
  }, [touch, places]);
  // What is in hand may no longer be changed, by the application's word: it is put back, and told once.
  useBrowserLayoutEffect(() => {
    const { held } = hands;
    if (held && !(held.what === 'edge' ? edits : moves)) {
      steps.cancel();
      hands.cancel();
    }
    if (!edits) run.giveUp();
  }, [edits, moves, hands, steps, run]);
  const ids = scenes.map(({ id }) => id).join('\n');
  const drawnIds = useRef(ids);
  useBrowserLayoutEffect(() => {
    // Scenes came, left or stand elsewhere under a hand that holds a cut: it is no longer between the two it was.
    if (drawnIds.current !== ids) {
      drawnIds.current = ids;
      steps.cancel();
      hands.cancel();
    }
    place();
    if (wanted.current !== null) cells.get(wanted.current)?.focus({ preventScroll: true });
    wanted.current = null;
  });
  const isOver = useContext(OverStripContext);
  const [over, setOver] = useState<HTMLElement | null>(null);
  useBrowserLayoutEffect(() => (isOver ? undefined : lane.take(setOver)), [isOver, lane.take]);
  // The strip is told that chips stand on its cuts: the ends of its scenes then show their mark where none covers it.
  useBrowserLayoutEffect(() => {
    const sheet = grid.current?.closest('.pu-scenes__sheet');
    sheet?.setAttribute('data-cuts', '');
    return () => sheet?.removeAttribute('data-cuts');
  }, [isOver, over]);

  const looks = useMemo(() => cuts.map((cut) => lookOf(places, cut.i, timed, cut.frames, fps, overlap, room)), [cuts, places, timed, fps, overlap, room]);
  const chip = (i: number): JSX.Element => {
    const { scene, join, frames, most } = cuts[i]!;
    return h(TransitionChip, {
      key: scene.id,
      cells,
      scene: scene.id,
      i,
      look: looks[i]!,
      kind: frames ? kindOf(join) : undefined,
      name: nameOf(join, frames),
      frames,
      most,
      ease: join?.ease ?? firstEase,
      off: off?.[i],
      chosen: scene.id === chosen,
      stop: scene.id === stop,
      lengthens: edits,
      moves,
      opens: edits,
      renderKind: props.renderKind,
      words,
    });
  };
  const tipOf = (el: Element): TipWords | null => {
    const cut = byScene.get(joinAt(el) ?? '');
    if (!cut) return null;
    const beat = off?.[cut.i];
    return { label: nameOf(cut.join, cut.frames), more: [cut.frames ? words.frames(cut.frames) : '', beat === undefined ? '' : beat ? words.offTheBeat(beat) : words.onTheBeat].filter(Boolean) };
  };
  const strip = useMemo(() => ({ get current() { return stage.scroller; } }), [stage]);

  const opened = (cut: Cut, { what, at }: Shown): ReactNode => {
    const { id } = cut.scene;
    const { frames, most } = cut;
    const name = nameOf(cut.join, frames);
    // A line of the menu may have opened something else by the time the menu goes.
    if (what === 'menu') return at ? partMenu(linesFor(cut), at, menuNamed(messages, name), cells.get(id) ?? null, () => setShown((now) => (now?.what === 'menu' ? null : now))) : null;
    const { ease, kind } = joinOf(value, id);
    const as = (change: Partial<Join>): Join => ({ ...joinOf(value, id), ...change });
    return h(TransitionCard, {
      key: `${what} ${id}`,
      what,
      anchor: { get current() { return cells.get(id)?.querySelector<HTMLElement>('.pu-transitions__mark') ?? stage.scroller; } },
      touch,
      name,
      kind: frames ? kind : null,
      kinds,
      frames,
      most,
      ease,
      fps,
      words,
      onFrames: partOf(id, 'frames'),
      onEase: partOf(id, 'ease'),
      onKind: {
        onInput: (next) => next !== null && wear(as(asKind(id, next))),
        onCommit: (c) => (c.value !== null && keep(id, asKind(id, c.value)) ? undefined : (false as unknown as void)),
        onCancel: () => wear(null),
      },
      onWear: (next) => wear(next === null ? null : as({ ease: next })),
      onKeep: (next) => keepEase(id, next),
      easings,
      shelves: { starred, onStarred: setStarred, recent },
      onChooseKind: props.onChooseKind && (() => props.onChooseKind?.(id)),
      onPlay: props.onPlay && (() => props.onPlay?.(id)),
      onClose: close,
    });
  };

  const always = [stop, chosen, shown?.scene].flatMap((scene) => (scene != null && byScene.has(scene) ? [byScene.get(scene)!.i] : []));
  const drawn = h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: grid,
        className: 'pu-transitions',
        role: 'grid',
        'aria-label': words.transitions,
        'aria-colcount': cuts.length,
        onPointerDown,
        onPointerMove: held.handlers.onPointerMove,
        onPointerUp: held.handlers.onPointerUp,
        onPointerCancel: held.handlers.onPointerCancel,
        onPointerLeave: held.handlers.onPointerLeave,
        // One with no menu leaves a right click, as it does a hold, to what is round the film.
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          if (hasMenu(joinAt(event.target))) held.handlers.onContextMenu(event);
        },
        onLostPointerCapture: (event: ReactPointerEvent) => hands.lost(event.nativeEvent),
        onDoubleClick: (event: ReactMouseEvent) => {
          const scene = joinAt(event.target);
          if (scene !== null && !finger.current && !byPress.current) act(scene);
        },
        // Pressed by assistive technology, with no pointer: as a tap is.
        onClick: (event: ReactMouseEvent) => {
          const scene = joinAt(event.target);
          if (event.detail === 0 && scene !== null) tapped(scene);
        },
        onKeyDown,
        onKeyUp: (event: ReactKeyboardEvent) => {
          steps.heed(event);
          steps.release(event.key);
        },
        onFocus: (event: { target: EventTarget }) => setCursor(joinAt(event.target)),
        onBlur: () => steps.leave(),
      },
      h('span', { ref: band, className: 'pu-transitions__band', hidden: true, 'aria-hidden': true }),
      h('div', { className: 'pu-transitions__row', role: 'row' }, h(Cells, { stage, count: cuts.length, always, draw: chip, onDrawn: placer })),
    ),
    h(SceneTip, { area: strip, of: '[data-pu-join]', read: tipOf, quiet: shown !== null, held: () => hands.busy || lane.busy() }),
    shown && shownCut ? opened(shownCut, shown) : null,
  );
  return isOver ? drawn : over ? createPortal(drawn, over) : null;
}

/** The cuts near the view, by the scenes before them, counted in steps so that a scroll does not draw at every pixel. */
function cutsNear({ camera, scroll }: FilmStage): { from: number; to: number } {
  const at = (x: number, round: (n: number) => number): number => camera.under(round(x / STEP) * STEP).i;
  return { from: at(scroll() - DRAWN, Math.floor) - 1, to: at(scroll() + camera.room + DRAWN, Math.ceil) };
}

/** The chips near the view, and those that are always there: only this is drawn again as the strip goes by. */
function Cells(props: { stage: FilmStage; count: number; always: readonly number[]; draw(i: number): JSX.Element; onDrawn: { readonly current: () => void } }): JSX.Element[] {
  const { stage, count, always, draw, onDrawn } = props;
  const [near, setNear] = useState(() => cutsNear(stage));
  useBrowserLayoutEffect(() => {
    const look = (): void => {
      const next = cutsNear(stage);
      setNear((was) => (was.from === next.from && was.to === next.to ? was : next));
    };
    look();
    return stage.listen(look);
  }, [stage]);
  // Drawn at the places React knows; written over at once where the strip has moved on meanwhile.
  useBrowserLayoutEffect(() => onDrawn.current(), [near, onDrawn]);
  const drawn = new Set(always);
  for (let i = Math.max(0, near.from); i <= Math.min(count - 1, near.to); i += 1) drawn.add(i);
  return [...drawn].sort((a, b) => a - b).map(draw);
}
