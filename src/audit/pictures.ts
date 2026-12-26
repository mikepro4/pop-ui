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
  /** What no press comes to is found by its place as everything else is. */
  const felt = new CSSStyleSheet();
  felt.replaceSync('* { pointer-events: auto !important }');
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

  /** The lines as far as nothing cuts them off: words that end in three dots go on under the end of their box. */
  const seenOf = (el: Element, lines: readonly DOMRect[]): Rect[] =>
    lines.flatMap((line) => {
      const { overflowX } = getComputedStyle(el);
      const own = overflowX === 'visible' ? line : { left: Math.max(line.left, el.getBoundingClientRect().left), top: line.top, right: Math.min(line.right, el.getBoundingClientRect().right), bottom: line.bottom };
      const { left, top, right, bottom } = t.uncut(el, own);
      return right > left && bottom > top ? [{ x: left, y: top, width: right - left, height: bottom - top }] : [];
    });

  /** What has a ground and lies over the words, nearest the eye first; null where the words are not there at all: a list cuts them off. */
  const over = (el: Element, lines: readonly Rect[]): Element[] | null => {
    const out: Element[] = [];
    for (const { x, y, width, height } of lines)
      for (const across of [0.02, 0.5, 0.98])
        for (const down of [0.2, 0.5, 0.8]) {
          const all = (el.getRootNode() as Document | ShadowRoot).elementsFromPoint(x + width * across, y + height * down);
          const at = all.findIndex((one) => t.holds(el, one));
          // The end of a line may stand past its own box by a hair: only its middle is asked to be there.
          if (at < 0 && across === 0.5) return null;
          out.push(
            ...all.slice(0, Math.max(at, 0)).filter((one) => {
              if (t.holds(one, el)) return false;
              const { backgroundColor, backgroundImage, backdropFilter } = getComputedStyle(one);
              return backgroundImage !== 'none' || backdropFilter !== 'none' || !/^(?:transparent|rgba\(.*, 0\))$|\/ 0\)$/.test(backgroundColor) || /^(?:img|video|canvas|iframe)$/i.test(one.localName);
            }),
          );
        }
    return out;
  };

  return {
    /** Everything still, for as long as pictures are taken. */
    calm: (on: boolean): void => put(calm, on),
    /**
     * The first of these brought into the window, and where the words of all that can now be seen whole stand. Not those a bar lies
     * over while the page goes by under it: they are not seen there as they are meant. `isVeiled` says that something else does, which
     * no press comes to: a list that fades out at its end, a grain over the whole page; `isAcross`, that a line is cut across, and
     * is not as tall as it looks. `from` is where the first of them begins.
     */
    async bring(numbers: readonly number[]): Promise<{ id: number; from: { x: number; y: number }; lines: Rect[]; isVeiled: boolean; isAcross: boolean }[]> {
      const first = t.give(numbers[0] ?? -1);
      if (!first?.isConnected) return [];
      t.bring(first);
      t.still();
      await t.drawn();
      const isLight = (one: Element): boolean => getComputedStyle(one).pointerEvents === 'none';
      const light = new Set(t.everything().filter(isLight));
      put(felt, true);
      const seen = numbers.flatMap((id, i) => {
        const el = t.give(id);
        if (!el?.isConnected) return [];
        const all = textOf(el).filter((one) => one.width > 0 && one.height > 0);
        const lines = seenOf(el, all);
        const isWhole = lines.length > 0 && lines.every((one) => one.x >= 0 && one.y >= 0 && one.x + one.width <= innerWidth && one.y + one.height <= innerHeight);
        // One that is larger than the window is seen as far as it goes. One whose lines are cut across is seen when it is its turn.
        const isAcross = all.some((one) => lines.every((line) => line.y > one.top + 1 || line.y + line.height < one.bottom - 1 || line.x > one.right || line.x + line.width < one.left));
        if ((!isWhole || isAcross) && i > 0) return [];
        const covers = over(el, lines);
        if (!covers || covers.some((one) => !light.has(one))) return [];
        return [{ id, from: { x: all[0]!.x, y: all[0]!.y }, lines, isVeiled: covers.length > 0, isAcross }];
      });
      put(felt, false);
      return seen;
    },
    /** Where the first of their words stands now: a thing that moved while the pictures were taken is not where they say. */
    where: (numbers: readonly number[]): { x: number; y: number }[] =>
      numbers.map((id) => {
        const el = t.give(id);
        const first = el?.isConnected ? textOf(el).find((one) => one.width > 0 && one.height > 0) : undefined;
        return { x: first?.x ?? -1e6, y: first?.y ?? -1e6 };
      }),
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
