'use client';
// StaggerPad: which of several things goes when. The pace is a curve like every other, on BezierPad: across, a piece's
// place in the order; up, its share of the spread. Under it the curves to begin from (EaseLibrary's strip); beside it
// the pieces' starts as bars, the order, and the gap between two pieces with the spread it makes.
//
// The value is one stagger, and every control changes one part of it: a gesture is made in one place at a time, many
// inputs, and one commit or one cancel of the whole. What it reaches is drawn outside React in the others: the curve,
// the bars and the line of words follow at once. The pad draws the starts only: what the pieces do, and when they do it,
// is the application's, which reads staggerStarts.
import { createElement as h, useId, useMemo, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type Ref } from 'react';
import { PRESETS } from '../time/presets.ts';
import type { Stagger, StaggerOrder } from '../time/stagger.ts';
import type { Ease } from '../time/types.ts';
import { ClockIcon, DiceIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { BezierPad, paintPad } from './bezier-pad.ts';
import { onClipboardKey } from './clipboard-keys.ts';
import { useTouchScope } from './density.ts';
import { choicesOf, namedEases } from './ease-choices.ts';
import { EaseLibrary, openAll, type EaseChoices, type EaseLibraryProps, type OwnEase } from './ease-library.ts';
import { copyText, EASE_KEYS, isKeys } from './ease-menu.ts';
import { easeTitle } from './ease-words.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { useLanguage } from './language.ts';
import { typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { useMotionMessages, writeSeconds } from './motion-messages.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Segmented } from './segmented.ts';
import { StaggerBars } from './stagger-bars.ts';
import { barsOf, GAP, ORDERS, otherSeed, readStagger } from './stagger-draw.ts';
import { writeValue } from './sums.ts';
import type { Commit, ValueEvents } from './types.ts';
import { useEaseWords } from './use-ease-words.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';
import { useWhole, type Whole, type WholeValue } from './whole-value.ts';

/** The easings it offers are its paces: `own` and `allows` are of those. */
export type StaggerPadProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the library of paces, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library of paces, as EaseLibrary's: whether All holds those and the person's own too, and whether
   *  one press on a tile takes it (a row it takes at one press anyway). */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  value: Stagger;
  onInput?(value: Stagger, gesture: string): void;
  /** One gesture's end, the whole stagger; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<Stagger>): void;
  onCancel?(from: Stagger, gesture: string): void;
  /** How many pieces it is over (letters, words, layers). */
  count: number;
  /** The seconds a piece takes, for the bars. Default 0.6. */
  each?: number;
  /** A piece's words, on its bar and to a reader ("the third word, open"). Default its number. */
  pieceName?(index: number): string;
  /** Several things chosen, with different staggers: nothing of `value` is drawn, and a change sets them all. */
  mixed?: boolean;
  /** Its accessible name, and its commits' label. Default "Stagger". */
  label?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

/** The stagger's own keys, as the key table writes them. */
const KEYS = { copy: '⌘ C', paste: '⌘ V' } as const;
const RECENT_KEPT = 8;
const STEP_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

type Part = 'gap' | 'order' | 'pace';

export function StaggerPad(props: StaggerPadProps): JSX.Element {
  const { each, mixed = false, disabled = false } = props;
  const words = useMotionMessages();
  const easeWords = useEaseWords();
  const messages = useMessages();
  const reasonId = useId();
  const locale = useLanguage();
  const root = useRef<HTMLDivElement | null>(null);
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const pad = useRef<HTMLDivElement | null>(null);
  const read = useRef<HTMLSpanElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const label = props.label ?? words.stagger;
  const allows = (pace: Ease): boolean => props.allows?.(pace) !== false;
  const count = Number.isFinite(props.count) ? Math.max(0, Math.floor(props.count)) : 0;
  const off = Boolean(disabled);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const describedBy = reason ? reasonId : undefined;
  const doc = (): Document | undefined => root.current?.ownerDocument;

  // ------------------------------------------------------------------------------------------- what is written
  const written = (n: number, decimals: number, precision: number): string => writeValue(n, { locale, decimals, precision });
  const start = (seconds: number): string => writeSeconds(seconds, locale);
  const nameOf = (piece: number): string => props.pieceName?.(piece) ?? words.piece(written(piece + 1, 0, 0));
  /** A spread is as exact as the gap it is made of; from ten seconds up, to the tenth. */
  const spread = (seconds: number): string => (seconds < 9.9995 ? written(seconds, 2, 3) : start(seconds));
  const spreadOf = (at: Stagger): string => spread(barsOf(at, count, each).spread);
  const lineOf = (seconds: string): string => (mixed ? words.pieces(count) : words.spreadOver(seconds, words.pieces(count)));
  const readOf = (at: Stagger): string => lineOf(spreadOf(at));
  /** The curves every stagger begins from, named by what they do to the pieces. */
  const paces: readonly OwnEase[] = [
    { name: words.paces.even, ease: 'linear' },
    { name: words.paces.slowing, ease: 'in' },
    { name: words.paces.quickening, ease: 'out' },
  ].filter(({ ease }) => allows(ease));
  const paceName = (pace: Ease): string => paces.find((p) => p.ease === pace)?.name ?? easeTitle(pace, easeWords, PRESETS, namedEases(props));

  // ------------------------------------------------------------------------------------ one gesture over the whole
  const bars = useRef<(next: Stagger) => void>(() => {});
  const gap = useRef<() => void>(() => {});
  const letBarsGo = useRef<() => void>(() => {});
  /** The curve is being changed on the pad itself, which draws its own gestures. */
  const onPad = useRef(false);
  /** The piece whose bar was moved: its start is said with the stagger. */
  const moved = useRef<number | null>(null);
  const say = (at: Stagger): void => {
    const said = words.staggerSaid(label, words.pieces(count), spreadOf(at), at.order, paceName(at.pace));
    const piece = moved.current;
    moved.current = null;
    announce(piece === null ? said : `${words.pieceStarts(nameOf(piece), start(barsOf(at, count, each).starts[piece] ?? 0))}. ${said}`, doc());
  };
  const { run, value, reached } = useWhole<Stagger>({
    value: props.value,
    events: props,
    label: () => label,
    off,
    mixed,
    paint: (next) => {
      if (mixed) return;
      if (!onPad.current) paintPad(pad.current, next.pace);
      bars.current(next);
      gap.current();
      root.current?.setAttribute('data-order', next.order);
      if (read.current) read.current.textContent = readOf(next);
    },
    say,
    view: () => doc()?.defaultView,
  });
  const drawn = reached.current ?? value;
  // What a gesture drew by ref is written again after every render; the pad, the bars and the gap do the same for theirs.
  useBrowserLayoutEffect(() => {
    if (!mixed) root.current?.setAttribute('data-order', drawn.order);
    if (read.current) read.current.textContent = readOf(drawn);
  });
  /** The events of the control that holds one part of the stagger: it changes that part of the one its gesture began from. */
  const eventsOf = <K extends Part>(part: K, itself = false): ValueEvents<Stagger[K]> => ({
    onInput: (next, gesture) => {
      const from = run.take(gesture);
      if (from === null) return;
      onPad.current = itself;
      run.input({ ...from, [part]: next }, gesture);
      onPad.current = false;
    },
    onCommit: (c) => {
      const from = run.take(c.gesture);
      if (from !== null) run.commit({ ...from, [part]: c.value }, c.gesture, c.gesture.startsWith('reset:') ? c.label : undefined);
      // The stagger is held as a whole for a store that is late, not one part of it.
      return false as unknown as void;
    },
    onCancel: (_from, gesture) => run.cancel(gesture),
  });

  // ------------------------------------------------------------------------------------------------- the paces
  const [starred, setStarred] = useState<readonly string[]>([]);
  const [recent, setRecent] = useState<readonly Ease[]>([]);
  const [, setWorn] = useState<Ease | null>(null);
  /** One of the library's curves being tried on: one gesture, put back as the pointer or the keyboard leaves. */
  const rest = useRef<string | null>(null);
  const wear = (pace: Ease | null): void => {
    if (pace === null) {
      const tried = rest.current;
      rest.current = null;
      if (tried) run.cancel(tried);
      return;
    }
    let from = rest.current ? run.take(rest.current) : null;
    if (from === null) from = run.take((rest.current = nextGesture('rest')))!;
    run.input({ ...from, pace }, rest.current!);
    // Drawn again: a spring worn on the pad is a line of words where a curve has its handles.
    setWorn(pace);
  };
  /** A curve kept: `false` when the application did not take it, and then it is not one of the recent. */
  const keep = (pace: Ease): unknown => {
    const tried = rest.current;
    rest.current = null;
    const from = tried ? run.take(tried) : null;
    const taken = tried && from ? run.commit({ ...from, pace }, tried) : run.set((now) => ({ ...now, pace }), 'set');
    if (taken !== false) setRecent((had) => [pace, ...had.filter((e) => e !== pace)].slice(0, RECENT_KEPT));
    return taken;
  };

  // ------------------------------------------------------------------------------------------ the keys, the menu
  const copied = (): string => JSON.stringify(run.begun() ?? run.now());
  const paste = (text: string, how: 'menu' | 'key'): void => {
    const read = readStagger(text, value);
    if (read === null || !allows(read.pace)) announce(words.noStagger, doc());
    else run.set((now) => readStagger(text, now)!, how);
  };
  const lines: MenuEntry[] = off
    ? []
    : [
        ...paces.map(({ name, ease }) => ({ id: ease, label: name, onSelect: () => void run.set((now) => ({ ...now, pace: ease }), 'menu') })),
        { id: 'library', label: words.library, keys: EASE_KEYS.library, onSelect: () => void openAll(root.current) },
        { type: 'separator' },
        {
          id: 'order',
          label: words.order,
          hint: mixed ? messages.mixed : words.orders[value.order],
          items: ORDERS.map((order) => ({ id: order, label: words.orders[order], checked: !mixed && value.order === order, onSelect: () => void run.set((now) => ({ ...now, order }), 'menu') })),
        },
        { id: 'copy', label: words.copyStagger, keys: KEYS.copy, disabled: mixed, onSelect: () => copyText(copied(), doc(), easeWords.copied) },
        {
          id: 'paste',
          label: words.pasteStagger,
          keys: KEYS.paste,
          onSelect: () => void doc()?.defaultView?.navigator.clipboard?.readText?.().then((text) => paste(text, 'menu'), () => undefined),
        },
      ];
  const menu = useOwnMenu(root, lines, 'stagger', {
    name: label,
    // The curve's square opens these lines itself; a hold on any other control is that control's, but on the row the pad
    // stands in it is the pad's. (The gap takes a right click on its number before the pad hears it.)
    accepts: (target, how) => {
      const control = how === 'touch' ? target.closest('.pu-bezierpad, .pu-value-row, button') : null;
      return control === null || !root.current?.contains(control);
    },
    before: (how) => {
      if (how === 'touch') letBarsGo.current();
    },
    from: () => (doc()?.activeElement as HTMLElement | null) ?? root.current,
  });
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const target = event.target as Element;
    if (event.defaultPrevented || off || typedFieldAt(target)) return;
    if (isMenuKey(event)) {
      event.preventDefault();
      menu.show(placeAt(target), target);
    } else if (event.key === 'Escape' && rest.current) {
      event.preventDefault();
      wear(null);
    } else if (!event.repeat && isKeys(event, EASE_KEYS.library, doc()) && openAll(root.current)) event.preventDefault();
  };
  /** Before the controls hear a key: the whole stagger is copied and pasted from any of them, but not from a number
   *  being typed; and while a pointer has hold of the stagger, the keys that would step a control are left alone. */
  const onKeyDownCapture = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const target = event.target as Element;
    const page = doc();
    if (!page || !event.currentTarget.contains(target)) return;
    if (STEP_KEYS.has(event.key) && run.dragged()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const copies = isKeys(event, KEYS.copy, page);
    if (off || !(copies || isKeys(event, KEYS.paste, page)) || typedFieldAt(target)) return;
    event.stopPropagation();
    if (!copies) onClipboardKey(page, 'paste', (clipboard) => paste(clipboard.getData('text/plain'), 'key'));
    else if (!mixed)
      onClipboardKey(page, 'copy', (clipboard) => {
        clipboard.setData('text/plain', copied());
        announce(easeWords.copied, page);
      });
  };

  // --------------------------------------------------------------------------------------------------- drawing
  // The widest the spread is written for so many pieces: the line under the bars has its room, whatever the gap is.
  const longest = Math.max(GAP.max, (run.begun() ?? value).gap) * count;
  const widest = [spread(8.888), spread(longest)].reduce((a, b) => (b.length > a.length ? b : a));
  return h(
    'div',
    {
      ref: rootRef,
      className: 'pu-staggerpad',
      role: 'group',
      'aria-label': label,
      'aria-describedby': describedBy,
      'data-order': mixed ? undefined : drawn.order,
      'data-mixed': mixed ? '' : undefined,
      'data-disabled': off ? '' : undefined,
      ...menu.attributes,
      ...ownEvents({ ...menu.handlers, onKeyDown }),
      onKeyDownCapture,
    },
    h(
      'div',
      { className: 'pu-staggerpad__body' },
      h(
        'div',
        { className: 'pu-staggerpad__pace' },
        h('span', { className: 'pu-staggerpad__title', 'aria-hidden': true }, words.startOver),
        h(BezierPad, { ref: pad, ease: drawn.pace, label: words.startOver, mixed, menu: off ? false : lines, disabled, ...(props.allows ? { allows: props.allows } : {}), ...eventsOf('pace', true) }),
      ),
      h(
        'div',
        { className: 'pu-staggerpad__paces', inert: off },
        h(EaseLibrary, {
          ...choicesOf(props),
          layout: 'strip',
          label: words.pace,
          first: paces,
          starred,
          onStarred: setStarred,
          recent,
          ...(mixed ? {} : { value: (run.begun() ?? value).pace }),
          onPreview: wear,
          onPick: keep,
        }),
      ),
      h(
        'div',
        { className: 'pu-staggerpad__when' },
        h(StaggerBars, { run, reached, stagger: value, count, each, nameOf, written: start, mixed, off, describedBy, hears: bars, letGo: letBarsGo, moved }),
        // In the bars' place, over the order: a reader hears it of the order itself.
        mixed ? h('span', { className: 'pu-staggerpad__mixed', 'aria-hidden': true }, messages.mixed) : null,
        h(Segmented<StaggerOrder>, { label: words.order, value: drawn.order, options: ORDERS.map((order) => ({ value: order, label: words.orders[order] })), fill: true, mixed, disabled, ...eventsOf('order') }),
        h(
          'div',
          { className: 'pu-staggerpad__spacing' },
          h(Gap, { run, reached, hears: gap, stagger: drawn, readOf, touch, lines, mixed, disabled, events: eventsOf('gap') }),
          h('span', { className: 'pu-staggerpad__read', 'data-room': lineOf(widest) }, h('span', { ref: read, className: 'pu-staggerpad__says' }, readOf(drawn))),
          drawn.order === 'random' && !mixed
            ? h(
                'span',
                { className: 'pu-staggerpad__again' },
                h('span', { className: 'pu-staggerpad__divider', 'aria-hidden': true }),
                h(IconButton, { icon: DiceIcon, label: words.newOrder, disabled, onClick: () => void run.set((now) => ({ ...now, seed: otherSeed(now, count) }), 'set') }),
              )
            : null,
        ),
      ),
    ),
    reason ? h('span', { id: reasonId, className: 'pu-staggerpad__reason' }, reason) : null,
    menu.menu,
  );
}

type GapProps = {
  run: Whole<Stagger>;
  reached: WholeValue<Stagger>['reached'];
  /** Where the pad tells the gap that a gesture has moved: it alone is drawn again, once a frame. */
  hears: { current: () => void };
  stagger: Stagger;
  /** The spread and the count, in words. */
  readOf(at: Stagger): string;
  touch: boolean;
  lines: readonly MenuEntry[];
  mixed: boolean;
  disabled: boolean | string;
  events: ValueEvents<number>;
};

/** The seconds between two pieces: a row at a desk, and under a finger one whose Dial says the spread as it turns and
 *  has the pace and the order in its menu. */
function Gap(props: GapProps): JSX.Element {
  const { reached, hears, touch, mixed } = props;
  const words = useMotionMessages();
  const [, again] = useState(0);
  useBrowserLayoutEffect(() => {
    hears.current = () => again((n) => n + 1);
    return () => {
      hears.current = () => {};
    };
  }, [hears]);
  const at = reached.current ?? props.stagger;
  const given: ValueRowProps = {
    label: words.gap,
    prefix: h(ClockIcon),
    unit: 's',
    value: at.gap,
    min: GAP.min,
    max: Math.max(GAP.max, (props.run.begun() ?? props.stagger).gap),
    step: GAP.step,
    resetValue: GAP.reset,
    look: 'field',
    mixed,
    disabled: props.disabled,
    ...props.events,
    ...(touch ? { about: props.readOf(at), menu: props.lines } : {}),
  };
  return h(ValueRow, given);
}
