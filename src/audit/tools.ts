// What every rule asks of a page. It runs in the page, not here: `tools` is written out as text and evaluated there (kit.ts),
// so it holds all it uses and names nothing outside itself. The rules' own functions are the same, and are given these.

/** An element as a person finds it again. */
export type Place = {
  /** Chosen so that it can be pasted: document.querySelector(…). Through a shadow tree it is written with >>>. */
  selector: string;
  /** The words on it, or what it is called where it has none. */
  words: string;
  /** Where it has neither: the words it stands beside. */
  by?: string;
  /** The rules that whoever asked told us to leave it alone by. */
  left?: string[];
};

/** `passes` are what is left alone: every rule (null) or one, in the places a selector names. */
export function tools(passes: readonly { rule: string | null; selector: string | null }[] = []) {
  const WORDS = /[\p{L}\p{N}]/u;
  /** What a person presses. */
  const CONTROLS = ['a[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea', 'summary', ...['button', 'link', 'checkbox', 'switch', 'radio', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'slider', 'spinbutton', 'combobox', 'textbox', 'searchbox', 'treeitem'].map((role) => `[role="${role}"]`)].join(', ');

  /** What an element stands in, out of a shadow tree too. */
  const parentOf = (el: Element): Element | null => el.assignedSlot ?? el.parentElement ?? (el.getRootNode() as ShadowRoot).host ?? null;
  function* upFrom(el: Element | null): Generator<Element> {
    for (let at = el; at; at = parentOf(at)) yield at;
  }
  /** `closest`, out of a shadow tree too. */
  const around = (el: Element | null, selector: string): Element | null => {
    for (const one of upFrom(el)) if (one.matches(selector)) return one;
    return null;
  };
  const holds = (outer: Element, inner: Element): boolean => {
    for (const one of upFrom(inner)) if (one === outer) return true;
    return false;
  };

  /** No part of the page: what a framework or a tool lays over it while it is being made. And all that we were told to leave alone. */
  const AWAY = ['nextjs-portal', '#__next-build-watcher', 'vite-error-overlay', '#webpack-dev-server-client-overlay', 'astro-dev-toolbar', '#nuxt-devtools-container', 'nuxt-devtools-frame', '.tsqd-parent-container', '.TanStackRouterDevtools', '#svelte-inspector-host', 'vercel-live-feedback', '#react-scan-root', ...passes.flatMap(({ rule, selector }) => (rule === null && selector ? [selector] : []))].join(', ');
  const isAway = (el: Element): boolean => around(el, AWAY) !== null;

  /** Every element under `root`, in the order of the document, through the shadow trees that are open. */
  const everything = (root: ParentNode = document): Element[] => {
    const out: Element[] = [];
    const walk = (at: ParentNode): void => {
      const away = at.querySelector(AWAY) !== null;
      for (const el of at.querySelectorAll('*')) {
        if (away && el.closest(AWAY)) continue;
        out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    walk(root);
    return out;
  };

  /** Whether it is drawn at all: not off, not see-through, and with a size. */
  const shown = (el: Element): boolean => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const box = el.getBoundingClientRect();
    return box.width > 1 && box.height > 1;
  };
  /** A control that cannot be used now, or a part of one, or its label. */
  const isOff = (el: Element): boolean => {
    for (const one of upFrom(el)) {
      if (one.matches(':disabled, [aria-disabled="true"], [inert]')) return true;
      if (one instanceof HTMLLabelElement && one.control?.matches(':disabled, [aria-disabled="true"]')) return true;
    }
    return false;
  };
  /** The part of a box that nothing it stands in cuts off, as far as each has a scroller or a clip. */
  const uncut = (el: Element, box: { left: number; top: number; right: number; bottom: number } = el.getBoundingClientRect()): { left: number; top: number; right: number; bottom: number } => {
    let { left, top, right, bottom } = box;
    let inner = el;
    for (const one of upFrom(parentOf(el))) {
      // What is fixed to the window is cut off by nothing it stands in.
      if (one === document.body || one === document.documentElement || getComputedStyle(inner).position === 'fixed') break;
      inner = one;
      const { overflowX, overflowY } = getComputedStyle(one);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const room = one.getBoundingClientRect();
      if (overflowX !== 'visible') [left, right] = [Math.max(left, room.left), Math.min(right, room.right)];
      if (overflowY !== 'visible') [top, bottom] = [Math.max(top, room.top), Math.min(bottom, room.bottom)];
    }
    return { left, top, right, bottom };
  };
  /** Among the words of a sentence: a link there is as tall as the line, and a ground behind it is a highlight. */
  const isInSentence = (el: Element): boolean => {
    if (!getComputedStyle(el).display.startsWith('inline')) return false;
    let block = parentOf(el);
    while (block && getComputedStyle(block).display.startsWith('inline')) block = parentOf(block);
    if (!block) return false;
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let text = walk.nextNode() as Text | null; text; text = walk.nextNode() as Text | null) {
      if (!WORDS.test(text.data) || (text.parentElement && holds(el, text.parentElement))) continue;
      const control = around(text.parentElement, CONTROLS);
      if (!control || !holds(block, control)) return true;
    }
    return false;
  };
  /** What stands at a place of the window, inside a shadow tree too. */
  const at = (x: number, y: number): Element | null => {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  };
  /** What holds its place while the page goes by, and has this in it: a bar at the top, a dialog. */
  const pinnedOf = (el: Element): Element | null => {
    for (const one of upFrom(el)) if (/fixed|sticky/.test(getComputedStyle(one).position)) return one;
    return null;
  };
  /** Whether a part of it lies under something pinned that it does not stand in: it goes by there, and is not seen as it is. */
  const isUnderPinned = (el: Element): boolean => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return [[0.5, 0.5], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]].some(([across = 0, down = 0]) => {
      const on = at(left + 1 + (width - 2) * across, top + 1 + (height - 2) * down);
      if (!on || holds(el, on) || holds(on, el)) return false;
      const pinned = pinnedOf(on);
      return pinned !== null && !holds(pinned, el);
    });
  };
  /** Brought to the middle of the window, at once; where something pinned lies over it there, to the foot of it or to the head. */
  const bring = (el: Element): void => {
    for (const block of ['center', 'end', 'start', 'center'] as const) {
      el.scrollIntoView({ block, inline: 'center', behavior: 'instant' });
      if (!isUnderPinned(el)) return;
    }
  };

  const pixels = (text: string): number => Number.parseFloat(text) || 0;

  // ------------------------------------------------------------------------------------------------ where it is

  /** A name a program made: it says nothing to a person, and is another tomorrow. */
  const isMade = (name: string): boolean => /^(?:css|sc|jsx|emotion|svelte|astro)-|[:«»]|_r_[a-z\d]*_?|\d{4,}|(?:^|[-_])(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{5,}$/i.test(name);
  const quoted = (text: string): string => `"${text.replace(/["\\]/g, '\\$&')}"`;

  /** Ways to say which element this is, by itself, the plainest first. */
  const namesOf = (el: Element): string[] => {
    // A tag may have a colon in it (<o:p>, out of a text written elsewhere).
    const tag = CSS.escape(el.localName);
    const out: string[] = [];
    if (el.id && !isMade(el.id)) out.push(`#${CSS.escape(el.id)}`);
    // Where a class stands for one measure each, there are many, and none of them names the thing.
    const classes = [...el.classList].filter((one) => /^[\w-]+$/.test(one) && !isMade(one));
    const named = el.classList.length > 5 ? [] : classes;
    for (const one of named) out.push(`.${one}`);
    for (const name of ['data-testid', 'name', 'aria-label', 'href', 'title', 'placeholder', 'alt', 'role', 'type']) {
      const value = el.getAttribute(name);
      if (value && value.length < 60 && !isMade(value)) out.push(`${named[0] ? `.${named[0]}` : tag}[${name}=${quoted(value)}]`);
    }
    if (named.length > 1) out.push(`.${named.join('.')}`);
    out.push(tag);
    return out;
  };

  const selectorOf = (el: Element): string => {
    const root = el.getRootNode() as Document | ShadowRoot;
    if ('host' in root) return `${selectorOf(root.host)} >>> ${within(el, root)}`;
    return within(el, root);
  };
  const within = (el: Element, root: Document | ShadowRoot): string => {
    const only = (selector: string): boolean => {
      try {
        return root.querySelectorAll(selector).length === 1;
      } catch {
        return false;
      }
    };
    const own = namesOf(el);
    const alone = own.find(only);
    if (alone) return alone;
    let up = el.parentElement;
    for (let far = 0; up && far < 6; up = up.parentElement, far += 1)
      for (const outer of namesOf(up).slice(0, -1)) {
        if (!only(outer)) continue;
        const both = own.map((inner) => `${outer} ${inner}`).find(only);
        if (both) return both;
      }
    // Nothing on it tells it from its neighbours: it is told by its place among them, as far up as it takes.
    const steps: string[] = [];
    for (let one: Element | null = el; one; one = one.parentElement) {
      const beside = [...(one.parentElement?.children ?? [one])];
      const first = namesOf(one).find((name) => /^[.#][\w-]+$/.test(name)) ?? CSS.escape(one.localName);
      const [alike, same] = [beside.filter((other) => other.matches(first)), beside.filter((other) => other.localName === one.localName)];
      steps.unshift(alike.length === 1 ? first : `${first}:nth-of-type(${same.indexOf(one) + 1})`);
      if (only(steps.join(' > '))) break;
    }
    return steps.join(' > ');
  };

  const LONGEST = 42;
  const cut = (text: string): string => {
    // Without what has no width: such a letter is there for the line, and is no word.
    const one = text.replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    return one.length > LONGEST ? `${one.slice(0, LONGEST - 1).trimEnd()}…` : one;
  };
  const wordsOf = (el: Element): string => {
    const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? (/^(?:checkbox|radio|range|color|file|image)$/.test(el.type) ? '' : el.value || el.placeholder) : '';
    const seen = cut(field || (el instanceof HTMLElement ? el.innerText : el.textContent) || '');
    if (seen) return seen;
    const label = el instanceof HTMLInputElement ? el.labels?.[0]?.innerText : '';
    return cut(el.getAttribute('aria-label') || label || el.getAttribute('title') || el.getAttribute('alt') || el.querySelector('img[alt]')?.getAttribute('alt') || '');
  };
  const placeOf = (el: Element): Place => {
    const left = passes.flatMap(({ rule, selector }) => (rule !== null && selector && around(el, selector) ? [rule] : []));
    const words = wordsOf(el);
    let by = '';
    if (!words)
      for (const one of upFrom(parentOf(el))) {
        by = one instanceof HTMLElement ? one.innerText.trim() : '';
        if (by) break;
      }
    return { selector: selectorOf(el), words, ...(by && by.length < 80 ? { by: cut(by) } : {}), ...(left.length ? { left } : {}) };
  };
  /** The same for things made alike: a list's rows, the buttons of a bar. */
  const makeOf = (el: Element): string => [el.localName, el.getAttribute('role') ?? '', el.getAttribute('type') ?? '', [...el.classList].sort().join('.')].join(' ');

  // ------------------------------------------------------------------------------------------------ held between questions

  const held: Element[] = [];
  const numbers = new WeakMap<Element, number>();
  /** A number by which the element is asked for again. */
  const hold = (el: Element): number => {
    const known = numbers.get(el);
    if (known !== undefined) return known;
    numbers.set(el, held.push(el) - 1);
    return held.length - 1;
  };
  const give = (number: number): Element | undefined => held[number];

  // ------------------------------------------------------------------------------------------------ motion

  /** Things under a motion that never ends, whose strength or colour it changes. */
  const restless = new WeakSet<Element>();
  /** What is under way comes to its end, and what never ends stands still: nothing is measured half way. */
  const still = (): void => {
    for (const one of document.getAnimations()) {
      const effect = one.effect as KeyframeEffect | null;
      if (Number(effect?.getComputedTiming().endTime) < Infinity) {
        try {
          one.finish();
        } catch {
          // One that is played backwards from nowhere has no end to go to.
        }
        continue;
      }
      one.pause();
      if (effect?.target && effect.getKeyframes().some((frame) => 'opacity' in frame || 'color' in frame || 'backgroundColor' in frame)) restless.add(effect.target);
    }
  };
  const isRestless = (el: Element): boolean => {
    for (const one of upFrom(el)) if (restless.has(one)) return true;
    return false;
  };
  /** Two frames later. */
  const drawn = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

  /** The kit's own, or in a place whose sizes the kit was told to set. */
  const isKits = (el: Element): boolean => around(el, '[class^="pu-"], [class*=" pu-"], [data-density]') !== null;

  return { WORDS, CONTROLS, parentOf, upFrom, around, holds, isAway, everything, shown, isOff, uncut, isInSentence, at, pinnedOf, isUnderPinned, bring, pixels, selectorOf, wordsOf, placeOf, makeOf, hold, give, still, isRestless, drawn, isKits };
}

export type Tools = ReturnType<typeof tools>;
