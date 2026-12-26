// `pop-ui upgrade <folder>`: code written for an earlier version, brought to this one. What has moved between the entries is
// imported from where it is, and what is called otherwise is called so. It knows JSX and imports, and touches nothing else: a
// prop set in an object of its own, or handed on under another name, TypeScript will say.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const PACKAGE = '@mikepro4/pop-ui';

/** What 0.2 calls otherwise, part by part: the prop as it was, and as it is. */
export const PROPS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  Badge: { kind: 'hue', on: 'hung' },
  CanvasRulers: { look: 'place' },
  CanvasView: { least: 'minScale', most: 'maxScale' },
  Checkbox: { some: 'mixed' },
  Confirm: { busy: 'loading' },
  Dialog: { description: 'text', footer: 'foot' },
  EditorShell: { auto: 'autoFold' },
  KeyHint: { other: 'otherKeys' },
  PanelGroup: { auto: 'autoFold', least: 'minFill' },
  Segmented: { fill: 'wide' },
  Tabs: { onChange: 'onSelect' },
  Timeline: { names: 'namesWidth', onNames: 'onNamesWidth' },
};
/** And the types: they keep the name they had in the file. */
export const TYPES: Readonly<Record<string, string>> = { Drawn: 'CanvasDrawn', Look: 'FramePlace' };

// ------------------------------------------------------------------------------------------------- through the text

const CLOSES: Readonly<Record<string, string>> = { '{': '}', '(': ')', '[': ']' };

/** Past the string, the template or the comment that begins there; the place itself where none does. */
function past(text: string, at: number): number {
  const sign = text[at];
  const upTo = (end: string, more: number): number => (text.includes(end, at) ? text.indexOf(end, at) + more : text.length);
  if (sign === '/' && text[at + 1] === '/') return upTo('\n', 0);
  if (sign === '/' && text[at + 1] === '*') return upTo('*/', 2);
  if (sign === '`') {
    for (let i = at + 1; i < text.length; i += 1) {
      if (text[i] === '\\') i += 1;
      else if (text[i] === '`') return i + 1;
      else if (text[i] === '$' && text[i + 1] === '{') i = closed(text, i + 1) - 1;
    }
    return text.length;
  }
  if (sign !== '"' && sign !== "'") return at;
  // One that does not close on its line is no string but an apostrophe in the words of the page.
  const whole = sign === '"' ? /"(?:[^"\\\n]|\\.)*"/y : /'(?:[^'\\\n]|\\.)*'/y;
  whole.lastIndex = at;
  return whole.test(text) ? whole.lastIndex : at;
}

/** Past the bracket that closes the one there. */
function closed(text: string, at: number): number {
  const close = CLOSES[text[at]!];
  for (let i = at + 1; i < text.length; ) {
    if (text[i] === close) return i + 1;
    i = text[i]! in CLOSES ? closed(text, i) : Math.max(past(text, i), i + 1);
  }
  return text.length;
}

/** Past what says nothing: spaces and comments. */
function next(text: string, at: number): number {
  for (let i = at; ; ) {
    if (/\s/.test(text[i] ?? '')) i += 1;
    else if (text[i] === '/' && /[/*]/.test(text[i + 1] ?? '')) i = past(text, i);
    else return i;
  }
}

/** The names of what is set on the tag whose own name ends there, each with its place. */
function attributes(text: string, at: number): { name: string; at: number }[] {
  const out: { name: string; at: number }[] = [];
  let i = at;
  // Its types: <Segmented<Theme> …
  if (text[i] === '<') for (let deep = 0; i < text.length; i += 1) if ((deep += text[i] === '<' ? 1 : text[i] === '>' && text[i - 1] !== '=' ? -1 : 0) === 0) break;
  if (text[i] === '>' && i > at) i += 1;
  for (;;) {
    i = next(text, i);
    if (text[i] === '{') {
      i = closed(text, i);
      continue;
    }
    const name = /^[\w$][\w$:-]*/.exec(text.slice(i, i + 80))?.[0];
    if (!name) return out;
    out.push({ name, at: i });
    i = next(text, i + name.length);
    if (text[i] !== '=') continue;
    i = next(text, i + 1);
    if (text[i] === '{') i = closed(text, i);
    else if (/["']/.test(text[i] ?? '')) i = text.indexOf(text[i]!, i + 1) + 1 || text.length;
    else return out;
  }
}

// ------------------------------------------------------------------------------------------------------- one file

type Name = { type: boolean; name: string; as: string };
type Edit = { from: number; to: number; text: string };

const namesIn = (list: string, isType: boolean): Name[] =>
  list.replace(/\/\/.*|\/\*[^]*?\*\//g, '').split(',').map((one) => one.trim()).filter(Boolean).map((one) => {
    const [, type, name = '', as = name] = /^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(one) ?? [];
    return { type: isType || Boolean(type), name, as };
  });

/** One statement for one entry, on one line where it fits. */
function statement(word: 'import' | 'export', entry: string, names: readonly Name[], quote: string, end: string): string {
  const isType = names.every((one) => one.type);
  const list = names.map(({ type, name, as }) => `${type && !isType ? 'type ' : ''}${name}${as === name ? '' : ` as ${as}`}`);
  const line = `${word} ${isType ? 'type ' : ''}{ ${list.join(', ')} } from ${quote}${PACKAGE}/${entry}${quote}${end}`;
  return line.length <= 120 ? line : `${word} ${isType ? 'type ' : ''}{\n${list.map((one) => `  ${one},\n`).join('')}} from ${quote}${PACKAGE}/${entry}${quote}${end}`;
}

/** A file's text as this version has it, and what was done to it, in words. `inReact` are the names its React entry gives. */
export function upgraded(text: string, inReact: ReadonlySet<string>): { text: string; done: string[] } {
  if (!text.includes(PACKAGE)) return { text, done: [] };
  const edits: Edit[] = [];
  const done = new Map<string, number>();
  const did = (what: string, times = 1): void => void done.set(what, (done.get(what) ?? 0) + times);

  /** The kit's names in this file: what each is called here. */
  const local = new Map<string, string>();
  const statements = [...text.matchAll(/^[ \t]*(import|export)\s+(type\s+)?\{([^}]*)\}\s*from\s*(['"])@mikepro4\/pop-ui\/(draft|react)\4(;?)/gm)].map((found) => {
    const [whole, word, type, list = '', quote = "'", entry = '', end = ''] = found;
    const names = namesIn(list, Boolean(type));
    for (const one of names) if (word === 'import') local.set(one.as, one.name);
    return { from: found.index + (/^[ \t]*/.exec(whole)?.[0].length ?? 0), to: found.index + whole.length, word: word as 'import' | 'export', names, quote, entry, end };
  });
  for (const word of ['import', 'export'] as const) {
    const [draft, react] = ['draft', 'react'].map((entry) => statements.filter((one) => one.word === word && one.entry === entry)) as [typeof statements, typeof statements];
    const renamed = (one: Name): Name => {
      const name = one.type ? TYPES[one.name] : undefined;
      if (!name) return one;
      did(`${one.name} is ${name}`);
      return { ...one, name };
    };
    const moved: Name[] = [];
    const joins = react[0];
    for (const one of draft) {
      const names = one.names.map(renamed);
      const gone = names.filter(({ name }) => inReact.has(name));
      const stay = names.filter(({ name }) => !inReact.has(name));
      if (!gone.length && names.every((name, i) => name === one.names[i])) continue;
      if (gone.length) did(`${gone.length} ${gone.length === 1 ? 'name' : 'names'} from /react`);
      const left = stay.length ? statement(word, 'draft', stay, one.quote, one.end) : '';
      // They join the statement there is for that entry; where there is none, one stands in this one's place.
      if (joins) moved.push(...gone);
      const fresh = !joins && gone.length ? statement(word, 'react', gone, one.quote, one.end) : '';
      const instead = [fresh, left].filter(Boolean).join('\n');
      edits.push({ from: one.from, to: instead ? one.to : one.to + (text[one.to] === '\n' ? 1 : 0), text: instead });
    }
    if (joins && moved.length) edits.push({ from: joins.from, to: joins.to, text: statement(word, 'react', [...joins.names, ...moved.filter(({ as }) => !joins.names.some((name) => name.as === as))], joins.quote, joins.end) });
  }

  for (const found of text.matchAll(/<([A-Z][\w$]*(?:\.[\w$]+)*)(?=[\s/><])/g)) {
    const [whole, tag = ''] = found;
    const [root = '', ...rest] = tag.split('.');
    const part = local.has(root) ? [local.get(root), ...rest].join('.') : '';
    const props = PROPS[part];
    if (!props) continue;
    for (const { name, at } of attributes(text, found.index + whole.length)) {
      const now = Object.hasOwn(props, name) ? props[name] : undefined;
      if (!now) continue;
      edits.push({ from: at, to: at + name.length, text: now });
      did(`${part}: ${name} is ${now}`);
    }
  }
  let out = text;
  for (const { from, to, text: instead } of edits.sort((a, b) => b.from - a.from)) out = out.slice(0, from) + instead + out.slice(to);
  return { text: out, done: [...done].map(([what, times]) => (times > 1 ? `${what} (${times})` : what)) };
}

// ------------------------------------------------------------------------------------------------------ the folder

function* filesIn(place: string): Generator<string> {
  if (statSync(place).isFile()) return void (yield place);
  for (const one of readdirSync(place, { withFileTypes: true })) {
    if (one.name.startsWith('.') || /^(?:node_modules|dist|build|out|coverage)$/.test(one.name)) continue;
    const at = path.join(place, one.name);
    if (one.isDirectory()) yield* filesIn(at);
    else if (one.isFile() && /\.[cm]?[jt]sx?$/.test(one.name) && !/\.d\.[cm]?ts$/.test(one.name)) yield at;
  }
}

/** The names the package's React entry gives, read from the entry itself. */
export function namesOfReact(): Set<string> {
  const entry = ['./react/index.d.ts', './react/index.ts'].map((one) => new URL(`.${one}`, import.meta.url)).find((one) => statSync(one, { throwIfNoEntry: false }));
  return new Set(entry ? [...readFileSync(entry, 'utf8').matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap(([, list = '']) => namesIn(list, false).map(({ as }) => as)) : []);
}

/** Every file under those places, brought to this version; what was done to each. */
export function upgrade(places: readonly string[], { isDry = false }: { isDry?: boolean } = {}): { file: string; done: string[] }[] {
  const inReact = namesOfReact();
  const out: { file: string; done: string[] }[] = [];
  for (const place of places)
    for (const file of filesIn(place)) {
      const was = readFileSync(file, 'utf8');
      const { text, done } = upgraded(was, inReact);
      if (text === was) continue;
      if (!isDry) writeFileSync(file, text);
      out.push({ file, done });
    }
  return out;
}
