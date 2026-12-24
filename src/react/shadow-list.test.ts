// ShadowList: shadows added, hidden, doubled, put in order and taken away, each one commit of the whole list; the chosen one's
// values, in px of the words' size; many inputs and one commit for a gesture, none at Esc; and the choice and what is typed
// going with their shadow.
import { dom } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { cleanup, press as click } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { drag, escape, mountPart, press, type Tree } from './numbers.test-helper.ts';
import { ShadowList, type ShadowListProps } from './shadow-list.ts';
import type { LookShadow } from '../looks/look.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
});

type List = readonly LookShadow[];
const NEAR: LookShadow = { kind: 'drop', x: 0, y: 0.1, blur: 0.2, spread: 0, colour: '#101010', opacity: 0.2 };
const FAR: LookShadow = { kind: 'drop', x: 0, y: 1, blur: 2, spread: -0.5, colour: '#202020', opacity: 0.4 };
const EDGE: LookShadow = { kind: 'inner', x: 0, y: 0.05, blur: 0, spread: 0, colour: '#ffffff', opacity: 0.5 };
const three: List = [NEAR, FAR, EDGE];
const shown = (start: List = three, props: Partial<ShadowListProps> = {}, consumer: 'E' | 'C' = 'E') => mountPart<List, ShadowListProps>(ShadowList, consumer, start, { em: 20, ...props });

const items = (t: Tree): HTMLElement[] => Array.from(t.host.querySelectorAll<HTMLElement>('.pu-listitem__row'));
const names = (t: Tree): (string | null)[] => items(t).map((one) => one.querySelector('.pu-listitem__name')!.textContent);
const chosen = (t: Tree): number => items(t).findIndex((one) => one.hasAttribute('data-chosen'));
const button = (name: string): HTMLButtonElement => {
  const found = Array.from(dom.document.querySelectorAll<HTMLButtonElement>('button')).find((one) => (one.getAttribute('aria-label') ?? one.textContent) === name);
  assert.ok(found, `no button "${name}"`);
  return found;
};
const row = (t: Tree, name: string): HTMLElement => Array.from(t.host.querySelectorAll<HTMLElement>('.pu-shadowlist__rows .pu-value-row')).find((one) => one.querySelector('.pu-value-row__word, .pu-value-row__name')?.textContent === name)!;
const field = (t: Tree, name: string, i = 0): HTMLInputElement => row(t, name).querySelectorAll('input')[i]!;
/** Typed in a field, and ↵. */
async function enter(input: HTMLInputElement, text: string): Promise<void> {
  await act(async () => input.focus());
  await typeInto(input, text);
  await press(input, 'Enter');
}

test('the shadows by name, those of one kind numbered; the first is chosen, and its values are in px of the words’ size', () => {
  const { t } = shown();
  assert.deepEqual(names(t), ['Outer 1', 'Outer 2', 'Inner']);
  assert.equal(chosen(t), 0);
  assert.deepEqual([field(t, 'Offset', 1).value, field(t, 'Blur').value, field(t, 'Spread').value], ['2', '4', '0']);
  click(items(t)[1]!.querySelector('.pu-listitem__name')!);
  assert.equal(chosen(t), 1);
  assert.deepEqual([field(t, 'Offset', 1).value, field(t, 'Blur').value, field(t, 'Spread').value], ['20', '40', '-10']);
});

test('without the words’ size they are in ems', () => {
  const { t } = mountPart<List, ShadowListProps>(ShadowList, 'E', [FAR], {});
  assert.equal(field(t, 'Blur').value, '2.00');
  assert.match(row(t, 'Blur').textContent!, /em/);
});

for (const consumer of ['E', 'C'] as const)
  test(`a scrub is many inputs and one commit of the whole list, and Esc commits nothing (${consumer === 'E' ? 'inputs applied' : 'commits alone applied'})`, async () => {
    const { t, probe } = shown(three, {}, consumer);
    const name = row(t, 'Blur').querySelector('.pu-value-row__name')!;
    const across = Array.from({ length: 6 }, (_, i): [number, number] => [100 + i * 8, 10]);
    await drag(name, across);
    assert.ok(probe.inputs.length > 3);
    assert.equal(probe.commits.length, 1);
    const [{ value, from, label }] = probe.commits as [(typeof probe.commits)[0]];
    assert.deepEqual([from, label], [three, 'Blur']);
    assert.ok(value[0]!.blur > NEAR.blur && value[0]!.y === NEAR.y);
    assert.deepEqual(value.slice(1), three.slice(1));
    await drag(name, across, { release: false });
    await escape();
    assert.equal(probe.commits.length, 1);
    assert.equal(probe.cancels.length, 1);
    assert.deepEqual(probe.value(), value);
  });

test('its kind, its offset and its colour’s strength: each one commit; a glow has no offset', async () => {
  const { t, probe } = shown();
  await enter(field(t, 'Offset', 0), '-6');
  assert.equal(probe.value()[0]!.x, -0.3);
  await enter(items(t)[1]!.querySelector('input')!, '65');
  assert.equal(probe.value()[1]!.opacity, 0.65);
  click(Array.from(row(t, 'Kind').querySelectorAll<HTMLElement>('[role="radio"]')).at(-1)!);
  assert.equal(probe.value()[0]!.kind, 'glow');
  assert.equal(probe.commits.length, 3);
  assert.ok(row(t, 'Offset').hasAttribute('data-disabled'));
  assert.deepEqual(names(t), ['Glow', 'Outer', 'Inner']);
});

test('added on top and chosen; hidden, it is kept; doubled under itself; and no more than there may be', () => {
  const { t, probe } = shown([FAR], { most: 3 });
  click(button('Add a shadow'));
  assert.deepEqual([probe.value().length, probe.value()[1], chosen(t)], [2, FAR, 0]);
  assert.equal(probe.commits[0]!.label, 'Add a shadow');
  click(items(t)[1]!.querySelector('.pu-listitem__name')!);
  click(button('Hide Outer 2'));
  assert.deepEqual(probe.value()[1], { ...FAR, off: true });
  assert.equal(chosen(t), 1, 'the choice stays');
  assert.equal(probe.commits.at(-1)!.label, 'Hide a shadow');
  click(button('Show Outer 2'));
  assert.deepEqual(probe.value()[1], FAR, 'and says nothing of it once it is drawn');
  assert.equal(probe.commits.at(-1)!.label, 'Show a shadow');
  click(button('Add a shadow'));
  assert.equal(probe.value().length, 3);
  assert.ok(button('Add a shadow').matches(':disabled, [aria-disabled="true"]'));
});

test('put in order and taken away by keys, one commit each; the choice goes with its shadow, then to the one in its place', async () => {
  const { t, probe } = shown();
  click(items(t)[0]!.querySelector('.pu-listitem__name')!);
  await press(items(t)[0]!, 'ArrowDown', 0, { altKey: true });
  assert.deepEqual(probe.value(), [FAR, NEAR, EDGE]);
  assert.equal(chosen(t), 1);
  assert.equal(field(t, 'Blur').value, '4');
  await press(items(t)[1]!, 'Backspace');
  assert.deepEqual(probe.value(), [FAR, EDGE]);
  assert.deepEqual(probe.commits.map(({ label }) => label), ['Reorder Outer 1', 'Remove a shadow']);
  assert.equal(chosen(t), 1);
});

test('one taken away gives the keyboard to the next, else to the one before, and the last to Add; twins too, in a page that keeps a copy', async () => {
  const twins = [NEAR, NEAR, FAR];
  const { t, probe } = shown(twins);
  const set = probe.set.bind(probe);
  probe.set = (list) => set(structuredClone(list) as List);
  const has = (): number => items(t).indexOf(dom.document.activeElement as HTMLElement);
  click(items(t)[0]!.querySelector('.pu-listitem__name')!);
  await act(async () => items(t)[0]!.focus());
  const twin = items(t)[1];
  await press(items(t)[0]!, 'Backspace');
  assert.deepEqual([probe.value(), has(), items(t)[0] === twin], [[NEAR, FAR], 0, true]);
  click(items(t)[1]!.querySelector('.pu-listitem__name')!);
  await act(async () => items(t)[1]!.focus());
  await press(items(t)[1]!, 'Backspace');
  assert.deepEqual([probe.value(), has(), chosen(t)], [[NEAR], 0, 0]);
  await press(items(t)[0]!, 'Backspace');
  assert.deepEqual([probe.value(), dom.document.activeElement], [[], button('Add a shadow')]);
});

test('none at all says so; off, nothing changes it', async () => {
  const { t } = shown([]);
  assert.match(t.host.textContent!, /No shadows/);
  cleanup();
  const { t: still, probe } = shown(three, { disabled: true });
  click(button('Add a shadow'));
  await press(items(still)[0]!, 'Backspace');
  await press(items(still)[0]!, 'ArrowDown', 0, { altKey: true });
  assert.equal(probe.commits.length, 0);
});

test('uncontrolled, it keeps its own list', () => {
  const told: number[] = [];
  const { t } = mountPart<List, ShadowListProps>(((props: object) => h(ShadowList, { defaultValue: [FAR], onCommit: ({ value }) => void told.push(value.length), key: Object.keys(props).length })) as never, 'C', three, {});
  click(button('Add a shadow'));
  assert.equal(items(t).length, 2);
  assert.deepEqual(told, [2]);
});
