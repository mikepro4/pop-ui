// Whether something says what it said before. A page makes much of what it gives anew each time it draws, with the same in
// it: a part that is kept (memo) looks at what is said, not at whether it is the same object.
import { isValidElement } from 'react';
import { sameData } from './commit-hold.ts';

type How = (a: never, b: never) => boolean;

/** Whether every field is the same: by identity, or as `how` says of the field of its name. */
export function sameFields<T extends object>(a: T, b: T, how: Readonly<Record<string, How>> = {}): boolean {
  if (a === b) return true;
  const [mine, others] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
  return Object.keys({ ...mine, ...others }).every((name) => Object.is(mine[name], others[name]) || (how[name]?.(mine[name] as never, others[name] as never) ?? false));
}

/** One icon, or two elements of one part with the same props. */
export const sameIcon = (a: unknown, b: unknown): boolean => a === b || (isValidElement<object>(a) && isValidElement<object>(b) && a.type === b.type && a.key === b.key && sameData(a.props, b.props));

/** A list as it is given now, in which one that says what it said is the object it was (they are known by their ids), and
 *  the list the one it was while that is so of them all: what is worked out from it stands until one says something else.
 *  `was` is what this gave the last time, and none that anyone writes in. */
export function keepSame<T extends { id: string }>(was: readonly T[], now: readonly T[], same: (a: T, b: T) => boolean): readonly T[] {
  const before = new Map(was.map((one) => [one.id, one]));
  const kept = now.map((one) => {
    const old = before.get(one.id);
    return old && same(old, one) ? old : one;
  });
  return kept.length === was.length && kept.every((one, i) => one === was[i]) ? was : kept;
}
