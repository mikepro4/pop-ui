// The test runner: `node --test` under a memory cap. `npm test` runs this, never `node --test` itself.
//
// Why. When an assertion fails, Node writes the failure by printing both values in full (every level, every getter)
// and then comparing the two printouts line by line. A DOM element reaches its document, its window and React's whole
// tree, so one failed `assert.equal(elementA, elementB)` prints two enormous texts, and the line-by-line comparison
// copies buffers that live outside the JavaScript heap, where `--max-old-space-size` does not reach. Such a test
// process grows by gigabytes a second until the machine runs out of memory. This runner stops it first.
//
// How. Every test process loads scripts/bounded-assert.mjs first (`--import`), so a failed assertion on a value too
// large to print says one short line instead. That is the first defence; the cap is the net for what it cannot
// foresee. The runner starts `node --test …` in a process group of its own and reads, four times a second, the
// resident memory of every process in that group (with `ps`, on macOS and Linux). When any one of them holds more
// than the cap, or all of them together hold more than the total cap (`node --test` runs a file a core), it kills the
// whole group, says which cap was passed, which test file's process held the most and how much, and exits with 1.
// Otherwise it passes through what the tests print and the exit code. Where there is no `ps` (Windows), it says so
// once and runs the tests without a cap. When it is interrupted or ended itself, it stops the group too; when it is
// killed outright (SIGKILL, which runs no handler), a small sentinel process it started stops the group instead.
//
//   node scripts/test.mjs                     every test (scripts/*.test.mjs, src/**/*.test.ts, site/src/**/*.test.ts)
//   node scripts/test.mjs <file> [options]    the files and options are given to `node --test`
//   npm test -- src/react/menu.test.ts --test-name-pattern="letters"
//
// The cap is 2,048 MB for each process (a test file takes about 220 MB); POP_UI_TEST_MEMORY_MB changes it. The
// total cap is three times that (6,144 MB), but never more than the memory there is; POP_UI_TEST_TOTAL_MB changes it.
// Options (words that start with "-") are put before the files, as `node` reads only what comes before the first
// file as its own. An option's value may follow it (`--test-name-pattern letters`) for the options in VALUE_OPTIONS;
// for any other, write it with "=" so it is not read as a file. Caps are whole numbers of megabytes, at least 16. A
// cap that could never be reached would turn it off without a word, so the cap of one process must be below the
// memory there is, and a total given must not be above it.
// With no file, the default files are run.
// It has no dependency and needs only Node.

import { spawn, execFile, spawnSync } from 'node:child_process';
import { constants, totalmem } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CAP_MB = 2048;
export const DEFAULT_FILES = ['scripts/*.test.mjs', 'src/**/*.test.ts', 'site/src/**/*.test.ts'];
export const CAP_VARIABLE = 'POP_UI_TEST_MEMORY_MB';
export const TOTAL_VARIABLE = 'POP_UI_TEST_TOTAL_MB';
/** The total cap is this many times the cap of one process, unless TOTAL_VARIABLE says otherwise. */
export const TOTAL_TIMES = 3;
/** Loaded into every test process before its file: failed assertions on large values say one short line. */
export const PRELOAD = new URL('./bounded-assert.mjs', import.meta.url).href;
const EVERY_MS = 250;
/** A reading of `ps` slower than this is said, once. */
const SLOW_MS = 1000;
/** How long a group asked to stop by a signal is given before it is killed. */
const GRACE_MS = 2000;
const SAY = 'POP UI tests:';

/**
 * @typedef {{ pid: number, pgid: number, rssKb: number, command: string }} Row
 * @typedef {{ env?: NodeJS.ProcessEnv, cwd?: string, write?: (text: string) => void }} RunOptions
 */

/** The smallest cap accepted: a Node process alone takes about 40 MB. */
export const LEAST_MB = 16;

/** All the memory there is, in megabytes. */
export const memoryMb = () => Math.floor(totalmem() / (1024 * 1024));

/**
 * A number of megabytes from the environment, or undefined when it is not set. Only plain decimal digits are taken
 * (not `0.5`, not `0x10`), at least LEAST_MB.
 */
function megabytes(/** @type {NodeJS.ProcessEnv} */ env, /** @type {string} */ variable) {
  const raw = env[variable];
  if (raw === undefined || raw.trim() === '') return undefined;
  const mb = /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  if (!(mb >= LEAST_MB)) throw new Error(`${variable} must be a whole number of megabytes, at least ${LEAST_MB}, written in digits, not "${raw}"`);
  return mb;
}

/**
 * The cap of one process in megabytes, from the environment. A process cannot hold all the memory there is, so a cap
 * that is not below it would never be reached: it is refused.
 */
export function capFrom(/** @type {NodeJS.ProcessEnv} */ env) {
  const mb = megabytes(env, CAP_VARIABLE);
  if (mb === undefined) return DEFAULT_CAP_MB;
  const memory = memoryMb();
  if (mb >= memory) throw new Error(`${CAP_VARIABLE} is ${mb.toLocaleString('en-US')} MB, not below the ${memory.toLocaleString('en-US')} MB of memory here, so it would never stop anything`);
  return mb;
}

/**
 * The cap of all the processes together in megabytes, from the environment. Given, it must not be above the memory
 * there is. Not given, it is three times the cap of one, but never more than the memory there is.
 */
export function totalFrom(/** @type {NodeJS.ProcessEnv} */ env) {
  const memory = memoryMb();
  const mb = megabytes(env, TOTAL_VARIABLE);
  if (mb === undefined) return Math.min(TOTAL_TIMES * capFrom(env), memory);
  if (mb > memory) throw new Error(`${TOTAL_VARIABLE} is ${mb.toLocaleString('en-US')} MB, more than the ${memory.toLocaleString('en-US')} MB of memory here, so it would never stop anything`);
  return mb;
}

/**
 * Node's options (those a test run is likely to be given) that take a value: written with a space, the next argument
 * is their value, not a file.
 */
export const VALUE_OPTIONS = new Set([
  '--test-name-pattern', '--test-skip-pattern', '--test-reporter', '--test-reporter-destination', '--test-concurrency',
  '--test-timeout', '--test-shard', '--test-isolation', '--test-global-setup', '--test-rerun-failures',
  '--test-coverage-include', '--test-coverage-exclude', '--test-coverage-branches', '--test-coverage-functions',
  '--test-coverage-lines', '--import', '--require', '-r', '--loader', '--experimental-loader', '--conditions', '-C',
  '--env-file', '--env-file-if-exists', '--input-type', '--watch-path', '--inspect-port', '--stack-size',
  '--max-old-space-size', '--max-semi-space-size',
]);

/**
 * The arguments for `node`: `--test`, the preload, the options, then the files given, or the default files when none
 * was given. `node` reads as its own only the options before the first file, so the options go first, each with its
 * value when it was written apart (`--test-name-pattern letters`). An option that needs a value and has none is an
 * error.
 */
export function nodeArgs(/** @type {string[]} */ args) {
  /** @type {string[]} */
  const options = [];
  /** @type {string[]} */
  const files = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = /** @type {string} */ (args[i]);
    if (!arg.startsWith('-')) {
      files.push(arg);
      continue;
    }
    options.push(arg);
    if (VALUE_OPTIONS.has(arg)) {
      const value = args[i + 1];
      if (value === undefined) throw new Error(`${arg} needs a value: write it as ${arg}=<value>`);
      options.push(value);
      i += 1;
    }
  }
  // Node's own report, and beside it this file's: when a test file fails as a whole (its process ended before it said
  // why), which exit code and which signal ended it. Given reporters of one's own, those are used alone.
  const reporters = options.some((o) => o.startsWith('--test-reporter')) ? [] : [...REPORTERS];
  return ['--test', `--import=${PRELOAD}`, ...reporters, ...options, ...(files.length > 0 ? files : DEFAULT_FILES)];
}

/** Node's spec report, and this file's report of a test file that failed as a whole, both to the output. */
export const REPORTERS = ['--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${import.meta.url}`, '--test-reporter-destination=stdout'];

/**
 * The words said of a test file that failed as a whole: its process ended (an exit code, or a signal from outside: the
 * machine, a watcher) before reporting a failed test of its own. Undefined for any other failure.
 * @param {{ nesting?: number, name?: string, file?: string, details?: { error?: { failureType?: string, exitCode?: number | null, signal?: string | null } } }} data
 */
export function wholeFile(data) {
  const error = data.details?.error;
  if (data.nesting !== 0 || error?.failureType !== 'testCodeFailure') return undefined;
  const code = error.exitCode ?? null;
  const signal = error.signal ?? null;
  if (code === null && signal === null) return undefined;
  const how = [code !== null ? `exit code ${code}` : '', signal !== null ? `signal ${signal}` : ''].filter(Boolean).join(', ');
  return `${SAY} ${data.file ?? data.name} failed as a whole: its process ended with ${how}.`;
}

/**
 * This file as a reporter of `node --test` (REPORTERS): it says, for each test file that failed as a whole, its exit
 * code and signal, which Node's own report leaves out ("test failed" alone).
 * @param {AsyncIterable<{ type: string, data: Parameters<typeof wholeFile>[0] }>} source
 */
export default async function* reporter(source) {
  for await (const event of source) {
    if (event.type !== 'test:fail') continue;
    const words = wholeFile(event.data);
    if (words) yield `${words}\n`;
  }
}

/** The word that starts this file as the sentinel instead of the runner. */
export const SENTINEL = '--sentinel-for-runner';
const SENTINEL_EVERY_MS = 200;

/** True while a process (or, with a negative id, a process group) exists. */
function exists(/** @type {number} */ id) {
  try {
    process.kill(id, 0);
    return true;
  } catch (error) {
    return /** @type {NodeJS.ErrnoException} */ (error).code === 'EPERM';
  }
}

/**
 * The sentinel: a small process of its own, started by the runner with the runner's pid and the test group's id. A
 * runner that is killed outright (SIGKILL) runs no handler, and would leave its tests running with no cap; the
 * sentinel then kills the group. It ends as soon as the group is gone, which is also how it ends after a run in
 * order (the runner kills it too).
 */
export function sentinel(/** @type {number} */ runner, /** @type {number} */ pgid) {
  const timer = setInterval(() => {
    if (!exists(-pgid)) return clearInterval(timer);
    // Once the runner is gone this process is handed to another parent; its pid alone could be taken again.
    if (process.ppid !== runner || !exists(runner)) {
      signalGroup(pgid, 'SIGKILL');
      clearInterval(timer);
    }
  }, SENTINEL_EVERY_MS);
}

/** Starts the sentinel detached, in a group of its own, not waited for and not counted against the caps. */
function startSentinel(/** @type {number} */ pgid) {
  try {
    const watcher = spawn(process.execPath, [fileURLToPath(import.meta.url), SENTINEL, String(process.pid), String(pgid)], { detached: true, stdio: 'ignore' });
    watcher.on('error', () => {});
    watcher.unref();
    return watcher;
  } catch {
    return undefined;
  }
}

/** Reads `ps -o pid=,pgid=,rss=,command=`: one process a line. */
export function parsePs(/** @type {string} */ text) {
  /** @type {Row[]} */
  const rows = [];
  for (const line of text.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (match) rows.push({ pid: Number(match[1]), pgid: Number(match[2]), rssKb: Number(match[3]), command: match[4] ?? '' });
  }
  return rows;
}

/**
 * The test file a process of `node --test` runs: its command is node, its options, then the file. Undefined when the
 * command ends in an option (the runner's own process).
 */
export function fileOf(/** @type {string} */ command) {
  const words = command.trim().split(' ');
  let last = 0;
  for (let i = 1; i < words.length; i += 1) if (words[i]?.startsWith('-')) last = i;
  const file = words.slice(last + 1).join(' ');
  return file === '' ? undefined : file;
}

/** True when `ps` can be run here and reads memory the way this runner reads it. */
function psWorks() {
  if (process.platform === 'win32') return false;
  const out = spawnSync('ps', ['-ww', '-o', 'pid=,pgid=,rss=,command=', '-p', String(process.pid)], { encoding: 'utf8' });
  return out.status === 0 && parsePs(out.stdout).some((row) => row.pid === process.pid && row.rssKb > 0);
}

function readPs(/** @type {string[]} */ which) {
  return /** @type {Promise<Row[]>} */ (
    new Promise((done) => {
      execFile('ps', [...which, '-ww', '-o', 'pid=,pgid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (error, stdout) =>
        done(error ? [] : parsePs(stdout)),
      );
    })
  );
}

/** `ps` has named the test group once: it knows the option. */
let knowsGroups = false;

/**
 * The processes of the test group. `ps` is asked for that group alone: a reading of every process on a busy machine
 * takes it ten times as long, and every run that is going takes four a second. To `ps`, `-g` is a process group on
 * macOS and a session on Linux; the process the runner starts leads both. A `ps` that does not know the option says
 * nothing of the group, and then every process is read, as it always works. One that has named the group knows it: when
 * it then names nobody, the group has gone (a run ends while it is being read).
 */
async function readGroup(/** @type {number} */ pgid) {
  const own = (/** @type {Row[]} */ rows) => rows.filter((row) => row.pgid === pgid);
  const asked = own(await readPs(['-g', String(pgid)]));
  knowsGroups ||= asked.length > 0;
  return knowsGroups ? asked : own(await readPs(['-A']));
}

/** Sends a signal to a whole process group; a group that is already gone is not an error. */
function signalGroup(/** @type {number} */ pgid, /** @type {NodeJS.Signals} */ signal) {
  try {
    process.kill(-pgid, signal);
  } catch {
    // ESRCH: nothing is left in the group.
  }
}

const mb = (/** @type {number} */ kb) => Math.round(kb / 1024).toLocaleString('en-US');

const who = (/** @type {Row} */ row, /** @type {boolean} */ leader) => {
  const file = leader ? undefined : fileOf(row.command);
  return file ? `the test process of ${file}` : leader ? 'the test runner’s own process' : 'a test process';
};

const CAUSE = [
  'Likely cause: a failed assertion on something too large to print (a DOM element, an event, a React element, a large object or string): Node prints both values in full and compares the printouts.',
  'Compare such values with same() from src/react/safe-assert.test-helper.ts, or assert on one of their properties (an id, a tag name, a length).',
];

/** What is printed when a process passes the cap: what happened, then the likely cause in two lines. */
export function overCapMessage(/** @type {Row} */ row, /** @type {number} */ capMb, /** @type {boolean} */ leader) {
  const name = who(row, leader);
  return [
    `${SAY} stopped. ${name[0]?.toUpperCase()}${name.slice(1)} held ${mb(row.rssKb)} MB, over the cap of ${capMb.toLocaleString('en-US')} MB for one process (${CAP_VARIABLE} changes it).`,
    ...CAUSE,
  ].join('\n');
}

/** What is printed when the processes together pass the total cap. */
export function overTotalMessage(/** @type {number} */ totalKb, /** @type {number} */ count, /** @type {Row} */ largest, /** @type {number} */ totalMb, /** @type {boolean} */ leader) {
  return [
    `${SAY} stopped. The ${count} test processes together held ${mb(totalKb)} MB, over the total cap of ${totalMb.toLocaleString('en-US')} MB (${TOTAL_VARIABLE} changes it); the largest was ${who(largest, leader)}, with ${mb(largest.rssKb)} MB.`,
    ...CAUSE,
  ].join('\n');
}

/** Runs `node --test` with the arguments under the cap, and resolves to the exit code to leave with. */
export function run(/** @type {string[]} */ args, /** @type {RunOptions} */ options = {}) {
  const env = options.env ?? process.env;
  const write = options.write ?? ((text) => void process.stderr.write(`${text}\n`));
  /** @type {number} */
  let capMb;
  /** @type {number} */
  let totalMb;
  /** @type {string[]} */
  let argv;
  try {
    capMb = capFrom(env);
    totalMb = totalFrom(env);
    argv = nodeArgs(args);
  } catch (error) {
    write(`${SAY} ${/** @type {Error} */ (error).message}.`);
    return Promise.resolve(1);
  }
  const watch = psWorks();
  if (!watch) write(`${SAY} there is no \`ps\` here, so the memory caps of ${capMb} MB a process and ${totalMb} MB in all are not kept: the tests run without them.`);

  const child = spawn(process.execPath, argv, { cwd: options.cwd ?? process.cwd(), env, stdio: 'inherit', detached: watch });
  const pgid = child.pid;
  const watcher = watch && pgid !== undefined ? startSentinel(pgid) : undefined;
  let running = pgid !== undefined;
  let busy = false;
  /** @type {NodeJS.Signals | undefined} */
  let interrupted;
  let overCap = false;
  let saidSlow = false;

  const stopGroup = (/** @type {NodeJS.Signals} */ signal) => {
    if (watch && pgid !== undefined) signalGroup(pgid, signal);
    else if (running) child.kill(signal);
  };

  const timer = watch
    ? setInterval(async () => {
        // One reading at a time: a slow `ps` is waited for, never overlapped.
        if (busy || !running || pgid === undefined) return;
        busy = true;
        const started = Date.now();
        const rows = await readGroup(pgid);
        const took = Date.now() - started;
        busy = false;
        if (!running || overCap) return;
        if (took > SLOW_MS && !saidSlow) {
          saidSlow = true;
          write(`${SAY} reading the memory of the test processes took ${took.toLocaleString('en-US')} ms, so the caps are checked less often than four times a second.`);
        }
        const largest = rows.reduce((a, b) => (b.rssKb > a.rssKb ? b : a), { pid: 0, pgid, rssKb: 0, command: '' });
        const totalKb = rows.reduce((sum, row) => sum + row.rssKb, 0);
        if (largest.rssKb > capMb * 1024) {
          overCap = true;
          stopGroup('SIGKILL');
          write(overCapMessage(largest, capMb, largest.pid === pgid));
        } else if (totalKb > totalMb * 1024) {
          overCap = true;
          stopGroup('SIGKILL');
          write(overTotalMessage(totalKb, rows.length, largest, totalMb, largest.pid === pgid));
        }
      }, EVERY_MS)
    : undefined;

  const onSignal = (/** @type {NodeJS.Signals} */ signal) => {
    interrupted = signal;
    stopGroup(signal);
    setTimeout(() => stopGroup('SIGKILL'), GRACE_MS).unref();
  };
  const signals = /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']);
  for (const signal of signals) process.on(signal, onSignal);
  // Whatever ends this process in order (an exception included), the group does not outlive it. A SIGKILL runs no
  // handler at all: the sentinel stops the group then.
  const onExit = () => {
    if (running) stopGroup('SIGKILL');
    watcher?.kill('SIGKILL');
  };
  process.on('exit', onExit);

  return new Promise((done) => {
    const finish = (/** @type {number} */ code) => {
      running = false;
      if (timer) clearInterval(timer);
      // A file's process left behind by a runner that ended is stopped with it.
      if (watch && pgid !== undefined) signalGroup(pgid, 'SIGKILL');
      watcher?.kill('SIGKILL');
      for (const signal of signals) process.off(signal, onSignal);
      process.off('exit', onExit);
      done(code);
    };
    child.on('error', (error) => {
      write(`${SAY} node --test could not be started: ${error.message}`);
      finish(1);
    });
    child.on('exit', (code, signal) => {
      if (overCap) return finish(1);
      if (interrupted) return finish(128 + (constants.signals[interrupted] ?? 1));
      if (signal) return finish(128 + (constants.signals[signal] ?? 1));
      finish(code ?? 1);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === SENTINEL) sentinel(Number(process.argv[3]), Number(process.argv[4]));
  else process.exitCode = await run(process.argv.slice(2));
}
