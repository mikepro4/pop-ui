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
import { whyTip } from './choice.ts';
import { askKeys } from './match-keys.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import type { Messages } from './messages.ts';
import { readTyped } from './sums.ts';
import type { Commit, UseValue, UseValueOptions, ValueEvents, ValueSpec } from './types.ts';
import { joinRefs } from './parts.ts';
import { typedFieldAt } from './menu-host.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, useOwnMenu, type MenuPlace } from './part-menu.ts';
export { isMenuKey, menuNamed, partMenu, placeAt, placeOf, type MenuPlace };
import { NO_VALUE, useValueInside, type ValueCore, type ValueInside } from './use-value.ts';

/** The states. What the value is stands on the element as data-state (hover, pressed and focus are the stylesheet's to
 *  know); never invented by a consumer. */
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
  v: ValueInside;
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
export function useValueControl(props: ValueProps, core: ValueCore & { draw?: (at: number, written: string) => void } = {}): ValueControl {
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
  const drawMore = useRef(core.draw);
  drawMore.current = core.draw;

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
    const p = latest.current;
    if (p.value === undefined) setOwn(commit.value);
    setSettled((n) => n + 1);
    const answer = p.onCommit(commit);
    // A number it keeps itself has moved, whatever the application answers.
    return p.value === undefined ? undefined : answer;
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
    draw: (at, written) => {
      draw(at, written);
      drawMore.current?.(at, written);
    },
    onCommit: (commit) => commitOwn(commit),
    onCancel: (from, gesture) => cancelOwn(from, gesture),
  };
  if (props.onInput) options.onInput = (next, gesture) => latest.current.onInput?.(next, gesture);
  for (const key of SPEC_KEYS) if (props[key] !== undefined) (options as Record<string, unknown>)[key] = props[key];
  const v = useValueInside(options, core);

  // After every render, what a gesture wrote by ref is drawn again from the props (not during a drag), or from a
  // commit the application has not applied yet (v.value).
  useLayoutEffect(() => {
    if (well.current?.hasAttribute('data-dragging')) return;
    draw(v.value, v.shown, !!props.mixed);
  });

  return { v, value: v.value, commit: commitOwn, cancel: cancelOwn, messages, well, fill, number };
}

// ------------------------------------------------------------------------------------------ the value's own menu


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
    reset: { id: 'reset', label: messages.resetToDefault, disabled: off || !Number.isFinite(props.resetValue) || (value === props.resetValue && !props.mixed), onSelect: () => v.reset() },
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



/**
 * Whether a press or a key lands in a text field being typed in. A number's own field is being typed in while it has
 * the focus, read as the press began (a right click's own press puts the focus there); any other text field (a
 * consumer's control in a row of its own) always is. Such a field is a field, not the value: the field's menu (Cut,
 * Copy, Paste, Select all) inside a context-menu provider, the browser's own outside one, and a finger's long press
 * there is the system's. At rest the same number is the value, whose menu every way opens.
 */
export function useFieldTyping(own: (at: Element | null) => HTMLElement | null | undefined): {
  onPointerDownCapture(event: { target?: EventTarget | null; timeStamp: number; button: number; ctrlKey: boolean; pointerType: string }): void;
  typing(event: { target: EventTarget | null; timeStamp: number; type: string; button?: number }): boolean;
} {
  // The press that asks for a menu (the right button, ⌃ with a click, a finger or a pen), and whether the field was
  // typed in as it began; a contextmenu takes it once. A click that only focuses the field is not one.
  const pressed = useRef<{ at: number; typing: boolean } | null>(null);
  return {
    onPointerDownCapture: (event) => {
      const asks = event.button === 2 || event.ctrlKey || event.pointerType === 'touch' || event.pointerType === 'pen';
      const input = own((event.target ?? null) as Element | null);
      pressed.current = asks ? { at: event.timeStamp, typing: !!input && input.ownerDocument.activeElement === input } : null;
    },
    typing: (event) => {
      const field = typedFieldAt(event.target as Element | null);
      if (!field) return false;
      const input = own(event.target as Element | null);
      if (field !== input) return true;
      if (event.type === 'keydown') return true;
      const press = pressed.current;
      if (event.type === 'contextmenu') pressed.current = null;
      // No button (−1) and the field focused by now: the menu of the selection a tap made (a phone's browser asks for
      // it when the tap's focus selects the number), not a right click, not a long press (the field is focused only
      // after the finger lifts): the person is about to type.
      if (event.type === 'contextmenu' && event.button === -1 && field.ownerDocument.activeElement === field) return true;
      if (press && event.timeStamp - press.at < 2000) return press.typing;
      return field.ownerDocument.activeElement === field;
    },
  };
}

// ------------------------------------------------------------------------------------------------- drawing it

/** How a row wires a Value it holds. */
export type ValueWiring = {
  labelledBy?: string;
  describedBy?: string;
  inRow?: boolean;
  /** K on a track: the row's key. */
  onKey?: () => void;
  /** The menu key on the control: true when the part opened its menu at it (the key is then prevented). */
  onMenuKey?: (element: HTMLElement) => boolean;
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
  const quiet = state === 'scrubbing' || state === 'dragging';
  const root = (well2: ReactElement) => {
    const el = h(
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
    );
    return whyTip(why, el, quiet);
  };

  if (props.loading) {
    return root(h('div', { className: 'pu-value__well', 'aria-busy': true, role: 'status', ...named, 'aria-description': messages.loading }));
  }

  const keyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (isMenuKey(event)) {
      if (wiring.onMenuKey?.(event.currentTarget)) event.preventDefault();
      return;
    }
    if (look === 'track' && wiring.onKey && !event.repeat && !props.disabled && askKeys(event.nativeEvent, event.currentTarget.ownerDocument)('K')) {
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
        // The field has the keyboard: it is being typed in. The menu keys open the value's menu outside a provider (the
        // keyboard's only way to it); inside one the provider's menu holds the field's lines and then the value's.
        onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
          if (isMenuKey(event)) {
            if (wiring.onMenuKey?.(event.currentTarget)) event.preventDefault();
            return;
          }
          input.onKeyDown?.(event);
        },
      }),
      unit,
    ),
  );
}

/** The menu of a value used alone: what goes on its root, and what its control does with a menu key. */
export type ValueMenu = {
  /** For the root: its right click, a finger or a pen held still. Its `ref` is the root's. */
  root: Record<string, unknown>;
  onMenuKey: (element: HTMLElement) => boolean;
  /** Drawn after the value; null while it is closed, or inside a context-menu provider. */
  menu: ReactElement | null;
};

/**
 * The menu of a value used alone, on its root: Reset, and Copy and Paste of its number. Inside a context-menu provider,
 * those lines and the registry's for a value after them. With `inRow`, the menu is the row's: none of its own, and a
 * press goes on to the row.
 */
export function useValueMenu(props: ValueProps, control: ValueControl, ref: Ref<HTMLDivElement> | undefined, inRow = false): ValueMenu {
  const rootEl = useRef<HTMLDivElement | null>(null);
  const home = () => control.well.current?.ownerDocument;
  const focusable = () => control.well.current?.querySelector<HTMLElement>('input') ?? control.well.current;
  const field = useFieldTyping(() => control.well.current?.querySelector<HTMLElement>('input'));
  const lines = valueLines(props, control, home);
  const items: MenuEntry[] = inRow ? [] : [lines.reset, { type: 'separator' }, lines.copy, lines.paste];
  // A right click, or a finger or a pen held still: the menu. After a hold, the press under it is no longer a scrub.
  // Inside a context-menu provider, the value's menu and the registry's lines for a value after it.
  const own = useOwnMenu(rootEl, items, 'value', {
    name: props.label,
    ownFields: true,
    accepts: () => !props.loading,
    before: (how) => {
      if (how === 'touch') control.v.cancel();
    },
    from: focusable,
  });
  if (inRow) return { root: { ref: joinRefs<HTMLDivElement | null>(rootEl, ref) }, onMenuKey: () => false, menu: null };
  return {
    onMenuKey: (element) => {
      if (own.joined && typedFieldAt(element)) return false;
      if (!props.loading) own.show(placeAt(element), element);
      return true;
    },
    root: {
      ...own.handlers,
      onKeyDown: undefined,
      // Its number field being typed in is a field: its right click and a finger's long press are left alone.
      onPointerDownCapture: field.onPointerDownCapture,
      onPointerDown: (event: Parameters<typeof own.handlers.onPointerDown>[0]) => {
        if (!field.typing(event)) own.handlers.onPointerDown(event);
      },
      onContextMenu: (event: Parameters<typeof own.handlers.onContextMenu>[0]) => {
        if (!field.typing(event)) own.handlers.onContextMenu(event);
      },
      ...own.attributes,
      ref: joinRefs<HTMLDivElement | null>(rootEl, ref),
    },
    menu: own.menu,
  };
}

// ------------------------------------------------------------------------------------------------ the component

/** A number: a field, or a track. One commit per gesture; Esc commits nothing. */
export function Value(props: ValueProps): JSX.Element {
  const control = useValueControl(props);
  const reason = useId();
  const own = useValueMenu(props, control, props.ref);
  const drawn = drawValue(props, control, { onMenuKey: own.onMenuKey, root: own.root }, { reason });
  if (!own.menu) return drawn;
  return h(Fragment, null, drawn, own.menu);
}
