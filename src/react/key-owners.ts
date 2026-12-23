// What has the keyboard keeps some keys to itself, before anything bound hears them: a text what is typed and its own chords, a
// button its Space and ↵, a slider its arrows. Only what the browser itself does there is asked here: a part that answers a
// key by its own code calls preventDefault, and the press ends with it.
import { textUndoOf } from './fields.ts';
import { matchKeys, type KeyFacts, type Platform } from './match-keys.ts';
import { controlAt, typedFieldAt } from './menu-host.ts';
import { keepsKey } from './text-keys.ts';

/** The text that a press lands in. One that is only read counts too: its letters are no shortcuts either. */
export const textAt = (at: Element): Element | null => typedFieldAt(at) ?? at.closest('[role="textbox"], [role="searchbox"]');

const ARROW = /^Arrow/;
/** What moves in a list, along a scale or through a page. */
const STEPS = /^(?:Arrow(?:Left|Right|Up|Down)|Home|End|Page(?:Up|Down))$/;

/**
 * Whether a text keeps a press: from every binding; only from those that are not bound for fields too ('typing'); or not.
 * Undo and redo are the text's while it has something of its own to undo.
 */
export function textKeeps(text: Element, press: KeyFacts, platform: Platform): boolean | 'typing' {
  const is = (keys: string): boolean => matchKeys(press, keys, platform);
  if (is('⌘ Z') || is('⇧ ⌘ Z') || (platform !== 'mac' && is('⌘ Y'))) return textUndoOf(text) === 'own';
  if (is('⌘ A') || is('⌘ C') || is('⌘ V') || is('⌘ X')) return true;
  const chord = press.metaKey || press.ctrlKey;
  if (!chord && ARROW.test(press.key) && text.matches('input[type="number"], [role="spinbutton"]')) return true;
  return !chord || keepsKey(press, platform) ? 'typing' : false;
}

const role = (...names: string[]): string => names.map((name) => `[role="${name}"]`).join(', ');
const LINK = 'a[href], area[href]';
/** Pressed by Space and ↵. A slider that is drawn on a button is moved, and has no use for either. */
const PRESSED = `button:not([role="slider"]), input, select, summary, audio[controls], video[controls], ${LINK}, ${role('button', 'checkbox', 'radio', 'switch', 'link', 'tab', 'option', 'menuitem', 'menuitemcheckbox', 'menuitemradio')}`;
/** Moved by the keys that step. */
const STEPPED = `input[type="range"], input[type="radio"], audio[controls], video[controls], ${role('slider', 'spinbutton')}`;
/** Takes letters and figures though it is no text: a list goes to the line they begin, a date is written with them. */
const LETTERED = `select, ${['date', 'time', 'month', 'week', 'datetime-local'].map((type) => `input[type="${type}"]`).join(', ')}`;

/** Whether a control that is no text keeps a press. `walked`: the keyboard was brought to it by ⇥, and it is a key's to press. */
export function controlKeeps(at: Element, press: KeyFacts, walked: boolean): boolean {
  const { key } = press;
  // ⌘ ↵ opens a link in a tab of its own.
  if (key === 'Enter' && at.matches(LINK)) return true;
  if (press.metaKey || press.ctrlKey) return false;
  if (key === ' ' || key === 'Enter') return at.matches(PRESSED) || (key === ' ' && walked && controlAt(at) !== null);
  if (at.matches(LETTERED)) return STEPS.test(key) || /^(?:.|Backspace|Delete)$/u.test(key);
  return STEPS.test(key) && at.matches(STEPPED);
}
