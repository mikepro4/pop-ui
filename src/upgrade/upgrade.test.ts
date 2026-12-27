// Code of an earlier version brought to this one: imports from where the names are, props under their names of now, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as draft from '../draft/index.ts';
import * as react from '../react/index.ts';
import { namesOfReact, PROPS, upgrade, upgraded } from './upgrade.ts';

const inReact = new Set(['Button', 'Dialog', 'Tabs', 'Badge', 'Segmented', 'Timeline', 'FramePlace', 'TabItem']);
const now = (text: string): string => upgraded(text, inReact).text;

test('a name is imported from where it is now: a statement goes whole, or in two, or joins the one there is', () => {
  assert.equal(now(`import { Dialog, Tabs } from '@mikepro4/pop-ui/draft';\n`), `import { Dialog, Tabs } from '@mikepro4/pop-ui/react';\n`);
  assert.equal(now(`import { Dialog, Inspector as Side, type TabItem } from "@mikepro4/pop-ui/draft"\nlet a`), `import { Dialog, type TabItem } from "@mikepro4/pop-ui/react"\nimport { Inspector as Side } from "@mikepro4/pop-ui/draft"\nlet a`);
  assert.equal(
    now(`import { Button } from '@mikepro4/pop-ui/react';\nimport {\n  Dialog, // the window\n  Inspector,\n} from '@mikepro4/pop-ui/draft';\nimport { Tabs } from '@mikepro4/pop-ui/draft';\nconst a = 1;\n`),
    `import {\n  Button,\n  Dialog, // the window\n  Tabs,\n} from '@mikepro4/pop-ui/react';\nimport { Inspector } from '@mikepro4/pop-ui/draft';\nconst a = 1;\n`,
  );
  assert.equal(now(`import type { TabItem } from '@mikepro4/pop-ui/draft';`), `import type { TabItem } from '@mikepro4/pop-ui/react';`);
  assert.equal(now(`export { Dialog } from '@mikepro4/pop-ui/draft';`), `export { Dialog } from '@mikepro4/pop-ui/react';`);
});

test('what is written beside the names stays, and so do the lines of a file from Windows', () => {
  const list = `{\n  // the window\n  Dialog, /* its { frame } */\n  Tabs,\n  // Inspector,\n}`;
  assert.equal(now(`import ${list} from '@mikepro4/pop-ui/draft';\nlet a;\n`), `import ${list} from '@mikepro4/pop-ui/react';\nlet a;\n`, 'where all of it moves nothing else is touched');
  const parted = `import {\n  // the window\n  Dialog, /* its { frame } */\n  // Inspector,\n} from '@mikepro4/pop-ui/react';\nimport { Minimap } from '@mikepro4/pop-ui/draft';\nlet a;\n`;
  const whole = `import {\n  // the window\n  Dialog, /* its { frame } */\n  // Inspector,\n  Minimap,\n} from '@mikepro4/pop-ui/draft';\nlet a;\n`;
  assert.equal(now(whole), parted.replace('  // Inspector,\n', '').replace('{ Minimap }', '{\n  // Inspector,\n  Minimap,\n}'));
  const lines = (text: string): string => text.replaceAll('\n', '\r\n');
  assert.equal(now(lines(whole)), lines(now(whole)));
  assert.equal(now(lines(`import { Button } from '@mikepro4/pop-ui/react';\nimport { Dialog } from '@mikepro4/pop-ui/draft';\nlet a;\n`)), lines(`import { Button, Dialog } from '@mikepro4/pop-ui/react';\nlet a;\n`));
});

test('what only looks like code is left as it is: in a comment, a string, a template, a pattern, the words of the page', () => {
  const real = `import { Badge, Dialog, Tabs } from '@mikepro4/pop-ui/react';\n`;
  for (const text of [
    `// It is what was <Tabs\nlet onChange = 1;\n`,
    `/* <Tabs onChange={go} /> */\n`,
    `const help = 'Write <Tabs onChange={go} /> here';\n`,
    'const help = `Write <Tabs onChange={go} /> here, ${words({ a: `<Tabs onChange />` })}`;\n',
    'const [tick, quote] = [/`/, /[\'"/]/]; const help = "<Tabs onChange />"; // `\n',
    `const half = all / 2, rest = <Badge title={word.replace(/\\(/g, '')}>on, kind</Badge>, on = 1 / 2;\n`,
    `const one = <Badge label={<b>It's new</b>}>Don't miss it: on, kind</Badge>;\n`,
    `const pick = <Tabs, T extends object>(onChange: T) => onChange, few = a <Tabs && onChange > 1;\n`,
    `const less = (kind: number) => (kind <Badge ? on : kind);\n`,
    `const words = <p>Tabs' onChange='x' and "Badge" kind="y" {'<Badge kind="z" />'} // <b>on</b></p>;\n`,
    `const own = <Other.Tabs onChange={go} />, two = <tabs onChange={go} />;\n`,
  ])
    assert.equal(now(real + text), real + text);
  // The words are left alone, and what stands round them or after them is found all the same.
  assert.equal(
    now(`${real}const all = <Dialog title="a" description={<a href={to}>https://example.org</a>} footer={<b>x</b>} />, on = <Badge kind={/[/>]/.test("'") ? \`\${<Badge on />}\` : 'a'} on>It's on</Badge>;\n`),
    `${real}const all = <Dialog title="a" text={<a href={to}>https://example.org</a>} foot={<b>x</b>} />, on = <Badge hue={/[/>]/.test("'") ? \`\${<Badge hung />}\` : 'a'} hung>It's on</Badge>;\n`,
  );
  // And a tag that is never closed, in a file that is being written, is none.
  assert.equal(now(`${real}const a = <Badge kind="a">on;\nconst b = <Badge kind="b" />;\n`), `${real}const a = <Badge kind="a">on;\nconst b = <Badge hue="b" />;\n`);
});

test('an import that is only written of is none: the real one keeps its names', () => {
  for (const words of [`// import { Button } from '@mikepro4/pop-ui/react';\n`, `/*\nimport { Button } from '@mikepro4/pop-ui/react';\n*/\n`, "const help = `\nimport { Button } from '@mikepro4/pop-ui/react';\n`;\n"])
    assert.equal(now(`${words}import { Dialog } from '@mikepro4/pop-ui/draft';\n`), `${words}import { Dialog } from '@mikepro4/pop-ui/react';\n`);
});

test('what else a file holds does not hold it up: names from elsewhere with a comment to each, functions of any type', () => {
  const list = (comment: string): string => Array.from({ length: 10 }, (_, i) => `  ${comment}\n  name${i},\n`).join('');
  const own = ['// what it is for, in a few words', '// one', '/* it * and ** the next */'].map((comment) => `import {\n${list(comment)}} from './own';\nexport {\n${list(comment)}} from './own';\n`).join('');
  const any = `class Own {\n${Array.from({ length: 40 }, (_, i) => `  of${i} = () => { return <T>(one: T) => [one]; };\n`).join('')}}\n`;
  const text = (entry: string): string => `${own}import {\n  Dialog, // the window\n  /* and ** its * tabs */ Tabs,\n} from '@mikepro4/pop-ui/${entry}';\n${any}`;
  assert.equal(now(text('draft')), text('react'));
});

test('a type that is called otherwise keeps the name it has in the file', () => {
  assert.equal(now(`import { type Look } from '@mikepro4/pop-ui/draft';\nlet a: Look;`), `import type { FramePlace as Look } from '@mikepro4/pop-ui/react';\nlet a: Look;`);
});

test('a prop is set under its name of now, on the kit’s part alone, whatever the file calls that part', () => {
  const head = `import { Dialog as Window, Badge, Segmented, Timeline } from '@mikepro4/pop-ui/react';\nimport { Tabs } from './tabs';\n`;
  const text = (a: string, b: string, c: string, d: string, e: string): string => `${head}
export const Page = () => (
  <Window
    title="It's done" // footer=
    ${a}={<p footer="mine">Don't {words({ footer: 1 }, \`\${on} }\`)}</p>}
    {...{ footer: 1 }}
    onClose={() => close({ description: '}' })}
    ${b}='a "description" of it'
  >
    <Badge ${c}="video" ${d}>description</Badge>
    <Segmented<'a' | 'b'> label="Size" ${e} />
    <Tabs onChange={go} />
    <Timeline.Ruler names={1} />
  </Window>
);
const wide = a < Badge && kind > 1;
`;
  const { text: out, done } = upgraded(text('footer', 'description', 'kind', 'on', 'fill'), inReact);
  assert.equal(out, text('foot', 'text', 'hue', 'hung', 'wide'));
  assert.deepEqual(done, ['Dialog: footer is foot', 'Dialog: description is text', 'Badge: kind is hue', 'Badge: on is hung', 'Segmented: fill is wide']);
  assert.equal(upgraded(out, inReact).text, out, 'and once only');
});

test('a folder is gone through but for what was built or installed; a dry run writes nothing', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'pop-ui-upgrade-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const old = `import { Tabs } from '@mikepro4/pop-ui/draft';\nconst a = <Tabs onChange={go} />;\n`;
  for (const file of ['src/a.tsx', 'src/b.ts', 'node_modules/c.tsx', '.next/d.tsx', 'dist/e.js', 'src/vendor/f.js', 'src/g.min.js']) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), file === 'src/b.ts' ? 'export const b = 1;\n' : old);
  }
  const read = (file: string): string => readFileSync(path.join(root, file), 'utf8');
  assert.deepEqual(upgrade([root], { isDry: true }).map(({ file }) => path.relative(root, file)), ['src/a.tsx']);
  assert.equal(read('src/a.tsx'), old);
  assert.deepEqual(upgrade([root]).map(({ done }) => done), [['1 name from /react', 'Tabs: onChange is onSelect']]);
  assert.equal(read('src/a.tsx'), `import { Tabs } from '@mikepro4/pop-ui/react';\nconst a = <Tabs onSelect={go} />;\n`);
  assert.equal(read('node_modules/c.tsx'), old);
  assert.deepEqual(upgrade([root]), []);
});

test('a file that cannot be read as text, or may not be written, is left as it is and named; the others are brought over', { skip: process.platform === 'win32' && 'rights are kept otherwise there' }, (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'pop-ui-upgrade-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const old = `import { Tabs } from '@mikepro4/pop-ui/draft';\nconst a = <Tabs onChange={go} />; // é\n`;
  const bytes: Record<string, Buffer> = { 'a.tsx': Buffer.from(old), 'latin.tsx': Buffer.from(old, 'latin1'), 'wide.tsx': Buffer.from(`\ufeff${old}`, 'utf16le'), 'other.tsx': Buffer.from('// é', 'latin1'), 'shut.tsx': Buffer.from(old), 'z.tsx': Buffer.from(`\ufeff${old}`) };
  for (const [file, text] of Object.entries(bytes)) writeFileSync(path.join(root, file), text);
  chmodSync(path.join(root, 'a.tsx'), 0o640);
  chmodSync(path.join(root, 'shut.tsx'), 0o444);
  // Whoever is root may write anything.
  const isRoot = process.getuid?.() === 0;
  const said = upgrade([root]).map(({ file, left }) => [path.basename(file), left]);
  assert.deepEqual(said, [['a.tsx', undefined], ['latin.tsx', 'it is not in UTF-8'], ['shut.tsx', isRoot ? undefined : 'EACCES: permission denied'], ['wide.tsx', 'it is not in UTF-8'], ['z.tsx', undefined]]);
  for (const file of ['latin.tsx', 'wide.tsx', ...(isRoot ? [] : ['shut.tsx'])]) assert.deepEqual(readFileSync(path.join(root, file)), bytes[file], file);
  assert.equal(readFileSync(path.join(root, 'z.tsx'), 'utf8'), `\ufeffimport { Tabs } from '@mikepro4/pop-ui/react';\nconst a = <Tabs onSelect={go} />; // é\n`);
  assert.equal(statSync(path.join(root, 'a.tsx')).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(root).sort(), Object.keys(bytes).sort(), 'and nothing is left beside them');
  // The command says the same in words, and by its last number.
  writeFileSync(path.join(root, 'a.tsx'), old);
  const run = (...places: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL('../cli.ts', import.meta.url)), 'upgrade', ...places], { cwd: root, encoding: 'utf8' });
  const { status, stdout } = run('a.tsx', 'latin.tsx');
  assert.equal(status, 2);
  assert.match(stdout, /^a\.tsx\n  1 name from \/react\n  Tabs: onChange is onSelect\nlatin\.tsx\n  left alone: it is not in UTF-8\n1 file changed, 1 file left alone\.\nIt does not see a prop in an object: /);
  assert.deepEqual([run('a.tsx').status, run('a.tsx').stdout], [0, 'Nothing to change.\n']);
});

test('every part it knows is one of the package’s, and those that left the drafts are found in the React entry', () => {
  assert.deepEqual(Object.keys(PROPS).filter((part) => !(part in draft)), []);
  const names = namesOfReact();
  assert.deepEqual(Object.keys(react).filter((name) => !names.has(name)), []);
});

test('what has left the drafts is still given there, the same thing under the same name', () => {
  const given: Readonly<Record<string, unknown>> = react;
  const old = Object.entries(draft).filter(([name]) => name in given);
  assert.ok(old.length > 70);
  assert.deepEqual(old.filter(([name, value]) => given[name] !== value).map(([name]) => name), []);
});
