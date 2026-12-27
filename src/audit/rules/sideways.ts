// A page is as wide as its window: it goes up and down, never sideways. It is tried by scrolling it, so what hides its overflow
// is no fault; and what pushes it is found by what stands out of the window with nothing round it that cuts it off.
import type { Place, Tools } from '../tools.ts';
import { px, type Fault } from './rule.ts';

export type Wide = {
  /** How far it goes. */
  far: number;
  /** What pushes it: the widest thing whose own surroundings fit; how wide that is, and how far it stands out. It gives way
   * where it is in a grid or a row, which make nothing narrower than what it holds until that is said, and saying it is enough. */
  by: { at: Place; width: number; out: number; isText: boolean; givesWay: boolean } | null;
  /** How many others stand out too. */
  others: number;
  /** A phone draws it as a desk's page, made small: it names no width of its own (no viewport in its head). */
  isSmall: boolean;
};

export function sideways(t: Tools) {
  return (): Wide | null => {
    const page = document.scrollingElement ?? document.documentElement;
    const wide = document.documentElement.clientWidth;
    if (matchMedia('(pointer: coarse)').matches && !/width\s*=/.test(document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '')) return { far: 0, by: null, others: 0, isSmall: true };
    const was = page.scrollLeft;
    const isBack = getComputedStyle(document.documentElement).direction === 'rtl';
    page.scrollTo({ left: isBack ? -1e5 : 1e5, behavior: 'instant' });
    const far = Math.abs(page.scrollLeft);
    page.scrollTo({ left: was, behavior: 'instant' });
    if (far < 1.5) return null;

    const past = (box: DOMRect): number => (isBack ? -(box.left + scrollX) : box.right + scrollX - wide);
    const isCut = (el: Element): boolean => {
      for (const one of t.upFrom(t.parentOf(el))) {
        if (one === document.body || one === document.documentElement) return false;
        if (getComputedStyle(one).overflowX !== 'visible' && past(one.getBoundingClientRect()) < 1) return true;
      }
      return false;
    };
    /** Tried on it: with `min-width: 0` it fits, and so does all that is in it. */
    const givesWay = (el: Element): boolean => {
      const parent = t.parentOf(el);
      if (!(el instanceof HTMLElement) || !parent || !/grid|flex/.test(getComputedStyle(parent).display) || getComputedStyle(el).minWidth !== 'auto') return false;
      const was = el.getAttribute('style');
      // What eases from one width to the other would be read as it was.
      el.style.cssText += '; min-width: 0 !important; transition: none !important';
      const fits = [el, ...t.everything(el)].every((one) => past(one.getBoundingClientRect()) < 1 || !t.shown(one) || isCut(one));
      if (was === null) el.removeAttribute('style');
      else el.setAttribute('style', was);
      return fits;
    };
    const out: { el: Element; box: DOMRect; past: number; isText: boolean }[] = [];
    for (const el of t.everything(document.body)) {
      const box = el.getBoundingClientRect();
      const parent = t.parentOf(el);
      if (past(box) > 1 && t.shown(el) && !(parent && parent !== document.body && past(parent.getBoundingClientRect()) > 1) && !isCut(el)) out.push({ el, box, past: past(box), isText: false });
      // A word too long for its line stands out of a box that fits.
      if (past(box) <= 1)
        for (const node of el.childNodes) {
          if (!(node instanceof Text) || !t.WORDS.test(node.data) || !t.shown(el)) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const line = [...range.getClientRects()].find((one) => past(one) > 1);
          if (line && getComputedStyle(el).overflowX === 'visible' && !isCut(el)) out.push({ el, box: line, past: past(line), isText: true });
        }
    }
    out.sort((a, b) => b.past - a.past);
    const [first] = out;
    return { far, by: first ? { at: t.placeOf(first.el), width: first.box.width, out: first.past, isText: first.isText, givesWay: !first.isText && givesWay(first.el) } : null, others: Math.max(0, out.length - 1), isSmall: false };
  };
}

export function sidewaysFaults(wide: Wide | null, width: number): Fault[] {
  if (!wide) return [];
  const page: Place = { selector: 'html', words: '' };
  if (wide.isSmall)
    return [{ rule: 'sideways', kind: 'no viewport', at: page, says: 'the page names no width, so a phone draws it as a desk would and makes it small', needs: null, todo: '<meta name="viewport" content="width=device-width, initial-scale=1">', off: 3 }];
  const { by, far, others } = wide;
  const how = !by ? '' : by.isText ? `: its words stand out by ${px(by.out)} px` : by.width > width ? `: this is ${px(by.width)} px wide` : `: this stands ${px(by.out)} px past the edge`;
  return [{
    rule: 'sideways',
    kind: by ? by.at.selector : 'page',
    at: by?.at ?? page,
    says: `at ${width} px the page scrolls sideways by ${px(far)}${how}${others ? `, and ${others} more stand out` : ''}`,
    needs: null,
    todo: !by ? 'find what is wider than the window' : by.isText ? 'overflow-wrap: anywhere' : by.givesWay ? 'min-width: 0 on it: a grid or a row makes nothing narrower than what it holds until that is said' : by.width > width ? 'max-width: 100%, or a scroller of its own round it' : 'move it in, or cut it off (overflow: clip)',
    off: 1 + far / width,
  }];
}
