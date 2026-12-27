// ShadowList: shadows added, hidden, doubled, put in order and taken away, each one commit of the whole list; the chosen one's
// values, in px of the words' size; many inputs and one commit for a gesture, none at Esc; and the choice and what is typed
// going with their shadow.
import { dom } from './dom.test-helper.ts';
import { runFrames, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, press as click } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { drag, escape, mountPart, press, type Tree } from './numbers.test-helper.ts';
import type { LookRowSays } from './look-rows.ts';
import { ShadowList, type ShadowListProps, type ShadowRow } from './shadow-list.ts';
import { LOOK_RANGES, type LookShadow } from '../looks/look.ts';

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

const announced = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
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

test('Reset on the offset’s row: both numbers back to those of a new shadow, by its menu and by a double-click, one commit each', () => {
  const { t, probe } = shown([{ ...FAR, x: 0.4 }]);
  const reset = (): HTMLElement => {
    const name = row(t, 'Offset').querySelector('.pu-value-row__name')!;
    act(() => void name.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }) as never));
    return Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((one) => one.textContent!.startsWith('Reset'))!;
  };
  click(reset());
  assert.deepEqual([probe.value(), probe.commits.length, probe.inputs.length], [[{ ...FAR, x: 0, y: 0.25 }], 1, 0]);
  assert.equal(announced(), 'Offset reset');
  assert.deepEqual([probe.commits[0]!.from, probe.commits[0]!.label, probe.commits[0]!.gesture.split(':')[0]], [[{ ...FAR, x: 0.4 }], 'Offset reset', 'reset']);
  assert.ok(reset().matches('[aria-disabled="true"], :disabled'), 'there already');
  cleanup();
  // `fresh` says where to, exactly: what 0.333 em is in whole hundredths of a pixel is another number.
  const mine = shown([FAR], { em: 15, fresh: { ...NEAR, x: 0.333, y: -0.1 } });
  act(() => void row(mine.t, 'Offset').querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  assert.deepEqual([mine.probe.value(), mine.probe.commits.length], [[{ ...FAR, x: 0.333, y: -0.1 }], 1]);
  cleanup();
  const glow = shown([{ ...FAR, kind: 'glow' }]);
  act(() => void row(glow.t, 'Offset').querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  assert.equal(glow.probe.commits.length, 0, 'a glow has none');
});

test('a strength goes to 100 %, and above it where the application lets it', async () => {
  const strength = (t: Tree): HTMLInputElement => items(t)[0]!.querySelector('input')!;
  const plain = shown();
  assert.equal(strength(plain.t).getAttribute('aria-valuemax'), '100');
  await enter(strength(plain.t), '180');
  assert.equal(plain.probe.value()[0]!.opacity, 1);
  cleanup();
  const { t, probe } = shown([{ ...NEAR, kind: 'glow', opacity: 1.5 }, FAR], { opacityMost: 200 });
  assert.deepEqual([strength(t).value, strength(t).getAttribute('aria-valuemax')], ['150', '200']);
  await enter(strength(t), '180');
  assert.equal(probe.value()[0]!.opacity, 1.8);
  await enter(strength(t), '300');
  assert.deepEqual([probe.value()[0]!.opacity, probe.commits.length], [2, 2]);
});

test('the kinds the application has: the others are not offered, a shadow that is of one keeps and shows it, and Add puts in one of its own', async () => {
  const kinds = (t: Tree): string[] => Array.from(row(t, 'Kind')?.querySelectorAll('[role="radio"]') ?? [], (one) => one.textContent!);
  const pickKind = (t: Tree, word: string): void => click(Array.from(row(t, 'Kind').querySelectorAll<HTMLElement>('[role="radio"]')).find((one) => one.textContent === word)!);
  const GLOW: LookShadow = { ...FAR, kind: 'glow' };
  const { t, probe } = shown([GLOW, EDGE], { kinds: ['inner'] });
  assert.deepEqual([names(t), kinds(t)], [['Glow', 'Inner'], ['Inner', 'Glow']]);
  assert.equal(row(t, 'Kind').querySelector('[aria-checked="true"]')!.textContent, 'Glow');
  await enter(field(t, 'Blur'), '10');
  assert.deepEqual(probe.value()[0], { ...GLOW, blur: 0.5 }, 'nothing but what was set');
  // The last of another kind given one's own: there is nothing more to choose, and the keyboard goes on.
  await act(async () => row(t, 'Kind').querySelector<HTMLElement>('[aria-checked="true"]')!.focus());
  await act(async () => Array.from(row(t, 'Kind').querySelectorAll<HTMLElement>('[role="radio"]'))[0]!.focus());
  pickKind(t, 'Inner');
  assert.deepEqual([probe.value()[0]!.kind, row(t, 'Kind')], ['inner', undefined]);
  assert.equal(dom.document.activeElement, field(t, 'Offset') as never);
  click(button('Add a shadow'));
  assert.equal(probe.value()[0]!.kind, 'inner');
  cleanup();
  const two = shown([NEAR], { kinds: ['drop', 'inner'] });
  assert.deepEqual(kinds(two.t), ['Outer', 'Inner']);
  pickKind(two.t, 'Inner');
  assert.deepEqual([two.probe.value()[0]!.kind, kinds(two.t)], ['inner', ['Outer', 'Inner']]);
});

test('a shadow with a value that moves in time has a key’s mark on its line, open or not, and says so', async () => {
  const { t } = shown([NEAR, FAR, EDGE], { keyed: (_, i) => (['here', 'some', 'none'] as const)[i]! });
  const marks = (): (string | null)[] => items(t).map((one) => one.querySelector('.pu-listitem__keyed')?.getAttribute('data-state') ?? null);
  const says = (i: number): string => dom.document.getElementById(items(t)[i]!.getAttribute('aria-describedby') ?? '')?.textContent ?? '';
  assert.deepEqual([marks(), says(0), says(1), says(2)], [['here', 'some', null], 'chosen, keyed', 'Keyframes at other moments', '']);
  click(items(t)[2]!.querySelector('.pu-listitem__name')!);
  assert.deepEqual([marks(), says(0)], [['here', 'some', null], 'keyed']);
  cleanup();
  assert.equal(shown().t.host.querySelector('.pu-listitem__keyed'), null);
});

test('what `fresh` has outside its bounds is held to them, by Reset and by Add, and nothing of it is rounded', () => {
  const wild = { ...NEAR, x: 20, y: -20, blur: 99, spread: -99, opacity: 3, mine: 'kept' };
  const { t, probe } = shown([FAR], { fresh: wild });
  act(() => void row(t, 'Offset').querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  assert.deepEqual(probe.value(), [{ ...FAR, x: 8, y: -8 }]);
  click(button('Add a shadow'));
  const { blur, spread } = LOOK_RANGES;
  assert.deepEqual(probe.value()[0], { ...wild, x: 8, y: -8, blur: blur[1], spread: spread[0], opacity: 1 });
  cleanup();
  // Of a shadow with less than a look's, what it has not is not put in; and what is no number is a new shadow's.
  const less = shown([], { fresh: { y: 0.123456789, blur: NaN } as never });
  click(button('Add a shadow'));
  assert.deepEqual(less.probe.value(), [{ y: 0.123456789, blur: 0.75 }]);
});

test('the most a strength may be is never under 100, and 100 where what is given is no finite number', () => {
  for (const [given, most] of [[undefined, '100'], [50, '100'], [NaN, '100'], [Infinity, '100'], [-Infinity, '100'], [200, '200']] as const) {
    const { t } = shown([FAR], given === undefined ? {} : { opacityMost: given });
    assert.equal(t.q('.pu-listitem__control input').getAttribute('aria-valuemax'), most, String(given));
    cleanup();
  }
});

test('a reset the application refuses is not said', () => {
  let asked = 0;
  const { host } = mount(h(ShadowList, { value: [FAR], onCommit: () => ((asked += 1), false as unknown as void) }));
  dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  const name = Array.from(host.querySelectorAll('.pu-value-row__name')).find((one) => one.textContent === 'Offset')!;
  act(() => void name.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  assert.deepEqual([asked, announced()], [1, '']);
});

test('Reset on the choice of a kind: the kind of a new shadow, where it is offered', () => {
  const twice = (t: Tree): void => act(() => void row(t, 'Kind').querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  const { t, probe } = shown([{ ...FAR, kind: 'glow' }]);
  twice(t);
  twice(t);
  assert.deepEqual([probe.value(), probe.commits.map(({ label }) => label)], [[{ ...FAR, kind: 'drop' }], ['Kind reset']]);
  cleanup();
  const mine = shown([{ ...FAR, kind: 'glow' }], { kinds: ['inner', 'glow'] });
  twice(mine.t);
  assert.equal(mine.probe.value()[0]!.kind, 'inner');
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

test('the choice can be the application’s: told at a press and as an act puts it elsewhere; held, it is where it is given', async () => {
  const told: (number | null)[] = [];
  const onChosen = (i: number | null): void => void told.push(i);
  const { t } = shown(three, { onChosen });
  assert.deepEqual(told, [], 'the first is no news');
  click(items(t)[1]!.querySelector('.pu-listitem__name')!);
  await press(items(t)[1]!, 'ArrowDown', 0, { altKey: true });
  await press(items(t)[2]!, 'Backspace');
  click(button('Add a shadow'));
  assert.deepEqual([told, chosen(t)], [[1, 2, 1, 0], 0]);
  cleanup();
  told.splice(0);
  const held = shown(three, { chosen: 2, onChosen });
  click(items(held.t)[0]!.querySelector('.pu-listitem__name')!);
  assert.deepEqual([told, chosen(held.t)], [[0], 2]);
  cleanup();
  const none = shown(three, { chosen: null, onChosen });
  assert.deepEqual([chosen(none.t), none.t.host.querySelector('.pu-shadowlist__rows')], [-1, null]);
});

test('a move is asked of by its two places, and refused in words', async () => {
  const asked: number[][] = [];
  const { t, probe } = shown(three, { mayMove: (from, to) => (asked.push([from, to]), to !== 2 || 'Nothing goes under the inner one') });
  const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent;
  await press(items(t)[0]!, 'ArrowDown', 0, { altKey: true });
  assert.deepEqual([asked, probe.value()], [[[0, 1]], [FAR, NEAR, EDGE]]);
  await press(items(t)[1]!, 'ArrowDown', 0, { altKey: true });
  assert.deepEqual([asked.at(-1), probe.commits.length, said(), chosen(t)], [[1, 2], 1, 'Nothing goes under the inner one', 1]);
});

type Mine = { id: string; y: number; blur: number; colour: string; blend: string };
test('a shadow with less than a look’s: only what it has is drawn, nothing else is ever written, and what is not known here is kept', async () => {
  const one: Mine = { id: 'm', y: 0.1, blur: 0.2, colour: '#101010', blend: 'screen' };
  const fresh: Mine = { id: 'new', y: 0.5, blur: 1, colour: '#303030', blend: 'normal' };
  const { t, probe } = mountPart<readonly Mine[], ShadowListProps<Mine>>(ShadowList<Mine>, 'E', [one], { em: 20, fresh, eye: false });
  const rows = Array.from(t.host.querySelectorAll('.pu-shadowlist__rows .pu-value-row__word'), (el) => el.textContent);
  assert.deepEqual([names(t), rows], [['Shadow'], ['Offset down', 'Blur', 'Colour']]);
  assert.deepEqual([items(t)[0]!.querySelector('input'), t.host.querySelector('[aria-label="Hide Shadow"]')], [null, null]);
  await enter(field(t, 'Offset down'), '6');
  assert.deepEqual(probe.value(), [{ ...one, y: 0.3 }]);
  click(button('Add a shadow'));
  assert.deepEqual([probe.value(), names(t)], [[fresh, { ...one, y: 0.3 }], ['Shadow 1', 'Shadow 2']]);
  await enter(field(t, 'Blur'), '4');
  assert.deepEqual(probe.value()[0], { ...fresh, blur: 0.2 });
});

test('what is said of a row: after its value, under it, mixed, not to be changed; rows after them all; and which row a gesture is in', async () => {
  const says: Partial<Record<ShadowRow, LookRowSays>> = {
    blur: { after: h('button', { type: 'button' }, 'Link'), below: h('p', null, 'Follows the size') },
    spread: { mixed: true },
    colour: { disabled: 'Set by the theme' },
    opacity: { after: h('button', { type: 'button' }, 'Key'), mixed: true },
  };
  const heard: string[] = [];
  const { t, probe } = shown(three, { row: (name) => says[name], rowsAfter: (shadow, i) => h('p', { className: 'mine' }, `${shadow.kind} ${i}`), onRow: (name, gesture, i) => void heard.push(`${name} ${i} ${gesture.split(':')[0]}`) });
  const slot = (name: string, part: string): string | undefined => row(t, name).closest('.pu-lookrow')!.querySelector(`:scope > .pu-lookrow__${part}`)?.textContent ?? undefined;
  assert.deepEqual([slot('Blur', 'after'), slot('Blur', 'below'), slot('Kind', 'after')], ['Link', 'Follows the size', undefined]);
  assert.equal(t.q('.mine').textContent, 'drop 0');
  assert.deepEqual(Array.from(items(t)[0]!.querySelectorAll('.pu-listitem__acts button'), (el) => el.textContent || el.getAttribute('aria-label')).slice(0, 2), ['Key', 'Hide Outer 1']);
  assert.ok(row(t, 'Colour').hasAttribute('data-disabled'));
  // Of a mixed row what it has already is told too; of another, nothing.
  await enter(field(t, 'Spread'), '0');
  assert.deepEqual([probe.commits.length, probe.value()], [1, three]);
  await enter(field(t, 'Blur'), '4');
  assert.equal(probe.commits.length, 1);
  const spread = row(t, 'Blur').querySelector('.pu-value-row__name')!;
  await drag(spread, Array.from({ length: 6 }, (_, i): [number, number] => [100 + i * 8, 10]));
  assert.equal(probe.commits.length, 2);
  assert.deepEqual(heard.map((one) => one.replace(/ \w+$/, '')), ['spread 0', 'blur 0'], 'once a gesture');
});

test('the sentence of a row: on its name as any row’s, in its control’s description, and on the strength’s own field', async () => {
  const about: Record<ShadowRow, string> = { kind: 'Where it falls', offset: 'How far it falls', blur: 'How soft it is', spread: 'How much larger', colour: 'Of its light', opacity: 'How strong' };
  const { t } = shown(three, { row: (name) => ({ about: about[name] }) });
  for (const [name, says] of [['Kind', about.kind], ['Offset', about.offset], ['Blur', about.blur], ['Spread', about.spread], ['Colour', about.colour]] as const) assert.equal(row(t, name).querySelector('.pu-value-row__about')!.textContent, says);
  const heard = (el: Element): string => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dom.document.getElementById(id)?.textContent ?? '').join(' ');
  assert.match(heard(field(t, 'Blur')), /How soft it is\./);
  const strength = items(t)[1]!.querySelector('input')!;
  assert.match(heard(strength), /How strong/);
  // (Later than a focus that the ↵ of the typing before could have given it.)
  await act(async () => runFrames(500));
  await act(async () => strength.focus());
  strength.matches = ((what: string) => what === ':focus-visible' || dom.Element.prototype.matches.call(strength, what)) as typeof strength.matches;
  await act(async () => void strength.dispatchEvent(new dom.FocusEvent('focusin', { bubbles: true }) as never));
  assert.match(dom.document.querySelector('[role="tooltip"]')!.textContent!, /How strong/);
  cleanup();
  assert.equal(shown(three).t.host.querySelector('.pu-value-row__about'), null);
});

test('the application’s own colour control stands in the row: many inputs and one commit; undefined leaves the picker’s field', async () => {
  let given: Parameters<NonNullable<ShadowListProps['colour']>>[0] | undefined;
  const { t, probe } = shown(three, { colour: (row) => ((given = row), h('button', { type: 'button', className: 'swatches' }, row.value)) });
  assert.equal(row(t, 'Colour').querySelector('.swatches')!.textContent, NEAR.colour);
  assert.equal(t.host.querySelector('.pu-colourvalue'), null);
  await act(async () => given!.onInput('#ff0000', 'pick:1'));
  await act(async () => given!.onInput('#00ff00', 'pick:1'));
  await act(async () => given!.onCommit({ value: '#00ff00', from: NEAR.colour, gesture: 'pick:1', label: 'Leaf' }));
  assert.deepEqual([probe.commits.length, probe.commits[0]!.label, probe.value()], [1, 'Leaf', [{ ...NEAR, colour: '#00ff00' }, FAR, EDGE]]);
  cleanup();
  assert.ok(shown(three, { colour: () => undefined }).t.host.querySelector('.pu-colourvalue'));
});

test('a shadow with a value that is not to be changed is not taken away: the reason is said, or the list’s own words', async () => {
  const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent;
  const { t, probe } = shown(three, { row: (name, _, i) => (name === 'colour' && i < 2 ? { disabled: i === 0 ? 'Set by the theme' : true } : undefined) });
  await press(items(t)[0]!, 'Backspace');
  assert.deepEqual([probe.commits.length, said()], [0, 'Set by the theme']);
  click(items(t)[1]!.querySelector('.pu-listitem__name')!);
  await press(items(t)[1]!, 'Backspace');
  assert.deepEqual([probe.commits.length, said()], [0, 'It has a value that is not to be changed']);
  click(items(t)[2]!.querySelector('.pu-listitem__name')!);
  await press(items(t)[2]!, 'Backspace');
  assert.deepEqual(probe.value(), [NEAR, FAR]);
});
