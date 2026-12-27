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
import { gateHover } from '../styles/hover.mjs';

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

const isSource = (/** @type {string} */ f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.includes('.test.') && !f.includes('.test-helper.') && !/(?:^|[./])spec\.ts$/.test(f);
const sources = walk(src).filter(isSource);
const built = existsSync(dist) ? walk(dist) : [];
const read = (/** @type {string} */ f) => readFileSync(path.join(dist, f), 'utf8');
const startsClient = (/** @type {string} */ text) => /^(['"])use client\1;?/.test(text);

// What the page's theme weighs in a part that draws in its colours (src/react/page-theme.ts): 980 to 1210 bytes gzip, and once
// for a page however many parts stand on it. The ceilings further down were measured without it, so it is counted beside them.
const THEME = 1270;
const within = (/** @type {number} */ bytes, /** @type {number} */ ceiling, /** @type {{ outputFiles: { text: string }[] }} */ out) =>
  bytes < ceiling + (out.outputFiles[0]?.text.includes('data-pu-theme') ? THEME : 0);

test('dist/ is built: one .js and one .d.ts per source file, no test, no spec, and every stylesheet', () => {
  assert.ok(built.length > 0, 'dist/ is missing: run npm run build');
  const js = built.filter((f) => f.endsWith('.js')).sort();
  assert.deepEqual(js, sources.map((f) => f.replace(/\.ts$/, '.js')).sort());
  for (const f of js) assert.ok(built.includes(f.replace(/\.js$/, '.d.ts')), `${f} has no .d.ts`);
  assert.ok(!built.some((f) => /\.test\.|test-helper/.test(f)), 'no test is built');
  const css = walk(src).filter((f) => f.endsWith('.css'));
  assert.deepEqual(built.filter((f) => f.endsWith('.css')), css);
});

// The first sheet a page loads settles the order of its layers, and an application may load any of these first: from a script
// that runs before its own stylesheet, POP UI alone was enough to let Tailwind's reset take a button's ground away.
test('every stylesheet begins with the order of the layers, and is the source’s after it, its hovers held to a pointer that hovers', () => {
  const order = '@layer reset, theme, base, pop-ui.reset, pop-ui.tokens, pop-ui.base, pop-ui.components;\n';
  for (const f of built.filter((one) => one.endsWith('.css'))) assert.equal(read(f), (f === 'styles/index.css' ? '' : order) + gateHover(readFileSync(path.join(src, f), 'utf8')), f);
  const [first, second] = read('styles/index.css').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((line) => line.trim());
  assert.deepEqual([first, second], ['@layer reset, theme, base, pop-ui;', '@layer pop-ui.reset, pop-ui.tokens, pop-ui.base, pop-ui.components;']);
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

test('the command is there, is run by Node, and says its name, its number and its rules', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.bin, { 'pop-ui': './dist/cli.js' });
  assert.ok(read('cli.js').startsWith('#!/usr/bin/env node\n'));
  const say = (/** @type {string[]} */ ...words) => execFileSync(process.execPath, [path.join(dist, 'cli.js'), ...words], { encoding: 'utf8' });
  assert.equal(say('--version'), `${pkg.version}\n`);
  assert.match(say('audit', '--help'), /^pop-ui audit <address>…\n[\s\S]*\n {2}keyboard {3}Tab goes through the whole page/);
  // What is read in the page is written out from these very files, so it may hold nothing that TypeScript puts beside a file.
  for (const f of built.filter((one) => one.startsWith('audit/') && one.endsWith('.js'))) assert.ok(!/\b__\w+\(/.test(read(f)), `dist/${f} asks for a helper`);
});

test('the packed tarball holds dist/ and the package’s own papers only', () => {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const [packed] = JSON.parse(out);
  const files = packed.files.map((/** @type {{ path: string }} */ f) => f.path);
  for (const f of files) assert.ok(f.startsWith('dist/') || /^(package\.json|README\.md|LICENSE|CHANGELOG\.md)$/.test(f), f);
  assert.ok(files.includes('dist/react/value.js'));
  for (const part of ['sheet', 'safe-area', 'panel', 'section', 'dial', 'density']) assert.ok(files.includes(`dist/react/${part}.js`), part);
  for (const sheet of ['sheet', 'panel', 'dial']) assert.ok(files.includes(`dist/styles/components/${sheet}.css`), sheet);
  assert.ok(files.includes('dist/styles/index.css') && files.includes('dist/cli.js') && files.includes('dist/audit/audit.js'));
  assert.ok(files.includes('dist/icons/index.js') && files.includes('dist/icons/paths.js'));
  for (const f of ['lights/index', 'lights/field']) assert.ok(files.includes(`dist/${f}.js`) && files.includes(`dist/${f}.d.ts`), f);
  for (const f of ['frame', 'frame-view', 'handle', 'lights', 'lights-edit', 'lights-live', 'picture-messages', 'plain-lights']) assert.ok(files.includes(`dist/react/${f}.js`) && files.includes(`dist/react/${f}.d.ts`), f);
  for (const f of ['frame', 'handle', 'lights']) assert.ok(files.includes(`dist/styles/components/${f}.css`), f);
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
  // A menu and a popover under a touch scope set on a wrapper render on a server as they do anywhere (their triggers,
  // closed): the browser's first render, which reads no scope either, hydrates the same markup.
  const opening = (/** @type {string} */ density) =>
    renderToString(
      h('div', { 'data-density': density },
        h(react.Menu, { label: 'Glow', items: [{ id: 'reset', label: 'Reset' }], trigger: h('button', { type: 'button' }, 'More') }),
        h(react.Popover, { label: 'Key', trigger: h('button', { type: 'button' }, 'Key') }, h('button', { type: 'button' }, 'OK')),
      ),
    );
  const underTouch = opening('touch');
  assert.match(underTouch, /aria-haspopup="menu" aria-expanded="false"/);
  assert.equal(underTouch.replace('data-density="touch"', 'data-density="compact"'), opening('compact'));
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

test('from dist, the picture’s parts render on a server: a frame with a handle, Lights, and PlainLights’ empty canvas', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  for (const name of ['Frame', 'Handle', 'Lights', 'PlainLights', 'useFrame', 'drawLights', 'fieldAt', 'lightsToFrame', 'frameToLights']) assert.equal(typeof react[name], 'function', name);
  // The react entry's geometry is the lights entry's own, never through a client module.
  assert.match(read('react/index.js'), /export \{ drawLights, fieldAt, frameToLights, lightsToFrame \} from '\.\.\/lights\/field\.js';/);
  const frame = renderToString(h(react.Frame, { title: 'Glow' }, h(react.Handle, { kind: 'point', x: 0.62, y: 0.4, label: 'Glow', value: 'across 0.62, down 0.40', onInput() {}, onCommit() {} })));
  assert.match(frame, /<section class="pu-frame" role="group" aria-labelledby="[^"]+"/);
  assert.match(frame, /role="slider" aria-roledescription="handle" aria-label="Glow, across 0.62, down 0.40"/);
  const value = {
    zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'sequence',
    sequence: [[0, '#000000'], [1, '#ffffff']],
    lights: [{ id: 'a', x: 0.6, y: 0.4, rx: 0.3, ry: 0.2, angle: 0, strength: 0.8 }],
  };
  const lights = renderToString(h(react.Lights, { value, onInput() {}, onCommit() {} }));
  assert.match(lights, /class="pu-lights" role="group" aria-label="Lights" data-reading="sequence"/);
  assert.match(lights, /<canvas class="pu-plain-lights" role="img" aria-label="Combined gradient of 1 light, through a sequence" width="0" height="0"><\/canvas>/);
  assert.match(lights, /role="grid" aria-label="Lights" aria-multiselectable="true"/);
  // The geometry is the same in Node as in a page.
  const back = react.frameToLights(value, 16 / 9, react.lightsToFrame(value, 16 / 9, { x: 0.3, y: 0.7 }));
  assert.ok(Math.abs(back.x - 0.3) < 1e-9 && Math.abs(back.y - 0.7) < 1e-9);
  assert.ok(Math.abs(react.fieldAt(value, 16 / 9, react.lightsToFrame(value, 16 / 9, { x: 0.6, y: 0.4 })) - 0.8) < 1e-12);
});

test('the lights entry is the geometry and the drawing alone: no directive, no React, every import its own, and it draws in Node', async () => {
  for (const f of built.filter((x) => x.startsWith('lights/') && x.endsWith('.js'))) {
    const out = read(f);
    assert.ok(!startsClient(out), `dist/${f} is a client module`);
    for (const m of out.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) assert.ok(/^\.\.?\//.test(m[1] ?? '') && !/react/.test(m[1] ?? ''), `dist/${f} imports ${m[1]}`);
  }
  for (const f of ['lights/field.js', 'time/colour.js']) assert.ok(!/\breact\b/.test(read(f).replace(/\/\/.*$/gm, '')), `dist/${f} names react`);
  const lights = await import(pathToFileURL(path.join(dist, 'lights/index.js')).href);
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.exports['./lights'], { types: './dist/lights/index.d.ts', default: './dist/lights/index.js' });
  const value = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'sequence', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.8, y: 0.5, rx: 0.3, ry: 0.2, angle: 0, strength: 1 }] };
  /** @type {Uint8ClampedArray[]} */
  const put = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      createImageData: (/** @type {number} */ w, /** @type {number} */ h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (/** @type {{ data: Uint8ClampedArray }} */ image) => void put.push(image.data),
    }),
  };
  lights.drawLights(canvas, value, { cells: 32, ratio: 16 / 9 });
  const pixels = put[0] ?? new Uint8ClampedArray(0);
  assert.deepEqual([canvas.width, canvas.height, pixels.length], [32, 18, 32 * 18 * 4]);
  const out = new Uint8ClampedArray(32 * 18 * 4);
  lights.paintLights(value, 16 / 9, 32, 18, out);
  assert.deepEqual([...out.slice(0, 16)], [...pixels.slice(0, 16)]);
  const middle = lights.lightsToFrame(value, 16 / 9, { x: 0.8, y: 0.5 });
  assert.equal(lights.fieldAt(value, 16 / 9, middle), 1);
});

test('the picture’s parts from the built package, bundled and minified (React outside): within their budgets', async () => {
  // Measured when written (esbuild 0.28.2), in bytes gzip: PlainLights 7374 and drawLights alone 5414 (each with CSS's
  // 148 colour names as a table of numbers and the readers of the colour forms, about 2.6 kB), Frame 14725, Handle
  // 14838, Lights 58665 (with the rows it is built of, which bring the Dial and the Sheet under a finger, the menu, the
  // tooltip and the drag), a bare Button 5780 (it carries none of the picture's words). The budgets leave about a
  // tenth of room.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const budgets = {
    PlainLights: 8100,
    drawLights: 6000,
    // Opens a menu, so it carries the sheet forms of Menu and Popover: 24144 measured with them (14778 before). With a
    // sheet fitted to its lines as it opens, and layers that tell the toasts of themselves: 26910, 26597 before. Its keys
    // ask the one matcher, which carries the names of the keys and reads any keyboard: 28392 measured.
    Frame: 33450,
    // Opens a menu, so it carries the sheet forms: 22710 measured with them (14838 before). Then the hold of a late
    // store's commits (HoldCommits, commit-hold.ts), one commit or one cancel a gesture, and a cancel's value decided
    // as its gesture begins: 24765 measured. What it carries has grown since, to 26558; the keys (their names in Button, and
    // which of them a layer lets through) make it 27220. With the loupe over a finger (0.9 kB): 31043.
    Handle: 32450,
    // Its rows already brought the Sheet and the menu; the sheet forms of Menu and Popover added to them, and then the
    // pinch kept from its start, Esc on a held arrow and the late commit of an ended gesture: 64407 measured (61584
    // with the sheet forms alone, 59473 before them). About a tenth of room. Then the hold of a late store's commits, one
    // commit or one cancel a gesture, a cancel's value decided as its gesture begins, and the ends of a run of keys: 66331 measured.
    // What its numbers hold is kept by a press elsewhere (typing.ts, 1.0 kB for a part with a typed field, 0.2 for one with
    // none) and a refusal carries nothing on: 71393 measured, 70154 before.
    // With the values that several things hold (`held`) in a ValueRow: 78989. With the words of a find marked in its name: 80184.
    Lights: 82000,
    // Its tooltip clears the whole of a bar it stands in, and a press on what stands over every layer (a toast) is outside
    // none: 6486 measured, 6369 before. Each press that its keys name is told to a screen reader by itself, from the
    // matcher's own names: 7044 measured. A ref let go of as it asks to be: 7573.
    Button: 8750,
  };
  for (const [name, budget] of Object.entries(budgets)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'react/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, budget, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the editor’s frame as a server component imports it: every part a named export of the React entry, the dotted ones too', async () => {
  // A server component that imports a "use client" module gets a reference for each named export and nothing more:
  // a part hung on a component as a property (PanelGroup.Fill) is undefined there. So every part of the frame is
  // reachable by its own name, and every dotted part of its modules is also a named export.
  const parts = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  for (const name of ['EditorShell', 'PanelGroup', 'PanelGroupFill', 'PanelGroupDock', 'Tabs', 'TabsPanel', 'ContextMenuProvider']) assert.equal(typeof parts[name], 'function', name);
  assert.ok(parts.PanelGroup.Fill === parts.PanelGroupFill && parts.PanelGroup.Dock === parts.PanelGroupDock && parts.Tabs.Panel === parts.TabsPanel, 'the dotted names stay as aliases');
  const named = new Set(Object.keys(parts));
  for (const file of ['editor-shell.js', 'panel-group.js', 'tabs.js', 'context-menu.js']) {
    const text = read(`react/${file}`);
    assert.ok(startsClient(text), `dist/react/${file} is a client module`);
    const dotted = [...text.matchAll(/^[A-Z]\w*\.[A-Z]\w* = (\w+);/gm)].map((m) => m[1]);
    for (const m of text.matchAll(/Object\.assign\([A-Z]\w*, \{([^}]*)\}\)/g)) for (const p of (m[1] ?? '').matchAll(/[A-Z]\w*: (\w+)/g)) dotted.push(p[1]);
    for (const value of dotted) assert.ok(named.has(value ?? ''), `dist/react/${file}: ${value} is a dotted part with no export of its own`);
  }
});

test('from dist, the editor’s frame renders on a server: the shell with its group, edges and rails, tabs, the bar, a menu provider', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  for (const name of ['EditorShell', 'PanelGroup', 'Tabs', 'TopBar', 'ContextMenuProvider', 'defineMenus', 'useOwnMenu', 'useContextMenu', 'useEditorShell']) assert.equal(typeof draft[name], 'function', name);
  const registry = draft.defineMenus({ commands: { keys: { label: 'Keys', run() {} } }, menus: { window: ['keys'] }, window: 'window' });
  const html = renderToString(
    h(draft.ContextMenuProvider, { registry },
      h(draft.EditorShell, {
        bar: h(draft.TopBar, { title: 'Spring launch', place: 'Harbour', menu: [{ id: 'all', label: 'All projects' }], add: { onAdd() {} } }),
        start: h(react.Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 } }, 'rows'),
        end: h(react.Panel, { id: 'inspector', label: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264 },
          head: h(draft.Tabs, { id: 'views', label: 'Views', value: 'a', onSelect() {}, tabs: [{ id: 'a', label: 'Design' }, { id: 'b', label: 'Motion', count: 2 }] }) }, 'values'),
      }, h('div', null, 'picture')),
    ),
  );
  assert.match(html, /class="pu-shell" role="region" aria-label="Editor" data-form="desk"/);
  assert.match(html, /role="separator"[^>]*aria-label="Width of the layers"[^>]*aria-controls="layers"[^>]*aria-valuenow="240"/);
  assert.match(html, /role="tablist" aria-label="Views"/);
  assert.match(html, /role="tab"[^>]*aria-selected="true"/);
  assert.match(html, /class="pu-topbar" role="region" aria-label="Bar" data-shed="0"/);
  assert.match(html, /aria-label="Picture"/);
});

test('the parts that open a menu or a popover, bundled and minified (React outside): within their ceilings', async () => {
  // Under the touch scope a menu is a sheet of lines and a popover a sheet. Those forms are imported with Menu and
  // Popover, never fetched later: a menu opens at once and always, with no wait on the network. Measured (esbuild
  // 0.28.2, bytes gzip, through the React entry as one file); the ceilings leave about a tenth of room.
  // What opens a menu, a list or a popover is seen to go (leaving.ts): 610 to 850 bytes in each part here and below that has
  // one; and one Esc for a tile and its popover, with a tooltip that stays gone: 80 to 250 in each that has a tooltip. The
  // ceilings that this went over are a hundredth over what was measured then.
  // What is seen of it as it goes runs nothing (an empty box for a frame or a player, a still for a film): some 600 bytes more in
  // each; and a name cut where its script lets it be: some 500 to 650 where a name is cut (the inspector, the layers, the beats).
  // Its canvases and images drawn or shown anew, the page's own left where they are: some 130 bytes more in each.
  // A button that is pressed has the keyboard in Safari too, and a name is cut at its own letters: 20 to 100 bytes in each,
  // here and below, and 160 to 370 in the colours, the library, the list of chats and a layer's row. The ceilings that were
  // within a hundredth of it are three hundredths and a half over what was measured then: Menu 24522, Popover 30700,
  // IconButton 28571, Section 29056, Keyframe 28111, Value 37739, LayerRow 34048, InspectorRail 34896, LibraryBrowser 64106,
  // Select 24520, Checkbox 9369, Chips 31237, ColourValue 71628, Confirm 35219, Toaster 37547, JobRows 33839,
  // Suggestions 32556, AnswererChip 33650, Chat 49489, ChatList 40794 and CommandPalette 54890.
  // A menu's sheet headed by the name of its thing, and a library that keeps its window on a tablet: 40 to 160 bytes in all that
  // carry a menu or a sheet. Measured then, and with the same room: Frame 32282, Handle 31317, Panel 29689, Inspector 49766,
  // Tiles 10530, BeforeAfter 5587, TextField 40103, Textarea 33112, Angle 47624, Pair 49355, ValueRange 46561, Swatch 30970,
  // ColourPicker 65749, PictureField 34498, FontPicker 47744, Stops 85993, Dialog 33344, SpringPad 63123, StaggerPad 81662,
  // KeysSheet 45439, Steps 12009, ChoiceTurn 39709, Talk 52264, StepsCard 12786, ChatButton 9592, SelectionBox 42919 and
  // TransitionLane 92063.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Carries the sheet forms (its own phone form) and the Sheet they are drawn in: 18682 measured (8499 before). What is
    // typed elsewhere is kept as its sheet is dragged: 20649 measured, 20470 before. The sheet is fitted to its lines as it
      // opens, and its layer tells the toasts of itself: 21092 measured, 20782 before. What it carries has
      // grown since, and what drags it can tell of a press that came to nothing: 22259 measured. A line may say what it does
      // on a second line of its own, at the desk and in the sheet: 22600 measured. (So does every part here that has a menu: 200 to 430
      // bytes each.)
    Menu: 25400,
    // Carries the sheet forms and the Sheet: 22492 measured (12500 before). Its sheet forms carry the value rows and
    // the panel, which join the menu registry: 24807 measured with that. What it carries has grown since, to 27254; and
    // what a scroll is to whatever stands beside something (float.ts), here and in all that has a menu or a tooltip:
    // 27776. With the keyboard kept in a modal one as something beside it is pressed: 28107, 27810 before.
    // With one answer to a finger held still, and keys that end at a button: 28934.
    Popover: 31800,
    // Opens a menu, so it carries the sheet forms: 20831 measured (10822 before). It joins the menu registry too:
    // 22964 measured with that, so the ceiling is a tenth over. What it carries has grown since, to 24745; the keys make
    // it 25408.
    IconButton: 29600,
    // Opens a menu, so it carries the sheet forms: 21113 measured (11782 before). It joins the menu registry too:
    // 23227 measured with that, so the ceiling is a tenth over. What it carries has grown since, to 25352; the keys make
    // it 25989.
    Section: 30100,
    // Opens a menu, so it carries the sheet forms; it already had the Sheet: 21016 measured (19076 before). It joins
    // the menu registry too: 23190 measured with the lift's one guard and the registry both in, so the ceiling is a
    // tenth over that, whichever of the two lands first. With a sheet fitted to its lines, and layers that tell the toasts
    // of themselves: 25583, 25282 before. With what a scroll is to a menu: 26783, 26271 before.
    // With one answer to a finger held still, and keys that end at a button: 27627.
    // With its body's overflow told by its size and what stands in it, and no longer read at each drawing: 29530.
    Panel: 30750,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'react/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the parts that grew with the sheet forms and had no ceiling, bundled and minified (React outside): within their ceilings', async () => {
  // Measured (esbuild 0.28.2, bytes gzip, each through its entry as one file); each ceiling about a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    'draft/index.js': {
      // Its menu by a right click or a hold, so it carries Menu with its sheet of lines and the Sheet: 21484 measured.
      // It joins the menu registry too, and what it carries has grown since: 23605 measured, so the ceiling is a tenth
      // over. With a menu's second line: 25908, and some 4 per cent of room, as EaseLibrary's.
      Keyframe: 29100,
      // Its menu with the sheet of lines, and its typed field's sums: 27067 measured. It joins the menu registry too,
      // and holds a late store's commits: 29840 measured with both. What it carries has grown since, to 32796 (a press
      // that keeps what is being typed, a sheet fitted to its lines, layers that tell the toasts of themselves); a number
      // set for several at once, and a reset with nothing to go back to, make it 32935; and the one matcher
      // of keys 34398.
      Value: 39100,
    },
    // Its menus, its sheet of tiles under a finger and the Dial in a sheet: 34983 measured; 38487 once a press kept what
    // is being typed (typing.ts). A hold beside its easings, which has no menu there, is left to what is round it: 38553.
    // A sheet fitted to its lines, and layers that tell the toasts of themselves: 38846. With the keys' names (Button):
    // 39438. With what a scroll is to a menu and a tooltip: 40170, 39634 before; with what a modal popover does at a press
    // beside it: 40520, 40211 before. A drag tells of a press that came to nothing: 40666. A press that keeps what its Dial
    // goes on with: 40711; with the second line of a menu's line, 40871. A ceiling is there to catch a part that comes in by mistake, not a mend of a hundred bytes. Held
    // close over the measure, this one stopped every second join of two changes for a few dozen; so it has some 4 per cent
    // of room now, and so have Layers, ColourPicker, ColourValue and Confirm. With closing by motion, and the easings an application allows: 43471.
    'react/index.js': { EaseLibrary: 45200 },
  };
  for (const [file, parts] of Object.entries(ceilings)) {
    for (const [name, ceiling] of Object.entries(parts)) {
      const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, file))}; export default ${name};`;
      const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
      const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
      assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
    }
  }
});

test('from dist, the layers render on a server: the tree with its counted rows, and the rail', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  for (const name of ['Layers', 'LayerRow', 'LayersRail']) assert.equal(typeof draft[name], 'function', name);
  assert.equal(typeof react.useVirtualRows, 'function');
  const kinds = { text: { name: 'Text', icon: h('svg'), hue: 1 }, group: { name: 'Group', icon: h('svg'), hue: 'group' } };
  const nodes = [{ id: 'a', kind: 'text', name: 'Title' }, { id: 'g', kind: 'group', name: 'Small', children: [{ id: 'b', kind: 'text', name: 'Price is' }] }];
  const html = renderToString(h('div', null, h(draft.Layers, { nodes, kinds, selected: ['b'], onSelect() {} }), h(draft.LayersRail, { nodes, kinds, selected: [], onSelect() {}, onOpen() {} })));
  assert.match(html, /role="tree" class="pu-layers__tree" aria-label="Layers" aria-multiselectable="true"/);
  assert.match(html, /role="treeitem"[^>]*aria-level="2" aria-setsize="1" aria-posinset="1" aria-selected="true"[^>]*aria-label="Price is, text layer"/);
  assert.match(html, /role="region" aria-label="Layers, folded"/);
  assert.match(html, /role="listbox"/);
});

test('the layers and the hook under them, bundled and minified (React outside): within their ceilings', async () => {
  // Measured (esbuild 0.28.2, bytes gzip, each through its entry as one file); each ceiling about a tenth over. The
  // parts open a menu (with its sheet of lines under a finger) and a tooltip, as IconButton does (23212 measured with
  // them); a row joins the menu registry and holds a long press.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // The window of a long list: 1705 measured. With one reading after a drawing, which goes no further than twenty of them,
    // and a size that is drawn in its own frame: 1968.
    'react/index.js': { useVirtualRows: 2150 },
    // A row: 25501 measured. The tree, with the row, the hook, its find, its path and its drag: 34883. The rail: 29199.
    // The tree again, with the rule by which a press keeps a name being typed (typing.ts): 38535 measured, 37387 before
    // it; with a sheet fitted to its lines, and layers that tell the toasts of themselves: 38885, 38584 before, and a row
    // 28108, 27789 before; and 40789 with the one matcher of keys. The row
    // again, with the names of its tooltips' keys and with what the field of its name leaves to the application
    // (text-keys.ts): 29160. All three with what a scroll is to a menu and a tooltip: 29829, 41488 and 32267; 29330, 40960
    // and 31803 before. The tree with a tooltip round each of its buttons at all times, quiet without words: 41798, 41684
    // before.
    // With a name that gives way to one given meanwhile, and ⇥ out of it: 41959 for the tree.
    // and 31803 before. The tree with ↵ and Space held by each button that they press: 41873, 41683 before.
    // With a name that gives way to one given meanwhile, and ⇥ out of it: 41959 for the tree.
    // and 31803 before. With the second line of a menu's line: 30081, 41760 and 32624.
    // The tree with keys that delete only by themselves and never what a find leaves out: 41818, 41683 before.
    // and 31803 before. With a name that gives way to one given meanwhile, and ⇥ out of it: 41959 for the tree.
    // With one answer to a finger held still, and keys that end at a button: 33472 for the rail.
    // The tree is 41737 now; its room is for a few mends in what it carries, as EaseLibrary's is.
    // With several rows chosen by a finger, and the bar for them (1.0 kB): 46215.
    // With layers that tell of one that turns modal or comes to stay, and words of a find that share letters: 33600 for a row.
    // With rows that come to their place after a drop: 46897 for the tree, 35597 for the rail.
    // With the page read once after a drawing (after-drawing.ts), and the row under the pointer said when rows stand:
    // 47603 for the tree, 35956 for the rail.
    // With rows kept, each drawn again for what is its own: 48547 for the tree.
    // With rows that are seen to go and to come: 50249 for the tree, 37952 for the rail.
    'draft/index.js': { LayerRow: 35200, Layers: 53350, LayersRail: 39400 },
  };
  for (const [file, parts] of Object.entries(ceilings)) {
    for (const [name, ceiling] of Object.entries(parts)) {
      const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, file))}; export default ${name};`;
      const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
      const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
      assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
    }
  }
});

test('the inspector, a skeleton, a spinner and a key hint, from dist: rendered on a server, each part a named export, within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const react = await import(pathToFileURL(path.join(dist, 'react/index.js')).href);
  // A server component reaches a client component's parts only by their own names.
  assert.ok(draft.Inspector.Rail === draft.InspectorRail && draft.Inspector.Found === draft.InspectorFound && draft.Skeleton.Rows === draft.SkeletonRows);
  const tabs = [{ id: 'design', label: 'Design' }, { id: 'motion', label: 'Motion', dot: 'key' }];
  const subject = { kind: 'one', name: 'Title', what: 'Text' };
  const html = renderToString(
    h('div', null,
      h(draft.Inspector, { subject, tabs, tab: 'design', onTab() {}, applies: (/** @type {string} */ t) => t === 'design' || 'Nothing moves', search: { query: '', onQuery() {} } }, h(react.Section, { title: 'Layer' }, 'rows')),
      h(draft.InspectorRail, { subject, tabs, renderTab: () => null, onOpen() {} }),
      h(draft.Skeleton.Rows, { count: 2, row: 'value' }),
      h(draft.Spinner, { label: 'Loading' }),
      h(draft.KeyHint, { keys: '⌥ ⌘ 1' }),
    ),
  );
  assert.match(html, /<section[^>]*data-subject="one"[^>]*class="pu-panel pu-inspector"/);
  assert.match(html, /role="tab"[^>]*aria-disabled="true" aria-description="Nothing moves"/);
  assert.match(html, /<div role="heading" aria-level="2"[^>]*aria-label="Title, Text"/);
  assert.match(html, /role="region" aria-label="Inspector, folded"/);
  assert.match(html, /role="status" aria-label="Loading"/);
  assert.match(html, /data-for="mac".*Option Command 1.*data-for="other".*Control Alt 1/);
  // The formatter and the names are plain functions and data: a server may call them.
  assert.ok(!startsClient(read('react/key-format.js')));
  assert.deepEqual(draft.formatKeys('⌥ ⌘ 1', 'windows'), ['Ctrl', 'Alt', '1']);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Over the parts it is built of (Panel, Tabs, TextField, Popover and the menus) it adds 4.1 kB: 41437 measured. They
    // have grown since, to 44485; with what a scroll is to a menu and a tooltip: 45018. With a menu that says where it is
    // (data-menu), for the audit and for a program: 49215. With a Panel that is told of its body's overflow: 49493. With one
    // that begins to watch in a frame of its own: 49957.
    Inspector: 51700,
      // The popover of its flyouts, the icon buttons and their tooltips: 29728 measured; 31844 since, and 32141 with what a
      // modal popover does at a press beside it. With the second line of a menu's line: 32626.
      InspectorRail: 36100,
    // 579, 215 and 2366 measured (a key hint carries the page's words, for the names a consumer replaces).
    Skeleton: 640,
    Spinner: 240,
    KeyHint: 2600,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('looks, from dist: they are read, checked and written with no page and no React; the parts render on a server; each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const { look } = draft.PLAIN_LOOKS[0];
  assert.deepEqual(draft.parseLook(JSON.stringify(look)), look);
  assert.ok(draft.readable(look, '#ffffff').passes);
  const html = renderToString(h(draft.Plate, { look, render: h('section') }, h(draft.Label, { look, iconFor: draft.iconByName, href: '/start' }, 'Get started')));
  assert.match(html, /^<section class="pu-plate" style="--pu-plate-fills:linear-gradient\(#17171a 0 0\)/);
  assert.match(html, /<a class="pu-plate pu-label"[^>]* href="\/start"/);
  const states = { rest: look, hover: { ink: '#ffe9a8' } };
  assert.deepEqual(draft.readLookStates(JSON.stringify(states)).states, states);
  assert.match(draft.lookStatesCss(states, '#ffffff', 'buy'), /\.buy:is\(button, a\):hover[^{]*\{\n {4}--pu-plate-ink: #ffe9a8;/);
  const byHand = renderToString(h('div', null, h(draft.LookTiles, { label: 'Look', items: draft.PLAIN_LOOKS, sample: 'Save', value: 'ink', onCommit() {} }), h(draft.LookEditor, { value: states, onCommit() {} })));
  assert.match(byHand, /class="pu-looktiles__look"/);
  assert.match(byHand, /class="pu-lookeditor__picture" role="img" aria-label="Look, at rest"/);
  assert.match(byHand, /class="pu-shadowlist"/);
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  // Reading a colour in every spelling and mixing in OKLab are most of the first five; the Tooltip of a reason is most of
  // what a Label has over a Plate. 3985, 3207, 6308, 5921, 12291, 7535 and 1034 measured, in this order.
  // Looks made by hand, the last five: 4601, 6493, 54794, 85983 and 107119 measured. LookTiles is StyleTiles and Label;
  // ShadowList is ListItem's list, the colour's picker, Pair and ValueRow (3.7 kB its own); LookEditor is that, Stops and
  // Label (3.2 kB its own). With the words of a find marked in a row's name, and a field's menu that pastes as the keys do:
  // 89079 and 111811. With items that are seen to go and to come: 91872 and 114693.
  const ceilings = { readLook: 4380, readable: 3530, lookCss: 6940, Plate: 6510, Label: 13500, iconByName: 8290, PLAIN_LOOKS: 1140, readLookStates: 5000, lookStatesCss: 7300, LookTiles: 56900, ShadowList: 95200, LookEditor: 118800 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('choosing by looking, from dist: the parts render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Tiles', 'StyleTiles', 'Card', 'LiveLimit', 'useLive', 'RestOptions', 'LibraryBrowser', 'BeforeAfter', 'useOverlay']) assert.equal(typeof draft[name], 'function', name);
  const html = renderToString(
    h(draft.LiveLimit, null,
      h(draft.Tiles, { label: 'Colour', value: 'a', onCommit() {}, items: [{ id: 'a', name: 'Item 1' }, { id: 'b', name: 'Item 2' }] }),
      h(draft.Card, { name: 'Item 1', facts: 'Box · 2 h', picture: (/** @type {{ live: boolean, near: boolean }} */ s) => h('i', { 'data-near': String(s.near) }) }),
      h(draft.RestOptions, { label: 'Others', options: [{ id: 'o', name: 'Item 1', why: 'Softer', picture: h('i') }], onKeep() {} }),
      h(draft.LibraryBrowser, { open: false, onOpenChange() {}, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind() {}, items: [], renderPicture: () => null, onAdd() {} }),
      h(draft.BeforeAfter, { label: 'Glow', before: h('i'), after: h('b'), defaultShare: 0.25 }),
    ),
  );
  assert.match(html, /role="radiogroup" aria-label="Colour"/);
  assert.match(html, /role="radio"[^>]*aria-checked="true"/);
  assert.match(html, /<article class="pu-card"/);
  assert.match(html, /data-near="false"/, 'nothing is near on a server');
  assert.match(html, /role="group" aria-label="Others"/);
  assert.match(html, /<span hidden="" data-pu-library-home=""><\/span>/, 'a closed browser is only its place');
  assert.match(html, /role="slider"[^>]*aria-valuetext="25% before"/);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over. Card,
  // RestOptions and LibraryBrowser open menus that join the registry and take their sheet form under a finger, so they
  // carry Menu with its sheet of lines and the Sheet, as IconButton does.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // A radio group and its tooltips, the steps of its keys and the hold of a late store's commits: 8697 measured
    // (6784 before the keys and the hold). With the keys' names, and what a scroll is to a tooltip: 9755, 9422 before.
    // With a rest that waits for the pointer to move by itself: 10193, and some 4 per cent of room.
    Tiles: 11300,
    // 46107 measured: Tiles, TextField, Chips and Button, which carry nearly all of it.
    StyleTiles: 50700,
    // The budget of live pictures alone: 522 measured. With what is held under an open layer: 625.
    LiveLimit: 690,
    // Its menu (the registry, Menu, the sheet of lines) and the ⋯ IconButton: 25725 measured. They have grown since, to
    // 28070; with what a scroll is to a menu and a tooltip: 28593.
    // With one answer to a finger held still, and keys that end at a button: 29691. With pictures that wait under an open
    // layer: 31368.
    Card: 32500,
    // Each option's menu, and the quiet buttons of its foot: 26475 measured; 29008 since. With that of the menus too, a
    // rest that is the pointer's own, a second press that is none, and a finger's words: 29989.
    // With one answer to a finger held still, and keys that end at a button: 31181. With pictures that wait under an open
    // layer: 32744.
    RestOptions: 33900,
    // The window, the Sheet and the Popover forms, the grid's window, each tile's menu: 34153 measured. With the line of
    // groups (Chips: its keys' steps, the hold, the row that scrolls), the place kept, the second press: 43755. With the
    // list of every group (Select), the filters and the views in one well (Segmented): 50817. With what it says and lets
    // go where nothing is there: 51436.
    // With things that are heard, a page of details with more in it, what cannot be added now, a kind's own controls: 54445;
    // with one's own things, renamed in their place by the rule a layer's name is kept by, and deleted: 56395. With a sheet
    // fitted to its lines and layers that tell the toasts of themselves, groups under headings and a place come back to:
    // 57330. With its keys told by the one matcher, what the field of a name leaves to the application (text-keys.ts) and
    // which keys a layer lets through: 59181. With a name that goes on where its tile is laid anew, a sound still to come as
    // another falls silent, and a place passed by left as it was: 60511. With ↵ and Space held by each
    // button that they press: 60990; its room is some 4 per cent over that.
    // another falls silent, and a place passed by left as it was: 60511; with the
    // second line of a menu's line, 60986. Some 4 per cent of room, as EaseLibrary's.
    LibraryBrowser: 66300,
    // Two pictures and the line between them: the drag, its keys and the words of choosing by looking: 5156 measured.
    BeforeAfter: 5800,
    // A place on the stack of floating parts, for an overlay of the application's own: 1711 measured. With the focus
    // given back as it closes, which is the code Menu and Popover give it back by: 2949. With the guard of a press's end
    // (a long press has the same), so that a press on its dimmed page presses nothing under it: 3631; 3874 since. With the
    // keyboard kept in it as something beside it is pressed: 4324.
    useOverlay: 4750,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('choosing and typing, from dist: the parts render on a server, alone and in a row, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const onCommit = () => {};
  const html = renderToString(
    h('div', null,
      h(draft.ValueRow.Custom, { label: 'Fit', keyed: 'here', onKey() {} }, h(draft.Segmented, { label: 'Fit', value: 'fill', options: ['fill', 'crop'], onCommit })),
      h(draft.Select, { label: 'Weight', value: 'm', options: [{ value: 'm', label: 'Medium' }], onCommit }),
      h(draft.Switch, { label: 'Loop', value: true, onCommit }),
      h(draft.Checkbox.Group, { label: 'Export' }, h(draft.Checkbox, { label: 'Sound', defaultValue: false, name: 'sound', onCommit })),
      h(draft.TextField, { label: 'Name', value: 'Frame 1', onCommit }),
      h(draft.Textarea, { label: 'Caption', showLabel: true, defaultValue: 'Two\nlines', maxLength: 40, onCommit }),
    ),
  );
  assert.match(html, /role="radiogroup"[^>]*aria-labelledby=/, 'named by its row');
  assert.match(html, /role="radio"[^>]*aria-checked="true"/);
  assert.match(html, /role="combobox"[^>]*aria-expanded="false"[^>]*aria-label="Weight, Medium"/);
  assert.match(html, /type="checkbox" role="switch"/);
  assert.match(html, /role="group"[^>]*aria-label="Export"/);
  assert.match(html, /<input[^>]*value="Frame 1"/);
  assert.match(html, /<textarea[^>]*>Two\nlines<\/textarea>/);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Its tooltips, the steps of its keys, the hold of a late store's commits, as Tiles: 8149 measured. What it carries has
    // grown since, to 8972; the names of an option's keys (Button) make it 9541.
    // With one answer to a finger held still, and keys that end at a button: 10353.
    Segmented: 11300,
    // Those, its list with the search, and the Sheet it is under a finger: 20228 measured. What it carries has grown since;
    // 22312 with a ref let go of as it asks to be.
    Select: 25400,
    // The tooltip and the hold: 7488 and 7456 measured, and 8207 and 8171 since. The keys are not a tenth of a kB in them:
    // 8293 and 8257.
    // With one answer to a finger held still, and keys that end at a button: 9127.
    Switch: 10000,
    Checkbox: 10000,
    // The text's menu (Menu with its sheet of lines, the Sheet) and the icon buttons; TextField also the Popover of its
    // larger field: 32658 and 26552 measured, and 35321 and 28883 since. With the one matcher of keys: 36352 and 29928.
    // With a menu that gives back the line of the deeper one it is in: 39884 and 32854.
    TextField: 41550,
    Textarea: 34300,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('several at once and an item of a list, from dist: the parts render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  assert.equal(draft.ListItem.List, draft.ListItems, 'a server component reaches the list by its own name');
  const html = renderToString(
    h('div', null,
      h(draft.Chips, { label: 'Kinds', multiple: true, value: ['text'], options: [{ value: 'text', label: 'Text', count: 12, hue: 1 }], name: 'kind', onCommit() {} }),
      h(draft.Chips, { label: 'Fit', defaultValue: null, options: [{ value: 'fill', label: 'Fill' }], onCommit() {} }),
      h(draft.ListItems, { label: 'Lights', order: ['a', 'b'], selected: ['b'], onMove() {} },
        h(draft.ListItem, { key: 'a', id: 'a', label: 'Light 1' }),
        h(draft.ListItem, { key: 'b', id: 'b', label: 'Light 2', onRemove() {} })),
    ),
  );
  assert.match(html, /role="group" aria-label="Kinds"/);
  assert.match(html, /aria-pressed="true" aria-label="Text, 12"/);
  assert.match(html, /<input type="hidden" name="kind" value="text"\/>/);
  assert.match(html, /role="radio"[^>]*aria-checked="false"/);
  assert.match(html, /role="list" aria-label="Lights"/);
  assert.match(html, /role="group" aria-label="Light 2" aria-describedby="[^"]+" class="pu-listitem__row" tabindex="0" data-chosen="true"/);
  assert.match(html, /aria-label="Reorder Light 1"/);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over. Both
  // carry the Menu with its sheet of lines and the tooltip: Chips 25865, ListItem 30853 measured (beside a Value, which
  // carries the same, ListItem adds 7383). They have grown since, to 28207 and 33499; with what a scroll is to a menu and a
  // tooltip: 28567 and 33987. With one answer to a finger held still, and keys that end at a button: 29585 for Chips.
  // With a move that can be refused in words, shown and said: 36850 for ListItem. With items that come to their place after
  // a drop: 37542; and are seen to go and to come: 39783.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = { Chips: 32300, ListItem: 41300 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the numbers in other shapes, from dist: they render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Angle', 'Pair', 'ValueRange']) assert.equal(typeof draft[name], 'function', name);
  const sides = [{ label: 'Width', prefix: 'W', step: 1, resetValue: 1 }, { label: 'Height', prefix: 'H', step: 1, resetValue: 1 }];
  const html = renderToString(
    h('div', null,
      h(draft.Angle, { label: 'Turn', value: 45, resetValue: 0, onCommit() {} }),
      h(draft.Pair, { label: 'Size', value: [40, 50], sides, linked: true, onLink() {}, onCommit() {} }),
      h(draft.ValueRange, { label: 'Levels', value: [0.2, 0.7], min: 0, max: 1, step: 0.01, resetValue: [0, 1], onCommit() {} }),
    ),
  );
  assert.match(html, /role="slider"[^>]*aria-label="Turn, dial"[^>]*aria-valuetext="45 degrees"/);
  assert.match(html, /role="group" aria-label="Size"/);
  assert.match(html, /aria-label="Keep the proportion"/);
  assert.match(html, /aria-label="Levels, from"[^>]*aria-valuemax="0.7"/);
  assert.match(html, /--pu-range-from:0.2;--pu-range-to:0.7/);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over. Each
  // carries a Value with its menu, the Dial and the Sheet its phone form turns it in: Angle 39040, Pair 40707,
  // ValueRange 37950 measured (a ValueRow, which carries the same, 39007; the three with it 46963). What they carry has
  // grown since, to 41843, 43581 and 40724; the one matcher of keys makes them 43430, 45180 and 42297. With a menu that says
  // where it is, and a room of 44 px for a finger: 47471, 49174 and 46409.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = { Angle: 49300, Pair: 51100, ValueRange: 48200 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('colour, from dist: the parts render on a server, the arithmetic is alone, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const onCommit = () => {};
  const colours = [{ id: 'lagoon', name: 'Lagoon', value: '#3cb4c8' }];
  const html = renderToString(
    h(draft.PaletteProvider, { colours },
      h(draft.Swatch, { value: '#3cb4c880', label: 'Half' }),
      h(draft.ColourValue, { label: 'Ground', value: { value: '#000000', link: 'lagoon' }, onCommit }),
      h(draft.ColourPicker, { inline: true, open: true, onOpenChange() {}, value: { value: '#d2467a' }, onCommit }),
    ),
  );
  assert.match(html, /class="pu-swatch"[^>]*data-clear="true"[^>]*aria-label="Half"[^>]*role="img"/);
  assert.match(html, /aria-label="Ground: Lagoon"/);
  assert.match(html, /role="slider"[^>]*aria-label="Strength and light"/);
  assert.equal(draft.toHex(draft.parseColour('rgb(60 180 200)')), '#3cb4c8');
  for (const f of ['colour/colour.js', 'colour/css-text.js']) assert.ok(!/\breact\b|\bdocument\b|\bwindow\b/.test(read(f).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), `dist/${f} needs a page`);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Its menu (Menu with its sheet of lines, the Sheet) and its tooltip: 25672 measured. They have grown since, to 27750;
    // with what a scroll is to them: 28246.
    // With one answer to a finger held still, and keys that end at a button: 29208.
    Swatch: 32100,
    // The Popover and its sheet, the numbers (Value), the Dial, the text field with its menu: 56529 measured, 10.8 kB of it
    // over a ValueRow and a TextField, which hold the rest. With the row: 60935. What they
    // carry has grown since, a menu’s second line last: 62333.
    // What they carry has grown since, to 61895
    // and 66538; a press that keeps what a Dial goes on with, and presses nothing else, makes them 62576 and 67151.
    // Each stands on half the package, so every mend of a part they carry is weighed here too: hence their room.
    // With the values that several things hold (`held`) in a ValueRow: 65044 and 70776.
    ColourPicker: 68100,
    ColourValue: 74100,
    // The arithmetic and the reading of a text: 2106 measured.
    parseColour: 2320,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('pictures and type, from dist: the parts render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['PictureField', 'Focus', 'FontPicker', 'keptBox', 'searchFonts']) assert.equal(typeof draft[name], 'function', name);
  const html = renderToString(
    h('div', null,
      h(draft.PictureField, { label: 'Photo', value: { name: 'boat.png' }, onChoose() {} }),
      h(draft.Focus, { value: { x: 0.62, y: 0.38, crop: { left: 0.1, top: 0, right: 0.9, bottom: 1 } }, ratio: 1.5, picture: null, boxes: [1], onCommit() {} }),
      h(draft.FontPicker, { label: 'Font', families: [{ family: 'Sans One' }], value: 'Sans One', onCommit() {} }),
    ),
  );
  assert.match(html, /aria-label="Photo: replace the picture"/);
  assert.match(html, /aria-label="The point kept in view, across 62%, down 38%"/);
  assert.match(html, /aria-label="Kept for 1:1"/);
  assert.match(html, /role="combobox"[^>]*aria-label="Font, Sans One"/);
  assert.ok(!html.includes('role="listbox"'), 'a closed list is not there');
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over: 28853,
  // 55465 and 41773. PictureField carries the button, the tooltip and the menu with its sheet of lines; Focus the Frame,
  // the handles and Pair (48473 by themselves); FontPicker the popover, the chips and Select. Beside those parts they
  // add 4.1, 7.0 and 5.4 kB. PictureField again, with a picture dragged out of another page, which a chat's field takes by
  // the same hook (carried-files.ts), and the second line of a menu's line: 31820, 30921 before.
  // With what a press leaves to a Dial: 61075 for Focus, and some 4 per cent of room for each, as EaseLibrary's.
  // Focus measured again: 63508.
  const ceilings = { PictureField: 35750, Focus: 66000, FontPicker: 49450 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('a gradient’s stops, from dist: the part renders on a server, its sums are alone, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const html = renderToString(h(draft.Stops, { label: 'Colours', value: [[0, '#101418'], [1, '#f0c04a']], onCommit() {} }));
  assert.match(html, /role="listbox"/);
  assert.match(html, /aria-label="Colour 2 of 2: #F0C04A, at 100%"/);
  assert.deepEqual(draft.sampleStops([[0, '#000000'], [1, '#000000']], 2), ['#000000', '#000000']);
  assert.ok(!/\breact\b|\bdocument\b|\bwindow\b/.test(read('colour/stops.js').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), 'dist/colour/stops.js needs a page');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // With the ColourValue, its picker and the Value it stands on (63700), and CSS's colour names, for a gradient
    // pasted: 77250 measured. The ceiling was set a tenth over 75450, before a press kept what is typed (typing.ts).
    // With the values that several things hold (`held`) in a ValueRow: 84867.
    Stops: 89050,
    // The sums that read, order and mix: 3180 measured; the CSS with them, and the fewest stops that tell a renderer's
    // own reading: 3940.
    sampleStops: 3490,
    stopsToCSS: 4330,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the surfaces that answer, from dist: the parts render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Dialog', 'Confirm', 'useConfirm', 'Toaster', 'useToast', 'Badge', 'EmptyState']) assert.equal(typeof draft[name], 'function', name);
  const html = renderToString(
    h(draft.Toaster, null,
      h('span', null, 'Chat', h(draft.Badge, { hung: true, count: 120, label: '120 unread' })),
      h(draft.EmptyState, { title: 'No keys yet', text: 'Add a motion.' }),
      h(draft.Confirm, { open: true, title: 'Delete 3 layers?', confirm: 'Delete', onAnswer() {} }),
    ),
  );
  assert.match(html, /<span class="pu-badge" data-form="count"[^>]*><span class="pu-badge__word"[^>]*aria-hidden="true">99\+<\/span><span class="pu-badge__said">120 unread<\/span>/);
  assert.match(html, /<div role="group" aria-labelledby="([^"]+)" class="pu-empty" data-place="panel"><div role="heading" aria-level="3" id="\1"[^>]*>No keys yet<\/div>/);
  assert.match(html, /<span hidden="" data-pu-dialog-home=""><\/span>/, 'an open question is only its place until the browser takes over');
  assert.match(html, /<span hidden="" data-pu-toaster-home=""><\/span>/);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file): 30590, 32382, 32811, 33910, 1323 and
  // 601 with the keys' names, each under a ceiling set a tenth over the first measure. The first four carry Sheet, Button,
  // the tooltip and the menu they join (29236 by themselves); beside those Dialog adds 4.5 kB, Confirm with useConfirm 1.9
  // more, and the Toaster 5.6. A ref let go of as it asks to be costs each 145 bytes: EmptyState is 746 with it. Confirm is
  // 32581 and useConfirm, which holds it, 33008: what a key pressed in what they hold may do, a change of its own, takes
  // nearly all the room they had, so both have 3 per cent more.
  // The Toaster is 36929 with a press caught as a toast's time runs out, and stopped to its end just after; 37349
  // with a text under the title and toasts of more than one height.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = { Dialog: 34550, Confirm: 36400, useConfirm: 36850, Toaster: 38900, Badge: 1450, EmptyState: 820 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('how things move, from dist: the pads render on a server, what they are worked out with needs neither, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const onCommit = () => {};
  const stagger = { gap: 0.05, order: 'middle', pace: 'linear' };
  const html = renderToString(
    h('div', null,
      h(draft.SpringPad, { ease: 'spring(0.6, 0.3)', span: 0.3, onCommit }),
      h(draft.StaggerPad, { value: stagger, count: 5, onCommit }),
      h(draft.StaggerPad, { value: stagger, count: 400, onCommit }),
    ),
  );
  assert.match(html, /role="img" aria-label="Spring: feels 0\.36 seconds, bounce 0\.3"/);
  assert.match(html, /<code class="pu-springpad__spelling">spring\(0\.6, 0\.3\)<\/code>/);
  assert.match(html, /role="listbox"[^>]*aria-label="When each piece starts"/);
  assert.match(html, /role="option" aria-label="Piece 1, starts at 0\.10 seconds"/);
  assert.match(html, /class="pu-staggerpad__says">Spread 0\.10 s · 5 pieces</);
  assert.match(html, /data-form="ticks"/, 'four hundred pieces are ticks on one line');
  assert.deepEqual(draft.staggerStarts(stagger, 5), [0.1, 0.05, 0, 0.05, 0.1]);
  assert.equal(draft.springFacts(0.3).feltShare, draft.feltOf({ duration: 1, bounce: 0.3 }));
  assert.deepEqual(draft.springByFeel(0.3643, 0.3), { duration: 0.6, bounce: 0.3 });
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Its two ValueRows, the Dial they are under a finger, the buttons and their menus: 43195 by themselves; 55809
    // measured with the pad, the easings' words and the model. With what main and closing with motion add: 61142.
    // With the values that several things hold (`held`) in a ValueRow: 62342.
    SpringPad: 65350,
    // BezierPad, EaseLibrary, Segmented, ValueRow and the icon button: 63485 by themselves, 73132 measured with the pad.
    // With the values that several things hold (`held`) in a ValueRow: 80409.
    StaggerPad: 84550,
    // What a spring of a bounce does, and when each piece starts (with the easings it reads): 671 and 2066 measured.
    springFacts: 740,
    staggerStarts: 2270,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the palette, from dist: it renders on a server inside its provider, its sums need no page, and it is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const colours = [{ id: 'a', name: 'Sky', value: '#3cb4c8', group: 'x' }, { id: 'b', name: 'Wheat', value: '#e8d5b0' }];
  const groups = [{ id: 'x', name: 'Accents' }];
  const palette = { value: colours, groups, editable: true, usedBy: (/** @type {string} */ id) => (id === 'a' ? 2839 : 0), onCommit() {} };
  const html = renderToString(
    h(draft.PaletteProvider, { colours, groups },
      h(draft.Palette, { label: 'Brand', ...palette }),
      h(draft.Palette, { ...palette, layout: 'compact' }),
      h(draft.Palette, { value: [], onCommit() {} }),
    ),
  );
  assert.match(html, /role="listbox" aria-label="Brand"[^>]*class="pu-palette__list"/);
  assert.match(html, /role="group" aria-label="Accents"/);
  assert.match(html, /role="option" aria-label="Sky, #3CB4C8, 2,839 uses" aria-selected="false" aria-setsize="2" aria-posinset="2" class="pu-palette__row"/);
  assert.match(html, /aria-setsize="2" aria-posinset="1" class="pu-palette__swatch"/);
  assert.match(html, />No colours yet</);
  assert.ok(!/<input|role="(dialog|alertdialog|menu)"/.test(html), 'nothing stands open over it');
  assert.deepEqual(draft.letGo({ value: '#445566', link: 'a' }, { from: colours, value: [] }), { value: '#3cb4c8' });
  assert.ok(!/\breact\b|\bdocument\b|\bwindow\b/.test(read('react/palette-model.js').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), 'dist/react/palette-model.js needs a page');
  // Measured (esbuild 0.28.2, bytes gzip, through the draft entry as one file): 74484 with the keys' names, under a ceiling
  // set a tenth over the first measure. It opens ColourPicker and Confirm; beside those, ListItem, EmptyState and the
  // provider (73643 by themselves) it adds 7.0 kB. With rows that come to their place after a drop: 79277; with what ListItem
  // has of rows that go and come: 81489.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const entry = `import { Palette } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default Palette;`;
  const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
  const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
  assert.ok(within(bytes, 84500, out), `Palette: ${bytes} bytes gzip`);
});

test('keys, from dist: a table is data, what binds it and shows it renders on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['useKeys', 'useQuietKeys', 'matchKeys', 'defineKeys', 'keyClashes', 'KeysProvider', 'useKeyTable', 'useRunCommand', 'KeysSheet']) assert.equal(typeof draft[name], 'function', name);
  // A server may define the table and read it, and ask what a press is.
  for (const file of ['key-table', 'key-names', 'match-keys']) assert.ok(!startsClient(read(`react/${file}.js`)), file);
  const table = draft.defineKeys({ places: ['Everywhere'], everywhere: 'Everywhere', groups: ['Edit'], rows: [{ keys: '⌘ D', does: 'Duplicate', where: 'Everywhere', group: 'Edit', command: 'duplicate' }] });
  function Editor() {
    draft.useKeys([{ command: 'duplicate', run() {} }]);
    return h('div', null, h(draft.KeyHint, { keys: draft.useKeyTable().row('duplicate').keys }), h(draft.KeysSheet, { open: true, onOpenChange() {} }));
  }
  const html = renderToString(h(draft.KeysProvider, { table, children: h(Editor) }));
  assert.match(html, /Command D/);
  assert.match(html, /<span hidden="" data-pu-keys-home=""><\/span>/, 'the sheet of keys is only its place, open or not');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // What a press is, on any keyboard, and what a spelling asks for: 1807 measured.
    matchKeys: 1980,
    // That, who hears a press and what a layer lets through, the fields and controls that keep theirs, what is typed kept
    // first, and the developer's check: 6715 measured.
    useKeys: 7200,
    // The names, and the table with its search; what does not hold together is told while developing only: 1831 measured.
    defineKeys: 2010,
    // 1297 measured.
    useRunCommand: 1420,
    // The Chips, the Sheet, the icon buttons and their menus, KeyHint and useKeys: 36016 together; it adds 5.9 kB to them. 41935
    // measured.
    KeysSheet: 47050,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('what a piece waits for, from dist: the store needs no page, the badge is at rest on a server, a ring is drawn at its share, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['createReadiness', 'useReadiness', 'ReadinessBadge', 'ReadinessList', 'ProgressRing']) assert.equal(typeof draft[name], 'function', name);
  const store = draft.createReadiness();
  store.set({ id: 'a', name: 'Harbour.jpg', kind: 'picture', state: 'loading', bytes: 9_000_000, got: 4_500_000 });
  store.set({ id: 'b', name: 'Chorus.wav', kind: 'sound', state: 'ready', bytes: 1_000_000 });
  assert.equal(Number(store.get().share.toFixed(6)), 0.55);
  assert.deepEqual([store.get().total, store.get().ready, store.get().shown], [2, 1, false]);
  const html = renderToString(
    h('div', null,
      h(draft.ReadinessBadge, { store, rest: h('i', null, 'Saved'), onOpen() {} }),
      h(draft.ReadinessList, { store, kinds: {}, open: false }),
      h(draft.ProgressRing, { value: 0.4, label: 'Export' }),
    ),
  );
  assert.match(html, /<span class="pu-readybadge"><i>Saved<\/i><\/span>/);
  assert.match(html, /role="progressbar" aria-label="Export"[^>]*aria-valuenow="40"/);
  for (const f of ['react/readiness-store.js', 'react/readiness-model.js']) assert.ok(!/\bdocument\b|\bwindow\b|from ['"]react/.test(read(f).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), `dist/${f} needs a page`);
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file): the store 2059, the ring 291, the
  // badge with its tooltip 9493, the list with the popover, its sheet, the menu, the button and the choice 36958, all of
  // them 39924; each ceiling a tenth over the first measure. Beside parts that have those already they add 8.3 kB.
  const ceilings = { createReadiness: 2270, ProgressRing: 330, ReadinessBadge: 10290, ReadinessList: 41250, 'createReadiness, ReadinessBadge, ReadinessList, ProgressRing': 43400 };
  for (const [names, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${names} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default [${names}];`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${names}: ${bytes} bytes gzip`);
  }
});

test('what is said, from dist: a talk with every kind of turn, its steps, its jobs and its choices render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Talk', 'nextOf', 'Steps', 'JobRows', 'ChoiceTurn']) assert.equal(typeof draft[name], 'function', name);
  const steps = [{ id: '1', label: 'Read it', state: 'done' }, { id: '2', label: 'Eased it', state: 'now' }];
  const options = [{ id: 'o', name: 'One', picture: () => h('i') }, { id: 'p', name: 'Two', picture: h('i') }];
  const html = renderToString(
    h(draft.Talk, {
      onUndo() {},
      onReply() {},
      turns: [
        { kind: 'said', id: 's', text: 'Slower, please.', attachments: [{ id: 't', label: 'Title' }] },
        { kind: 'answer', id: 'a', by: 'Ada', state: 'done', text: 'It takes `0.8 s` now.', changes: [{ id: 'c', label: 'Slower title', where: 'Scene 1' }], undoable: true, took: '4 s' },
        { kind: 'question', id: 'q', by: 'Ada', text: 'Which?', replies: ['One', 'Two'] },
        { kind: 'choices', id: 'c', by: 'Ada', text: 'Two of them.', options },
        { kind: 'jobs', id: 'j', by: 'Ada', text: 'On their way.', jobs: [{ id: 'j', title: 'Square film', state: 'making', progress: 0.4 }] },
        { kind: 'steps', id: 'w', startedAt: 1, steps },
      ],
    }),
  );
  assert.match(html, /role="log" aria-live="off" aria-label="Chat"/);
  for (const [kind, name] of [['said', 'You said'], ['answer', 'Ada said'], ['question', 'Ada said'], ['choices', 'Ada said'], ['jobs', 'Ada said'], ['steps', 'Working']]) assert.match(html, new RegExp(`<article class="pu-talk__turn"[^>]*aria-label="${name}" data-kind="${kind}"`), kind);
  assert.match(html, /<ul class="pu-talk__went" role="list" aria-label="Attached">/);
  assert.match(html, /<code class="pu-talk__value" dir="auto">0\.8 s<\/code>/);
  assert.match(html, /<span class="pu-button__word">Undo this<\/span>/);
  assert.match(html, /role="progressbar"[^>]*aria-valuenow="40"/);
  assert.match(html, /role="group" aria-label="Two of them\."/);
  // The seconds are the page's own: a server that wrote them would write others than the page that takes them over.
  assert.match(html, /<span class="pu-steps__time" aria-hidden="true"><\/span>/);
  assert.ok(!renderToString(h(draft.ChoiceTurn, { text: 'Two of them.', options, full: true, onKeep() {} })).includes('role="dialog"'), 'a window stands over a page, which a server has not');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a little over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    // Its button and its tooltip, the spinner, the family's words: 11163 measured, 1.6 kB of it Steps alone. With a press
    // on its way to Stop followed to its end: 11871.
    Steps: 12850,
    // Its button; the tooltip of a title that is cut, and its menu: 30807 measured, 2.7 kB of it JobRows alone.
    // With one answer to a finger held still, and keys that end at a button: 32003. With a press followed to
    // its end wherever it is let go: 33643.
    JobRows: 35000,
    // RestOptions (29989), and over it the window, the strip under a finger, the matcher of keys and the words: 36505
    // measured.
    ChoiceTurn: 41100,
    // The three above are kinds of its turns, and it carries them: 48756 measured, 8.7 kB of it the talk alone. 51795 with
    // the same.
    Talk: 54100,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('where one is, from dist: the side, its shell, the two bars and the scroll bars render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['SideNav', 'SideNavShell', 'useSideNavShell', 'TabBar', 'ToolRail', 'Scrollbars', 'useSidewaysWheel']) assert.equal(typeof draft[name], 'function', name);
  assert.ok(draft.SideNav.Shell === draft.SideNavShell, 'the dotted name is an alias of a named export');
  const { PlusIcon } = await import(pathToFileURL(path.join(dist, 'icons/index.js')).href);
  const places = [{ id: 'recent', label: 'Recent', icon: PlusIcon, href: '/recent' }, { id: 'drafts', label: 'Drafts', icon: PlusIcon, href: '/drafts', count: 12 }];
  const html = renderToString(
    h('div', null,
      h(draft.Scrollbars, { nonce: 'n' }),
      h(draft.SideNavShell, {
        side: h(draft.SideNav, { label: 'Studio', current: 'drafts', groups: [{ id: 'places', label: 'Places', items: places }] }),
        phone: h(draft.TabBar, { items: places, value: 'drafts', onSelect() {} }),
      }, 'main'),
      h(draft.ToolRail, { label: 'Text tools', tools: [{ id: 'font', label: 'Font', icon: PlusIcon }], onPick() {} }),
    ),
  );
  assert.match(html, /<script nonce="n">\(function\(\)/, 'the mark is made before anything under it is drawn');
  assert.match(html, /<nav class="pu-sidenav__nav" aria-label="Studio">/);
  assert.match(html, /<a class="pu-sidenav__item" href="\/drafts" aria-label="Drafts, 12" aria-current="page" data-place="drafts" tabindex="0">/);
  assert.match(html, /<nav class="pu-tabbar" aria-label="Places">/);
  assert.match(html, /<div role="toolbar" class="pu-toolrail" aria-label="Text tools" data-depth="0">/);
  assert.doesNotMatch(html, /data-range|data-folded/, 'nobody knows the width there: the stylesheet does');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over: 36289, 2487,
  // 12072, 12862, 1815 and 1525. The side carries the icon button and the menus with their sheet (26.1 kB by themselves),
  // the count and the field of a name; the two bars the tooltip and the long press (7.5).
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = { SideNav: 39900, SideNavShell: 2740, TabBar: 13300, ToolRail: 14150, Scrollbars: 2000, useSidewaysWheel: 1680 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('a chat says nothing of its own but its messages: no example of what to ask is built into any part, and a page without a chat carries none of its words', async () => {
  const { build, transform } = await import('esbuild');
  /** Every text written in a built file, comments taken out. @param {string} f */
  const written = async (f) => {
    const { code } = await transform(read(f), { minify: true, format: 'esm' });
    return [...code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2] ?? '');
  };
  // Words for a person begin with a capital or are two at least. A key's name does too, a list of classes, and a selector of fields.
  const forReading = (/** @type {string} */ text) => /^\p{Lu}|^\p{L}+,? \p{L}/u.test(text) && !/^(use client|textarea, input.+|Arrow|pu-[\w -]+|(Arrow|Page)(Up|Down|Left|Right)|Home|End|Tab|Enter|Esc(ape)?|Backspace|Delete|F\d*)$/.test(text);
  const words = await written('react/chat-messages.js');
  assert.ok(words.filter(forReading).length > 60, 'they are found where they are');
  // (chat-keys.js names a key for the developer who gave two things one.)
  const parts = built.filter((f) => /^react\/[\w-]+\.js$/.test(f) && !['react/chat-messages.js', 'react/chat-keys.js'].includes(f) && (/\/(talk|composer|work-clock|chat)/.test(f) || read(f).includes("'./chat-messages.js'")));
  const own = ['talk', 'talk-turns', 'talk-text', 'work-clock', 'steps', 'job-rows', 'choice-turn', 'composer', 'composer-text', 'composer-slash', 'suggestions', 'answerer-chip', 'steps-card', 'chat', 'chat-parts', 'chat-edges', 'chat-button', 'chat-list'];
  for (const part of own) assert.ok(parts.includes(`react/${part}.js`), part);
  for (const f of parts) assert.deepEqual((await written(f)).filter(forReading), [], `dist/${f}`);
  // And of its messages none is a question or a list to choose from, and none calls the one who answers an agent.
  const { CHAT_MESSAGES } = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  assert.deepEqual(words.filter((text) => forReading(text) && (text.endsWith('?') || /\bagents?\b/i.test(text))), []);
  for (const [name, message] of Object.entries(CHAT_MESSAGES)) assert.ok(!Array.isArray(message), name);

  const without = async (/** @type {string} */ contents) => {
    const out = await build({ stdin: { contents, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    return out.outputFiles[0]?.text ?? '';
  };
  // (The guard of a press that comes twice asks whether a talk is round the button: that name alone is no chat.)
  const rest = await without(`export * from ${JSON.stringify(path.join(dist, 'react/index.js'))}; export { RestOptions, LibraryBrowser, ListItem, Inspector } from ${JSON.stringify(path.join(dist, 'draft/index.js'))};`);
  for (const text of [CHAT_MESSAGES.typeYourOwn, CHAT_MESSAGES.copyFailed, CHAT_MESSAGES.undoDone, 'pu-talk__', 'pu-composer']) assert.ok(!rest.includes(text), text);
});

test('what is typed, from dist: the message’s field with all it can hold, the next steps, who answers and the steps to take render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Composer', 'Suggestions', 'AnswererChip', 'StepsCard']) assert.equal(typeof draft[name], 'function', name);
  const act = () => {};
  const html = renderToString(
    h('div', null,
      h(draft.StepsCard, { title: 'Turn sharing on', onAction: act, steps: [{ id: 'a', title: 'Get the app', state: 'done' }, { id: 'b', title: 'Approve', state: 'next', action: 'Allow' }] }),
      h(draft.Suggestions, { items: [{ id: 's', text: 'Ease the end', why: 'it stops at once' }], onPick: act, onDismiss: act }),
      h(draft.Composer, {
        value: 'Slower',
        onChange: act,
        onSend: act,
        attachments: [{ id: 'p', label: 'bay.png' }],
        onRemoveAttachment: act,
        onFiles: act,
        addMenu: [{ id: 'file', label: 'A file', onSelect: act }],
        held: 'Ada is away.',
        waiting: [{ id: 'w', text: 'And calmer' }],
        onWaiting: act,
        end: h(draft.AnswererChip, { name: 'Ada', state: 'not-connected', sheet: 'About her' }),
      }),
    ),
  );
  assert.match(html, /<section[^>]*aria-label="Turn sharing on"/);
  assert.match(html, /step 2 of 2, next/);
  assert.match(html, /role="toolbar"[^>]*aria-label="Next steps"/);
  assert.match(html, /<textarea[^>]*aria-label="Message"[^>]*>Slower<\/textarea>/);
  assert.match(html, /aria-label="Leave out bay.png"/);
  assert.match(html, /aria-label="Ada: Not connected"[^>]*aria-haspopup="dialog"|aria-haspopup="dialog"[^>]*aria-label="Ada: Not connected"/);
  assert.equal(renderToString(h(draft.Suggestions, { items: [], onPick: act })), '', 'nothing given, nothing drawn');

  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file): 43236, 30613, 31355 and 12422, the
  // menu with its sheet, the tooltip and the popover in the first three; each ceiling about a twentieth over. With a box that
  // opens with its row: 46380 for the Composer.
  const ceilings = { Composer: 48200, Suggestions: 33700, AnswererChip: 34800, StepsCard: 13650 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('a chat’s window, from dist: it, its round button and the list of chats render on a server, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const act = () => {};
  const list = h(draft.ChatList, { chats: [{ id: 'a', title: 'Opening', group: 'today', unread: true }], groups: [{ id: 'today', label: 'Today' }], onOpen: act, onNew: act });
  const html = renderToString(
    h('div', null,
      h(draft.Chat, { housing: 'floating', onHousing: act, title: 'Opening', list, composer: h(draft.Composer, { onSend: act }), children: h('p', null, 'Slower at the end.') }),
      h(draft.ChatButton, { state: 'unread', onPress: act }),
      list,
    ),
  );
  assert.match(html, /role="complementary"[^>]*aria-label="Chat"|aria-label="Chat"[^>]*role="complementary"/);
  assert.match(html, /aria-label="Open the chat, new answer"/);
  assert.match(html, /role="listbox"/);
  assert.match(html, /<textarea/);

  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file): 47411, 9153 and 38066, the menu
  // with its sheet, the popover and the tooltip in the first and the last; each ceiling about a twentieth over
  // With one reading after a drawing, and a size that is drawn in its own frame: 40458 for the list. A button that is pressed
  // has the keyboard in every browser: 9608 for the button.
  const ceilings = { Chat: 51200, ChatButton: 10350, ChatList: 42200 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('what stands on a timeline’s moments, from dist: markers, the span that loops and the beats render on a server, the beats’ arithmetic is alone, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['Markers', 'Beats', 'beatsIn', 'nearestBeat', 'offBeat']) assert.equal(typeof draft[name], 'function', name);
  const html = renderToString(
    h(draft.Timeline, { length: 4, fps: 24, time: 0, onTime() {}, rows: [] },
      h(draft.Timeline.Ruler),
      h(draft.Beats, { tempo: { bpm: 120 }, cuts: [{ t: 2.5, label: 'Street in' }] }),
      h(draft.Markers, { markers: [{ id: 'm', t: 1, name: 'Lands', hue: 4 }], onMarkersCommit() {}, workArea: { from: 0.5, to: 3 }, onWorkAreaCommit() {} }),
    ),
  );
  assert.match(html, /aria-label="Lands, marker at 1\.00 seconds"/);
  assert.match(html, /role="slider"[^>]*aria-label="Loop from"[^>]*aria-valuenow="0\.5"/);
  assert.equal((html.match(/class="pu-workarea__shade"/g) ?? []).length, 2);
  assert.match(html, /class="pu-beats__grid"/);
  assert.match(html, /aria-label="Street in, on the beat"/);
  assert.deepEqual(draft.beatsIn(0, 0.5, { bpm: 120 }), [{ t: 0, n: 1, bar: true }, { t: 0.5, n: 2, bar: false }]);
  for (const f of ['time/beats.js', 'react/snap.js', 'react/markers-model.js']) assert.ok(!/\bdocument\b|\bwindow\b|from ['"]react/.test(read(f).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), `dist/${f} needs a page`);
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over. Each
  // carries parts the Timeline has too: beside a Timeline (88945) Beats add 1.6 kB and Markers 21.7, of which the fields
  // of their popover (ValueRow, TextField, Swatch) are 9.2.
  // With the values that several things hold (`held`) in a ValueRow: 78949, and 118334 of the
  // three. Beats carry the timeline's words, those of its rows by moment too: 35774, and 120515 of the three.
  // With what the markers read of the page, read once after a drawing, and with a mouse's reach beside a marker (the nearest,
  // as far as its scope asks of a target): 80451.
  // With a timeline whose rows are kept, and what it gives its parts parted by how often it changes: 124467 of the three.
  // With the number that tells rows of one name apart, and a menu's sheet headed by its thing: 125221.
  const ceilings = { Markers: 80900, Beats: 36200, 'Timeline, Markers, Beats': 129650, 'beatsIn, nearestBeat, offBeat': 500 };
  for (const [names, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${names} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default [${names}];`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${names}: ${bytes} bytes gzip`);
  }
});

test('a picture and what is chosen on it, from dist: drawn on a server, the arithmetic alone, and each within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['CanvasView', 'CanvasRulers', 'CanvasViewProvider', 'CanvasViewZoom', 'useCanvasView', 'SelectionBox', 'TurnHandle', 'createBoxHitTest', 'transformBox', 'boxFromShares']) assert.equal(typeof draft[name], 'function', name);
  assert.ok(draft.CanvasView.Zoom === draft.CanvasViewZoom);
  const hit = draft.createBoxHitTest([{ id: 'title', box: { x: 100, y: 100, w: 400, h: 80 } }]);
  assert.equal(hit.at({ x: 120, y: 110 }, false, 0), 'title');
  const box = h(draft.SelectionBox, { hit, selected: ['title'], onSelect() {}, onInput() {}, onCommit() {} });
  const html = renderToString(h(draft.CanvasViewProvider, null, h(draft.CanvasViewZoom), h(draft.CanvasView, { frame: { width: 1920, height: 1080 }, label: 'Cover' }, h('i', null, 'drawn'), box)));
  assert.match(html, /class="pu-canvas"[^>]*role="region"[^>]*aria-label="Cover"/);
  assert.match(html, /<i>drawn<\/i>/);
  assert.match(html, /class="pu-zoom__number">100%/);
  assert.ok(!html.includes('pu-selection'), 'where a box stands is known once the page is measured');
  for (const f of ['canvas-math', 'canvas-transform', 'canvas-held', 'hit-test', 'press-rules']) assert.ok(!/\breact\b|\bdocument\b|\bwindow\b/.test(read(`react/${f}.js`).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), `dist/react/${f}.js needs a page`);
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling under a tenth over: 39649,
  // 39231, 12918 and 1515. The view carries the button, the menu with its sheet of lines, the wheel, the fingers, the keys'
  // one matcher and the hold (29.9 kB of it); SelectionBox the presses, the drag and the menus. On a page that has the view
  // it adds 11.1 kB, and TurnHandle 1.0 to the two. The view's is raised for the keys that end at a button: 40338,
  // and again for its rulers and guides, with the field a place is typed in and its sums (7.4 kB): 49766. The rulers and
  // guides by themselves, with the presses, the drag and the menu of a guide: 40168.
  // SelectionBox and TurnHandle with the loupe over a finger (0.9 kB): 42659 and 14043.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = { CanvasView: 52250, CanvasRulers: 42200, SelectionBox: 44450, TurnHandle: 14500, createBoxHitTest: 1620 };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the whole film, from dist: its scenes in a timeline and a map render on a server, a moment finds its place in Node, and each part is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  for (const name of ['ScenesView', 'Minimap', 'placeScenes', 'filmX', 'filmT', 'sceneHits']) assert.equal(typeof draft[name], 'function', name);
  const scenes = [{ id: 'a', name: 'The harbour', seconds: 4 }, { id: 'b', name: 'Out at sea', seconds: 0.2 }, { id: 'c', name: 'Home', seconds: 12 }];
  const html = renderToString(
    h('div', null,
      h(draft.Timeline, { length: 4, fps: 24, time: 1, onTime() {}, rows: [] },
        h(draft.ScenesView, { scenes, open: 'a', onOpen() {}, acts: [{ id: 'one', name: 'Away', first: 'a', last: 'b' }] }, h(draft.Minimap)),
        h(draft.Timeline.Transport, { playing: false, onPlay() {} }),
      ),
      h(draft.Minimap, { spans: [{ id: 'x', from: 0, to: 2 }], length: 8, view: { from: 2, to: 4 }, onView() {} }),
    ),
  );
  assert.match(html, /role="listbox"[^>]*aria-label="Scenes"/);
  assert.match(html, /role="option"[^>]*aria-label="Scene 2, Out at sea, 0.2 seconds"/);
  assert.match(html, /aria-label="Away, 2 scenes, 4.2 seconds"/);
  assert.ok(!html.includes('role="treegrid"'), 'in place of the rows');
  assert.match(html, /role="slider"[^>]*aria-label="The whole length: press or drag to move the view"/);
  const places = draft.placeScenes(scenes, 400);
  assert.equal(places.widened, 1);
  assert.ok(Math.abs(draft.filmT(scenes, places, draft.filmX(scenes, places, 4.1)) - 4.1) < 1e-9);
  assert.deepEqual([...draft.sceneHits(scenes, 'home')], [3]);
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling a tenth over.
  const ceilings = {
    // The strip, its ruler, its acts, its hands and its words, 20 kB of it; the rest is the menu with its sheet of lines,
    // the popover, a value and a text field for what a menu asks, the tooltip, the folded strip. 80330 measured; beside a
    // Timeline, which holds most of those, 27000. With scenes that make room for another: 88256.
    ScenesView: 91700,
    // 11869 measured: the hand, the pinch and the trackpad's engines; beside a Timeline 4662.
    Minimap: 12850,
    // Where scenes stand, and nothing of React: 439 measured.
    placeScenes: 485,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the curves of a timeline and the transitions of a film, from dist: they render on a server, their sum works in Node, and each is within its ceiling (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  const tracks = [{ id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1.5, v: 100, ease: 'out' }] }];
  const scenes = [{ id: 'a', name: 'The harbour', seconds: 4 }, { id: 'b', name: 'Out at sea', seconds: 2 }, { id: 'c', name: 'Home', seconds: 12 }];
  const html = renderToString(
    h('div', null,
      h(draft.Timeline, { length: 3, fps: 24, time: 1, onTime() {}, rows: [{ kind: 'track', ...tracks[0] }] }, h(draft.Timeline.Ruler), h(draft.CurvesView, { tracks, onCommit() {} })),
      h(draft.ScenesView, { scenes, open: 'a', onOpen() {}, fps: 24, tempo: { bpm: 120 } },
        h(draft.TransitionLane, { joins: [{ scene: 'a', kind: 'k', frames: 12, ease: 'in-out' }], kinds: [{ id: 'k', name: 'Dissolve' }], onJoinsCommit() {} }),
      ),
    ),
  );
  assert.match(html, /class="pu-curves[^>]*data-lanes=""/);
  assert.ok(!html.includes('role="treegrid"'), 'in place of the rows');
  assert.match(html, /role="gridcell"[^>]*aria-label="Dissolve from scene 1 to scene 2, 12 frames"/);
  assert.match(html, /role="gridcell"[^>]*aria-label="Cut from scene 2 to scene 3"/);
  assert.deepEqual([draft.joinMost(4, 2, 24), draft.joinMost(4, 1 / 24, 24)], [24, 0]);
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); each ceiling was a tenth over when it was set.
  const ceilings = {
    // CurveEditor, which it is in a Timeline's lanes: 83669 by itself, 90176 measured with what joins the two, the box that
    // scales several keyframes among it; beside a Timeline and a CurveEditor 794. Held close under what it was given. Raised
    // by a line, as a tooltip asks whether the row it stands on is on its way: 90257.
    CurvesView: 90400,
    // EaseRow with its library, the kinds' Select, the length's ValueRow, the menu, the card and the tooltip: 89388
    // measured; beside a ScenesView and those 12430. Raised with the shelf a team keeps its easings on: 90826.
    TransitionLane: 95300,
    // How long a transition may last: 126 measured.
    joinMost: 145,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});

test('the command palette, from dist: how well a row answers is a sum that a server can ask, the palette itself is only its place there and its dialog’s, and both are within their ceilings (React outside)', async () => {
  const { createElement: h } = await import('react');
  const { renderToString } = await import('react-dom/server');
  const draft = await import(pathToFileURL(path.join(dist, 'draft/index.js')).href);
  assert.equal(draft.COMMAND_MESSAGES.palette, 'Find');
  assert.ok(!startsClient(read('react/command-find.js')));
  assert.ok(draft.scorePaletteItem({ id: 'a', label: 'Bring forward', run() {} }, 'bf') > 0);
  const registry = draft.defineMenus({ commands: { copy: { label: 'Copy', run() {} } }, menus: { window: ['copy'] }, window: 'window' });
  const sources = [{ id: 'pages', title: 'Pages', find: () => [{ id: 'home', label: 'Home', run() {} }] }];
  const html = [false, true].map((open) => renderToString(h(draft.CommandPalette, { open, onOpenChange() {}, registry, sources })));
  assert.deepEqual(html, Array(2).fill('<span hidden="" data-pu-command-home=""></span><span hidden="" data-pu-dialog-home=""></span>'));
  // Measured (esbuild 0.28.2, bytes gzip, each through the draft entry as one file); the first ceiling a tenth over.
  const { build } = await import('esbuild');
  const { gzipSync } = await import('node:zlib');
  const ceilings = {
    scorePaletteItem: 2250,
    // Dialog, Chips, the keys and a menu, which are 41226 together, and over them the finding, the sources and the panel; with the
    // closing with motion of what it opens, the sections in which nothing can be done put last, and what stands over the row in hand
    // held as tall as it was, 54553 measured.
    CommandPalette: 56800,
  };
  for (const [name, ceiling] of Object.entries(ceilings)) {
    const entry = `import { ${name} } from ${JSON.stringify(path.join(dist, 'draft/index.js'))}; export default ${name};`;
    const out = await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, minify: true, format: 'esm', write: false, external: ['react', 'react-dom'], logLevel: 'silent' });
    const bytes = gzipSync(out.outputFiles[0]?.contents ?? new Uint8Array(), { level: 9 }).length;
    assert.ok(within(bytes, ceiling, out), `${name}: ${bytes} bytes gzip`);
  }
});
