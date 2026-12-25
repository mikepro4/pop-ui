'use client';
// ValueRow: one row for every value. Its name (which scrubs, resets on a double-click and opens the value's menu on a
// right click), a chain when it follows a variable, its control, and the key slot, whose column is kept on every
// row, used or not. One anatomy for every value an editor shows, at a desk and under a finger.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  type SyntheticEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { Dial } from './dial.ts';
import { FoundContext, marked, useFoundIn } from './found-words.ts';
import { KeyListens, Keyframe } from './keyframe.ts';
import { HeldValues, heldInOrder, type HeldValue } from './held-values.ts';
import { useLanguage } from './language.ts';
import { heardIn, hearKeys } from './layers.ts';
import { askKeys } from './match-keys.ts';
import { isOff, type MenuEntry, type MenuItem } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import type { Messages } from './messages.ts';
import { joinRefs } from './parts.ts';
import { RowContext, type RowAround, type RowPart } from './row-context.ts';
import { Sheet } from './sheet.ts';
import { Tooltip, type TooltipLine } from './tooltip.ts';
import type { LongPressHandlers } from './use-long-press.ts';
import { useOwnMenu, type OwnMenu } from './part-menu.ts';
import { typedFieldAt } from './menu-host.ts';
import { decimalsOf, precisionOf, writeValue } from './sums.ts';
import {
  drawValue,
  isMenuKey,
  placeAt,
  useFieldTyping,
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
  /** Not its reset value: the name in ink 1. Default: value !== resetValue, where there is one. */
  changed?: boolean;
  /** Its right-click menu; a default is given; false: none of its own (the browser's still never shows). */
  menu?: readonly MenuEntry[] | false;
  /** The control on its own line under the name. */
  stacked?: boolean;
  disabled?: boolean | string;
};

export type ValueRowProps = ValueProps &
  Omit<RowParts, 'label' | 'keyed' | 'disabled'> & {
    /** Under the touch scope a tap on the row (but its key slot) opens the Dial in a sheet. Default true. */
    dial?: boolean;
    /** The values of several things at once, each with how many hold it: two or more are drawn under the control, the most
     *  first, those past three under "5 more", and the control is then `mixed`. One, or none: the row is as ever. */
    held?: readonly HeldValue<number>[];
    /** A press on one of them: the value to keep. Left out, they are read and not pressed. */
    onKeep?(value: number): void;
  };

export type { HeldValue } from './held-values.ts';

/** The same housing for a control that is not a number (a choice, a select, a colour). */
export type CustomRowProps<T = unknown> = RowParts & {
  onReset?: () => void;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  /** The values of several things at once, as on a number's row; `mixed` on the control inside is yours to say. */
  held?: readonly HeldValue<T>[];
  /** A press on one of them: the value to keep. Left out, they are read and not pressed. */
  onKeep?(value: T): void;
};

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
  rootRef?: Ref<HTMLDivElement> | undefined;
  /** Where focus goes back to after the menu, and where ⇧ F10 opens it. */
  focusable: () => HTMLElement | null;
  /** Its menu: a right click, or a finger or a pen held still, ⇧ F10 or the Menu key; a provider's when inside one. */
  own: OwnMenu;
  /** Whether a press or a key lands in a text field being typed in (a field, not the row). */
  field: ReturnType<typeof useFieldTyping>;
  /** Under a finger, a tap on the row (but its key slot): the Dial in a sheet. */
  tap?: ((event: ReactMouseEvent<HTMLElement>) => void) | undefined;
  /** The row in its one-line touch form, whose tap opens the Dial. */
  dial?: boolean;
  /** In that form, which draws the value and not its control: what is wrong, or why it is off, written under the name. */
  why?: string | undefined;
  /** K with the keyboard on the control is the row's key (a number's track calls it itself). */
  keysControl?: boolean;
  /** Under the control: the values of several things at once. */
  held?: ReactNode;
  /** Drawn after the row: the sheet with its Dial. */
  extra?: ReactNode;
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

/** Listens for K anywhere while the pointer is over the row, but for one that a layer over the row keeps; a key typed into a text
 *  field stays the field's. */
function useKeyUnderPointer(onKey: (() => void) | undefined, off: boolean) {
  const stop = useRef<(() => void) | undefined>(undefined);
  const latest = useRef(onKey);
  latest.current = onKey;
  const leave = () => {
    stop.current?.();
    stop.current = undefined;
  };
  useEffect(() => leave, []);
  return {
    onPointerEnter: ({ currentTarget: row }: { currentTarget: Element }) => {
      if (off || !latest.current) return;
      leave();
      const doc = row.ownerDocument;
      stop.current = hearKeys(doc, (key) => {
        if (key.repeat || key.defaultPrevented || !askKeys(key, doc)('K')) return;
        const target = key.target as HTMLElement | null;
        if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
        if (!heardIn(doc, key, target)(row)) return;
        key.preventDefault();
        latest.current?.();
      });
    },
    onPointerLeave: leave,
  };
}

/** K with nothing held beside it, anywhere but in text being typed or a native list, which take the letter. */
function isRowKey(event: ReactKeyboardEvent<HTMLElement>): boolean {
  const target = event.target as Element;
  return !event.repeat && target.localName !== 'select' && !typedFieldAt(target) && askKeys(event.nativeEvent, target.ownerDocument)('K');
}

/** Looked for inside a row's control: what stands there is no result. */
const NOTHING: readonly string[] = [];

function drawRow(shell: Shell): JSX.Element {
  const { parts, state, changed, messages, nameId, aboutId, said, name, control, own, field } = shell;
  const press = own.handlers;
  const keyed = parts.keyed ?? 'none';
  const off = !!parts.disabled;
  const hover = useKeyUnderPointer(parts.onKey, off);
  const found = useFoundIn(parts.label);
  const slot =
    parts.onKey || keyed !== 'none'
      ? h(
          KeyListens.Provider,
          { value: !!parts.onKey && !off },
          h(Keyframe, {
            state: keyed,
            label: parts.label,
            disabled: off || !parts.onKey,
            ...(parts.onKey ? { onToggle: parts.onKey } : {}),
          }),
        )
      : null;
  // The name's tooltip: the name, then K beside what it does when the slot is there to press, then the sentence, then
  // why it is disabled. Not while the value is being changed.
  const tipLines: TooltipLine[] = [];
  if (parts.onKey && !off) tipLines.push({ words: keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe, keys: 'K' });
  if (parts.about) tipLines.push(parts.about);
  const reason = typeof parts.disabled === 'string' ? parts.disabled : undefined;
  if (reason) tipLines.push(reason);
  const busy = state === 'scrubbing' || state === 'dragging';
  // A row hears only what happens inside it: the menus it holds (its diamond's) are drawn elsewhere in the page, and
  // what happens in them is theirs.
  const inside = (event: SyntheticEvent<HTMLElement>): boolean => event.currentTarget.contains(event.target as Node);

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
        'data-stacked': parts.stacked && !shell.dial ? '' : undefined,
        'data-disabled': off ? '' : undefined,
        'data-dial': shell.dial ? '' : undefined,
        ...own.attributes,
        onClick: shell.tap
          ? (event: ReactMouseEvent<HTMLElement>) => {
              if (inside(event) && !(event.target as Element).closest?.('.pu-value-row__key, .pu-held')) shell.tap?.(event);
            }
          : undefined,
        onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
          // In a text field being typed in, inside a provider, the provider's menu holds the field's lines and then the
          // row's; outside one the menu keys open the row's (the keyboard's only way to it).
          if (!inside(event) || event.defaultPrevented) return;
          if (shell.keysControl && parts.onKey && !off && isRowKey(event)) {
            event.preventDefault();
            parts.onKey();
            return;
          }
          if (!isMenuKey(event) || (own.joined && field.typing(event))) return;
          const at = shell.focusable() ?? event.currentTarget;
          if (!own.opens('keyboard', at)) return;
          event.preventDefault();
          own.show(placeAt(at), at);
        },
        onPointerDownCapture: field.onPointerDownCapture,
        onPointerDown: (event: Parameters<LongPressHandlers['onPointerDown']>[0]) => inside(event) && !field.typing(event) && press.onPointerDown(event),
        onPointerMove: (event: Parameters<LongPressHandlers['onPointerMove']>[0]) => inside(event) && press.onPointerMove(event),
        onPointerUp: (event: Parameters<LongPressHandlers['onPointerUp']>[0]) => inside(event) && press.onPointerUp(event),
        onPointerCancel: (event: Parameters<LongPressHandlers['onPointerCancel']>[0]) => inside(event) && press.onPointerCancel(event),
        onContextMenu: (event: Parameters<LongPressHandlers['onContextMenu']>[0]) => inside(event) && !field.typing(event) && press.onContextMenu(event),
        // The hook's leave stops a hold being timed; the row's own leave stops listening for K.
        onPointerLeave: (event: Parameters<LongPressHandlers['onPointerLeave']>[0]) => {
          press.onPointerLeave(event);
          hover.onPointerLeave();
        },
        onPointerEnter: hover.onPointerEnter,
      },
      h(
        'div',
        { className: 'pu-value-row__grid' },
        h(
          'span',
          { className: 'pu-value-row__head' },
          h(Tooltip, {
            label: parts.label,
            more: tipLines,
            kind: 'label',
            // Beside the name at the line's start, away from the row's control (the left, or the right in a row that
            // reads right to left: never over the row above, nor over its own control); without room there, below it.
            side: 'start',
            fallback: 'bottom',
            align: 'start',
            disabled: busy,
            children: h('span', { className: 'pu-value-row__name', id: nameId, 'data-found': found.length ? '' : undefined, ...name }, found.length
              ? // In pieces for the eye alone: for a reader the name is still one name.
                h('span', { className: 'pu-value-row__word' }, h('span', { className: 'pu-value-row__whole' }, parts.label), h('span', { 'aria-hidden': true }, marked(parts.label, found, 'span', 'pu-value-row__found')))
              : h('span', { className: 'pu-value-row__word' }, parts.label)),
          }),
          parts.linked
            ? h(Tooltip, { label: messages.linkedTo(parts.linked), kind: 'label', children: h('span', { className: 'pu-value-row__link', 'aria-hidden': true }, chain()) })
            : null,
          parts.about ? h('span', { className: 'pu-value-row__about', 'aria-hidden': true }, parts.about) : null,
          shell.why ? h('span', { className: 'pu-value-row__why', 'aria-hidden': true }, shell.why) : null,
        ),
        h('span', { className: 'pu-value-row__control' }, h(FoundContext.Provider, { value: NOTHING }, control)),
        h('span', { className: 'pu-value-row__key' }, slot),
      ),
      shell.held ?? null,
      said ? h('span', { id: aboutId, hidden: true }, said) : null,
    ),
    own.menu,
    shell.extra ?? null,
  );
}

/**
 * The row's menu: its lines, opened by a right click, a finger or a pen held still, ⇧ F10 or the Menu key (main's
 * useLongPress), and given to a context-menu provider as a value's when there is one. The diamond has a menu of its own,
 * and answers a press on it first.
 */
function useRowMenu(element: RefObject<HTMLDivElement | null>, lines: readonly MenuEntry[] | false, label: string, focusable: () => HTMLElement | null, number: boolean, beforeHold?: () => void): OwnMenu {
  return useOwnMenu(element, lines, 'value', {
    name: label,
    // A number's row is the value wherever it is pressed; a row of the consumer's own control leaves its control's
    // text field, and a thing the registry names inside it, to the provider. A text field of either being typed in
    // gets the field's lines and then the row's.
    ownFields: number,
    fields: true,
    before: (how) => {
      if (how === 'touch') beforeHold?.();
    },
    from: focusable,
  });
}

/** A number on a row: the name scrubs it, the slot keys it. */
function ValueRowBase(given: ValueRowProps): JSX.Element {
  const messages = useMessages();
  const locale = useLanguage();
  const held = heldInOrder(given.held);
  const props = held.length > 1 && !given.mixed ? { ...given, mixed: true } : given;
  const nameId = useId();
  const aboutId = useId();
  const reasonId = useId();
  const menuOff = props.menu === false;
  const control = useValueControl(props);
  const { v, value } = control;
  const changed = props.changed ?? (Number.isFinite(props.resetValue) && value !== props.resetValue);
  // Under a finger, with the dial (the default): one 52 px line whose tap opens the Dial in a sheet. Known after the
  // first render, so a server and the browser's first render draw the desk's form.
  const rowEl = useRef<HTMLDivElement | null>(null);
  const readout = useRef<HTMLButtonElement | null>(null);
  const touch = useTouchScope(() => rowEl.current);
  const dialForm = touch && props.dial !== false;
  const [dialOpen, setDialOpen] = useState(false);
  const focusable = () =>
    (dialForm ? readout.current : (control.well.current?.querySelector<HTMLElement>('input') ?? control.well.current)) as HTMLElement | null;
  const home = () => control.well.current?.ownerDocument;

  const base = valueLines(props, control, home);
  const keyLine: MenuEntry[] = props.onKey
    ? [{ id: 'key', label: props.keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe, keys: 'K', disabled: !!props.disabled, onSelect: props.onKey }]
    : [];
  const lines: readonly MenuEntry[] = Array.isArray(props.menu) ? props.menu : [base.reset, ...keyLine, { type: 'separator' }, base.copy, base.paste];
  // After a hold the press under it is no longer a scrub, nor a press that focuses the field.
  const own = useRowMenu(rowEl, menuOff ? false : lines, props.label, focusable, true, () => v.cancel());
  const field = useFieldTyping(() => control.well.current?.querySelector<HTMLElement>('input'));

  let state: ValueState = valueState(props, v);
  if (state === 'rest' && props.linked) state = 'linked';
  if (state === 'rest' && changed) state = 'overridden';

  const off = !!props.disabled || !!props.loading;
  const name = off || dialForm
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
        if ((own.joined && typedFieldAt(element)) || !own.opens('keyboard', element)) return false;
        own.show(placeAt(element), element);
        return true;
      },
    },
    { reason: reasonId },
  );
  const unit = props.unit && !props.mixed ? h('span', { className: 'pu-value-row__unit', 'aria-hidden': true }, props.unit) : null;
  const readout$ = h(
    'button',
    {
      ref: readout,
      type: 'button',
      className: 'pu-value-row__readout',
      ...pressKeys,
      'aria-label': `${props.label}: ${v.said}`,
      'aria-describedby': said ? aboutId : undefined,
      'aria-haspopup': 'dialog',
      'aria-expanded': dialOpen,
      'aria-disabled': off || undefined,
    },
    h('span', { className: 'pu-value-row__figure' }, props.mixed ? messages.mixed : v.shown || '–'),
    unit,
  );
  const dialSheet = dialForm
    ? h(Sheet, {
        modal: true,
        closable: true,
        detents: ['fit'],
        detent: dialOpen ? 'fit' : 'closed',
        onDetent: (d) => {
          if (d === 'closed') setDialOpen(false);
        },
        title: props.label,
        children: h(Dial, {
          label: props.label,
          value,
          step: props.step,
          resetValue: props.resetValue,
          ...(props.min !== undefined ? { min: props.min } : {}),
          ...(props.max !== undefined ? { max: props.max } : {}),
          ...(props.unit !== undefined ? { unit: props.unit } : {}),
          ...(props.units !== undefined ? { units: props.units } : {}),
          ...(props.precision !== undefined ? { precision: props.precision } : {}),
          ...(props.format !== undefined ? { format: props.format } : {}),
          ...(props.about !== undefined ? { about: props.about } : {}),
          ...(props.keyed !== undefined ? { keyed: props.keyed } : {}),
          ...(props.onKey ? { onKey: props.onKey } : {}),
          ...(props.mixed ? { mixed: true } : {}),
          ...(props.disabled ? { disabled: props.disabled } : {}),
          ...(props.onInput ? { onInput: props.onInput } : {}),
          onCommit: control.commit,
          onCancel: control.cancel,
          ...(!own.opens('touch')
            ? {}
            : {
                onMenu: () => {
                  const at = rowEl.current?.ownerDocument.activeElement;
                  const box = (at instanceof Element ? at : readout.current)?.getBoundingClientRect();
                  if (box) own.show({ x: box.left, y: box.bottom + 4, how: 'hold' }, rowEl.current);
                },
              }),
        }),
      })
    : null;
  return drawRow({
    parts,
    state,
    changed,
    messages,
    nameId,
    aboutId,
    said,
    name,
    control: dialForm ? readout$ : drawn,
    rootRef: rowEl,
    focusable,
    own,
    field,
    dial: dialForm,
    why: dialForm ? (props.error ?? (typeof props.disabled === 'string' ? props.disabled : undefined)) : undefined,
    held: given.held
      ? h(HeldValues<number>, {
          label: props.label,
          held,
          busy: v.scrubbing || v.dragging,
          off,
          write: (n) => {
            const written = props.format ? props.format(n) : writeValue(n, { locale, decimals: decimalsOf(props.step), precision: props.precision ?? precisionOf(props.step) });
            return props.unit ? `${written}${/^[%°]/.test(props.unit) ? '' : ' '}${props.unit}` : written;
          },
          onKeep: props.onKeep,
          focusable,
        })
      : null,
    // The readout is what opened the Dial (a tap on the name lands on nothing that takes focus): focus goes back to it.
    tap:
      dialForm && !off
        ? () => {
            readout.current?.focus({ preventScroll: true });
            setDialOpen(true);
          }
        : undefined,
    extra: dialSheet,
  });
}

/** One step of the way to a line: its id, and which it is of the lines of its level that share that id. */
type Step = { id: string; nth: number; of: number };

const sharing = (entries: readonly MenuEntry[], id: string): MenuItem[] => entries.filter((entry): entry is MenuItem => !('type' in entry) && entry.id === id);

/**
 * The line at the end of a way through a menu and its submenus: ids are a level's own, so two submenus may each hold an
 * "auto". Nothing when the way is not there any more, or as many lines no longer share an id as did.
 */
function lineAt(entries: readonly MenuEntry[], way: readonly Step[]): MenuItem | undefined {
  let level: readonly MenuEntry[] = entries;
  let found: MenuItem | undefined;
  for (const { id, nth, of } of way) {
    const same = sharing(level, id);
    found = same.length === of ? same[nth] : undefined;
    if (!found) return undefined;
    level = found.items ?? [];
  }
  return found;
}

/** The row's housing around a control of your own: the name resets it on a double-click and scrubs nothing. */
function CustomRow<T = unknown>(props: CustomRowProps<T>): JSX.Element {
  const messages = useMessages();
  const nameId = useId();
  const aboutId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const changed = !!props.changed;
  const keyLine: MenuEntry[] = props.onKey
    ? [{ id: 'key', label: props.keyed === 'here' ? messages.deleteKeyframe : messages.addKeyframe, keys: 'K', disabled: !!props.disabled, onSelect: props.onKey }]
    : [];
  // A text field of the row may be being typed in as the menu opens over it: a line of the row's begins from what was
  // typed, so that is committed first, as its own step.
  const [typing] = useState<RowAround['typing']>(() => new Set());
  const settled = (entries: readonly MenuEntry[], above: readonly Step[] = []): readonly MenuEntry[] =>
    entries.map((entry) => {
      if ('type' in entry) return entry;
      const same = sharing(entries, entry.id);
      const way = [...above, { id: entry.id, nth: same.indexOf(entry), of: same.length }];
      const run = (): void => {
        // The commit is drawn before the line runs, and the line that runs is the one drawn then: a callback made
        // before it would still hold the value from before.
        flushSync(() => {
          for (const keep of typing) keep();
        });
        const now = lineAt(latestEntries.current, way) ?? entry;
        if (!isOff(now)) now.onSelect?.();
      };
      return { ...entry, ...(entry.onSelect ? { onSelect: run } : {}), ...(entry.items ? { items: settled(entry.items, way) } : {}) };
    });
  const entries: readonly MenuEntry[] = Array.isArray(props.menu)
    ? props.menu
    : [{ id: 'reset', label: messages.resetToDefault, disabled: !!props.disabled || !props.onReset, onSelect: () => props.onReset?.() }, ...keyLine];
  const latestEntries = useRef(entries);
  latestEntries.current = entries;
  const lines = settled(entries);
  const off = !!props.disabled;
  let state: ValueState = off ? 'disabled' : props.keyed === 'here' ? 'keyed' : props.keyed === 'some' ? 'between' : 'rest';
  if (state === 'rest' && props.linked) state = 'linked';
  if (state === 'rest' && changed) state = 'overridden';
  const focusable = () => root.current?.querySelector<HTMLElement>('.pu-value-row__control :is(input, button, select, textarea, [tabindex]:not([tabindex="-1"]))') ?? null;
  // A number part of POP UI's in the row (useInRow): its numbers are the row's value, a finger's hold that opens the
  // row's menu takes back what the press under it began, and under a finger a tap on the row may open its Dial.
  const [part, setPart] = useState<RowPart | null>(null);
  const own = useRowMenu(root, props.menu === false ? false : lines, props.label, focusable, part !== null, () => part?.release());
  // A text field of the consumer's control is always a field; a number of a part's is one while it is being typed in.
  const field = useFieldTyping((at) => at?.closest?.('.pu-value[data-in-row]')?.querySelector('input'));
  // What a control of POP UI's reads of the row it stands in: its name, what the row says, keyed, off, its menu, its key.
  const said = describe(props, changed, messages);
  const latestLines = useRef(lines);
  latestLines.current = props.menu === false ? [] : lines;
  const { keyed = 'none', disabled = false } = props;
  const says = said !== '';
  const latestKey = useRef(props.onKey);
  latestKey.current = props.onKey;
  const around = useMemo<RowAround>(
    () => ({ nameId, saidId: says ? aboutId : undefined, keyed, disabled, lines: () => latestLines.current, typing, onKey: () => latestKey.current?.(), hold: setPart }),
    [nameId, aboutId, says, keyed, disabled, typing],
  );
  return drawRow({
    parts: props,
    state,
    changed,
    messages,
    nameId,
    aboutId,
    said,
    keysControl: true,
    name: off || !props.onReset ? {} : { onDoubleClick: () => props.onReset?.() },
    control: h(RowContext.Provider, { value: around }, props.children),
    dial: !!part?.open,
    tap: part?.open && !off ? () => part.open?.() : undefined,
    held: props.held ? h(HeldValues<T>, { label: props.label, held: heldInOrder(props.held), busy: false, off, write: String, onKeep: props.onKeep, focusable }) : null,
    rootRef: joinRefs<HTMLDivElement | null>(root, props.ref),
    focusable,
    own,
    field,
  });
}

export const ValueRow: ((props: ValueRowProps) => JSX.Element) & { Custom: <T = unknown>(props: CustomRowProps<T>) => JSX.Element } = Object.assign(ValueRowBase, {
  Custom: CustomRow,
});
