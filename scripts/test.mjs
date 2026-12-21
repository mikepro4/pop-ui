// The test runner: `node --test` under a memory cap. `npm test` runs this, never `node --test` itself.
//
// Why. When an assertion fails, Node writes the failure by printing both values in full (every level, every getter)
// and then comparing the two printouts line by line. A DOM element reaches its document, its window and React's whole
// tree, so one failed `assert.equal(elementA, elementB)` prints two enormous texts, and the line-by-line comparison
// copies buffers that live outside the JavaScript heap, where `--max-old-space-size` does not reach. Such a test
// process grows by gigabytes a second until the machine runs out of memory. This runner stops it first.
//
// How. It starts `node --test …` in a process group of its own and reads, four times a second, the resident memory
// of every process in that group (with `ps`, on macOS and Linux). When any one of them holds more than the cap, it
// kills the whole group, says which test file's process it was and how much it held, and exits with 1. Otherwise it
// passes through what the tests print and the exit code. Where there is no `ps` (Windows), it says so once and runs
// the tests without a cap. When it is interrupted or ended itself, it stops the group too.
//
//   node scripts/test.mjs                     every test (scripts/*.test.mjs and src/**/*.test.ts)
//   node scripts/test.mjs <file> [options]    the arguments are given to `node --test` unchanged
//   npm test -- src/react/menu.test.ts --test-name-pattern="letters"
//
// The cap is 2,048 MB for each process (a test file takes about 220 MB); POP_UI_TEST_MEMORY_MB changes it.
// When every argument is an option (starts with "-"), the default files are added after them; give an option's
// value with "=" (`--test-name-pattern=letters`) so it is not read as a file.
// It has no dependency and needs only Node.

import { spawn, execFile, spawnSync } from 'node:child_process';
import { constants } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CAP_MB = 2048;
export const DEFAULT_FILES = ['scripts/*.test.mjs', 'src/**/*.test.ts'];
export const CAP_VARIABLE = 'POP_UI_TEST_MEMORY_MB';
const EVERY_MS = 250;
/** How long a group asked to stop by a signal is given before it is killed. */
const GRACE_MS = 2000;
const SAY = 'POP UI tests:';

/**
 * @typedef {{ pid: number, pgid: number, rssKb: number, command: string }} Row
 * @typedef {{ env?: NodeJS.ProcessEnv, cwd?: string, write?: (text: string) => void }} RunOptions
 */

/** The cap in megabytes, from the environment; a value that is not a positive number is an error. */
export function capFrom(/** @type {NodeJS.ProcessEnv} */ env) {
  const raw = env[CAP_VARIABLE];
  if (raw === undefined || raw.trim() === '') return DEFAULT_CAP_MB;
  const mb = Number(raw);
  if (!Number.isFinite(mb) || mb <= 0) throw new Error(`${CAP_VARIABLE} must be a number of megabytes above 0, not "${raw}"`);
  return mb;
}

/** The arguments for `node`: `--test`, then what was given, or the default files when no file was given. */
export function nodeArgs(/** @type {string[]} */ args) {
  const named = args.some((arg) => !arg.startsWith('-'));
  return ['--test', ...args, ...(named ? [] : DEFAULT_FILES)];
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

function readPs() {
  return /** @type {Promise<Row[]>} */ (
    new Promise((done) => {
      execFile('ps', ['-A', '-ww', '-o', 'pid=,pgid=,rss=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (error, stdout) =>
        done(error ? [] : parsePs(stdout)),
      );
    })
  );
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

/** What is printed when a process passes the cap: what happened, then the likely cause in two lines. */
export function overCapMessage(/** @type {Row} */ row, /** @type {number} */ capMb, /** @type {boolean} */ leader) {
  const file = leader ? undefined : fileOf(row.command);
  const who = file ? `The test process of ${file}` : leader ? 'The test runner’s own process' : 'A test process';
  return [
    `${SAY} stopped. ${who} held ${mb(row.rssKb)} MB, over the cap of ${capMb.toLocaleString('en-US')} MB (${CAP_VARIABLE} changes it).`,
    'Likely cause: a failed assertion on something too large to print (a DOM element, an event, a React element): Node prints both values in full and compares the printouts.',
    'Compare such values with same() from src/react/safe-assert.test-helper.ts, or assert on one of their properties (an id, a tag name).',
  ].join('\n');
}

/** Runs `node --test` with the arguments under the cap, and resolves to the exit code to leave with. */
export function run(/** @type {string[]} */ args, /** @type {RunOptions} */ options = {}) {
  const env = options.env ?? process.env;
  const write = options.write ?? ((text) => void process.stderr.write(`${text}\n`));
  /** @type {number} */
  let capMb;
  try {
    capMb = capFrom(env);
  } catch (error) {
    write(`${SAY} ${/** @type {Error} */ (error).message}.`);
    return Promise.resolve(1);
  }
  const watch = psWorks();
  if (!watch) write(`${SAY} there is no \`ps\` here, so the memory cap of ${capMb} MB is not kept: the tests run without it.`);

  const child = spawn(process.execPath, nodeArgs(args), { cwd: options.cwd ?? process.cwd(), env, stdio: 'inherit', detached: watch });
  const pgid = child.pid;
  let running = pgid !== undefined;
  let busy = false;
  /** @type {NodeJS.Signals | undefined} */
  let interrupted;
  let overCap = false;

  const stopGroup = (/** @type {NodeJS.Signals} */ signal) => {
    if (watch && pgid !== undefined) signalGroup(pgid, signal);
    else if (running) child.kill(signal);
  };

  const timer = watch
    ? setInterval(async () => {
        if (busy || !running || pgid === undefined) return;
        busy = true;
        const rows = (await readPs()).filter((row) => row.pgid === pgid);
        busy = false;
        if (!running || overCap) return;
        const largest = rows.reduce((a, b) => (b.rssKb > a.rssKb ? b : a), { pid: 0, pgid, rssKb: 0, command: '' });
        if (largest.rssKb > capMb * 1024) {
          overCap = true;
          stopGroup('SIGKILL');
          write(overCapMessage(largest, capMb, largest.pid === pgid));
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
  // Whatever ends this process, the group does not outlive it.
  const onExit = () => {
    if (running) stopGroup('SIGKILL');
  };
  process.on('exit', onExit);

  return new Promise((done) => {
    const finish = (/** @type {number} */ code) => {
      running = false;
      if (timer) clearInterval(timer);
      // A file's process left behind by a runner that ended is stopped with it.
      if (watch && pgid !== undefined) signalGroup(pgid, 'SIGKILL');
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
  process.exitCode = await run(process.argv.slice(2));
}
