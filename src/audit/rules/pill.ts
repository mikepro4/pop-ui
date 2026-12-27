// A word sits in the middle of its pill: of a button, a badge, a tab, whatever is pressed or rounded, has a ground or a line of
// its own, and holds one word or one line of them.
//
// What is held to the middle is what the eye takes for the word: from the line it stands on to the top of its capitals, or of
// its small letters; either will do. The place of its ink is read from the drawn pixels, never from the line's box, which says
// nothing of where a typeface puts its letters in it. Across, only a word that is meant to be in the middle is held to it.
import type { Place, Tools } from '../tools.ts';
import { px, type Fault } from './rule.ts';

export type Pill = {
  /** What bears the word, and what it is in the middle of. */
  id: number;
  box: number;
  at: Place;
  make: string;
  /** How far in its corners are round. */
  round: number;
  /** Over the line it stands on: a capital, a small letter, this word; and this word under it. */
  cap: number;
  small: number;
  over: number;
  under: number;
  isCentred: boolean;
  /** How far off it is by the boxes alone: a picture is asked for where there is a doubt. */
  guess: number;
};

/** What the page's own lines say is off by this much may be off by a pixel. */
export const DOUBT = 0.45;
/** Off by more than this is seen: a pixel, and in a tall one a little more. The quarter is what a drawing's own pixels give or take. */
const mostOf = (height: number): number => Math.max(1.25, height * 0.03);

export function pills(t: Tools) {
  const draw = new OffscreenCanvas(1, 1).getContext('2d')!;
  const TALLEST = 64;
  /** Letters that stand on a line, with capitals and small ones. */
  const LETTERS = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\s]+$/u;

  const hasGround = (style: CSSStyleDeclaration): boolean => {
    const isSeen = (colour: string): boolean => !/^(?:transparent|rgba\(.*, 0\))$|\/ 0\)$/.test(colour);
    if (style.backgroundImage !== 'none' || isSeen(style.backgroundColor)) return true;
    const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
    if (sides.every((side) => t.pixels(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && isSeen(style[`border${side}Color`]))) return true;
    // A line drawn as a shadow: no blur, and as wide on every side.
    return /(?:^|, )(?:rgb|oklab|oklch|color|lab|lch)[^)]*\) 0px 0px 0px [1-9.]/.test(style.boxShadow);
  };

  /** Something beside the word that no element is: a sign a rule puts before or after it, or a picture for a ground. */
  const hasSign = (el: Element): boolean =>
    /url\(/.test(getComputedStyle(el).backgroundImage) ||
    ['::before', '::after'].some((which) => {
      const { content, display, position, width } = getComputedStyle(el, which);
      return content !== 'none' && content !== 'normal' && display !== 'none' && position !== 'absolute' && t.pixels(width) > 1;
    });
  /** Whether what lies in it is laid in its middle, by what it says itself. */
  const isMiddling = ({ display, flexDirection, alignItems, justifyContent, justifyItems, textAlign }: CSSStyleDeclaration): boolean =>
    display.includes('flex') ? /center|around|evenly/.test(flexDirection.startsWith('column') ? alignItems : justifyContent)
    : display.includes('grid') ? /center/.test(justifyItems + justifyContent)
    : textAlign === 'center';
  /** Whether a word is meant to be in the middle: wherever there is room beside it, on the way out to its box, the room says so. */
  const isMeant = (el: Element, box: Element, width: number): boolean => {
    let [inner, isSaid] = [width, false];
    for (const one of t.upFrom(el)) {
      const style = getComputedStyle(one);
      const room = style.display === 'inline' ? 0 : one.clientWidth - t.pixels(style.paddingLeft) - t.pixels(style.paddingRight) - inner;
      if (room > 3 && !isMiddling(style)) return false;
      // A button says so of its words by itself; with no room beside them, only what somebody wrote counts.
      isSaid ||= room > 3 || (one === box && style.display !== 'inline-block' && isMiddling(style));
      if (one === box) return isSaid;
      inner = one.getBoundingClientRect().width;
    }
    return false;
  };
  const cornersOf = (style: CSSStyleDeclaration): string[] => [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius];
  const isRounded = (style: CSSStyleDeclaration): boolean => cornersOf(style).every((one) => t.pixels(one) >= 2);
  /**
   * How far a word goes over the line it stands on, and under it. Where a system says so in whole pixels only (Linux, most often),
   * which is too coarse for a word of ten, it is asked of one eight times as large.
   */
  const reachOf = (style: CSSStyleDeclaration, words: string): { over: number; under: number } => {
    const at = (by: number): { over: number; under: number } => {
      draw.font = `${style.fontStyle} ${style.fontWeight} ${t.pixels(style.fontSize) * by}px ${style.fontFamily}`;
      const { actualBoundingBoxAscent, actualBoundingBoxDescent } = draw.measureText(words);
      return { over: actualBoundingBoxAscent / by, under: actualBoundingBoxDescent / by };
    };
    const plain = at(1);
    return Number.isInteger(plain.over) && Number.isInteger(plain.under) ? at(8) : plain;
  };

  return (within?: number): Pill[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    const out: Pill[] = [];
    for (const el of within === undefined ? t.everything() : [root as Element, ...t.everything(root)]) {
      const own = [...el.childNodes].filter((node): node is Text => node instanceof Text && t.WORDS.test(node.data));
      const [text] = own;
      if (own.length !== 1 || !text || !(el instanceof HTMLElement) || !t.shown(el)) continue;
      const range = document.createRange();
      range.selectNodeContents(text);
      const lines = [...range.getClientRects()].filter((one) => one.width > 0);
      const [line] = lines;
      if (!line || lines.length > 1) continue;
      let box: HTMLElement | null = null;
      for (const one of t.upFrom(el)) {
        if (one.getBoundingClientRect().height > TALLEST) break;
        if (one instanceof HTMLElement && hasGround(getComputedStyle(one))) {
          box = one;
          break;
        }
      }
      // One laid at a place of its own is a mark on a picture, the number of a ruler or a chart, and no word of the box's.
      if (box && [...t.upFrom(el)].some((one) => t.holds(box!, one) && one !== box && /absolute|fixed/.test(getComputedStyle(one).position))) continue;
      // One word and nothing beside it but a sign.
      const words = el.innerText.trim();
      if (!box || box.innerText.trim() !== words || !LETTERS.test(words) || box.querySelector('input, textarea, select')) continue;
      const style = getComputedStyle(el);
      if (style.writingMode !== 'horizontal-tb' || style.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth) continue;
      if ([...t.upFrom(box)].some((one) => getComputedStyle(one).transform !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(getComputedStyle(one).transform))) continue;
      const [{ over, under }, { over: cap }, { over: small }] = [reachOf(style, words), reachOf(style, 'H'), reachOf(style, 'x')];
      if (!cap || !small) continue;
      const outer = box.getBoundingClientRect();
      const middle = (outer.top + outer.bottom) / 2;
      draw.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const base = line.top + Math.round(draw.measureText(words).fontBoundingBoxAscent);
      const guess = Math.max(base - cap / 2 - middle, middle - (base - small / 2), 0);
      const boxStyle = getComputedStyle(box);
      if (!box.matches(t.CONTROLS) && !isRounded(boxStyle) && !boxStyle.display.startsWith('inline')) continue;
      // A highlight in a sentence, a word of code in it: as tall as its typeface makes it, and on the line of the others.
      if (boxStyle.display === 'inline' && t.isInSentence(box)) continue;
      // What else is drawn in it: beside the word it is a sign; over it or under it, the word shares the height, and has no middle.
      const others = t.everything(box).filter((one) => one !== el && !t.holds(one, el) && t.shown(one)).map((one) => one.getBoundingClientRect());
      if (others.some((one) => one.top >= line.bottom - 2 || one.bottom <= line.top + 2)) continue;
      const signs = others.length > 0 || [...t.upFrom(el)].some((one) => t.holds(box, one) && hasSign(one));
      // Meant to be in the middle across: what it lies in says so, or its box is no wider than it asks for. Where a mask cuts the
      // box (faces over one another, each cut round the next), that is the middle of what is left of it, which no box tells.
      const [left, right] = [line.left - outer.left, outer.right - line.right];
      const isCentred = !signs && boxStyle.maskImage === 'none' && (Math.abs(left - right) < 3 || isMeant(el, box, line.width));
      // A pill is about as wide as its word asks for. A line at the start of a wide block (a line of code), or one that goes on
      // past its end, is text on a panel.
      if (!box.matches(t.CONTROLS) && !isCentred && (Math.max(left, right) > 2 * outer.height || Math.min(left, right) < 0)) continue;
      const round = Math.min(outer.width / 2, outer.height / 2, Math.max(...cornersOf(boxStyle).map((one) => (one.endsWith('%') ? (t.pixels(one) / 100) * outer.height : t.pixels(one)))));
      out.push({ id: t.hold(el), box: t.hold(box), at: t.placeOf(box), make: t.makeOf(box), round, cap, small, over, under, isCentred, guess: Math.max(guess, isCentred ? Math.abs(left - right) / 2 : 0) });
    }
    return out;
  };
}

export type Edges = { left: number; top: number; right: number; bottom: number };

/** How far the word is from the middle, by where its ink is; null where the ink is not this word's alone. */
export function offMiddle(pill: Pill, ink: Edges, box: Edges): { down: number; across: number } | null {
  const [fromTop, fromFoot] = [ink.top + pill.over, ink.bottom - pill.under];
  if (Math.abs(fromTop - fromFoot) > 1.6) return null;
  const base = (fromTop + fromFoot) / 2;
  const middle = (box.top + box.bottom) / 2;
  const [high, low] = [base - pill.cap / 2 - middle, base - pill.small / 2 - middle];
  return { down: high > 0 ? high : low < 0 ? low : 0, across: pill.isCentred ? (ink.left + ink.right) / 2 - (box.left + box.right) / 2 : 0 };
}

export function pillFault(pill: Pill, { down, across }: { down: number; across: number }, height: number): Fault | null {
  const isDown = Math.abs(down) >= Math.abs(across);
  const far = Math.abs(isDown ? down : across);
  if (far <= mostOf(height)) return null;
  const way = isDown ? (down > 0 ? 'low' : 'high') : across > 0 ? 'far right' : 'far left';
  return {
    rule: 'pill',
    kind: `${pill.make} ${way}`,
    at: pill.at,
    says: `its word is ${px(far)} px too ${way}`,
    needs: null,
    todo: isDown ? 'the same room over and under, with a line height of 1' : 'the same room at both sides (letter spacing adds some after the last letter)',
    off: far / 4,
  };
}
