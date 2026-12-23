// What is said of a load, from the snapshot alone: the badge's line in each of its states, what is read out and how
// often, the list's order and how it is held, and its foot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDBACK_MESSAGES as words } from './feedback-messages.ts';
import { badgeLook, footOf, groupNeeds, hereOf, NOTHING_SAID, sentence, toSay, type NeedGroup, type Said } from './readiness-model.ts';
import { onItsWay, type Need, type NeedState, type ReadinessSnapshot } from './readiness-store.ts';

const need = (id: string, state: NeedState, more: Partial<Need> = {}): Need => ({ id, name: `${id}.jpg`, kind: 'picture', state, ...more });
/** A snapshot of these needs, as a store gives one while it shows a load; `more` says otherwise. */
function snap(needs: readonly Need[], more: Partial<ReadinessSnapshot> = {}): ReadinessSnapshot {
  const goes = needs.some((n) => onItsWay(n.state));
  const failed = needs.filter((n) => n.state === 'failed').length;
  return { needs, total: needs.length, ready: hereOf(needs), failed, share: 0.5, soonReady: !needs.some((n) => n.soon && onItsWay(n.state)), left: null, shown: goes || failed > 0, done: !goes, offline: false, ...more };
}
const here = (n: number, more: Partial<Need> = {}): Need[] => Array.from({ length: n }, (_, i) => need(`here${i}`, 'ready', more));

test('the badge: a count while it loads, ready to play once what is needed soon is here, what could not load, no connection, and nothing at rest', () => {
  const look = (now: ReadinessSnapshot, open = false) => badgeLook(now, words, open);
  const loading = [...here(14), need('a', 'loading', { soon: true }), ...Array.from({ length: 24 }, (_, i) => need(`w${i}`, 'waiting'))];
  assert.deepEqual(look(snap(loading)), { state: 'loading', words: '14 of 39', name: 'Loading: 14 of 39' });
  // Nothing of a load that is not shown, nor once all is here.
  assert.equal(look(snap(loading, { shown: false })), null);
  assert.equal(look(snap(here(39))), null);
  assert.equal(look(snap([])), null);
  // Once what is needed soon is here, and something else is on its way.
  const soon = loading.map((n) => (n.id === 'a' ? { ...n, state: 'ready' as const } : n));
  assert.deepEqual(look(snap(soon)), { state: 'playable', words: 'Ready to play · 15 of 39', name: 'Ready to play: 15 of 39' });
  // Where nobody said what is needed soon, that is not said either.
  assert.equal(look(snap(soon.map(({ soon: _, ...n }) => n)))!.state, 'loading');
  // All here and still shown: its count is whole, and it does not say that it can be played beside nothing to wait for.
  assert.deepEqual(look(snap(here(5, { soon: true }), { shown: true, done: false })), { state: 'loading', words: '5 of 5', name: 'Loading: 5 of 5' });
  // What could not load comes before how the rest goes, and stays when nothing else goes on.
  const failed = [...soon, need('f', 'failed')];
  assert.deepEqual(look(snap(failed)), { state: 'failed', words: '1 could not load', name: '1 could not load' });
  assert.equal(look(snap([...here(3), need('f', 'failed'), need('g', 'failed')]))!.words, '2 could not load');
  // With no connection: how much of what is needed soon is here, or of everything when nobody said.
  const offline = [need('a', 'ready', { soon: true }), need('b', 'failed', { soon: true }), need('c', 'waiting', { soon: true }), need('d', 'waiting')];
  assert.deepEqual(look(snap(offline, { offline: true })), { state: 'offline', words: 'Offline · 1 of 3', name: 'Offline: 1 of 3' });
  assert.equal(look(snap([need('a', 'ready'), need('d', 'waiting')], { offline: true }))!.words, 'Offline · 1 of 2');
  assert.equal(look(snap(here(2), { offline: true })), null, 'offline with everything here is no news of the piece');
});

test('the badge while its list is open: it stays, whatever becomes of the load', () => {
  assert.deepEqual(badgeLook(snap(here(4)), words, true), { state: 'here', words: 'Everything is here', name: 'Everything is here' });
  assert.equal(badgeLook(snap([]), words, true)!.state, 'here');
  assert.equal(badgeLook(snap(here(4), { offline: true }), words, true)!.state, 'here', 'with no connection as well');
  // A load that has begun and is not shown yet.
  assert.deepEqual(badgeLook(snap([...here(3), need('a', 'loading')], { shown: false }), words, true)!.words, '3 of 4');
  assert.equal(badgeLook(snap([...here(3), need('a', 'failed')]), words, true)!.state, 'failed');
});

/** What is read out as these follow each other. */
function said(...all: ReadinessSnapshot[]): string[] {
  let was: Said = NOTHING_SAID;
  return all.map((now) => {
    const next = toSay(was, now, words);
    was = next.said;
    return next.line;
  });
}

test('read out: once as a load is shown, once when it can be played, once when all is here; never a count', () => {
  const at = (ready: number, more: Partial<ReadinessSnapshot> = {}) => snap([...here(ready, { soon: true }), ...Array.from({ length: 6 - ready }, (_, i) => need(`w${i}`, 'waiting', { soon: ready + i < 3 }))], more);
  assert.deepEqual(said(at(0, { shown: false }), at(0), at(1), at(2), at(3), at(4), at(5), at(6, { shown: true, done: false }), at(6), at(6)), [
    '',
    'Loading what this piece needs.',
    '',
    '',
    'Ready to play.',
    '',
    '',
    '',
    'Everything is here.',
    '',
  ]);
  // The next load is said anew.
  assert.deepEqual(said(at(2), at(6), at(2)), ['Loading what this piece needs.', 'Everything is here.', 'Loading what this piece needs.']);
  // Nothing of one that is not shown, whatever can be done already.
  assert.deepEqual(said(at(4, { shown: false }), at(4)), ['', 'Loading what this piece needs. Ready to play.']);
  // The person goes on to a part that is not here: it is ready again as that is, and has been said. Said anew of the next load.
  const on = (state: NeedState) => snap([...here(3, { soon: true }), need('next', state, { soon: true }), need('w', 'waiting')]);
  assert.deepEqual(said(at(3), on('loading'), on('ready'), snap(here(5)), on('ready')), ['Loading what this piece needs. Ready to play.', '', '', 'Everything is here.', 'Loading what this piece needs. Ready to play.']);
  // Told together, said together.
  assert.deepEqual(said(at(4)), ['Loading what this piece needs. Ready to play.']);
  // Over before anything could be said of it: nothing is, though it is shown for a moment more.
  assert.deepEqual(said(at(6, { shown: true, done: false }), at(6)), ['', '']);
});

test('read out: each thing that could not load, once, by its name and its reason; several together by their number', () => {
  const a = need('a', 'failed', { reason: 'The server did not answer' });
  const b = need('b', 'failed');
  const c = need('c', 'failed');
  const more = need('w', 'waiting');
  assert.deepEqual(said(snap([a, more]), snap([a, more]), snap([a, b, more]), snap([a, b, c, more])), [
    'Loading what this piece needs. a.jpg: Could not load. The server did not answer.',
    '',
    'b.jpg: Could not load. No reason was given.',
    'c.jpg: Could not load. No reason was given.',
  ]);
  assert.deepEqual(said(snap([a, b, c])), ['3 could not load.']);
  // Several on top of what could not before: the number is the badge's, of all that could not.
  assert.deepEqual(said(snap([a, more]), snap([a, b, c, more]))[1], badgeLook(snap([a, b, c, more]), words, false)!.words + '.');
  // Asked for again, and again without luck: said again. What is left at the end is not everything.
  const again = { ...a, state: 'loading' as const };
  assert.deepEqual(said(snap([a, ...here(2)]), snap([again, ...here(2)]), snap([a, ...here(2)])), [
    'a.jpg: Could not load. The server did not answer.',
    'Loading what this piece needs.',
    'a.jpg: Could not load. The server did not answer.',
  ]);
  // One that was here, asked for again beside what could not load, is counted as here still: it is a load all the same.
  assert.deepEqual(said(snap([b, ...here(2)]), snap([b, ...here(1), need('here1', 'loading')], { ready: 2 })), ['b.jpg: Could not load. No reason was given.', 'Loading what this piece needs.']);
  // While something needed soon is missing it cannot be played as it was made.
  assert.deepEqual(said(snap([need('s', 'ready', { soon: true }), a, more])), ['Loading what this piece needs. a.jpg: Could not load. The server did not answer.']);
  // Words that end as a sentence does, a Chinese or a Japanese one too, are given no full stop more.
  assert.deepEqual(['Gone.', 'Gone?', 'Gone…', '準備中。', '準備中！', '準備中？', 'Gone'].map(sentence), ['Gone.', 'Gone?', 'Gone…', '準備中。', '準備中！', '準備中？', 'Gone.']);
});

test('read out: that there is no connection, once as it goes, and only of a load', () => {
  const some = [...here(1), need('a', 'loading')];
  assert.deepEqual(said(snap(some), snap(some, { offline: true }), snap(some, { offline: true }), snap(some), snap(some, { offline: true })), [
    'Loading what this piece needs.',
    'Offline: 1 of 2.',
    '',
    '',
    'Offline: 1 of 2.',
  ]);
  assert.deepEqual(said(snap(here(2), { offline: true })), ['']);
});

const KINDS = { font: {}, picture: {}, sound: {} };
const drawn = (groups: readonly NeedGroup[]): string[] => groups.map((group) => `${group.kind}: ${group.needs.map((n) => n.id).join(' ')}`);

test('the list’s order: what could not load, what is coming, what waits, what is here; the kinds by their first, then as they were given', () => {
  const f = (id: string, state: NeedState): Need => need(id, state, { kind: 'font' });
  const needs = [need('p1', 'ready'), need('p2', 'waiting'), need('p3', 'loading'), need('p4', 'failed'), need('p5', 'preparing'), need('p6', 'failed'), f('f1', 'ready'), f('f2', 'loading'), need('s1', 'loading', { kind: 'sound' }), need('x', 'loading', { kind: 'odd' })];
  assert.deepEqual(drawn(groupNeeds(needs, KINDS)), ['picture: p4 p6 p3 p5 p2 p1', 'font: f2 f1', 'sound: s1', 'odd: x']);
  // With nothing failed the fonts, named first, lead those that are as far.
  assert.deepEqual(drawn(groupNeeds(needs.filter((n) => n.state !== 'failed'), KINDS)), ['font: f2 f1', 'picture: p3 p5 p2 p1', 'sound: s1', 'odd: x']);
  assert.deepEqual(drawn(groupNeeds(here(2), KINDS)), ['picture: here0 here1']);
  assert.deepEqual(groupNeeds([], KINDS), []);
  assert.deepEqual(needs.map((n) => n.id).join(' '), 'p1 p2 p3 p4 p5 p6 f1 f2 s1 x', 'what was given is left as it was');
});

test('the list’s order under a hand: each row stays where it stands, what is new comes last of its kind, and what has gone leaves', () => {
  const was = groupNeeds([need('a', 'loading'), need('b', 'waiting'), need('c', 'ready'), need('f', 'loading', { kind: 'font' })], KINDS);
  assert.deepEqual(drawn(was), ['font: f', 'picture: a b c']);
  const now = [need('a', 'ready'), need('c', 'ready'), need('f', 'ready', { kind: 'font' }), need('n', 'failed'), need('s', 'loading', { kind: 'sound' }), need('o', 'failed')];
  const held = groupNeeds(now, KINDS, was);
  assert.deepEqual(drawn(held), ['font: f', 'picture: a c n o', 'sound: s']);
  assert.deepEqual(held[1]!.needs.map((n) => n.state), ['ready', 'ready', 'failed', 'failed'], 'as they are now');
  assert.deepEqual(drawn(groupNeeds(now, KINDS)), ['picture: n o a c', 'sound: s', 'font: f'], 'and in order again once let go');
});

test('the foot: how much has come and how long it will take, by count where no size is known, and what stands in the way', () => {
  const foot = (needs: Need[], left: number | null = 3.2, offline = false): string => footOf(needs, left, offline, words);
  const some = [need('a', 'ready', { bytes: 3.1e6 }), need('b', 'loading', { bytes: 2e6, got: 1e6 }), need('c', 'waiting', { bytes: 7.5e6 }), need('d', 'waiting')];
  assert.equal(foot(some), '4.1 MB of 12.6 MB · about 3 s left');
  assert.equal(foot(some, null), '4.1 MB of 12.6 MB');
  assert.equal(foot(some, 3.2, true), '4.1 MB of 12.6 MB · Offline');
  assert.equal(foot(some.map(({ bytes: _, got: __, ...n }) => n)), '1 of 4 · about 3 s left');
  // Of what could not load nothing has come, and there is no time left to wait for.
  assert.equal(foot([need('a', 'ready', { bytes: 1e6 }), need('b', 'failed', { bytes: 1e6 })]), '1.0 MB of 2.0 MB');
  assert.equal(foot([need('a', 'ready', { bytes: 1e6 }), need('b', 'preparing', { bytes: 1e6 })], 0.4), '2.0 MB · less than a second left');
  assert.equal(foot(here(3, { bytes: 2e6 })), 'Everything is here · 6.0 MB');
  assert.equal(foot(here(3)), 'Everything is here');
  assert.equal(foot([], null, true), 'Everything is here');
});

test('sizes and times are said in the units a person has them in', () => {
  assert.deepEqual([0, 999, 1000, 99_400, 100_000, 2_440_000, 999_940_000, 999_960_000, 1_250_000_000].map((n) => words.sizeOf(n, n)), ['0 B', '999 B', '1 KB', '99 KB', '0.1 MB', '2.4 MB', '999.9 MB', '1.0 GB', '1.3 GB']);
  assert.equal(words.sizeOf(480_000, 2_400_000), '0.5 MB of 2.4 MB');
  // What came at once took a tenth of a second, and never none.
  assert.deepEqual([0, 0.04, 0.26, 9.94, 9.95, 75.4, 90, 5400].map(words.took), ['0.1 s', '0.1 s', '0.3 s', '9.9 s', '10 s', '75 s', '2 min', '90 min']);
  assert.deepEqual([0.4, 1, 89, 90, 600].map(words.secondsLeft), ['less than a second left', 'about 1 s left', 'about 89 s left', 'about 2 min left', 'about 10 min left']);
});
