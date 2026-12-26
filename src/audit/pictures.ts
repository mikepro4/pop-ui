// What the drawn pixels say of words: the window is taken twice, once as it is and once with every word see-through, and what
// differs is the ink of the words and nothing else. So a word is known by where its ink lies and by what is really behind it,
// whatever the styles say; and a word that no pixel shows is no fault.
import type { Tools } from './tools.ts';

export type Rect = { x: number; y: number; width: number; height: number };

/** Puts the page as each of the two pictures needs it. */
export function words(t: Tools) {
  /** Nothing moves between the two. */
  const calm = new CSSStyleSheet();
  calm.replaceSync('*, *::before, *::after { transition: none !important; caret-color: transparent !important }');
  const unseen = new CSSStyleSheet();
  unseen.replaceSync('*, *::before, *::after, *::placeholder { -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important } svg text, svg tspan { fill: transparent !important; stroke: transparent !important }');
  let undo: (() => void)[] = [];

  const roots = (): (Document | ShadowRoot)[] => [document, ...t.everything().flatMap((el) => el.shadowRoot ?? [])];
  const put = (sheet: CSSStyleSheet, on: boolean): void => {
    for (const root of roots()) {
      const others = root.adoptedStyleSheets.filter((one) => one !== sheet);
      root.adoptedStyleSheets = on ? [...others, sheet] : others;
    }
  };

  const textOf = (el: Element): DOMRect[] => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return [el.getBoundingClientRect()];
    return [...el.childNodes].flatMap((node) => {
      if (!(node instanceof Text) || !t.WORDS.test(node.data)) return [];
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()];
    });
  };

  /** Whether something that has a ground lies over the words: a bar that stays while the page goes by under it. They are not seen there as they are meant. */
  const isUnder = (el: Element, lines: readonly DOMRect[]): boolean =>
    lines.some((line) =>
      [0.02, 0.5, 0.98].some((across) => {
        const over = (el.getRootNode() as Document | ShadowRoot).elementsFromPoint(line.left + line.width * across, line.top + line.height / 2);
        const at = over.findIndex((one) => t.holds(el, one));
        return over.slice(0, Math.max(at, 0)).some((one) => {
          if (t.holds(one, el)) return false;
          const { backgroundColor, backgroundImage, backdropFilter } = getComputedStyle(one);
          return backgroundImage !== 'none' || backdropFilter !== 'none' || !/^(?:transparent|rgba\(.*, 0\))$|\/ 0\)$/.test(backgroundColor) || /^(?:img|video|canvas|iframe)$/i.test(one.localName);
        });
      }),
    );

  return {
    /** Everything still, for as long as pictures are taken. */
    calm: (on: boolean): void => put(calm, on),
    /** The first of these brought into the window, and where the words of all that can now be seen whole stand. */
    async bring(numbers: readonly number[]): Promise<{ id: number; lines: Rect[] }[]> {
      const first = t.give(numbers[0] ?? -1);
      if (!first?.isConnected) return [];
      t.bring(first);
      t.still();
      await t.drawn();
      return numbers.flatMap((id, i) => {
        const el = t.give(id);
        if (!el?.isConnected) return [];
        const lines = textOf(el).filter((one) => one.width > 0 && one.height > 0);
        const isWhole = lines.length > 0 && lines.every((one) => one.left >= 0 && one.top >= 0 && one.right <= innerWidth && one.bottom <= innerHeight);
        // One that is larger than the window is seen as far as it goes.
        if ((!isWhole && i > 0) || isUnder(el, lines)) return [];
        return [{ id, lines: lines.map(({ x, y, width, height }) => ({ x, y, width, height })) }];
      });
    },
    async hide(on: boolean): Promise<void> {
      put(unseen, on);
      if (on)
        for (const el of t.everything()) {
          // Words cut out of a gradient are drawn by their ground.
          if (!(el instanceof HTMLElement) || !/text/.test(getComputedStyle(el).backgroundClip)) continue;
          const was = el.style.cssText;
          el.style.setProperty('background-image', 'none', 'important');
          undo.push(() => (el.style.cssText = was));
        }
      else {
        for (const one of undo) one();
        undo = [];
      }
      await t.drawn();
    },
  };
}
