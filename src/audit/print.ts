// What was found, in words on a terminal; and the same for a program.
import { chosen, type Page, type Report } from './audit.ts';
import type { Spot } from './join.ts';
import { nameOf } from './views.ts';

/** How many kinds are written out, and how many of one rule: more is a list nobody reads to its end. */
const [MOST, OF_ONE] = [10, 3];
/** Where the words of a fault begin: past the longest name of a rule. */
const INDENT = 12;

export type Paper = { colour: boolean; /** How wide the terminal is. */ columns: number };

const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
const and = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** What is no word but an order to a terminal: of a page's text one could clear the lines before it, turn them round, or fill the clipboard. */
const ORDERS = /[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu;
/** A message without them, in the lines it has. */
export const harmless = (text: string): string => text.replace(ORDERS, (one) => (one === '\n' ? one : ''));
/** The same of all the words in it. */
function cleaned<T>(value: T): T {
  if (typeof value === 'string') return value.replace(ORDERS, '') as T;
  if (Array.isArray(value)) return value.map(cleaned) as T;
  return value && typeof value === 'object' ? (Object.fromEntries(Object.entries(value).map(([key, one]) => [key, cleaned(one)])) as T) : value;
}

/** Lines no longer than `width`, broken between words. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(' ')) {
    const line = lines.at(-1)!;
    if (line && line.length + 1 + word.length > width) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines;
}

/** The part of the addresses that is the same for all, and what each is without it. */
function shortNames(pages: readonly Page[]): { origin: string; of: (address: string) => string } {
  const origins = new Set(pages.map((one) => new URL(one.address).origin));
  const [origin = ''] = origins;
  return origins.size === 1 && origin !== 'null' ? { origin, of: (address) => address.slice(origin.length) || '/' } : { origin: '', of: (address) => address };
}

export function print(report: Report, { all, paper: { colour, columns } }: { all: boolean; paper: Paper }): string {
  const { pages, views, kinds, isWhole, seconds } = cleaned(report);
  const paint = (code: string) => (text: string): string => (colour ? `\x1b[${code}m${text}\x1b[0m` : text);
  const [strong, quiet, place] = [paint('1'), paint('2'), paint('36')];
  const width = Math.max(48, Math.min(columns, 116) - INDENT - 2);
  const { origin, of } = shortNames(pages);
  const out: string[] = [''];
  const say = (text: string): void => void out.push(text ? `  ${text}` : '');

  const sizes = [...new Set(views.map((one) => one.size))];
  const upright = sizes.filter((one) => /^\d+$/.test(one));
  const turned = sizes.filter((one) => one.endsWith('turned')).map((one) => one.split(' ')[0]!);
  const seen = [
    and([...(sizes.includes('desk') ? ['a desk'] : []), ...upright.map((one, i) => (i === upright.length - 1 ? `${one} wide` : one))]),
    turned.length > 1 ? `phones of ${and(turned)} on their sides` : turned.length ? `a phone of ${turned[0]} on its side` : '',
  ].filter(Boolean);
  say(strong(pages.length === 1 ? pages[0]!.address : `${pages.length} pages${origin ? ` of ${origin}` : ''}`));
  for (const page of pages) {
    const name = pages.length === 1 ? 'It' : of(page.address);
    if (page.status >= 400) say(`${name} answered ${page.status}: this is what is said of that page.`);
    if (page.led.replace(/\/$/, '') !== new URL(page.address).href.replace(/\/$/, '')) say(`${name} led to ${page.led}: this is what is said of that page.`);
    for (const note of page.notes) for (const line of wrap(`${name} ${note}`, width + INDENT)) say(line);
  }
  say(quiet(`${seen.join(', ')}, ${and([...new Set(views.map((one) => (one.theme === 'dark' ? 'dark' : 'light')))])} · ${many(pages.reduce((sum, one) => sum + one.controls, 0), 'control')}, ${many(pages.reduce((sum, one) => sum + one.texts, 0), 'text')} · ${Math.max(1, Math.round(seconds))} s`));
  say('');

  if (!kinds.length) {
    say(isWhole ? 'Nothing found.' : 'Nothing found in the rest.');
    return `${out.join('\n')}\n`;
  }

  const spotted = ({ selector, words, by, page, where }: Spot, says = ''): string => {
    const at = [says, pages.length > 1 ? `on ${of(page)}` : '', where].filter(Boolean).join(', ');
    return `${place(selector)}${words ? ` “${words}”` : by ? `, by “${by}”` : ''}${at ? quiet(`  ${at}`) : ''}`;
  };
  const shown = all || kinds.length <= MOST ? kinds : chosen(kinds, MOST, OF_ONE);
  for (const kind of shown) {
    const lines = wrap(`${kind.says}${kind.needs ? `, needs ${kind.needs}` : ''}`, width);
    lines.forEach((line, i) => say(`${i ? ' '.repeat(INDENT) : strong(kind.rule.padEnd(INDENT))}${line}`));
    const [first, ...others] = kind.places;
    const put = (text: string): void => say(' '.repeat(INDENT) + text);
    put(spotted(first!));
    if (all) for (const other of others) put(spotted(other, other.says === kind.says ? '' : other.says));
    else if (others.length) put(quiet(`and ${others.length} more like it`));
    wrap(`→ ${kind.todo}`, width).forEach((line, i) => put(`${i ? '  ' : ''}${line}`));
    say('');
  }
  const places = kinds.reduce((sum, one) => sum + one.places.length, 0);
  const rest = kinds.length - shown.length;
  const hidden = places - shown.length;
  say(`${many(kinds.length, 'kind')} of fault in ${many(places, 'place')}${all || !hidden ? '.' : rest ? `. These are the worst ${shown.length}; the rest: --all` : '. Every place: --all'}`);
  return `${out.join('\n')}\n`;
}

/** The same for a program. */
export function printJson({ pages, views, rules, kinds }: Report, version: string): string {
  const faults = kinds.map(({ rule, says, needs, todo, off, places }) => ({ rule, says, needs, todo, off: Math.round(off * 100) / 100, places: places.map(({ selector, words, by, page, says: here, views: at }) => ({ page, selector, words, ...(by ? { by } : {}), says: here, views: at.map(nameOf) })) }));
  // They are written by their numbers, so that a selector is still the page's; most of them JSON writes so by itself.
  return `${JSON.stringify({ version, pages, views: views.map(nameOf), rules, faults }, null, 2).replace(/[\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, (one) => `\\u${one.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`;
}
