'use client';
// Chips: several choices as small pills that wrap, or one row that scrolls sideways. One may be chosen (a radio group:
// the arrows move focus and the choice together) or several (a group of toggle buttons: the arrows move focus alone,
// Space turns the chip in hand). A chip's word stands in its middle at the same weight chosen or not, and its count
// hangs off its top end out of the flow, so nothing about a chip moves.
//
// The counts may stand in line instead, after the word (`counts="inline"`), and be written another way (`writeCount`).
//
// The value contract: a press is one commit. With one choice a press of an arrow, its repeats while it is held, or
// arrows held together, are one gesture (key-steps.ts): each step an input, one commit at the last release, Esc its
// cancel. A press that changes nothing commits nothing.
import {
  createContext,
  createElement as h,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import type { IconComponent } from '../icons/icon.ts';
import { keepPressKeys } from './button.ts';
import { neverTheBrowsers, useChoice, useStanding } from './choice.ts';
import { isRtl, watchSize } from './float.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import type { KindHue } from './layer-tree-model.ts';
import { useListsMessages } from './lists-messages.ts';
import { partMenu, placeOf, type MenuPlace } from './part-menu.ts';
import { cx, drawIcon, joinRefs, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import { overflows, showWhole, useReveal, useSideScroll } from './side-scroll.ts';
import { Tooltip } from './tooltip.ts';
import type { Commit } from './types.ts';
import { useLongPress } from './use-long-press.ts';
import type { Controlled } from './value.ts';

export type ChipOption<T extends string = string> = {
  value: T;
  /** Words, or nothing when the icon says it (then give `name`). */
  label?: ReactNode;
  icon?: IconComponent | ReactElement;
  /** Its name when the label is not words. */
  name?: string;
  /** The heading it stands under, in words: written, quiet, before the first of those that share it (among chips that wrap,
   *  over them), and heard with each of them. Give them one after another. */
  under?: string;
  /** Hung off the word's top end: how many it stands for. */
  count?: number;
  /** A kind's hue: the chosen chip tinted in it. */
  hue?: KindHue;
  /** With `multiple`: some of the things chosen have it and some do not. Leave it out of the value; a press adds it. */
  mixed?: boolean;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type ChipsBaseProps<T extends string = string> = {
  /** Names the group for readers and is the commit's label: "Kinds". Not shown. In a ValueRow.Custom the row's name is
   *  what a reader hears. */
  label: string;
  /** Up to about eight: a Select suits more. */
  options: readonly ChipOption<T>[];
  /** One row that scrolls sideways instead of wrapping. */
  scroll?: boolean;
  /** Where the counts stand: hung off the top end of the word, out of its line, so the word is in the middle of its chip
   *  (the default); or in line after the word, where they have more figures than a corner holds. */
  counts?: 'corner' | 'inline';
  /** How a count is written: "2,839", "133k". Default: its figures alone. A reader hears the number itself. */
  writeCount?(count: number): string;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** Options still coming: drawn as that many still wells. */
  loading?: number;
  /** Adds hidden inputs to a form, one for each chosen value. */
  name?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

export type ChipsProps<T extends string = string> = ChipsBaseProps<T> &
  (
    | ({
        multiple?: false;
        /** A press on the chosen chip clears the choice. */
        clearable?: boolean;
        /** The chip the arrows have reached while one is held; the commit comes at its release. */
        onInput?(value: T | null, gesture: string): void;
        onCommit(commit: Commit<T | null>): void;
        /** Esc during arrows still held, or the part going away under them: put back `from`. */
        onCancel?(from: T | null, gesture: string): void;
      } & Controlled<T | null>)
    | ({ multiple: true; onCommit(commit: Commit<readonly T[]>): void } & Controlled<readonly T[]>)
  );

/** What the value is, whichever form: one or none, or several. */
type Any<T> = T | null | readonly T[];

/** Past this many a Select or a find suits. */
const MOST = 8;
/** Said by a part that draws the chips with a find beside them (the library browser's strip): as many as there are. Not
 *  part of the package's API. */
export const FindBeside = createContext(false);

const isOff = (o: ChipOption): boolean => o.disabled !== undefined && o.disabled !== false;
/** How a reader names a chip: its words, or its `name`. */
const nameOf = (o: ChipOption): string | undefined => o.name ?? (typeof o.label === 'string' ? o.label : undefined);

/** On Windows and Linux a wheel turned up or down moves a row that scrolls sideways, until its end; on a Mac a
 *  trackpad goes sideways itself. ⇧ turns it on every system. */
function wheelTurns(event: WheelEvent, box: HTMLElement): 'within' | false {
  if (event.ctrlKey || event.metaKey) return false;
  const os = box.ownerDocument.documentElement.getAttribute('data-os');
  return event.shiftKey || os === 'windows' || os === 'linux' ? 'within' : false;
}

export function Chips<T extends string = string>(props: ChipsProps<T>): JSX.Element {
  const { label, options, scroll = false, loading = 0 } = props;
  const many = props.multiple === true;
  const words = useListsMessages();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const chips = useRef(new Map<T, HTMLElement>()).current;
  // The value in force and its one way out, and how it stands: alone, or as the control of a row (choice.ts).
  const { value: given, hold, commit, apply } = useChoice<Any<T>>(props as unknown as Controlled<Any<T>> & { label: string; onCommit(commit: Commit<Any<T>>): void }, root);
  const { off, reason, native, named, describedBy } = useStanding(label, props.disabled, root);
  const latest = useRef({ props, given, hold });
  latest.current = { props, given, hold };

  // Where arrows still held have got to: drawn chosen, committed at their release.
  const [stepAt, setStepAt] = useState<{ value: T | null } | null>(null);
  const reached = useRef<{ value: T | null; began: T | null }>({ value: null, began: null });
  const steps = useMemo(
    () =>
      keySteps<Any<T>>(() => {
        const one = latest.current.props as Extract<ChipsProps<T>, { clearable?: boolean }>;
        return {
          input: (to, gesture) => {
            const value = to as T | null;
            reached.current.value = value;
            setStepAt({ value });
            if (value !== null) chips.get(value)?.focus();
            one.onInput?.(value, gesture);
          },
          commit: (c) => {
            setStepAt(null);
            return apply(c);
          },
          cancel: (from, gesture) => {
            setStepAt(null);
            const back = reached.current.began;
            if (back !== null) chips.get(back)?.focus();
            one.onCancel?.(from as T | null, gesture);
          },
          label: () => latest.current.props.label,
          hold: latest.current.hold,
        };
      }),
    [],
  );
  // Going away, or turned off, with an arrow still held: what it reached is taken back.
  useEffect(() => () => void steps.cancel(), []);
  useEffect(() => {
    if (off || loading > 0 || many) steps.cancel();
  }, [off, loading > 0, many]);

  const found = useContext(FindBeside);
  try {
    if (process.env.NODE_ENV !== 'production' && options.length > MOST && !found) warnOnce(`Chips "${label}" has ${options.length} options; more than about ${MOST} are slow to read: use a Select or a find.`);
  } catch {
    // A page with no bundler has no `process`: not developing.
  }

  const isOn = (value: T): boolean => (many ? (given as readonly T[]).includes(value) : (stepAt ? stepAt.value : given) === value);
  const press = (option: ChipOption<T>): void => {
    // Arrows still held end as their own commit, and this begins where they got to.
    const from = steps.live() ? reached.current.value : latest.current.given;
    steps.settle();
    let value: Any<T>;
    if (many) {
      const list = from as readonly T[];
      value = list.includes(option.value) ? list.filter((v) => v !== option.value) : [...list, option.value];
    } else if (from !== option.value) value = option.value;
    else if ((props as { clearable?: boolean }).clearable) value = null;
    else return;
    commit(value, from, nextGesture('set'));
  };

  // ------------------------------------------------------------------------------------------------ the keys
  /** Whether the arrows may land on a chip: not one that is off, but among several one that says why (they only move
   *  focus there), so its reason can be heard. */
  const lands = (o: ChipOption<T> | undefined): boolean => o !== undefined && (!isOff(o) || (many && typeof o.disabled === 'string'));
  /** Where a key goes from the chip at `index`; undefined when it goes nowhere. A held arrow stops at the ends. */
  const target = (key: string, index: number, held: boolean): number | undefined => {
    const all = latest.current.props.options;
    const last = all.length - 1;
    const walk = (from: number, by: 1 | -1, wrap: boolean): number | undefined => {
      for (let at = from + by, n = last + 1; n > 0; n -= 1, at += by) {
        if (at < 0 || at > last) {
          if (!wrap) return undefined;
          at = at < 0 ? last : 0;
        }
        if (at !== index && lands(all[at])) return at;
      }
      return undefined;
    };
    const ends = key === 'Home' ? all.findIndex(lands) : key === 'End' ? all.findLastIndex(lands) : -1;
    if (ends >= 0) return ends;
    if (key === 'ArrowLeft' || key === 'ArrowRight') return walk(index, (key === 'ArrowRight') !== isRtl(root.current) ? 1 : -1, !held);
    const down = key === 'ArrowDown';
    // Across the rows the chips have wrapped onto: the chip of the next row that stands nearest under (or over) this
    // one. On one row, as → and ←.
    const at = all.map((o) => chips.get(o.value)?.getBoundingClientRect());
    const here = at[index];
    const middle = (r: DOMRect | undefined): number => (r ? r.top + r.height / 2 : 0);
    const apart = (r: DOMRect | undefined): boolean => Math.abs(middle(r) - middle(here)) > (here?.height ?? 0) / 2;
    if (!here || !at.some(apart)) return walk(index, down ? 1 : -1, !held);
    let best: number | undefined;
    let score = Infinity;
    at.forEach((r, i) => {
      if (!r || !lands(all[i]) || !apart(r) || middle(r) > middle(here) !== down) return;
      const aside = Math.abs(r.left + r.width / 2 - (here.left + here.width / 2));
      // The nearest row first, then the nearest in it.
      const far = Math.round(Math.abs(middle(r) - middle(here))) * 1e5 + aside;
      if (far < score) [best, score] = [i, far];
    });
    return best;
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    steps.heed(event);
    const { key } = event;
    if (key === 'Escape') {
      if (!steps.cancel()) return;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // ↵ and Space press the chip and go no further. Held, ↵ would press it again and again: one press, one commit.
    keepPressKeys(event);
    if (key === 'Enter' && event.repeat) event.preventDefault();
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || !/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(key)) return;
    const at = options.findIndex((o) => chips.get(o.value) === event.target);
    if (at < 0) return;
    event.preventDefault();
    if (off) return;
    const to = target(key, at, event.repeat);
    if (many || key === 'Home' || key === 'End') {
      const option = to === undefined ? undefined : options[to];
      if (!option) return;
      if (!many && !isOn(option.value)) {
        const from = steps.live() ? reached.current.value : given;
        steps.settle();
        if (from !== option.value) commit(option.value, from, nextGesture('key'));
      }
      chips.get(option.value)?.focus();
      return;
    }
    // A fresh press that goes nowhere is no gesture at all.
    const going = steps.live();
    if (!going) {
      if (to === undefined) return;
      reached.current = { value: null, began: options[at]!.value };
    }
    const from = (now: Any<T>): number => (going ? options.findIndex((o) => o.value === now) : at);
    steps.step(
      key,
      given,
      (now) => {
        const next = target(key, from(now), event.repeat);
        return next === undefined ? now : options[next]!.value;
      },
      event.repeat,
    );
  };

  // -------------------------------------------------------------------------------------- the row that scrolls
  useBrowserLayoutEffect(() => {
    const box = root.current;
    if (!box || !scroll) return;
    const over = (): void => void box.toggleAttribute('data-over', overflows(box));
    over();
    const stop = watchSize([box], over);
    return () => {
      stop();
      box.removeAttribute('data-over');
    };
  }, [scroll, options, loading]);
  useSideScroll(root, (event, box) => (scroll ? wheelTurns(event, box) : false), [scroll, options, loading]);

  // The one chosen is in view, always: as the row is first drawn, when another is chosen by whatever means, when the
  // chips are others, and when the row or that chip changes size (a panel made narrower, a font that has come).
  const chosenChip = scroll && !many && loading === 0 ? (given as T | null) : null;
  const which = chosenChip === null ? null : [chosenChip, ...options.map((o) => o.value)].join('\n');
  useBrowserLayoutEffect(() => {
    const box = root.current;
    const chip = chosenChip === null ? undefined : chips.get(chosenChip);
    if (!box || !chip) return;
    const show = (): void => showWhole(box, chip, '--pu-chips-fade');
    show();
    return watchSize([box, chip], show);
  }, [which]);

  // Focus brings a chip in when the keyboard gave it; a press, once its click has landed on the chip.
  const shown = useReveal(root, '--pu-chips-fade');

  // The one tab stop: while the keyboard is in the group, the chip it is on; else the chosen chip, or the first.
  const [inHand, setInHand] = useState<T | null>(null);
  const open = (o: ChipOption<T> | undefined): boolean => o !== undefined && !isOff(o);
  const stop =
    options.find((o) => o.value === inHand && lands(o)) ??
    options.find((o) => isOn(o.value) && open(o)) ??
    options.find(open) ??
    options.find((o) => typeof o.disabled === 'string');

  const drawn: ReactNode =
    loading > 0
      ? Array.from({ length: loading }, (_, i) => h('span', { key: i, className: 'pu-chips__coming pu-skeleton', 'data-width': i % 3, 'aria-hidden': true }))
      : options.flatMap((option, i) => [
          (option.under ?? '') === (options[i - 1]?.under ?? '') ? null : h('span', { key: `under ${option.value}`, className: 'pu-chips__under', 'aria-hidden': true }, option.under),
          h(Chip, {
            key: option.value,
            id: `${id}-${option.value}`,
            option,
            count: option.count === undefined ? undefined : (props.writeCount?.(option.count) ?? String(option.count)),
            inline: props.counts === 'inline',
            many,
            on: isOn(option.value),
            some: many && Boolean(option.mixed) && !isOn(option.value),
            stop: option === stop,
            off: off || isOff(option),
            native: native || (!off && option.disabled === true),
            reason: reason ?? (typeof option.disabled === 'string' ? option.disabled : undefined),
            says: option.count !== undefined && nameOf(option) !== undefined ? words.counted(nameOf(option)!, option.count) : option.name,
            someWord: words.some,
            onPress: () => press(option),
            onFocus: (el: HTMLElement) => {
              setInHand(option.value);
              if (scroll) shown.focused(el);
            },
            ref: (el: HTMLElement | null) => void (el ? chips.set(option.value, el) : chips.delete(option.value)),
          }),
        ]);

  const chosen = many ? (given as readonly T[]) : given === null ? [] : [given as T];
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        role: many ? 'group' : 'radiogroup',
        ...named,
        'aria-describedby': describedBy(),
        'aria-disabled': off || undefined,
        'aria-busy': loading > 0 || undefined,
        className: cx('pu-chips', props.className),
        'data-scroll': scroll || undefined,
        'data-counts': props.counts === 'inline' ? 'inline' : undefined,
        'data-disabled': off || undefined,
        onPointerDownCapture: shown.press,
        onClick: (event: ReactMouseEvent) => {
          const at = (event.target as Element).closest('.pu-chips__chip');
          if (scroll && at && root.current?.contains(at)) shown.clicked(at);
        },
        // Its row's, or the surface's: a chip has no menu.
        onContextMenu: neverTheBrowsers,
        onKeyDown,
        onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => {
          steps.heed(event);
          steps.release(event.key);
          keepPressKeys(event);
        },
        onBlur: (event: { relatedTarget: EventTarget | null; currentTarget: Element }) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          steps.leave();
          setInHand(null);
        },
      },
      drawn,
    ),
    props.name === undefined ? null : chosen.map((value) => h('input', { key: value, type: 'hidden', name: props.name, value })),
  );
}

type ChipProps = {
  id: string;
  option: ChipOption;
  /** Its count as it is written, and whether that stands in line. */
  count: string | undefined;
  inline: boolean;
  many: boolean;
  on: boolean;
  some: boolean;
  stop: boolean;
  off: boolean;
  /** Off with no reason: the button's own disabled. With one it stays focusable, so the reason can be heard. */
  native: boolean;
  reason: string | undefined;
  /** Its accessible name, when its words alone are not it. */
  says: string | undefined;
  someWord: string;
  onPress(): void;
  onFocus(element: HTMLElement): void;
  ref(element: HTMLElement | null): void;
};

function Chip(props: ChipProps): JSX.Element {
  const { option, id, count, inline, many, on, some, off, reason, says } = props;
  const self = useRef<HTMLButtonElement | null>(null);
  // The chip whose word is cut (it is longer than its group), found as the pointer or the keyboard comes to it.
  const [cut, setCut] = useState(false);
  const name = nameOf(option) ?? option.value;
  // Its reason under a finger's hold: the sheet a long press opens, with the chip's one line and why it cannot act. The
  // press is kept from what is round it (a row, whose own hold opens its menu). A hold on any other chip is a press.
  const [shown, setShown] = useState<MenuPlace | null>(null);
  const { handlers: hold } = useLongPress((at) => setShown(placeOf(at)), { accept: () => reason !== undefined });
  const look = (): void => {
    const word = self.current?.querySelector<HTMLElement>('.pu-chips__word');
    setCut(Boolean(word && word.scrollWidth > word.clientWidth));
  };
  const about = [option.under, reason, some ? props.someWord : undefined].filter(Boolean).join(', ');
  const word = option.label === undefined ? null : h('span', { className: 'pu-chips__word' }, option.label);
  const tally = count === undefined ? null : h('span', { className: 'pu-chips__count', 'aria-hidden': says !== undefined || undefined }, count);
  const button = h(
    'button',
    {
      ref: joinRefs<HTMLButtonElement | null>(self, props.ref),
      type: 'button',
      role: many ? undefined : 'radio',
      className: 'pu-chips__chip',
      'aria-pressed': many ? (some ? 'mixed' : on) : undefined,
      'aria-checked': many ? undefined : on,
      'aria-label': says,
      'aria-disabled': (off && !props.native) || undefined,
      'aria-describedby': about ? `${id}-about` : undefined,
      'data-on': on || undefined,
      'data-some': some || undefined,
      'data-off': off || undefined,
      'data-pu-kind-hue': option.hue === undefined ? undefined : String(option.hue),
      disabled: props.native,
      style: count === undefined || inline ? undefined : ({ '--pu-chips-digits': count.length } as CSSProperties),
      tabIndex: props.stop ? 0 : -1,
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        if (reason !== undefined && event.pointerType !== 'mouse') event.stopPropagation();
        hold.onPointerDown(event);
      },
      onPointerMove: hold.onPointerMove,
      onPointerUp: hold.onPointerUp,
      onPointerCancel: hold.onPointerCancel,
      onPointerLeave: hold.onPointerLeave,
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        // A phone's own, that comes with its hold: the same press. A right click goes on to what is round it.
        const kind = (event.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
        if (reason === undefined || (kind !== 'touch' && kind !== 'pen')) return;
        event.stopPropagation();
        hold.onContextMenu(event);
      },
      onPointerEnter: look,
      onFocus: (event: { currentTarget: HTMLElement }) => {
        look();
        props.onFocus(event.currentTarget);
      },
      onClick: (event: ReactMouseEvent) => {
        if (off) event.preventDefault();
        else props.onPress();
      },
    },
    some ? h('span', { className: 'pu-chips__some', 'data-pu-round': '', 'aria-hidden': true }) : null,
    option.icon === undefined ? null : h('span', { className: 'pu-chips__icon', 'aria-hidden': true }, drawIcon(option.icon)),
    inline ? h('span', { className: 'pu-chips__text' }, word, tally) : h(Fragment, null, word, tally),
    about ? h('span', { id: `${id}-about`, hidden: true }, about) : null,
  );
  // Its tooltip: why it is off, the name of an icon alone, or a word that is cut. A whole word needs none.
  const tip = reason !== undefined || option.label === undefined || typeof option.label !== 'string' || cut;
  return h(
    Fragment,
    null,
    h(Tooltip, { label: name, ...(reason ? { more: reason } : {}), kind: 'label', ...(tip && !shown ? {} : { open: false }), children: button }),
    shown && reason !== undefined ? partMenu([{ id: 'why', label: name, disabled: reason }], shown, name, self.current, () => setShown(null)) : null,
  );
}
