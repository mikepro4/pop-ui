// The development warnings as a page's bundle has them. A bundler (esbuild here; Vite and Next.js read the same
// `process.env.NODE_ENV`) writes the mode in place of that read and leaves `process` itself undefined in the page, so
// each bundle is run in a context with no `process` at all: a development bundle warns, a production bundle neither
// warns nor carries the warning's sentence, and a page with no bundler (the read left as it is) does not throw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Bundles `contents` (resolved from src/react) for a browser, with React left outside, as one script. */
async function bundle(contents: string, mode: 'development' | 'production' | null): Promise<string> {
  const out = await build({
    stdin: { contents, resolveDir: here, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'cjs',
    // esbuild itself writes a mode in for a browser; the read left as it is stands for a page with no bundler.
    platform: mode ? 'browser' : 'neutral',
    minify: mode === 'production',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    ...(mode ? { define: { 'process.env.NODE_ENV': JSON.stringify(mode) } } : {}),
    logLevel: 'silent',
  });
  return out.outputFiles[0]?.text ?? '';
}

/** Runs a bundle in a page-like context with no `process`: what it set on `out`, and what it warned. */
function run(code: string): { out: Record<string, unknown>; warned: string[] } {
  const warned: string[] = [];
  const out: Record<string, unknown> = {};
  const react = { useEffect() {}, useLayoutEffect() {}, createElement() {}, isValidElement: () => false, cloneElement() {} };
  const context = {
    out,
    console: { warn: (text: string) => void warned.push(String(text)), log() {}, error() {} },
    require: (name: string) => (name.startsWith('react') ? react : {}),
    module: { exports: {} },
    exports: {},
  };
  runInNewContext(code, context);
  assert.equal(Object.hasOwn(context, 'process'), false, 'the page has no process');
  return { out, warned };
}

test('developing(): true in a development bundle, false in a production one, and false without a bundler; never a throw', async () => {
  const entry = `import { developing } from './parts.ts'; out.developing = developing();`;
  assert.equal(run(await bundle(entry, 'development')).out.developing, true, 'a development bundle is developing, though the page has no process');
  assert.equal(run(await bundle(entry, 'production')).out.developing, false);
  assert.equal(run(await bundle(entry, null)).out.developing, false, 'no bundler, no process: not developing, and no throw');
});

test('warnOnce says its message once in a development bundle with no process, and nothing in a production one', async () => {
  const entry = `import { warnOnce } from './parts.ts'; warnOnce('a hint'); warnOnce('a hint');`;
  assert.deepEqual(run(await bundle(entry, 'development')).warned, ['POP UI: a hint']);
  assert.deepEqual(run(await bundle(entry, 'production')).warned, []);
});

test('a production bundle leaves each warning’s sentence out; a development bundle keeps it', async () => {
  // One sentence of each file that warns with the mode read at its call.
  const cases: [string, string][] = [
    [`export { TopBar } from './top-bar.ts';`, 'has no menuLine'],
    [`export { EditorShell } from './editor-shell.ts';`, 'both dock at the'],
    [`export { PanelGroup } from './panel-group.ts';`, 'holds exactly one PanelGroup.Fill'],
    [`export { PanelGroup } from './panel-group.ts';`, 'is docked in a PanelGroup from inside another component'],
    [`export { PanelGroup } from './panel-group.ts';`, 'holds a child that is neither a Panel'],
    [`export { useTouchView } from './use-touch-view.ts';`, 'a touch view’s area has touch-action'.replace('’', "'")],
    [`export { usePointerDrag } from './use-pointer-drag.ts';`, 'a drag with afterHold has touch-action'],
    [`export { channelsOf } from '../lights/index.ts';`, 'cannot be read by the lights'],
    [`export { drawLights } from '../lights/index.ts';`, 'has a number that is not finite'],
  ];
  for (const [entry, sentence] of cases) {
    assert.ok((await bundle(entry, 'development')).includes(sentence), `development keeps: ${sentence}`);
    assert.ok(!(await bundle(entry, 'production')).includes(sentence), `production leaves out: ${sentence}`);
  }
});

test('the lights say a colour they cannot read in a development bundle with no process', async () => {
  const entry = `import { channelsOf } from '../lights/index.ts'; out.read = channelsOf('oklch(0.7 0.1 30)');`;
  const dev = run(await bundle(entry, 'development'));
  assert.equal(dev.out.read, null);
  assert.equal(dev.warned.length, 1);
  assert.match(dev.warned[0] ?? '', /cannot be read by the lights/);
  assert.deepEqual(run(await bundle(entry, 'production')).warned, []);
});
