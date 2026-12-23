'use client';
// The table of keys of an application, given to everything in it: useKeys binds a row by its command, KeysSheet lists the rows,
// and a button runs what its key runs.
import { createContext, createElement as h, useCallback, useContext, useMemo, useState, type JSX, type ReactNode } from 'react';
import { keyNamed, heldAs, strokesOf } from './key-names.ts';
import type { Group } from './key-registry.ts';
import type { KeyTable } from './key-table.ts';
import { keyboardOf, type KeyPress } from './match-keys.ts';
import { warnOnce } from './parts.ts';

export type KeysApp = {
  table: KeyTable;
  /** Whether a letter, a figure or a sign answers without ⌘ or ⌃. */
  letters: boolean;
  /** Every useKeys under this provider that is on. */
  bound: Set<Group>;
};
export const KeysContext = createContext<KeysApp | null>(null);

export type KeysProviderProps = {
  table: KeyTable;
  /** Whether a letter, a figure or a sign is a key without ⌘ or ⌃. A person who dictates, or whose hand is not steady, may
   *  turn them off (WCAG 2.1.4). Default true. */
  letters?: boolean;
  children: ReactNode;
};

export function KeysProvider(props: KeysProviderProps): JSX.Element {
  const { table, letters = true } = props;
  const [bound] = useState(() => new Set<Group>());
  const app = useMemo(() => ({ table, letters, bound }), [table, letters, bound]);
  return h(KeysContext.Provider, { value: app }, props.children);
}

/** The table of the KeysProvider above, or null with none. */
export const useKeyTable = (): KeyTable | null => useContext(KeysContext)?.table ?? null;

/** Runs what a command's keys run, for a button beside them: the same handler, so that the two never differ. Says whether one
 *  ran; false when nothing is bound to the command, or nothing had anything to do. */
export function useRunCommand(): (command: string) => boolean {
  const app = useContext(KeysContext);
  return useCallback(
    (command) => {
      const row = app?.table.row(command);
      if (!app || !row) {
        try {
          if (process.env.NODE_ENV !== 'production') warnOnce(app ? `The table of keys has no command “${command}”: nothing runs.` : `“${command}” was run with no KeysProvider above: nothing runs.`);
        } catch {}
        return false;
      }
      const platform = keyboardOf();
      const mac = platform === 'mac';
      const stroke = strokesOf((mac ? undefined : row.other) ?? row.keys)[0];
      const [ctrlKey, altKey, shiftKey, metaKey] = heldAs(stroke?.held ?? [], mac) ?? [false, false, false, false];
      // The press that the row's first key would be.
      const press: KeyPress = { key: keyNamed(stroke?.tile ?? '') ?? '', code: '', ctrlKey, altKey, shiftKey, metaKey, repeat: false, target: null };
      for (const group of [...app.bound].sort((a, b) => b.turn - a.turn)) {
        for (const binding of group.list()) {
          if (binding.command !== command || binding.enabled === false || binding.run(press) === false) continue;
          // A button is let go as soon as it is pressed.
          binding.release?.();
          return true;
        }
      }
      return false;
    },
    [app],
  );
}
