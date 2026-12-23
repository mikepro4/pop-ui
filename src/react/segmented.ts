'use client';
// Segmented: one choice of two to five short words (or icons), all of them seen at once, in segments of one width; the
// chosen one a step of fill, its word no bolder than the rest, so nothing beside it ever moves. A radio group with one
// tab stop.
//
// The value contract: a press on another segment is one commit; the arrows move focus and the choice together, and a
// press of one, its repeats while it is held, or arrows held together, are one gesture (key-steps.ts): each step an
// input, one commit at the last release, Esc its cancel. Alone it is as wide as its widest word times the count; in a
// row, or with `fill`, as wide as its place.
import {
  createElement as h,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { caption, neverTheBrowsers, useChoice, useStanding, whyTip } from './choice.ts';
import { isRtl } from './float.ts';
import { nextGesture } from './gesture.ts';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { keySteps } from './key-steps.ts';
import { useMessages } from './messages-provider.ts';
import { drawIcon, goesNoFurther, joinRefs, warnOnce, type IconLike } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import type { ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';

export type SegmentedOption<T extends string = string> = {
  value: T;
  /** One or two short words, or nothing when an icon says it. */
  label?: ReactNode;
  icon?: IconLike;
  /** The name when the label is not words (an icon): its tooltip and its accessible name. */
  name?: string;
  /** The key that chooses it, as the key table writes it: "⌘ 1". Shown in its tooltip with its name. */
  keys?: string;
  /** true, or the reason, said and shown on rest. */
  disabled?: boolean | string;
};

export type SegmentedProps<T extends string = string> = Controlled<T> &
  ValueEvents<T> & {
    /** Names the choice for a reader and is the commit's label: "Fit". Not shown. */
    label: string;
    /** Two to five. A plain string is its own word. */
    options: readonly (T | SegmentedOption<T>)[];
    /** As wide as its container (the default inside a ValueRow.Custom), else the widest segment times the count. */
    fill?: boolean;
    /** Several things chosen, with different values: no segment is chosen, and a press commits whatever it is on. */
    mixed?: boolean;
    /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
    disabled?: boolean | string;
    /** A still well of its size. */
    loading?: boolean;
    /** Adds a hidden input to a form. */
    name?: string;
    ref?: Ref<HTMLDivElement>;
  };

/** At most this many: more is a Select. */
const MOST = 5;

export function Segmented<T extends string = string>(props: SegmentedProps<T>): JSX.Element {
  const { label, mixed = false, loading = false, name } = props;
  const messages = useMessages();
  const platform = useKeyPlatform();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const segments = useRef(new Map<T, HTMLButtonElement>()).current;
  const options = props.options.map((o): SegmentedOption<T> => (typeof o === 'string' ? { value: o, label: o } : o));
  const { value: given, hold, commit, apply } = useChoice<T>(props, root);
  const { row, off, reason, native, named, describedBy, keyed } = useStanding(label, props.disabled, root);
  // Where arrows still held have got to: drawn chosen, committed at their release.
  const [stepAt, setStepAt] = useState<{ value: T } | null>(null);
  const reached = useRef<T | null>(null);
  // The segment whose word is cut, found as the pointer or the keyboard comes to it: its whole word is its tooltip.
  const [cut, setCut] = useState<T | null>(null);
  const latest = useRef({ props, options, given, mixed, off });
  latest.current = { props, options, given, mixed, off };

  try {
    if (process.env.NODE_ENV !== 'production' && options.length > MOST) warnOnce(`Segmented "${label}" has ${options.length} options; more than ${MOST} do not fit: use Select.`);
  } catch {
    // A page with no bundler has no `process`: not developing.
  }

  const steps = useMemo(
    () =>
      keySteps<T>(() => ({
        input: (to, gesture) => {
          reached.current = to;
          setStepAt({ value: to });
          segments.get(to)?.focus();
          latest.current.props.onInput?.(to, gesture);
        },
        commit: (c) => {
          setStepAt(null);
          return apply(c);
        },
        cancel: (from, gesture) => {
          setStepAt(null);
          segments.get(from)?.focus();
          latest.current.props.onCancel?.(from, gesture);
        },
        label: () => latest.current.props.label,
        // Of several values, any choice is new to some of them.
        same: (a, b) => a === b && !latest.current.mixed,
        hold,
      })),
    [],
  );
  // Going away, or turned off, with an arrow still held: what it reached is taken back.
  useEffect(() => () => void steps.cancel(), []);
  useEffect(() => {
    if (off || loading) steps.cancel();
  }, [off, loading]);

  const usable = (o: SegmentedOption<T> | undefined): boolean => !!o && !o.disabled;
  const choose = (to: T, kind: 'set' | 'key'): void => {
    // Arrows still held end as their own commit, and this begins where they got to.
    const from = steps.live() ? (reached.current as T) : given;
    steps.settle();
    if (to !== from || mixed) commit(to, from, nextGesture(kind));
  };

  /** The segment a key goes to from the one at `index`; the same when it goes nowhere. A held arrow stops at the ends. */
  const target = (key: string, index: number, held: boolean): number => {
    const all = latest.current.options;
    const last = all.length - 1;
    if (key === 'Home' || key === 'End') {
      const found = key === 'Home' ? all.findIndex(usable) : all.findLastIndex(usable);
      return found < 0 ? index : found;
    }
    const forward = key === 'ArrowDown' || key === (isRtl(root.current) ? 'ArrowLeft' : 'ArrowRight');
    for (let at = index, n = last; n > 0; n -= 1) {
      at += forward ? 1 : -1;
      if (at < 0 || at > last) {
        if (held) return index;
        at = at < 0 ? last : 0;
      }
      if (usable(all[at])) return at;
    }
    return index;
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
    // ↵ and Space press the segment and go no further: an application's Play on Space does not also run.
    if (key === ' ' || key === 'Enter') goesNoFurther(event);
    if (off || event.metaKey || event.ctrlKey || event.altKey) return;
    const at = options.findIndex((o) => segments.get(o.value) === event.target);
    if (at < 0) return;
    if (key === 'Home' || key === 'End') {
      event.preventDefault();
      const to = options[target(key, at, false)]!.value;
      choose(to, 'key');
      segments.get(to)?.focus();
    } else if (/^Arrow/.test(key)) {
      event.preventDefault();
      const going = steps.live();
      if (!going && target(key, at, event.repeat) === at) return;
      const from = (now: T): number => (going ? options.findIndex((o) => o.value === now) : at);
      steps.step(key, given, (now) => options[target(key, from(now), event.repeat)]!.value, event.repeat);
    }
  };

  const chosen = stepAt ? stepAt.value : mixed ? undefined : given;
  const stop = options.find((o) => o.value === chosen && usable(o)) ?? options.find(usable) ?? options[0];

  const draw = (o: SegmentedOption<T>): ReactNode => {
    const whole = typeof o.label === 'string' ? o.label : o.name;
    const why = typeof o.disabled === 'string' ? o.disabled : undefined;
    const inside = [
      o.icon === undefined ? null : h('span', { key: 'i', className: 'pu-segmented__icon', 'aria-hidden': true }, drawIcon(o.icon)),
      o.label === undefined ? null : h('span', { key: 'w', className: 'pu-segmented__word' }, o.label),
    ];
    if (loading) return h('span', { key: o.value, className: 'pu-segmented__segment', 'aria-hidden': true }, inside);
    const look = (event: { currentTarget: HTMLElement }): void => {
      const word = event.currentTarget.querySelector('.pu-segmented__word');
      setCut(word && word.scrollWidth > word.clientWidth ? o.value : null);
    };
    const segment = h(
      'button',
      {
        ref: (el: HTMLButtonElement | null) => void (el ? segments.set(o.value, el) : segments.delete(o.value)),
        type: 'button',
        role: 'radio',
        className: 'pu-segmented__segment',
        'aria-checked': o.value === chosen,
        'aria-label': o.name,
        'aria-keyshortcuts': o.keys ? ariaKeys(o.keys, platform) : undefined,
        'aria-disabled': (!native && (off || !!o.disabled)) || undefined,
        'aria-describedby': why ? `${id}-${o.value}` : undefined,
        'data-chosen': o.value === chosen || undefined,
        disabled: native,
        tabIndex: o === stop ? 0 : -1,
        onPointerEnter: look,
        onFocus: look,
        onClick: (event: { detail: number }) => {
          if (!off && usable(o)) choose(o.value, event.detail === 0 ? 'key' : 'set');
        },
      },
      inside,
      why ? h('span', { id: `${id}-${o.value}`, hidden: true }, why) : null,
    );
    // Its tooltip: why it is off; the name of an icon; a word that is cut. A whole word needs none.
    const says = o.label === undefined || o.keys !== undefined || cut === o.value || (typeof o.label !== 'string' && o.name);
    return h(Tooltip, {
      key: o.value,
      label: whole ?? o.value,
      ...(o.keys ? { keys: o.keys } : {}),
      ...(why && !reason ? { more: why } : {}),
      kind: 'label',
      ...(reason || !(why || says) ? { open: false } : {}),
      children: segment,
    });
  };

  const track = h(
    'div',
    {
      role: 'radiogroup',
      className: 'pu-segmented__track',
      ...named,
      'aria-describedby': describedBy(mixed && `${id}-mixed`, reason && `${id}-why`),
      'aria-disabled': off || undefined,
      'aria-busy': loading || undefined,
      onKeyDown,
      onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => {
        steps.heed(event);
        steps.release(event.key);
        if (event.key === ' ' || event.key === 'Enter') goesNoFurther(event);
      },
      onBlur: (event: { relatedTarget: EventTarget | null; currentTarget: Element }) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) steps.leave();
      },
      onContextMenu: neverTheBrowsers,
    },
    options.map(draw),
  );
  return h(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, props.ref),
      className: 'pu-field pu-segmented',
      'data-state': loading ? 'loading' : off ? 'disabled' : mixed && !stepAt ? 'mixed' : keyed ? 'keyed' : 'rest',
      'data-keyed': keyed,
      'data-fill': (props.fill ?? row !== null) || undefined,
    },
    whyTip(reason, track),
    caption(reason, `${id}-why`),
    mixed ? h('span', { id: `${id}-mixed`, hidden: true }, messages.mixed) : null,
    name ? h('input', { type: 'hidden', name, value: mixed ? '' : given }) : null,
  );
}
