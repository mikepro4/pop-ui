'use client';
// ValueRow: one row for every value. Its name (which scrubs, resets on a double-click and opens the value's menu on a
// right click), a chain when it follows a variable, its control, and the key slot, whose column is kept on every
// row, used or not. One anatomy for every value an editor shows, at a desk and under a finger.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { Keyframe } from './keyframe.ts';
import { MenuAt, longPress, type MenuEntry, type MenuPlace } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import type { Messages } from './messages.ts';
import {
  drawValue,
  isMenuKey,
  placeAt,
  useValueControl,
  valueLines,
  valueState,
  type Keyed,
  type ValueProps,
  type ValueState,
} from './value.ts';

/** What every row has, whatever its control. */
export type RowParts = {
  label: string;
  /** Its sentence: on a rest on the name at a desk, under the name under a finger, and in the control's description. */
  about?: string;
  keyed?: Keyed;
  /** The slot's press, and K with the pointer over the row or the keyboard on its track. */
  onKey?: () => void;
  /** The name of the variable it follows: a chain after the name. */
  linked?: string;
  /** Not its reset value: the name in ink 1. Default: value !== resetValue. */
  changed?: boolean;
  /** Its right-click menu; a default is given; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  /** The control on its own line under the name. */
  stacked?: boolean;
  disabled?: boolean | string;
};

export type ValueRowProps = ValueProps & Omit<RowParts, 'label' | 'keyed' | 'disabled'>;

/** The same housing for a control that is not a number (a choice, a select, a colour). */
export type CustomRowProps = RowParts & { onReset?: () => void; children: ReactNode; ref?: Ref<HTMLDivElement> };

/** A chain on the 16 px grid, for a value that follows a variable. */
function chain(): ReactElement {
  return h(
    'svg',
    { className: 'pu-value-row__chain', viewBox: '0 0 16 16', 'aria-hidden': true, focusable: false },
    h('path', { d: 'M6.75 9.25 9.25 6.75M7.5 4.75l.9-.9a2.65 2.65 0 0 1 3.75 3.75l-.9.9M8.5 11.25l-.9.9a2.65 2.65 0 0 1-3.75-3.75l.9-.9' }),
  );
}

type Shell = {
  parts: RowParts;
  state: ValueState;
  changed: boolean;
  messages: Messages;
  nameId: string;
  aboutId: string;
  /** What is said after the control's value: its sentence, the key state, the link, changed, a reason. */
  said: string;
  name: Record<string, unknown>;
  control: ReactNode;
  lines: readonly MenuEntry[];
  rootRef?: Ref<HTMLDivElement> | undefined;
  /** Where focus goes back to after the menu, and where ⇧ F10 opens it. */
  focusable: () => HTMLElement | null;
  place: MenuPlace | null;
  setPlace: (place: MenuPlace | null) => void;
  press: ReturnType<typeof longPress>;
};

/** The words added to the control's description, in this order. */
function describe(parts: RowParts, changed: boolean, messages: Messages, error?: string): string {
  const reason = typeof parts.disabled === 'string' ? parts.disabled : undefined;
  return [
    parts.about,
    parts.keyed === 'here' ? messages.keyHere : parts.keyed === 'some' ? messages.keysElsewhere : undefined,
    parts.linked ? messages.linkedTo(parts.linked) : undefined,
    changed ? messages.changed : undefined,
    error,
    reason,
  ]
    .filter((words): words is string => !!words)
    .map((words) => (/[.!?…]$/.test(words) ? words : `${words}.`))
    .join(' ');
}

/** Listens for K on the window while the pointer is over the row; a key typed into a text field stays the field's. */
function useKeyUnderPointer(onKey: (() => void) | undefined, off: boolean) {
  const view = useRef<{ window: Window; listener: (event: KeyboardEvent) => void } | null>(null);
  const latest = useRef(onKey);
  latest.current = onKey;
  const leave = () => {
    if (!view.current) return;
    view.current.window.removeEventListener('keydown', view.current.listener);
    view.current = null;
  };
  useEffect(() => leave, []);
  return {
    onPointerEnter: (event: { currentTarget: Element }) => {
      if (off || !latest.current) return;
      leave();
      const window = event.currentTarget.ownerDocument.defaultView;
      if (!window) return;
      const listener = (key: KeyboardEvent) => {
        if (key.key !== 'k' && key.key !== 'K') return;
        if (key.metaKey || key.ctrlKey || key.altKey || key.repeat || key.defaultPrevented) return;
        const target = key.target as HTMLElement | null;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
        key.preventDefault();
        latest.current?.();
      };
      window.addEventListener('keydown', listener);
      view.current = { window, listener };
    },
    onPointerLeave: leave,
  };
}

function drawRow(shell: Shell): JSX.Element {
  const { parts, state, changed, messages, nameId, aboutId, said, name, control, lines, place, setPlace, press } = shell;
  const keyed = parts.keyed ?? 'none';
  const off = !!parts.disabled;
  const hover = useKeyUnderPointer(parts.onKey, off);
  const openAt = (at: MenuPlace) => {
    if (parts.menu !== false) setPlace(at);
  };
  const slot =
    parts.onKey || keyed !== 'none'
      ? h(Keyframe, {
          state: keyed,
          label: parts.label,
          disabled: off || !parts.onKey,
          ...(parts.onKey ? { onToggle: parts.onKey } : {}),
        })
      : null;
  const tipLines = [h('span', { key: 'n', className: 'pu-tip__title' }, parts.label)];
  if (parts.about) tipLines.push(h('span', { key: 'a', className: 'pu-tip__more' }, parts.about));
  const reason = typeof parts.disabled === 'string' ? parts.disabled : undefined;
  if (reason) tipLines.push(h('span', { key: 'r', className: 'pu-tip__more' }, reason));

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: shell.rootRef,
        className: 'pu-value-row',
        role: 'group',
        'aria-labelledby': nameId,
        'data-state': state,
        'data-keyed': keyed !== 'none' ? keyed : undefined,
        'data-linked': parts.linked ? '' : undefined,
        'data-changed': changed ? '' : undefined,
        'data-stacked': parts.stacked ? '' : undefined,
        'data-disabled': off ? '' : undefined,
        onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
          event.preventDefault();
          openAt({ x: event.clientX, y: event.clientY, byKeyboard: false });
        },
        onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
          if (!isMenuKey(event) || event.defaultPrevented) return;
          event.preventDefault();
          const at = shell.focusable() ?? event.currentTarget;
          openAt(placeAt(at, true));
        },
        onPointerDown: (event: { pointerType: string; pointerId: number; clientX: number; clientY: number }) => press.onPointerDown(event),
        onPointerMove: press.onPointerMove,
        onPointerUp: press.stop,
        onPointerCancel: press.stop,
        ...hover,
      },
      h(
        'div',
        { className: 'pu-value-row__grid' },
        h(
          'span',
          { className: 'pu-value-row__head' },
          h('span', { className: 'pu-value-row__name', id: nameId, ...name }, h('span', { className: 'pu-value-row__word' }, parts.label), h('span', { className: 'pu-tip', 'aria-hidden': true }, tipLines)),
          parts.linked
            ? h('span', { className: 'pu-value-row__link', 'aria-hidden': true }, chain(), h('span', { className: 'pu-tip' }, messages.linkedTo(parts.linked)))
            : null,
          parts.about ? h('span', { className: 'pu-value-row__about', 'aria-hidden': true }, parts.about) : null,
        ),
        h('span', { className: 'pu-value-row__control' }, control),
        h('span', { className: 'pu-value-row__key' }, slot),
      ),
      said ? h('span', { id: aboutId, hidden: true }, said) : null,
    ),
    place
      ? h(MenuAt, { items: lines, at: place, label: messages.menuOf(parts.label), from: shell.focusable(), onClose: () => setPlace(null) })
      : null,
  );
}

function useShellState() {
  const [place, setPlace] = useState<MenuPlace | null>(null);
  const openAt = useRef((x: number, y: number) => setPlace({ x, y, byKeyboard: false }));
  const [press] = useState(() => longPress((x, y) => openAt.current(x, y)));
  useEffect(() => () => press.stop(), [press]);
  return { place, setPlace, press, openAt };
}

/** A number on a row: the name scrubs it, the slot keys it. */
function ValueRowBase(props: ValueRowProps): JSX.Element {
  const messages = useMessages();
  const nameId = useId();
  const aboutId = useId();
  const reasonId = useId();
  const shell = useShellState();
  const menuOff = props.menu === false;
  shell.openAt.current = menuOff ? () => undefined : (x, y) => shell.setPlace({ x, y, byKeyboard: false });
  const control = useValueControl(props);
  const { v, value } = control;
  // A long press opens the menu, and the press under it is no longer a scrub or a click.
  const opening = shell.openAt.current;
  shell.openAt.current = (x, y) => {
    v.cancel();
    opening(x, y);
  };
  const changed = props.changed ?? value !== props.resetValue;
  const focusable = () => (control.well.current?.querySelector<HTMLElement>('input') ?? control.well.current) as HTMLElement | null;
  const home = () => control.well.current?.ownerDocument;

  const base = valueLines(props, control, home);
  const keyLine: MenuEntry[] = props.onKey
    ? [{ id: 'key', label: props.keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe, keys: 'K', disabled: !!props.disabled, onSelect: props.onKey }]
    : [];
  const lines: readonly MenuEntry[] = Array.isArray(props.menu) ? props.menu : [base.reset, ...keyLine, { type: 'separator' }, base.copy, base.paste];

  let state: ValueState = valueState(props, v);
  if (state === 'rest' && props.linked) state = 'linked';
  if (state === 'rest' && changed) state = 'overridden';

  const off = !!props.disabled || !!props.loading;
  const name = off
    ? {}
    : {
        ...v.scrubProps,
        'data-pu-cursor': 'resize-ew',
      };

  const parts: RowParts = { ...props, label: props.label };
  const said = describe(parts, changed, messages, props.error);
  // The control is a Value with the row's wiring; its own `ref` and `id` stay on it.
  const drawn = drawValue(
    props,
    control,
    {
      labelledBy: nameId,
      ...(said ? { describedBy: aboutId } : {}),
      inRow: true,
      ...(props.onKey ? { onKey: props.onKey } : {}),
      onMenuKey: (element) => {
        if (!menuOff) shell.setPlace(placeAt(element, true));
      },
    },
    { reason: reasonId },
  );
  return drawRow({
    parts,
    state,
    changed,
    messages,
    nameId,
    aboutId,
    said,
    name,
    control: drawn,
    lines,
    focusable,
    place: shell.place,
    setPlace: shell.setPlace,
    press: shell.press,
  });
}

/** The row's housing around a control of your own: the name resets it on a double-click and scrubs nothing. */
function CustomRow(props: CustomRowProps): JSX.Element {
  const messages = useMessages();
  const nameId = useId();
  const aboutId = useId();
  const shell = useShellState();
  shell.openAt.current = props.menu === false ? () => undefined : (x, y) => shell.setPlace({ x, y, byKeyboard: false });
  const root = useRef<HTMLDivElement | null>(null);
  const changed = !!props.changed;
  const keyLine: MenuEntry[] = props.onKey
    ? [{ id: 'key', label: props.keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe, keys: 'K', disabled: !!props.disabled, onSelect: props.onKey }]
    : [];
  const lines: readonly MenuEntry[] = Array.isArray(props.menu)
    ? props.menu
    : [{ id: 'reset', label: messages.resetToDefault, disabled: !!props.disabled || !props.onReset, onSelect: () => props.onReset?.() }, ...keyLine];
  const off = !!props.disabled;
  let state: ValueState = off ? 'disabled' : props.keyed === 'here' ? 'keyed' : props.keyed === 'some' ? 'between' : 'rest';
  if (state === 'rest' && props.linked) state = 'linked';
  if (state === 'rest' && changed) state = 'overridden';
  const focusable = () => root.current?.querySelector<HTMLElement>('.pu-value-row__control :is(input, button, select, textarea, [tabindex]:not([tabindex="-1"]))') ?? null;
  return drawRow({
    parts: props,
    state,
    changed,
    messages,
    nameId,
    aboutId,
    said: describe(props, changed, messages),
    name: off || !props.onReset ? {} : { onDoubleClick: () => props.onReset?.() },
    control: props.children,
    lines,
    rootRef: (element: HTMLDivElement | null) => {
      root.current = element;
      const outer = props.ref;
      if (typeof outer === 'function') outer(element);
      else if (outer) outer.current = element;
    },
    focusable,
    place: shell.place,
    setPlace: shell.setPlace,
    press: shell.press,
  });
}

export const ValueRow: ((props: ValueRowProps) => JSX.Element) & { Custom: (props: CustomRowProps) => JSX.Element } = Object.assign(ValueRowBase, {
  Custom: CustomRow,
});
