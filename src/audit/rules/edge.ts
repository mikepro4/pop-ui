// No coloured line runs along one edge of a rounded shape: it bends round two corners and breaks off, and says nothing that the
// shape itself could not. A grey hairline between two things is no such line, nor is one the colour of what it stands on, nor
// one that measures something (a progress, a slider), nor a ring that is coloured in part (what turns while one waits).
import type { Place, Tools } from '../tools.ts';
import { px, type Fault } from './rule.ts';

export type Line = { at: Place; make: string; side: 'top' | 'right' | 'bottom' | 'left'; width: number; by: 'border' | 'shadow' | 'strip' };

export function edges(t: Tools) {
  const draw = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  const read = (colour: string): [number, number, number, number] => {
    draw.clearRect(0, 0, 1, 1);
    draw.fillStyle = colour;
    draw.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = draw.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  /** How far a colour is from a grey, 0 to 1, by its strength; and its hue. */
  const hueOf = (colour: string): { strength: number; hue: number } => {
    const [r, g, b, a] = read(colour);
    const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
    const d = most - least;
    const hue = !d ? 0 : most === r ? (((g - b) / d + 6) % 6) * 60 : most === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    return { strength: (d / 255) * a, hue };
  };
  const isColoured = (colour: string, ground: string): boolean => {
    const [line, under] = [hueOf(colour), hueOf(ground)];
    if (line.strength < 0.2) return false;
    // A darker foot of the thing's own colour is its thickness.
    const apart = Math.abs(line.hue - under.hue);
    return under.strength < 0.2 || Math.min(apart, 360 - apart) > 40;
  };
  const SIDES = ['top', 'right', 'bottom', 'left'] as const;
  type Side = (typeof SIDES)[number];
  const NEXT: Record<Side, [string, string]> = { top: ['border-top-left-radius', 'border-top-right-radius'], right: ['border-top-right-radius', 'border-bottom-right-radius'], bottom: ['border-bottom-left-radius', 'border-bottom-right-radius'], left: ['border-top-left-radius', 'border-bottom-left-radius'] };
  const OPPOSITE: Record<Side, Side> = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };
  const isRounded = (style: CSSStyleDeclaration, side: Side): boolean => NEXT[side].some((corner) => t.pixels(style.getPropertyValue(corner)) >= 3);
  const MEASURES = '[role="progressbar"], [role="meter"], [role="slider"], [role="scrollbar"], [role="spinbutton"], progress, meter';

  return (within?: number): Line[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    return t.everything(root).flatMap((el): Line[] => {
      if (!(el instanceof HTMLElement) || !t.shown(el)) return [];
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      if (box.width < 12 || box.height < 12 || !SIDES.some((side) => isRounded(style, side)) || t.around(el, MEASURES)) return [];
      const isRing = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].every((one) => (one.endsWith('%') ? t.pixels(one) >= 45 : t.pixels(one) >= Math.min(box.width, box.height) / 2 - 1)) && Math.abs(box.width - box.height) < 2;
      if (isRing) return [];
      const found = (side: Side, width: number, by: Line['by']): Line[] => [{ at: t.placeOf(el), make: t.makeOf(el), side, width, by }];

      const lines = SIDES.map((side) => ({ side, width: style.getPropertyValue(`border-${side}-style`) === 'none' ? 0 : t.pixels(style.getPropertyValue(`border-${side}-width`)), colour: style.getPropertyValue(`border-${side}-color`) }));
      for (const { side, width, colour } of lines) {
        const other = lines.find((one) => one.side === OPPOSITE[side])!;
        // One edge has it and the one across from it has not.
        if (width >= 1.5 && isRounded(style, side) && isColoured(colour, style.backgroundColor) && (other.width < width / 2 || !isColoured(other.colour, style.backgroundColor))) return found(side, width, 'border');
      }

      // An inner shadow pushed one way, without a blur.
      for (const [, colour = '', x = '0', y = '0', blur = '0'] of style.boxShadow.matchAll(/((?:rgba?|oklab|oklch|color|lab|lch)\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px -?[\d.]+px inset/g)) {
        const [across, down] = [Number(x), Number(y)];
        if (Number(blur) > 1 || !isColoured(colour, style.backgroundColor) || (Math.abs(across) >= 1.5) === (Math.abs(down) >= 1.5)) continue;
        const side = Math.abs(across) >= 1.5 ? (across > 0 ? 'left' : 'right') : down > 0 ? 'top' : 'bottom';
        if (isRounded(style, side)) return found(side, Math.abs(across || down), 'shadow');
      }

      // A strip laid along it: a child, or one that only the styles know.
      type Strip = { left: number; top: number; right: number; bottom: number; colour: string };
      const strips: Strip[] = [...el.children].flatMap((child): Strip[] => {
        if (!(child instanceof HTMLElement) || child.childElementCount || child.innerText.trim() || child.matches(MEASURES) || !t.shown(child)) return [];
        const { left, top, right, bottom } = child.getBoundingClientRect();
        return [{ left: left - box.left, top: top - box.top, right: box.right - right, bottom: box.bottom - bottom, colour: getComputedStyle(child).backgroundColor }];
      });
      for (const which of ['::before', '::after']) {
        const own = getComputedStyle(el, which);
        if (own.content === 'none' || own.content === 'normal' || own.position !== 'absolute' || style.position === 'static' || own.display === 'none' || Number(own.opacity) === 0) continue;
        strips.push({ left: t.pixels(own.left), top: t.pixels(own.top), right: t.pixels(own.right), bottom: t.pixels(own.bottom), colour: own.backgroundColor });
      }
      for (const strip of strips) {
        const [width, height] = [box.width - strip.left - strip.right, box.height - strip.top - strip.bottom];
        const isTall = width >= 1.5 && width <= 6 && height >= box.height * 0.8;
        const isWide = height >= 1.5 && height <= 6 && width >= box.width * 0.8;
        if (isTall === isWide || !isColoured(strip.colour, style.backgroundColor)) continue;
        const side = isTall ? (Math.abs(strip.left) <= 1 ? 'left' : Math.abs(strip.right) <= 1 ? 'right' : null) : Math.abs(strip.top) <= 1 ? 'top' : Math.abs(strip.bottom) <= 1 ? 'bottom' : null;
        if (side && isRounded(style, side)) return found(side, isTall ? width : height, 'strip');
      }
      return [];
    });
  };
}

export const edgeFaults = (lines: readonly Line[]): Fault[] =>
  lines.map(({ at, make, side, width, by }) => ({
    rule: 'edge',
    kind: `${make} ${side}`,
    at,
    says: `a coloured line of ${px(width)} px along the ${side} edge of a rounded shape${by === 'border' ? '' : by === 'shadow' ? ' (a shadow)' : ' (a strip)'}`,
    needs: null,
    todo: 'say it with the ground, a dot or a sign, or go all the way round',
    off: width / 4,
  }));
