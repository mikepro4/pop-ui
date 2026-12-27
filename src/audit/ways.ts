// How a page is got ready to be measured, and what opens in it. It runs in the page (kit.ts).
import type { Place, Tools } from './tools.ts';

export function ways(t: Tools) {
  const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
  /** Until nothing in the page has changed for a while, or it has had long enough. */
  const quiet = async (most = 3000): Promise<void> => {
    let last = performance.now();
    const watch = new MutationObserver(() => (last = performance.now()));
    watch.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const end = last + most;
    while (performance.now() < end && performance.now() - last < 150) await wait(30);
    watch.disconnect();
  };
  const popups = (): Element[] => t.everything().filter((el) => el.matches('[role="menu"], [role="listbox"]') && t.shown(el));
  /** What says that it opens a menu or a list, and is no list of the browser's own (which it draws itself, out of the page). */
  const OPENERS = '[aria-haspopup="menu"], [aria-haspopup="true"], [aria-haspopup="listbox"], [role="combobox"]:not(input)';
  /** A link to another page is one, whatever else it says it opens: pressed, it takes this page away. */
  const isLeading = (el: Element): boolean => {
    const to = (t.around(el, 'a[href]') as HTMLAnchorElement | null)?.href;
    if (to === undefined) return false;
    return typeof to !== 'string' || !(/^javascript:/i.test(to) || (to.includes('#') && to.split('#')[0] === location.href.split('#')[0]));
  };

  /** The most looked at of things made alike, and of all. */
  const [ALIKE, ALL] = [3, 60];
  // Where the page goes to is where it is, at once.
  const atOnce = new CSSStyleSheet();
  atOnce.replaceSync('* { scroll-behavior: auto !important }');
  document.adoptedStyleSheets.push(atOnce);

  return {
    /** Fonts there, pictures drawn, nothing changing. */
    async settle(): Promise<void> {
      await Promise.race([document.fonts.ready, wait(4000)]);
      await quiet();
      t.still();
      await t.drawn();
    },
    /** Down the page and back: what waits for a reader to come near it comes. */
    async through(): Promise<void> {
      const page = document.scrollingElement ?? document.documentElement;
      for (let i = 0; i < 60 && page.scrollTop + innerHeight < page.scrollHeight - 1; i += 1) {
        page.scrollTo({ top: page.scrollTop + innerHeight * 0.9, behavior: 'instant' });
        await wait(40);
      }
      page.scrollTo({ top: 0, behavior: 'instant' });
      await wait(60);
    },
    still: async (): Promise<void> => {
      t.still();
      await t.drawn();
    },
    /** How much there is to look at. */
    counts(): { controls: number; texts: number; frames: number } {
      const all = t.everything().filter((el) => t.shown(el));
      return {
        controls: all.filter((el) => el.matches(t.CONTROLS)).length,
        texts: all.filter((el) => [...el.childNodes].some((node) => node instanceof Text && t.WORDS.test(node.data))).length,
        frames: all.filter((el) => el.matches('iframe, frame')).length,
      };
    },
    /** What opens a menu or a list when it is pressed; and those that say so and are not pressed, for they lead to another page. */
    openers(): { pressed: { id: number; at: Place; make: string }[]; passed: Place[] } {
      const met = new Map<string, number>();
      const all = t.everything().filter((el) => el.matches(OPENERS) && el.localName !== 'select' && el.getAttribute('aria-expanded') !== 'true' && t.shown(el) && !t.isOff(el) && !t.around(el, '[role="menu"], [role="listbox"]'));
      return {
        pressed: all.filter((el) => !isLeading(el)).filter((el) => {
          const make = t.makeOf(el);
          met.set(make, (met.get(make) ?? 0) + 1);
          return met.get(make)! <= ALIKE;
        }).slice(0, ALL).map((el) => ({ id: t.hold(el), at: t.placeOf(el), make: t.makeOf(el) })),
        passed: all.filter(isLeading).map(t.placeOf),
      };
    },
    /** The middle of it, in the window; null where something else stands there. */
    middle(id: number): { x: number; y: number } | null {
      const el = t.give(id);
      if (!el?.isConnected || !t.shown(el)) return null;
      let box = el.getBoundingClientRect();
      if (box.top < 0 || box.left < 0 || box.bottom > innerHeight || box.right > innerWidth) {
        t.bring(el);
        box = el.getBoundingClientRect();
      }
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const on = t.at(x, y);
      return on && t.holds(el, on) ? { x, y } : null;
    },
    popups: (): number[] => popups().map((el) => t.hold(el)),
    /** The numbers of what stands open now and is none of these, once it is there. */
    async opened(before: readonly number[]): Promise<number[]> {
      for (let i = 0; i < 12; i += 1) {
        await wait(25);
        const now = popups().map((el) => t.hold(el)).filter((one) => !before.includes(one));
        if (!now.length) continue;
        t.still();
        await quiet(400);
        t.still();
        await t.drawn();
        return now;
      }
      return [];
    },
    place: (id: number): { at: Place; make: string } | null => {
      const el = t.give(id);
      return el ? { at: t.placeOf(el), make: t.makeOf(el) } : null;
    },
    box(id: number): { left: number; top: number; right: number; bottom: number } | null {
      const el = t.give(id);
      if (!el?.isConnected) return null;
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const [over, under] = [t.pixels(style.borderTopWidth), t.pixels(style.borderBottomWidth)];
      // A foot thicker than its head (a key's) is no part of what the word is in the middle of.
      return over === under ? { left, top, right, bottom } : { left, top: top + over, right, bottom: bottom - under };
    },
    /** A thing the browser names by its own number is held by ours. */
    heldBy: (el: Element): { id: number; at: Place; make: string; isShown: boolean } => ({ id: t.hold(el), at: t.placeOf(el), make: t.makeOf(el), isShown: el.isConnected && t.around(el, '[inert]') === null && !t.isAway(el) }),
    /** Whether one of them stands in the other. */
    isIn(outer: number, inner: number): boolean {
      const [out, el] = [t.give(outer), t.give(inner)];
      return out !== undefined && el !== undefined && t.holds(out, el);
    },
  };
}
