// Tests of the test runner. Each fixture is written into a fresh temporary folder while the tests run, so no glob of
// `npm test` ever picks one up. The fixture that grows allocates 64 MB every 50 ms and stops itself at 1.5 GB, so even
// a runner that failed to stop it could not hurt the machine; it is run under a cap of 300 MB. The three that hold
// 150 MB each end by themselves after five seconds; they are run under a total cap of 300 MB. The one whose runner is
// killed outright holds 150 MB and ends by itself after ten seconds.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir, totalmem } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_FILES, PRELOAD, REPORTERS, SENTINEL, capFrom, fileOf, nodeArgs, parsePs, totalFrom, wholeFile } from './test.mjs';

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
  const started = Date.now();
  const out = spawnSync(process.execPath, [RUNNER, ...files, ...options], { cwd: dir, env: { ...outerEnv(), ...env }, encoding: 'utf8', timeout: 30_000 });
  const ms = Date.now() - started;
  const marks = readMarks(dir);
  rmSync(dir, { recursive: true, force: true });
  return { code: out.status, stdout: out.stdout, stderr: out.stderr, ms, pid: out.pid ?? 0, marks };
}

/** The environment for a runner started from a test, without the marker that makes `node --test` report to a parent. */
function outerEnv() {
  const { NODE_TEST_CONTEXT: _, POP_UI_TEST_MEMORY_MB: __, POP_UI_TEST_TOTAL_MB: ___, ...outer } = process.env;
  return outer;
}

/** What a fixture wrote about itself: its pid and its parent's (the `node --test` process, which leads the group). */
function readMarks(/** @type {string} */ dir) {
  const file = path.join(dir, 'marks.txt');
  if (!existsSync(file)) return undefined;
  const [pid, pgid] = readFileSync(file, 'utf8').trim().split(' ').map(Number);
  return { pid: /** @type {number} */ (pid), pgid: /** @type {number} */ (pgid) };
}

/** True while a process (or, with a negative id, a group) exists. */
function exists(/** @type {number} */ id) {
  try {
    process.kill(id, 0);
    return true;
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === 'EPERM';
  }
}

/** The pids of the sentinels started by the runner `runner`. */
function sentinelsOf(/** @type {number} */ runner) {
  const out = spawnSync('ps', ['-A', '-ww', '-o', 'pid=,command='], { encoding: 'utf8' }).stdout;
  return out
    .split('\n')
    .filter((line) => line.includes(`${SENTINEL} ${runner} `))
    .map((line) => Number(line.trim().split(' ')[0]));
}

/** Waits until `done()` is true or `ms` have passed; says which. */
async function within(/** @type {number} */ ms, /** @type {() => boolean} */ done) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (done()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return done();
}

/** A fixture's first line: it writes its pid and its parent's beside itself. */
const MARK = `import { writeFileSync } from 'node:fs';\nwriteFileSync(new URL('./marks.txt', import.meta.url), process.pid + ' ' + process.ppid);\n`;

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
// Holds 150 MB and ends by itself after ten seconds.
const HOLDS_LONG = `import { test } from 'node:test';
test('holds 150 MB for ten seconds', async () => {
  const held = Buffer.alloc(150 * 1024 * 1024, 1);
  await new Promise((done) => setTimeout(done, 10000));
  if (held[0] !== 1) throw new Error('lost');
});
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

test('a run that passes exits 0 and prints the runner’s usual lines, and leaves no sentinel behind', async () => {
  const out = runFixture(PASSES);
  assert.equal(out.code, 0, out.stderr);
  assert.match(out.stdout, /one and one/);
  assert.match(out.stdout, /pass 1/);
  assert.match(out.stdout, /fail 0/);
  assert.doesNotMatch(out.stderr, /stopped/);
  assert.ok(await within(2000, () => sentinelsOf(out.pid).length === 0), 'the sentinel ended with the run');
});

test('a run that fails passes the exit code and the failure through, and is not taken for one over the cap', () => {
  const out = runFixture(FAILS);
  assert.equal(out.code, 1);
  assert.match(out.stdout, /fail 1/);
  assert.match(out.stdout, /strictly equal/);
  assert.doesNotMatch(out.stderr, /stopped/);
});

test('a test process that grows past the cap is killed, the run exits 1 and says which file and why, and no process of its group is left', { skip: !watched && 'no ps here' }, async () => {
  const out = runFixture(MARK + GROWS, { POP_UI_TEST_MEMORY_MB: '300' });
  assert.ok(out.marks, 'the fixture ran');
  const { pid, pgid } = out.marks;
  assert.ok(await within(1000, () => !exists(pid) && !exists(-pgid)), 'a process of the group is still alive');
  assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
  assert.match(out.stderr, /stopped\. The test process of .*fixture\.test\.mjs held [\d,]+ MB, over the cap of 300 MB for one process \(POP_UI_TEST_MEMORY_MB changes it\)/);
  assert.match(out.stderr, /too large to print \(a DOM element, an event, a React element, a large object or string\)/);
  assert.match(out.stderr, /same\(\)/);
  // The fixture would end by itself at 1.5 GB after about 1.2 s; it was stopped well before.
  assert.doesNotMatch(out.stdout, /pass 1/);
});

/**
 * A `ps` put before the real one on the path: it writes down what it was asked and passes it on, with a line of a process
 * that is none of the run's and holds far more than any cap. It knows `-g`, or refuses it, or knows it `once`: from then on
 * it names nobody, as when the group has gone.
 */
function withPs(/** @type {boolean | 'once'} */ knowsGroups, /** @type {(env: Record<string, string>) => void} */ work) {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-ps-'));
  const asked = path.join(dir, 'asked.txt');
  const real = spawnSync('sh', ['-c', 'command -v ps'], { encoding: 'utf8' }).stdout.trim();
  const refuses = knowsGroups === true ? '' : `if [ "$1" = -g ]${knowsGroups === 'once' ? ` && [ "$(grep -c -e -g '${asked}')" -gt 1 ]` : ''}; then exit 1; fi\n`;
  writeFileSync(path.join(dir, 'ps'), `#!/bin/sh\necho "$1" >> '${asked}'\n${refuses}if [ "$1" != -ww ]; then echo '1 1 99999999 node other.test.mjs'; fi\nexec ${real} "$@"\n`);
  chmodSync(path.join(dir, 'ps'), 0o755);
  try {
    work({ PATH: `${dir}${path.delimiter}${process.env['PATH'] ?? ''}` });
    return readFileSync(asked, 'utf8').trim().split('\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('ps is asked for the test group alone, never for every process on the machine, and the cap holds by that reading', { skip: !watched && 'no ps here' }, () => {
  const asked = withPs(true, (env) => {
    const out = runFixture(MARK + GROWS, { ...env, POP_UI_TEST_MEMORY_MB: '300' });
    assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
    assert.match(out.stderr, /The test process of .*fixture\.test\.mjs held [\d,]+ MB, over the cap of 300 MB for one process/);
  });
  assert.ok(asked.includes('-g'), asked.join(' '));
  assert.ok(!asked.includes('-A'), asked.join(' '));
});

test('where ps does not know a group, every process is read, and the cap holds all the same', { skip: !watched && 'no ps here' }, () => {
  const asked = withPs(false, (env) => {
    const out = runFixture(MARK + GROWS, { ...env, POP_UI_TEST_MEMORY_MB: '300' });
    assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
    assert.match(out.stderr, /The test process of .*fixture\.test\.mjs held [\d,]+ MB, over the cap of 300 MB for one process/);
  });
  assert.ok(asked.includes('-A'), asked.join(' '));
});

test('a group that has gone while it was read is not looked for among every process', { skip: !watched && 'no ps here' }, () => {
  const asked = withPs('once', (env) => {
    const out = runFixture(PASSES.replace('() => {', 'async () => { await new Promise((done) => setTimeout(done, 1500));'), env);
    assert.equal(out.code, 0, `${out.stdout}${out.stderr}`);
  });
  assert.ok(asked.filter((which) => which === '-g').length > 1, asked.join(' '));
  assert.ok(!asked.includes('-A'), asked.join(' '));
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

test('a runner killed outright (SIGKILL) leaves nothing running: its sentinel stops the group within two seconds, then ends', { skip: !watched && 'no ps here' }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-runner-'));
  const file = path.join(dir, 'fixture.test.mjs');
  writeFileSync(file, MARK + HOLDS_LONG);
  const runner = spawn(process.execPath, [RUNNER, file], { cwd: dir, env: outerEnv(), stdio: 'ignore' });
  const ended = new Promise((resolve) => runner.on('exit', resolve));
  try {
    assert.ok(await within(10_000, () => readMarks(dir) !== undefined), 'the fixture did not start');
    const { pid, pgid } = /** @type {{ pid: number, pgid: number }} */ (readMarks(dir));
    const runnerPid = /** @type {number} */ (runner.pid);
    assert.ok(await within(2000, () => sentinelsOf(runnerPid).length === 1), 'the runner started one sentinel');
    runner.kill('SIGKILL');
    await ended;
    const started = Date.now();
    assert.ok(await within(2000, () => !exists(pid) && !exists(-pgid)), 'the test group outlived its runner');
    assert.ok(await within(2000 - (Date.now() - started), () => sentinelsOf(runnerPid).length === 0), 'the sentinel outlived the group');
  } finally {
    runner.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the preload: a file that imports only node:test and node:assert fails two 100,000-object graphs fast and short', () => {
  const out = runFixture(GRAPHS, { POP_UI_TEST_MEMORY_MB: '1024' });
  assert.equal(out.code, 1, `${out.stdout}${out.stderr}`);
  assert.doesNotMatch(out.stderr, /stopped/);
  assert.match(out.stdout, /fail 1/);
  assert.match(out.stdout, /expected Object\{1 key\}, got Object\{1 key\} \(not deeply equal; too large to print/);
  const took = Number(/took (\d+) ms/.exec(out.stdout)?.[1]);
  assert.ok(took < 2000, `the failure took ${took} ms`);
});

test('options typed after the files reach node: a name pattern picks its test, with "=" or with a space', () => {
  for (const options of [['--test-name-pattern=second'], ['--test-name-pattern', 'second']]) {
    const out = runFixture(NAMED, {}, options);
    assert.equal(out.code, 0, out.stderr);
    assert.match(out.stdout, /ran second/);
    assert.doesNotMatch(out.stdout, /ran first/);
  }
  const bare = runFixture(NAMED, {}, ['--test-name-pattern']);
  assert.equal(bare.code, 1);
  assert.match(bare.stderr, /--test-name-pattern needs a value: write it as --test-name-pattern=<value>/);
  assert.doesNotMatch(bare.stdout, /ran first/);
});

test('a cap that is not a whole number of megabytes, at least 16, in digits, is refused before anything runs', () => {
  const out = runFixture(PASSES, { POP_UI_TEST_MEMORY_MB: 'lots' });
  assert.equal(out.code, 1);
  assert.match(out.stderr, /POP_UI_TEST_MEMORY_MB must be a whole number of megabytes, at least 16, written in digits, not "lots"/);
  assert.doesNotMatch(out.stdout, /one and one/);
  for (const raw of ['-1', '0.5', '0x10', '15', '1e3', '2048 MB']) {
    assert.throws(() => totalFrom({ POP_UI_TEST_TOTAL_MB: raw }), new RegExp(`POP_UI_TEST_TOTAL_MB must be .* not "${raw.replace('.', '\\.')}"`));
    assert.throws(() => totalFrom({ POP_UI_TEST_MEMORY_MB: raw }), /POP_UI_TEST_MEMORY_MB must be/);
  }
  assert.equal(totalFrom({ POP_UI_TEST_TOTAL_MB: '16' }), 16);
  // A cap that could never be reached would turn it off without a word. One process cannot hold all the memory there
  // is: its cap must be below it. A total given must not be above it.
  const memory = Math.floor(totalmem() / (1024 * 1024));
  assert.equal(capFrom({ POP_UI_TEST_MEMORY_MB: String(memory - 1) }), memory - 1);
  for (const raw of [String(memory), String(memory + 1), '99999999999']) {
    assert.throws(() => capFrom({ POP_UI_TEST_MEMORY_MB: raw }), /^Error: POP_UI_TEST_MEMORY_MB is [\d,]+ MB, not below the [\d,]+ MB of memory here, so it would never stop anything$/);
    assert.throws(() => totalFrom({ POP_UI_TEST_MEMORY_MB: raw }), /POP_UI_TEST_MEMORY_MB is [\d,]+ MB, not below/);
  }
  assert.equal(totalFrom({ POP_UI_TEST_TOTAL_MB: String(memory) }), memory);
  for (const raw of [String(memory + 1), '99999999999']) {
    assert.throws(() => totalFrom({ POP_UI_TEST_TOTAL_MB: raw }), /^Error: POP_UI_TEST_TOTAL_MB is [\d,]+ MB, more than the [\d,]+ MB of memory here, so it would never stop anything$/);
  }
  const huge = runFixture(PASSES, { POP_UI_TEST_MEMORY_MB: '99999999999' });
  assert.equal(huge.code, 1);
  assert.match(huge.stderr, /POP_UI_TEST_MEMORY_MB is 99,999,999,999 MB, not below the [\d,]+ MB of memory here, so it would never stop anything/);
  assert.doesNotMatch(huge.stdout, /one and one/);
  const total = runFixture(PASSES, { POP_UI_TEST_TOTAL_MB: '0x10' });
  assert.equal(total.code, 1);
  assert.match(total.stderr, /POP_UI_TEST_TOTAL_MB must be a whole number of megabytes/);
});

test('the total cap is three times the cap of one process unless it is set, and never above the memory there is', () => {
  const memory = Math.floor(totalmem() / (1024 * 1024));
  assert.equal(totalFrom({}), Math.min(6144, memory));
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: '1000' }), Math.min(3000, memory));
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: '1000', POP_UI_TEST_TOTAL_MB: '2500' }), 2500);
  // A cap of one process just under the memory would make three times it far above: the total is then the memory.
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: String(memory - 1) }), memory);
  assert.equal(totalFrom({ POP_UI_TEST_MEMORY_MB: String(Math.floor(memory / 2)) }), memory);
});

test('the preload comes first, then the reporters, then the options, then the files given or the default files', () => {
  const preload = `--import=${PRELOAD}`;
  assert.match(PRELOAD, /^file:.*\/scripts\/bounded-assert\.mjs$/);
  assert.deepEqual(nodeArgs([]), ['--test', preload, ...REPORTERS, ...DEFAULT_FILES]);
  // The default files are every test but the checks of dist/ (scripts/dist), which run after the build.
  assert.deepEqual(DEFAULT_FILES, ['scripts/*.test.mjs', 'src/**/*.test.ts', 'site/src/**/*.test.ts']);
  assert.deepEqual(nodeArgs(['--test-name-pattern=letters']), ['--test', preload, ...REPORTERS, '--test-name-pattern=letters', ...DEFAULT_FILES]);
  assert.deepEqual(nodeArgs(['src/react/a.test.ts', '--test-name-pattern=letters']), ['--test', preload, ...REPORTERS, '--test-name-pattern=letters', 'src/react/a.test.ts']);
  // An option's value written apart stays with it, before the files.
  assert.deepEqual(nodeArgs(['src/a.test.ts', '--test-name-pattern', 'alpha', '--import', './x.mjs']), ['--test', preload, ...REPORTERS, '--test-name-pattern', 'alpha', '--import', './x.mjs', 'src/a.test.ts']);
  // Reporters of one's own are used alone.
  assert.deepEqual(nodeArgs(['--test-reporter=tap', 'src/a.test.ts']), ['--test', preload, '--test-reporter=tap', 'src/a.test.ts']);
  assert.throws(() => nodeArgs(['src/a.test.ts', '--import']), /--import needs a value: write it as --import=<value>/);
});

test('ps is read one process a line, and the file is the last word after the options', () => {
  const rows = parsePs('  101   100  20480 node --import=file:///x/scripts/bounded-assert.mjs --test-timeout=0 src/a b.test.ts\n  100   100 51200 node --test\n');
  assert.deepEqual(rows.map((row) => [row.pid, row.pgid, row.rssKb]), [[101, 100, 20480], [100, 100, 51200]]);
  assert.equal(fileOf(rows[0]?.command ?? ''), 'src/a b.test.ts');
  assert.equal(fileOf(rows[1]?.command ?? ''), undefined);
});

test('a test file that fails as a whole says its exit code or its signal; a failed test says nothing more', () => {
  assert.equal(wholeFile({ nesting: 0, file: 'a.test.ts', details: { error: { failureType: 'testCodeFailure', exitCode: 7, signal: null } } }), 'POP UI tests: a.test.ts failed as a whole: its process ended with exit code 7.');
  assert.equal(wholeFile({ nesting: 0, file: 'a.test.ts', details: { error: { failureType: 'testCodeFailure', exitCode: null, signal: 'SIGKILL' } } }), 'POP UI tests: a.test.ts failed as a whole: its process ended with signal SIGKILL.');
  assert.equal(wholeFile({ nesting: 1, file: 'a.test.ts', details: { error: { failureType: 'testCodeFailure', exitCode: 1, signal: null } } }), undefined);
  assert.equal(wholeFile({ nesting: 0, file: 'a.test.ts', details: { error: { failureType: 'subtestsFailed', exitCode: 1, signal: null } } }), undefined);
  const out = runFixture({
    'exits.test.mjs': "import { test } from 'node:test';\ntest('starts', () => {});\nsetTimeout(() => process.exit(7), 50);\n",
    'killed.test.mjs': "import { test } from 'node:test';\ntest('starts', () => {});\nsetTimeout(() => process.kill(process.pid, 'SIGKILL'), 50);\n",
    'fails.test.mjs': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('one', () => assert.equal(1, 2));\n",
  });
  assert.equal(out.code, 1);
  assert.match(out.stdout, /exits\.test\.mjs failed as a whole: its process ended with exit code 7\./);
  assert.match(out.stdout, /killed\.test\.mjs failed as a whole: its process ended with signal SIGKILL\./);
  assert.ok(!/fails\.test\.mjs failed as a whole/.test(out.stdout), 'an ordinary failed test is not said so');
  assert.match(out.stdout, /✖ one/, 'Node’s own report is still there');
});
