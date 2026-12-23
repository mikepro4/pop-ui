'use client';
// A colour in its row: the name, the chain when it follows a named colour, a field with the swatch and the colour's name
// or code that opens the picker beside it, and the key slot. `bare`, the field alone, for a place of its own (what
// Lights' renderColour asks for).
//
// A value that follows a named colour is drawn with the palette's colour of the moment, so a named colour changed moves
// it at once with no commit of its own. Everything the picker does is this value's own input, commit and cancel; so are
// a colour pasted, picked from the screen or unlinked, each one commit.
import {
  createElement as h,
  Fragment,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type Ref,
} from 'react';
import { parseColour, toHex } from '../colour/colour.ts';
import { announce } from './announce.ts';
import { keepPressKeys } from './button.ts';
import { caption, neverTheBrowsers, useChoice, useStanding, whyTip } from './choice.ts';
import { useColourMessages } from './colour-messages.ts';
import { codeOf, sameSeen, sayColour } from './colour-panel.ts';
import { PickerView, type ColourOffers } from './colour-picker.ts';
import { useTouchScope } from './density.ts';
import { nextGesture } from './gesture.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { followed, resolveColour, usePalette, type LinkedColour } from './palette-context.ts';
import { isMenuKey, placeAt, useOwnMenu, type OwnMenu } from './part-menu.ts';
import { joinRefs, type Anchor } from './parts.ts';
import { useScreenPick } from './screen-pick.ts';
import { Swatch } from './swatch.ts';
import type { GestureKind, ValueEvents } from './types.ts';
import type { Controlled, Keyed } from './value.ts';
import { ValueRow } from './value-row.ts';

export type ColourValueProps = Controlled<LinkedColour> &
  ValueEvents<LinkedColour> &
  ColourOffers & {
    /** Its name, and what its commits are called. */
    label: string;
    /** Its sentence, on a rest on the name. */
    about?: string;
    /** What Reset and a double-click on the name return to; left out, there is no reset. */
    resetValue?: LinkedColour;
    keyed?: Keyed;
    onKey?(): void;
    /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
    disabled?: boolean | string;
    error?: string;
    loading?: boolean;
    /** Its right-click menu; a default is given; false: none of its own (the browser's still never shows). */
    menu?: readonly MenuEntry[] | false;
    /** The field only, with no row: for a place of its own (Lights' renderColour). */
    bare?: boolean;
    ref?: Ref<HTMLDivElement>;
  };

/** What a part that holds the field asks of it from elsewhere (a stop of a gradient, by ↵ and I). Inside POP UI only. */
export type ColourHandle = {
  /** Opens the picker beside the field; the focus goes back to what had it. */
  open(): void;
  /** Closes the picker, as the colour it was opened for is gone. Whether it was open, and had the focus. */
  close(): boolean;
  /** Picks from the screen, or says that it cannot be done here. */
  pick(): void;
};

const sameColour = (a: LinkedColour, b: LinkedColour): boolean => a.value === b.value && a.link === b.link;

/**
 * The next copy or paste the browser makes of a key just pressed, wherever it says it happened (with no text chosen it
 * is told to the body, not to the field): the clipboard without asking for leave to read it. Let go of at the key's end.
 */
export function onClipboard(doc: Document, kind: 'copy' | 'paste', take: (event: ClipboardEvent) => void): void {
  const heard = (event: Event): void => {
    off();
    event.preventDefault();
    event.stopPropagation();
    take(event as ClipboardEvent);
  };
  const off = (): void => {
    doc.removeEventListener(kind, heard, true);
    doc.removeEventListener('keyup', off, true);
    doc.removeEventListener('keydown', off, true);
  };
  doc.addEventListener(kind, heard, true);
  doc.addEventListener('keyup', off, true);
  doc.addEventListener('keydown', off, true);
}

type FieldProps = {
  props: ColourValueProps;
  field: { current: HTMLButtonElement | null };
  /** The colour drawn, as text and as it is written; the name it follows. */
  shown: string;
  name: string | null;
  open: boolean;
  /** The bare field's own menu. */
  own: OwnMenu | null;
  press(how: 'pointer' | 'keys', at: number): void;
  onPointerDown(at: number): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void;
};

/** The well with the swatch and the name or the code: alone, or the control of a row, whose name it then takes. */
function Field(given: FieldProps): JSX.Element {
  const { props, field, shown, name, open, own } = given;
  const { label, mixed = false, error, loading = false, alpha = false, bare = false } = props;
  const messages = useMessages();
  const id = useId();
  const { row, off, reason, native, named, describedBy, keyed: rowKeyed } = useStanding(label, props.disabled, field);
  const touch = useTouchScope(() => field.current);
  const keyed = rowKeyed ?? (props.keyed && props.keyed !== 'none' ? props.keyed : undefined);
  const read = parseColour(shown);
  const share = alpha && !mixed && read && read.a < 1 ? `${Math.round(read.a * 100)}%` : null;
  const words = mixed ? messages.mixed : (name ?? (read ? codeOf(toHex({ ...read, a: 1 })) : shown));
  const why = error ?? reason;
  const ref = useMemo(() => joinRefs<HTMLButtonElement | null>((el) => void (field.current = el)), [field]);
  const root = {
    className: 'pu-colourvalue pu-field',
    'data-state': loading ? 'loading' : off ? 'disabled' : error ? 'error' : mixed ? 'mixed' : keyed === 'here' ? 'keyed' : keyed === 'some' ? 'between' : name ? 'linked' : 'rest',
    'data-keyed': keyed,
    'data-linked': name !== null || undefined,
    'data-bare': bare || undefined,
    'data-touch': touch || undefined,
  };
  if (loading) return h('div', { ...root, ref: bare ? props.ref : undefined }, h('div', { className: 'pu-colourvalue__still', role: 'status', 'aria-busy': true, ...named, 'aria-description': messages.loading }));
  const hold = own?.handlers;
  const button = h(
    'button',
    {
      ref,
      type: 'button',
      className: 'pu-colourvalue__field',
      // In a row of the consumer's its name is that row's; in its own, and alone, its label and the colour's.
      ...(row && bare ? { 'aria-labelledby': `${row.nameId} ${id}-words` } : { 'aria-label': `${label}: ${[words, share].filter(Boolean).join(', ')}` }),
      'aria-describedby': describedBy(bare && name !== null && `${id}-follows`, why && `${id}-why`),
      'aria-haspopup': 'dialog',
      'aria-expanded': open,
      'data-state': open ? 'open' : 'closed',
      'aria-disabled': (off && !native) || undefined,
      'aria-invalid': error ? true : undefined,
      disabled: native,
      ...(own ? { ...own.attributes, onPointerMove: hold!.onPointerMove, onPointerUp: hold!.onPointerUp, onPointerCancel: hold!.onPointerCancel, onPointerLeave: hold!.onPointerLeave, onContextMenu: hold!.onContextMenu } : { onContextMenu: neverTheBrowsers }),
      onPointerDown: (event: Parameters<OwnMenu['handlers']['onPointerDown']>[0]) => {
        given.onPointerDown(event.timeStamp);
        hold?.onPointerDown(event);
      },
      onClick: (event: { detail: number; timeStamp: number }) => {
        if (!off) given.press(event.detail === 0 ? 'keys' : 'pointer', event.timeStamp);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (own && isMenuKey(event) && own.opens('keyboard')) {
          event.preventDefault();
          own.show(placeAt(event.currentTarget), event.currentTarget);
          return;
        }
        given.onKeyDown(event);
        keepPressKeys(event);
      },
      onKeyUp: keepPressKeys,
    },
    h(Swatch, { value: read || !shown ? (read ? toHex(read) : '#000000') : shown, label: words, mixed, linked: name !== null }),
    h('span', { id: `${id}-words`, className: 'pu-colourvalue__words', 'data-quiet': mixed || undefined }, mixed || name !== null ? words : h('bdi', { dir: 'ltr' }, words)),
    share ? h('span', { className: 'pu-colourvalue__share' }, share) : null,
  );
  return h(
    'div',
    { ...root, ref: bare ? props.ref : undefined },
    whyTip(why, button, open),
    bare && name !== null ? h('span', { id: `${id}-follows`, hidden: true }, messages.linkedTo(name)) : null,
    caption(why, `${id}-why`, !!error),
  );
}

export function ColourValue(props: ColourValueProps): JSX.Element {
  return h(ColourValueBase, props);
}

/** ColourValue as a part that shows one colour of several in it holds it: a handle on it, which one it is now, what its picker
 *  stands beside (that part, so that it covers nothing of it), and its picker's sheet, told as it opens. */
export function ColourValueBase(
  props: ColourValueProps & { handle?: { current: ColourHandle | null }; subject?: string; beside?: Anchor; onSheet?: (sheet: HTMLElement) => () => void },
): JSX.Element {
  const { label, alpha = false, bare = false, resetValue } = props;
  const words = useColourMessages();
  const messages = useMessages();
  const around = usePalette();
  const palette = props.palette ?? around;
  const field = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const choice = useChoice<LinkedColour>(props, field);
  const given = choice.value;
  const shown = resolveColour(given, palette);
  const name = props.mixed ? null : (followed(given, palette)?.name ?? null);
  const off = !!props.disabled || !!props.loading;
  const latest = useRef({ given, shown, props });
  latest.current = { given, shown, props };
  const home = (): Document | undefined => field.current?.ownerDocument;

  /** One commit that is no picker's: a colour pasted, picked, unlinked or reset. False when there was none, or it was
   *  refused. */
  const keep = (next: LinkedColour, kind: GestureKind, called?: string): boolean => {
    const { given: from, props: p } = latest.current;
    if (p.disabled || p.loading || (!p.mixed && sameColour(next, from))) return false;
    return choice.commit(next, from, nextGesture(kind), called) !== false;
  };
  const take = (text: string, kind: GestureKind): void => {
    const read = parseColour(text);
    if (!read) {
      announce(words.notAColour, home());
      return;
    }
    const hex = toHex(alpha ? read : { ...read, a: 1 });
    // The colour it has already: nothing, whatever it is written as and whatever it follows.
    const now = parseColour(latest.current.shown);
    if (now && !latest.current.props.mixed && sameSeen(hex, toHex(now), alpha)) return;
    if (keep({ value: hex }, kind)) sayColour(hex, null, words, home());
  };
  const screen = useScreenPick(props.pickFromScreen, field, (text) => take(text, 'set'));
  const pick = (): void => {
    if (screen.can) screen.pick();
    else announce(words.cannotPick, home());
  };
  /** What is copied: the code of the colour drawn, with its opacity. */
  const code = (): string => {
    const read = parseColour(latest.current.shown);
    return read ? codeOf(toHex(read)) : latest.current.shown;
  };
  const clipboard = () => home()?.defaultView?.navigator.clipboard;
  const reset = (): void => {
    if (!resetValue) return;
    const said = messages.reset(label);
    if (keep(resetValue, 'reset', said)) announce(said, home());
  };
  const lines: MenuEntry[] = [
    { id: 'pick', label: words.pickFromScreen, keys: 'I', disabled: off || !screen.can, onSelect: pick },
    { id: 'copy', label: words.copyColour, keys: '⌘ C', disabled: !!props.loading || !!props.mixed, onSelect: () => void clipboard()?.writeText(code()).catch(() => undefined) },
    { id: 'paste', label: words.pasteColour, keys: '⌘ V', disabled: off, onSelect: () => void clipboard()?.readText().then((text) => take(text, 'menu')).catch(() => undefined) },
    ...(name !== null || resetValue ? [{ type: 'separator' } as const] : []),
    ...(name !== null
      ? [{ id: 'unlink', label: words.unlink, disabled: off, onSelect: () => {
          const read = parseColour(latest.current.shown);
          keep({ value: read ? toHex(read) : latest.current.shown }, 'menu', words.unlink);
        } }]
      : []),
    ...(resetValue ? [{ id: 'reset', label: messages.resetToDefault, disabled: off || (!props.mixed && sameColour(given, resetValue)), onSelect: reset }] : []),
  ];
  const menu = props.menu === undefined ? lines : props.menu;
  const own = useOwnMenu(field, bare ? menu : [], 'value', { name: label });

  // Its field, pressed while the picker is open, is outside it: that press has closed it by the time the button hears
  // it, and the click that follows is the same press, not another.
  const closedAt = useRef(Number.NEGATIVE_INFINITY);
  const closedIt = useRef(false);
  const press = (how: 'pointer' | 'keys'): void => {
    const closed = closedIt.current && how === 'pointer';
    closedIt.current = false;
    if (closed) return;
    // What it was opened from has the keyboard, to be given it back (Safari gives a pressed button none).
    if (!open) field.current?.focus({ preventScroll: true });
    setOpen(!open);
  };
  const close = (): boolean => {
    const at = home()?.activeElement;
    setOpen(false);
    return open && (!at || at === home()?.body || at.closest('.pu-popover, .pu-sheet') !== null);
  };
  if (props.handle) props.handle.current = { open: () => setOpen(true), close, pick };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const doc = home();
    if (!doc || off || event.repeat) return;
    const os = keyboardOf(doc);
    const is = (keys: string): boolean => matchKeys(event.nativeEvent, keys, os);
    if (is('I')) {
      event.preventDefault();
      event.stopPropagation();
      pick();
    } else if (is('K') && bare && props.onKey) {
      event.preventDefault();
      event.stopPropagation();
      props.onKey();
    } else if (is('⌘ C') || is('⌘ V')) {
      // The key is the colour's: an application's own Copy or Paste does not also run.
      event.stopPropagation();
      if (is('⌘ V')) onClipboard(doc, 'paste', (e) => take(e.clipboardData?.getData('text/plain') ?? '', 'key'));
      else if (!props.mixed) onClipboard(doc, 'copy', (e) => e.clipboardData?.setData('text/plain', code()));
    }
  };

  // What a cancel of the picker's hands back is decided as its gesture begins, by the hold (commit-hold.ts): the picker
  // reads the same choice, so it is right as it comes.
  const drawn = h(Field, {
    props,
    field,
    shown,
    name,
    open,
    own: bare ? own : null,
    press,
    onPointerDown: (at) => {
      closedIt.current = at <= closedAt.current;
    },
    onKeyDown,
  });
  const picker = h(PickerView, {
    choice,
    label,
    subject: props.subject,
    onSheet: props.onSheet,
    open: open && !off,
    onOpenChange: (next) => {
      if (!next) closedAt.current = performance.now();
      setOpen(next);
    },
    anchor: props.beside ?? field,
    palette,
    used: props.used,
    recent: props.recent,
    alpha,
    mixed: props.mixed,
    pickFromScreen: props.pickFromScreen,
    onInput: (value, gesture) => latest.current.props.onInput?.(value, gesture),
    onCancel: (from, gesture) => latest.current.props.onCancel?.(from, gesture),
  });
  // What happens in the picker is its own: nothing of it reaches the field's place through React's tree.
  const inside = h(Fragment, null, drawn, picker, bare ? own.menu : null);
  if (bare) return inside;
  return h(ValueRow.Custom, {
    label,
    ...(props.about ? { about: props.about } : {}),
    ...(props.keyed ? { keyed: props.keyed } : {}),
    ...(props.onKey ? { onKey: props.onKey } : {}),
    ...(name !== null ? { linked: name } : {}),
    ...(resetValue ? { changed: !!props.mixed || !sameColour(given, resetValue), onReset: reset } : {}),
    ...(props.disabled ? { disabled: props.disabled } : {}),
    menu,
    ...(props.ref ? { ref: props.ref } : {}),
    children: inside,
  });
}
