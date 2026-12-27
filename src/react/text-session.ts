'use client';
// Typing as one gesture. From the first change of a text to ↵ (or ⌘ ↵), ⇥, leaving its field or a press on anything
// that is not the typing's own (typing.ts), each change is an input and the end one commit; Esc, or the field going away,
// is its cancel; a text typed back to what it was is told as a cancel. Whatever elements the text is typed in (a row's
// field and the larger one beside it) share one session.
//
// What is typed is drawn from the session, not from what the application echoes of it: an echo that comes late, or
// changed, would move the caret. The application's value is drawn again when the session ends.
//
// An application ends the session itself by emptying the field: a message is sent by a key of its own, and the keyboard
// stays. An empty value that follows the last text it was told is no echo of the typing. Nothing is told of that end:
// what was typed is kept neither by ↵ nor by leaving, and is not put back. Any other text of the application's own waits
// for the end, as a changed echo does (keepEdits() makes one).
//
// While an input method is composing (a word half built from its keys) nothing is sent, kept or put back: the
// composition's end is the change.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useChoice } from './choice.ts';
import { registerField } from './fields.ts';
import { nextGesture } from './gesture.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { ValueEvents } from './types.ts';
import { useTyping } from './typing.ts';
import type { Controlled } from './value.ts';

export type Typed = HTMLInputElement | HTMLTextAreaElement;

type SessionProps = Controlled<string> & ValueEvents<string> & { label: string; mixed?: boolean };

type Session = {
  gesture: string;
  /** The value it began from (the commit's `from`), and the text drawn then: none when several things differ. */
  from: string;
  began: string;
  back: () => string;
  /** The text now, and the last one the application was told. */
  text: string;
  told: string | null;
  /** Several things differed as it began: any text typed is new to some of them, an empty one too. */
  mixed: boolean;
  /** The browser's undo has brought it back to where it began. */
  undone: boolean;
};

/** Whether there is something to keep or to put back. */
const changed = (now: Session | null): boolean => now !== null && (now.mixed ? now.told !== null && !now.undone : now.text !== now.began);

export type TextSession = {
  /** The text to draw. */
  text: string;
  /** Something is typed that is neither kept nor put back. */
  open(): boolean;
  /** The text changed to this. `composing`: it is an input method's, still being built; `undo`: by the browser's undo. */
  edit(text: string, composing?: boolean, undo?: boolean): void;
  composing(on: boolean): void;
  isComposing(): boolean;
  /** Ends it: one commit when the text differs, a cancel when it came back to what it was. */
  keep(): void;
  /** Esc: the text as it was. Says whether there was anything to put back. */
  putBack(): boolean;
  /** On each element the text is typed in: an undo key there is the application's when nothing is typed. */
  register(element: Typed | null): void;
};

/** `holds`: the elements that are the typing's own, a press on any other keeping what is typed (typing.ts). */
export function useTextSession(props: SessionProps, home: RefObject<Element | null>, holds: (at: Element) => boolean): TextSession {
  const { value: given, hold, commit } = useChoice<string>(props, home);
  const [, redraw] = useState(0);
  const session = useRef<Session | null>(null);
  const ime = useRef(false);
  /** Asked to keep in the middle of a composition: kept as it ends. */
  const keepAfter = useRef(false);
  const latest = useRef({ props, given });
  latest.current = { props, given };
  const listed = useTyping({ keep: () => own.keep(), holds });

  const tell = (): void => {
    const now = session.current;
    if (!now || now.told === now.text || (now.told === null && now.text === now.began)) return;
    now.told = now.text;
    latest.current.props.onInput?.(now.text, now.gesture);
  };
  const own: TextSession = {
    text: session.current?.text ?? (props.mixed ? '' : given),
    open: () => changed(session.current),
    edit(text, composing = false, undo = false) {
      const { props: p, given: from } = latest.current;
      session.current ??= { gesture: nextGesture('type'), from, began: p.mixed ? '' : from, back: hold.start(from), text: '', told: null, mixed: !!p.mixed, undone: false };
      session.current.text = text;
      session.current.undone = undo && text === session.current.began;
      listed.begin(home.current);
      redraw((n) => n + 1);
      if (!composing && !ime.current) tell();
    },
    composing(on) {
      ime.current = on;
      if (on) return;
      tell();
      if (keepAfter.current) own.keep();
    },
    isComposing: () => ime.current,
    keep() {
      keepAfter.current = ime.current;
      if (ime.current) return;
      const now = session.current;
      session.current = null;
      listed.end();
      if (!now) return;
      redraw((n) => n + 1);
      if (changed(now)) commit(now.text, now.from, now.gesture);
      else if (now.told !== null) latest.current.props.onCancel?.(now.back(), now.gesture);
    },
    putBack() {
      const now = session.current;
      session.current = null;
      listed.end();
      if (!now) return false;
      redraw((n) => n + 1);
      if (now.told !== null) latest.current.props.onCancel?.(now.back(), now.gesture);
      return changed(now);
    },
    register(element) {
      if (element) registerField(element, () => changed(session.current));
    },
  };
  // Emptied by the application while it is typed in. (A word being composed is not cut: it is told as it ends.)
  const was = useRef(props.value);
  useBrowserLayoutEffect(() => {
    const now = session.current;
    const echoed = Boolean(now?.told) && was.current === now?.told;
    was.current = props.value;
    if (!echoed || props.value !== '' || ime.current) return;
    session.current = null;
    listed.end();
    redraw((n) => n + 1);
  }, [props.value]);
  // The field gone with something typed: taken back, never kept half-done.
  const going = useRef(own);
  going.current = own;
  useEffect(() => () => void going.current.putBack(), []);
  return own;
}
