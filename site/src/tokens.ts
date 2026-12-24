// The tokens as the pages of the foundations show them, read from the package's own styles as the site is built: every
// custom property its sheets declare, with what it holds in dark and light, in each density, and where less motion is asked
// for. Nothing here is a number written by hand, so a page cannot say other than the code does.
import { arithmetic, context, resolve, type Scope, type Theme } from '../../scripts/styles/contrast.ts';
import { contrast, over, parseColour, toHex, type Rgba } from '../../scripts/styles/colour.ts';
import { declared, loadSheets, props, selectors } from '../../scripts/styles/css.ts';
import { INTERNAL } from '../../src/styles/tokens.ts';

export const SHEETS = loadSheets();

export const DENSITIES = ['compact', 'comfortable', 'touch'] as const satisfies readonly Scope[];
const word = (one: string): string => `${one[0]?.toUpperCase()}${one.slice(1)}`;

/** How the values of a table's rows stand beside one another. */
export const HEADS = { one: ['Value'], theme: ['Dark', 'Light'], density: DENSITIES.map(word), motion: ['Value', 'Less motion'] } as const;
export type Across = keyof typeof HEADS;
export type Token = { name: string; across: Across; cells: readonly string[]; colour: boolean; note?: string };

/** Every token that is a person's to read or to set. */
export const PUBLIC: readonly string[] = [...declared(SHEETS)].filter((one) => one.startsWith('--pu-') && !(INTERNAL as readonly string[]).includes(one));

const seen = { dark: Object.fromEntries(DENSITIES.map((one) => [one, context(SHEETS, 'dark', one)])), light: Object.fromEntries(DENSITIES.map((one) => [one, context(SHEETS, 'light', one)])) } as Record<Theme, Record<Scope, Map<string, string>>>;
const less = new Map([...seen.dark.compact, ...SHEETS.flatMap((one) => one.blocks).filter((one) => one.path.includes('@media (prefers-reduced-motion: reduce)') && one.prelude === ':root').flatMap((one) => [...props(one)])]);

const isColour = (text: string): boolean => {
  try {
    return Boolean(parseColour(text));
  } catch {
    return false;
  }
};

/** A sum of lengths of one unit worked out: "calc(7px * 1)" is "7px". Any other is left as it is written. */
function reckoned(text: string): string {
  const inner = /^calc\((.*)\)$/.exec(text)?.[1];
  if (!inner) return text;
  const units = new Set(inner.match(/[a-z%]+/gi));
  const [unit] = units;
  return units.size === 1 && unit ? `${Number(arithmetic(inner.replaceAll(unit, '')).toFixed(2))}${unit}` : text;
}

/** What a variable comes to, as a person would write it. */
function said(held: Map<string, string>, name: string): string {
  const text = reckoned(resolve(held, held.get(name) ?? '', [name]));
  if (!isColour(text) || text === 'transparent') return text;
  const colour = parseColour(text);
  const hex = toHex({ ...colour, a: 1 });
  return colour.a < 1 ? `${hex} ${Number((colour.a * 100).toFixed(1))}%` : hex;
}

/** A part's own variable, set on the part and not at the root: as its sheet first writes it. */
function onPart(name: string): Token {
  const block = SHEETS.flatMap((one) => one.blocks).find((one) => one.decls.some((decl) => decl.prop === name));
  const value = block?.decls.find((one) => one.prop === name)?.value ?? '';
  // The styles nest: "&" is the rule round it.
  const where = (block?.path ?? []).filter((one) => !one.startsWith('@')).map((one) => (selectors(one)[0] ?? '').replace(/^:where\((.*)\)$/, '$1')).reduce((round, one) => (one.includes('&') ? one.replaceAll('&', round) : `${round} ${one}`), '').trim();
  return { name, across: 'one', cells: [value], colour: false, note: `On \`${where}\`` };
}

export function tokenOf(name: string): Token {
  const { dark, light } = seen;
  if (!dark.compact.has(name)) return onPart(name);
  const themes = [said(dark.compact, name), said(light.compact, name)];
  const densities = DENSITIES.map((one) => said(dark[one], name));
  const colour = isColour(resolve(dark.compact, dark.compact.get(name) ?? '', [name]));
  const lessened = said(less, name);
  if (themes[0] !== themes[1]) return { name, across: 'theme', cells: themes, colour };
  if (new Set(densities).size > 1) return { name, across: 'density', cells: densities, colour };
  if (lessened !== themes[0]) return { name, across: 'motion', cells: [densities[0] ?? '', lessened], colour };
  return { name, across: 'one', cells: [densities[0] ?? ''], colour };
}

/** What a table has no column for: the other densities of a value that has its two themes there, and a pointer that changes it. */
export function besides(one: Token): string | undefined {
  const { name, across } = one;
  const out: string[] = [];
  if (across === 'theme' && new Set(DENSITIES.map((density) => said(seen.dark[density], name))).size > 1) out.push(`In compact. ${DENSITIES.slice(1).map((density) => `${word(density)}: \`${said(seen.dark[density], name)}\` and \`${said(seen.light[density], name)}\``).join('. ')}`);
  for (const block of SHEETS.flatMap((sheet) => sheet.blocks)) {
    const value = block.path.includes('@layer pop-ui.tokens') ? block.decls.find((decl) => decl.prop === name)?.value : undefined;
    const where = value === undefined ? undefined : Object.entries(POINTERS).find(([media]) => block.path.includes(media))?.[1];
    if (where) out.push(`\`${value}\` ${where}`);
  }
  return out.length ? out.join('. ') : undefined;
}
/** The questions of the pointer that set a few tokens by themselves. The one that chooses touch for a finger is the density's. */
const POINTERS: Readonly<Record<string, string>> = {
  '@media not all and (any-pointer: coarse)': 'in touch where no finger can be',
  '@media (pointer: fine) and (any-pointer: coarse)': 'where a touch screen stands beside a mouse',
};

/** A colour's two values, whether or not they differ. */
export const inBothThemes = (name: string): Token => ({ name, across: 'theme', cells: [said(seen.dark.compact, name), said(seen.light.compact, name)], colour: true });
export const inEachDensity = (name: string): Token => ({ name, across: 'density', cells: DENSITIES.map((one) => said(seen.dark[one], name)), colour: false });

export const withLessMotion = (name: string): Token => ({ name, across: 'motion', cells: [said(seen.dark.compact, name), said(less, name)], colour: false });
/** What a variable holds in one density, as the words of a page say it. */
export const inWords = (name: string, density: Scope = 'compact'): string => said(seen.dark[density], name).replace(/(?<=\d)px$/, ' px');

/** As a screen draws a channel: in whole steps. */
const step = (x: number): number => Math.round(x * 255) / 255;

/** How far an ink stands off a ground, at its faintest density: 4.5 or more is right for words. */
export function readsAt(ink: string, ground: string, theme: Theme): number {
  const least = DENSITIES.map((density) => {
    const held = seen[theme][density];
    const drawn = (name: string, under: Rgba): Rgba => {
      const colour = parseColour(resolve(held, held.get(name) ?? ''));
      const { r, g, b } = over({ ...colour, a: step(colour.a) }, under);
      return { r: step(r), g: step(g), b: step(b), a: 1 };
    };
    const under = drawn(ground, { r: 0, g: 0, b: 0, a: 1 });
    return contrast(drawn(ink, under), under);
  });
  return Math.min(...least);
}

/** The same with an application's own colour in its place: what is made from the accent is worked out anew. */
export function withYours(theme: Theme, yours: Readonly<Record<string, string>>, name: string): string {
  const held = new Map([...seen[theme].compact, ...Object.entries(yours)]);
  return resolve(held, held.get(name) ?? '', [name]);
}
