'use client';
// Who is here: a disc for each, and the list of all of them with what they are at. The people are given; how the page knows of
// them is its own affair.
//
// At a desk where somebody can be picked the discs stand apart, each a button. Where nobody can, and under a finger, they lie one
// over the other and are one button, which opens the list.
//
// Under a hand nobody moves. While a pointer is on them, or the keyboard, and while the list is open, who has gone stays, dim, and
// who comes waits. Then each is seen on its way: those who stay by a transform, who comes and who has gone by fading.
import { createElement as h, useEffect, useRef, useState, type JSX, type ReactNode, type Ref, type RefObject } from 'react';
import { afterDrawing } from './after-drawing.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { Glyph } from './glyphs.ts';
import { JustBefore } from './just-before.ts';
import { durationOf, pictureOf, type Picture } from './leaving.ts';
import { cx, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { personColours, type Person } from './people.ts';
import { PersonDisc } from './person-disc.ts';
import { Popover } from './popover.ts';
import { usePresenceMessages } from './presence-messages.ts';
import { byKeyboard, Tooltip } from './tooltip.ts';
import { useLatest } from './use-pointer-drag.ts';

export type PresenceProps = {
  /** In the order they are to stand in: mostly the order they came in. Nobody: nothing is drawn. */
  people: readonly Person[];
  /** Whoever looks at this page, by their id: said so after the name, never picked and never announced. */
  you?: string;
  /** How many discs at the most, the one that counts the rest among them. Default 5. */
  most?: number;
  /** Somebody was picked, by their disc or in the list: go to where they are, or follow them. */
  onPick?(id: string): void;
  /** Whom this page follows: a ring round their disc. */
  following?: string | null;
  /** What they are called together. Default "Here now". */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** How long a coming or a going is waited with, so that several are said together, and one who is back is not said at all. */
const SAID_AFTER = 1000;
/** What a disc comes from, and goes to. */
const SMALL = 'scale(0.6)';

/** Says who has come and who has gone; of those who are here at first, nothing. */
function useSaid(people: readonly Person[], you: string | undefined, root: RefObject<HTMLElement | null>): void {
  const words = usePresenceMessages();
  const latest = useLatest({ people, words });
  const before = useRef<ReadonlyMap<string, string> | null>(null);
  const others = people.filter(({ id }) => id !== you).map(({ id }) => id).sort().join('\n');
  useEffect(() => {
    const now = (): Map<string, string> => new Map(latest.current.people.flatMap(({ id, name }) => (id === you ? [] : [[id, name]])));
    if (!before.current) {
      before.current = now();
      return;
    }
    const timer = setTimeout(() => {
      const [was, is] = [before.current!, now()];
      before.current = is;
      const { came, left } = latest.current.words;
      const names = (some: ReadonlyMap<string, string>, not: ReadonlyMap<string, string>): string[] => [...some].filter(([id]) => !not.has(id)).map(([, name]) => name);
      const [come, gone] = [names(is, was), names(was, is)];
      announce([come.length ? came(come) : '', gone.length ? left(gone) : ''].filter(Boolean).join(' '), root.current?.ownerDocument);
    }, SAID_AFTER);
    return () => clearTimeout(timer);
  }, [others, you, latest, root]);
}

/** Whether a hand is on them: a pointer, or the keyboard led there by its keys. (A press leaves it on what was pressed, long after.)
 *  Heard from the page: the list they open is no part of them there, and React would tell of it as if it were. */
function useHeld(host: HTMLElement | null): boolean {
  const [by, setBy] = useState({ pointer: false, keys: false });
  useBrowserLayoutEffect(() => {
    if (!host) return undefined;
    const heard: Record<string, (event: Event) => Partial<typeof by>> = {
      pointerenter: () => ({ pointer: true }),
      pointerleave: () => ({ pointer: false }),
      focusin: ({ target }) => ({ keys: byKeyboard(target as Element) }),
      focusout: (event) => (host.contains((event as FocusEvent).relatedTarget as Node | null) ? {} : { keys: false }),
    };
    const hear = (event: Event): void => setBy((now) => ({ ...now, ...heard[event.type]!(event) }));
    for (const name of Object.keys(heard)) host.addEventListener(name, hear);
    return () => {
      for (const name of Object.keys(heard)) host.removeEventListener(name, hear);
      setBy({ pointer: false, keys: false });
    };
  }, [host]);
  return by.pointer || by.keys;
}

/** Each disc on its way from where it stood, one that is new and one that has gone fading. Drawn in the row itself. */
function useWays(row: RefObject<HTMLElement | null>, shown: string): ReactNode {
  const stood = useRef<Map<string, { left: number; picture: Picture; width: number }> | null>(null);
  const runs = useRef<Animation[]>([]);
  const discs = (): HTMLElement[] => Array.from(row.current?.querySelectorAll<HTMLElement>('[data-pu-one]') ?? []).filter((one) => !one.closest('[data-pu-leaving]'));
  const nameOf = (one: HTMLElement): string => one.dataset.puOne ?? '';
  const look = (): void => {
    const el = row.current;
    if (!el || el.ownerDocument.hidden || typeof el.animate !== 'function' || !(durationOf(el, '--pu-duration-open') > 0)) return;
    stood.current = new Map(discs().map((one) => [nameOf(one), { left: one.getBoundingClientRect().left, picture: pictureOf(one), width: one.offsetWidth }]));
  };
  useBrowserLayoutEffect(() => {
    const was = stood.current;
    const el = row.current;
    stood.current = null;
    if (!was || !el) return;
    for (const run of runs.current) run.cancel();
    afterDrawing(runs, () => {
      const [open, fast, close] = ['--pu-duration-open', '--pu-duration-fast', '--pu-duration-close'].map((token) => durationOf(el, token)) as [number, number, number];
      const easing = el.ownerDocument.defaultView!.getComputedStyle(el).getPropertyValue('--pu-ease-out').trim() || 'ease-out';
      const left = el.getBoundingClientRect().left;
      const now = discs().map((one) => ({ one, from: was.get(nameOf(one))?.left, to: one.getBoundingClientRect().left }));
      const here = new Set(now.map(({ one }) => nameOf(one)));
      return () => {
        runs.current = now.flatMap(({ one, from, to }) => {
          if (from === undefined) return [one.animate([{ opacity: 0, transform: SMALL }, {}], { duration: fast, easing })];
          return Math.abs(from - to) < 0.5 ? [] : [one.animate([{ transform: `translateX(${from - to}px)` }, { transform: 'none' }], { duration: open, easing })];
        });
        for (const [name, { left: from, picture, width }] of was) {
          if (here.has(name)) continue;
          const { copy } = picture;
          Object.assign(copy.style, { position: 'absolute', insetInline: 'auto', left: `${from - left}px`, width: `${width}px`, margin: '0' });
          el.appendChild(copy);
          picture.shown();
          const run = copy.animate([{}, { opacity: 0, transform: SMALL }], { duration: close, easing: 'ease' });
          const end = (): void => copy.remove();
          run.onfinish = end;
          run.oncancel = end;
        }
      };
    });
  }, [row, shown]);
  return h(JustBefore, { of: shown, tell: look });
}

export function Presence(props: PresenceProps): JSX.Element | null {
  const { people, you, most = 5, onPick, following } = props;
  const words = usePresenceMessages();
  const root = useRef<HTMLDivElement | null>(null);
  // (There only while somebody is, so what density it stands in is asked as it comes.)
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => host);
  const [open, setOpen] = useState(false);
  const held = useHeld(host);
  useSaid(people, you, root);

  // ------------------------------------------------------------------------------------------------- who is drawn
  const stood = useRef(people);
  const still = held || open;
  useBrowserLayoutEffect(() => {
    if (!still) stood.current = people;
  });
  const now = new Map(people.map((one) => [one.id, one]));
  const row: readonly Person[] = still ? stood.current : people;
  const isGone = (id: string): boolean => !now.has(id);
  /** As they are now; one who has gone, as they were. */
  const asNow = (one: Person): Person => now.get(one.id) ?? { ...one, away: true };
  const there = new Set(row.map(({ id }) => id));
  const all = [...row, ...people.filter(({ id }) => !there.has(id))].map(asNow);
  const colours = personColours(all);
  const discs = row.slice(0, row.length > Math.max(1, most) ? Math.max(1, most) - 1 : row.length).map(asNow);
  const rest = row.length - discs.length;
  const ways = useWays(root, `${discs.map(({ id }) => id).join('\n')}\n\n${rest > 0}`);

  if (!all.length) return null;
  const apart = Boolean(onPick) && !touch;
  /** Who is a button. One who has gone keeps theirs, with the keyboard on it, and nothing comes of a press. */
  const isPick = (id: string): boolean => Boolean(onPick) && id !== you;
  const pressing = (id: string): Record<string, unknown> => ({ type: 'button', ...pressKeys, 'aria-pressed': following === undefined ? undefined : following === id, 'aria-disabled': isGone(id) || undefined });
  const nameOf = ({ id, name }: Person): string => (id === you ? words.you(name) : name);
  const isAt = (one: Person): string | undefined => (isGone(one.id) ? words.gone : one.doing || (one.away ? words.away : undefined));
  const said = (one: Person): string => [nameOf(one), isAt(one), following === one.id ? words.followed : undefined].filter(Boolean).join(', ');
  const count = words.hereNow(people.length);
  const name = props.label ? `${props.label}, ${count}` : count;

  const disc = (person: Person, under = false): ReactNode => h(PersonDisc, { person, colour: colours.get(person.id), under });
  const one = (person: Person): ReactNode => {
    const { id } = person;
    const own = { key: id, className: 'pu-presence__one', 'data-pu-one': id, 'data-followed': following === id || undefined };
    if (!apart) return h('span', own, disc(person, row.length > 1));
    const control = isPick(id)
      ? h('button', { ...pressing(id), ...own, 'aria-label': said(person), onClick: () => (isGone(id) ? undefined : onPick?.(id)) }, disc(person))
      : h('span', { ...own, role: 'img', 'aria-label': said(person) }, disc(person));
    const more = isAt(person);
    return h(Tooltip, { key: id, label: nameOf(person), kind: 'label', ...(more ? { more } : {}), side: 'bottom', children: control });
  };
  const counted = rest > 0 ? h('span', { key: '+', className: 'pu-presence__rest', 'data-pu-one': '+', 'data-pu-round': '', 'aria-hidden': true }, h('bdi', null, words.more(rest))) : null;

  const list = h(
    'ul',
    { className: 'pu-presence__list', role: 'list' },
    all.map((person) => {
      const { id } = person;
      const inside = [
        h('span', { key: 'disc', className: 'pu-presence__one', 'data-followed': following === id || undefined }, disc(person)),
        h('span', { key: 'words', className: 'pu-presence__words' }, h('span', { className: 'pu-presence__name', dir: 'auto' }, nameOf(person)), isAt(person) ? h('span', { className: 'pu-presence__doing', dir: 'auto' }, isAt(person)) : null),
        following === id ? h('span', { key: 'tick', className: 'pu-presence__tick' }, h(Glyph, { name: 'check' })) : null,
      ];
      const press = (): void => {
        if (isGone(id)) return;
        setOpen(false);
        onPick?.(id);
      };
      return h(
        'li',
        { key: id },
        isPick(id)
          ? h('button', { ...pressing(id), className: 'pu-presence__line', 'data-gone': isGone(id) || undefined, onClick: press }, inside)
          : h('div', { className: 'pu-presence__line', 'data-gone': isGone(id) || undefined }, inside),
      );
    }),
  );
  const opens = (trigger: JSX.Element): ReactNode => h(Popover, { key: 'list', label: props.label ?? words.here, open, onOpenChange: (next: boolean) => setOpen(next), trigger, align: 'end', width: 'content', children: list });

  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, setHost, props.ref),
      className: cx('pu-presence', props.className),
      role: apart ? 'group' : undefined,
      'aria-label': apart ? name : undefined,
      'data-apart': apart || undefined,
    },
    apart
      ? [discs.map(one), counted ? opens(h('button', { type: 'button', ...pressKeys, className: 'pu-presence__more', 'aria-label': words.others(rest) }, counted)) : null]
      : opens(h('button', { type: 'button', ...pressKeys, className: 'pu-presence__all', 'aria-label': name }, discs.map(one), counted)),
    ways,
  );
}
