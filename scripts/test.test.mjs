// Tests of the test runner. Each fixture is written into a fresh temporary folder while the tests run, so no glob of
// `npm test` ever picks one up. The fixture that grows allocates 64 MB every 50 ms and stops itself at 1.5 GB, so even
// a runner that failed to stop it could not hurt the machine; it is run under a cap of 300 MB.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_FILES, fileOf, nodeArgs, parsePs } from './test.mjs';

const RUNNER = fileURLToPath(new URL('./test.mjs', import.meta.url));
const watched = process.platform !== 'win32' && spawnSync('ps', ['-o', 'pid=', '-p', String(process.pid)]).status === 0;

/** Writes one fixture test file into a fresh folder and runs the runner on it; then removes the folder. */
function runFixture(/** @type {string} */ body, /** @type {Record<string, string>} */ env = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-runner-'));
  const file = path.join(dir, 'fixture.test.mjs');
  writeFileSync(file, body);
  // A runner started from inside a test would otherwise inherit the marker that makes `node --test` report to a parent.
  const { NODE_TEST_CONTEXT: _, ...outer } = process.env;
  const started = Date.now();
  const out = spawnSync(process.execPath, [RUNNER, file], { cwd: dir, env: { ...outer, ...env }, encoding: 'utf8', timeout: 30_000 });
  const ms = Date.now() - started;
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, stdout: out.stdout, stderr: out.stderr, ms };
}

const PASSES = `import { test } from 'node:test';\ntest('one and one', () => { if (1 + 1 !== 2) throw new Error('no'); });\n`;
const FAILS = `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('two numbers', () => assert.equal(1, 2));\n`;
const GROWS = `import { test } from 'node:test';
test('grows', async () => {
  const held = [];
  while (held.length * 64 < 1536) {
    held.push(Buffer.alloc(64 * 1024 * 1024, 1));
    await new Promise((done) => setTimeout(done, 50));
  }
});
`;

test('a run that passes exits 0 and prints the runner’s usual lines', () => {
  const out = runFixture(PASSES);
  assert.equal(out.code, 0, out.stderr);
  assert.match(out.stdout, /one and one/);
  assert.match(out.stdout, /pass 1/);
  assert.match(out.stdout, /fail 0/);
  assert.doesNotMatch(out.stderr, /stopped/);
});

test('a run that fails passes the exit code and the failure through, and is not taken for one over the cap', () => {
  const out = runFixture(FAILS);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /fail 1/);
  assert.match(out.stdout, /strictly equal/);
  assert.doesNotMatch(out.stderr, /stopped/);
});

test('a test process that grows past the cap is killed, the run exits 1 and says which file and why', { skip: !watched && 'no ps here' }, () => {
  const out = runFixture(GROWS, { POP_UI_TEST_MEMORY_MB: '300' });
  assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
  assert.match(out.stderr, /stopped\. The test process of .*fixture\.test\.mjs held [\d,]+ MB, over the cap of 300 MB/);
  assert.match(out.stderr, /too large to print \(a DOM element, an event, a React element\)/);
  assert.match(out.stderr, /same\(\)/);
  // The fixture would end by itself at 1.5 GB after about 1.2 s; it was stopped well before.
  assert.doesNotMatch(out.stdout, /pass 1/);
});

test('a cap that is not a number of megabytes is refused before anything runs', () => {
  const out = runFixture(PASSES, { POP_UI_TEST_MEMORY_MB: 'lots' });
  assert.equal(out.code, 1);
  assert.match(out.stderr, /POP_UI_TEST_MEMORY_MB must be a number of megabytes above 0, not "lots"/);
  assert.doesNotMatch(out.stdout, /one and one/);
});

test('with no file, the default files are run; files and options are given on unchanged', () => {
  assert.deepEqual(nodeArgs([]), ['--test', ...DEFAULT_FILES]);
  assert.deepEqual(nodeArgs(['--test-name-pattern=letters']), ['--test', '--test-name-pattern=letters', ...DEFAULT_FILES]);
  assert.deepEqual(nodeArgs(['src/react/a.test.ts', '--test-name-pattern=letters']), ['--test', 'src/react/a.test.ts', '--test-name-pattern=letters']);
});

test('ps is read one process a line, and the file is the last word after the options', () => {
  const rows = parsePs('  101   100  20480 node --test-isolation=process --test-timeout=0 src/a b.test.ts\n  100   100 51200 node --test\n');
  assert.deepEqual(rows.map((row) => [row.pid, row.pgid, row.rssKb]), [[101, 100, 20480], [100, 100, 51200]]);
  assert.equal(fileOf(rows[0]?.command ?? ''), 'src/a b.test.ts');
  assert.equal(fileOf(rows[1]?.command ?? ''), undefined);
});
