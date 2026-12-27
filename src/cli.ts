#!/usr/bin/env node
// The package's commands: `pop-ui audit <address>` and `pop-ui upgrade <folder>`.
import { existsSync, readFileSync } from 'node:fs';
import { audit } from './audit/audit.ts';
import { CannotRun } from './audit/chrome.ts';
import { HELP, readOptions } from './audit/options.ts';
import { harmless, print, printJson } from './audit/print.ts';
import { upgrade } from './upgrade/upgrade.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
const [command, ...words] = process.argv.slice(2);
const { stdout, stderr } = process;

/** Written whole before the program ends, into a pipe too. */
const write = (text: string, to: NodeJS.WritableStream = stdout): Promise<void> => new Promise((done) => to.write(text, () => done()));

/** Code of an earlier version brought to this one, and what was done to each file of it. 2 where one of them had to be left alone. */
async function brought(words: readonly string[]): Promise<number> {
  const isDry = words.includes('--dry');
  const [unknown] = words.filter((one) => one.startsWith('-') && one !== '--dry');
  const places = words.filter((one) => !one.startsWith('-'));
  const [missing] = places.filter((one) => !existsSync(one));
  if (unknown || missing || !places.length) throw new CannotRun(unknown ? `There is no option “${unknown}”. There is one: --dry` : missing ? `There is no ${missing}.` : 'Say which folder: pop-ui upgrade src');
  const files = upgrade(places, { isDry });
  const alone = files.filter((one) => one.left).length;
  const count = (many: number): string => `${many} ${many === 1 ? 'file' : 'files'}`;
  const changed = files.length - alone;
  const said = files.map(({ file, done, left }) => `${file}\n${(left ? [`left alone: ${left}`] : done).map((one) => `  ${one}\n`).join('')}`).join('');
  const sum = `${changed ? `${count(changed)} ${isDry ? 'would change' : 'changed'}` : 'Nothing to change'}${alone ? `, ${count(alone)} left alone` : ''}.`;
  await write(`${said}${sum}\n${changed ? 'It does not see a prop in an object: one spread into a tag, or given to createElement. TypeScript says nothing of those,\nnor of a .jsx file: look there yourself for the names above.\n' : ''}`);
  return alone ? 2 : 0;
}

async function run(): Promise<number> {
  if (command === '--version' || command === '-v') return await write(`${version}\n`), 0;
  if (!command || command === 'help' || [command, ...words].some((one) => one === '--help' || one === '-h')) return await write(`${HELP}\n`), 0;
  if (command === 'upgrade') return brought(words);
  if (command !== 'audit') throw new CannotRun(`There is no command “${command}”. There are two: pop-ui audit <address>, and pop-ui upgrade <folder>`);

  const options = readOptions(words);
  const ended = new AbortController();
  // Heard as often as it comes: npm hands on the one that the terminal gave to both of them, and the second would end it untidied.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => ended.abort());
  const isLive = stderr.isTTY && !options.json;
  const tell = (done: number, of: number): void => void (isLive && stderr.write(`\r\x1b[2K  ${done} of ${of} views`));
  tell(0, options.addresses.length * options.views.length);
  try {
    const report = await audit(options, { onStep: tell, signal: ended.signal });
    if (isLive) stderr.write('\r\x1b[2K');
    const colour = process.env.FORCE_COLOR ? process.env.FORCE_COLOR !== '0' : Boolean(stdout.isTTY) && !process.env.NO_COLOR;
    await write(options.json ? printJson(report, version) : print(report, { all: options.all, paper: { colour, columns: stdout.columns || Number(process.env.COLUMNS) || 116 } }));
    return report.kinds.length ? 1 : report.isWhole ? 0 : 2;
  } catch (error) {
    if (isLive) stderr.write('\r\x1b[2K');
    if (ended.signal.aborted) return 130;
    throw error;
  }
}

let code = 2;
try {
  code = await run();
} catch (error) {
  await write(harmless(error instanceof CannotRun ? `${error.message}\n` : `The ${command} could not go on: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`), stderr);
}
// All is said. Nothing that is still open is waited for.
process.exit(code);
