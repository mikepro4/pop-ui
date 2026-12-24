'use client';
// ShadowList: a look's shadows, the top one first. Each is an item of a list (ListItem) with its colour, its strength and an
// eye that keeps it without drawing it; the chosen one's kind, offset, blur, spread and colour stand under the list.
//
// The value is the list, whole: whichever control a gesture is made in, it is many inputs and one commit of all of them
// (whole-value.ts). A shadow has no id of its own in a look, so the list gives each one while it is drawn, and finds it
// again in the next value it is given: by what it is, else by its place.
import { createElement as h, useId, useRef, useState, type JSX, type Ref } from 'react';
import { LOOK_MOST, LOOK_RANGES, type LookShadow } from '../looks/look.ts';
import { EyeIcon, EyeOffIcon, PlusIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { ColourValue } from './colour-value.ts';
import { sameData } from './commit-hold.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { ListItem, ListItems } from './list-item.ts';
import { useLooksMessages, type LooksMessages } from './looks-messages.ts';
import { Pair } from './pair.ts';
import type { LinkedColour } from './palette-context.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { Segmented } from './segmented.ts';
import type { Commit, ValueEvents } from './types.ts';
import { Value, type Controlled } from './value.ts';
import { ValueRow } from './value-row.ts';
import { eventsOf } from './whole-parts.ts';
import { useWhole } from './whole-value.ts';

type Shadows = readonly LookShadow[];

export type ShadowListProps = Controlled<readonly LookShadow[]> &
  ValueEvents<readonly LookShadow[]> & {
    /** Names the list, and is the label of a commit that has no better one. Not shown. Default "Shadows". */
    label?: string;
    /** The size of the words they are cast from, in px: offsets, blurs and spreads are then shown and typed in px. Left out,
     *  they are in ems, as a look keeps them. */
    em?: number;
    /** The most there can be. Default 8, which is the most a look holds. */
    most?: number;
    /** true, or the reason as words. */
    disabled?: boolean | string;
    ref?: Ref<HTMLDivElement>;
  };

/** What Add puts in, and what a number's reset goes back to. */
const NEW: LookShadow = { kind: 'drop', x: 0, y: 0.25, blur: 0.75, spread: 0, colour: '#000000', opacity: 0.3 };
const KINDS = ['drop', 'inner', 'glow'] as const;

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
function sameIds(was: { list: Shadows; ids: readonly string[] }, list: Shadows, made: () => string): readonly string[] {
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

export function ShadowList(props: ShadowListProps): JSX.Element {
  const words = useLooksMessages();
  const { label = words.groups.shadows, em, most = LOOK_MOST.shadows, disabled = false } = props;
  const off = Boolean(disabled);
  const root = useRef<HTMLDivElement | null>(null);
  const own = useId();
  const [kept, setKept] = useState<Shadows>(props.defaultValue ?? []);
  const paint = (list: Shadows): void => {
    const leads = root.current?.querySelectorAll<HTMLElement>('.pu-shadowlist__colour') ?? [];
    leads.forEach((lead, i) => list[i] && lead.style.setProperty('--pu-shadowlist-colour', list[i].colour));
  };
  const { run, value: list } = useWhole<Shadows>({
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
    paint,
    say: () => {},
    view: () => root.current?.ownerDocument.defaultView,
  });
  // What a gesture drew outside React is put right once it has ended, however it did.
  useBrowserLayoutEffect(() => {
    if (run.begun() === undefined) paint(list);
  });

  const count = useRef(0);
  const known = useRef<{ list: Shadows; ids: readonly string[] }>({ list: [], ids: [] });
  if (known.current.list !== list) known.current = { list, ids: sameIds(known.current, list, () => `${own}${(count.current += 1)}`) };
  const { ids } = known.current;
  type Row = readonly [id: string, shadow: LookShadow];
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
  const at = Math.min(list.length - 1, Math.max(0, choice === null ? 0 : ids.includes(choice.id) ? ids.indexOf(choice.id) : choice.at));
  const chosen = ids[at];
  const choose = (id: string | undefined): void => setChoice(id === undefined ? null : { id, at: placeOf(id) });
  useBrowserLayoutEffect(() => {
    if (chosen !== undefined && (choice?.id !== chosen || choice.at !== at)) setChoice({ id: chosen, at });
  }, [chosen, at]);

  /** One put in at a place, and chosen. */
  const putIn = (shadow: LookShadow, place: number, kind: 'set' | 'menu', called: string): void => {
    const id = `${own}${(count.current += 1)}`;
    if (list.length < most && act((rows) => [...rows.slice(0, place), [id, shadow], ...rows.slice(place)], nextGesture(kind), called)) setChoice({ id, at: place });
  };
  // The list gives the keyboard to the next of its items when one goes; when the last has gone, Add has it.
  const add = useRef<HTMLButtonElement | null>(null);
  const emptied = useRef(false);
  const remove = (gone: readonly string[]): boolean => {
    const took = act((rows) => rows.filter(([id]) => !gone.includes(id)), nextGesture('set'), words.removeShadow);
    emptied.current = took;
    return took;
  };
  useBrowserLayoutEffect(() => {
    if (emptied.current && !list.length) add.current?.focus();
    emptied.current = false;
  });
  const change = <V>(id: string, put: (shadow: LookShadow, value: V) => LookShadow) =>
    eventsOf<Shadows, V>(run, (from, value) => {
      const i = placeOf(id);
      return from.map((one, n) => (n === i ? put(one, value) : one));
    });

  const names = list.map(({ kind }, i) => {
    const alike = list.filter((one) => one.kind === kind).length > 1;
    return alike ? words.numbered(words.shadowKinds[kind], list.slice(0, i + 1).filter((one) => one.kind === kind).length) : words.shadowKinds[kind];
  });
  const full = list.length >= most;
  const shadow = chosen === undefined ? undefined : list[at];

  return h(
    'div',
    { ref: joinRefs<HTMLDivElement | null>(root, props.ref), className: 'pu-shadowlist', role: 'group', 'aria-label': label, 'data-disabled': off || undefined },
    list.length
      ? h(
          ListItems,
          {
            label,
            order: ids,
            multiple: false,
            selected: chosen === undefined ? [] : [chosen],
            onSelect: ([id]) => choose(id),
            ...(off || list.length < 2 ? {} : { onMove: (c: Commit<readonly string[]>) => act((rows) => c.value.map((id) => rows.find(([one]) => one === id)!), c.gesture, c.label) as unknown as void }),
            ...(off ? {} : { onRemove: (gone: readonly string[]) => remove(gone) as unknown as void }),
          },
          list.map((one, i) => {
            const id = ids[i]!;
            const name = names[i]!;
            const hidden = one.off === true;
            return h(ListItem, {
              key: id,
              id,
              label: name,
              off: hidden,
              disabled,
              lead: h('span', { className: 'pu-shadowlist__colour', 'data-kind': one.kind, 'aria-hidden': true }),
              actions: h(IconButton, {
                icon: hidden ? EyeOffIcon : EyeIcon,
                label: hidden ? words.show(name) : words.hide(name),
                pressed: hidden,
                disabled: off,
                onClick: () => void act((rows) => rows.map((row) => (row[0] === id ? [id, turned(row[1])] : row)), nextGesture('set'), hidden ? words.showShadow : words.hideShadow),
              }),
              ...(off ? { menu: false as const } : { menu: [{ id: 'twice', label: words.duplicate, disabled: full, onSelect: () => putIn(one, placeOf(id) + 1, 'menu', words.duplicateShadow) }] }),
              children: h(Value, { label: `${name}, ${words.opacity}`, value: share(one.opacity), min: 0, max: 100, step: 1, unit: '%', resetValue: share(NEW.opacity), disabled, ...change<number>(id, (was, n) => ({ ...was, opacity: n / 100 })) }),
            });
          }),
        )
      : h('p', { className: 'pu-shadowlist__none' }, words.noShadows),
    h(
      'div',
      { className: 'pu-shadowlist__foot' },
      h(Button, { ref: add, tone: 'quiet', icon: PlusIcon, disabled: off || (full ? words.mostShadows(most) : false), onClick: () => putIn(NEW, 0, 'set', words.addShadow), children: words.addShadow }),
    ),
    shadow && chosen !== undefined ? h(Rows, { key: chosen, shadow, name: names[at]!, em, disabled, words, change: (put) => change(chosen, put) }) : null,
  );
}

const share = (opacity: number): number => Number((opacity * 100).toFixed(1));
/** Drawn, or kept without being drawn: one that is drawn does not say so. */
const turned = ({ off, ...shadow }: LookShadow): LookShadow => (off ? shadow : { ...shadow, off: true });

type RowsProps = {
  shadow: LookShadow;
  name: string;
  em: number | undefined;
  disabled: boolean | string;
  words: LooksMessages;
  change<V>(put: (shadow: LookShadow, value: V) => LookShadow): Required<ValueEvents<V>>;
};

/** The chosen shadow's own values. */
function Rows({ shadow, name, em, disabled, words, change }: RowsProps): JSX.Element {
  const { unit, step, out, back } = lengths(em);
  const length = (which: 'x' | 'y' | 'blur' | 'spread') => {
    const [least, most] = LOOK_RANGES[which === 'x' || which === 'y' ? 'offset' : which];
    return { step, unit, min: out(least), max: out(most), resetValue: out(NEW[which]) };
  };
  const row = (which: 'blur' | 'spread'): JSX.Element =>
    h(ValueRow, { label: words[which], value: out(shadow[which]), disabled, ...length(which), ...change<number>((was, n) => ({ ...was, [which]: back(n) })) });
  return h(
    'div',
    { className: 'pu-shadowlist__rows', role: 'group', 'aria-label': name },
    h(ValueRow.Custom, {
      label: words.shadowKind,
      disabled,
      children: h(Segmented<LookShadow['kind']>, { label: words.shadowKind, options: KINDS.map((kind) => ({ value: kind, label: words.shadowKinds[kind] })), value: shadow.kind, ...change<LookShadow['kind']>((was, kind) => ({ ...was, kind })) }),
    }),
    // A glow falls nowhere.
    h(ValueRow.Custom, {
      label: words.offset,
      disabled: disabled || shadow.kind === 'glow',
      children: h(Pair, {
        label: words.offset,
        sides: [
          { label: words.across, prefix: words.letters.across, ...length('x') },
          { label: words.down, prefix: words.letters.down, ...length('y') },
        ],
        value: [out(shadow.x), out(shadow.y)],
        ...change<readonly [number, number]>((was, [x, y]) => ({ ...was, x: back(x), y: back(y) })),
      }),
    }),
    row('blur'),
    row('spread'),
    h(ColourValue, { label: words.colour, value: { value: shadow.colour }, disabled, ...change<LinkedColour>((was, { value }) => ({ ...was, colour: value })) }),
  );
}
