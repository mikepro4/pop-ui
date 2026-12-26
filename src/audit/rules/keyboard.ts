// The Tab key goes through the whole page, and one always sees where it is.
//
// It is walked with the key itself. After each press two things are asked: whether it got on (a page may hold it inside a dialog
// that is open, and nowhere else), and whether anything on the screen shows where it is. That is told by the drawn pixels round the
// control, with the keyboard there and with it gone on: a ring, a ground, a line, whatever it is, changes some of them.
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
  /** A screen reader is told to pass over it. */
  isSilent: boolean;
  /** It says nothing of what it is, and is no place that scrolls. */
  isPlain: boolean;
  /** Inside a dialog that keeps the keyboard while it is open. */
  isKept: boolean;
};

export function stops(t: Tools) {
  const ROOM = 6;
  const focused = (): Element | null => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el === document.body || el === document.documentElement ? null : el;
  };
  const scrolls = (el: Element): boolean => {
    const { overflowX, overflowY } = getComputedStyle(el);
    return (/auto|scroll/.test(overflowY) && el.scrollHeight > el.clientHeight + 1) || (/auto|scroll/.test(overflowX) && el.scrollWidth > el.clientWidth + 1);
  };
  return {
    /** Where the keyboard is, once what the press began is over. */
    async now(): Promise<Stop> {
      await t.drawn();
      t.still();
      await t.drawn();
      const el = focused();
      const scrolled = [scrollX, scrollY, ...[...t.upFrom(el)].map((one) => `${one.scrollLeft},${one.scrollTop}`)].join(' ');
      if (!el) return { id: null, at: { selector: 'body', words: '' }, make: '', round: null, scrolled, isSilent: false, isPlain: false, isKept: false };
      const faces = [el, ...((el as HTMLInputElement).labels ?? [])].map((one) => one.getBoundingClientRect()).filter((one) => one.width > 0 && one.height > 0);
      // What is hidden to be drawn by its neighbours (a checkbox under a picture of one) is seen on them.
      const isTiny = faces.every((one) => one.width <= 2 || one.height <= 2) || Number(getComputedStyle(el).opacity) === 0;
      const near = isTiny ? [...faces, ...[t.parentOf(el), el.nextElementSibling].flatMap((one) => one?.getBoundingClientRect() ?? [])] : faces;
      const [left, top] = [Math.max(0, Math.min(...near.map((one) => one.left)) - ROOM), Math.max(0, Math.min(...near.map((one) => one.top)) - ROOM)];
      const [right, bottom] = [Math.min(innerWidth, Math.max(...near.map((one) => one.right)) + ROOM), Math.min(innerHeight, Math.max(...near.map((one) => one.bottom)) + ROOM)];
      return {
        id: t.hold(el),
        at: t.placeOf(el),
        make: t.makeOf(el),
        round: right - left > 1 && bottom - top > 1 ? { x: left, y: top, width: right - left, height: bottom - top } : null,
        scrolled,
        isSilent: t.around(el, '[aria-hidden="true"]') !== null,
        isPlain: !el.matches(t.CONTROLS) && !el.hasAttribute('role') && !scrolls(el) && !el.matches('iframe, object, embed, audio, video, [contenteditable]') && !el.localName.includes('-') && /^(?:div|span|p|section|article|li|ul|ol|td|tr|img|svg|h[1-6]|label|header|footer|main|aside|figure)$/.test(el.localName),
        isKept: t.around(el, 'dialog:modal, [aria-modal="true"]') !== null,
      };
    },
    /** Those the keyboard should come to, by their numbers. */
    all: (): number[] =>
      t.everything().filter((el) => el instanceof HTMLElement && el.tabIndex >= 0 && el.matches(`${t.CONTROLS}, [tabindex]`) && el.checkVisibility({ visibilityProperty: true }) && !el.matches(':disabled') && !t.around(el, '[inert]') && !(el instanceof HTMLInputElement && el.type === 'radio')).map((el) => t.hold(el)),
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
  says: others ? `the Tab key goes round ${others + 1} things here and never gets out` : 'the Tab key does not get out of it, nor does Esc',
  needs: 'a way on',
  todo: 'let Tab go on, or let Esc give it back',
  off: 3,
});

export const unseenFault = ({ at, make, round }: Stop): Fault => ({
  rule: 'keyboard',
  kind: `unseen ${make}`,
  at,
  says: round ? 'the keyboard comes here, and not one pixel shows it' : 'the keyboard comes here, and it is nowhere on the screen',
  needs: 'to be seen',
  todo: round ? 'a :focus-visible of its own: a ring, a ground' : 'take it out of the way of Tab while it is hidden (inert, display: none)',
  off: round ? 1 : 1.2,
});

export const silentFault = ({ at, make }: Stop): Fault => ({
  rule: 'name',
  kind: `silent ${make}`,
  at,
  says: 'the keyboard comes here, and a screen reader is told to pass over it',
  needs: 'both or neither',
  todo: 'take away aria-hidden, or give it tabindex="-1"',
  off: 0.9,
});

export const plainFault = ({ at, make }: Stop): Fault => ({
  rule: 'name',
  kind: `plain ${make}`,
  at,
  says: 'the keyboard stops here, and nothing says what it is',
  needs: 'a role',
  todo: 'a <button>, a role with a name, or no tabindex',
  off: 0.7,
});
