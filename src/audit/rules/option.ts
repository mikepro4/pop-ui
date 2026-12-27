// Every option of a menu or a list stands on one line: the menu is as wide as its longest. A second, quieter line of its own
// under an option's name is another thing, and is not held to it; nor is an option that is a text and no name (what a search found).
import type { Place, Tools } from '../tools.ts';
import type { Fault } from './rule.ts';

export type Wrapped = { at: Place; make: string; lines: number; menu: Place };

export function options(t: Tools) {
  /** What a name may have of letters. */
  const LONGEST = 60;
  return (within?: number): Wrapped[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    const ITEMS = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"]';
    return t.everything(root).flatMap((el) => {
      const menu = t.around(el, '[role="menu"], [role="listbox"]');
      if (!el.matches(ITEMS) || !menu || !t.shown(el)) return [];
      // Its name is the first of its words; what follows is said of it.
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let text = walk.nextNode() as Text | null; text; text = walk.nextNode() as Text | null) {
        if (!t.WORDS.test(text.data) || !text.parentElement || !t.shown(text.parentElement)) continue;
        if (text.data.trim().length > LONGEST) return [];
        const range = document.createRange();
        range.selectNodeContents(text);
        const size = t.pixels(getComputedStyle(text.parentElement).fontSize);
        const tops: number[] = [];
        for (const { top, width } of range.getClientRects()) if (width > 0 && !tops.some((one) => Math.abs(one - top) < size / 2)) tops.push(top);
        return tops.length > 1 ? [{ at: t.placeOf(el), make: t.makeOf(el), lines: tops.length, menu: t.placeOf(menu) }] : [];
      }
      return [];
    });
  };
}

export const optionFaults = (wrapped: readonly Wrapped[]): Fault[] =>
  wrapped.map(({ at, make, lines, menu }) => ({
    rule: 'option',
    kind: `${make} ${menu.selector}`,
    at,
    says: `it stands on ${lines} lines`,
    needs: 'one',
    todo: 'let the menu be as wide as its longest option, or say it shorter',
    off: lines - 1,
  }));
