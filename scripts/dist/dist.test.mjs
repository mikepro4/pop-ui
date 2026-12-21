// Checks the built package in dist/ (run after `npm run build`; `npm run check` does both): one .js and one .d.ts per
// source file and nothing else of the source's; "use client" kept at the head of every file that is a client file
// and of every file of the react entry that uses a hook; the time model free of React; imports that resolve; every
// address of package.json's exports there; and the parts rendered on a server from dist, as a server component's
// page would import them. Whether a fresh Next.js app builds a server page with them is checked inside POP, which
// installs the package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');

/** @param {string} dir @returns {string[]} paths relative to dir, with forward slashes */
function walk(dir, base = dir) {
  /** @type {string[]} */
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, base));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

const isSource = (/** @type {string} */ f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.includes('.test.') && !f.includes('.test-helper.');
const sources = walk(src).filter(isSource);
const built = existsSync(dist) ? walk(dist) : [];
const read = (/** @type {string} */ f) => readFileSync(path.join(dist, f), 'utf8');
const startsClient = (/** @type {string} */ text) => /^(['"])use client\1;?/.test(text);

test('dist/ is built: one .js and one .d.ts per source file, no test, and the stylesheets as they are', () => {
  assert.ok(built.length > 0, 'dist/ is missing: run npm run build');
  const js = built.filter((f) => f.endsWith('.js')).sort();
  assert.deepEqual(js, sources.map((f) => f.replace(/\.ts$/, '.js')).sort());
  for (const f of js) assert.ok(built.includes(f.replace(/\.js$/, '.d.ts')), `${f} has no .d.ts`);
  assert.ok(!built.some((f) => /\.test\.|test-helper/.test(f)), 'no test is built');
  const css = walk(src).filter((f) => f.endsWith('.css'));
  for (const f of css) assert.equal(read(f), readFileSync(path.join(src, f), 'utf8'), f);
  assert.deepEqual(built.filter((f) => f.endsWith('.css')), css);
});

test('"use client" stays at the head of every client file, and of every react file that uses a hook', () => {
  for (const f of sources) {
    const source = readFileSync(path.join(src, f), 'utf8');
    const out = read(f.replace(/\.ts$/, '.js'));
    if (startsClient(source)) assert.ok(startsClient(out), `${f} lost "use client"`);
  }
  const hooks = /\buse(State|Effect|LayoutEffect|Ref|Memo|Callback|Context|Id|SyncExternalStore|Value|Messages|Latest|ValueControl|MenuPlace|KeyUnderPointer|ShellState)\s*\(/;
  for (const f of built.filter((x) => x.startsWith('react/') && x.endsWith('.js'))) {
    const out = read(f);
    if (hooks.test(out)) assert.ok(startsClient(out), `dist/${f} uses a hook and does not start with "use client"`);
  }
});

test('the time model imports nothing from React and nothing outside itself', () => {
  for (const f of built.filter((x) => x.startsWith('time/') && x.endsWith('.js'))) {
    const out = read(f);
    for (const m of out.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1] ?? '';
      assert.ok(spec.startsWith('./'), `dist/${f} imports ${spec}`);
    }
    assert.ok(!/\breact\b/.test(out.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), `dist/${f} names react`);
  }
});

test('every relative import in dist/ ends in .js and resolves; every CSS @import resolves', () => {
  for (const f of built.filter((x) => x.endsWith('.js') || x.endsWith('.d.ts'))) {
    for (const m of read(f).matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const spec = m[1] ?? '';
      assert.ok(!spec.endsWith('.ts'), `dist/${f} imports ${spec}`);
      assert.ok(existsSync(path.resolve(path.dirname(path.join(dist, f)), spec)), `dist/${f}: ${spec} is not there`);
    }
  }
  for (const f of built.filter((x) => x.endsWith('.css')))
    for (const m of read(f).matchAll(/@import\s+"([^"]+)"/g))
      assert.ok(existsSync(path.resolve(path.dirname(path.join(dist, f)), m[1] ?? '')), `dist/${f}: ${m[1]}`);
});

test('every address in package.json’s exports is there; react and react-dom are optional peers; no dependency', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const [address, target] of Object.entries(pkg.exports)) {
    const targets = typeof target === 'string' ? [target] : Object.values(/** @type {Record<string, string>} */ (target));
    for (const t of targets) {
      if (t.includes('*')) continue;
      assert.ok(existsSync(path.join(root, t)), `${address}: ${t}`);
    }
  }
  assert.ok(existsSync(path.join(root, 'dist/styles/components/value.css')), './styles/*.css reaches a component’s sheet');
  assert.deepEqual(pkg.files, ['dist']);
  assert.deepEqual(pkg.sideEffects, ['**/*.css']);
  assert.equal(pkg.dependencies, undefined, 'zero runtime dependencies');
  assert.deepEqual(pkg.peerDependenciesMeta, { react: { optional: true }, 'react-dom': { optional: true } });
  assert.equal(pkg.private, true, 'not published to a registry yet');
});

test('the packed tarball holds dist/ and the package’s own papers only', () => {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const [packed] = JSON.parse(out);
  const files = packed.files.map((/** @type {{ path: string }} */ f) => f.path);
  for (const f of files) assert.ok(f.startsWith('dist/') || /^(package\.json|README\.md|LICENSE|CHANGELOG\.md)$/.test(f), f);
  assert.ok(files.includes('dist/react/value.js'));
  for (const part of ['sheet', 'safe-area', 'panel', 'section', 'dial', 'density']) assert.ok(files.includes(`dist/react/${part}.js`), part);
  for (const sheet of ['sheet', 'panel', 'dial']) assert.ok(files.includes(`dist/styles/components/${sheet}.css`), sheet);
  assert.ok(files.includes('dist/styles/index.css'));
  assert.ok(files.includes('dist/icons/index.js') && files.includes('dist/icons/paths.js'));
});

test('from dist, the icons render on a server, and their data and markup import no React', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const icons = await import(pathToFileURL(path.join(dist, 'icons/index.js')).href);
  assert.equal(icons.ICON_NAMES.length, 154);
  const html = renderToString(h('div', null, h(icons.MarkerIcon, { label: 'Marker' }), h(icons.ShapeGlyph, { id: 'star' })));
  assert.match(html, /<svg class="pu-icon" viewBox="0 0 16 16"[^>]*data-pu-icon="marker" role="img" aria-label="Marker">/);
  assert.match(html, /<svg class="pu-icon pu-shape" viewBox="0 0 24 24"/);
  for (const f of ['icons/paths.js', 'icons/markup.js', 'icons/shapes.js']) assert.ok(!/from\s*['"]react/.test(read(f)), `dist/${f} imports React`);
  const { iconMarkup } = await import(pathToFileURL(path.join(dist, 'icons/markup.js')).href);
  const { ICON_PATHS } = await import(pathToFileURL(path.join(dist, 'icons/paths.js')).href);
  assert.ok(iconMarkup(ICON_PATHS.plus).startsWith('<svg class="pu-icon"'));
});

test('one icon from the built package, bundled and minified, is under 480 bytes gzip (the aim is 400)', async () => {
  // React is the app's own, so it stays out of the count. Measured when written: 456 bytes (esbuild 0.28.2). What one icon carries is
  // the svg's fixed attributes (the 16 grid, the line, its caps and joins), the size and label handling, and its path.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const entry = `import { PlusIcon } from ${JSON.stringify(path.join(dist, 'icons/index.js'))}; export default PlusIcon;`;
  const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
  const code = out.outputFiles[0]?.contents ?? new Uint8Array();
  const bytes = gzipSync(code, { level: 9 }).length;
  assert.ok(bytes < 480, `${bytes} bytes gzip`);
  const text = new TextDecoder().decode(code);
  assert.ok(text.includes('M7.75 3.25V12.25M3.25 7.75H12.25') && !text.includes('M4.75 2.75H10.75V8.75'), 'the one icon, and no other');
});

test('from dist, the time model runs with no React, and the parts render on a server', async () => {
  const time = await import(pathToFileURL(path.join(dist, 'time/index.js')).href);
  const track = { id: 'x', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 10, ease: 'linear' }] };
  assert.equal(time.valueAt(track, 0.5), 5);
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  assert.equal(typeof react.useValue, 'function');
  const html = renderToString(
    h('div', null,
      h(draft.ValueRow, { label: 'Glow', look: 'track', value: 0.64, min: 0, max: 2, step: 0.01, resetValue: 0, unit: 's', keyed: 'some', onKey() {}, onCommit() {} }),
      h(draft.Value, { label: 'Width', prefix: 'W', value: 1080, step: 1, resetValue: 1080, onCommit() {} }),
      h(draft.Keyframe, { state: 'here', label: 'Glow' }),
    ),
  );
  assert.match(html, /role="slider"[^>]*aria-valuetext="0.64 seconds"/);
  assert.match(html, /role="spinbutton"/);
  assert.match(html, /aria-label="Delete the keyframe: Glow"/);
  // The shell and the Dial, from the react entry: a panel with a section, a safe area, a sheet (only its place until
  // the browser takes over) and a dial.
  const shell = renderToString(
    h('div', null,
      h(react.Panel, { id: 'inspector', title: 'Light' },
        h(react.Section, { title: 'Glow', hint: '0.64 s', storageKey: 'glow' }, h('p', null, 'rows'))),
      h(react.SafeArea, { edges: ['bottom'] }, 'bar'),
      h(react.Sheet, { defaultDetent: 'half', title: 'Size' }, 'x'),
      h(react.Dial, { label: 'Glow', unit: 's', defaultValue: 0.64, min: 0, max: 2, step: 0.01, resetValue: 0, onCommit() {} }),
    ),
  );
  assert.match(shell, /<section[^>]*aria-labelledby="[^"]+"[^>]*class="pu-panel"|<section[^>]*class="pu-panel"[^>]*aria-labelledby/);
  assert.match(shell, /aria-expanded="true"/);
  assert.match(shell, /class="pu-safe-area" data-pu-safe="bottom"/);
  assert.match(shell, /<span hidden="" data-pu-sheet-home=""><\/span>/);
  assert.match(shell, /class="pu-dial__ruler" role="slider"[^>]*aria-valuetext="0.64 seconds"/);
});

test('from dist, the easing parts render on a server: a glyph, a row, the library, the pad and the curve editor', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  for (const name of ['EaseGlyph', 'EaseRow', 'EaseLibrary', 'BezierPad', 'CurveEditor']) assert.equal(typeof react[name], 'function', name);
  const tracks = [{ id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'out' }] }];
  const html = renderToString(
    h('div', null,
      h(react.EaseGlyph, { ease: 'spring(0.6, 0.3)', label: 'Spring' }),
      h(react.EaseRow, { ease: 'cubic-bezier(0.16, 1, 0.3, 1)', onCommit() {} }),
      h(react.EaseLibrary, { onPick() {} }),
      h(react.BezierPad, { ease: 'in-out', onCommit() {} }),
      h(react.CurveEditor, { tracks, length: 2, fps: 24, onCommit() {} }),
    ),
  );
  assert.match(html, /class="pu-easeglyph" data-kind="spring"[^>]*role="img" aria-label="Spring"/);
  assert.match(html, /aria-label="Easing: Out, expo"/);
  // The library's 58 options, the editor's docked library's 58, and the editor's one value.
  assert.equal((html.match(/role="option"/g) ?? []).length, 58 + 58 + 1);
  assert.match(html, /role="slider"[^>]*aria-label="Handle leaving the keyframe before"/);
  assert.match(html, /class="pu-curves" role="group" aria-label="Curves"/);
});

test('from dist, the timeline renders on a server: its grid, its keys, the ruler’s slider and the transport', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const rows = [
    { kind: 'bar', id: 'title', name: 'Title', hue: 1, from: 0, to: 2 },
    { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 1, ease: 'out' }] },
  ];
  const html = renderToString(
    h(draft.Timeline, { length: 2, fps: 24, time: 0, onTime() {}, rows, onKeysCommit() {} },
      h(draft.Timeline.Ruler),
      h(draft.Timeline.Playhead),
      h(draft.Timeline.Transport, { playing: false, onPlay() {} }),
    ),
  );
  assert.match(html, /role="treegrid"[^>]*aria-label="Timeline"/);
  assert.match(html, /aria-roledescription="keyframe"/);
  assert.match(html, /role="slider"[^>]*aria-label="Time at the playhead"/);
  assert.match(html, /role="toolbar"[^>]*aria-label="Transport"/);
  assert.equal(typeof draft.timelineLines, 'function');
  assert.equal(typeof draft.FoldStrip, 'function');
  assert.equal(typeof draft.KeyPopover, 'function');
});
