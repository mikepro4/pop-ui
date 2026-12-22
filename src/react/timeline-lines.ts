// The menus the Timeline opens by itself, as data: one list for each thing a right click, ⇧ F10 or a long press can
// land on. Each line has an id, its words and its keys; the Timeline binds the lines to what they do, and a consumer
// who adds to a menu gets them already bound (TimelineProps.menu).
import type { MenuEntry, MenuItem } from './menu.ts';
import { MESSAGES, type Messages } from './messages.ts';
import { TIMELINE_WORDS, type TimelineWords } from './timeline-messages.ts';
import type { TimelineTarget } from './timeline-context.ts';

const line = (id: string, label: string, keys?: string): MenuItem => (keys ? { id, label, keys } : { id, label });
const SEP: MenuEntry = { type: 'separator' };

/** Lines that only read (copy, choose): what a timeline that cannot change its keys still offers. */
export const READING = new Set(['copy', 'select-all', 'select-row', 'seconds', 'timecode', 'fit', 'open', 'fold', 'before', 'after']);

/**
 * The lines of the menu of what was pointed at, unbound. The words default to the English ones; the Timeline passes
 * those in force where it is drawn.
 */
export function timelineLines(target: TimelineTarget, words: TimelineWords = TIMELINE_WORDS, base: Pick<Messages, 'addKeyframe'> = MESSAGES): readonly MenuEntry[] {
  switch (target.on) {
    case 'key':
      return [
        line('popover', `${words.easing}…`, '↵'),
        SEP,
        line('easy', words.easyEase, 'F9'),
        line('ease-in', words.easeIn, '⇧ F9'),
        line('ease-out', words.easeOut, '⇧ ⌘ F9'),
        line('hold', words.hold, 'H'),
        line('stronger', words.stronger, ']'),
        line('softer', words.softer, '['),
        SEP,
        line('copy-easing', words.copyEasing, '⌃ ⌘ C'),
        line('paste-easing', words.pasteEasing, '⌃ ⌘ V'),
        SEP,
        line('copy', words.copy, '⌘ C'),
        line('duplicate', words.duplicate, '⌘ D'),
        { ...line('delete', words.delete, '⌫'), danger: true },
      ];
    case 'bar':
      return [line('select-row', words.selectRowKeys), line('select-all', words.selectEveryKey, '⌘ A'), SEP, line('fit', words.fit, '⇧ 1')];
    case 'lane':
      return [line('add-here', words.addKeyHere), line('paste', words.paste, '⌘ V'), SEP, line('select-all', words.selectEveryKey, '⌘ A')];
    case 'name':
      return [line('add-key', base.addKeyframe, 'K'), line('select-row', words.selectRowKeys), SEP, line('before', words.previousKey, ','), line('after', words.nextKey, '.')];
    case 'ruler':
      return [line('seconds', words.secondsAndFrames), line('timecode', words.timecode), SEP, line('fit', words.fit, '⇧ 1')];
    // A marker's lines are the Markers' own.
    case 'marker':
      return [];
  }
}

/**
 * Binds lines to what they do, by id; lines with nothing to do, or that change keys while nothing may change, are off,
 * with the reason given for them (`reasons`, by id), if any.
 */
export function bindLines(
  lines: readonly MenuEntry[],
  act: Readonly<Record<string, (() => void) | undefined>>,
  editable: boolean,
  checked: Readonly<Record<string, boolean>> = {},
  reasons: Readonly<Record<string, string>> = {},
): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const entry of lines) {
    if ('type' in entry) {
      out.push(entry);
      continue;
    }
    const fn = act[entry.id];
    if (!editable && !READING.has(entry.id)) continue;
    const item: MenuItem = { ...entry, disabled: fn ? false : (reasons[entry.id] ?? true) };
    if (fn) item.onSelect = fn;
    if (entry.id in checked) item.checked = checked[entry.id]!;
    out.push(item);
  }
  // No separator at either end or two in a row once lines were left out.
  return out.filter((e, i, all) => !('type' in e) || (i > 0 && i < all.length - 1 && !('type' in all[i - 1]!)));
}
