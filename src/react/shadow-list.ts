'use client';
// ShadowList: a look's shadows, the top one first. Each is an item of a list (ListItem) with its colour, its strength and an
// eye that keeps it without drawing it; the chosen one's kind, offset, blur, spread and colour stand under the list.
//
// The value is the list, whole: whichever control a gesture is made in, it is many inputs and one commit of all of them
// (whole-value.ts). A shadow has no id of its own in a look, so the list gives each one while it is drawn, and finds it
// again in the next value it is given: by what it is, else by its place.
//
// An application's shadows may hold less than a look's, and more: a value one has not is not drawn and not written, and one
// this list does not know is kept. What the application says of a row, and puts beside or under it, is in look-rows.ts.
import { createElement as h, Fragment, useId, useRef, useState, type JSX, type ReactNode, type Ref } from 'react';
import { LOOK_MOST, LOOK_RANGES, type LookShadow } from '../looks/look.ts';
import { EyeIcon, EyeOffIcon, PlusIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { sameData } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { ListItem, ListItems } from './list-item.ts';
import { aboutOf, colourRow, isThere, offered, useKeyboardStays, useRowsHeard, withSlots, type LookColourRow, type LookRowSays } from './look-rows.ts';
import { useLooksMessages, type LooksMessages } from './looks-messages.ts';
import { useMessages } from './messages-provider.ts';
import { Pair } from './pair.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { Segmented } from './segmented.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit, ValueEvents } from './types.ts';
import { drawValue, useValueControl, useValueMenu, type Controlled, type Keyed, type ValueProps } from './value.ts';
import { ValueRow } from './value-row.ts';
import { eventsOf } from './whole-parts.ts';
import { useWhole } from './whole-value.ts';

/** A shadow of the list: a look's, or one that has not every value of it. */
export type ListedShadow = { readonly [K in keyof LookShadow]?: LookShadow[K] | undefined };
type Shadows<S> = readonly S[];

/** A row of the chosen shadow by its name; `opacity` is the strength on every shadow's own line. */
export type ShadowRow = 'kind' | 'offset' | 'blur' | 'spread' | 'colour' | 'opacity';

export type ShadowListProps<S extends ListedShadow = LookShadow> = Controlled<readonly S[]> &
  ValueEvents<readonly S[]> & {
    /** Names the list, and is the label of a commit that has no better one. Not shown. Default "Shadows". */
    label?: string;
    /** The size of the words they are cast from, in px: offsets, blurs and spreads are then shown and typed in px. Left out,
     *  they are in ems, as a look keeps them. */
    em?: number;
    /** The kinds you have, of 'drop', 'inner' and 'glow': the others are not offered. One that is of another kind already shows
     *  it, and keeps it until it is given one of yours. Default all three. */
    kinds?: readonly LookShadow['kind'][];
    /** The most there can be. Default 8, which is the most a look holds. */
    most?: number;
    /** The most a strength may be, in %, where yours can be more than whole: 200 for one drawn twice over. It is never under
     *  100, and one that is no finite number is 100. Default 100, which is the most a look keeps and `lookCss` draws. */
    opacityMost?: number;
    /** The chosen shadow, by its place; null for none. Left out, the list keeps it, the first to begin with. */
    chosen?: number | null;
    /** Another shadow is chosen, or an act on the list has put the chosen one in another place: after the commit of that act. */
    onChosen?(index: number | null): void;
    /** What Add puts in, and what a row's reset goes back to, each number held to its bounds. Give it where your shadows have not every value of a look's. */
    fresh?: S;
    /** The eye, which keeps a shadow without drawing it (`off`). false where yours cannot be hidden. Default true. */
    eye?: boolean;
    /** Whether a value of this shadow moves in time: 'here', with a key at the playhead, 'some', with keys at other moments. Its
     *  line then has the mark of a key after its name, as a ListItem's, and says so to a reader, though its rows are not open. */
    keyed?(shadow: S, index: number): Keyed;
    /** Whether the shadow at one place may go to another: true, or why not in words. Then it stays, and the words are shown
     *  where it would have gone and said. */
    mayMove?(from: number, to: number): true | string;
    /** What you say of a row: its sentence, what stands after its value or under it, that it is mixed, or not to be changed.
     *  `opacity` stands on the shadow's own line: it has nothing under it, what is after it stands before the eye, and its
     *  sentence shows on a rest on its field, and under a finger is only heard. */
    row?(row: ShadowRow, shadow: S, index: number): LookRowSays | undefined;
    /** Rows of your own, after the chosen shadow's. */
    rowsAfter?(shadow: S, index: number): ReactNode;
    /** Your own control for the colour, in its row; where it answers nothing, the picker's field. */
    colour?(row: LookColourRow<'colour'>): ReactNode;
    /** Which row a gesture is made in, once, before anything else is told of it. */
    onRow?(row: ShadowRow, gesture: string, index: number): void;
    /** true, or the reason as words. */
    disabled?: boolean | string;
    ref?: Ref<HTMLDivElement>;
  };

/** What Add puts in, and what a number's reset goes back to, where nothing else is given. */
const NEW: LookShadow = { kind: 'drop', x: 0, y: 0.25, blur: 0.75, spread: 0, colour: '#000000', opacity: 0.3 };
const ROWS = ['kind', 'offset', 'blur', 'spread', 'colour', 'opacity'] as const satisfies readonly ShadowRow[];
/** Why a shadow has a value that is not to be changed, of those it has: true, or in words; false when it has none. */
export function lockOf<S extends ListedShadow>(row: ShadowListProps<S>['row'], shadow: S, index: number): boolean | string {
  for (const name of ROWS) {
    const has = name === 'offset' ? (shadow.x ?? shadow.y) : shadow[name];
    const why = has !== undefined && row?.(name, shadow, index)?.disabled;
    if (why) return why;
  }
  return false;
}
const KINDS = ['drop', 'inner', 'glow'] as const;

/** What an application gives as `fresh`, each of its numbers inside its bounds and no rounder than it was: it is written as it
 *  is, by Add and by a reset. One that is no number is a new shadow's. */
function bounded<S extends ListedShadow>(fresh: S, strongest: number): S {
  const { offset, blur, spread } = LOOK_RANGES;
  const bounds = { x: offset, y: offset, blur, spread, opacity: [0, strongest / 100] } as const;
  const held: { -readonly [K in keyof typeof bounds]?: number } = {};
  for (const name of Object.keys(bounds) as (keyof typeof bounds)[]) {
    const n = fresh[name];
    if (n !== undefined) held[name] = Number.isNaN(n) ? NEW[name] : Math.min(bounds[name][1], Math.max(bounds[name][0], n));
  }
  return { ...fresh, ...held };
}

/** A length of a look (ems) as it is written, and back. */
export function lengths(em: number | undefined) {
  const by = em ?? 1;
  return {
    unit: em === undefined ? 'em' : 'px',
    step: em === undefined ? 0.05 : 1,
    out: (n: number): number => Number((n * by).toFixed(em === undefined ? 3 : 2)),
    back: (n: number): number => Number((n / by).toFixed(4)),
  };
}

/** The ids of the next list: a shadow that is there still keeps its own, and one that was changed in its place does too. */
function sameIds<S>(was: { list: Shadows<S>; ids: readonly string[] }, list: Shadows<S>, made: () => string): readonly string[] {
  const left = new Set(was.ids.keys());
  const found = list.map((one) => {
    for (const same of [(i: number) => was.list[i] === one, (i: number) => sameData(was.list[i], one)]) {
      const at = [...left].find(same);
      if (at !== undefined) {
        left.delete(at);
        return at;
      }
    }
    return -1;
  });
  return found.map((at, i) => {
    if (at < 0 && list.length === was.list.length && left.has(i)) return was.ids[i]!;
    return at < 0 ? made() : was.ids[at]!;
  });
}

// A look's own shadows first, so that an empty list is one of them; and last, where createElement and ComponentProps read.
export function ShadowList(props: ShadowListProps): JSX.Element;
export function ShadowList<S extends ListedShadow>(props: ShadowListProps<S>): JSX.Element;
export function ShadowList(props: ShadowListProps): JSX.Element;
export function ShadowList<S extends ListedShadow = LookShadow>(props: ShadowListProps<S>): JSX.Element {
  const words = useLooksMessages();
  const messages = useMessages();
  const { label = words.groups.shadows, em, most = LOOK_MOST.shadows, disabled = false, eye = true } = props;
  const strongest = Math.max(100, Number.isFinite(props.opacityMost) ? props.opacityMost! : 100);
  const fresh = props.fresh ? bounded(props.fresh, strongest) : ({ ...NEW, kind: offered(KINDS, props.kinds, undefined)[0] ?? NEW.kind } as ListedShadow as S);
  const off = Boolean(disabled);
  const root = useRef<HTMLDivElement | null>(null);
  const own = useId();
  const [kept, setKept] = useState<Shadows<S>>(props.defaultValue ?? []);
  const paint = (list: Shadows<S>): void => {
    const leads = root.current?.querySelectorAll<HTMLElement>('.pu-shadowlist__colour') ?? [];
    leads.forEach((lead, i) => list[i] && lead.style.setProperty('--pu-shadowlist-colour', list[i].colour ?? 'transparent'));
  };
  const { heard, mixed } = useRowsHeard<ShadowRow>((row, gesture) => props.onRow?.(row, gesture, spoken.current));
  /** The shadow whose control speaks. */
  const spoken = useRef(0);
  const { run, value: list } = useWhole<Shadows<S>>({
    value: props.value ?? kept,
    events: {
      ...(props.onInput ? { onInput: props.onInput } : {}),
      ...(props.onCancel ? { onCancel: props.onCancel } : {}),
      onCommit: (c) => {
        const answer = props.onCommit(c) as unknown;
        if (props.value === undefined && answer !== false) setKept(c.value);
        return answer as void;
      },
    },
    label: () => label,
    off,
    get mixed() {
      return mixed.current;
    },
    paint,
    say: () => {},
    view: () => root.current?.ownerDocument.defaultView,
  });
  // What a gesture drew outside React is put right once it has ended, however it did.
  useBrowserLayoutEffect(() => {
    if (run.begun() === undefined) paint(list);
  });

  const count = useRef(0);
  const known = useRef<{ list: Shadows<S>; ids: readonly string[] }>({ list: [], ids: [] });
  if (known.current.list !== list) known.current = { list, ids: sameIds(known.current, list, () => `${own}${(count.current += 1)}`) };
  const { ids } = known.current;
  type Row = readonly [id: string, shadow: S];
  /** One act on the list, a commit of its own. The ids of what it leads to are known before it is told, so that each
   *  shadow keeps its own even among twins, and with it its row and the keyboard in it. */
  const act = (change: (rows: readonly Row[]) => readonly Row[], gesture: string, called: string): boolean => {
    run.settle();
    const was = known.current;
    const next = change(run.now().map((shadow, i) => [was.ids[i]!, shadow]));
    known.current = { list: next.map(([, shadow]) => shadow), ids: next.map(([id]) => id) };
    const took = run.commit(known.current.list, gesture, called) !== false;
    if (!took) known.current = was;
    return took;
  };
  const placeOf = (id: string): number => known.current.ids.indexOf(id);

  // The first is chosen until another is; one that has gone leaves the choice to what stands in its place.
  const [choice, setChoice] = useState<{ id: string; at: number } | null>(null);
  const held = props.chosen;
  const at = held === null ? -1 : Math.min(list.length - 1, Math.max(0, held !== undefined ? held : choice === null ? 0 : ids.includes(choice.id) ? ids.indexOf(choice.id) : choice.at));
  const chosen = ids[at];
  /** The choice as an act has left it: told when it is another shadow's, or the same one's in another place. */
  const settleOn = (id: string | undefined, place: number): void => {
    setChoice(id === undefined ? null : { id, at: place });
    if (id !== chosen || place !== at) props.onChosen?.(id === undefined ? null : place);
  };
  const choose = (id: string | undefined): void => {
    // Pressed out with ⌘: none where the application holds the choice, else the first again.
    if (id === undefined && held === undefined) settleOn(ids[0], 0);
    else settleOn(id, id === undefined ? -1 : placeOf(id));
  };
  useBrowserLayoutEffect(() => {
    if (chosen !== undefined && (choice?.id !== chosen || choice.at !== at)) setChoice({ id: chosen, at });
  }, [chosen, at]);

  /** One put in at a place, and chosen. */
  const putIn = (shadow: S, place: number, kind: 'set' | 'menu', called: string): void => {
    const id = `${own}${(count.current += 1)}`;
    if (list.length < most && act((rows) => [...rows.slice(0, place), [id, shadow], ...rows.slice(place)], nextGesture(kind), called)) settleOn(id, place);
  };
  // The list gives the keyboard to the next of its items when one goes; when the last has gone, Add has it.
  const add = useRef<HTMLButtonElement | null>(null);
  const emptied = useRef(false);
  const remove = (gone: readonly string[]): boolean => {
    const took = act((rows) => rows.filter(([id]) => !gone.includes(id)), nextGesture('set'), words.removeShadow);
    emptied.current = took;
    if (took) follow();
    return took;
  };
  /** The chosen one after an act on the order: where it is now, else what stands in its place. */
  const follow = (): void => {
    if (chosen === undefined) return;
    const { ids: next } = known.current;
    const place = next.includes(chosen) ? next.indexOf(chosen) : Math.min(at, next.length - 1);
    settleOn(next[place], place);
  };
  const move = (c: Commit<readonly string[]>): boolean => {
    const took = act((rows) => c.value.map((id) => rows.find(([one]) => one === id)!), c.gesture, c.label);
    if (took) follow();
    return took;
  };
  useBrowserLayoutEffect(() => {
    if (emptied.current && !list.length) add.current?.focus();
    emptied.current = false;
  });
  const change = <V>(id: string, row: ShadowRow, says: LookRowSays | undefined, put: (value: V) => ListedShadow): Required<ValueEvents<V>> => {
    const told = heard<V>(
      row,
      says,
      eventsOf<Shadows<S>, V>(run, (from, value) => {
        const i = placeOf(id);
        return from.map((one, n) => (n === i ? { ...one, ...put(value) } : one));
      }),
    );
    const speak = <A extends unknown[], B>(tell: (...all: A) => B) => (...all: A): B => {
      spoken.current = placeOf(id);
      return tell(...all);
    };
    return { onInput: speak(told.onInput), onCommit: speak(told.onCommit), onCancel: told.onCancel };
  };

  const stays = useKeyboardStays(props.kinds !== undefined, root, '.pu-shadowlist__rows');

  const names = list.map(({ kind }, i) => {
    const name = kind === undefined ? words.shadow : words.shadowKinds[kind];
    const alike = list.filter((one) => one.kind === kind).length > 1;
    return alike ? words.numbered(name, list.slice(0, i + 1).filter((one) => one.kind === kind).length) : name;
  });
  const full = list.length >= most;
  const shadow = chosen === undefined ? undefined : list[at];

  return h(
    'div',
    { ref: joinRefs<HTMLDivElement | null>(root, props.ref), className: 'pu-shadowlist', role: 'group', 'aria-label': label, 'data-disabled': off || undefined, ...stays },
    list.length
      ? h(
          ListItems,
          {
            label,
            order: ids,
            multiple: false,
            selected: chosen === undefined ? [] : [chosen],
            onSelect: ([id]) => choose(id),
            ...(off || list.length < 2 ? {} : { onMove: (c: Commit<readonly string[]>) => move(c) as unknown as void }),
            ...(props.mayMove ? { mayMove: ({ ids: [id], value, from }: { ids: readonly string[]; value: readonly string[]; from: readonly string[] }) => props.mayMove!(from.indexOf(id!), value.indexOf(id!)) } : {}),
            ...(props.row
              ? {
                  mayRemove: ([id]: readonly string[]) => {
                    const why = lockOf(props.row, known.current.list[placeOf(id!)]!, placeOf(id!));
                    return why === true ? words.keptShadow : why || true;
                  },
                }
              : {}),
            ...(off ? {} : { onRemove: (gone: readonly string[]) => remove(gone) as unknown as void }),
          },
          list.map((one, i) => {
            const id = ids[i]!;
            const name = names[i]!;
            const hidden = one.off === true;
            const says = one.opacity === undefined ? undefined : props.row?.('opacity', one, i);
            const toggle = eye
              ? h(IconButton, {
                  key: 'eye',
                  icon: hidden ? EyeOffIcon : EyeIcon,
                  label: hidden ? words.show(name) : words.hide(name),
                  pressed: hidden,
                  disabled: off,
                  onClick: () => void act((rows) => rows.map((row) => (row[0] === id ? [id, turned(row[1])] : row)), nextGesture('set'), hidden ? words.showShadow : words.hideShadow),
                })
              : null;
            return h(ListItem, {
              key: id,
              id,
              label: name,
              off: hidden,
              keyed: props.keyed?.(one, i) ?? 'none',
              disabled,
              lead: h('span', { className: 'pu-shadowlist__colour', 'data-kind': one.kind, 'aria-hidden': true }),
              actions: isThere(says?.after) ? h(Fragment, null, says!.after, toggle) : toggle,
              ...(off ? { menu: false as const } : { menu: [{ id: 'twice', label: words.duplicate, disabled: full, onSelect: () => putIn(one, placeOf(id) + 1, 'menu', words.duplicateShadow) }] }),
              ...(one.opacity === undefined
                ? {}
                : {
                    children: h(Strength, {
                      slots: props.row !== undefined,
                      about: says?.about,
                      label: `${name}, ${words.opacity}`,
                      value: share(one.opacity),
                      min: 0,
                      max: strongest,
                      step: 1,
                      unit: '%',
                      resetValue: share(fresh.opacity ?? NEW.opacity),
                      mixed: says?.mixed === true,
                      disabled: disabled || says?.disabled || false,
                      ...change<number>(id, 'opacity', says, (n) => ({ opacity: n / 100 })),
                    }),
                  }),
            });
          }),
        )
      : h('p', { className: 'pu-shadowlist__none' }, words.noShadows),
    h(
      'div',
      { className: 'pu-shadowlist__foot' },
      h(Button, { ref: add, tone: 'quiet', icon: PlusIcon, disabled: off || (full ? words.mostShadows(most) : false), onClick: () => putIn(fresh, 0, 'set', words.addShadow), children: words.addShadow }),
    ),
    shadow && chosen !== undefined
      ? h(
          'div',
          { key: chosen, className: 'pu-shadowlist__rows', role: 'group', 'aria-label': names[at] },
          rowsOf({
            shadow,
            fresh,
            em,
            kinds: props.kinds,
            disabled,
            words,
            resetLabel: messages.reset,
            slots: props.row !== undefined,
            says: (row) => props.row?.(row, shadow, at),
            change: (row, says, put) => change(chosen, row, says, put),
            colour: props.colour,
          }),
          props.rowsAfter?.(shadow, at),
        )
      : null,
  );
}

/** A shadow's strength, on its own line: a Value, with its sentence, for which there is no name to rest on. `slots`: as a row's. */
function Strength({ slots, about, ...props }: ValueProps & { slots: boolean; about: string | undefined }): JSX.Element {
  const control = useValueControl(props);
  const reason = useId();
  const said = useId();
  const menu = useValueMenu(props, control, undefined);
  const drawn = drawValue(props, control, { onMenuKey: menu.onMenuKey, root: menu.root, ...(about ? { describedBy: said } : {}) }, { reason });
  if (!slots) return h(Fragment, null, drawn, menu.menu);
  // Why it is not to be changed has a tooltip of its own there.
  const tip = about && typeof props.disabled !== 'string' ? { more: about } : { open: false };
  return h(Fragment, null, h(Tooltip, { label: props.label, kind: 'label', ...tip, children: h('div', null, drawn, about ? h('span', { id: said, hidden: true }, about) : null) }), menu.menu);
}

const share = (opacity: number): number => Number((opacity * 100).toFixed(1));
/** Drawn, or kept without being drawn: one that is drawn does not say so. */
const turned = <S extends ListedShadow>({ off, ...shadow }: S): S => (off ? shadow : { ...shadow, off: true }) as S;

type Rows = {
  shadow: ListedShadow;
  fresh: ListedShadow;
  em: number | undefined;
  kinds: readonly LookShadow['kind'][] | undefined;
  disabled: boolean | string;
  words: LooksMessages;
  /** What the commit of a row's reset is called. */
  resetLabel(name: string): string;
  slots: boolean;
  says(row: ShadowRow): LookRowSays | undefined;
  change<V>(row: ShadowRow, says: LookRowSays | undefined, put: (value: V) => ListedShadow): Required<ValueEvents<V>>;
  colour: ((row: LookColourRow<'colour'>) => ReactNode) | undefined;
};

/** The chosen shadow's own values: those it has. */
function rowsOf({ shadow, fresh, em, kinds, disabled, words, resetLabel, slots, says, change, colour }: Rows): (JSX.Element | null)[] {
  const { unit, step, out, back } = lengths(em);
  const length = (which: 'x' | 'y' | 'blur' | 'spread') => {
    const [least, most] = LOOK_RANGES[which === 'x' || which === 'y' ? 'offset' : which];
    return { step, unit, min: out(least), max: out(most), resetValue: out(fresh[which] ?? NEW[which]) };
  };
  /** One row, with what is said of it: `draw` is given whether it is mixed, and whether it is off. */
  const row = (name: ShadowRow, draw: (said: LookRowSays | undefined, mixed: boolean, off: boolean | string) => JSX.Element): JSX.Element => {
    const said = says(name);
    return withSlots(slots, said, name, draw(said, said?.mixed === true, disabled || said?.disabled || false));
  };
  const number = (name: 'offset' | 'blur' | 'spread', which: 'x' | 'y' | 'blur' | 'spread', label: string): JSX.Element | null => {
    const value = shadow[which];
    if (value === undefined) return null;
    return row(name, (said, mixed, off) =>
      h(ValueRow, { key: name, label, ...aboutOf(said?.about), value: out(value), mixed, disabled: off || (name === 'offset' && shadow.kind === 'glow'), ...length(which), ...change<number>(name, said, (n) => ({ [which]: back(n) })) }),
    );
  };
  /** The reset of a row round a control that is no number: what it writes is what is kept, not what is shown; where that is there already, there is none. */
  const resets = <V extends ListedShadow>(name: ShadowRow, label: string, said: LookRowSays | undefined, mixed: boolean, home: V, now: V): { onReset?: () => void } =>
    mixed || !sameData(home, now) ? { onReset: () => change<V>(name, said, (to) => to).onCommit({ value: home, from: now, gesture: nextGesture('reset'), label: resetLabel(label) }) } : {};
  const { kind, x, y, colour: painted } = shadow;
  const choices = offered(KINDS, kinds, kind);
  const home = fresh.kind ?? NEW.kind;
  return [
    kind === undefined || choices.length < 2
      ? null
      : row('kind', (said, mixed, off) =>
          h(ValueRow.Custom, {
            key: 'kind',
            label: words.shadowKind,
            ...aboutOf(said?.about),
            disabled: off,
            ...(choices.includes(home) ? resets<{ kind: LookShadow['kind'] }>('kind', words.shadowKind, said, mixed, { kind: home }, { kind }) : {}),
            children: h(Segmented<LookShadow['kind']>, { label: words.shadowKind, options: choices.map((one) => ({ value: one, label: words.shadowKinds[one] })), value: kind, mixed, ...change<LookShadow['kind']>('kind', said, (to) => ({ kind: to })) }),
          }),
        ),
    // A glow falls nowhere. A shadow that falls one way alone has one number.
    x === undefined
      ? number('offset', 'y', words.down)
      : y === undefined
        ? number('offset', 'x', words.across)
        : row('offset', (said, mixed, off) =>
            h(ValueRow.Custom, {
              key: 'offset',
              label: words.offset,
              ...aboutOf(said?.about),
              disabled: off || kind === 'glow',
              // Both numbers at once.
              ...resets('offset', words.offset, said, mixed, { x: fresh.x ?? NEW.x, y: fresh.y ?? NEW.y }, { x, y }),
              children: h(Pair, {
                label: words.offset,
                sides: [
                  { label: words.across, prefix: words.letters.across, ...length('x') },
                  { label: words.down, prefix: words.letters.down, ...length('y') },
                ],
                value: [out(x), out(y)],
                mixed: [mixed, mixed],
                ...change<readonly [number, number]>('offset', said, ([across, down]) => ({ x: back(across), y: back(down) })),
              }),
            }),
          ),
    number('blur', 'blur', words.blur),
    number('spread', 'spread', words.spread),
    painted === undefined
      ? null
      : row('colour', (said, mixed, off) => colourRow(colour, { row: 'colour', label: words.colour, value: painted, alpha: false, mixed, disabled: off, ...change<string>('colour', said, (to) => ({ colour: to })) }, said?.about)),
  ];
}
