'use client';
// The one place a key is bound. A component names its keys as a table of keys writes them, the Mac's way, or a command of the
// table; says where they answer, anywhere or inside a panel; and is called once a press. Who hears a press, and in what order,
// is in key-registry.ts; what is one key on which keyboard, in match-keys.ts.
import { useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { asOne } from './key-names.ts';
import { bind, unbind, type Group, type Spelling } from './key-registry.ts';
import type { KeyTable } from './key-table.ts';
import { checkKeys } from './keys-check.ts';
import { KeysContext } from './keys-provider.ts';
import { nextTurn } from './layers.ts';
import type { KeyPress } from './match-keys.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { hush } from './quiet-keys.ts';

/** true or nothing: the press is taken, by this binding alone, and the browser does nothing with it. false: it had nothing to
 *  act on, and the press goes on to the next binding, and then to the browser. What is typed in a field of POP UI's is kept,
 *  and drawn, before it is called: it reads the value as it is then. Not at Esc, which puts back what was typed. */
export type KeyHandler = (press: KeyPress) => boolean | void;

export type KeyBinding = (
  | {
      /** As a table of keys writes it, the Mac's way: "⌥ ⌘ 1". Several spellings of one act in a list. */
      keys: string | readonly string[];
      command?: undefined;
    }
  | {
      /** A command of the KeysProvider's table: the keys of its rows are read there, so the table alone decides them. At the
       *  window, those of its rows that answer everywhere. */
      command: string;
      keys?: undefined;
    }
) & {
  run: KeyHandler;
  /** After a press that `run` took: its key came up, the window lost the keyboard, or the binding is gone. Once a press. */
  release?(): void;
  /** Held, the key's repeats call `run` again. Default false: one run a press. */
  repeat?: boolean;
  /** Also while text is typed. By default only a chord with ⌘ or ⌃ is heard there. ⌘ A, ⌘ C, ⌘ V and ⌘ X stay the text's
   *  own either way, and ⌘ Z does while the text has something of its own to undo. */
  inFields?: boolean;
  /** What a developer is told of when two bindings meet in one key. Default: the command, or the keys. */
  name?: string;
  /** Default true. Off, its press goes on to the next binding, and then to the browser. What is typed is kept before that is
   *  asked, and may turn it on: a "Save" that is on only once something has changed runs at the first ⌘ S, with the text still
   *  in its field. So bind it always, and turn it on and off here; one bound only while it is on is not there for that press. */
  enabled?: boolean;
};

export type UseKeysOptions = {
  /** The window (default), or a panel: its keys answer while the keyboard is inside it, or, with the keyboard on the page
   *  itself, while the last press was. While a modal layer, a menu or a list is open, only the panels inside it hear keys;
   *  and Esc and ⇥ stay that layer's own. */
  place?: 'window' | RefObject<HTMLElement | null>;
  /** Heard before the page's own listeners, on the way down. Default false. */
  capture?: boolean;
  /** All of them at once, as a binding's own `enabled`. Default true. */
  enabled?: boolean;
};

/** Every key that is bound, by the binding it comes from: those of one that is off too, which what a press keeps may turn on. */
function spellingsOf(bindings: readonly KeyBinding[], table: KeyTable | undefined, atWindow: boolean): Spelling[] {
  const all = table?.rows ?? [];
  return bindings.flatMap(({ keys, command }, at): Spelling[] => {
    if (command === undefined) return [keys].flat().map((one) => ({ at, keys: one, other: all.find((row) => row.other !== undefined && asOne(row.keys) === asOne(one))?.other }));
    const rows = all.filter((row) => row.command === command);
    const anywhere = rows.filter((row) => atWindow && row.where === table!.everywhere);
    return (anywhere.length ? anywhere : rows).map((row) => ({ at, keys: row.keys, other: row.other, command }));
  });
}

/** The page of a panel, or of the window. */
const pageOf = (panel: RefObject<HTMLElement | null> | undefined): Document => panel?.current?.ownerDocument ?? document;

export function useKeys(bindings: readonly KeyBinding[], options: UseKeysOptions = {}): void {
  const { place = 'window', capture = false, enabled = true } = options;
  const app = useContext(KeysContext);
  const drawn = useRef(bindings);
  const [group] = useState<Group>(() => ({ turn: nextTurn(), list: () => drawn.current, place: undefined, on: true, capture: false, letters: true, spellings: [] }));
  const home = useRef<Document | null>(null);
  const table = app?.table;
  const letters = app?.letters ?? true;
  const panel = place === 'window' ? undefined : place;
  // The handlers are read at each press. Only another key, or one turned on or off, binds anew.
  const what = JSON.stringify(bindings.map((one) => [one.enabled !== false, one.command, one.keys]));

  useBrowserLayoutEffect(() => {
    drawn.current = bindings;
    // A panel drawn in another window now takes its keys along.
    if (!home.current || home.current === pageOf(panel)) return;
    unbind(home.current, group);
    bind((home.current = pageOf(panel)), group);
  });
  useBrowserLayoutEffect(() => {
    const spellings = spellingsOf(drawn.current, table, !panel);
    Object.assign(group, { place: panel, on: enabled, capture, letters, spellings });
    // With no key to bind the page is not listened to.
    if (home.current && !spellings.length) unbind(home.current, group);
    home.current = spellings.length ? pageOf(panel) : null;
    if (home.current) bind(home.current, group);
  }, [what, enabled, panel, capture, letters, table, group]);
  useBrowserLayoutEffect(
    () => () => {
      if (home.current) unbind(home.current, group);
    },
    [group],
  );

  const on = app?.bound;
  useBrowserLayoutEffect(() => {
    if (!on || !enabled) return;
    on.add(group);
    return () => void on.delete(group);
  }, [on, enabled, group]);

  // After everything of this drawing is bound, so that what gives way to another in one drawing is not told as a clash.
  useEffect(() => {
    try {
      if (process.env.NODE_ENV !== 'production' && enabled) checkKeys(pageOf(panel), group, app);
    } catch {}
  }, [what, enabled, panel, app, group]);
}

/** While mounted, nothing bound at the window is heard but the keys or commands listed: for a surface over the page with keys of
 *  its own. What is bound in a panel inside that surface, or in a field of it, still answers. */
export function useQuietKeys(but: readonly string[] = []): void {
  const listed = useRef(but);
  useBrowserLayoutEffect(() => {
    listed.current = but;
  });
  useBrowserLayoutEffect(() => hush(document, () => listed.current), []);
}
