// For tests only (named *.test-helper.ts, so a published build leaves it out): a person at any of the world's keyboards. A
// press is written as a row of keyboards.test-helper.ts and sent to an element as a browser sends it.
import { dom } from './dom.test-helper.ts';
import { fire } from './render.test-helper.ts';
import { toldBy } from './keyboards.test-helper.ts';

/** The keys held, key, code, and the old keyCode where it says a letter. */
export type Press = readonly [held: string, key: string, code: string, keyCode?: number | undefined];

/** Sends one key event of a press, and gives it back. */
export function type(target: Element, [held, key, code, keyCode]: Press, more: { up?: boolean; repeat?: boolean } = {}): KeyboardEvent {
  const { getModifierState, ...told } = toldBy([held, key, code, '', keyCode ?? 0]);
  const event = new dom.KeyboardEvent(more.up ? 'keyup' : 'keydown', { bubbles: true, cancelable: true, composed: true, repeat: !!more.repeat, ...told });
  Object.defineProperty(event, 'getModifierState', { value: getModifierState });
  fire(target, event);
  return event;
}
