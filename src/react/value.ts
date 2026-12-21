'use client';
// Value: a number, drawn as a field (exact or unbounded; a letter or an icon inside it scrubs it) or as a track (a
// bounded amount; drag anywhere along it). One core for both looks: the keys, typed sums with units, mixed, error
// and loading, and one commit per gesture (useValue). While a gesture goes on, the number and the fill are written to
// the elements by ref, outside React; React hears its start and its end.
import {
  createElement as h,
  Fragment,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { announce } from './announce.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import type { Messages } from './messages.ts';
import { readTyped } from './sums.ts';
import type { Commit, UseValue, UseValueOptions, ValueEvents, ValueSpec } from './types.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';
import { NO_VALUE, useValue } from './use-value.ts';

/** The fourteen states. Shown on the element as data-state; never invented by a consumer. */
export type ValueState =
  | 'rest'
  | 'hover'
  | 'pressed'
  | 'focus'
  | 'dragging'
  | 'scrubbing'
  | 'disabled'
  | 'mixed'
  | 'keyed'
  | 'between'
  | 'overridden'
  | 'linked'
  | 'error'
  | 'loading';

/** The key slot: no keys, keys elsewhere (the value is animated between them), a key at the playhead. */
export type Keyed = 'none' | 'some' | 'here';

/** Controlled first: value, or defaultValue for the uncontrolled form (what React means by it). Never both. */
export type Controlled<T> = { value: T; defaultValue?: undefined } | { value?: undefined; defaultValue: T };

export type ValueProps = Omit<ValueSpec, 'value'> &
  Controlled<number> &
  ValueEvents<number> & {
    /** field: exact or unbounded (the default). track: a bounded amount; needs min and max. */
    look?: 'field' | 'track';
    /** A letter or an icon inside the field, before the number; it scrubs. */
    prefix?: ReactNode;
    /** 'some' tints the well with the key colour (the value is animated between keys). */
    keyed?: Keyed;
    mixed?: boolean;
    /** true, or the reason as words (then it stays focusable, aria-disabled, the reason shown on rest). */
    disabled?: boolean | string;
    /** The reason the value is wrong; draws the error ring. */
    error?: string;
    loading?: boolean;
    /** Adds a hidden input to a form. */
    name?: string;
    id?: string;
    /** Pixels of scrub for one step. Default 2. */
    pixelsPerStep?: number;
    ref?: Ref<HTMLDivElement>;
  };

// ---------------------------------------------------------------------------------------------- the shared core

/** What a Value and a ValueRow share: the number in force, the hook, and the elements a gesture writes to. */
export type ValueControl = {
  v: UseValue;
  value: number;
  /** A commit of a gesture made elsewhere for this value (a dial in a sheet): kept as the value's own. */
  commit: (commit: Commit<number>) => void;
  /** That gesture's cancel. */
  cancel: (from: number, gesture: string) => void;
  messages: Messages;
  well: { current: HTMLElement | null };
  fill: { current: HTMLElement | null };
  number: { current: HTMLElement | null };
};

const SPEC_KEYS = ['min', 'max', 'unit', 'units', 'precision', 'format', 'mixed', 'pixelsPerStep'] as const;

/**
 * The stretch of the track the fill covers, in percent of its width. One end is where the fill is anchored (the
 * minimum, or zero when the range runs through it), the other the value, held inside the range; the stretch runs from
 * the lower of the two to the higher.
 */
export function fillOf(value: number, min = 0, max = 1): { left: number; width: number } {
  const range = max - min;
  if (!(range > 0) || !Number.isFinite(value)) return { left: 0, width: 0 };
  const along = (n: number) => ((Math.min(max, Math.max(min, n)) - min) / range) * 100;
  const anchor = min < 0 && max > 0 ? 0 : min;
  const [low, high] = [along(anchor), along(value)].sort((a, b) => a - b) as [number, number];
  return { left: low, width: high - low };
}

const percent = (x: number) => `${Number(x.toFixed(4))}%`;

/** The hook behind every Value: controlled or uncontrolled, drawn by ref during a gesture, set right after it. */
export function useValueControl(props: ValueProps): ValueControl {
  const messages = useMessages();
  const controlled = props.value !== undefined;
  const [own, setOwn] = useState<number>(() => props.defaultValue ?? props.resetValue);
  const value = controlled ? (props.value as number) : own;
  // Bumped at the end of every gesture, so the part draws again from the props even when the consumer kept its
  // value as it was: what was written by ref is then put right.
  const [, setSettled] = useState(0);
  const well = useRef<HTMLElement | null>(null);
  const fill = useRef<HTMLElement | null>(null);
  const number = useRef<HTMLElement | null>(null);
  const latest = useRef(props);
  latest.current = props;

  const unitWord = (p: ValueProps) => (p.unit ? (messages.units[p.unit] ?? p.unit) : '');

  const draw = useCallback(
    (at: number, written: string, asMixed = false) => {
      const p = latest.current;
      if (p.look !== 'track') return;
      const box = fill.current;
      if (box) {
        const { left, width } = fillOf(at, p.min, p.max);
        box.style.left = percent(left);
        box.style.width = percent(asMixed ? 0 : width);
      }
      if (number.current) number.current.textContent = asMixed ? messages.mixed : written || NO_VALUE;
      const slider = well.current;
      if (slider && !p.loading) {
        // A slider always has a value now: a missing one (not a finite number) stands at the minimum, is written as a
        // dash, and is said as messages.noValue.
        slider.setAttribute('aria-valuenow', String(Number.isFinite(at) ? at : (p.min ?? 0)));
        const word = unitWord(p);
        slider.setAttribute('aria-valuetext', asMixed ? messages.mixed : !written ? messages.noValue : word ? `${written} ${word}` : written);
      }
    },
    [messages],
  );

  const commitOwn = (commit: Commit<number>): void => {
    if (latest.current.value === undefined) setOwn(commit.value);
    setSettled((n) => n + 1);
    latest.current.onCommit(commit);
  };
  const cancelOwn = (from: number, gesture: string): void => {
    setSettled((n) => n + 1);
    latest.current.onCancel?.(from, gesture);
  };

  const options: UseValueOptions = {
    label: props.label,
    value,
    step: props.step,
    resetValue: props.resetValue,
    disabled: !!props.disabled || !!props.loading,
    draw: (at, written) => draw(at, written),
    onCommit: (commit) => commitOwn(commit),
    onCancel: (from, gesture) => cancelOwn(from, gesture),
  };
  if (props.onInput) options.onInput = (next, gesture) => latest.current.onInput?.(next, gesture);
  for (const key of SPEC_KEYS) if (props[key] !== undefined) (options as Record<string, unknown>)[key] = props[key];
  const v = useValue(options);

  // After every render, what a gesture wrote by ref is drawn again from the props (not during a drag).
  useLayoutEffect(() => {
    if (well.current?.hasAttribute('data-dragging')) return;
    draw(value, v.shown, !!props.mixed);
  });

  return { v, value, commit: commitOwn, cancel: cancelOwn, messages, well, fill, number };
}

// ------------------------------------------------------------------------------------------ the value's own menu

/** Where a part's own menu opens, and how: a right click (pointer), a finger or a pen held still (hold), ⇧ F10 or the
 *  Menu key (keyboard). */
export type MenuPlace = { x: number; y: number; how: 'keyboard' | 'pointer' | 'hold' };

/** The place of a right click or a long press. */
export function placeOf(at: LongPressAt): MenuPlace {
  return { x: at.x, y: at.y, how: at.pointerType === 'mouse' ? 'pointer' : 'hold' };
}

/**
 * A part's own menu at a place: the overlays' Menu, opened at a point taken on `from` (whose theme, density and
 * direction it takes, and where focus goes back), closed by its own lines, Esc, ⇥ or a press outside.
 */
export function partMenu(items: readonly MenuEntry[], place: MenuPlace, label: string, from: HTMLElement | null, onClose: () => void): ReactElement {
  return h(Menu, {
    items,
    label,
    open: true,
    anchor: { x: place.x, y: place.y, from },
    openedBy: place.how,
    onOpenChange: (open: boolean) => {
      if (!open) onClose();
    },
  });
}

/** The menu a right click, ⇧ F10, the Menu key or a long press opens. */
export function useMenuPlace(): { place: MenuPlace | null; open(place: MenuPlace): void; close(): void } {
  const [place, setPlace] = useState<MenuPlace | null>(null);
  const open = useCallback((at: MenuPlace) => setPlace(at), []);
  const close = useCallback(() => setPlace(null), []);
  return { place, open, close };
}

/** The lines every value's menu starts with: reset, and copy and paste of the number as text. */
export function valueLines(props: ValueProps, control: ValueControl, home: () => Document | undefined): { reset: MenuEntry; copy: MenuEntry; paste: MenuEntry } {
  const { v, value, messages } = control;
  const off = !!props.disabled || !!props.loading;
  const clipboard = () => home()?.defaultView?.navigator.clipboard;
  return {
    reset: { id: 'reset', label: messages.resetToDefault, disabled: off || value === props.resetValue, onSelect: () => v.reset() },
    copy: {
      id: 'copy',
      label: messages.copyValue,
      disabled: !!props.loading || !!props.mixed,
      // The number as written, with its unit: what a field takes back as typed text.
      onSelect: () => void clipboard()?.writeText(`${v.shown}${props.unit ?? ''}`).catch(() => undefined),
    },
    paste: {
      id: 'paste',
      label: messages.pasteValue,
      disabled: off,
      onSelect: () => {
        const read = clipboard()?.readText();
        if (!read) return;
        read
          .then((text) => {
            const p = props;
            const worked = readTyped(text, { current: value, unit: p.unit, units: p.units, min: p.min, max: p.max });
            if (worked === null) announce(messages.notANumber, home());
            else v.set(worked, p.label, 'menu');
          })
          .catch(() => undefined);
      },
    },
  };
}

/** ⇧ F10 or the Menu key: the menu, opened at the element by the keyboard. */
export function isMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

/** ⇧ F10 or the Menu key: the menu at the element, under its start. */
export function placeAt(element: Element): MenuPlace {
  const box = element.getBoundingClientRect();
  return { x: box.left, y: box.bottom + 4, how: 'keyboard' };
}

// ------------------------------------------------------------------------------------------------- drawing it

/** How a row wires a Value it holds. */
export type ValueWiring = {
  labelledBy?: string;
  describedBy?: string;
  inRow?: boolean;
  /** K on a track: the row's key. */
  onKey?: () => void;
  /** The menu key on the control: the menu opens at it. */
  onMenuKey?: (element: HTMLElement) => void;
  /** On the root of a Value used alone: its right click and its long press. */
  root?: Record<string, unknown>;
};

/** The state a Value shows, by this order when several hold. */
export function valueState(props: ValueProps, v: UseValue): ValueState {
  if (props.loading) return 'loading';
  if (props.disabled) return 'disabled';
  if (props.error) return 'error';
  if (v.scrubbing) return 'scrubbing';
  if (v.dragging) return 'dragging';
  if (props.mixed) return 'mixed';
  if (props.keyed === 'here') return 'keyed';
  if (props.keyed === 'some') return 'between';
  return 'rest';
}

const joinIds = (...ids: (string | undefined | false)[]) => ids.filter(Boolean).join(' ') || undefined;

/** Draws a Value from its control. Used by Value, and by ValueRow for the control it holds. */
export function drawValue(props: ValueProps, control: ValueControl, wiring: ValueWiring, ids: { reason: string }): ReactElement {
  const { v, value, messages, well, fill, number } = control;
  const look = props.look ?? 'field';
  const state = valueState(props, v);
  const reason = typeof props.disabled === 'string' ? props.disabled : undefined;
  const why = props.error ?? reason;
  const describedBy = joinIds(wiring.describedBy, !wiring.inRow && why ? ids.reason : undefined);
  const named = wiring.labelledBy ? { 'aria-labelledby': wiring.labelledBy } : { 'aria-label': props.label };
  const unit = props.unit && !props.mixed ? h('span', { className: 'pu-value__unit', 'aria-hidden': true }, props.unit) : null;
  const caption = why ? h('span', { className: 'pu-value__caption', id: wiring.inRow ? undefined : ids.reason }, why) : null;
  // The reason or the error in a tooltip over the value (a caption under a finger): not while it is being changed.
  const tipped = (el: ReactElement): ReactElement =>
    why ? h(Tooltip, { label: why, kind: 'label', disabled: state === 'scrubbing' || state === 'dragging', children: el }) : el;
  const root = (well2: ReactElement) =>
    tipped(h(
      'div',
      {
        ref: props.ref,
        id: props.id,
        className: 'pu-value',
        'data-look': look,
        'data-state': state,
        'data-keyed': props.keyed && props.keyed !== 'none' ? props.keyed : undefined,
        'data-in-row': wiring.inRow ? '' : undefined,
        ...wiring.root,
      },
      well2,
      caption,
      props.name ? h('input', { type: 'hidden', name: props.name, value: Number.isFinite(value) ? String(value) : '' }) : null,
    ));

  if (props.loading) {
    return root(h('div', { className: 'pu-value__well', 'aria-busy': true, role: 'status', ...named, 'aria-description': messages.loading }));
  }

  const keyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (isMenuKey(event)) {
      if (wiring.onMenuKey) {
        event.preventDefault();
        wiring.onMenuKey(event.currentTarget);
      }
      return;
    }
    if (look === 'track' && wiring.onKey && (event.key === 'k' || event.key === 'K') && !event.metaKey && !event.ctrlKey && !event.altKey && !event.repeat && !props.disabled) {
      event.preventDefault();
      wiring.onKey();
      return;
    }
    if (look === 'track') v.trackProps.onKeyDown(event);
  };

  if (look === 'track') {
    const { left, width } = fillOf(value, props.min, props.max);
    const mixed = !!props.mixed;
    const trackProps = props.disabled ? {} : v.trackProps;
    return root(
      h(
        'div',
        {
          ref: (element: HTMLDivElement | null) => {
            well.current = element;
          },
          className: 'pu-value__well',
          role: 'slider',
          tabIndex: props.disabled === true ? -1 : 0,
          ...named,
          'aria-describedby': describedBy,
          'aria-valuemin': props.min,
          'aria-valuemax': props.max,
          'aria-valuenow': Number.isFinite(value) ? value : (props.min ?? 0),
          'aria-valuetext': v.said || undefined,
          'aria-disabled': props.disabled ? true : undefined,
          'aria-invalid': props.error ? true : undefined,
          'data-pu-cursor': props.disabled ? undefined : 'resize-ew',
          ...trackProps,
          onKeyDown: keyDown,
          onKeyUp: props.disabled ? undefined : v.trackProps.onKeyUp,
        },
        h('span', { className: 'pu-value__fill', ref: (e: HTMLSpanElement | null) => void (fill.current = e), style: { left: percent(left), width: percent(mixed ? 0 : width) } }),
        h('span', { className: 'pu-value__number', ref: (e: HTMLSpanElement | null) => void (number.current = e) }, mixed ? messages.mixed : v.shown || NO_VALUE),
        unit,
      ),
    );
  }

  const { ref: inputRef, ...input } = v.inputProps;
  return root(
    h(
      'div',
      {
        className: 'pu-value__well',
        ref: (element: HTMLDivElement | null) => {
          well.current = element;
        },
      },
      props.prefix !== undefined
        ? h(
            'span',
            {
              className: 'pu-value__prefix',
              'aria-hidden': true,
              'data-pu-cursor': props.disabled ? undefined : 'resize-ew',
              ...(props.disabled ? {} : v.scrubProps),
            },
            props.prefix,
          )
        : null,
      h('input', {
        ...input,
        ref: inputRef,
        className: 'pu-value__input',
        role: 'spinbutton',
        ...named,
        'aria-describedby': describedBy,
        'aria-valuemin': props.min,
        'aria-valuemax': props.max,
        'aria-valuenow': Number.isFinite(value) && !props.mixed ? value : undefined,
        'aria-valuetext': v.said || undefined,
        'aria-invalid': props.error ? true : undefined,
        'aria-disabled': reason ? true : undefined,
        // Disabled with a reason: still focusable and read, never changed.
        disabled: props.disabled === true,
        readOnly: reason ? true : undefined,
        onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (isMenuKey(event) && wiring.onMenuKey) {
            event.preventDefault();
            wiring.onMenuKey(event.currentTarget);
            return;
          }
          input.onKeyDown?.(event);
        },
      }),
      unit,
    ),
  );
}

// ------------------------------------------------------------------------------------------------ the component

/** A number: a field, or a track. One commit per gesture; Esc commits nothing. */
export function Value(props: ValueProps): JSX.Element {
  const control = useValueControl(props);
  const reason = useId();
  const menu = useMenuPlace();
  const from = useRef<HTMLElement | null>(null);
  const home = () => control.well.current?.ownerDocument;
  const focusable = () => control.well.current?.querySelector<HTMLElement>('input') ?? control.well.current;
  const open = (element: HTMLElement | null, at: MenuPlace) => {
    if (props.loading) return;
    from.current = element;
    menu.open(at);
  };
  // A right click, or a finger or a pen held still: the menu. After a hold, the press under it is no longer a scrub.
  const { handlers: press } = useLongPress((at) => {
    if (at.pointerType !== 'mouse') control.v.cancel();
    open(focusable(), placeOf(at));
  });
  const lines = valueLines(props, control, home);
  const items: MenuEntry[] = [lines.reset, { type: 'separator' }, lines.copy, lines.paste];
  const drawn = drawValue(
    props,
    control,
    {
      onMenuKey: (element) => open(element, placeAt(element)),
      root: { ...press },
    },
    { reason },
  );
  if (!menu.place) return drawn;
  return h(
    Fragment,
    null,
    drawn,
    partMenu(items, menu.place, control.messages.menuOf(props.label), from.current, menu.close),
  );
}
