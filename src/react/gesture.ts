// Gesture ids: the kind, a colon and a count that only grows ("scrub:12"), so a commit can be told apart from
// every other one and a history can join the commits of one gesture.
import type { GestureKind } from './types.ts';

let count = 0;

export function nextGesture(kind: GestureKind): string {
  count += 1;
  return `${kind}:${count}`;
}
