// Code of an earlier version brought to this one: imports from where the names are, props under their names of now, and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
    `import { Button, Dialog, Tabs } from '@mikepro4/pop-ui/react';\nimport { Inspector } from '@mikepro4/pop-ui/draft';\nconst a = 1;\n`,
  );
  assert.equal(now(`import type { TabItem } from '@mikepro4/pop-ui/draft';`), `import type { TabItem } from '@mikepro4/pop-ui/react';`);
  assert.equal(now(`export { Dialog } from '@mikepro4/pop-ui/draft';`), `export { Dialog } from '@mikepro4/pop-ui/react';`);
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
  for (const file of ['src/a.tsx', 'src/b.ts', 'node_modules/c.tsx', '.next/d.tsx', 'dist/e.js']) {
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
