// The audit as it is run, on three pages of its own: one with a real fault of each kind, the same page mended, and one of what only
// looks like a fault. It needs a Chrome; where there is none these tests are passed over, but never in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { audit } from './audit.ts';
import { findChrome } from './chrome.ts';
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
  const run = (...words: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL('../cli.ts', import.meta.url)), 'audit', ...words, ...ALONE], { encoding: 'utf8' });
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
