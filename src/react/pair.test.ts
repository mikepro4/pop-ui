// Pair: linked, one gesture is one commit of both numbers; the proportion holds and stops where either number ends;
// each side is a Value; the link is not a value; its rows under a finger.
import { dom, key } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { drag, escape, mountPart, press, twice, type Tree } from './numbers.test-helper.ts';
import { Pair, pairAt, pairLimits, type PairProps, type PairSide } from './pair.ts';
import type { Two } from './two-numbers.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
});

const SIDES: readonly [PairSide, PairSide] = [
  { label: 'Width', prefix: 'W', unit: 'px', step: 1, min: 1, resetValue: 1080 },
  { label: 'Height', prefix: 'H', unit: 'px', step: 1, min: 1, resetValue: 1350 },
];
const SIZE = { label: 'Size', sides: SIDES, linked: true, onLink: () => {} };
const START: Two = [1080, 1350];
const letter = (t: Tree, i: number): Element => t.host.querySelectorAll('.pu-value__prefix')[i]!;
const field = (t: Tree, i: number): HTMLInputElement => t.host.querySelectorAll('input')[i]!;
const shown = (t: Tree): string[] => [field(t, 0).value, field(t, 1).value];
/** Sideways from the letter by `px`, in tenths. */
const across = (px: number): [number, number][] => Array.from({ length: 11 }, (_, i) => [500 + (px * i) / 10, 10]);

test('linked: a scrub of the width to a half takes the height with it, inputs of both, one commit of both', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, SIZE);
  await drag(letter(t, 0), across(-1080));
  assert.ok(probe.inputs.length > 5 && probe.inputs.every(([w, x]) => Math.abs(x / w - 1.25) < 0.001), 'every input holds the proportion');
  assert.equal(probe.commits.length, 1);
  const { value, from, label, gesture } = probe.commits[0]!;
  assert.deepEqual([value, from, label], [[540, 675], [1080, 1350], 'Size']);
  assert.match(gesture, /^scrub:/);
  assert.deepEqual(shown(t), ['540', '675']);
});

test('linked, for an application that applies commits only: the other number follows on the screen all the same', async () => {
  const { t, draws } = mountPart<Two, PairProps>(Pair, 'C', START, SIZE);
  const before = draws.count;
  await drag(letter(t, 0), across(-1080), { release: false });
  assert.deepEqual(shown(t), ['540', '675']);
  assert.ok(draws.count - before <= 1, `${draws.count - before} draws`);
  await escape();
  assert.deepEqual(shown(t), ['1080', '1350'], 'and both go back');
});

test('unlinked, each side moves alone; its commit still carries both', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, linked: false });
  await drag(letter(t, 1), across(-100));
  assert.deepEqual([probe.commits[0]!.value, probe.commits[0]!.from], [[1080, 1300], [1080, 1350]]);
});

test('linked with the height at its most: the width stops where the height reached it', async () => {
  const sides = [SIDES[0], { ...SIDES[1], max: 1400 }] as const;
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, sides });
  assert.equal(field(t, 0).getAttribute('aria-valuemax'), '1120', 'the limit the other leaves it is said');
  await drag(letter(t, 0), across(900));
  assert.deepEqual(probe.commits[0]!.value, [1120, 1400]);
  assert.ok(probe.inputs.every(([w, x]) => w <= 1120 && x <= 1400));
});

test('linked, back and forth over a long scrub does not drift: back where it began is a cancel', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', [333, 777], SIZE);
  await drag(letter(t, 0), [...across(-600), ...across(-600).reverse()]);
  assert.deepEqual([probe.commits.length, probe.cancels, probe.value()], [0, [[333, 777]], [333, 777]]);
});

test('a side at 0 carries nothing: the other does not move; the other’s own 0 stays 0', async () => {
  const sides = SIDES.map(({ min: _min, ...side }) => side) as unknown as readonly [PairSide, PairSide];
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', [0, 50], { ...SIZE, sides });
  await drag(letter(t, 0), across(40));
  assert.deepEqual(probe.commits[0]!.value, [20, 50]);
  assert.deepEqual(pairAt(0, 40, [20, 0], sides, true), [40, 0]);
  assert.deepEqual(pairLimits(0, [20, 0], sides, true), {});
});

test('the limits the other side leaves, worked out by hand, with numbers below zero and a start outside', () => {
  const side = (min?: number, max?: number): PairSide => ({ label: 'X', step: 1, resetValue: 0, ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) });
  assert.deepEqual(pairLimits(0, [10, -20], [side(), side(-40, 10)], true), { min: -5, max: 20 });
  assert.deepEqual(pairLimits(0, [-10, 20], [side(), side(0, 40)], true), { min: -20, max: 0 });
  assert.deepEqual(pairLimits(0, [10, 50], [side(0, 100), side(0, 40)], true), { min: 0, max: 10 }, 'where it began is within them');
  assert.deepEqual(pairLimits(0, [10, 50], [side(0, 100), side(0, 40)], false), { min: 0, max: 100 }, 'its own when not linked');
});

test('Esc during a scrub puts both back with one cancel', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, SIZE);
  await drag(letter(t, 0), across(-400), { release: false });
  await escape();
  assert.deepEqual([probe.commits.length, probe.cancels, probe.value(), shown(t)], [0, [START], START, ['1080', '1350']]);
});

test('typed and stepped in a field, linked: one commit of both at ↵, and the number that followed is said once', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, SIZE);
  await act(async () => field(t, 0).focus());
  await typeInto(field(t, 0), '*2');
  await press(field(t, 0), 'Enter');
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value, probe.commits[0]!.from], [1, [2160, 2700], START]);
  assert.equal(dom.document.querySelector('[data-pop-ui-announcer]')?.textContent, 'Height, 2700 pixels');
  await press(field(t, 0), 'ArrowUp', 3);
  assert.equal(probe.commits.length, 1, 'steps in a field are one session');
  assert.equal(field(t, 1).value, '2705');
  await act(async () => field(t, 1).focus());
  assert.deepEqual(probe.commits[1]!.value, [2164, 2705]);
  await press(field(t, 1), 'ArrowDown');
  await press(field(t, 1), 'Escape');
  assert.deepEqual([probe.commits.length, probe.cancels.length, probe.value()], [2, 1, [2164, 2705]]);
});

test('a finger’s scrub of one letter while the other field is being typed in: the typing ends first, as its own commit', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'C', START, SIZE);
  await act(async () => field(t, 0).focus());
  await press(field(t, 0), 'ArrowUp', 7);
  await drag(letter(t, 1), across(-100), { pointerType: 'touch' });
  assert.equal(probe.commits.length, 2);
  const [a, b] = probe.commits;
  assert.deepEqual([a!.value, a!.from], [[1088, 1360], START]);
  assert.deepEqual(b!.from, a!.value, 'the second begins where the first ended');
  assert.equal(b!.value[1], 1310);
});

test('a double press on a letter resets its side, the other following when linked; the label says which', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', [540, 675], SIZE);
  await twice(letter(t, 0));
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value, probe.commits[0]!.label], [1, [1080, 1350], 'Width reset']);
  cleanup();
  const alone = mountPart<Two, PairProps>(Pair, 'E', [540, 675], { ...SIZE, linked: false });
  await twice(letter(alone.t, 0));
  assert.deepEqual(alone.probe.commits[0]!.value, [1080, 675]);
});

test('the link is not a value: its press tells onLink alone; it is named the same, on or off; a place has none', async () => {
  const links: boolean[] = [];
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, onLink: (on: boolean) => links.push(on) });
  const link = t.q<HTMLButtonElement>('.pu-pair__link');
  assert.deepEqual([link.getAttribute('aria-label'), link.getAttribute('aria-pressed')], ['Keep the proportion', 'true']);
  assert.ok(link.previousElementSibling?.classList.contains('pu-value'), 'after the two fields, never between them');
  await act(async () => link.click());
  assert.deepEqual([links, probe.commits.length, probe.inputs.length], [[false], 0, 0]);
  cleanup();
  const { linked: _l, onLink: _o, ...place } = SIZE;
  assert.ok(mountPart<Two, PairProps>(Pair, 'E', START, place).t.q('.pu-pair__link') === null);
});

test('in a form a press on the link sends nothing', () => {
  let [sent, linked] = [0, 0];
  const m = mount(h('form', { onSubmit: (event: { preventDefault(): void }) => (event.preventDefault(), void (sent += 1)) }, h(Pair, { ...SIZE, value: START, onCommit() {}, onLink: () => void (linked += 1) })));
  const link = m.find<HTMLButtonElement>('.pu-pair__link')!;
  assert.equal(link.getAttribute('type'), 'button');
  act(() => link.click());
  assert.deepEqual([linked, sent], [1, 0]);
});

test('its states, and a reader: a group by the pair’s name, each field by its own and the pair’s', () => {
  const states: [object, string][] = [
    [{ linked: false }, 'rest'],
    [{}, 'linked'],
    [{ mixed: [true, false] }, 'mixed'],
    [{ keyed: 'here' }, 'keyed'],
    [{ keyed: 'some' }, 'between'],
    [{ error: 'Too wide' }, 'error'],
    [{ disabled: 'Locked' }, 'disabled'],
    [{ loading: true }, 'loading'],
  ];
  for (const [more, state] of states) {
    const { t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, ...more });
    const root = t.q('.pu-pair');
    assert.deepEqual([root.getAttribute('data-state'), root.getAttribute('role'), root.getAttribute('aria-label')], [state, 'group', 'Size']);
    if (state === 'mixed') assert.deepEqual([field(t, 0).placeholder, shown(t)], ['Mixed', ['', '1350']]);
    if (state === 'rest') {
      assert.equal(field(t, 0).getAttribute('aria-label'), 'Width');
      assert.equal(dom.document.getElementById(field(t, 0).getAttribute('aria-describedby')!)?.textContent, 'Size');
    }
    cleanup();
  }
  const { t } = mountPart<Two, PairProps>(Pair, 'E', [1080, 9000], { ...SIZE, error: 'Too tall', sides: [SIDES[0], { ...SIDES[1], max: 8000 }] });
  assert.deepEqual([...t.host.querySelectorAll('.pu-value')].map((el) => el.getAttribute('data-state')), ['rest', 'error'], 'the ring is round the side that is wrong');
});

test('a linked gesture beside a mixed side leaves it saying Mixed', async () => {
  const { t } = mountPart<Two, PairProps>(Pair, 'C', START, { ...SIZE, mixed: [false, true] });
  await drag(letter(t, 0), across(-1080), { release: false });
  assert.deepEqual(shown(t), ['540', '']);
});

test('in a row the row’s menu answers; the part going away mid-scrub is one cancel', async () => {
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, SIZE, (part) => h(ValueRow.Custom, { label: 'Size', onReset: () => {}, children: part }));
  await act(async () => key(t.host.querySelector('input')!, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 1);
  await escape();
  await drag(letter(t, 0), across(-100), { release: false });
  t.unmount();
  assert.deepEqual([probe.commits.length, probe.cancels.length], [0, 1]);
});

test('under a finger: two rows and the link at the first; a tap opens that side’s Dial, whose commit is of both', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, SIZE);
  const rows = [...t.host.querySelectorAll<HTMLElement>('.pu-pair__row')];
  assert.deepEqual(rows.map((row) => row.getAttribute('aria-label')), ['Width: 1080 pixels', 'Height: 1350 pixels']);
  await act(async () => rows[0]!.click());
  const ruler = dom.document.querySelector<HTMLElement>('[role="dialog"] .pu-dial__ruler')!;
  await press(ruler, 'ArrowDown', 7, {}, false);
  assert.match(rows[1]!.textContent!, /1340/, 'the other row moves with it');
  await act(async () => key(ruler, 'keyup', 'ArrowDown'));
  assert.deepEqual([probe.commits.length, probe.commits[0]!.value, probe.commits[0]!.from], [1, [1072, 1340], START]);
});

test('alone with an error or a reason, no two elements have one id, and each field says its pair and the reason once', () => {
  for (const [more, words] of [[{ error: 'Out of range' }, 'Out of range'], [{ disabled: 'Locked' }, 'Locked']] as const)
    for (const density of ['compact', 'touch']) {
      dom.document.documentElement.setAttribute('data-density', density);
      const { t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, ...more });
      const ids = [...t.host.querySelectorAll('[id]')].map((el) => el.id);
      assert.equal(new Set(ids).size, ids.length, `${density}: ${ids}`);
      for (const el of t.host.querySelectorAll(density === 'touch' ? '.pu-pair__row' : 'input')) {
        const said = el.getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent ?? '').join(' ');
        assert.match(said, /^Size/, density);
        assert.equal(said.split(words).length, 2, `${density}: ${said}`);
      }
      cleanup();
    }
});

test('on its Dial a linked number’s steps are its own, not counted from where the other leaves it', async () => {
  dom.document.documentElement.setAttribute('data-density', 'touch');
  const sides = SIDES.map((side) => ({ ...side, max: 8000 })) as unknown as readonly [PairSide, PairSide];
  const { probe, t } = mountPart<Two, PairProps>(Pair, 'E', START, { ...SIZE, sides });
  await act(async () => t.host.querySelectorAll<HTMLElement>('.pu-pair__row')[1]!.click());
  await drag(dom.document.querySelector('[role="dialog"] .pu-dial__ruler')!, [[300, 10], [280, 10], [240, 10]]);
  assert.equal(probe.value()[1] % 1, 0, String(probe.value()));
});
