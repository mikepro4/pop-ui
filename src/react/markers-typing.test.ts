// What is typed as a flag, a grip, the ruler or a key is pressed: it is kept first, once, for what it was typed for, and
// what the press takes in hand is taken as it then stands. A press need not take the keyboard (a finger's never does as
// it drags), so nothing here gives it to what is pressed.
import { dom, pointer } from './dom.test-helper.ts';
import { wait } from './clock.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { down, laid, mark, move, open, strike, tap, up, xAt, type Page } from './markers.test-helper.ts';
import { TextField } from './text-field.ts';
import { Value } from './value.ts';

let relay: (() => void) | null = null;
afterEach(() => {
  relay?.();
  relay = null;
  cleanup();
});

const scoped = (pointerType: string, timeline: ReactNode): ReactNode => h('div', { 'data-density': pointerType === 'touch' ? 'touch' : 'compact' }, timeline);
const drag = async (el: Element, from: number, by: number, pointerType: string): Promise<void> => {
  await down(el, from, { pointerType });
  await move(from + by / 2, { pointerType });
  await move(from + by, { pointerType });
  await up(from + by, { pointerType });
};
const QUARTER = xAt(0.25) - xAt(0);

// ------------------------------------------------------------------------------------------- a number of the page's

/** A page with a field of its own over the timeline, for the time of the marker "a". */
async function page(heard: string[], pointerType: string): Promise<Page> {
  relay = laid();
  const p: Page = open({
    markers: [mark('a', 1), mark('b', 2.5)],
    wrap: (timeline: ReactNode) =>
      h(
        'div',
        null,
        h('div', { id: 'time' }, h(Value, { label: 'Time', defaultValue: 1, step: 0.01, resetValue: 0, onCommit: (c) => (heard.push(`kept ${c.value}`), p.set({ markers: p.now().markers.map((m) => (m.id === 'a' ? { ...m, t: c.value } : m)) })) })),
        scoped(pointerType, timeline),
      ),
    timeline: { onTime: (t: number) => void heard.push(`time ${t}`) },
  });
  await wait(5);
  return p;
}
const type = async (text: string): Promise<void> => {
  const field = dom.document.querySelector<HTMLInputElement>('#time input')!;
  act(() => field.focus());
  await typeInto(field, text);
};
const chosen = (p: Page): string[] => p.m.all('.pu-markers__flag[data-chosen]').map((el) => el.dataset.puMarker!);

for (const pointerType of ['mouse', 'touch']) {
  test(`by a ${pointerType}: the time of a marker typed, then another one pressed: kept for the first, and the second is chosen`, async () => {
    const heard: string[] = [];
    const p = await page(heard, pointerType);
    await tap(p.tab('a'), xAt(1) + 6, { pointerType });
    await wait(520);
    heard.length = 0;
    await type('2');
    await tap(p.tab('b'), xAt(2.5) + 6, { pointerType });
    assert.deepEqual(heard, ['kept 2', 'time 2.5']);
    assert.deepEqual([chosen(p), p.now().markers.map((m) => m.t)], [['b'], [2, 2.5]]);
  });

  test(`by a ${pointerType}: the time of a marker typed, then that marker pressed: the playhead goes to where it then stands`, async () => {
    const heard: string[] = [];
    const p = await page(heard, pointerType);
    await type('2');
    await tap(p.tab('a'), xAt(1) + 6, { pointerType });
    assert.deepEqual(heard, ['kept 2', 'time 2']);
    assert.deepEqual(chosen(p), ['a']);
  });

  test(`by a ${pointerType}: the time of a marker typed, then that marker dragged: it is carried from where it then stands`, async () => {
    const heard: string[] = [];
    const p = await page(heard, pointerType);
    await tap(p.tab('a'), xAt(1) + 6, { pointerType });
    await wait(520);
    await type('2');
    await drag(p.tab('a'), xAt(1) + 6, QUARTER, pointerType);
    assert.deepEqual(p.told.markers.map((c) => [c.from[0]!.t, c.value[0]!.t]), [[2, 2.25]]);
  });
}

test('a finger that scrolls the lanes from under a flag keeps nothing: what is typed goes on', async () => {
  const heard: string[] = [];
  const p = await page(heard, 'touch');
  await type('2');
  const under = { pointerType: 'touch', y: 40 };
  const lane = p.m.find('[data-pu-lane="opacity"]')!;
  await down(lane, xAt(2.5) + 6, under);
  await move(xAt(2.5) - 30, under);
  // The browser has it from here, and takes the pointer back.
  await act(async () => pointer(lane, 'pointercancel', xAt(2.5) - 30, under));
  assert.deepEqual([heard, dom.document.querySelector<HTMLInputElement>('#time input')!.value], [[], '2']);
});

// ---------------------------------------------------------------------------------------------------- a marker's name

/** The name of the marker "a" in a field: its popover's, or one that the page has over the timeline. */
const FIELDS = { 'its popover': '[data-pu-field="name"] input', 'a field of the page': '#name input' };
/** What is pressed, and what the page then hears by a mouse and by a finger, which moves only a grip and what is chosen. */
const PRESSES: Record<string, { mouse: string; touch: string; press(p: Page, pointerType: string): Promise<void> }> = {
  'the ruler': { mouse: 'scrub', touch: 'scrub', press: (p, pointerType) => tap(p.m.find('.pu-timeline__ruler')!, xAt(3), { pointerType }) },
  'another flag': { mouse: 'time', touch: 'time', press: (p, pointerType) => tap(p.tab('b'), xAt(2.5) + 6, { pointerType }) },
  'another flag, with travel': { mouse: 'moved', touch: 'scrub', press: (p, pointerType) => drag(p.tab('b'), xAt(2.5) + 6, QUARTER, pointerType) },
  'a key': { mouse: 'chosen', touch: 'chosen', press: (p, pointerType) => tap(p.m.find('[data-pu-key="k"]')!, xAt(1), { pointerType }) },
  'the loop’s grip': { mouse: 'loop', touch: 'loop', press: (p, pointerType) => drag(p.loop('to'), xAt(3.5) + 3, -QUARTER, pointerType) },
  'the loop’s foot': { mouse: 'time', touch: 'scrub', press: (p, pointerType) => tap(p.loop('area'), xAt(2), { pointerType }) },
  'the loop’s foot, with travel': { mouse: 'loop', touch: 'scrub', press: (p, pointerType) => drag(p.loop('area'), xAt(2), QUARTER, pointerType) },
};

/** Types half a name over the old one, presses, and gives what the page was told, in its order. */
async function half(where: string, field: string, pointerType: string, press: (p: Page, pointerType: string) => Promise<void>, escaped: boolean): Promise<string[]> {
  const log: string[] = [];
  const letGo = laid();
  const p = open({
    markers: [mark('a', 1, { name: 'Lands' }), mark('b', 2.5)],
    area: { from: 0.25, to: 3.5 },
    wrap: (timeline: ReactNode) => h('div', null, h('div', { id: 'name' }, h(TextField, { label: 'Name', defaultValue: 'Lands', onCommit: (c) => void log.push(`kept ${c.value}`) })), scoped(pointerType, timeline)),
    props: {
      onMarkersCommit: (c) => void log.push(c.label === 'Rename marker' ? `kept ${c.value[0]!.name}` : 'moved'),
      onWorkAreaInput: () => void log.push('loop'),
    },
    timeline: { onTime: () => void log.push('time'), onTimeInput: () => void log.push('scrub'), onSelect: () => void log.push('chosen') },
  });
  await wait(5);
  if (where === 'its popover') await act(async () => p.acts.edit('a', 'name'));
  await wait(5);
  const input = dom.document.querySelector<HTMLInputElement>(field)!;
  act(() => input.focus());
  await typeInto(input, 'Lan');
  if (escaped) await strike('Escape');
  assert.deepEqual([input.value, log.length], [escaped ? 'Lands' : 'Lan', 0]);
  await press(p, pointerType);
  if (where === 'its popover') assert.equal(p.tab('a').textContent, escaped ? 'Lands' : 'Lan');
  p.m.unmount();
  letGo();
  return log;
}

for (const [where, field] of Object.entries(FIELDS))
  for (const pointerType of ['mouse', 'touch'] as const)
    test(`by a ${pointerType}: letters half typed in a marker’s name, in ${where}, are kept once by a press elsewhere, before what was pressed is told; after Esc there is only the old name`, async () => {
      for (const [what, { press, ...hears }] of Object.entries(PRESSES)) {
        const plain = await half(where, field, pointerType, press, true);
        assert.ok(plain.includes(hears[pointerType]) && !plain.some((line) => line.startsWith('kept')), `${what}, after Esc: ${plain}`);
        assert.deepEqual(await half(where, field, pointerType, press, false), ['kept Lan', ...plain], what);
      }
    });
