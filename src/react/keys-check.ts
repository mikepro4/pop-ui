// What a developer is told about the keys bound by a useKeys, once and in words. None of it is in a production bundle.
import { hasOtherForm } from './key-format.ts';
import { asOne } from './key-names.ts';
import { besides, type Bound, type Group } from './key-registry.ts';
import { isSettled, respelled } from './key-table.ts';
import type { KeysApp } from './keys-provider.ts';
import { isKept, keyboardOf, namesAsked } from './match-keys.ts';
import { pressesOf } from './one-press.ts';
import { warnOnce } from './parts.ts';

const nameOf = ({ group, at, keys, command }: Bound): string => group.list()[at]?.name ?? command ?? keys;
const runOf = ({ group, at }: Bound): unknown => group.list()[at]?.run;

/** Whether two groups answer in one place: at the window, or in one panel. */
const together = (a: Group, b: Group): boolean => (a.place && b.place ? a.place === b.place || (a.place.current !== null && a.place.current === b.place.current) : a.place === b.place);

export function checkKeys(doc: Document, group: Group, app: KeysApp | null): void {
  const platform = keyboardOf(doc);
  for (const { keys: written, command, name, enabled } of group.list()) {
    if (enabled === false) continue;
    if (command !== undefined) {
      const rows = app?.table.rows.filter((row) => row.command === command) ?? [];
      for (const { keys, other } of rows) {
        if (!namesAsked(keys, 'mac').length) warnOnce(`“${keys}” (${command}) in the table of keys is not a key: nothing is bound.`);
        else if (other !== undefined && !namesAsked(keys, 'windows', other).length) warnOnce(`“${other}” (${command}), a spelling off a Mac in the table of keys, is not a key: nothing is bound there. It is written as “Ctrl Shift Z”.`);
      }
      if (!app) warnOnce(`useKeys binds the command “${command}” with no KeysProvider above it, so it has no keys: nothing is bound.`);
      else if (!rows.length) warnOnce(`useKeys binds the command “${command}”, which the table of keys does not have: nothing is bound.`);
      else if (!group.place && !rows.some((row) => row.where === app.table.everywhere))
        for (const { where, keys } of rows) warnOnce(`The table of keys has “${keys}” (${command}) in ${where}, and it is bound at the window, where it answers everywhere: give useKeys that panel as its place.`);
      continue;
    }
    for (const keys of [written].flat()) {
      const said = `“${keys}”${name ? ` (${name})` : ''}`;
      const right = respelled(keys);
      const other = group.spellings.find((spelling) => spelling.keys === keys)?.other;
      if (isKept(right, platform, other)) warnOnce(`${said} is kept by the browser, which never gives it to a page: nothing is bound.`);
      else if (right !== keys) warnOnce(`${said} is written “${right}”.${namesAsked(keys, 'mac').length ? '' : ' As it stands nothing is bound.'}`);
      else if (!namesAsked(keys, 'mac').length) warnOnce(`${said} is not a key: nothing is bound.`);
      else if (other === undefined && !hasOtherForm(keys)) warnOnce(`${said} answers on a Mac only: elsewhere ⌃ and ⌘ are both Ctrl. Give it another spelling there, in the table of keys (other).`);
    }
  }
  for (const { bound, others } of besides(doc, group, (name) => pressesOf(name).flat())) {
    for (const other of others) {
      if ((other.group === group && other.at === bound.at) || !together(group, other.group)) continue;
      if (app && [bound, other].some(({ keys }) => isSettled(app.table, keys))) continue;
      // One act bound to both spellings of a press is no mistake.
      if (runOf(bound) === runOf(other)) continue;
      const [first, last] = [other, bound].sort((a, b) => a.group.turn - b.group.turn || a.at - b.at) as [Bound, Bound];
      const which = asOne(first.keys) === asOne(last.keys) ? `“${first.keys}” is bound twice` : `“${first.keys}” and “${last.keys}” are one press here, and are bound`;
      warnOnce(`${which} ${group.place ? 'in one panel' : 'at the window'}: ${nameOf(first)} and ${nameOf(last)}. ${first.group === last.group ? 'The first in the list' : 'The one drawn last'} is asked first. Give one another key or a place of its own, or settle it in the table of keys.`);
    }
  }
}
