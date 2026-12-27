// What is typed after `pop-ui audit`: addresses as people say them, and options that say what is wrong with them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CannotRun, findChrome, FLAGS, flagsWith } from './chrome.ts';
import { addressOf, HELP, readOptions } from './options.ts';
import { RULES } from './rules/rule.ts';

test('an address may be a port, a host with one, a file, or the whole of it', () => {
  assert.equal(addressOf('3000'), 'http://localhost:3000');
  assert.equal(addressOf('3000/pricing'), 'http://localhost:3000/pricing');
  assert.equal(addressOf('localhost:5173/a?b=c'), 'http://localhost:5173/a?b=c');
  assert.equal(addressOf('127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(addressOf('app.localhost'), 'http://app.localhost');
  assert.equal(addressOf('box:8080'), 'http://box:8080');
  assert.equal(addressOf('example.com/pricing'), 'https://example.com/pricing');
  assert.equal(addressOf('https://example.com'), 'https://example.com');
  assert.match(addressOf('package.json'), /^file:\/\/.*\/package\.json$/);
  assert.throws(() => addressOf('what?'), CannotRun);
});

test('every rule is looked by, or those that are named', () => {
  assert.deepEqual([...readOptions(['3000']).rules], [...RULES]);
  assert.deepEqual([...readOptions(['3000', '--only', 'name,target']).rules], ['name', 'target']);
  assert.deepEqual([...readOptions(['--only=menu', '3000']).rules], ['menu']);
  assert.throws(() => readOptions(['3000', '--only', 'names']), /there is no such rule/);
});

test('what is left alone: a rule, a place, or a rule in a place', () => {
  const { rules, passes } = readOptions(['3000', '--ignore', 'pill,edge', '--ignore', '.ad, footer', '--ignore', 'contrast:.map a:hover']);
  assert.ok(!rules.has('pill') && !rules.has('edge') && rules.has('contrast'));
  assert.deepEqual(passes, [{ rule: null, selector: '.ad, footer' }, { rule: 'contrast', selector: '.map a:hover' }]);
});

test('views by their size, their theme or both', () => {
  const names = (text: string) => readOptions(['3000', '--views', text]).views.map((one) => `${one.size}-${one.theme}`);
  assert.equal(readOptions(['3000']).views.length, 8);
  assert.deepEqual(names('desk'), ['desk-light', 'desk-dark']);
  assert.deepEqual(names('390-dark,desk-light'), ['desk-light', '390-dark']);
  assert.deepEqual(names('360-turned,390-light'), ['390-light', '360 turned-light', '360 turned-dark']);
  assert.deepEqual(names('turned-dark'), ['360 turned-dark', '390 turned-dark', '430 turned-dark']);
  assert.throws(() => names('ipad'), /There is no view “ipad”/);
  assert.throws(() => names('desk-390'), /is no view/);
});

test('what cannot be meant is said, and nothing is guessed', () => {
  assert.throws(() => readOptions([]), /Which page/);
  assert.throws(() => readOptions(['3000', '--fix']), /There is no --fix/);
  assert.throws(() => readOptions(['3000', '--chrome']), /asks for something after it/);
  assert.throws(() => readOptions(['3000', '--cookie', 'secret']), (error: Error) => /name=value/.test(error.message) && !error.message.includes('secret'), 'it may be somebody’s key');
  assert.throws(() => readOptions(['3000', '--jobs', '0']), /whole number/);
  assert.deepEqual(readOptions(['3000', '--cookie', 'session=a=b']).cookies, [{ name: 'session', value: 'a=b' }]);
});

test('Chrome itself is told to ask nobody for anything', () => {
  // One more list of features off would take the place of the first.
  const [off = '', ...more] = FLAGS.filter((one) => one.startsWith('--disable-features='));
  assert.deepEqual(more, []);
  for (const one of ['NetworkTimeServiceQuerying', 'AimEnabled', 'SafeBrowsingHashPrefixRealTimeLookups', 'PreconnectToSearch', 'OptimizationHints']) assert.ok(off.split(/[=,]/).includes(one), one);
  assert.ok(FLAGS.includes('--gaia-url=http://localhost:9') && FLAGS.includes('--disable-background-networking'));
  assert.ok(FLAGS.includes('--disable-updater-scheduler'), 'and it does not wake the updater of whoever runs it');
});

test('a flag of the caller’s that is a list goes on with the audit’s own', () => {
  const flags = flagsWith(['--disable-features=Mine,Other', '--enable-features=New', '--enable-features=Newer', '--window-size=1,1']);
  const [off = '', ...more] = flags.filter((one) => one.startsWith('--disable-features='));
  assert.deepEqual(more, []);
  for (const one of ['MacAppCodeSignClone', 'Mine', 'Other']) assert.ok(off.split(/[=,]/).includes(one), one);
  assert.deepEqual(flags.slice(FLAGS.length), ['--enable-features=New,Newer', '--window-size=1,1']);
  assert.deepEqual(flagsWith([]), [...FLAGS]);
});

test('wherever it is said how to run it, it is the one that is installed', () => {
  // The package is on no registry, and npx would ask npm’s for one of its name.
  for (const file of ['README.md', 'docs/audit.md', 'CHANGELOG.md', ...['audit', 'audit-few'].flatMap((one) => [`docs/pictures/${one}-light.svg`, `docs/pictures/${one}-dark.svg`])]) assert.doesNotMatch(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'), /npx (?!--no )pop-ui/, file);
});

test('the help names every rule, and docs/audit.md in the same words', () => {
  const written = readFileSync(new URL('../../docs/audit.md', import.meta.url), 'utf8');
  for (const rule of RULES) {
    const [, words = ''] = new RegExp(`^  ${rule} +(\\S.*)`, 'm').exec(HELP) ?? [];
    assert.ok(words && written.includes(`- \`${rule}\`: ${words}\n`), rule);
  }
});

test('the help says that things of the page are really pressed, and which', () => {
  assert.match(HELP, /really presses whatever says\s+that it opens a menu or a list \(aria-haspopup\)/);
});

test('the Chrome that is named, then the first where one usually is', () => {
  const on = (...files: string[]) => (file: string) => files.includes(file);
  assert.equal(findChrome('/mine', {}, 'linux', on('/mine')), '/mine');
  assert.equal(findChrome(undefined, { CHROME: '/its' }, 'linux', on('/its')), '/its');
  assert.throws(() => findChrome('/none', {}, 'linux', on()), /no Chrome to run at \/none \(--chrome\)/);
  assert.equal(findChrome(undefined, { PATH: '/a:/b' }, 'linux', on('/b/chromium')), '/b/chromium');
  assert.equal(findChrome(undefined, {}, 'darwin', on('/Applications/Chromium.app/Contents/MacOS/Chromium')), '/Applications/Chromium.app/Contents/MacOS/Chromium');
  assert.throws(() => findChrome(undefined, { PATH: '/a' }, 'linux', on()), /No Chrome was found/);
});
