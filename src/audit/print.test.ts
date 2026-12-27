// What stands on the terminal, and what a program is given.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Report } from './audit.ts';
import { join, type Met } from './join.ts';
import { harmless, print, printJson } from './print.ts';
import { RULES, type RuleName } from './rules/rule.ts';
import { VIEWS } from './views.ts';

const met = (rule: RuleName, kind: string, selector: string, more: Partial<Met> = {}): Met => ({ rule, kind, at: { selector, words: 'Play' }, says: 'something is wrong', needs: null, todo: 'mend it', off: 1, page: 'http://localhost:3000/a', view: VIEWS[0]!, looked: VIEWS, ...more });
const report = (all: readonly Met[], pages = ['http://localhost:3000/a']): Report => ({ pages: pages.map((address) => ({ address, led: address, status: 200, controls: 12, texts: 30, notes: [] })), views: VIEWS, rules: RULES, kinds: join(all), isWhole: true, seconds: 3.6 });
const paper = { colour: false, columns: 100 };

test('a fault is three lines: what and by how much, where, and what to do', () => {
  const text = print(report([met('contrast', 'a', '.price', { says: '2.41 to 1 (#a3a7b0 on #ffffff)', needs: '4.5 at 14 px', todo: 'a darker colour, or a lighter ground' }), met('contrast', 'a', '.tax')]), { all: false, paper });
  assert.equal(
    text,
    [
      '',
      '  http://localhost:3000/a',
      '  a desk, 360, 390 and 430 wide, light and dark · 12 controls, 30 texts · 4 s',
      '',
      '  contrast    2.41 to 1 (#a3a7b0 on #ffffff), needs 4.5 at 14 px',
      '              .price “Play”  at a desk in light',
      '              and 1 more like it',
      '              → a darker colour, or a lighter ground',
      '',
      '  1 kind of fault in 2 places. Every place: --all',
      '',
    ].join('\n'),
  );
});

test('no more than ten kinds, unless all are asked for', () => {
  const all = RULES.slice(0, 4).flatMap((rule) => Array.from({ length: 5 }, (_, i) => met(rule, `k${i}`, `.k${i}`)));
  const short = print(report(all), { all: false, paper });
  assert.equal(short.match(/→ mend it/g)?.length, 10);
  assert.match(short, /20 kinds of fault in 20 places\. These are the worst 10; the rest: --all\n$/);
  const long = print(report(all), { all: true, paper });
  assert.equal(long.match(/→ mend it/g)?.length, 20);
  assert.match(long, /20 kinds of fault in 20 places\.\n$/);
});

test('nothing found is said, with how much was looked at', () => {
  assert.match(print(report([]), { all: false, paper }), /12 controls, 30 texts · 4 s\n\n {2}Nothing found\.\n$/);
  assert.match(print({ ...report([]), isWhole: false }, { all: false, paper }), /\n\n {2}Nothing found in the rest\.\n$/, 'a view was too long about it');
});

test('of several pages each place names its own, by what is different in their addresses', () => {
  const text = print(report([met('circle', 'a', '.dot', { page: 'http://localhost:3000/b', at: { selector: '.dot', words: '', by: 'Glow' } })], ['http://localhost:3000/a', 'http://localhost:3000/b']), { all: false, paper });
  assert.match(text, /2 pages of http:\/\/localhost:3000/);
  assert.match(text, /\.dot, by “Glow” {2}on \/b, at a desk in light/);
});

test('a page that answered badly, or led elsewhere, is said to have', () => {
  const one = report([]);
  const [page] = one.pages;
  assert.match(print({ ...one, pages: [{ ...page!, status: 404 }] }, { all: false, paper }), /It answered 404/);
  assert.match(print({ ...one, pages: [{ ...page!, led: 'http://localhost:3000/login' }] }, { all: false, paper }), /It led to http:\/\/localhost:3000\/login/);
});

test('what was not looked at is said, before what was found', () => {
  const one = report([]);
  const [page] = one.pages;
  const text = print({ ...one, pages: [{ ...page!, notes: ['has a frame in it: what is in a frame is looked at only by its own address.'] }] }, { all: false, paper: { colour: false, columns: 60 } });
  assert.match(text, /\n {2}It has a frame in it: what is in a frame is looked at only\n {2}by its own address\.\n {2}a desk, 360/);
});

test('nothing a page has written is an order to the terminal', () => {
  const [RED, TITLE, CLEAR, TURN] = ['\x1b[31m', '\x1b]0;Mine\x07', '\x9b2J', '\u202e'];
  const bad = met('name', 'a', `.a[aria-label="${CLEAR}x"]`, { at: { selector: `.a[aria-label="${CLEAR}x"]`, words: `Pay${RED}${TITLE}${TURN}now` }, says: `it says ${RED}`, todo: `a name${TITLE}` });
  const one = report([bad]);
  const pages = [{ ...one.pages[0]!, led: `http://localhost:3000/${TITLE}`, notes: [`loses ${CLEAR}`] }];
  const text = print({ ...one, pages }, { all: true, paper });
  assert.doesNotMatch(text, /[^\P{Cc}\n]|[\u202a-\u202e\u2066-\u2069]/u);
  assert.match(text, /“Pay\[31m\]0;Minenow”/, 'its words are left');
  assert.equal(harmless(`one\ntwo${RED}${TURN}`), 'one\ntwo[31m');
  // A program is given all of it, each written by its number.
  const json = printJson({ ...one, pages }, '0.2.0');
  assert.doesNotMatch(json, /[^\P{Cc}\n]|[\u202a-\u202e\u2066-\u2069]/u);
  assert.equal((JSON.parse(json) as { faults: { places: { words: string }[] }[] }).faults[0]!.places[0]!.words, bad.at.words);
});

test('lines fit the terminal, and colour is there only where it was asked for', () => {
  const wide = [met('keyboard', 'a', '.a', { says: 'the keyboard comes here, and not one pixel of all that is drawn on the window shows that it is here' })];
  for (const line of print(report(wide), { all: false, paper: { colour: false, columns: 70 } }).split('\n').slice(4)) assert.ok(line.length <= 70, line);
  assert.ok(!print(report(wide), { all: false, paper }).includes('\x1b'));
  assert.ok(print(report(wide), { all: false, paper: { colour: true, columns: 100 } }).includes('\x1b['));
});

test('a program is given the same, whole', () => {
  const out = JSON.parse(printJson(report([met('contrast', 'a', '.price', { needs: '4.5 at 14 px' })]), '0.2.0')) as { version: string; views: string[]; faults: { rule: string; needs: string; places: { page: string; selector: string; words: string; says: string; views: string[] }[] }[] };
  assert.equal(out.version, '0.2.0');
  assert.equal(out.views.length, 8);
  assert.deepEqual(out.faults.map(({ rule, needs, places }) => ({ rule, needs, places })), [{ rule: 'contrast', needs: '4.5 at 14 px', places: [{ page: 'http://localhost:3000/a', selector: '.price', words: 'Play', says: 'something is wrong', views: ['desk-light'] }] }]);
});
