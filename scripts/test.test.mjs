// Tests of the test runner. Each fixture is written into a fresh temporary folder while the tests run, so no glob of
// `npm test` ever picks one up. The fixture that grows allocates 64 MB every 50 ms and stops itself at 1.5 GB, so even
// a runner that failed to stop it could not hurt the machine; it is run under a cap of 300 MB. The three that hold
// 150 MB each end by themselves after five seconds; they are run under a total cap of 300 MB.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_FILES, PRELOAD, fileOf, nodeArgs, parsePs, totalFrom } from './test.mjs';

const RUNNER = fileURLToPath(new URL('./test.mjs', import.meta.url));
const watched = process.platform !== 'win32' && spawnSync('ps', ['-o', 'pid=', '-p', String(process.pid)]).status === 0;

/**
 * Writes fixture test files into a fresh folder and runs the runner on them, with the options after the files as a
 * person would type them; then removes the folder. A single body is written as fixture.test.mjs.
 */
function runFixture(/** @type {string | Record<string, string>} */ bodies, /** @type {Record<string, string>} */ env = {}, /** @type {string[]} */ options = []) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-runner-'));
  const files = Object.entries(typeof bodies === 'string' ? { 'fixture.test.mjs': bodies } : bodies).map(([name, body]) => {
    const file = path.join(dir, name);
    writeFileSync(file, body);
    return file;
  });
  // A runner started from inside a test would otherwise inherit the marker that makes `node --test` report to a parent.
  const { NODE_TEST_CONTEXT: _, POP_UI_TEST_MEMORY_MB: __, POP_UI_TEST_TOTAL_MB: ___, ...outer } = process.env;
  const started = Date.now();
  const out = spawnSync(process.execPath, [RUNNER, ...files, ...options], { cwd: dir, env: { ...outer, ...env }, encoding: 'utf8', timeout: 30_000 });
  const ms = Date.now() - started;
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, stdout: out.stdout, stderr: out.stderr, ms };
}

const PASSES = `import { test } from 'node:test';\ntest('one and one', () => { if (1 + 1 !== 2) throw new Error('no'); });\n`;
const FAILS = `import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('two numbers', () => assert.equal(1, 2));\n`;
const HOLDS = `import { test } from 'node:test';
test('holds 150 MB for five seconds', async () => {
  const held = Buffer.alloc(150 * 1024 * 1024, 1);
  await new Promise((done) => setTimeout(done, 5000));
  if (held[0] !== 1) throw new Error('lost');
});
`;
// Imports nothing but node:test and node:assert: only the runner's preload can keep this failure short.
const GRAPHS = `import { test } from 'node:test';
import assert from 'node:assert';
function graph(mark) {
  const heads = [];
  for (let chain = 0; chain < 1000; chain += 1) {
    let next = null;
    for (let i = 99; i >= 0; i -= 1) next = { id: chain * 100 + i, value: chain * 100 + i, next };
    heads.push(next);
  }
  heads[999].value = mark;
  return { heads };
}
test('two graphs of 100,000 objects', () => {
  const one = graph(1);
  const two = graph(2);
  const started = performance.now();
  try {
    assert.deepStrictEqual(one, two);
  } finally {
    console.log('took ' + Math.round(performance.now() - started) + ' ms');
  }
});
`;
const NAMED = `import { test } from 'node:test';
test('first', () => console.log('ran first'));
test('second', () => console.log('ran second'));
`;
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
  assert.match(out.stderr, /stopped\. The test process of .*fixture\.test\.mjs held [\d,]+ MB, over the cap of 300 MB for one process \(POP_UI_TEST_MEMORY_MB changes it\)/);
  assert.match(out.stderr, /too large to print \(a DOM element, an event, a React element, a large object or string\)/);
  assert.match(out.stderr, /same\(\)/);
  // The fixture would end by itself at 1.5 GB after about 1.2 s; it was stopped well before.
  assert.doesNotMatch(out.stdout, /pass 1/);
});

test('processes that together pass the total cap are killed, each under the cap of one, and the run says which cap', { skip: !watched && 'no ps here' }, () => {
  const out = runFixture({ 'a.test.mjs': HOLDS, 'b.test.mjs': HOLDS, 'c.test.mjs': HOLDS }, { POP_UI_TEST_TOTAL_MB: '300' }, ['--test-concurrency=3']);
  assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
  assert.match(out.stderr, /stopped\. The \d+ test processes together held [\d,]+ MB, over the total cap of 300 MB \(POP_UI_TEST_TOTAL_MB changes it\); the largest was the test process of .*[abc]\.test\.mjs, with [\d,]+ MB\./);
  assert.doesNotMatch(out.stderr, /for one process/);
  // The fixtures would end by themselves after five seconds; they were stopped well before.
  assert.ok(out.ms < 5000, `the run took ${out.ms} ms`);
  assert.doesNotMatch(out.stdout, /pass 3/);
});

test('the preload: a file that imports only node:test and node:assert fails two 100,000-object graphs fast and short', () => {
  const out = runFixture(GRAPHS, { POP_UI_TEST_MEMORY_MB: '1024' });
  assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
  assert.doesNotMatch(out.stderr, /stopped/);
  assert.match(out.stdout, /fail 1/);
  assert.match(out.stdout, /expected Object\{1 key\}, got Object\{1 key\} \(not deeply equal; too large to print/);
  const took = Number(/took (\d+) ms/.exec(out.stdout)?.[1]);
  assert.ok(took < 250, `the failure took ${took} ms`);
});

test('options typed after the files reach node: a name pattern picks its test', () => {
  const out = runFixture(NAMED, {}, ['--test-name-pattern=second']);
  assert.equal(out.code, 0, out.stderr);
  assert.match(out.stdout, /ran second/);
  assert.doesNotMatch(out.stdout, /ran first/);
});

test('a cap that is not a number of megabytes is refused before anything runs', () => {
  const out = runFixture(PASSES, { POP_UI_TEST_MEMORY_MB: 'lots' });
  assert.equal(out.code, 1);
  assert.match(out.stderr, /POP_UI_TEST_MEMORY_MB must be a number of megabytes above 0, not "lots"/);
  assert.doesNotMatch(out.stdout, /one and one/);
  const total = runFixture(PASSES, { POP_UI_TEST_TOTAL_MB: '-1' });
  assert.equal(total.code, 1);
  assert.match(total.stderr, /POP_UI_TEST_TOTAL_MB must be a number of megabytes above 0, not "-1"/);
});

test('the total cap is three times the cap of one process unless it is set', () => {
  assert.equal(totalFrom({}), 6144);
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: '1000' }), 3000);
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: '1000', POP_UI_TEST_TOTAL_MB: '2500' }), 2500);
});

test('the preload comes first, then the options, then the files given or the default files', () => {
  const preload = `--import=${PRELOAD}`;
  assert.match(PRELOAD, /^file:.*\/scripts\/bounded-assert\.mjs$/);
  assert.deepEqual(nodeArgs([]), ['--test', preload, ...DEFAULT_FILES]);
  assert.deepEqual(nodeArgs(['--test-name-pattern=letters']), ['--test', preload, '--test-name-pattern=letters', ...DEFAULT_FILES]);
  assert.deepEqual(nodeArgs(['src/react/a.test.ts', '--test-name-pattern=letters']), ['--test', preload, '--test-name-pattern=letters', 'src/react/a.test.ts']);
});

test('ps is read one process a line, and the file is the last word after the options', () => {
  const rows = parsePs('  101   100  20480 node --import=file:///x/scripts/bounded-assert.mjs --test-timeout=0 src/a b.test.ts\n  100   100 51200 node --test\n');
  assert.deepEqual(rows.map((row) => [row.pid, row.pgid, row.rssKb]), [[101, 100, 20480], [100, 100, 51200]]);
  assert.equal(fileOf(rows[0]?.command ?? ''), 'src/a b.test.ts');
  assert.equal(fileOf(rows[1]?.command ?? ''), undefined);
});
