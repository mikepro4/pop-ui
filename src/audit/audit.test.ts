// The audit as it is run, on three pages of its own: one with a real fault of each kind, the same page mended, and one of what only
// looks like a fault. It needs a Chrome; where there is none these tests are passed over, but never in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from './audit.ts';
import { CannotRun, findChrome } from './chrome.ts';
import { readOptions } from './options.ts';
import { RULES } from './rules/rule.ts';

const page = (name: string): string => new URL(`./fixtures/${name}.html`, import.meta.url).href;
/** Nothing is asked of any other computer. */
const ALONE = ['--chrome-flag', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1'];
const hasChrome = ((): boolean => {
  try {
    return Boolean(findChrome());
  } catch {
    return false;
  }
})();
if (process.env.CI) assert.ok(hasChrome, 'CI has a Chrome');
const skip = hasChrome ? false : 'there is no Chrome here';
const CLI = fileURLToPath(new URL('../cli.ts', import.meta.url));

/** Pages as an application serves them, by their paths: a page, an answer with another number, or none that ever comes (null). `asked` is all that was asked for. */
async function served(pages: Record<string, string | [status: number, page: string] | null>, work: (address: string, asked: string[]) => Promise<void>): Promise<void> {
  const asked: string[] = [];
  const server = createServer(({ url = '' }, answer) => {
    asked.push(decodeURIComponent(url));
    const page = pages[url.replace(/\?.*/, '')];
    if (page === null) return;
    const [status, words] = typeof page === 'string' ? [200, page] : (page ?? [404, '']);
    answer.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }).end(words.replaceAll('{port}', String((server.address() as AddressInfo).port)));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  try {
    await work(`http://localhost:${(server.address() as AddressInfo).port}/`, asked);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
/** One look at one page of those, by the rules named. */
const looked = (address: string, rules: string) => audit(readOptions([address, '--views', 'desk-light', '--only', rules, ...ALONE]));
const until = async (is: () => boolean, most: number): Promise<boolean> => {
  for (const end = Date.now() + most; Date.now() < end; await new Promise((done) => setTimeout(done, 50))) if (is()) return true;
  return is();
};

test('it finds the one fault of each kind, where it is, and says how much it is off', { skip }, async () => {
  const { kinds, pages } = await audit(readOptions([page('faults'), '--views', 'desk,360', ...ALONE]));
  assert.ok(pages[0]!.controls >= 10 && pages[0]!.texts >= 15);
  const said = kinds.map(({ rule, says, places }) => [rule, places.map((one) => one.selector).join(' | '), says.replace(/#[0-9a-f]{6}/g, '#')]);
  const of = (rule: string) => said.filter(([name]) => name === rule).map(([, ...rest]) => rest);
  assert.deepEqual([...new Set(said.map(([rule]) => rule))], [...RULES]);
  assert.deepEqual(of('keyboard'), [
    ['.code', 'Tab does not get out of it, nor does Esc'],
    ['.nav__link[href="#films"] | .nav__link[href="#pricing"] | .nav__link[href="#help"]', 'the keyboard comes here, and not one pixel shows it'],
  ]);
  assert.deepEqual(of('name'), [
    ['.row:nth-of-type(4) > .icon | .row:nth-of-type(5) > .icon', 'no name: a screen reader says “button”, and no more'],
    ['.switch', 'a switch that does not say whether it is on'],
    ['.cell', 'the keyboard stops here, and nothing says what it is'],
  ]);
  assert.deepEqual(of('sideways'), [['.table', 'at 360 px the page scrolls sideways by 296: this is 640 px wide']]);
  assert.deepEqual(of('contrast').map(([where]) => where), ['h1', '.quiet', '.quiet', '.field']);
  assert.match(of('contrast').map(([, says]) => says).join('\n'), /^1\.3\d to 1 .*\n2\.41 to 1 \(# on #\)\n2\.96 to 1 \(# on #\)\nthe placeholder is 4\.\d\d to 1/);
  assert.deepEqual(of('target'), [['.row:nth-of-type(4) > .icon | .row:nth-of-type(5) > .icon', '18 × 18 px to press']]);
  assert.deepEqual(of('menu'), [['.row:nth-of-type(8)', 'a right click opens the browser’s menu']]);
  assert.equal(of('option').length, 1);
  assert.match(of('option')[0]![1]!, /^it stands on [23] lines$/);
  assert.equal(of('pill').length, 1);
  // By a pixel or two more or less, as the computer's own typeface is drawn.
  assert.match(of('pill')[0]!.join(), /^\.button,its word is [3-6](?:\.\d)? px too low$/);
  assert.deepEqual(of('circle'), [['.avatar', 'a circle of 40 × 34 px']]);
  assert.deepEqual(of('edge'), [['.note', 'a coloured line of 4 px along the left edge of a rounded shape']]);
});

for (const [name, what] of [['clean', 'the same page mended'], ['alike', 'what only looks like a fault']] as const)
  test(`it says nothing of ${what}`, { skip }, async () => {
    const { kinds } = await audit(readOptions([page(name), ...ALONE]));
    assert.deepEqual(kinds.map(({ rule, says, places }) => `${rule}: ${says} at ${places.map((one) => `${one.selector} ${one.where}`).join(', ')}`), []);
  });

test('what it is told to leave alone it leaves alone', { skip }, async () => {
  const { kinds } = await audit(readOptions([page('faults'), '--views', 'desk-light', '--only', 'name,circle,edge,contrast', '--ignore', 'edge', '--ignore', '.row', '--ignore', 'contrast:.hero, .avatar', ...ALONE]));
  assert.deepEqual(kinds.map(({ rule, places }) => `${rule} ${places.map((one) => one.selector).join()}`), ['name .cell', 'contrast .quiet', 'circle .avatar']);
});

test('the command ends with 1 where something was found, 0 where nothing was, and 2 where it could not look', { skip }, () => {
  const run = (...words: string[]) => spawnSync(process.execPath, [CLI, 'audit', ...words, ...ALONE], { encoding: 'utf8' });
  const found = run(page('faults'), '--views', 'desk-light', '--only', 'circle', '--json');
  assert.equal(found.status, 1, found.stderr);
  assert.equal((JSON.parse(found.stdout) as { faults: unknown[] }).faults.length, 1);
  const none = run(page('clean'), '--views', 'desk-light', '--only', 'circle');
  assert.equal(none.status, 0, none.stderr);
  assert.match(none.stdout, /Nothing found\./);
  const unknown = run('http://localhost:9/', '--views', 'desk-light');
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /^http:\/\/localhost:9\/ did not answer \(/);
  const wrong = run(page('clean'), '--ignore', '.a[');
  assert.equal(wrong.status, 2);
  assert.match(wrong.stderr, /^--ignore \.a\[: this is no selector, and no rule\.\n$/);
});

test('a page that is not there is said to be not there', { skip }, () =>
  served({ '/': [404, '<h1>Not here</h1>'] }, async (address) => {
    const { pages } = await looked(address, 'circle');
    assert.equal(pages[0]!.status, 404);
  }));

test('a link that says it opens a menu and leads to another page is not pressed, and a tag may have a colon in it', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><a href="/films" aria-haspopup="true">Films</a> <a href="#more" aria-haspopup="true">More</a><p><o:p style="color: #ccc">Words out of a letter</o:p></p>' }, async (address, asked) => {
    const { kinds } = await looked(address, 'contrast,option');
    assert.deepEqual(kinds.map(({ rule, places }) => [rule, places.map((one) => one.selector).join()]), [['contrast', 'o\\:p']]);
    assert.ok(!asked.includes('/films'), asked.join(' '));
  }));

test('a frame of another site has the guard before its first script, and one in it too; a tab the page opens is closed before it is asked for', { skip }, () =>
  served({
    '/': '<h1>Low tide</h1><iframe src="http://127.0.0.1:{port}/frame" title="A frame"></iframe><button aria-haspopup="menu" onclick="document.querySelector(\'a\').click()">Open</button><a href="/tab" target="_blank">Films</a>',
    '/frame': '<script>fetch("/said?frame " + String(print))</script><iframe src="http://localhost:{port}/deep"></iframe>',
    '/deep': '<script>fetch("/said?deep " + String(print))</script>',
    '/said': '',
    '/tab': '<h1>Films</h1>',
  }, async (address, asked) => {
    const { pages, kinds } = await looked(address, 'name');
    assert.deepEqual(asked.filter((one) => one.startsWith('/said')).sort(), ['/said?deep () => undefined', '/said?frame () => undefined'], 'print is the guard’s, in both');
    assert.ok(!asked.includes('/tab'), asked.join(' '));
    assert.deepEqual(kinds, []);
    assert.deepEqual(pages[0]!.notes, ['has a frame in it: what is in a frame is looked at only by its own address.']);
  }));

test('where the keyboard is lost on its way, the page is said to be walked only so far', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><button class="one">One</button><button class="two" onfocus="this.blur()">Two</button><button class="three">Three</button>', '/whole': '<h1>Low tide</h1><button>One</button><button>Two</button>' }, async (address) => {
    assert.deepEqual((await looked(address, 'keyboard')).pages[0]!.notes, ['loses the keyboard between .one and .two: from there on it was not walked.']);
    assert.deepEqual((await looked(`${address}whole`, 'keyboard')).pages[0]!.notes, []);
  }));

test('a page that goes elsewhere while it is looked at is told of in a line', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><button aria-haspopup="menu" onclick="location = \'/films\'">Films</button>', '/films': '<h1>Films</h1>', '/again': '<h1>Low tide</h1><button aria-haspopup="menu" onclick="location.reload()">Again</button>' }, async (address) => {
    const told = (words: string) => (error: Error) => error instanceof CannotRun && error.message.startsWith(words);
    await assert.rejects(looked(address, 'option'), told(`${address} goes on to ${address}films while it is looked at.`));
    await assert.rejects(looked(`${address}again`, 'option'), told(`${address}again is loaded anew again and again`));
  }));

test('a view that takes too long is said to be missing, and what the others have found stands', { skip }, () =>
  served({ '/': '<!doctype html><html lang="en"><title>Slow</title><main><h1>Slow</h1><p style="color: #ccc">Too faint to read.</p></main><script>if (matchMedia("(prefers-color-scheme: dark)").matches) addEventListener("load", () => setTimeout(() => { while (true); }));</script></html>' }, async (address) => {
    const { kinds, pages, isWhole } = await audit(readOptions([address, '--views', 'desk', '--only', 'contrast', ...ALONE]), { longest: 12_000 });
    assert.equal(isWhole, false);
    assert.deepEqual(pages[0]!.notes, ['took longer than 0.2 minutes as desk-dark: that view is missing here. Ask for it alone: --views desk-dark']);
    assert.deepEqual(kinds.map((one) => [one.rule, one.places.map((spot) => spot.words)]), [['contrast', ['Too faint to read.']]]);
  }));

test('it stops when it is told to: while Chrome starts, and while a page loads', { skip }, () =>
  served({ '/': '<h1>Low tide</h1><img src="/never">', '/never': null }, async (address, asked) => {
    const from = Date.now();
    await assert.rejects(audit(readOptions([address, ...ALONE]), { signal: AbortSignal.abort() }));
    const child = spawn(process.execPath, [CLI, 'audit', address, ...ALONE], { stdio: 'ignore' });
    const ended = new Promise((done) => child.once('exit', done));
    assert.ok(await until(() => asked.includes('/never'), 30_000), 'the page is asked for');
    child.kill('SIGTERM');
    assert.equal(await ended, 130);
    // A page that does not load is waited for by itself for half a minute.
    assert.ok(Date.now() - from < 25_000, `${Date.now() - from} ms`);
  }));

test('no Chrome is left where the audit was killed', { skip: skip || (process.platform === 'win32' && 'there is no ps here') }, () =>
  served({ '/': '<h1>Low tide</h1><img src="/never">', '/never': null }, async (address, asked) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-killed-'));
    const isRunning = (): boolean => spawnSync('ps', ['-axo', 'args='], { encoding: 'utf8' }).stdout.includes(`--user-data-dir=${dir}`);
    try {
      const child = spawn(process.execPath, [CLI, 'audit', address, ...ALONE], { stdio: 'ignore', env: { ...process.env, TMPDIR: dir } });
      assert.ok(await until(() => asked.includes('/never'), 30_000), 'the page is asked for');
      assert.ok(isRunning());
      child.kill('SIGKILL');
      assert.ok(await until(() => !isRunning(), 10_000), 'Chrome ends by itself');
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  }));
