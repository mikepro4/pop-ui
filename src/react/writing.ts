'use client';
// How a text is typed in, whatever it is drawn as (a field, an area, words on a picture): the session with its keys, its
// menu and the ways it is left. The keys a text needs are its own: none of them reaches an application's own keys while a
// person types. A right click is the text's menu, never the browser's.
import { useContext, useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react';
import { neverTheBrowsers } from './choice.ts';
import { fieldLines } from './field-commands.ts';
import { useFrameMessages } from './frame-messages.ts';
import { keyTiles, useKeyPlatform } from './key-hint.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { controlAt, MenuHostContext } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, partMenu, placeAt, type MenuPlace } from './part-menu.ts';
import { goesNoFurther } from './parts.ts';
import type { RowAround } from './row-context.ts';
import { isMethodKey, keepsKey } from './text-keys.ts';
import { useTextSession, type TextSession, type Typed } from './text-session.ts';
import type { ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';

/** What is typed in, and the well round it, which is the typing's own as well. */
const [INPUTS, WELLS] = ['.pu-textfield__input, .pu-textarea__input, .pu-textinplace__input', '.pu-textfield__well, .pu-textarea__well, .pu-textinplace'];

export type Writing = {
  session: TextSession;
  /** What a text is typed in: its value, its changes, its keys and the ways it is left. */
  bind: {
    value: string;
    onChange(event: ChangeEvent<Typed>): void;
    onCompositionStart(): void;
    onCompositionEnd(): void;
    onKeyDown(event: ReactKeyboardEvent<Typed>): void;
    onBlur(event: FocusEvent<Typed>): void;
  };
  /** On what surrounds the field: a right click is the text's menu, never the browser's. */
  onContextMenu(event: ReactMouseEvent<HTMLElement>): void;
  menu: ReactElement | null;
};

type WritingOptions = {
  field: { current: Typed | null };
  /** The row it stands in. */
  row: RowAround | null;
  off: boolean;
  /** ↵ and ⌘ ↵, before the field's own: true when it was used. */
  onEnter(event: ReactKeyboardEvent<Typed>): boolean;
  /** Esc, before the field's own. */
  onEsc?(): boolean;
  /** The text an element's change makes, when it is not simply what the element holds. */
  read?(element: Typed): string;
  /** The focus leaving this session's elements for another of them. */
  stays(to: EventTarget | null): boolean;
  /** The surface of the larger field, while it is open. */
  larger?(): Element | null | undefined;
  /** The text was left, and what was typed in it is kept. Not where the window alone was left. */
  onLeft?(): void;
};

/** Whether the keyboard has gone from a text into a menu over it: a list of lines, or the sheet that holds them under a
 *  finger. Any other sheet is elsewhere, the one the text stands in and one beside it or under it alike. */
function overIt(to: Element | null, text: Element): boolean {
  if (!to || typeof to.closest !== 'function') return false;
  const sheet = to.closest('.pu-sheet-layer');
  const over = to.closest('[data-pu-menu]') ?? (sheet?.querySelector('[data-pu-menu]') ? sheet : null);
  return Boolean(over && !over.contains(text));
}

/** A text's session with its keys, its menu and the ways it is left. */
export function useWriting(props: Controlled<string> & ValueEvents<string> & { label: string; mixed?: boolean }, options: WritingOptions): Writing {
  const { field, row } = options;
  const inRow = row !== null;
  const session = useTextSession(props, field, (at) => {
    const text = field.current;
    if (!text) return false;
    if (overIt(at, text) || latest.current.larger?.()?.contains(at)) return true;
    // The well: its icon, its unit, its own buttons. A control the application put at its end is another.
    const end = at.closest('.pu-textfield__trailing');
    return Boolean(text.closest(WELLS)?.contains(at)) && !end?.contains(controlAt(at));
  });
  const host = useContext(MenuHostContext);
  const messages = useMessages();
  const words = useFrameMessages();
  const platform = useKeyPlatform();
  const [place, setPlace] = useState<{ at: MenuPlace; field: Typed; lines: ReturnType<typeof fieldLines> } | null>(null);
  // An undo of the browser's in this session: its redo is the field's too.
  const undone = useRef(false);

  const left = (element: Typed): void => {
    session.keep();
    if (element.ownerDocument.activeElement !== element) latest.current.onLeft?.();
  };

  // A menu opened over the text takes the keyboard and gives it back: the session goes on. Unless a press, or the
  // keyboard, goes elsewhere meanwhile: then the text was left, and is kept.
  const waiting = useRef<(() => void) | null>(null);
  const wait = (element: Typed): void => {
    waiting.current?.();
    const doc = element.ownerDocument;
    const heard = (event: Event): void => {
      const to = event.target as Element | null;
      if (event.type === 'pointerdown' && to === element) return;
      if (overIt(to, element)) return;
      waiting.current?.();
      if (to !== element && !latest.current.stays(to)) left(element);
    };
    doc.addEventListener('pointerdown', heard, true);
    doc.addEventListener('focusin', heard, true);
    waiting.current = () => {
      doc.removeEventListener('pointerdown', heard, true);
      doc.removeEventListener('focusin', heard, true);
      waiting.current = null;
    };
  };
  const latest = useRef(options);
  latest.current = options;
  useEffect(() => () => waiting.current?.(), []);

  // A line of the row's menu begins from what was typed: it is kept first. (Read as the line runs.)
  const settle = useRef(session.keep);
  settle.current = session.keep;
  useEffect(() => {
    const typing = row?.typing;
    if (!typing) return;
    const own = (): void => settle.current();
    typing.add(own);
    return () => void typing.delete(own);
  }, [row?.typing]);
  // Turned off while it is typed in: what was typed is put back.
  useEffect(() => {
    if (options.off) session.putBack();
  }, [options.off]);

  const openMenu = (at: MenuPlace, element: Typed): void => {
    const lines = fieldLines(element, words, () => words.pasteByKeys(keyTiles('⌘ V', platform).join(' ')));
    const more = row?.lines() ?? [];
    setPlace({ at, field: element, lines: more.length ? [...lines, { type: 'separator' }, ...more] : lines });
  };

  const onKeyDown = (event: ReactKeyboardEvent<Typed>): void => {
    const element = event.currentTarget;
    const { key } = event;
    if (isMethodKey(event.nativeEvent) || session.isComposing()) {
      goesNoFurther(event);
      return;
    }
    if (isMenuKey(event)) {
      if (host) return;
      event.preventDefault();
      event.stopPropagation();
      openMenu(placeAt(element), element);
      return;
    }
    if (key === 'Enter' && latest.current.onEnter(event)) {
      goesNoFurther(event);
      return;
    }
    if (key === 'Escape') {
      const used = latest.current.onEsc?.() || session.putBack();
      // Nothing to put back: in a row the Esc leaves the field; in a form it is the surface's round it.
      if (!used && !inRow) return;
      event.preventDefault();
      event.stopPropagation();
      if (inRow) element.blur();
      else if (used) queueMicrotask(() => element.ownerDocument.activeElement === element && element.select());
      return;
    }
    const { nativeEvent: press } = event;
    const os = keyboardOf(element.ownerDocument);
    const redo = matchKeys(press, '⇧ ⌘ Z', os) || (os !== 'mac' && matchKeys(press, '⌘ Y', os));
    if (redo || matchKeys(press, '⌘ Z', os)) {
      // The browser undoes the typing first; with nothing typed the key is the application's.
      if (session.open() || (redo && undone.current)) goesNoFurther(event);
      return;
    }
    if (keepsKey(press, os)) goesNoFurther(event);
  };

  return {
    session,
    bind: {
      value: session.text,
      onChange(event) {
        const native = event.nativeEvent as InputEvent;
        undone.current = native.inputType === 'historyUndo';
        const element = event.currentTarget;
        session.edit(latest.current.read?.(element) ?? element.value, native.isComposing, undone.current);
        // Filled while nobody is in it (a browser's autofill): there is no leaving to wait for.
        if (element.ownerDocument.activeElement !== element && !waiting.current) session.keep();
      },
      onCompositionStart: () => session.composing(true),
      onCompositionEnd: () => session.composing(false),
      onKeyDown,
      onBlur(event) {
        const to = event.relatedTarget as Element | null;
        if (latest.current.stays(to)) return;
        if (overIt(to, event.currentTarget)) wait(event.currentTarget);
        else left(event.currentTarget);
      },
    },
    onContextMenu(event) {
      if (host || event.defaultPrevented) return;
      const element = event.target as Element;
      if (!element.matches(INPUTS)) {
        neverTheBrowsers(event);
        return;
      }
      // A finger's hold in a text is the system's: its loupe, its handles and its own bar.
      const kind = (event.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
      if (kind === 'touch' || kind === 'pen') return;
      event.preventDefault();
      openMenu({ x: event.clientX, y: event.clientY, how: 'pointer' }, element as Typed);
    },
    menu: place ? partMenu(place.lines, place.at, messages.menuOf(words.text), place.field, () => setPlace(null)) : null,
  };
}
