// Tests of the guard. Every file they check is made in a fresh temporary folder while the tests run: no picture and
// no key, not even a fake one, is ever committed. The strings the guard refuses are put together from pieces here,
// so that this file itself passes the guard.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFile } from './guard.mjs';

const GUARD = fileURLToPath(new URL('./guard.mjs', import.meta.url));

const PRIVATE_SCOPE = ['@', 'pop', 'pp', '/'].join('');
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

/** Makes a fresh git repository with the given files, all staged. */
function repo(/** @type {Record<string, string | Buffer>} */ files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-guard-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  for (const [name, body] of Object.entries(files)) {
    const full = path.join(dir, name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, body);
  }
  execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

/** Runs the guard as the hook does (staged files) or as CI does (--all), in the given folder. */
function run(/** @type {string} */ dir, /** @type {string[]} */ args = []) {
  const out = spawnSync(process.execPath, [GUARD, ...args], { cwd: dir, encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, text: `${out.stdout}${out.stderr}` };
}

test('a file that imports a package of the private repository is refused, with its file and line', () => {
  const body = `// a demo\nimport x from "${PRIVATE_SCOPE}engines";\nexport default x;\n`;
  const result = run(repo({ 'src/demo.ts': body }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/demo\.ts:2 .*private repository/);
});

test('require, a dynamic import and export-from of the private scope are refused too', () => {
  for (const line of [
    `const x = require('${PRIVATE_SCOPE}schema');`,
    `const x = await import('${PRIVATE_SCOPE}motion');`,
    `export { y } from '${PRIVATE_SCOPE}ui';`,
  ]) {
    assert.equal(checkFile('src/a.ts', Buffer.from(line)).length, 1, line);
  }
});

test('a .glsl file is refused, and so is shader source inside a script', () => {
  const result = run(repo({ 'src/glow.glsl': 'void main() {}\n' }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/glow\.glsl .*shader file/);

  const inline = ['const s = `', 'void main() { gl_', 'FragColor = vec4(1.0); }`;'].join('');
  assert.equal(checkFile('src/s.ts', Buffer.from(inline))[0]?.rule, 'shader');
  assert.equal(checkFile('src/s.wgsl', Buffer.from('\n'))[0]?.rule, 'shader');
});

test('a .png outside docs/pictures/ is refused, and allowed inside it', () => {
  const outside = run(repo({ 'src/dot.png': PNG_HEAD }));
  assert.equal(outside.code, 1);
  assert.match(outside.text, /src\/dot\.png .*raster picture/);

  const inside = run(repo({ 'docs/pictures/dot.png': PNG_HEAD }));
  assert.equal(inside.code, 0, inside.text);
  assert.match(inside.text, /nothing refused/);

  assert.equal(checkFile('site/film.MP4', Buffer.alloc(4))[0]?.rule, 'picture');
});

test('a fake key is refused, and an .env file whatever is in it', () => {
  const fakeKey = ['AKIA', 'ABCDEFGHIJ', 'KLMNOP'].join('');
  const result = run(repo({ 'src/config.ts': `export const key = '${fakeKey}';\n` }));
  assert.equal(result.code, 1);
  assert.match(result.text, /src\/config\.ts:1 .*access key/);
  assert.doesNotMatch(result.text, new RegExp(fakeKey), 'the guard never prints what it found');

  const others = [
    ['-----BEGIN ', 'RSA PRIVATE', ' KEY-----'],
    ['gh', 'p_', 'a1b2c3d4e5f6g7h8i9j0k1l2'],
    ['sk-', 'ant-', 'api03-abcdefghijkl'],
    ['xo', 'xb-', '1234567890-abcdef'],
    ['re', '_', 'Ab12Cd34_Ef56Gh78Ij90Kl12'],
    ['mongodb+srv', '://user:pass', '@cluster.example.net/db'],
    ['postgres', '://user:pass', '@db.example.net:5432/x'],
    ['redis', '://:pass', '@cache.example.net:6379'],
  ].map((parts) => parts.join(''));
  for (const text of others) {
    assert.equal(checkFile('src/x.ts', Buffer.from(`const v = "${text}";`))[0]?.rule, 'secret', text.slice(0, 6));
  }
  assert.equal(checkFile('.env', Buffer.from('\n'))[0]?.rule, 'secret');
  assert.equal(checkFile('site/.env.local', Buffer.from('\n'))[0]?.rule, 'secret');
});

test('a clean file passes, by the hook and by --all', () => {
  const clean = {
    'src/index.ts': '// A value that scrubs, keys and undoes as one step.\nexport const step = 1;\n',
    'docs/readme.md': 'Plain words, a postgres://localhost/x address without a user, and an @fragment-free page.\n',
    'src/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M2 8h12"/></svg>\n',
  };
  const staged = run(repo(clean));
  assert.equal(staged.code, 0, staged.text);
  assert.match(staged.text, /The guard read 3 staged files: nothing refused\./);

  const all = run(repo(clean), ['--all']);
  assert.equal(all.code, 0, all.text);
  assert.match(all.text, /3 tracked files/);
});

test('words that only resemble the patterns are not refused', () => {
  for (const line of [
    'const precision = 2; // precision of a float',
    'const skeleton = "sk-row";',
    'see the @vertex-free notes',
    'const re_draw = true;',
    'npm view @pop-ui/core',
  ]) {
    assert.deepEqual(checkFile('src/a.ts', Buffer.from(line)), [], line);
  }
});

test('the guard does not read its own pattern definitions, and only those', () => {
  const definitions = `const p = /${PRIVATE_SCOPE}/;\n`;
  assert.deepEqual(checkFile('scripts/guard.mjs', Buffer.from(definitions)), []);
  assert.equal(checkFile('scripts/other.mjs', Buffer.from(definitions)).length, 1);
  assert.equal(checkFile('src/scripts/guard.mjs', Buffer.from(definitions)).length, 1);
});
