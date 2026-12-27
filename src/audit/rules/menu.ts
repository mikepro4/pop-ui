// A right click on a part that has a menu of its own opens that menu, and never the browser's over it or in its place.
//
// Which part says that it has one: every part of the kit with lines of its own writes data-menu-own, and what is named to the menus
// writes data-menu, in the kit or out of it. A field that is typed in is the browser's (Paste, the spelling), and so is the rest of
// a page.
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
  const menus = (): Element[] => t.everything().filter((el) => el.matches(MENUS) && t.shown(el));
  let before = new Set<Element>();
  /** Its middle; where a control stands there that is in it (a button of a bar, which answers for itself), a place of its own ground. */
  const groundOf = (el: Element, box: DOMRect): [number, number] => {
    const places = [0.5, 0.25, 0.75, 0.1, 0.9, 0.02, 0.98].flatMap((across) => [0.5, 0.15, 0.85].map((down): [number, number] => [box.left + box.width * across, box.top + box.height * down]));
    const own = places.find(([x, y]) => {
      const on = t.at(x, y);
      if (!on || !t.holds(el, on)) return false;
      const control = t.around(on, t.CONTROLS);
      return !control || control === el || !t.holds(el, control);
    });
    return own ?? places[0]!;
  };
  return {
    /** What to click: each thing that has a menu or names one, by its number. */
    spots: (): { id: number; at: Place; make: string }[] =>
      t.everything().filter((el) => el.matches('[data-menu], [data-menu-own]') && !el.matches(TYPED) && !t.around(el, '[role="menu"]') && t.shown(el)).map((el) => ({ id: t.hold(el), at: t.placeOf(el), make: t.makeOf(el) })),
    /** A right click on it. */
    async click(id: number): Promise<Asked | null> {
      const el = t.give(id);
      if (!el?.isConnected || !t.shown(el)) return null;
      let box = el.getBoundingClientRect();
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth) {
        t.bring(el);
        box = el.getBoundingClientRect();
      }
      const [x, y] = groundOf(el, box);
      const on = t.at(x, y);
      // Something else stands over it, or in it stands what is typed in.
      if (!on || !t.holds(el, on) || t.around(on, TYPED)) return null;
      before = new Set(menus());
      for (let isAgain = false; ; isAgain = true) {
        const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button: 2, buttons: 2 });
        (isAgain ? (t.at(x, y) ?? on) : on).dispatchEvent(event);
        await t.drawn();
        t.still();
        const opened = menus().find((one) => !before.has(one));
        // A part may be woken only when it comes into the window: it is given a moment, and asked once more.
        if (event.defaultPrevented || opened || isAgain) return { isKept: event.defaultPrevented, menu: opened ? t.hold(opened) : null };
        await new Promise((done) => setTimeout(done, 300));
      }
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
  needs: null,
  todo: asked.menu === null ? 'a menu for it, or preventDefault() on contextmenu' : 'preventDefault() on contextmenu',
  off: 1,
});
