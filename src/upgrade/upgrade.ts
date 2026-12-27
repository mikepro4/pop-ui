// `pop-ui upgrade <folder>`: code written for an earlier version, brought to this one. What has moved between the entries is
// imported from where it is, and what is called otherwise is called so. It knows imports by name and tags, and touches nothing
// else: a prop in an object of its own (spread into a tag, given to createElement) stays as it was, and TypeScript is silent there.
import { accessSync, chmodSync, chownSync, constants, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync, type Dirent } from 'node:fs';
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
/** What says nothing: spaces and comments. */
const SPACE = /(?:\s|\/\/.*|\/\*[^]*?(?:\*\/|$))+/y;
const WORD = /[\p{ID_Continue}$]+/uy;
const STRING = /"(?:[^"\\\n]|\\(?:\r\n|[^]))*"|'(?:[^'\\\n]|\\(?:\r\n|[^]))*'/y;
/** A regular expression. */
const PATTERN = /\/(?![*/])(?:[^\\/[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/y;
/** After a value, and it is one still. */
const STAYS = /\+\+|--|!(?!=)/y;
/** What a tag is called, and what is set on it. */
const NAME = /[\p{ID_Start}$_][\p{ID_Continue}$:.-]*/uy;
/** Words that a value comes after: a < there opens a tag and a / a pattern, where after a value they are “less than” and “divided by”. */
const BEFORE = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'instanceof', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'default']);

/** What is set on a tag by its name, each with its place. */
type Tag = { name: string; set: { name: string; at: number }[] };

/**
 * Goes through a file once, as it is read: where its import and export statements begin, and each tag with what is set on it.
 * What only looks like code is none: in a comment, a string, a template, a pattern, or among the words of the page.
 */
function read(text: string): { starts: number[]; tags: Tag[] } {
  const starts: number[] = [];
  const tags: Tag[] = [];
  const here = (what: RegExp, at: number): string => {
    what.lastIndex = at;
    return what.exec(text)?.[0] ?? '';
  };
  const past = (at: number): number => at + here(SPACE, at).length;

  /** Through code, past the bracket that closes it; through the whole file where none is named. */
  function code(at: number, close = ''): number {
    let isValue = false;
    for (let i = past(at); i < text.length; i = past(i)) {
      const sign = text[i]!;
      if (sign === close) return i + 1;
      const word = here(WORD, i);
      const whole: string = word || here(STRING, i) || here(isValue ? STAYS : PATTERN, i);
      const end: number = whole ? i + whole.length : sign === '`' ? template(i + 1) : CLOSES[sign] ? code(i + 1, CLOSES[sign]) : sign === '<' && !isValue ? element(i) : 0;
      if (!close && /^(?:im|ex)port$/.test(word)) starts.push(i);
      isValue = end > 0 && (!BEFORE.has(word) || text[i - 1] === '.');
      i = end || i + 1;
    }
    return text.length;
  }
  function template(at: number): number {
    for (let i = at; i < text.length; i += 1) {
      if (text[i] === '\\') i += 1;
      else if (text[i] === '`') return i + 1;
      else if (text[i] === '$' && text[i + 1] === '{') i = code(i + 2, '}') - 1;
    }
    return text.length;
  }
  /** Through the types given to a tag: <Segmented<Theme> … */
  function types(at: number): number {
    for (let i = past(at + 1); i < text.length; i = past(i)) {
      const sign = text[i]!;
      if (sign === '>') return i + 1;
      i = sign === '<' ? types(i) : CLOSES[sign] ? code(i + 1, CLOSES[sign]) : i + (here(STRING, i) || here(/=>/y, i) || sign).length;
    }
    return text.length;
  }
  /** Where a < was found to open no tag. It is not looked at again: with it all that follows it would be, and so on with each. */
  const none = new Set<number>();
  /** Through a tag and all that is in it. 0 where it is none (the < of a type opens nothing that is closed), and then nothing in it counts. */
  function element(at: number): number {
    if (none.has(at)) return 0;
    const before = tags.length;
    const end = inside(at);
    if (!end) {
      tags.length = before;
      none.add(at);
    }
    return end;
  }
  function inside(at: number): number {
    const name = here(NAME, at + 1);
    const set: Tag['set'] = [];
    let i = at + 1 + name.length;
    if (name) tags.push({ name, set });
    if (name && text[i] === '<') i = types(i);
    for (i = past(i); text[i] !== '>'; i = past(i)) {
      if (text.startsWith('/>', i)) return i + 2;
      if (text[i] === '{') {
        i = code(i + 1, '}');
        continue;
      }
      const one = name && here(NAME, i);
      if (!one) return 0;
      set.push({ name: one, at: i });
      i = past(i + one.length);
      if (text[i] !== '=') continue;
      i = past(i + 1);
      const words = here(/"[^"]*"|'[^']*'/y, i);
      i = words ? i + words.length : text[i] === '{' ? code(i + 1, '}') : text[i] === '<' ? element(i) : 0;
      if (!i) return 0;
    }
    // What stands in it: words, up to the next brace or tag.
    for (i += 1; ; ) {
      i += here(/[^<{]*/y, i).length;
      const last = here(/<\/[^<>]*>/y, i);
      if (last) return last.slice(2, -1).trim() === name ? i + last.length : 0;
      i = text[i] === '{' ? code(i + 1, '}') : text[i] === '<' ? element(i) : 0;
      if (!i) return 0;
    }
  }

  code(0);
  return { starts, tags };
}

// ------------------------------------------------------------------------------------------------------- one file

/** A name in the braces of a statement; `over` and `beside` are what is written of it there. */
type Name = { type: boolean; name: string; as: string; over: string[]; beside: string };
type Edit = { from: number; to: number; text: string };

function namesIn(list: string, isType: boolean, line = '\n'): Name[] {
  const out: Name[] = [];
  let over: string[] = [];
  let isOnLine = false;
  for (const [one] of list.matchAll(/\/\/.*|\/\*[^]*?\*\/|\n|(?:type\s+)?[\w$]+(?:\s+as\s+[\w$]+)?/g)) {
    const last = out.at(-1);
    if (one === '\n') isOnLine = false;
    else if (!one.startsWith('/')) {
      const [, type, name = '', as = name] = /^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(one)!;
      out.push({ type: isType || Boolean(type), name, as, over, beside: '' });
      [over, isOnLine] = [[], true];
    } else if (last && isOnLine) last.beside += ` ${one}`;
    else over.push(one);
  }
  const last = out.at(-1);
  if (last) last.beside += over.map((one) => `${line}  ${one}`).join('');
  return out;
}

/** A statement of the package's, from its first word. A comment in it ends where a comment does and nowhere else: could it be read
 *  in two ways, each one in a list from elsewhere would multiply the time. */
const STATEMENT = /(import|export)\b\s*(type\b\s*)?\{((?:[^}/]|\/\/.*[\n\r\u2028\u2029]|\/\*(?:[^*]|\*(?!\/))*\*\/)*)\}\s*from\s*(['"])@mikepro4\/pop-ui\/(draft|react)\4(;?)/y;

/** One statement for one entry, on one line where it fits and nothing is written beside its names. */
function statement(word: 'import' | 'export', entry: string, names: readonly Name[], { quote, end, line }: { quote: string; end: string; line: string }): string {
  const isType = names.every((one) => one.type);
  const list = names.map(({ type, name, as }) => `${type && !isType ? 'type ' : ''}${name}${as === name ? '' : ` as ${as}`}`);
  const [head, foot] = [`${word} ${isType ? 'type ' : ''}{`, `} from ${quote}${PACKAGE}/${entry}${quote}${end}`];
  const whole = `${head} ${list.join(', ')} ${foot}`;
  if (whole.length <= 120 && !names.some(({ over, beside }) => over.length || beside)) return whole;
  return [head, ...names.flatMap(({ over, beside }, i) => [...over.map((one) => `  ${one}`), `  ${list[i]},${beside}`]), foot].join(line);
}

/** A file's text as this version has it, and what was done to it, in words. `inReact` are the names its React entry gives. */
export function upgraded(text: string, inReact: ReadonlySet<string>): { text: string; done: string[] } {
  if (!text.includes(PACKAGE)) return { text, done: [] };
  const edits: Edit[] = [];
  const done = new Map<string, number>();
  const did = (what: string, times = 1): void => void done.set(what, (done.get(what) ?? 0) + times);

  const { starts, tags } = read(text);
  const line = text.includes('\r\n') ? '\r\n' : '\n';
  /** The kit's names in this file: what each is called here. */
  const local = new Map<string, string>();
  const statements = starts.flatMap((from) => {
    STATEMENT.lastIndex = from;
    const [whole, word, type, list = '', quote = "'", entry = '', end = ''] = STATEMENT.exec(text) ?? [];
    if (!whole) return [];
    const names = namesIn(list, Boolean(type), line);
    for (const one of names) if (word === 'import') local.set(one.as, one.name);
    return [{ from, to: from + whole.length, word: word as 'import' | 'export', names, entry, style: { quote, end, line } }];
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
      const isSame = names.every((name, i) => name === one.names[i]);
      if (!gone.length && isSame) continue;
      if (gone.length) did(`${gone.length} ${gone.length === 1 ? 'name' : 'names'} from /react`);
      if (!joins && !stay.length && isSame) {
        // All of it moves, and it alone: nothing but the entry's name is written anew.
        const at = text.lastIndexOf('draft', one.to);
        edits.push({ from: at, to: at + 'draft'.length, text: 'react' });
        continue;
      }
      const left = stay.length ? statement(word, 'draft', stay, one.style) : '';
      // They join the statement there is for that entry; where there is none, one stands in this one's place.
      if (joins) moved.push(...gone);
      const fresh = !joins && gone.length ? statement(word, 'react', gone, one.style) : '';
      const instead = [fresh, left].filter(Boolean).join(line);
      edits.push({ from: one.from, to: instead || !text.startsWith(line, one.to) ? one.to : one.to + line.length, text: instead });
    }
    if (joins && moved.length) edits.push({ from: joins.from, to: joins.to, text: statement(word, 'react', [...joins.names, ...moved.filter(({ as }) => !joins.names.some((name) => name.as === as))], joins.style) });
  }

  for (const { name: tag, set } of tags) {
    const [root = '', ...rest] = tag.split('.');
    const part = local.has(root) ? [local.get(root), ...rest].join('.') : '';
    const props = PROPS[part];
    if (!props) continue;
    for (const { name, at } of set) {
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
  let all: Dirent[];
  try {
    all = readdirSync(place, { withFileTypes: true });
  } catch {
    // One that may not be read is named as a file is, when it is read.
    return void (yield place);
  }
  for (const one of all) {
    if (one.name.startsWith('.') || /^(?:node_modules|vendors?|third[-_]party|dist|build|out|coverage)$|\.min\.[cm]?js$/.test(one.name)) continue;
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

/** Written beside it, and then put in its place whole: whoever is stopped on the way leaves the one or the other. */
function put(file: string, text: string): void {
  const at = realpathSync(file);
  const { mode, uid, gid } = statSync(at);
  const beside = `${at}.${process.pid}.tmp`;
  try {
    writeFileSync(beside, text);
    chmodSync(beside, mode & 0o7777);
    // Whose it is stays too, as far as whoever runs this may say so.
    try {
      chownSync(beside, uid, gid);
    } catch {}
    renameSync(beside, at);
  } catch (error) {
    rmSync(beside, { force: true });
    throw error;
  }
}

/** The package's name in a file of one byte to a letter, or of two. */
const NAMED = [Buffer.from(PACKAGE), Buffer.from(PACKAGE, 'utf16le')];
/** What became of a file: what was done to it, or why it was left alone. */
export type Brought = { file: string; done: string[]; left?: string };

/** Every file under those places, brought to this version. */
export function upgrade(places: readonly string[], { isDry = false }: { isDry?: boolean } = {}): Brought[] {
  const inReact = namesOfReact();
  const one = (file: string): Brought | null => {
    const bytes = readFileSync(file);
    if (!NAMED.some((name) => bytes.includes(name))) return null;
    let was: string;
    try {
      was = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      return { file, done: [], left: 'it is not in UTF-8' };
    }
    const { text, done } = upgraded(was, inReact);
    if (text === was) return null;
    // One that may not be written is not: a new one could be put in its place all the same.
    accessSync(file, constants.W_OK);
    if (!isDry) put(file, text);
    return { file, done };
  };
  return places.flatMap((place) => [...filesIn(place)]).flatMap((file) => {
    try {
      return one(file) ?? [];
    } catch (error) {
      return { file, done: [], left: (error as Error).message.replace(/, \w+ '[^]*$/, '') };
    }
  });
}
