'use client';
// A name typed in place (a layer's, a thing of one's own in the library browser): the field stands where the name did,
// with the whole of it chosen. ↵, leaving it or a press elsewhere keeps what is typed; Esc puts the name back, and so does
// an empty one, unless an empty one is a name too. Drawn while its owner says so, it says how each typing ended.
import { createElement as h, useEffect, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { keyboardOf } from './match-keys.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { keepsKey } from './text-keys.ts';
import { useTyping } from './typing.ts';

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
  const typed = (el: HTMLInputElement): string | null => el.value.trim() || (props.empty === 'commit' ? '' : null);
  const keep = (el: HTMLInputElement): void => end(typed(el));
  const listed = useTyping({
    keep: () => {
      listed.end();
      held.current = true;
      props.onEnd(typed(input.current!), true);
    },
    holds: (at) => at === input.current,
  });
  useEffect(() => {
    const el = input.current;
    if (!el) return;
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
      return () => {
        if (el && !ended.current && !held.current) queueMicrotask(() => el.isConnected || keepNow.current(el));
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
      const composing = press.isComposing || event.keyCode === 229;
      const chord = press.metaKey || press.ctrlKey;
      // The keys of what it stands in are not the field's: ↵ keeps, Esc puts back, every other key types. A chord that no text
      // keeps (⌘ S) is the application's, and goes on.
      if (composing || !chord || key === 'Enter' || key === 'Escape' || keepsKey(press, keyboardOf(el.ownerDocument))) event.stopPropagation();
      if (composing) return;
      if (key === 'Enter') {
        event.preventDefault();
        keep(el);
      } else if (key === 'Escape') {
        event.preventDefault();
        end(null);
      }
    },
    onBlur: (event: { currentTarget: HTMLInputElement }) => keep(event.currentTarget),
    onClick: (event: ReactMouseEvent) => event.stopPropagation(),
    onDoubleClick: (event: ReactMouseEvent) => event.stopPropagation(),
  });
}
