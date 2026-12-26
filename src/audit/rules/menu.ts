// A right click on a part that has a menu of its own opens that menu, and never the browser's over it or in its place.
//
// Which part says that it has one: one that names it (data-menu), and every part of the kit but words and a field that is typed
// in, where the browser's own (Paste, the spelling) is the better one. The rest of a page is the browser's.
//
// The click is made in the page: what the browser would do after it (open its menu) does not happen, and whether the page has
// kept it from doing so is what is read.
import type { Place, Tools } from '../tools.ts';
import type { Fault } from './rule.ts';

export type Asked = {
  /** The page kept the browser's menu away. */
  isKept: boolean;
  /** The menu that opened, by its number. */
  menu: number | null;
};

export function rightClicks(t: Tools) {
  const TYPED = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="range"], [type="file"], [type="color"], [type="image"]), textarea, [contenteditable=""], [contenteditable="true"]';
  const MENUS = '[role="menu"], [role="listbox"], [role="dialog"]';
  const isPart = (el: Element): boolean => [...el.classList].some((one) => /^pu-[a-z-]+$/.test(one));
  const menus = (): Element[] => t.everything().filter((el) => el.matches(MENUS) && t.shown(el));
  let before = new Set<Element>();
  return {
    /** What to click: each thing that names its menu, and each part and control of the kit, by its number. */
    spots: (): { id: number; at: Place; make: string }[] =>
      t.everything().filter((el) => (el.hasAttribute('data-menu') || (t.around(el, '[class^="pu-"], [class*=" pu-"]') && (isPart(el) || el.matches(t.CONTROLS)))) && !el.matches(TYPED) && !t.around(el, MENUS) && t.shown(el)).map((el) => ({ id: t.hold(el), at: t.placeOf(el), make: t.makeOf(el) })),
    /** A right click in the middle of it, on whatever stands there. */
    async click(id: number): Promise<Asked | null> {
      const el = t.give(id);
      if (!el?.isConnected || !t.shown(el)) return null;
      let box = el.getBoundingClientRect();
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth) {
        t.bring(el);
        box = el.getBoundingClientRect();
      }
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const on = t.at(x, y);
      // Something else stands over it, or in it stands what is typed in.
      if (!on || !t.holds(el, on) || t.around(on, TYPED)) return null;
      before = new Set(menus());
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 2, buttons: 2 });
      on.dispatchEvent(event);
      await t.drawn();
      t.still();
      const opened = menus().find((one) => !before.has(one));
      return { isKept: event.defaultPrevented, menu: opened ? t.hold(opened) : null };
    },
    /** The menus that stand open now and did not before the last click. */
    open: (): number[] => menus().filter((one) => !before.has(one)).map((one) => t.hold(one)),
    /** Remembers what stands open now. */
    mark: (): void => void (before = new Set(menus())),
  };
}

export const menuFault = (at: Place, make: string, asked: Asked): Fault => ({
  rule: 'menu',
  kind: make,
  at,
  says: asked.menu === null ? 'a right click opens the browser’s menu' : 'a right click opens the browser’s menu over its own',
  needs: 'its own menu, or none',
  todo: asked.menu === null ? 'a menu for it, or preventDefault() on contextmenu' : 'preventDefault() on contextmenu',
  off: 1,
});
