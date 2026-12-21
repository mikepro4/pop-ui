// Tests of the guard. Every file they check is made in a fresh temporary folder while the tests run: no picture and
// no key, not even a fake one, is ever committed. The strings the guard refuses are put together from pieces with
// j(), so that this file itself passes the guard. Package names after the private scope are neutral (x, y, z).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFile } from './guard.mjs';

const GUARD = fileURLToPath(new URL('./guard.mjs', import.meta.url));

/** Joins pieces, so that what the guard refuses never stands whole in this file. */
const j = (/** @type {string[]} */ ...parts) => parts.join('');

const SCOPE = j('@', 'pop', 'pp', '/');
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

/** The rules a piece of text breaks, at an ordinary path. */
const rules = (/** @type {string} */ text, file = 'src/a.ts') => checkFile(file, Buffer.from(text)).map((r) => r.rule);

/** Makes a fresh git repository with the given files, all staged. */
function repo(/** @type {Record<string, string | Buffer>} */ files = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-guard-'));
  sh(dir, 'init', '-q');
  sh(dir, 'config', 'user.name', 'Guard Test');
  sh(dir, 'config', 'user.email', 'guard-test');
  sh(dir, 'config', 'commit.gpgsign', 'false');
  sh(dir, 'config', 'core.hooksPath', '/dev/null');
  write(dir, files);
  sh(dir, 'add', '-A');
  return dir;
}

function write(/** @type {string} */ dir, /** @type {Record<string, string | Buffer>} */ files) {
  for (const [name, body] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, body);
  }
}

function sh(/** @type {string} */ dir, /** @type {string[]} */ ...args) {
  return execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] }).toString('utf8').trim();
}

/** Runs the guard as the hook does (staged files) or as CI does (--all, --diff), then removes the folder. */
function run(/** @type {string} */ dir, /** @type {string[]} */ args = []) {
  const out = spawnSync(process.execPath, [GUARD, ...args], { cwd: dir, encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, text: `${out.stdout}${out.stderr}` };
}

/* ---------------------------------------------------------------------------------------------- packages */

test('a file that imports a package of the private repository is refused, with its file and line', () => {
  const result = run(repo({ 'src/demo.ts': `// a demo\nimport x from "${SCOPE}x";\nexport default x;\n` }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/demo\.ts:2" .*private repository/);
});

test('require, a dynamic import, export-from and a dependency of the private scope are refused too', () => {
  for (const line of [
    `const x = require('${SCOPE}y');`,
    `const x = await import('${SCOPE}z');`,
    `export { y } from '${SCOPE}x';`,
    `"dependencies": { "${SCOPE}y": "1.0.0" }`,
  ]) {
    assert.deepEqual(rules(line), ['private package'], line);
  }
});

/* ----------------------------------------------------------------------------------------------- shaders */

test('a .glsl file is refused by the hook, and so is every other shader extension', () => {
  const result = run(repo({ 'src/glow.glsl': '\n' }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/glow\.glsl" .*shader file/);
  for (const ext of [
    'vert', 'frag', 'wgsl', 'vs', 'fs', 'vsh', 'fsh', 'hlsl', 'comp', 'geom', 'tesc', 'tese',
    'metal', 'shader', 'spv', 'cginc', 'usf', 'ush', 'METAL',
  ]) {
    assert.deepEqual(rules('\n', `src/a.${ext}`), ['shader'], ext);
  }
});

test('shader source inside another file is refused, line by line', () => {
  for (const line of [
    j('gl_', 'FragColor = vec4(1.0);'),
    j('gl_', 'Position = vec4(p, 0.0, 1.0);'),
    j('vec2 uv = gl_', 'FragCoord.xy;'),
    j('#ver', 'sion 300 es'),
    j('  #ver', 'sion 330'),
    j('preci', 'sion mediump float;'),
    j('preci', 'sion highp int;'),
    j('void', ' main() {'),
    j('void', ' main (void) {'),
    j('vec4 c = texture', '2D(tex, uv);'),
    j('uni', 'form float uTime;'),
    j('uni', 'form highp vec3 uColour;'),
    j('uni', 'form sampler2D uPicture;'),
    j('vary', 'ing vec2 vUv;'),
    j('attri', 'bute vec3 position;'),
    j('in', ' vec2 vUv;'),
    j('out', ' vec4 fragColour;'),
    j('layout(location = 0) out', ' vec4 colour;'),
    j('float f(in', ' vec2 p) { return p.x; }'),
    j('uni', 'form mat4 uBones[32];'),
    j('@frag', 'ment fn main() -> vec4f {}'),
    j('@ver', 'tex fn vs() {}'),
    j('@com', 'pute @workgroup_size(64) fn cs() {}'),
    j('@gr', 'oup(0) @bind', 'ing(0) var t: texture_2d<f32>;'),
    j('@bind', 'ing(1) var s: sampler;'),
    j('var<', 'uniform> u: U;'),
    j('var<', 'storage, read> d: array<f32>;'),
  ]) {
    assert.ok(rules(line).includes('shader'), line);
  }
});

test('WGSL is refused when a file holds a function and a vector of f32, on one line or on two', () => {
  const fn = j('f', 'n shade(p: f32) -> f32 {');
  const vec = j('let c: vec', '3<f32> = x;');
  const at = (/** @type {string} */ text) => checkFile('src/a.ts', Buffer.from(text)).map((r) => `${r.line}:${r.rule}`);
  assert.deepEqual(at(`// a\n${fn}\n  ${vec}\n}`), ['2:shader']);
  assert.deepEqual(at(j('f', 'n f(p: vec', '2 <f32>) {}')), ['1:shader']);
  assert.deepEqual(at(`${fn}\n}`), [], 'a function alone, as in Rust');
  assert.deepEqual(at(vec), [], 'a vector alone');
  assert.deepEqual(at(j('f', 'n main() {}\nconst v: Vec', '3<f32> = x;')), [], 'a capital Vec is not WGSL');
});

/* ----------------------------------------------------------------------------- pictures, films, binaries */

test('a .png outside docs/pictures/ is refused, and allowed inside it', () => {
  const outside = run(repo({ 'src/dot.png': PNG_HEAD }));
  assert.equal(outside.code, 1);
  assert.match(outside.text, /src\/dot\.png" .*raster picture/);

  const inside = run(repo({ 'docs/pictures/dot.png': PNG_HEAD }));
  assert.equal(inside.code, 0, inside.text);
  assert.match(inside.text, /nothing refused/);
});

test('every picture, film and archive extension is refused outside docs/pictures/', () => {
  for (const ext of [
    'psd', 'exr', 'hdr', 'ktx2', 'jxl', 'ogv', 'mpg', 'zip', 'MP4', 'webp', 'avif', 'mov',
    'ppm', 'pgm', 'pbm', 'pnm', 'tga', 'qoi', 'ico', 'cur', 'icns',
  ]) {
    assert.ok(rules('x', `site/a.${ext}`).includes('picture'), ext);
    assert.deepEqual(rules('x', `docs/pictures/a.${ext}`), [], ext);
  }
});

test('a picture under another name is known by its first bytes', () => {
  const heads = {
    png: PNG_HEAD,
    jpeg: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x41]),
    gif: Buffer.from(j('GIF', '89a', 'xyz')),
    webp: Buffer.from(j('RI', 'FF', 'abcd', 'WEBPVP8 ')),
    mp4: Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(j('ft', 'yp', 'isom'))]),
    psd: Buffer.from(j('8B', 'PS', 'abc')),
    zip: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]),
  };
  for (const [what, bytes] of Object.entries(heads)) {
    const found = checkFile('src/notes.txt', bytes).map((r) => r.rule);
    assert.ok(found.includes('picture'), what);
    assert.deepEqual(checkFile('docs/pictures/notes.bin', bytes), [], what);
  }
  const renamed = run(repo({ 'src/icon.svg': PNG_HEAD }));
  assert.equal(renamed.code, 1);
  assert.match(renamed.text, /src\/icon\.svg" .*PNG picture by its first bytes/);
});

test('a picture written into text as a data: address is refused outside docs/pictures/', () => {
  const uri = j('data:', 'image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(rules(`.a { background: url("${uri}"); }`, 'src/a.css'), ['picture']);
  assert.deepEqual(rules(j('const f = "DATA:', 'video/mp4;base64,AAAA";')), ['picture']);
  assert.deepEqual(rules(j('<img src="data%3A', 'image%2Fpng%3Bbase64">'), 'src/a.html'), ['picture']);
  assert.deepEqual(rules(`![x](${uri})`, 'docs/pictures/credits.md'), []);
});

test('a data: address written with HTML entities is refused', () => {
  for (const text of [
    j('<img src="data&', 'colon;image/png;base64,AAAA">'),
    j('<img src="data&#', '58;image/png">'),
    j('<img src="data&#', '058;image/png">'),
    j('<img src="data&#', 'x3A;image/png">'),
    j('<video src="data&#', '58video/mp4">'),
  ]) {
    assert.deepEqual(rules(text, 'src/a.html'), ['picture'], text);
  }
});

test('a picture or film written as base64 is known by its first characters', () => {
  const more = 'A'.repeat(40);
  for (const start of [
    j('iVBOR', 'w0KGgo'),
    j('/9', 'j/4'),
    j('R0lG', 'OD'),
    j('Ukl', 'GR'),
    j('AAAA', 'IGZ0', 'eXA'),
    j('AAAA', 'GGZ0', 'eXA'),
    j('AAAA', 'HGZ0', 'eXA'),
  ]) {
    assert.deepEqual(rules(`const b = "${start}${more}";`), ['picture'], start);
    assert.deepEqual(rules(`const b = '${start}${more.slice(1)}';`), [], `${start}, too short to be a picture`);
    assert.deepEqual(rules(`const b = "x${start}${more}";`), [], `${start}, in the middle of other base64`);
    assert.deepEqual(rules(`"${start}${more}"`, 'docs/pictures/a.json'), [], `${start}, under docs/pictures/`);
  }
});

test('a plain-text Netpbm picture is known by its first bytes', () => {
  for (const head of ['P1\n2 2\n0 1\n1 0\n', 'P3\n# a comment\n2 1\n255\n255 0 0 0 0 255\n', 'P6 2 2 255\n', 'P7\nWIDTH 2\n']) {
    assert.ok(rules(head, 'src/a.txt').includes('picture'), head.slice(0, 2));
    assert.deepEqual(rules(head, 'docs/pictures/a.txt'), [], head.slice(0, 2));
  }
  assert.deepEqual(rules('P1 priorities come first.\n', 'docs/plan.md'), []);
  assert.deepEqual(rules('A list: P1\n2 3\n', 'docs/plan.md'), []);
});

test('bytes that are not UTF-8 are refused outside docs/pictures/', () => {
  const latin1 = Buffer.from('const caf\xe9 = 1;\n', 'latin1');
  assert.deepEqual(checkFile('src/a.ts', latin1).map((r) => r.rule), ['binary']);
  assert.deepEqual(checkFile('docs/pictures/a.ts', latin1), []);
  assert.deepEqual(rules('const café = "日本";\n'), [], 'UTF-8 passes');
  assert.deepEqual(checkFile('src/a.ts', Buffer.from('\ufeffconst a = 1;\n')), [], 'a UTF-8 byte order mark passes');
});

test('a NUL byte is refused outside docs/pictures/, and so is UTF-16 text', () => {
  assert.ok(rules('const a = 1;\0').includes('binary'));
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('export const a = 1;\n', 'utf16le')]);
  assert.ok(checkFile('src/a.ts', utf16).map((r) => r.rule).includes('binary'));
  assert.deepEqual(rules('\0', 'docs/pictures/a.bin'), []);
});

test('content is still read in a binary file: a key hidden after a NUL byte is refused', () => {
  const key = j('AK', 'IA', 'ABCDEFGHIJKLMNOP');
  const found = checkFile('docs/pictures/a.png', Buffer.concat([PNG_HEAD, Buffer.from(`\n${key}\n`)]));
  assert.deepEqual(found.map((r) => r.rule), ['secret']);
});

/* ------------------------------------------------------------------------------------------------ secrets */

test('a fake key is refused by the hook, which never prints it', () => {
  const fakeKey = j('AK', 'IA', 'ABCDEFGHIJ', 'KLMNOP');
  const result = run(repo({ 'src/config.ts': `export const key = '${fakeKey}';\n` }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/config\.ts:1" .*access key/);
  assert.doesNotMatch(result.text, new RegExp(fakeKey));
});

test('every kind of key, token and address with a password is refused', () => {
  for (const text of [
    j('-----BEGIN ', 'RSA PRIVATE', ' KEY-----'),
    j('gh', 'p_', 'a1b2c3d4e5f6g7h8i9j0k1l2'),
    j('github', '_pat_', '11ABCDEFG0123456789_abcdef'),
    j('sk-', 'ant-', 'api03-abcdefghijkl'),
    j('sk-', 'proj-', 'Ab3_cD4-eF5gH6iJ7kL8mN9o'),
    j('sk-', 'Ab3cD4eF5gH6iJ7kL8mN9oP0'),
    j('sk', '_live_', '51Habcdefgh1234'),
    j('rk', '_live_', '51Habcdefgh1234'),
    j('pk', '_live_', '51Habcdefgh1234'),
    j('AI', 'za', 'SyA-bcdefghijklmnopqrstuvwxyz0123'),
    j('np', 'm_', 'abcdefghijklmnopqrstuvwxyz0123456789'),
    j('xo', 'xb-', '1234567890-abcdef'),
    j('re', '_', 'Ab12Cd34_Ef56Gh78Ij90Kl12'),
    j('cloudinary', '://123456:abcdef', '@demo'),
    j('mongodb+srv', '://user:pass', '@cluster.example.net/db'),
    j('postgres', '://user', '@db.example.net:5432/x'),
    j('redis', '://:pass', '@cache.example.net:6379'),
    j('https', '://user:secret', '@example.net/a'),
    j('amqp', '://guest:guest', '@queue.example.net'),
    j('https', '://abc:1234', '@example.net/a'),
    j('sk', '_test_', '51Habcdefgh1234'),
    j('rk', '_test_', '51Habcdefgh1234'),
    j('sk-', 'abcdefghijABCDEFGHIJabcdefghijABCDEFGHIJ'),
    j('ey', 'JhbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiIxMjM0In0', '.', 'abcdefghijKLMNOP_-12'),
    j('Authorization: Bear', 'er ', 'abcdefghij0123456789ABCDEFGHIJ.x'),
    j('-----BEGIN ', 'PRIVATE', ' KEY-----'),
    j('-----BEGIN ', 'EC PRIVATE', ' KEY-----'),
    j('-----BEGIN ', 'OPENSSH PRIVATE', ' KEY-----'),
    j('-----BEGIN ', 'PGP PRIVATE', ' KEY BLOCK-----'),
    j('-----BEGIN ', 'ENCRYPTED PRIVATE', ' KEY-----'),
  ]) {
    assert.deepEqual(rules(`const v = "${text}";`), ['secret'], text.slice(0, 8));
  }
});

test('environment files are refused whatever is in them', () => {
  for (const file of ['.env', 'site/.env.local', 'prod.env', 'site/.envrc', '.envrc']) {
    assert.deepEqual(rules('\n', file), ['secret'], file);
  }
});

/* ---------------------------------------------------------------------------------- the guard's own file */

test('the guard passes itself: its patterns are written between its two markers', () => {
  assert.deepEqual(checkFile('scripts/guard.mjs', readFileSync(GUARD)), []);
});

test('the guard is exempt only for its pattern lines, only from the rules that would find themselves', () => {
  const begin = j('// guard: the patterns ', 'begin');
  const end = j('// guard: the patterns ', 'end');
  const shader = j("  { rule: 'shader', pattern: /gl_", 'FragColor/ },');
  const key = j("  { rule: 'k', pattern: 'AK", 'IA', "ABCDEFGHIJKLMNOP' },");
  const at = (/** @type {string[]} */ lines, file = 'scripts/guard.mjs') =>
    checkFile(file, Buffer.from(lines.join('\n'))).map((r) => `${r.line}:${r.rule}`);

  assert.deepEqual(at([begin, shader, end]), []);
  assert.deepEqual(at([begin, shader, end, shader]), ['4:shader'], 'outside the markers');
  assert.deepEqual(at([begin, key, end]), ['2:secret'], 'a key inside the markers');
  assert.deepEqual(at([begin, shader, end, key]), ['4:secret'], 'a key appended after them');
  assert.deepEqual(at([begin, shader, end, begin, shader, end]), ['2:shader', '5:shader'], 'markers twice');
  assert.deepEqual(at([end, shader, begin]), ['2:shader'], 'markers out of order');
  assert.deepEqual(at([begin, shader, end], 'scripts/other.mjs'), ['2:shader'], 'another file');
  assert.deepEqual(at([begin, shader, end], 'src/scripts/guard.mjs'), ['2:shader'], 'another path');
});

test('the exemption holds only for at most 90 lines of data between the markers', () => {
  const begin = j('// guard: the patterns ', 'begin');
  const end = j('// guard: the patterns ', 'end');
  const shader = j("  { rule: 'shader', message: 'it\\'s \"quoted\"', pattern: /gl_", 'FragColor[/\\]]x/giu },');
  const at = (/** @type {string[]} */ lines) =>
    checkFile('scripts/guard.mjs', Buffer.from(lines.join('\n'))).map((r) => `${r.line}:${r.rule}`);

  // Data of every allowed kind: keys, strings with escapes, regular expressions with classes and flags, arrays,
  // objects, line comments and block comments over several lines.
  const data = ['  // a comment', '  /* a block', '     comment */', '  [', shader, "  { a: 'x', b: [\"y\", /z/] },", '  ],'];
  assert.deepEqual(at([begin, ...data, end]), []);

  const filler = Array.from({ length: 89 }, () => "  'x',");
  assert.deepEqual(at([begin, shader, ...filler, end]), [], '90 lines');
  assert.deepEqual(at([begin, shader, ...filler, "  'x',", end]), ['2:shader'], '91 lines');

  for (const code of [
    'const s = run();',
    '  pattern: new RegExp(x),',
    '  ...rules,',
    '  `template ${x}`,',
    "  'a' + 'b',",
    '  (() => 1)(),',
    '  x,',
    "  'never closed,",
    '  /never closed,',
    '  /* never closed',
  ]) {
    assert.deepEqual(at([begin, shader, code, end]), ['2:shader'], code);
  }
});

test('moving the markers to wrap the whole guard exempts nothing', () => {
  const begin = j('// guard: the patterns ', 'begin');
  const end = j('// guard: the patterns ', 'end');
  const shader = j("  'gl_", "FragColor',");
  const real = readFileSync(GUARD, 'utf8').split('\n');
  const own = real.filter((l) => l.trim() !== begin && l.trim() !== end);
  const at = (/** @type {string[]} */ lines) =>
    checkFile('scripts/guard.mjs', Buffer.from(lines.join('\n'))).map((r) => `${r.line}:${r.rule}`);

  // A pattern added inside the real region is exempt...
  const inside = [...real];
  inside.splice(real.findIndex((l) => l.trim() === begin) + 1, 0, shader);
  assert.deepEqual(at(inside), []);
  // ...but with the markers moved to the first and last lines, the same line is refused.
  assert.deepEqual(at([begin, ...own, shader, end]), [`${own.length + 2}:shader`]);
});

/* ------------------------------------------------------------------------- links, submodules, type changes */

test('a symbolic link is refused by the hook, by --all and by --files', () => {
  const make = () => {
    const dir = repo({ 'src/a.ts': 'export {};\n' });
    symlinkSync('../../outside/.env', path.join(dir, 'src/link'));
    sh(dir, 'add', '-A');
    return dir;
  };
  for (const args of [[], ['--all'], ['--files', 'src/link']]) {
    const result = run(make(), args);
    assert.equal(result.code, 1, args.join(' '));
    assert.match(result.text, /src\/link" .*symbolic link/, args.join(' '));
  }
});

test('.gitmodules and a submodule entry are refused', () => {
  assert.deepEqual(rules('[submodule "x"]\n\tpath = x\n', '.gitmodules'), ['link']);

  const dir = repo({ 'src/a.ts': 'export {};\n' });
  sh(dir, 'commit', '-q', '-m', 'base');
  const head = sh(dir, 'rev-parse', 'HEAD');
  sh(dir, 'update-index', '--add', '--cacheinfo', `160000,${head},vendor/x`);
  const result = run(dir);
  assert.equal(result.code, 1);
  assert.match(result.text, /vendor\/x" .*submodule/);
});

test('--diff reads a file whose type changed, from a link to a file with a key in it', () => {
  const dir = repo({ 'src/a.ts': 'export {};\n' });
  symlinkSync('a.ts', path.join(dir, 'src/b.ts'));
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'base');
  const base = sh(dir, 'rev-parse', 'HEAD');
  rmSync(path.join(dir, 'src/b.ts'));
  write(dir, { 'src/b.ts': j('export const k = "AK', 'IA', 'ABCDEFGHIJKLMNOP";\n') });
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'change');
  assert.equal(sh(dir, 'diff', '--name-status', `${base}...HEAD`), 'T\tsrc/b.ts');
  const result = run(dir, ['--diff', base]);
  assert.equal(result.code, 1, result.text);
  assert.match(result.text, /src\/b\.ts:1" .*access key/);
});

/* ---------------------------------------------------------------- reading a commit it never checks out */

/** A repository with a clean base commit and a second commit, on a side branch, that holds a key. */
function pullRequest() {
  const dir = repo({ 'src/a.ts': 'export {};\n' });
  sh(dir, 'commit', '-q', '-m', 'base');
  const base = sh(dir, 'rev-parse', 'HEAD');
  sh(dir, 'checkout', '-q', '-b', 'change');
  write(dir, { 'src/b.ts': j('export const k = "AK', 'IA', 'ABCDEFGHIJKLMNOP";\n') });
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'change');
  const head = sh(dir, 'rev-parse', 'HEAD');
  sh(dir, 'checkout', '-q', base);
  return { dir, base, head };
}

test('--tree reads every file of a commit from git, not from the disk', () => {
  const { dir, head } = pullRequest();
  // The disk holds the clean base; the key is only in the commit.
  const result = run(dir, ['--tree', head]);
  assert.equal(result.code, 1, result.text);
  assert.match(result.text, /2 files in commit [0-9a-f]{12}/);
  assert.match(result.text, /src\/b\.ts:1" .*access key/);

  // And the other way round: a key on the disk that no commit holds is not read.
  const clean = pullRequest();
  write(clean.dir, { 'src/c.ts': j('export const k = "AK', 'IA', 'ABCDEFGHIJKLMNOP";\n') });
  const base = run(clean.dir, ['--tree', clean.base]);
  assert.equal(base.code, 0, base.text);
  assert.match(base.text, /1 file in commit [0-9a-f]{12}: nothing refused/);
});

test('--diff <base> <head> reads the changes between two commits, neither of them checked out', () => {
  const { dir, base, head } = pullRequest();
  const result = run(dir, ['--diff', base, head]);
  assert.equal(result.code, 1, result.text);
  assert.match(result.text, /1 file changed since [0-9a-f]+/);
  assert.match(result.text, /src\/b\.ts:1" .*access key/);
});

test('--tree and --diff refuse a ref that looks like an option, or that names no commit', () => {
  for (const args of [['--tree'], ['--tree', '--output=x'], ['--diff', '-p'], ['--tree', 'no-such-ref'], ['--diff', 'HEAD', '--x']]) {
    const { dir } = pullRequest();
    const result = run(dir, args);
    assert.equal(result.code, 2, `${args.join(' ')}: ${result.text}`);
    assert.match(result.text, /The guard could not run/);
  }
});

/* ------------------------------------------------------------------------------------------- clean files */

test('clean files pass, by the hook, by --all and by --diff', () => {
  const clean = {
    'src/index.ts': '// A value that scrubs, keys and undoes as one step.\nexport const step = 1;\n',
    'docs/readme.md': 'Plain words, a postgres://localhost/x address without a user.\n',
    'src/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M2 8h12"/></svg>\n',
  };
  const staged = run(repo(clean));
  assert.equal(staged.code, 0, staged.text);
  assert.match(staged.text, /The guard read 3 staged files: nothing refused\./);

  const all = run(repo(clean), ['--all']);
  assert.equal(all.code, 0, all.text);
  assert.match(all.text, /3 tracked files/);

  const dir = repo({ 'a.md': 'a\n' });
  sh(dir, 'commit', '-q', '-m', 'base');
  const base = sh(dir, 'rev-parse', 'HEAD');
  write(dir, clean);
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-q', '-m', 'change');
  const diff = run(dir, ['--diff', base]);
  assert.equal(diff.code, 0, diff.text);
  assert.match(diff.text, /3 files changed since/);
});

test('ordinary TypeScript, CSS and prose are not refused', () => {
  const ordinary = [
    'for (const x of y) total += x;',
    "for (const key in record) if ('x' in record) out.push(key);",
    'type Ease = { in: number; out: number };',
    "export const fade = 'in out';",
    'const inFloat = 1, outInt = 2;',
    'function main(): void { return; }',
    'const main = (): void => {};',
    'export function play(): void {}',
    'const precision = 2; // the precision of a float',
    'const skeleton = "sk-row";',
    'const desk = "task-list-item-checkbox-group";',
    'const re_draw = true;',
    'npm view @pop-ui/core',
    '@layer pop-ui { @layer reset, tokens, base, components; }',
    '@media (pointer: coarse) { .row { block-size: 44px; } }',
    '@container (inline-size > 360px) {}',
    'const t = texture; const v = version2d;',
    'A value goes in, then out: in float time it settles.',
    'Fit it in 390 px; let the uniform grid hold its rows.',
    'https://github.com/mikepro4/pop-ui and git+https://github.com/x/y.git',
    'http://localhost:4391/a?b=c and ssh://deploy@buildhost:22/x/y',
    'const binding = group(1); const vertex = 2;',
    'var x = 1; // var <uniformity> is not WGSL',
    // Built from pieces: the guard before this change refused these phrases, and CI runs the base's guard.
    j('Colours are stored in', ' float form, then rounded.'),
    j('Keys live in', ' int arrays, one per channel.'),
    j('The value goes out', ' float-wise; in', ' int steps,'),
    'const skin = "sk-abcdefghij";',
    'const header = `Bearer ${token}`;',
    'A bearer token is sent with each request.',
    j("new URL('https", "://abc:xyz", "@example.com'); // a placeholder of documentation"),
    'const pub = "pk_test_abcdefgh";',
    'const b64 = "SGVsbG8sIHRoaXMgaXMgcGxhaW4gdGV4dCB3cml0dGVuIGFzIGJhc2U2NA==";',
    'fn main() { let v = Vec::new(); }',
    'const path = "/9j/4";',
  ];
  for (const line of ordinary) {
    assert.deepEqual(rules(line), [], line);
  }
});

test('the type definitions installed with the dev dependencies are not refused (a smoke test of false refusals)', () => {
  const root = fileURLToPath(new URL('../node_modules/', import.meta.url));
  /** @type {string[]} */
  const files = [];
  const walk = (/** @type {string} */ dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && /\.[cm]?ts$/.test(e.name)) files.push(full);
    }
  };
  for (const dir of ['typescript', '@typescript', '@types/node', 'undici-types']) walk(path.join(root, dir));
  if (files.length === 0) return;
  const refused = files.flatMap((f) => checkFile(path.relative(root, f), readFileSync(f)).map((r) => `${r.file}:${r.line} ${r.rule}`));
  assert.deepEqual(refused, [], `${refused.length} of ${files.length} files`);
});

test('a path with a control character is refused, and every path is printed escaped', () => {
  for (const file of ['src/a\nb.ts', 'src/tab\there.ts', 'src/esc\u001b[31m.ts', 'src/del\u007f.ts'])
    assert.deepEqual(checkFile(file, Buffer.from('export {};\n')).map((r) => r.rule), ['path'], JSON.stringify(file));
  assert.deepEqual(checkFile('src/plain name.ts', Buffer.from('export {};\n')), []);
  const dir = repo({ 'src/fine.ts': 'export {};\n' });
  writeFileSync(path.join(dir, 'src', 'bad\n::error::x.ts'), 'export {};\n');
  sh(dir, 'add', '-A');
  const result = run(dir);
  assert.equal(result.code, 1, result.text);
  assert.match(result.text, /"src\/bad\\n::error::x\.ts" .*control character/);
  assert.ok(!result.text.split('\n').some((line) => line.startsWith('::error::')), 'no line of the log starts with a runner command');
});
