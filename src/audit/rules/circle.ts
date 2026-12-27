// A circle is a true circle: as wide as it is tall, and round, not the squarer curve of a superellipse.
//
// Held to it is what was meant as one: a box that is round all the way (half its side) and all but square, and a circle of an SVG.
// Left out: what is plainly longer one way (a pill, an ellipse that was meant), what holds more than a sign, and a blur.
import type { Place, Tools } from '../tools.ts';
import { px, type Fault } from './rule.ts';

export type Oval = { at: Place; make: string; width: number; height: number; is: 'oval' | 'squarish' | 'stretched' };

export function circles(t: Tools) {
  /** Chrome tells `round` as the superellipse of 1. */
  const ROUND = /^(?:round|superellipse\(1\))(?: (?:round|superellipse\(1\)))*$/;
  return (within?: number): Oval[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    const LARGEST = 200;
    return t.everything(root).flatMap((el): Oval[] => {
      if (el instanceof SVGCircleElement) {
        const to = el.getScreenCTM();
        if (!to || !t.shown(el)) return [];
        const [across, down] = [Math.hypot(to.a, to.b), Math.hypot(to.c, to.d)];
        const size = el.r.baseVal.value * 2;
        if (Math.abs(across - down) * size < 0.75 || Math.abs(across / down - 1) < 0.03) return [];
        return [{ at: t.placeOf(el), make: t.makeOf(el), width: size * across, height: size * down, is: 'stretched' }];
      }
      if (!(el instanceof HTMLElement) || !el.offsetWidth || !el.offsetHeight || !t.shown(el)) return [];
      const style = getComputedStyle(el);
      const corners = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
      const [width, height] = [Number.parseFloat(style.width) || el.offsetWidth, Number.parseFloat(style.height) || el.offsetHeight];
      const [wide, tall] = style.boxSizing === 'border-box' ? [width, height] : [el.offsetWidth, el.offsetHeight];
      const half = Math.min(wide, tall) / 2;
      const isShare = corners.every((one) => /^(?:5\d|[6-9]\d|\d{3,})(?:\.\d+)?%/.test(one));
      const isRound = isShare || corners.every((one) => !one.includes('%') && t.pixels(one) >= half - 0.25);
      if (!isRound || Math.max(wide, tall) > LARGEST || Math.max(wide, tall) < 4 || /blur/.test(style.filter)) return [];
      const isDrawn = style.backgroundImage !== 'none' || !/^(?:transparent|rgba\(.*, 0\))$|\/ 0\)$/.test(style.backgroundColor) || t.pixels(style.borderTopWidth) > 0 || style.boxShadow !== 'none' || el.localName === 'img';
      if (!isDrawn) return [];
      // A picture with corners a little rounded, squeezed until they meet, was never meant for a circle.
      if (el.localName === 'img' && !isShare && t.pixels(corners[0]!) < 16) return [];
      const words = el.innerText.trim();
      const off = Math.abs(wide - tall);
      const isNear = off / Math.max(wide, tall) < 0.22;
      // Half of each side makes an ellipse whatever it holds. Round ends alone make a pill, where it has words to be a pill for:
      // then it is wrong only when it is narrower than it is tall.
      const isMeant = isShare || words.length < 1 || (words.length < 3 && wide < tall);
      if (isNear && isMeant && off > 0.6) return [{ at: t.placeOf(el), make: t.makeOf(el), width: wide, height: tall, is: 'oval' }];
      // The kit gives every part of its own a superellipse's corners, so a round one of them has to say that it is round. Elsewhere
      // who asks for both means both.
      const shape = style.getPropertyValue('corner-shape').trim();
      if (off < 0.6 && /(?:^| )pu-/.test(el.className) && shape && !ROUND.test(shape)) return [{ at: t.placeOf(el), make: t.makeOf(el), width: wide, height: tall, is: 'squarish' }];
      return [];
    });
  };
}

export const circleFaults = (ovals: readonly Oval[]): Fault[] =>
  ovals.map(({ at, make, width, height, is }) => ({
    rule: 'circle',
    kind: `${make} ${is}`,
    at,
    says: is === 'squarish' ? `a circle of ${px(width)} px drawn with a superellipse’s corners` : `a circle of ${px(width)} × ${px(height)} px`,
    needs: null,
    todo: is === 'squarish' ? 'corner-shape: round' : is === 'stretched' ? 'keep the drawing’s proportions (preserveAspectRatio)' : 'give both sides one size, and flex: none in a row',
    off: is === 'squarish' ? 0.3 : Math.abs(width - height) / Math.max(width, height) * 4,
  }));
