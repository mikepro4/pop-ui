// What a machine can hold of what the pages say. A reader copies an example: it compiles against the package. A reader
// presses a key: the part hears it, and tells of every key it hears. And no page says how a part came to be, what it was
// tried on, or what is to come. Whether a sentence is true is still a person's to read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSheets } from '../../scripts/styles/css.ts';
import { HEARD_ELSEWHERE, KEPT_QUIET, SOURCES, WITHIN } from './keys-told.ts';
import { AGENTS_PAGE, TEXTS } from './agents.ts';
import { codeOf } from './print.ts';
import { contractsOf, STEP } from './contracts.ts';
import { FOUNDATIONS } from './foundations.ts';
import { HOME } from './home-page.ts';
import { PACKAGE } from './sections.ts';
import { findParts, readSetup } from './specs.ts';
import { startOf } from './start.ts';
import { BEGIN } from './start-page.ts';
import { TILES } from './wall-tiles.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const parts = await findParts();
const styled = (entry: string): boolean => entry === '/styles.css';

/** Every string of a spec, with where it stands. */
function strings(value: unknown, at = ''): { at: string; text: string }[] {
  if (typeof value === 'string') return [{ at, text: value }];
  return value && typeof value === 'object' ? Object.entries(value).flatMap(([name, one]) => strings(one, at ? `${at}.${name}` : name)) : [];
}

// ---------------------------------------------------------------- examples

/** What an address of the package is, in the sources. */
const ENTRIES: Readonly<Record<string, string>> = { react: 'src/react/index.ts', draft: 'src/draft/index.ts', time: 'src/time/index.ts', icons: 'src/icons/index.ts' };
const namesOf = async (file: string): Promise<string[]> => {
  const text = readFileSync(path.join(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const written = [...text.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(([, names = '']) => names.split(',').map((name) => name.trim().replace(/^type /, '').split(/\s+as\s+/).at(-1) ?? ''));
  return [...new Set([...written, ...Object.keys(await import(path.join(ROOT, file)) as object)])].filter(Boolean);
};
const REACT = ['useCallback', 'useEffect', 'useId', 'useLayoutEffect', 'useMemo', 'useRef', 'useState', 'ReactNode', 'RefObject'];

test('every TypeScript example compiles against the package, with nothing in it that is not there', async () => {
  const given = new Map<string, string>();
  for (const [entry, file] of Object.entries(ENTRIES).reverse()) for (const name of await namesOf(file)) given.set(name, `${PACKAGE}/${entry}`);
  for (const name of REACT) given.set(name, 'react');
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-examples-'));
  try {
    // Where a part has a stage, its code is the example, and stages.test.ts compiles it.
    for (const { slug, spec } of parts) {
      if (!spec.example || styled(spec.entry)) continue;
      const brought = new Set([...spec.example.matchAll(/^import (?:type )?\{([^}]*)\}/gm)].flatMap(([, names = '']) => names.split(',').map((name) => name.trim())));
      const made = new Set([...spec.example.matchAll(/\b(?:function|const|let|type) (\w+)/g)].map(([, name]) => name));
      // What the page leaves to the reader: where each name it uses comes from.
      const bare = spec.example.replace(/'(?:[^'\\\n]|\\.)*'|"[^"\n]*"|\/\/.*$|\/\*[\s\S]*?\*\//gm, '""');
      const from = new Map<string, string[]>();
      for (const [name] of bare.matchAll(/(?<![.\w-])[A-Za-z]\w*/g)) {
        const home = given.get(name);
        if (home && !brought.has(name) && !made.has(name) && !from.get(home)?.includes(name)) from.set(home, [...(from.get(home) ?? []), name]);
      }
      const head = [...from].map(([home, names]) => `import { ${names.join(', ')} } from '${home}';`).join(' ');
      writeFileSync(path.join(dir, `${slug}.tsx`), `${head} export {};\n${spec.example}\n`);
    }
    writeFileSync(path.join(dir, 'contracts.tsx'), `export {};\n${STEP}\n`);
    writeFileSync(
      path.join(dir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          target: 'es2023', module: 'esnext', moduleResolution: 'bundler', lib: ['es2024', 'dom', 'dom.iterable'], jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, types: ['node'], typeRoots: [path.join(ROOT, 'node_modules/@types')],
          paths: { ...Object.fromEntries(Object.entries(ENTRIES).map(([entry, file]) => [`${PACKAGE}/${entry}`, [path.join(ROOT, file)]])), react: [path.join(ROOT, 'node_modules/@types/react')], 'react/*': [path.join(ROOT, 'node_modules/@types/react/*')], 'react-dom': [path.join(ROOT, 'node_modules/@types/react-dom')] },
        },
        include: ['*.tsx'],
      }),
    );
    let said = '';
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', dir, '--pretty', 'false'], { cwd: dir, stdio: 'pipe', encoding: 'utf8' });
    } catch (error) {
      said = (error as { stdout: string }).stdout;
    }
    // The line of the example: the brought names stand on one line before it.
    const wrong = said.split('\n').filter(Boolean).map((line) => line.replace(/^(?:.*\/)?([\w-]+)\.tsx\((\d+),/, (_, slug: string, at: string) => `${slug}, line ${Number(at) - 1} (`));
    assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** What a reader copies of a part: the code of its stage, its spec's example, or both. */
function exampleOf(slug: string, example = ''): string {
  const stage = path.join(ROOT, 'site', 'stages', `${slug}.tsx`);
  return existsSync(stage) ? codeOf(readFileSync(stage, 'utf8')).replace(/^import .*\.\.\/src\/knob\.ts';$/m, '') + `\n${example}` : example;
}

test('every import an example writes is an address of the package, and every class and token of a style is there', () => {
  const { exports } = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
  const sheets = loadSheets().map((sheet) => sheet.text).join('\n');
  const wrong: string[] = [];
  for (const { slug, spec } of parts) {
    const example = exampleOf(slug, spec.example);
    for (const [, from = ''] of example.matchAll(/(?:\bfrom|\bimport|@import)\s*(?:url\()?\s*['"]([^'"]+)['"]/g)) if (from !== 'react' && !(from.startsWith(PACKAGE) && `.${from.slice(PACKAGE.length)}` in exports)) wrong.push(`${slug}: ${from}`);
    for (const [name] of example.matchAll(/(?<![\w-])--pu-[\w-]+/g)) if (!sheets.includes(name)) wrong.push(`${slug}: no token ${name}`);
    for (const [, names = ''] of example.matchAll(/\bclass="([^"]*)"/g)) for (const name of names.split(' ')) if (name.startsWith('pu-') && !sheets.includes(`.${name}`)) wrong.push(`${slug}: no class ${name}`);
  }
  assert.deepEqual(wrong, []);
});

// ---------------------------------------------------------------- keys

const SIGN: Readonly<Record<string, string>> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Enter: '↵', Escape: 'Esc', PageUp: 'PgUp', PageDown: 'PgDn', Backspace: '⌫', Delete: '⌫', '⌦': '⌫', Tab: '⇥', ' ': 'Space', '+': '+', '-': '−' };
/** Held keys that are never one by themselves, and what no key makes. */
const HELD = /^(?:Meta|Alt|AltGraph|Control|Shift|Dead|Process|Unidentified|⌘|⌥|⇧|⌃)$/;
const GESTURE = /^(?:Click|Drag|Hold|Type|handle|corner|or|to|…)$/;
/** "⇧ ⌘ Z" as the keys held and the one pressed; several presses in one writing ("← →", "⌘ 1 … ⌘ 9") are parted. */
function chords(written: string): string[] {
  const all: string[] = [];
  let held: string[] = [];
  let last: string[] = [];
  for (const tile of written.trim().split(/\s+/)) {
    if (/^[⌘⌥⇧⌃]$/.test(tile)) held.push(tile);
    else if (GESTURE.test(tile)) held = [];
    else {
      // "⇧ ↑ ↓": the second is held with the same.
      last = held.length ? held : last;
      all.push([...last.toSorted(), SIGN[tile] ?? tile].join(' '));
      held = [];
    }
  }
  return all;
}
const keyOf = (chord: string): string => chord.split(' ').at(-1) ?? '';

/** A key as it is written, not some other word. */
const WRITTEN = /^(?:[←→↑↓↵⌫⇥−]|Esc|PgUp|PgDn|Home|End|Space|ContextMenu|F\d+|[^\sa-z])$/u;

/** The keys a source hears: compared with an event's `key`, asked for as a chord, or written on a control or a line. */
function heardIn(text: string): Set<string> {
  const code = text.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/.*$/gm, '');
  const heard = new Set<string>();
  const add = (written: string): void => chords(written).forEach((one) => (WRITTEN.test(keyOf(one)) ? heard.add(one) : undefined));
  const NAMES = /^(?:Arrow(?:Left|Right|Up|Down)|Enter|Escape|Page(?:Up|Down)|Home|End|Backspace|Delete|Tab|Space|ContextMenu|F\d+| |.)$/u;
  for (const [, key = ''] of code.matchAll(/\bkey(?:\.toLowerCase\(\))? *[!=]==? *'([^']+)'/g)) if (NAMES.test(key)) heard.add(SIGN[key] ?? key.toUpperCase().replace('CONTEXTMENU', 'ContextMenu').replace(/^(HOME|END|SPACE)$/, (one) => `${one[0]}${one.slice(1).toLowerCase()}`));
  for (const [, key = ''] of code.matchAll(/\bcase '([^']+)':/g)) if (NAMES.test(key) && (key.length > 1 || key === ' ')) heard.add(SIGN[key] ?? key);
  for (const [, keys = ''] of code.matchAll(/(?:\bis\(|\bmatchKeys\([^,()]*(?:\([^()]*\))?[^,()]*, *|\bariaKeys\(|\bkeys(?: =|:|=) *)'([^']+)'/g)) add(keys);
  for (const [, keys = ''] of code.matchAll(/'((?:[⌘⌥⇧⌃] )+[^' ]+)'/g)) add(keys);
  return heard;
}
const sourceOf = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');
/** A source and every source of the package it brings in, however far. */
function closure(files: readonly string[]): string[] {
  const seen = new Set<string>();
  const walk = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, from = ''] of sourceOf(file).matchAll(/\bfrom '(\.[^']+\.ts)'/g)) walk(path.posix.join(path.posix.dirname(file), from));
  };
  files.forEach(walk);
  return [...seen];
}
const folderOf: Readonly<Record<string, string>> = { '/icons': 'src/icons', '/time': 'src/time' };
const sourcesOf = (slug: string, entry: string): readonly string[] => {
  const own = `${folderOf[entry] ?? 'src/react'}/${slug}.ts`;
  return [...(existsSync(path.join(ROOT, own)) ? [own] : []), ...(SOURCES[slug] ?? []).map((file) => `src/react/${file}.ts`)];
};

test('every key a part hears is told, and every key told is heard', () => {
  const wrong: string[] = [];
  const spare: string[] = [];
  for (const { slug, spec } of parts) {
    if (styled(spec.entry)) continue;
    const files = sourcesOf(slug, spec.entry);
    const told = spec.keys.filter(({ keys }) => keys !== '—').flatMap(({ keys }) => chords(keys));
    const toldKeys = new Set(told.map(keyOf));
    const quiet = KEPT_QUIET[slug] ?? {};
    const own = new Set(files.flatMap((file) => [...heardIn(sourceOf(file))]));
    for (const chord of own) {
      const key = keyOf(chord);
      if (HELD.test(key) || told.includes(chord) || (chord === key && toldKeys.has(key))) continue;
      if (chord === 'ContextMenu' && toldKeys.has('F10')) continue;
      if (!quiet[chord]) wrong.push(`${slug}: hears ${chord}, and its keys do not tell of it`);
    }
    for (const chord of Object.keys(quiet)) if (!own.has(chord)) spare.push(`${slug}: KEPT_QUIET ${chord}`);
    // What it is built of hears for it; and a browser hears ↵, Space and ⇥ for every button and field.
    const whole = closure([...files, ...(WITHIN[slug] ?? []).map((file) => `src/react/${file}.ts`)]).map(sourceOf);
    const all = new Set(whole.flatMap((text) => [...heardIn(text)]).map(keyOf));
    // A letter or a sign may be compared in many ways, and the digits are read as one.
    for (const text of whole) {
      for (const [, one = ''] of text.matchAll(/'([^\sa-z])'/gu)) all.add(SIGN[one] ?? one);
      if (/Digit|\[1-9\]/.test(text)) for (let n = 1; n <= 9; n += 1) all.add(String(n));
    }
    const elsewhere = HEARD_ELSEWHERE[slug] ?? {};
    for (const chord of told) {
      const key = keyOf(chord);
      if (/^(?:↵|Space|⇥)$/.test(key) || all.has(key) || elsewhere[chord]) continue;
      wrong.push(`${slug}: tells of ${chord}, and nothing in it hears that`);
    }
    for (const chord of Object.keys(elsewhere)) if (!told.includes(chord) || all.has(keyOf(chord))) spare.push(`${slug}: HEARD_ELSEWHERE ${chord}`);
  }
  assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
  assert.deepEqual(spare, [], 'exceptions that are none (site/src/keys-told.ts)');
});

// ---------------------------------------------------------------- words

/** What no page says, and why. The declarations of the code (`api`) and the examples are held too. */
const NEVER: readonly (readonly [RegExp, string])[] = [
  [/\b(?:iPhone|Pixel \d|Galaxy|VoiceOver|TalkBack|NVDA|JAWS|Narrator|mid-range|real (?:phone|device|browser)s?)\b/i, 'no run on a device or with a screen reader is recorded'],
  [/\b(?:studied|studies|the study|prototyp\w+|by hand\)|tried on an?|was refused|we (?:found|tried)|spec(?:ification)? (?:said|wrote|asked))\b/i, 'how a part came to be'],
  [/\b(?:contrast (?:is )?measured|measured (?:on|at) (?:the tokens|a |an |real)|(?!4\.5 ?:)(?<![\d.])\d+\.\d+ ?: ?1\b)/i, 'a measurement, which a change of a token makes untrue'],
  [/\b(?:20[12]\d|(?:before|since|until|after|not in|a part of|in|for) v?0\.\d(?:\.\d)?(?![\d%])(?! (?:s|ms|px|em|of)\b))/i, 'a date or a release'],
  [/\b(?:to come later|in a later|will be added|next release|roadmap|TODO)\b/i, 'what is to come'],
  [/\bPOP(?!\sUI)\b/, 'another product'],
];

test('no page says how a part came to be, what it was tried on, or what is to come', () => {
  const pages = [...parts.map(({ slug, spec }) => [slug, { ...spec, release: '' }] as const), ['foundations', FOUNDATIONS] as const, ['contracts', contractsOf(readSetup())] as const, ['agents', { AGENTS_PAGE, TEXTS, start: startOf(readSetup()).replaceAll(readSetup().version, '') }] as const, ['components', TILES] as const, ['the first page', HOME] as const, ['start', BEGIN] as const];
  const wrong = pages.flatMap(([slug, page]) =>
    strings(page).flatMap(({ at, text }) =>
      NEVER.flatMap(([word, why]) => {
        const found = word.exec(text);
        // The foundations' own numbers are worked out from the tokens as the site is built.
        return found && !(slug === 'foundations' && why.startsWith('a measurement')) ? [`${slug} ${at}: “${text.slice(Math.max(0, found.index - 40), found.index + found[0].length + 20).replace(/\s+/g, ' ')}” (${why})`] : [];
      }),
    ),
  );
  assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
});
