// Words can be read: 4.5 to 1 against what they stand on, or 3 to 1 where they are large (24 px, or 18.66 px and bold), as WCAG
// 1.4.3 has it.
//
// The colours are worked out as the page draws them, through every layer and its strength. What comes out too weak, and what
// cannot be worked out (words on a gradient, on a picture, over something they do not stand in), is looked at in the drawn
// pixels, with the words and without them (pictures.ts). Nothing is said of words that no picture shows.
//
// Left out: what cannot be used now, what a screen reader is told to pass over (an ornament), and signs that are no words.
import type { Place, Tools } from '../tools.ts';
import type { Fault } from './rule.ts';

export type Colour = readonly [r: number, g: number, b: number];
/** What a layer makes of what is under it, for each of the three: `add` and so much (`keep`) of what was there. */
export type Layer = { add: Colour; keep: Colour };

export type Run = {
  id: number;
  /** What bears the words: the element's own text, or a field's. */
  of: 'text' | 'field' | 'placeholder';
  at: Place;
  make: string;
  size: number;
  weight: number;
  needs: number;
  /** The words over any ground: their colour with the strength of all they stand in. */
  ink: Layer;
  /** What was worked out, or null where only the picture can say. */
  known: { ratio: number; ink: Colour; ground: Colour } | null;
  /** The words have no colour of their own (a gradient seen through them). */
  isCutOut: boolean;
  /** They stand in what fades out somewhere (a mask: a row that goes on past its end). A picture shows them paler than they are. */
  isMasked: boolean;
};

/** The sums of contrast, for the page and for here: it stands by itself, as all that runs in the page does. */
export function sums() {
  const light = (colour: Colour): number => {
    const [r, g, b] = colour.map((level) => (level / 255 <= 0.04045 ? level / 255 / 12.92 : ((level / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** WCAG's contrast of two colours that let nothing through. */
  const contrast = (a: Colour, b: Colour): number => {
    const [one, other] = [light(a), light(b)];
    return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
  };
  return { light, contrast };
}
export const { light, contrast } = sums();

export function runs(t: Tools, { contrast }: ReturnType<typeof sums>) {
  const draw = new OffscreenCanvas(2, 1).getContext('2d', { willReadFrequently: true })!;
  const layers = new Map<string, Layer>();
  /** Any colour CSS can write: it is painted once over black and once over white, and the two say the rest. */
  const layerOf = (colour: string): Layer => {
    const known = layers.get(colour);
    if (known) return known;
    draw.fillStyle = '#000';
    draw.fillRect(0, 0, 1, 1);
    draw.fillStyle = '#fff';
    draw.fillRect(1, 0, 1, 1);
    draw.fillStyle = colour;
    draw.fillRect(0, 0, 2, 1);
    const [r = 0, g = 0, b = 0, , R = 0, G = 0, B = 0] = draw.getImageData(0, 0, 2, 1).data;
    const layer: Layer = { add: [r, g, b], keep: [(R - r) / 255, (G - g) / 255, (B - b) / 255] };
    layers.set(colour, layer);
    return layer;
  };
  const each = (of: (i: 0 | 1 | 2) => number): Colour => [of(0), of(1), of(2)];
  /** `over` laid on `under`. */
  const lay = (over: Layer, under: Layer): Layer => ({ add: each((i) => over.add[i] + over.keep[i] * under.add[i]), keep: each((i) => over.keep[i] * under.keep[i]) });
  /** A group drawn at this strength over what is under it. */
  const faded = (layer: Layer, strength: number): Layer => ({ add: each((i) => layer.add[i] * strength), keep: each((i) => 1 - strength + layer.keep[i] * strength) });
  const NOTHING: Layer = { add: [0, 0, 0], keep: [1, 1, 1] };
  const isSolid = (layer: Layer): boolean => layer.keep.every((one) => one < 0.002);

  /** What is under an element's words, and the words on it, as far as the things they stand in say it. */
  const stackOf = (el: Element, colour: string): { ground: Layer; ink: Layer; isSure: boolean } => {
    let ground = NOTHING;
    let ink = layerOf(colour);
    let isSure = true;
    for (const one of t.upFrom(el)) {
      const style = getComputedStyle(one);
      if (!isSolid(ground)) {
        if (style.backgroundImage !== 'none' || style.backdropFilter !== 'none') isSure = false;
        const own = layerOf(style.backgroundColor);
        ground = lay(ground, own);
        ink = lay(ink, own);
      }
      // `ink` is laid over the ground from here on: what is under a solid ground is not seen through the words either.
      if (style.mixBlendMode !== 'normal' || style.filter !== 'none') isSure = false;
      const strength = Number(style.opacity);
      if (strength < 1) {
        ground = faded(ground, strength);
        ink = faded(ink, strength);
      }
    }
    return { ground, ink, isSure };
  };

  /** What is laid over the page or taken out of its flow, and has a ground of its own: words may stand on it without standing in it. */
  const grounds = (all: readonly Element[]): { el: Element; box: DOMRect }[] =>
    all.flatMap((el) => {
      const isPicture = /^(?:img|video|canvas|svg|iframe|picture)$/i.test(el.localName);
      const style = getComputedStyle(el);
      if (!isPicture && style.backgroundImage === 'none' && layerOf(style.backgroundColor).keep.every((one) => one > 0.98)) return [];
      const isApart = [...t.upFrom(el)].some((one) => getComputedStyle(one).position !== 'static' || getComputedStyle(one).gridArea !== 'auto');
      return isApart && t.shown(el) ? [{ el, box: el.getBoundingClientRect() }] : [];
    });

  return (within?: number): Run[] => {
    const root = within === undefined ? document : t.give(within);
    if (!root) return [];
    const all = t.everything();
    const apart = grounds(all);
    const out: Run[] = [];
    for (const el of within === undefined ? all : [root as Element, ...t.everything(root)]) {
      const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : null;
      if (field && /^(?:checkbox|radio|range|color|file|image|hidden)$/.test(field.type)) continue;
      const own = [...el.childNodes].filter((node): node is Text => node instanceof Text && t.WORDS.test(node.data));
      if (field ? !t.WORDS.test(field.value || field.placeholder) : !own.length) continue;
      if (/^(?:script|style|noscript|template|title|option|optgroup)$/i.test(el.localName)) continue;
      if (!t.shown(el) || t.isOff(el) || t.isRestless(el) || t.around(el, '[aria-hidden="true"]')) continue;
      const of = field ? (field.value ? 'field' : 'placeholder') : 'text';
      const style = getComputedStyle(el, of === 'placeholder' ? '::placeholder' : undefined);
      const [size, weight] = [t.pixels(style.fontSize), Number(style.fontWeight) || 400];
      if (size < 1) continue;
      const colour = el instanceof SVGElement ? style.fill : style.webkitTextFillColor;
      const isCutOut = layerOf(colour).keep.every((one) => one > 0.98);
      if (isCutOut && !/text/.test(style.backgroundClip)) continue;
      const { ground, ink, isSure } = stackOf(el, colour);
      const boxes = field ? [field.getBoundingClientRect()] : own.flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()];
      });
      const isOnOther = apart.some(({ el: other, box }) => boxes.some((one) => one.left < box.right && one.right > box.left && one.top < box.bottom && one.bottom > box.top) && !t.holds(other, el) && !t.holds(el, other));
      const isKnown = isSure && !isOnOther && !isCutOut && isSolid(ground) && of !== 'placeholder' && !(el instanceof SVGElement);
      out.push({
        id: t.hold(el),
        of,
        at: t.placeOf(el),
        make: t.makeOf(el),
        size,
        weight,
        needs: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5,
        ink: layerOf(colour),
        known: isKnown ? { ratio: contrast(ink.add, ground.add), ink: ink.add, ground: ground.add } : null,
        isCutOut,
        isMasked: [...t.upFrom(el)].some((one) => getComputedStyle(one).maskImage !== 'none'),
      });
    }
    return out;
  };
}

const hex = (colour: Colour): string => `#${colour.map((one) => Math.round(one).toString(16).padStart(2, '0')).join('')}`;
/** Never rounded up: 4.496 is not 4.5. */
const ratioText = (ratio: number): string => (Math.floor(ratio * 100 + 1e-6) / 100).toFixed(2);

/** A ground darker than this is made for light words: black and white are as far from it. */
const DARK = 0.18;
const mended = (isLighter: boolean, isDark: boolean): string => {
  if (isDark) return isLighter ? 'a lighter colour, or a darker ground' : 'light words: the ground is dark';
  return isLighter ? 'a darker ground, or dark words on it' : 'a darker colour, or a lighter ground';
};

export function contrastFault(run: Run, seen: { ratio: number; ink: Colour; ground: Colour }): Fault {
  const [ink, ground] = [hex(seen.ink), hex(seen.ground)];
  const isLarge = run.needs === 3;
  return {
    rule: 'contrast',
    kind: `${run.known || run.of === 'placeholder' ? `${ink} ${ground}` : run.make} ${run.of} ${isLarge}`,
    at: run.at,
    says: `${run.of === 'placeholder' ? 'the placeholder is ' : ''}${ratioText(seen.ratio)} to 1 (${ink} on ${ground})`,
    needs: isLarge ? '3 for large text (WCAG AA)' : `4.5 at ${Math.round(run.size * 10) / 10} px (WCAG AA)`,
    todo: mended(light(seen.ink) > light(seen.ground), light(seen.ground) < DARK),
    off: (run.needs - seen.ratio) / run.needs,
  };
}
