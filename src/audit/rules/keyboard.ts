// The Tab key goes through the whole page, and one always sees where it is.
//
// It is walked with the key itself. After each press two things are asked: whether it got on (a page may hold it inside a dialog
// that is open, and nowhere else), and whether anything on the screen shows where it is. That is told by the drawn pixels, with
// the keyboard there and with it gone on: a ring, a ground, a line, wherever it is drawn, changes some of them. In a field that
// is typed in, the caret shows it; and what goes on inside a frame, a film or a date field is not ours to see.
import type { Place, Tools } from '../tools.ts';
import type { Rect } from '../pictures.ts';
import type { Fault } from './rule.ts';

export type Stop = {
  /** Its number, or null where the keyboard is on nothing. */
  id: number | null;
  at: Place;
  make: string;
  /** Where it would be seen: its place and that of its label, with some room; null where none of it is in the window. */
  round: Rect | null;
  /** How the window is scrolled: two pictures are of the same place only where this is the same. */
  scrolled: string;
  /** Something else is drawn over the middle of it. */
  isCovered: boolean;
  /** A caret shows where the keyboard is. */
  isTyped: boolean;
  /** It has stops of its own inside that nobody outside is told of. */
  isDeep: boolean;
  /** A screen reader is told to pass over it. */
  isSilent: boolean;
  /** It says nothing of what it is, and is no place that scrolls. */
  isPlain: boolean;
  /** Inside a dialog that keeps the keyboard while it is open. */
  isKept: boolean;
  /** No part of the page itself (a tool of whoever makes it). */
  isAway: boolean;
};

export function stops(t: Tools) {
  const ROOM = 6;
  const TYPED = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="range"], [type="file"], [type="color"], [type="image"]), textarea, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]';
  const DEEP = 'iframe, object, embed, audio, video, input:is([type="date"], [type="datetime-local"], [type="month"], [type="week"], [type="time"])';
  const focused = (): Element | null => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el === document.body || el === document.documentElement ? null : el;
  };
  const scrolls = (el: Element): boolean => {
    const { overflowX, overflowY } = getComputedStyle(el);
    return (/auto|scroll/.test(overflowY) && el.scrollHeight > el.clientHeight + 1) || (/auto|scroll/.test(overflowX) && el.scrollWidth > el.clientWidth + 1);
  };
  /** The dialog that stands open over the page and shuts off the rest of it, as the browser itself does it; the one the keyboard is in, where there are several. */
  const shutBy = (): Element | null => {
    const open = t.everything().filter((el) => el.matches('dialog:modal'));
    const on = focused();
    return open.findLast((one) => on !== null && t.holds(one, on)) ?? open.at(-1) ?? null;
  };
  /** In a text that is being edited a link is words: the keyboard passes over it. */
  const isWords = (el: Element): boolean => el instanceof HTMLAnchorElement && el.isContentEditable && !el.hasAttribute('tabindex');
  const boxesOf = (all: readonly (Element | null)[]): DOMRect[] => all.flatMap((one) => one?.getBoundingClientRect() ?? []).filter((one) => one.width > 0 && one.height > 0);
  return {
    /** How the thing is made that the keyboard is on. */
    make(): string {
      const el = focused();
      return el ? t.makeOf(el) : '';
    },
    /** Where the keyboard is; and where a picture is wanted of it, once what the press began is over. */
    async now(isWanted: boolean): Promise<Stop> {
      if (isWanted) {
        await t.drawn();
        t.still();
        await t.drawn();
      }
      const el = focused();
      const scrolled = `${scrollX} ${scrollY}`;
      if (!el) return { id: null, at: { selector: 'body', words: '' }, make: '', round: null, scrolled, isCovered: false, isTyped: false, isDeep: false, isSilent: false, isPlain: false, isKept: false, isAway: false };
      const own = boxesOf([el, ...((el as HTMLInputElement).labels ?? [])]);
      // One that has no size of its own is where the things in it are.
      const faces = own.length ? own : boxesOf(t.everything(el));
      // What is hidden to be drawn by its neighbours (a checkbox under a picture of one) is seen on them.
      const isTiny = faces.every((one) => one.width <= 2 || one.height <= 2) || Number(getComputedStyle(el).opacity) === 0;
      const near = isTiny ? [...faces, ...boxesOf([t.parentOf(el), el.nextElementSibling])] : faces;
      const [left, top] = [Math.max(0, Math.min(...near.map((one) => one.left)) - ROOM), Math.max(0, Math.min(...near.map((one) => one.top)) - ROOM)];
      const [right, bottom] = [Math.min(innerWidth, Math.max(...near.map((one) => one.right)) + ROOM), Math.min(innerHeight, Math.max(...near.map((one) => one.bottom)) + ROOM)];
      const round = right - left > 1 && bottom - top > 1 ? { x: left, y: top, width: right - left, height: bottom - top } : null;
      const over = round && !isTiny ? t.at((left + right) / 2, (top + bottom) / 2) : null;
      return {
        id: t.hold(el),
        at: t.placeOf(el),
        make: t.makeOf(el),
        round,
        scrolled,
        isCovered: over !== null && !t.holds(el, over) && !t.holds(over, el) && !(t.around(over, 'label') as HTMLLabelElement | null)?.control?.isSameNode(el),
        isTyped: el.matches(TYPED),
        isDeep: el.matches(DEEP) || (el.localName.includes('-') && !el.shadowRoot),
        isSilent: t.around(el, '[aria-hidden="true"]') !== null,
        isPlain: !el.matches(t.CONTROLS) && !el.hasAttribute('role') && !scrolls(el) && !el.matches('[contenteditable]') && /^(?:div|span|p|li|td|tr|img|svg|h[1-6]|label)$/.test(el.localName),
        isKept: t.around(el, 'dialog[open], [aria-modal="true"], [role="dialog"], [role="alertdialog"]') !== null,
        isAway: t.isAway(el),
      };
    },
    /** Those the keyboard should come to, by their numbers, in the order of the page. One that hands it on to what is in it has none itself. */
    all(): number[] {
      const over = shutBy();
      return t.everything().filter((el) => (el as HTMLElement).tabIndex >= 0 && !el.shadowRoot?.delegatesFocus && el.matches(`${t.CONTROLS}, [tabindex]`) && el.checkVisibility({ visibilityProperty: true }) && !el.matches(':disabled, input[type="radio"]') && !t.around(el, '[inert]') && !isWords(el) && (!over || t.holds(over, el))).map((el) => t.hold(el));
    },
    /** Whether a dialog stands over the page that shuts off the rest of it. */
    isShut: (): boolean => shutBy() !== null,
    /** Puts the keyboard there. */
    async put(id: number): Promise<void> {
      (t.give(id) as HTMLElement | undefined)?.focus();
      await t.drawn();
    },
    /** Whether the page takes the keyboard back from a place it was put. */
    async takesBack(id: number, to: readonly number[]): Promise<boolean> {
      const el = t.give(id) as HTMLElement | undefined;
      if (!el?.isConnected) return false;
      el.focus();
      await t.drawn();
      await new Promise((done) => setTimeout(done, 60));
      const now = focused();
      return now !== null && now !== el && to.some((one) => t.give(one) === now);
    },
  };
}

export const stuckFault = (at: Place, others: number): Fault => ({
  rule: 'keyboard',
  kind: `stuck ${at.selector}`,
  at,
  says: others ? `Tab goes round ${others + 1} things here and never gets out` : 'Tab does not get out of it, nor does Esc',
  needs: null,
  todo: 'let Tab go on, or let Esc give it back',
  off: 3,
});

export const unseenFault = ({ at, make, round, isCovered }: Stop): Fault => ({
  rule: 'keyboard',
  kind: `unseen ${make} ${round ? isCovered : 'out'}`,
  at,
  says: !round ? 'the keyboard comes here, and it is nowhere on the screen' : isCovered ? 'the keyboard comes here, under something that covers it' : 'the keyboard comes here, and not one pixel shows it',
  needs: null,
  todo: !round ? 'keep it out of the way of Tab while it is hidden: inert, or display: none' : isCovered ? 'scroll-padding on the page, as tall as what covers it' : 'a :focus-visible of its own: a ring, a ground',
  off: round ? 1 : 1.2,
});

export const silentFault = ({ at, make }: Stop): Fault => ({
  rule: 'name',
  kind: `silent ${make}`,
  at,
  says: 'the keyboard comes here, and a screen reader is told to pass over it',
  needs: null,
  todo: 'take away aria-hidden, or give it tabindex="-1"',
  off: 0.9,
});

export const plainFault = ({ at, make }: Stop): Fault => ({
  rule: 'name',
  kind: `plain ${make}`,
  at,
  says: 'the keyboard stops here, and nothing says what it is',
  needs: null,
  todo: 'a <button>, a role and a name, or no tabindex',
  off: 0.7,
});
