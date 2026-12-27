// What the command is told, read from its words.
import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CannotRun } from './chrome.ts';
import { RULES, type RuleName } from './rules/rule.ts';
import { nameOf, TURNED, VIEWS, type View } from './views.ts';

/** What is left alone: a rule, a place, or a rule in a place. */
export type Pass = { rule: RuleName | null; selector: string | null };

export type Options = {
  addresses: string[];
  rules: ReadonlySet<RuleName>;
  passes: readonly Pass[];
  views: readonly View[];
  all: boolean;
  json: boolean;
  chrome?: string;
  flags: readonly string[];
  theme?: string;
  cookies: readonly { name: string; value: string }[];
  jobs: number;
};

const RULE_WORDS: Readonly<Record<RuleName, string>> = {
  styles: 'what the page says of bare elements leaves the parts of POP UI as they are',
  keyboard: 'Tab goes through the whole page, and one always sees where it is',
  name: 'every control has a name, a role, and its state or value',
  sideways: 'the page is no wider than its window',
  contrast: 'words can be read: 4.5 to 1, or 3 to 1 where they are large',
  target: 'what is pressed has room, and two that do different things do not touch',
  menu: 'a right click on a part with a menu of its own never opens the browser’s',
  option: 'an option of a menu stands on one line',
  pill: 'a word is in the middle of its pill',
  circle: 'a circle is a true circle',
  edge: 'no coloured line runs along one edge of a rounded shape',
};

export const HELP = `pop-ui audit <address>…

Opens a page that is running, in the Chrome on this computer and without a window: at a desk and at 360, 390 and 430 wide, in
light and in dark. It walks the page with the Tab key, right-clicks what has a menu of its own, and really presses whatever says
that it opens a menu or a list (aria-haspopup): if such a press does anything else, that is done. What breaks these rules it says,
the worst first:

${RULES.map((rule) => `  ${rule.padEnd(10)} ${RULE_WORDS[rule]}`).join('\n')}

  --only <rules>        these alone:  --only contrast,target
  --ignore <what>       a rule, a place, or a rule in a place:  --ignore pill  --ignore .ad  --ignore contrast:.map
  --views <which>       of desk, 360, 390, 430, light and dark:  --views desk  --views 390-dark,desk-light
                        and, where they are asked for, phones on their sides:  --views turned  --views 390-turned
  --all                 every kind of fault and every place of it, not the worst ten
  --json                the same, for a program
  --theme <name>        how the page keeps its theme, where it does not ask the system: an attribute of <html>, or class
  --cookie <name=value> sent with the page: somebody signed in, a language
  --chrome <path>       which Chrome (or the CHROME variable); Chromium, Edge and Brave will do
  --chrome-flag <flag>  one more flag for it:  --chrome-flag=--ignore-certificate-errors
  --jobs <number>       how many views are looked at side by side

It ends with 0 where nothing was found, 1 where something was, and 2 where it could not look.
The audit itself sends nothing to anybody, and leaves no file behind; the page asks for whatever it asks for.

pop-ui upgrade <folder>…

Brings code written for an earlier version to this one: what is imported from where, and props that are called otherwise. It
writes the files; with --dry it only says what it would change. It ends with 2 where a file could not be read or written: that one
is named, and left as it is.`;

const isRule = (word: string): word is RuleName => (RULES as readonly string[]).includes(word);
const list = (text: string): string[] => text.split(',').map((one) => one.trim()).filter(Boolean);

/** An address as people say it: a port, localhost:3000, a file, or the whole of it. */
export function addressOf(word: string): string {
  if (/^(?:https?|file):\/\//i.test(word)) return word;
  if (/^\d{2,5}(?:\/|$)/.test(word)) return `http://localhost:${word}`;
  if (/^(?:localhost|[\d.]+|\[[\da-f:]+\]|[\w.-]+\.localhost)(?::\d+)?(?:[/?#]|$)/i.test(word) || /^[\w.-]+:\d+(?:[/?#]|$)/.test(word)) return `http://${word}`;
  if (existsSync(word)) return pathToFileURL(path.resolve(word)).href;
  if (/^[\w-]+(?:\.[\w-]+)+(?:[/?#]|$)/.test(word)) return `https://${word}`;
  throw new CannotRun(`“${word}” is no address. Give the page’s own: http://localhost:3000`);
}

function viewsOf(text: string): readonly View[] {
  const asked = list(text).map((one) => one.split('-'));
  const known = new Set([...VIEWS, ...TURNED].flatMap((one) => nameOf(one).split('-')));
  for (const parts of asked) for (const part of parts) if (!known.has(part)) throw new CannotRun(`There is no view “${part}”. There are ${[...known].join(', ')}; two are joined so: 390-dark.`);
  // A phone on its side is another view than the phone, and is meant only where it is said.
  const isAsked = (names: readonly string[]): boolean => asked.some((parts) => parts.includes('turned') === names.includes('turned') && parts.every((part) => names.includes(part)));
  const views = [...VIEWS, ...TURNED].filter((one) => isAsked(nameOf(one).split('-')));
  if (!views.length) throw new CannotRun(`--views ${text} is no view.`);
  return views;
}

export function readOptions(words: readonly string[]): Options {
  const options = {
    addresses: [] as string[],
    rules: new Set<RuleName>(RULES),
    passes: [] as Pass[],
    views: VIEWS,
    all: false,
    json: false,
    flags: [] as string[],
    cookies: [] as { name: string; value: string }[],
    jobs: Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2))),
  } as { -readonly [K in keyof Options]: Options[K] } & { rules: Set<RuleName>; passes: Pass[]; flags: string[]; cookies: { name: string; value: string }[] };
  const rulesOf = (text: string, of: string): RuleName[] =>
    list(text).map((one) => {
      if (!isRule(one)) throw new CannotRun(`${of} ${one}: there is no such rule. There are ${RULES.join(', ')}.`);
      return one;
    });
  const rest = [...words];
  while (rest.length) {
    const word = rest.shift()!;
    if (!word.startsWith('-')) {
      options.addresses.push(addressOf(word));
      continue;
    }
    const [name = word, joined] = word.startsWith('--') && word.includes('=') ? [word.slice(0, word.indexOf('=')), word.slice(word.indexOf('=') + 1)] : [word];
    const given = (): string => {
      const value = joined ?? rest.shift();
      if (value === undefined || value === '') throw new CannotRun(`${name} asks for something after it.`);
      return value;
    };
    if (name === '--json') options.json = true;
    else if (name === '--all') options.all = true;
    else if (name === '--only') options.rules = new Set(rulesOf(given(), name));
    else if (name === '--ignore') {
      const text = given();
      const [, rule, selector] = /^([a-z]+)(?::(.+))?$/s.exec(text) ?? [];
      // A list of rules, a rule in a place (contrast:.map), or a selector.
      if (list(text).every(isRule)) for (const one of rulesOf(text, name)) options.passes.push({ rule: one, selector: null });
      else if (rule && isRule(rule) && selector) options.passes.push({ rule, selector });
      else options.passes.push({ rule: null, selector: text });
    } else if (name === '--views' || name === '--view') options.views = viewsOf(given());
    else if (name === '--chrome') options.chrome = given();
    else if (name === '--chrome-flag') options.flags.push(given());
    else if (name === '--theme') options.theme = given();
    else if (name === '--cookie') {
      const text = given();
      const at = text.indexOf('=');
      if (at < 1) throw new CannotRun('--cookie: write it name=value.');
      options.cookies.push({ name: text.slice(0, at), value: text.slice(at + 1) });
    } else if (name === '--jobs') {
      const jobs = Number(given());
      if (!Number.isInteger(jobs) || jobs < 1 || jobs > 32) throw new CannotRun('--jobs is a whole number from 1 to 32.');
      options.jobs = jobs;
    } else throw new CannotRun(`There is no ${name}. See: pop-ui audit --help`);
  }
  for (const { rule, selector } of options.passes) if (rule && selector === null) options.rules.delete(rule);
  options.passes = options.passes.filter((one) => one.selector !== null);
  if (!options.addresses.length) throw new CannotRun('Which page? Give its address: pop-ui audit http://localhost:3000');
  if (!options.rules.size) throw new CannotRun('No rule is left to look by.');
  return options;
}
