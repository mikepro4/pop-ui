// What is pressed has room for whoever presses it, and two things that do something else do not touch.
//
// Measured is the area that answers, not the box that is drawn: from the middle outwards, place by place, what the page
// itself says stands there. A label counts for its control, and so does room that is not seen (an ::after), and the box round a
// field that shows the pointer for typing. A part that works out by its own code what is meant, the nearest of several, says how
// far each answers: data-reach="44", or "44 28", across and down; with no number, as far as the scope it stands in asks. That
// cannot be seen from here, and is taken at its word.
//
// Held to: the kit's scope where the thing stands in one (--pu-target: 20 px compact, 32 comfortable, 44 touch); elsewhere
// WCAG 2.2, which at a desk asks for 24 px or that much room round the middle (2.5.8), and under a finger for 44 (2.5.5).
// Left out, as WCAG leaves them out: a link inside a sentence, a box or a dot as the browser itself draws it, and what cannot be
// used now. That two may not touch is the kit's own rule, and is asked of the kit's parts alone; that one may not lie over the
// middle of another is asked of all.
import type { Place, Tools } from '../tools.ts';
import { px, type Fault } from './rule.ts';

export type Pressed = {
  small: { at: Place; make: string; width: number; height: number; needs: number; by: 'compact' | 'comfortable' | 'touch' | 'desk' | 'finger' }[];
  /** Two that touch, or (`isOver`) one whose middle is the other's to press. */
  close: { at: Place; other: Place; make: string; isOver: boolean }[];
};

export function targets(t: Tools) {
  type Box = { left: number; top: number; right: number; bottom: number };
  const LEAST_AT_A_DESK = 24;
  const LEAST_FOR_A_FINGER = 44;
  /** How far out of its drawing a thing is followed. */
  const FAR = 40;
  const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="range"], [type="file"], [type="color"], [type="image"]), textarea, select, [role="textbox"], [role="searchbox"], [role="spinbutton"], [contenteditable=""], [contenteditable="true"]';
  const SETS = '[role="menu"], [role="menubar"], [role="listbox"], [role="tablist"], [role="radiogroup"], [role="tree"], [role="grid"], [role="treegrid"], [role="table"], [role="list"], ul, ol, table, nav';
  const ITEMS = '[role^="menuitem"], [role="option"], [role="tab"], [role="radio"], [role="treeitem"], [role="row"], [role="listitem"], li, tr';

  /** Whether a press there is this control's. */
  const answers = (el: Element, x: number, y: number): boolean => {
    const on = t.at(x, y);
    for (const one of t.upFrom(on)) {
      if (one === el || (one instanceof HTMLLabelElement && one.control === el)) return true;
      if (one.matches(t.CONTROLS)) return false;
    }
    return on !== null && el.matches(FIELD) && t.holds(on, el) && getComputedStyle(on).cursor.endsWith('text') && t.everything(on).filter((one) => one.matches(FIELD)).length === 1;
  };
  /** What the kit's scope asks of a target there; 0 where it stands in none. */
  const scopeOf = (el: Element): number => (t.isKits(el) ? t.pixels(getComputedStyle(el).getPropertyValue('--pu-target')) : 0);
  /** How far round its middle it says that it answers. */
  const reachOf = (el: Element): [across: number, down: number] | null => {
    const said = el.getAttribute('data-reach');
    if (said === null) return null;
    const [across = 0, down = across] = said.trim() ? said.trim().split(/\s+/).map(Number) : [scopeOf(el)];
    return across > 0 && down > 0 ? [across, down] : null;
  };

  const largest = (el: Element): DOMRect => [...el.getClientRects()].sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? el.getBoundingClientRect();
  const inView = (box: DOMRect): boolean => box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth;

  /** Whether what it stands in cuts a part of it off: a list that goes on under its edge. How large it is is not seen there. */
  const isCut = (el: Element, box: Box): boolean => {
    const seen = t.uncut(el, box);
    return seen.left > box.left + 1 || seen.top > box.top + 1 || seen.right < box.right - 1 || seen.bottom < box.bottom - 1;
  };

  const least = ({ left, top, right, bottom }: Box): number => Math.min(right - left, bottom - top);
  /** The area that answers for a control, as far as it can be followed; null where nothing of it can be pressed, or it is cut off.
   *  Where another lies over a part of it, the largest that is left. Followed past its drawing it is known to a pixel. */
  const areaOf = (el: Element, needs = 0): (Box & { slack: number }) | null => {
    const areas: (Box & { isDrawn: boolean })[] = [];
    // A label beside it is pressed as well as it is: the better of the two is its size.
    for (const face of [el, ...((el as HTMLInputElement).labels ?? [])]) {
      let box = largest(face);
      if (box.width < 2 || box.height < 2) continue;
      if (!inView(box) || t.isUnderPinned(face)) {
        t.bring(face);
        box = largest(face);
      }
      if (isCut(face, box) || t.isUnderPinned(face)) continue;
      /** Where it stops answering, from its edge on: out of it, or back into it. */
      const edge = (start: number, middle: number, step: 1 | -1, there: (at: number) => boolean): number => {
        let at = start - step / 2;
        if (there(at)) for (let out = 0; out < FAR && there(at + step); out += 1) at += step;
        else while ((middle - at) * step < 0 && !there(at)) at -= step;
        // A pixel more or less is how the page rounds the place it is asked about: then it is as large as it is drawn.
        return Math.abs(at + step / 2 - start) <= 1 ? start : at + step / 2;
      };
      for (const [across, down] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75], [0.1, 0.5], [0.9, 0.5]] as const) {
        const [x, y] = [box.left + box.width * across, box.top + box.height * down];
        if (!answers(el, x, y)) continue;
        const left = edge(box.left, x, -1, (at) => answers(el, at, y));
        const right = edge(box.right, x, 1, (at) => answers(el, at, y));
        const top = edge(box.top, y, -1, (at) => answers(el, x, at));
        const bottom = edge(box.bottom, y, 1, (at) => answers(el, x, at));
        areas.push({ left, right, top, bottom, isDrawn: left === box.left && right === box.right && top === box.top && bottom === box.bottom });
        if (least(areas.at(-1)!) >= needs) break;
      }
    }
    const [best] = areas.sort((a, b) => least(b) - least(a));
    if (!best) return null;
    const reach = reachOf(el);
    const [x, y] = [(best.left + best.right) / 2, (best.top + best.bottom) / 2];
    const { left, top, right, bottom } = reach ? { left: Math.min(best.left, x - reach[0] / 2), right: Math.max(best.right, x + reach[0] / 2), top: Math.min(best.top, y - reach[1] / 2), bottom: Math.max(best.bottom, y + reach[1] / 2) } : best;
    return { left, top, right, bottom, slack: best.isDrawn ? 0.5 : 1 };
  };

  /** A box or a dot as the browser draws it, whose size nobody chose. */
  const isBrowsers = (el: Element): boolean => el.matches('input[type="checkbox"], input[type="radio"]') && getComputedStyle(el).appearance !== 'none' && (el as HTMLElement).offsetWidth <= 13;

  /** The items of one set stand side by side by nature: lines of a menu, tabs, rows, the parts of one bar. */
  const areOfOneSet = (a: Element, b: Element): boolean => {
    if (a.parentElement === b.parentElement && t.makeOf(a) === t.makeOf(b)) return true;
    const set = t.around(a.parentElement, SETS);
    if (!set || set !== t.around(b.parentElement, SETS)) return false;
    /** What it stands in that the set counts: a set may hold its items in groups. Where it says nothing of them, its own child. */
    const itemOf = (el: Element): Element => {
      let item = el;
      for (const one of t.upFrom(el)) {
        if (one === set) break;
        item = one;
        if (one.matches(ITEMS)) break;
      }
      return item;
    };
    return itemOf(a) !== itemOf(b);
  };
  /** Two of which it does not matter which is pressed: the same address, or a field and what stands in it. */
  const isNoMatter = (a: Element, b: Element): boolean => (a instanceof HTMLAnchorElement && b instanceof HTMLAnchorElement && a.href === b.href) || a.matches(FIELD) || b.matches(FIELD);

  return (within?: number): Pressed => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return { small: [], close: [] };
    const finger = matchMedia('(pointer: coarse)').matches;
    const all = t.everything(root).filter((el) => el.matches(t.CONTROLS) && !t.isOff(el) && el.checkVisibility({ visibilityProperty: true }) && getComputedStyle(el).pointerEvents !== 'none');
    const small: Pressed['small'] = [];
    /** Those too small by WCAG's first number, with their middles: two of them ask for room from each other. */
    const measured = () =>
      all.map((el) => {
        const box = largest(el);
        return { el, box, x: box.left + scrollX + box.width / 2, y: box.top + scrollY + box.height / 2, isSmall: box.width < LEAST_AT_A_DESK || box.height < LEAST_AT_A_DESK };
      });
    let middles = measured();
    /** WCAG 2.5.8: a circle of 24 px on its middle that meets no other target, nor the circle of another small one. */
    const hasRoom = (el: Element, area: Box): boolean => {
      const [x, y] = [(area.left + area.right) / 2 + scrollX, (area.top + area.bottom) / 2 + scrollY];
      const isFree = (): boolean =>
        !middles.some((one) => {
          if (one.el === el || t.holds(one.el, el) || t.holds(el, one.el) || one.box.width < 2 || one.box.height < 2) return false;
          const across = Math.max(Math.abs(one.x - x) - one.box.width / 2, 0);
          const down = Math.max(Math.abs(one.y - y) - one.box.height / 2, 0);
          const isNear = (one.isSmall && Math.hypot(one.x - x, one.y - y) < LEAST_AT_A_DESK) || Math.hypot(across, down) < LEAST_AT_A_DESK / 2;
          // What passes by under a bar that stays is near it for as long as nobody scrolls.
          return isNear && t.pinnedOf(one.el) === t.pinnedOf(el);
        });
      if (isFree()) return true;
      // What loads as it is reached moves what is under it: asked once more of the page as it stands now.
      middles = measured();
      return isFree();
    };

    for (const el of all) {
      if (t.isInSentence(el) || isBrowsers(el)) continue;
      // Nobody aims at what is not seen, itself or by its label.
      if (![el, ...((el as HTMLInputElement).labels ?? [])].some((one) => t.shown(one))) continue;
      const scope = scopeOf(el);
      const needs = scope || (finger ? LEAST_FOR_A_FINGER : LEAST_AT_A_DESK);
      const isShort = (one: Box & { slack: number }): boolean => least(one) < needs - one.slack;
      let area = areaOf(el, needs);
      // By the edge of the window its room ends where the window does: looked at once more in the middle of it.
      if (area && isShort(area)) {
        t.bring(el);
        area = areaOf(el, needs);
      }
      if (!area || !isShort(area)) continue;
      const [width, height] = [area.right - area.left, area.bottom - area.top];
      if (!scope && !finger && hasRoom(el, area)) continue;
      small.push({ at: t.placeOf(el), make: t.makeOf(el), width, height, needs, by: scope ? (scope >= 44 ? 'touch' : scope >= 32 ? 'comfortable' : 'compact') : finger ? 'finger' : 'desk' });
    }

    // Those that stand against each other as they are drawn, each pair looked at again where both can be seen.
    const close: Pressed['close'] = [];
    const drawn = all.map((el) => ({ el, box: largest(el) })).filter(({ el, box }) => box.width > 2 && box.height > 2 && t.shown(el));
    for (const [i, a] of drawn.entries())
      for (const b of drawn.slice(i + 1)) {
        const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
        const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        // Side by side, or one under the other, with less than a pixel between; or one partly over the other.
        if (Math.min(across, down) <= -1 || Math.max(across, down) < 4) continue;
        const isOver = across > 2 && down > 2;
        if (!isOver && !(t.isKits(a.el) && t.isKits(b.el))) continue;
        const contains = (outer: DOMRect, inner: DOMRect): boolean => outer.left <= inner.left + 1 && outer.top <= inner.top + 1 && outer.right >= inner.right - 1 && outer.bottom >= inner.bottom - 1;
        if (contains(a.box, b.box) || contains(b.box, a.box) || t.holds(a.el, b.el) || t.holds(b.el, a.el)) continue;
        if (areOfOneSet(a.el, b.el) || isNoMatter(a.el, b.el) || t.isInSentence(a.el) || t.isInSentence(b.el)) continue;
        // Where a part takes the nearest of its own, none lies in another's way.
        if (t.pinnedOf(a.el) !== t.pinnedOf(b.el) || (reachOf(a.el) && reachOf(b.el))) continue;
        t.bring(a.el);
        if (isOver) {
          const under = [[a.el, b.el], [b.el, a.el]].find(([low, high]) => {
            const box = largest(low!);
            return !isCut(low!, box) && answers(high!, box.left + box.width / 2, box.top + box.height / 2);
          });
          if (under) close.push({ at: t.placeOf(under[0]!), other: t.placeOf(under[1]!), make: `${t.makeOf(under[0]!)} under ${t.makeOf(under[1]!)}`, isOver });
          continue;
        }
        const [one, other] = [areaOf(a.el), areaOf(b.el)];
        if (!one || !other) continue;
        const between = Math.max(Math.max(one.left, other.left) - Math.min(one.right, other.right), Math.max(one.top, other.top) - Math.min(one.bottom, other.bottom));
        if (between < 1) close.push({ at: t.placeOf(a.el), other: t.placeOf(b.el), make: `${t.makeOf(a.el)} + ${t.makeOf(b.el)}`, isOver });
      }
    return { small, close };
  };
}

const HELD_TO = {
  compact: (needs: number) => `${needs} in the compact scope`,
  comfortable: (needs: number) => `${needs} in the comfortable scope`,
  touch: (needs: number) => `${needs} in the touch scope`,
  desk: (needs: number) => `${needs}, or that much room round its middle (WCAG 2.5.8, AA)`,
  finger: (needs: number) => `${needs} under a finger (WCAG 2.5.5, AAA)`,
} as const;

export function targetFaults({ small, close }: Pressed): Fault[] {
  return [
    ...small.map(({ at, make, width, height, needs, by }): Fault => {
      const least = Math.min(width, height);
      return {
        rule: 'target',
        kind: `small ${make}`,
        at,
        says: `${px(width)} × ${px(height)} px to press`,
        needs: HELD_TO[by](needs),
        todo: least < needs / 2 ? 'make it larger, or give it room that is pressed with it' : 'give it more padding, or an ::after that reaches further',
        off: (needs - least) / needs,
      };
    }),
    ...close.map(({ at, other, make, isOver }): Fault => ({
      rule: 'target',
      kind: `close ${make}`,
      at,
      says: isOver ? `its middle lies under ${named(other)}: a press there is the other’s` : `it touches ${named(other)}`,
      needs: null,
      todo: isOver ? 'move them apart' : 'leave a gap between them',
      off: isOver ? 1 : 0.4,
    })),
  ];
}

const named = (at: Place): string => (at.words ? `“${at.words}”` : at.selector);
