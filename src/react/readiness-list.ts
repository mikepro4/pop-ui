'use client';
// Everything a large piece needs, one row to each thing: by kind, what could not load first, then what is coming, what
// waits and what is here. A row says what it is, where it is used, how large it is and how it goes; one that could not
// load says why under it, with Try again and Replace. A popover under the badge of the same store, a sheet under a finger.
//
// The rows are straight, with a hairline between them. They are one tab stop, the row in hand: ↑ and ↓ go between them, ⇥
// from a row to its two buttons. As the load goes on they are put in order anew, but for as long as a pointer or a finger is
// over them (hand-over.ts) or the keyboard on one: nothing moves under a hand. The bars are filled by the store on the page
// itself.
import { createElement as h, memo, useId, useMemo, useReducer, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react';
import { Button } from './button.ts';
import { scrollerRound, showRow } from './drag-scroll.ts';
import { copyText } from './ease-menu.ts';
import { useFeedbackWords, type FeedbackMessages } from './feedback-messages.ts';
import { inItsPlace } from './focus.ts';
import { useHandOver } from './hand-over.ts';
import type { KindHue } from './layer-tree-model.ts';
import type { MenuEntry } from './menu.ts';
import { neverTheBrowsers } from './menu-host.ts';
import { useOwnMenu } from './part-menu.ts';
import { drawIcon, useBrowserLayoutEffect, warnOnce, type Anchor, type IconLike } from './parts.ts';
import { Popover } from './popover.ts';
import { footOf, groupNeeds, hereOf, sentence, type NeedGroup } from './readiness-model.ts';
import type { Need, Readiness } from './readiness-store.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Segmented } from './segmented.ts';
import { badgeOf, useReadiness } from './use-readiness.ts';

/** A kind of thing a piece needs: "Font", "Fonts", its icon and its hue. */
export type ReadinessKind = {
  name: string;
  plural: string;
  icon?: IconLike;
  hue?: KindHue;
  /** Said of one that could not load, after its reason: "The film plays without it." Default messages.feedback.leftOut, which
   *  speaks of a layer. */
  leftOut?: string;
};

export type ReadinessListProps = {
  store: Readiness;
  /** The kinds by the key a need names; a kind that is not here is called by its key. */
  kinds: Readonly<Record<string, ReadinessKind>>;
  /** Your part to narrow the list to: "This scene", with the ids of what it needs. */
  part?: { label: string; ids: readonly string[] };
  /** A row pressed: choose what uses it. Left out, a row is only read. */
  onPick?(id: string): void;
  /** Try again: tell the store that it is loading, and load it. Left out, no such button. */
  onRetry?(id: string): void;
  onReplace?(id: string): void;
  /** A need's picture, 24 by 18: its still, or "Ag" in its face. Default its kind's icon. */
  picture?(need: Need): ReactNode;
  /** Default true. Kept in the page and closed by this, its sheet goes down under a finger; taken away, it goes at once. */
  open?: boolean;
  onClose?(): void;
  /** What it stands under. Default the ReadinessBadge of the same store. */
  anchor?: Anchor;
  /** Its name and its title. Default messages.feedback.whatItNeeds. */
  label?: string;
};

const ITEM = '.pu-readylist__item';
const ROW = '.pu-readylist__row';
/** The need whose row an element stands in, or null. */
const needAt = (el: Element | null | undefined): string | null => el?.closest<HTMLElement>(ITEM)?.dataset.id ?? null;
const unknown = (key: string): ReadinessKind => ({ name: key, plural: key });

export function ReadinessList(props: ReadinessListProps): JSX.Element {
  const { store, kinds, open = true, onClose, anchor, label } = props;
  const words = useFeedbackWords();
  const root = useRef<HTMLDivElement | null>(null);
  const badge = useMemo(() => ({
    get current() {
      return badgeOf(store);
    },
  }), [store]);
  const name = label ?? words.whatItNeeds;
  useBrowserLayoutEffect(() => {
    if (open && !anchor && !badge.current) warnOnce('a ReadinessList stands under the ReadinessBadge of its store: draw one, or give the list its `anchor`.');
  }, [open, anchor, badge]);
  return h(Popover, {
    label: name,
    title: h(Title, { store, kinds, name }),
    open,
    anchor: anchor ?? badge,
    // The list itself, not its first row: a row that has the keyboard keeps the rows where they stand.
    initialFocus: root,
    onOpenChange: (next: boolean) => {
      if (!next) onClose?.();
    },
    children: h(Needs, { ...props, name, root }),
  });
}

/** What it is, and how many there are of each kind. */
function Title(props: { store: Readiness; kinds: ReadinessListProps['kinds']; name: string }): JSX.Element {
  const { store, kinds, name } = props;
  const count = new Map<string, number>(Object.keys(kinds).map((kind) => [kind, 0]));
  for (const need of useReadiness(store).needs) count.set(need.kind, (count.get(need.kind) ?? 0) + 1);
  const said = Array.from(count, ([key, n]) => {
    const kind = kinds[key] ?? unknown(key);
    return n ? `${n} ${n === 1 ? kind.name : kind.plural}` : '';
  });
  return h('span', { className: 'pu-readylist__title' }, h('span', { className: 'pu-readylist__name' }, name), h('span', { className: 'pu-readylist__kinds' }, said.filter(Boolean).join(' · ')));
}

/** What a row asks of the list: the same functions for as long as the list is there. */
type Acts = { pick(id: string): void; retry(id: string): void; replace(id: string): void };

function Needs(props: ReadinessListProps & { name: string; root: RefObject<HTMLDivElement | null> }): JSX.Element {
  const { store, kinds, part, picture, name, root } = props;
  const words = useFeedbackWords();
  const now = useReadiness(store);
  const id = useId();
  const latest = useRef(props);
  latest.current = props;
  const [only, setOnly] = useState(false);
  const [inHand, setInHand] = useState<string | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const foot = useRef<HTMLDivElement | null>(null);
  const rowOf = (need: string): HTMLElement | null => Array.from(root.current?.querySelectorAll<HTMLElement>(ROW) ?? []).find((row) => needAt(row) === need) ?? null;
  const hand = useHandOver({ rowAt: needAt, rowOf: (need) => rowOf(need)?.closest<HTMLElement>(ITEM) ?? null, onGone: redraw });

  const narrow = only && part ? new Set(part.ids) : null;
  const listed = narrow ? now.needs.filter((need) => narrow.has(need.id)) : now.needs;
  // The row the keyboard is on, or whose button it is on: read before the drawing changes the page.
  const active = root.current?.ownerDocument.activeElement ?? null;
  const on = root.current?.contains(active) ? needAt(active) : null;
  const stood = useRef<NeedGroup[] | undefined>(undefined);
  const groups = groupNeeds(listed, kinds, hand.over || on !== null ? stood.current : undefined);
  stood.current = groups;
  const order = groups.flatMap((group) => group.needs.map((need) => need.id));
  const orderNow = useRef(order);
  orderNow.current = order;
  const stop = inHand !== null && order.includes(inHand) ? inHand : order[0];

  const focusRow = (need: string): void => {
    const row = rowOf(need);
    if (!row) return;
    row.focus({ preventScroll: true });
    const box = scrollerRound(row);
    showRow(box, row);
    // In its sheet the foot stands over the rows: what has the keyboard is brought clear of it.
    const under = row.getBoundingClientRect().bottom - foot.current!.getBoundingClientRect().top;
    if (box && under > 0) box.scrollTop += under;
  };

  // Where the keyboard is, or was as its row left: the row itself while it is there (its button has gone), else the one in
  // its place, the next that is still there or the last before it, else the list.
  const keyboard = useRef<{ id: string; order: readonly string[] } | null>(null);
  const inPlace = (): HTMLElement | null => {
    const was = keyboard.current;
    if (!was) return root.current;
    const stays = (need: string): boolean => orderNow.current.includes(need);
    const at = was.order.indexOf(was.id);
    const next = was.order.slice(at).find(stays) ?? was.order.slice(0, at).findLast(stays);
    return (next === undefined ? null : rowOf(next)) ?? root.current;
  };
  useBrowserLayoutEffect(() => {
    if (on !== null) keyboard.current = { id: on, order };
    else if (keyboard.current && order.includes(keyboard.current.id)) keyboard.current = { ...keyboard.current, order };
  });
  const before = useRef(order);
  useBrowserLayoutEffect(() => {
    if (on !== null && !active!.isConnected) {
      keyboard.current = { id: on, order: before.current };
      inPlace()?.focus({ preventScroll: true });
    }
    before.current = order;
  });
  useBrowserLayoutEffect(() => {
    const el = root.current!;
    inItsPlace.set(el, () => inPlace());
  }, []);
  // The bars that have come with this drawing are filled as they are drawn, the rest once a frame.
  useBrowserLayoutEffect(() => store.paint(root.current!), [store, now]);

  const acts = useMemo<Acts>(() => {
    const act = (which: 'onPick' | 'onRetry' | 'onReplace') => (need: string) => {
      latest.current[which]?.(need);
      // What it told the store is drawn at once, not at the store's next word.
      redraw();
    };
    return { pick: act('onPick'), retry: act('onRetry'), replace: act('onReplace') };
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const all = orderNow.current;
    const need = needAt(event.target as Element);
    // From the list itself, before any row has had the keyboard: ↓ to the first, ↑ to the last. The choice over the rows
    // and a row's menu take their keys themselves.
    const at = need === null ? (event.key === 'ArrowUp' ? all.length : -1) : all.indexOf(need);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    // At an end it stays where it is, and the page behind does not scroll instead.
    const next = to === undefined ? undefined : all[Math.min(all.length - 1, Math.max(0, to))];
    if (next === undefined) return;
    event.preventDefault();
    focusRow(next);
  };

  return h(
    'div',
    {
      ref: root,
      className: 'pu-readylist',
      tabIndex: -1,
      role: 'group',
      'aria-label': name,
      onKeyDown,
      onFocus: (event: { target: Element }) => {
        const need = needAt(event.target);
        if (need !== null) setInHand(need);
      },
      // The keyboard has left the rows: they are put in order again.
      onBlur: (event: { relatedTarget: Element | null }) => {
        if (needAt(event.relatedTarget) === null) redraw();
      },
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => neverTheBrowsers(event, true),
    },
    part
      ? h('div', { className: 'pu-readylist__part' }, h(Segmented<'all' | 'part'>, { label: name, options: [{ value: 'all', label: words.everything }, { value: 'part', label: part.label }], value: only ? 'part' : 'all', onCommit: ({ value }) => setOnly(value === 'part'), wide: true }))
      : null,
    h(
      'div',
      { className: 'pu-readylist__rows', ...hand.handlers },
      groups.map((group, i) => {
        const kind = kinds[group.kind] ?? unknown(group.kind);
        // By its place, since a kind's key may be written with spaces.
        const head = `${id}-${i}`;
        return h(
          'div',
          { key: group.kind, role: 'group', 'aria-labelledby': head },
          h('div', { className: 'pu-readylist__head' }, h('span', { id: head }, kind.plural), h('span', { className: 'pu-readylist__count' }, words.ofTotal(hereOf(group.needs), group.needs.length))),
          h(
            'div',
            { role: 'list', 'aria-labelledby': head },
            group.needs.map((need) => h(Row, { key: need.id, need, kind, picture, inHand: need.id === stop, offline: now.offline, words, acts, picks: props.onPick !== undefined, retries: props.onRetry !== undefined, replaces: props.onReplace !== undefined })),
          ),
        );
      }),
    ),
    h('div', { ref: foot, className: 'pu-readylist__foot' }, footOf(listed, narrow ? null : now.left, now.offline, words)),
  );
}

type RowProps = {
  need: Need;
  kind: ReadinessKind;
  picture: ReadinessListProps['picture'];
  inHand: boolean;
  offline: boolean;
  words: FeedbackMessages;
  acts: Acts;
  picks: boolean;
  retries: boolean;
  replaces: boolean;
};

/** How it goes with one need, in words. */
function stateOf(need: Need, offline: boolean, words: FeedbackMessages): string {
  if (need.state === 'failed') return words.couldNotLoad;
  if (need.state === 'preparing') return words.preparing;
  if (need.state === 'ready') return need.cached ? words.here : need.took === undefined ? words.ready : words.took(need.took);
  return offline ? words.offline : need.state === 'loading' ? words.loading : words.waiting;
}

/** What has come of a need is not the row's to draw: the store fills its bar. */
const sameNeed = (a: Need, b: Need): boolean => a === b || (['name', 'state', 'bytes', 'took', 'cached', 'usedIn', 'reason'] as const).every((field) => a[field] === b[field]);
const sameRow = (a: RowProps, b: RowProps): boolean =>
  sameNeed(a.need, b.need) && a.kind.icon === b.kind.icon && a.kind.leftOut === b.kind.leftOut && a.kind.hue === b.kind.hue && (['picture', 'inHand', 'offline', 'words', 'acts', 'picks', 'retries', 'replaces'] as const).every((field) => a[field] === b[field]);

/** One row. One that could not load is a part of its own, since it alone has a menu and something under it. */
const Row = memo(function Row(props: RowProps): JSX.Element {
  return props.need.state === 'failed' ? h(FailedRow, props) : h('div', { className: 'pu-readylist__item', role: 'listitem', 'data-id': props.need.id }, h(Line, props));
}, sameRow);

type LineProps = RowProps & {
  /** What says more of it, by its id. */
  about?: string;
  onKeyDown?(event: ReactKeyboardEvent<HTMLElement>): void;
  ref?: RefObject<HTMLDivElement | null>;
};

/** What a row says of its need, and the press on it. */
function Line(props: LineProps): JSX.Element {
  const { need, kind, picture, inHand, offline, words, acts, picks } = props;
  const state = stateOf(need, offline, words);
  const preparing = need.state === 'preparing';
  const size = need.bytes ? words.sizeOf(need.bytes, need.bytes) : '';
  const pick = (): void => acts.pick(need.id);
  return h(
    'div',
    {
      ref: props.ref,
      className: 'pu-readylist__row',
      role: picks ? 'button' : 'group',
      tabIndex: inHand ? 0 : -1,
      'aria-label': [need.name, need.usedIn, size, state].filter(Boolean).join(', '),
      'aria-describedby': props.about,
      'data-picks': picks || undefined,
      onClick: pick,
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        props.onKeyDown?.(event);
        // Its own keys, and not the application's as well, which may play and stop by Space. A row that is only read has none.
        if (!picks || (event.key !== 'Enter' && event.key !== ' ')) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) pick();
      },
    },
    h('span', { className: 'pu-readylist__picture', 'data-pu-kind-hue': kind.hue }, picture?.(need) ?? drawIcon(kind.icon)),
    h('span', { className: 'pu-readylist__what' }, h('bdi', { className: 'pu-readylist__called' }, need.name), need.usedIn ? h('span', { className: 'pu-readylist__used' }, need.usedIn) : null),
    h('span', { className: 'pu-readylist__size' }, size),
    h(
      'span',
      { className: 'pu-readylist__state', 'data-state': need.state },
      preparing || (need.state === 'loading' && !offline) ? h('span', { className: 'pu-readylist__bar', 'data-need': need.id, 'data-whole': preparing || undefined }) : null,
      state,
    ),
  );
}

/** A row that could not load: its menu, and under it why, what that means, and what can be done. */
function FailedRow(props: RowProps): JSX.Element {
  const { need, inHand, words, acts, retries, replaces } = props;
  const about = useId();
  const row = useRef<HTMLDivElement | null>(null);
  const reason = need.reason ?? words.noReason;
  const lines: MenuEntry[] = [];
  if (retries) lines.push({ id: 'retry', label: words.tryAgain, onSelect: () => acts.retry(need.id) });
  if (replaces) lines.push({ id: 'replace', label: words.replace, onSelect: () => acts.replace(need.id) });
  if (lines.length) lines.push({ type: 'separator' });
  lines.push({ id: 'copy', label: words.copyReason, onSelect: () => copyText(`${need.name}: ${reason}`, row.current?.ownerDocument) });
  const menu = useOwnMenu(row, lines, 'need', { name: need.name });
  const { onKeyDown, ...hold } = menu.handlers;
  const button = (tone: 'quiet' | 'plain', word: string, act: (id: string) => void) =>
    h(Button, {
      tone,
      tabIndex: inHand ? 0 : -1,
      'aria-label': `${word}: ${need.name}`,
      onKeyDownCapture: pressOnce,
      onClick: (event) => {
        // It goes as the thing loads again, and the second press of a double one is not for what comes under it.
        guardSecondPress(event.nativeEvent);
        act(need.id);
      },
      children: word,
    });
  return h(
    'div',
    { className: 'pu-readylist__item', role: 'listitem', 'data-id': need.id, ...menu.attributes, ...hold },
    h(Line, { ...props, about, onKeyDown, ref: row }),
    h(
      'div',
      { className: 'pu-readylist__why' },
      h('span', { id: about, className: 'pu-readylist__reason' }, `${sentence(reason)} ${props.kind.leftOut ?? words.leftOut}`),
      retries || replaces ? h('span', { className: 'pu-readylist__acts' }, retries ? button('quiet', words.tryAgain, acts.retry) : null, replaces ? button('plain', words.replace, acts.replace) : null) : null,
    ),
    menu.menu,
  );
}
