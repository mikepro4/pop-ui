// What a page says of bare elements (a reset, `button { … }`) leaves the parts of the kit as they are. Outside any layer it wins
// over every layer, and so over all that draws the parts: a panel stands without its padding, a button in another's. Much else that
// is found on such a page comes of it, so it is said first; and one thing mends it, a layer that stands before theirs.
//
// That is tried: such styles are taken from the parts and put into the layer, and the parts are looked at both ways. So nothing is
// said of a style that leaves them as they are, nor of what they say nothing of themselves. Where they do change it stays done, and
// the other rules see the page as it is with it mended: they would only say what comes of this one. Left out is what names a class
// or an id (it means what it is put on), what is written to win (`!important`), and what no picture of a page at rest shows: a
// cursor, an easing, a line round what has the keyboard. And where a part stands that is in no other, and how large it is there, is
// the page's to say: it gives room between two buttons, makes what is in its bar as tall as the bar, or holds a column to a measure.
import type { Place, Tools } from '../tools.ts';
import type { Fault } from './rule.ts';

export type Stronger = {
  at: Place;
  /** The style that changes most, and what of it does; `file` is empty where it is written in the page itself. */
  first: { selector: string; says: string[]; file: string };
  /** How many more change the parts, and in what files all of them are. */
  others: number;
  files: string[];
  /** How many of the parts' elements look otherwise for them, and how many there are. */
  changed: number;
  of: number;
};

export function styles(t: Tools) {
  /** The most of the parts' elements looked at, and the most styles tried one by one. */
  const [ALL, TRIED] = [1500, 40];
  const PARTS = '[class^="pu-"], [class*=" pu-"]';
  /** What says where a thing stands, and how large it is there. */
  const PLACE = /^(?:(?:scroll-)?margin|inset|(?:(?:min|max)-)?(?:width|height|(?:inline|block)-size)$|flex-(?:grow|shrink|basis)$|(?:align|justify)-self$|grid-(?:row|column)-|(?:top|right|bottom|left|float|clear|order|position|z-index)$)/;
  const isInner = (el: Element): boolean => t.around(t.parentOf(el), PARTS) !== null;
  /** The parts that are in no other, for a selector: it weighs nothing. */
  const OUTERMOST = `:where(${PARTS}):where(:not(:is(${PARTS}) *))`;
  const probe = document.createElement('i').style;
  /** What of a style is of that kind, in its own words. */
  const placing = ({ style }: CSSStyleRule): string => {
    probe.cssText = style.cssText;
    for (const name of [...probe]) if (!PLACE.test(name)) probe.removeProperty(name);
    return probe.cssText;
  };

  /** Each selector of a list by itself. */
  const parted = (list: string): string[] => {
    const out = [''];
    let depth = 0;
    for (const letter of list) {
      if (letter === '(' || letter === '[') depth += 1;
      if (letter === ')' || letter === ']') depth -= 1;
      if (letter === ',' && !depth) out.push('');
      else out[out.length - 1] += letter;
    }
    return out.map((one) => one.trim());
  };
  /** It names tags, what a tag is by HTML's own words, and what stands round a whole application: no thing by its class, and no state that a page at rest is not in. */
  const isBare = (selector: string): boolean => {
    if (/\.|::|:(?:hover|active|focus)|\[(?!(?:type|role|href|hidden|disabled|readonly|multiple|size|tabindex|contenteditable|dir)\b)|#(?!(?:root|app|__next)\b)/.test(selector)) return false;
    try {
      document.documentElement.matches(selector);
      return true;
    } catch {
      // A sheet may name a namespace of its own, which nobody else can read.
      return false;
    }
  };

  /** `own` is each of its selectors as it is written, `full` the same with what it is nested in, `round` the containers it asks for. */
  type Style = { rule: CSSStyleRule; own: string[]; full: string[]; sheet: CSSStyleSheet; round: string[] };
  /** Those of a sheet that apply here, stand in no layer and speak of bare elements. */
  const ofRules = (sheet: CSSStyleSheet, rules: CSSRuleList, within: string, out: Style[], round: string[] = []): Style[] => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const own = parted(rule.selectorText);
        const full = own.map((one) => (!within ? one : one.includes('&') ? one.replaceAll('&', `:is(${within})`) : `:is(${within}) ${one}`));
        if (full.some(isBare) && ![...rule.style].some((name) => rule.style.getPropertyPriority(name))) out.push({ rule, own, full, sheet, round });
        ofRules(sheet, rule.cssRules, full.join(', '), out, round);
      } else if (rule instanceof CSSImportRule) {
        if (rule.layerName === null && rule.styleSheet) ofSheet(rule.styleSheet, out);
      } else if (rule instanceof CSSMediaRule) {
        if (matchMedia(rule.media.mediaText).matches) ofRules(sheet, rule.cssRules, within, out, round);
      } else if (rule instanceof CSSSupportsRule) {
        if (CSS.supports(rule.conditionText)) ofRules(sheet, rule.cssRules, within, out, round);
      } else if (rule instanceof CSSContainerRule) ofRules(sheet, rule.cssRules, within, out, [...round, `@container ${rule.conditionText}`]);
    }
    return out;
  };
  const ofSheet = (sheet: CSSStyleSheet, out: Style[]): Style[] => {
    if (sheet.disabled || (sheet.media.length && !matchMedia(sheet.media.mediaText).matches)) return out;
    try {
      return ofRules(sheet, sheet.cssRules, '', out);
    } catch {
      // Another site's: it may be used, and not read.
      return out;
    }
  };

  const has = (rules: CSSRuleList, text: string): boolean => [...rules].some((rule) => rule.cssText === text || ('cssRules' in rule && has(rule.cssRules as CSSRuleList, text)));
  /** The sheets that say themselves which file each piece of them is of: the file, and that piece. */
  const pieces = new Map<CSSStyleSheet, Promise<[file: string, css: string][]>>();
  const piecesOf = async (href: string): Promise<[string, string][]> => {
    const text = await fetch(href, { cache: 'force-cache' }).then((one) => one.text()).catch(() => '');
    const [, ...each] = text.split(/\/\* \[project\]\/(.+?) \[[\w -]+\] \(css\) \*\//);
    return each.flatMap((file, i) => (i % 2 ? [] : [[file, each[i + 1]!]]));
  };
  /** The file a person wrote it in. A project that is being worked on says so: Vite on the element it puts a sheet in, Next.js in a comment before what it took from each file. */
  const fileOf = async (sheet: CSSStyleSheet, text: string): Promise<string> => {
    const [own, href] = [(sheet.ownerNode as Element | null)?.getAttribute('data-vite-dev-id'), sheet.href];
    if (own) return own.replace(/[?#].*/, '').split('/').slice(-2).join('/');
    // An address may hold the whole sheet in itself: that is written in the page too.
    if (!href || /^(?:data|blob):/.test(href)) return '';
    if (!pieces.has(sheet)) pieces.set(sheet, piecesOf(href));
    for (const [file, css] of await pieces.get(sheet)!) {
      const one = new CSSStyleSheet();
      one.replaceSync(css);
      if (has(one.cssRules, text)) return file;
    }
    const name = href.replace(/[?#].*/, '').split('/').at(-1)!;
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  };

  const near = (n: number): number => Math.round(n * 2) / 2;
  /** An element as it is drawn: where it stands in the part that holds it, where its words stand in it, and what all of it is painted with. */
  const drawn = (el: Element): string => {
    const style = getComputedStyle(el);
    const [box, room] = [el.getBoundingClientRect(), t.parentOf(el)?.getBoundingClientRect()];
    const out: (string | number)[] = [near(box.width), near(box.height), style.opacity, style.backgroundColor, style.backgroundImage, style.boxShadow];
    if (isInner(el)) out.push(near(box.x - (room?.x ?? 0)), near(box.y - (room?.y ?? 0)));
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) if (t.pixels(style[`border${side}Width`])) out.push(style[`border${side}Width`], style[`border${side}Style`], style[`border${side}Color`]);
    // Its corners, where there is anything that has them.
    if (style.boxShadow !== 'none' || style.backgroundImage !== 'none' || t.pixels(style.borderTopWidth) || !/^rgba\(.*, 0\)$/.test(style.backgroundColor)) out.push(style.borderRadius);
    const words = [...el.childNodes].filter((one) => one instanceof Text && one.data.trim());
    if (words.length || el.matches('input, textarea, select, svg')) out.push(style.color, style.fontFamily, style.fontSize, style.fontWeight, style.fontStyle, style.letterSpacing, style.textTransform, style.textDecorationLine);
    for (const one of words) {
      const range = document.createRange();
      range.selectNodeContents(one);
      const at = range.getBoundingClientRect();
      out.push(near(at.x - box.x), near(at.y + at.height / 2 - box.y), near(at.width));
    }
    return out.join(' ');
  };

  /** What a style sets, in its own words: each with all the plain names it stands for (`padding` for four). */
  const saidBy = ({ rule: { style } }: Style): { name: string; value: string; each: string[] }[] => {
    const names = style.cssText.replace(/"[^"]*"|\([^)]*\)/g, '').split(';').map((one) => one.split(':')[0]!.trim());
    return [...new Set(names)].filter((name) => name && !name.startsWith('--')).map((name) => {
      const value = style.getPropertyValue(name);
      probe.cssText = '';
      probe.setProperty(name, value);
      return { name, value, each: [...probe] };
    });
  };

  return async (): Promise<Stronger | null> => {
    // A page may have a `pu-` of its own: the kit is there where its styles are.
    if (!getComputedStyle(document.documentElement).getPropertyValue('--pu-ink-rgb')) return null;
    const parts = [...document.querySelectorAll(PARTS)].filter((el) => t.shown(el) && !t.isAway(el)).slice(0, ALL);
    const inner = parts.filter(isInner);
    const all = [...document.styleSheets, ...document.adoptedStyleSheets].flatMap((sheet) => ofSheet(sheet, [])).filter(({ rule, full }) => {
      const bare = full.filter(isBare).join(', ');
      return ([...rule.style].every((name) => PLACE.test(name)) ? inner : parts).some((el) => el.matches(bare));
    });
    if (!all.length) return null;

    // What eases from one look to the other would be read as it was.
    const [calm, layer] = [new CSSStyleSheet(), new CSSStyleSheet()];
    calm.replaceSync('*, *::before, *::after { transition: none !important }');
    document.adoptedStyleSheets.push(calm, layer);
    const as = parts.map(drawn);
    /** What puts the page back as it was, the last thing first. */
    const back: (() => void)[] = [];
    /** Mends these: they are no longer for the parts, but in the layer. How they place a part that is in no other stays where it was. */
    const mend = (some: readonly Style[]): void => {
      layer.replaceSync(`@layer reset { ${some.map(({ rule, full, round }) => `${round.map((one) => `${one} { `).join('')}${full.filter(isBare).join(', ')} { ${rule.style.cssText} }${' }'.repeat(round.length)}`).join('\n')} }`);
      for (const { rule, own, full } of some) {
        const [was, place, home] = [rule.selectorText, placing(rule), (rule.parentRule ?? rule.parentStyleSheet) as CSSGroupingRule | CSSStyleSheet];
        rule.selectorText = own.map((one, i) => (isBare(full[i]!) ? `${one}:where(:not(${PARTS}))` : one)).join(', ');
        back.push(() => (rule.selectorText = was));
        if (!place) continue;
        const at = [...home.cssRules].indexOf(rule) + 1;
        home.insertRule(`${own.filter((_, i) => isBare(full[i]!)).map((one) => one + OUTERMOST).join(', ')} { ${place} }`, at);
        back.push(() => home.deleteRule(at));
      }
    };
    /** What `look` sees with these mended, for as long as it looks. */
    const mended = <T>(some: readonly Style[], look: () => T): T => {
      try {
        mend(some);
        return look();
      } finally {
        while (back.length) back.pop()!();
        layer.replaceSync('');
      }
    };
    const changedBy = (some: readonly Style[]): Element[] => mended(some, () => parts.filter((el, i) => drawn(el) !== as[i]));

    const changed = changedBy(all);
    let out: Stronger | null = null;
    if (changed.length) {
      // Each by itself: which does most. Where two say the same, neither does anything alone.
      const each = all.slice(0, TRIED).map((style) => ({ style, far: changedBy([style]).length })).filter(({ far }) => far > 0).sort((a, b) => b.far - a.far).map(({ style }) => style);
      const those = each.length ? each : all;
      const [first] = those as [Style];
      const selector = first.full.filter(isBare).filter((one) => parts.some((el) => el.matches(one))).join(', ');
      const on = parts.filter((el) => el.matches(selector));
      const said = saidBy(first);
      const read = (): string[][] => on.map((el) => said.map(({ each }) => each.map((one) => getComputedStyle(el).getPropertyValue(one)).join(' ')));
      const [now, then] = [read(), mended([first], read)];
      const says = said.filter((_, i) => now.some((one, at) => one[i] !== then[at]![i]));
      const files: string[] = [];
      for (const { sheet, rule } of those) files.push(await fileOf(sheet, rule.cssText));
      out = {
        at: t.placeOf(changed.find((el) => el.matches(selector)) ?? changed[0]!),
        first: { selector, says: (says.length ? says : said).map(({ name, value }) => `${name}: ${value}`), file: files[0]! },
        others: those.length - 1,
        files: [...new Set(files)].filter(Boolean),
        changed: changed.length,
        of: parts.length,
      };
    }
    if (out) mend(all);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets].filter((one) => one !== calm && (out || one !== layer));
    return out;
  };
}

/** A few of them, and that there are more. */
const few = (all: readonly string[], between: string): string => [...all.slice(0, 3), ...(all.length > 3 ? ['…'] : [])].join(between);

export function stylesFaults(stronger: Stronger | null): Fault[] {
  if (!stronger) return [];
  const { at, first: { selector, says, file }, others, files, changed, of } = stronger;
  return [{
    rule: 'styles',
    kind: 'bare',
    at,
    says: `${few(selector.split(', '), ', ')} { ${few(says, '; ')} } in ${file || 'the page itself'}${others ? ` and ${others} more are outside any layer and so win` : ' is outside any layer and so wins'} over the parts’ own styles: ${changed} of their ${of} elements ${changed === 1 ? 'looks' : 'look'} otherwise`,
    needs: null,
    todo: `put what is said of bare elements${files.length ? ` in ${few(files, ', ')}` : ''} into @layer reset { … }, which the parts’ stylesheet sets before its own. All else is looked at with that done`,
    off: changed / of,
  }];
}
