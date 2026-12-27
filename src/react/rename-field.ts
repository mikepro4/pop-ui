'use client';
// A name typed in place (a layer's, a thing of one's own in the library browser): the field stands where the name did,
// with the whole of it chosen. ↵, leaving it or a press elsewhere keeps what is typed; Esc puts the name back, and so does
// an empty one, unless an empty one is a name too. Drawn while its owner says so, it says how each typing ended.
import { createElement as h, useEffect, useRef, type FocusEvent as ReactFocusEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { isComposed } from './composed.ts';
import { keyboardOf } from './match-keys.ts';
import { overIt, useUnderMenu } from './over-menu.ts';
import { goesNoFurther, useBrowserLayoutEffect } from './parts.ts';
import { keepsKey } from './text-keys.ts';
import { useTyping } from './typing.ts';

/** What was being typed in a field as it was taken away: the one drawn in its place, for the same thing, goes on with it. */
export type Typed = { of: string | undefined; el: HTMLInputElement; begun: string; text: string; from: number | null; to: number | null };

export type RenameFieldProps = {
  /** The part's own: it stands in the place of the name, and looks as it does. */
  className: string;
  id?: string;
  name: string;
  /** Names the field: "Rename". */
  label: string;
  /** What an emptied name is: put back, or a name too. */
  empty?: 'cancel' | 'commit';
  /** The typed name, trimmed, or null when put back. `held`: a press elsewhere kept it and left the keyboard here: what is
   *  typed next ends again, and with nothing more typed, leaving the field gives null. */
  onEnd(name: string | null, held?: boolean): void;
  /** Where the owner draws it anew for the same name (its thing was laid in another row), the owner's own: what is typed goes
   *  from the field taken away to the one in its place, the keyboard with it, and nothing is told between them. */
  goesOn?: { current: Typed | null };
  /** The thing it names, for `goesOn`: no other's field goes on with what is typed here. */
  of?: string;
};

export function RenameField(props: RenameFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement | null>(null);
  const ended = useRef(false);
  /** Told by a press elsewhere, with nothing typed since: all that is left to tell is that the field was left. */
  const held = useRef(false);
  const end = (name: string | null): void => {
    if (ended.current) return;
    ended.current = true;
    listed.end();
    props.onEnd(held.current ? null : name);
  };
  /** The name as it was when its typing began, or was last kept. */
  const begun = useRef(props.name);
  const typed = (el: HTMLInputElement): string | null => {
    const text = el.value.trim();
    // Left as it was opened, there is nothing to keep, whatever the name has become meanwhile (an undo).
    if (el.value === begun.current || text === begun.current) return null;
    return text || (props.empty === 'commit' ? '' : null);
  };
  const keep = (el: HTMLInputElement): void => end(typed(el));
  const listed = useTyping({
    keep: () => {
      listed.end();
      held.current = true;
      const name = typed(input.current!);
      if (name !== null) begun.current = name;
      props.onEnd(name, true);
    },
    holds: (at) => at === input.current || overIt(at, input.current),
  });
  const under = useUnderMenu();
  const wentOn = useRef(false);
  useEffect(() => {
    const el = input.current;
    if (!el || wentOn.current) return;
    el.focus({ preventScroll: true });
    el.select();
  }, []);
  // Taken away while its name is being typed (another row is renamed, the panel closes): as leaving it does, once the
  // element is really gone (React's strict mode runs this with the field still in the page).
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useBrowserLayoutEffect(
    () => {
      const el = input.current;
      const { goesOn, of } = props;
      const was = goesOn?.current?.of === of ? goesOn?.current : null;
      if (goesOn && was) goesOn.current = null;
      if (el && was && was.el !== el) {
        wentOn.current = true;
        begun.current = was.begun;
        el.value = was.text;
        el.focus({ preventScroll: true });
        el.setSelectionRange(was.from, was.to);
        if (was.text !== was.begun) listed.begin(el, false);
      }
      return () => {
        if (!el || ended.current || held.current) return;
        const typing: Typed = { of, el, begun: begun.current, text: el.value, from: el.selectionStart, to: el.selectionEnd };
        if (goesOn) goesOn.current = typing;
        queueMicrotask(() => {
          if (el.isConnected || (goesOn && goesOn.current !== typing)) return;
          if (goesOn) goesOn.current = null;
          keepNow.current(el);
        });
      };
    },
    [],
  );
  return h('input', {
    ref: input,
    className: props.className,
    id: props.id,
    defaultValue: props.name,
    dir: 'auto',
    'aria-label': props.label,
    spellCheck: false,
    autoComplete: 'off',
    // Still here after its end (whoever asked for the rename has not let it go): typed in again, it can end again.
    onInput: (event: { currentTarget: HTMLInputElement; nativeEvent: Event }) => {
      ended.current = held.current = false;
      listed.begin(event.currentTarget, (event.nativeEvent as InputEvent).isComposing);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
      const { key, currentTarget: el, nativeEvent: press } = event;
      // While a composition is open (Japanese, Chinese, Korean input), ↵ and Esc are the input method's.
      const composing = isComposed(press);
      const chord = press.metaKey || press.ctrlKey;
      // The keys of what it stands in are not the field's: ↵ keeps, Esc puts back, every other key types. A chord that no text
      // keeps (⌘ S) is the application's, and goes on; so does ⇥, which a window holds inside it.
      if (composing || (key !== 'Tab' && (!chord || key === 'Enter' || key === 'Escape' || keepsKey(press, keyboardOf(el.ownerDocument))))) goesNoFurther(event);
      if (composing) return;
      if (key === 'Enter') {
        event.preventDefault();
        keep(el);
      } else if (key === 'Escape') {
        event.preventDefault();
        end(null);
      }
    },
    // A menu over it (its own Paste) has the keyboard for a while, and the name goes on being typed.
    onBlur: (event: ReactFocusEvent<HTMLInputElement>) => {
      const el = event.currentTarget;
      under.leave(el, event.relatedTarget as Element | null, () => keepNow.current(el));
    },
    onClick: (event: ReactMouseEvent) => event.stopPropagation(),
    onDoubleClick: (event: ReactMouseEvent) => event.stopPropagation(),
  });
}
