// LookEditor: a value changed in a state is that state's alone, and all else in it follows rest and says so; the state that
// is chosen is the one that is drawn; a gesture is many inputs and one commit of the look with its states, and Esc commits
// nothing; and what a look has that is not edited here is kept.
import { dom } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { cleanup, press as click } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { typeInto } from './consumers.test-helper.ts';
import { drag, escape, mountPart, press, type Tree } from './numbers.test-helper.ts';
import { LookEditor, type LookEditorProps, type LookRow } from './look-editor.ts';
import type { LookRowSays } from './look-rows.ts';
import type { LookState, LookStates } from '../looks/look-states.ts';
import type { Look } from '../looks/look.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
});

const UNDER = { paint: { kind: 'solid', colour: '#0000ff' }, opacity: 0.5 } as const;
const REST: Look = {
  v: 1,
  shape: { corners: 0.6, smooth: true, padX: 1, padY: 0.5 },
  fills: [{ paint: { kind: 'solid', colour: '#1b2a6b' }, opacity: 1 }, UNDER],
  border: null,
  ring: { width: 0.1, gap: 0.1, paint: { kind: 'solid', colour: '#00ff00' }, opacity: 1 } as Look['ring'],
  shadows: [{ kind: 'drop', x: 0, y: 0.2, blur: 0.6, spread: 0, colour: '#000000', opacity: 0.4 }],
  glass: null,
  light: { top: 0.2, edge: 0 },
  words: { size: 20, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#ffffff' },
  icon: { name: 'plus', side: 'start', colour: '#ffffff', size: 1, gap: 0.4 },
  ground: 'dark',
};
const shown = (start: LookStates = { rest: REST }, props: Partial<LookEditorProps> = {}, consumer: 'E' | 'C' = 'E') => mountPart<LookStates, LookEditorProps>(LookEditor, consumer, start, { sample: 'Save', ...props });

const group = (t: Tree, name: string): HTMLElement => t.q(`[data-group="${name}"]`);
const says = (t: Tree, name: string): string | undefined => group(t, name).querySelector('.pu-lookeditor__says')?.textContent ?? undefined;
const row = (at: Element, name: string): HTMLElement => {
  const found = Array.from(at.querySelectorAll<HTMLElement>('.pu-value-row')).find((one) => one.querySelector('.pu-value-row__word, .pu-value-row__name')?.textContent === name);
  assert.ok(found, `no row "${name}"`);
  return found;
};
const pick = (at: Element, word: string): void => {
  const found = Array.from(at.querySelectorAll<HTMLElement>('[role="radio"]')).find((one) => one.textContent === word);
  assert.ok(found, `no choice "${word}"`);
  click(found);
};
const toState = (t: Tree, word: string): void => pick(t.q('.pu-lookeditor__states'), word);
const plate = (t: Tree): HTMLElement => t.q('.pu-lookeditor__sample .pu-plate');
const drawn = (t: Tree, name: string): string => plate(t).style.getPropertyValue(name);
const announced = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const across = Array.from({ length: 6 }, (_, i): [number, number] => [100 + i * 8, 10]);
async function enter(input: HTMLInputElement, text: string): Promise<void> {
  await act(async () => input.focus());
  await typeInto(input, text);
  await press(input, 'Enter');
}

test('what is changed under the pointer is that state’s alone; the rest of it follows, and says which it does', async () => {
  const { t, probe } = shown();
  assert.equal(says(t, 'fill'), undefined, 'at rest nothing follows');
  toState(t, 'Hover');
  assert.deepEqual(['fill', 'border', 'corners', 'words', 'shadows'].map((name) => says(t, name)), Array(5).fill('As at rest'));
  assert.equal(probe.commits.length, 0, 'a state is looked at, not changed');
  await enter(row(group(t, 'corners'), 'Radius').querySelector('input')!, '4');
  assert.deepEqual(probe.value(), { rest: REST, hover: { corners: 0.2 } });
  assert.equal(probe.commits[0]!.label, 'Corners, radius, hover');
  assert.deepEqual([says(t, 'corners'), says(t, 'fill')], ['Its own', 'As at rest']);
  // Rest changes: what the state has of its own stays, the rest of it goes along.
  toState(t, 'At rest');
  await enter(row(group(t, 'corners'), 'Radius').querySelector('input')!, '10');
  pick(group(t, 'border'), 'Dashes');
  toState(t, 'Hover');
  assert.equal(row(group(t, 'corners'), 'Radius').querySelector('input')!.value, '4');
  assert.ok(row(group(t, 'border'), 'Width'));
  assert.equal(says(t, 'border'), 'As at rest');
});

test('given back to rest: one commit, and a state with nothing left is not kept; the keyboard goes on to the group’s first control', async () => {
  const { t, probe } = shown({ rest: REST, press: { ink: '#ff0000' } }, { state: 'press' });
  assert.equal(says(t, 'words'), 'Its own');
  const back = t.q<HTMLButtonElement>('button[aria-label="Words: as at rest"]');
  await act(async () => back.focus());
  click(back);
  assert.deepEqual(probe.value(), { rest: REST });
  assert.equal(probe.commits.length, 1);
  assert.equal(says(t, 'words'), 'As at rest');
  assert.equal(t.host.querySelector('button[aria-label="Words: as at rest"]'), null);
  assert.ok(group(t, 'words').contains(dom.document.activeElement));
});

test('what is done to a shadow is called by its own words, with the state it was done in', () => {
  const { t, probe } = shown();
  const eye = (): HTMLElement => group(t, 'shadows').querySelector<HTMLElement>('.pu-listitem__acts button')!;
  click(eye());
  toState(t, 'Hover');
  click(eye());
  pick(group(t, 'corners'), 'Pill');
  assert.deepEqual(probe.commits.map(({ label }) => label), ['Hide a shadow', 'Show a shadow, hover', 'Corners, hover']);
});

test('the state chosen is the one drawn: its own values, and what the plate does by itself until it has a fill', () => {
  const states: LookStates = { rest: REST, hover: { fills: [{ paint: { kind: 'solid', colour: '#b03060' }, opacity: 1 }] }, off: { ink: '#777777' } };
  const { t } = shown(states);
  const note = (): string => t.q('.pu-lookeditor__states .pu-lookeditor__note').textContent!;
  assert.deepEqual([drawn(t, '--pu-plate-step'), note(), plate(t).textContent], ['', '', 'Save']);
  toState(t, 'Hover');
  assert.match(drawn(t, '--pu-plate-fills'), /#b03060/);
  assert.deepEqual([drawn(t, '--pu-plate-step'), note()], ['', '']);
  toState(t, 'Pressed');
  assert.match(drawn(t, '--pu-plate-fills'), /#1b2a6b/);
  assert.equal(drawn(t, '--pu-plate-step'), 'var(--pu-plate-down)');
  assert.match(note(), /deepens by itself/);
  toState(t, 'Off');
  assert.deepEqual([drawn(t, '--pu-plate-ink'), plate(t).style.opacity], ['#777777', '0.4']);
  assert.equal(t.q('.pu-lookeditor__picture').getAttribute('aria-label'), 'Look, off');
});

test('the state is the consumer’s when it is given: a choice is told and nothing changes by itself', () => {
  const told: LookState[] = [];
  const { t } = shown({ rest: REST }, { state: 'rest', onStateChange: (state) => void told.push(state) });
  toState(t, 'Pressed');
  assert.deepEqual([told, t.q('.pu-lookeditor__picture').getAttribute('data-state')], [['press'], 'rest']);
});

for (const consumer of ['E', 'C'] as const)
  test(`a gesture is many inputs and one commit of the whole; the picture follows it; Esc commits nothing (${consumer === 'E' ? 'inputs applied' : 'commits alone applied'})`, async () => {
    const start: LookStates = { rest: REST };
    const { t, probe } = shown(start, {}, consumer);
    const before = drawn(t, '--pu-plate-radius');
    const name = row(group(t, 'corners'), 'Radius').querySelector('.pu-value-row__name')!;
    await drag(name, across, { release: false });
    assert.ok(probe.inputs.length > 3);
    assert.notEqual(drawn(t, '--pu-plate-radius'), before, 'drawn while it goes on');
    await escape();
    assert.deepEqual([probe.commits.length, probe.cancels.length, drawn(t, '--pu-plate-radius')], [0, 1, before]);
    assert.deepEqual(probe.value(), start);
    await drag(name, across);
    assert.equal(probe.commits.length, 1);
    assert.deepEqual(probe.commits[0]!.from, start);
    assert.deepEqual({ ...probe.value().rest, shape: REST.shape }, REST, 'nothing else of it changed');
    // The list of shadows is a part of its own, and its gesture is one of the whole too.
    await drag(row(group(t, 'shadows'), 'Blur').querySelector('.pu-value-row__name')!, across);
    assert.equal(probe.commits.length, 2);
    assert.equal(probe.commits[1]!.label, 'Shadows, blur');
    assert.ok(probe.value().rest.shadows[0]!.blur > 0.6);
  });

test('its fill: none, one colour or a gradient that begins with it; the fills under it, the ring and the light are kept', () => {
  const { t, probe } = shown();
  pick(group(t, 'fill'), 'Gradient');
  const { paint } = probe.value().rest.fills[0]!;
  assert.ok(paint.kind === 'linear' && paint.stops[0]![1] === '#1b2a6b' && paint.stops.length === 2);
  pick(row(group(t, 'fill'), 'Shape'), 'Conic');
  assert.equal(probe.value().rest.fills[0]!.paint.kind, 'conic');
  pick(group(t, 'fill'), 'Colour');
  assert.deepEqual(probe.value().rest, REST);
  assert.match(group(t, 'fill').textContent!, /1 more fill under it/);
  pick(group(t, 'fill'), 'None');
  assert.deepEqual(probe.value().rest, { ...REST, fills: [UNDER] });
  assert.equal(probe.commits.length, 4);
});

test('the words’ colour takes with it an icon of the same; their size is rest’s alone', async () => {
  const { t, probe } = shown();
  await enter(row(group(t, 'words'), 'Size').querySelector('input')!, '30');
  assert.equal(probe.value().rest.words.size, 30);
  toState(t, 'Hover');
  assert.ok(!Array.from(group(t, 'words').querySelectorAll('.pu-value-row')).some((one) => one.textContent!.startsWith('Size')));
  assert.match(group(t, 'words').textContent!, /as at rest in every state/);
});

test('a circle is one in every state, and can be made something else at rest', () => {
  const { t, probe } = shown({ rest: { ...REST, shape: { ...REST.shape, corners: 'circle' } } });
  toState(t, 'Hover');
  assert.match(group(t, 'corners').textContent!, /A circle in every state/);
  assert.equal(group(t, 'corners').querySelector('[role="radio"]'), null);
  toState(t, 'At rest');
  pick(group(t, 'corners'), 'Pill');
  assert.equal(probe.value().rest.shape.corners, 'pill');
});

test('off, its states can be looked at and nothing is changed', () => {
  const { t, probe } = shown({ rest: REST }, { disabled: 'Saved already' });
  toState(t, 'Hover');
  assert.equal(t.q('.pu-lookeditor__picture').getAttribute('data-state'), 'hover');
  pick(group(t, 'fill'), 'None');
  assert.equal(probe.commits.length + probe.inputs.length, 0);
  assert.match(t.host.textContent!, /Saved already/);
});

test('the picture can be the application’s: of the state chosen, drawn again as a gesture goes on; undefined is the words on the look', async () => {
  const { t, probe } = shown({ rest: REST, hover: { corners: 0.2 } }, { picture: (look, state, sample) => h('b', { className: 'mine' }, `${state} ${look.shape.corners} ${sample}`) }, 'C');
  const mine = (): string => t.q('.pu-lookeditor__own > .mine').textContent!;
  assert.deepEqual([mine(), t.host.querySelector('.pu-lookeditor__sample')], ['rest 0.6 Save', null]);
  const name = row(group(t, 'corners'), 'Radius').querySelector('.pu-value-row__name')!;
  await drag(name, across, { release: false });
  assert.notEqual(mine(), 'rest 0.6 Save', 'before any commit');
  await escape();
  assert.deepEqual([mine(), probe.commits.length], ['rest 0.6 Save', 0]);
  toState(t, 'Hover');
  assert.equal(mine(), 'hover 0.2 Save');
  cleanup();
  assert.ok(plate(shown({ rest: REST }, { picture: () => undefined }).t));
});

test('Reset on every row that says it: the two of a centre and of the room at once, a choice’s first, a switch’s; one commit each, and off where it is there', () => {
  const twice = (at: Element, name: string): void => act(() => void row(at, name).querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, cancelable: true }) as never));
  const reset = (at: Element, name: string): HTMLElement => {
    act(() => void row(at, name).querySelector('.pu-value-row__name')!.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }) as never));
    return Array.from(dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((one) => one.textContent!.startsWith('Reset'))!;
  };
  const stops = [[0, '#000000'], [1, '#ffffff']] as const;
  const conic = { kind: 'conic', angle: 30, x: 0.2, y: 0.7, stops } as const;
  const start: Look = { ...REST, shape: { corners: 0.6, smooth: false, padX: 1, padY: 0.5 }, fills: [{ paint: conic, opacity: 1 }], border: { width: 0.1, paint: conic, opacity: 1, style: 'solid' }, words: { ...REST.words, caps: true } };
  const { t, probe } = shown({ rest: start });
  const rest = (): Look => probe.value().rest;
  click(reset(group(t, 'fill'), 'Centre'));
  assert.deepEqual([rest().fills[0]!.paint, probe.commits.length, probe.commits[0]!.label, probe.commits[0]!.gesture.split(':')[0]], [{ ...conic, x: 0.5, y: 0.5 }, 1, 'Fill, centre reset', 'reset']);
  assert.ok(reset(group(t, 'fill'), 'Centre').matches('[aria-disabled="true"], :disabled'), 'there already');
  assert.equal(announced(), 'Centre reset');
  twice(group(t, 'fill'), 'Centre');
  assert.equal(probe.commits.length, 1);
  twice(group(t, 'fill'), 'Shape');
  assert.deepEqual(rest().fills[0]!.paint, { kind: 'linear', angle: 30, stops });
  twice(group(t, 'border'), 'Centre');
  assert.deepEqual(rest().border!.paint, { ...conic, x: 0.5, y: 0.5 });
  twice(group(t, 'border'), 'Paint');
  assert.deepEqual(rest().border!.paint, { kind: 'solid', colour: '#000000' });
  twice(group(t, 'words'), 'Room');
  assert.equal(announced(), 'Room reset');
  twice(group(t, 'corners'), 'Smooth');
  twice(group(t, 'words'), 'Capitals');
  assert.deepEqual([rest().shape, rest().words.caps], [{ corners: 0.6, smooth: true, padX: 1.1, padY: 0.6 }, false]);
  assert.deepEqual([probe.commits.length, probe.inputs.length], [7, 0]);
  cleanup();
  // In a state it is that state's own; the shape is the first the application has; and nothing that is held is lost.
  const mine = shown({ rest: start }, { state: 'hover', fillKinds: ['solid', 'radial', 'conic'] });
  twice(group(mine.t, 'fill'), 'Shape');
  assert.deepEqual([mine.probe.value().rest, mine.probe.value().hover!.fills![0]!.paint], [start, { kind: 'radial', x: 0.2, y: 0.7, stops }]);
  cleanup();
  const held = shown({ rest: start }, { row: (name) => (name === 'border.stops' || name === 'words.room' ? { disabled: 'Set by the theme' } : name === 'words.caps' ? { mixed: true } : undefined) });
  twice(group(held.t, 'border'), 'Paint');
  twice(group(held.t, 'words'), 'Room');
  assert.equal(held.probe.commits.length, 0);
  twice(group(held.t, 'words'), 'Capitals');
  twice(group(held.t, 'words'), 'Capitals');
  assert.equal(held.probe.commits.length, 2, 'mixed, it is told where it is that already');
});

test('what is said of a row, by its name and the state; rows of one’s own between the groups; and which row a gesture is in', async () => {
  const says: Partial<Record<LookRow, LookRowSays>> = { 'corners.radius': { after: h('i', null, 'after'), mixed: true }, 'fill.colour': { disabled: 'Set by the theme' }, 'words.size': { below: h('p', null, 'below') } };
  const heard: string[] = [];
  const { t, probe } = shown(
    { rest: REST, hover: { fills: REST.fills } },
    { row: (name, state) => (state === 'press' ? undefined : says[name]), rowsAfter: (name, state) => (name === 'border' ? h('p', { className: 'mine' }, state) : null), onRow: (name, gesture, state) => void heard.push(`${name} ${state} ${gesture.split(':').length}`) },
  );
  assert.deepEqual(Array.from(t.q('.pu-lookeditor__groups').children, (el) => el.getAttribute('data-group') ?? el.textContent), ['fill', 'border', 'rest', 'corners', 'words', 'shadows']);
  assert.equal(row(group(t, 'corners'), 'Radius').closest('.pu-lookrow')!.querySelector('.pu-lookrow__after')!.textContent, 'after');
  assert.equal(row(group(t, 'words'), 'Size').closest('.pu-lookrow')!.querySelector('.pu-lookrow__below')!.textContent, 'below');
  assert.ok(row(group(t, 'fill'), 'Colour').hasAttribute('data-disabled'));
  // Mixed: the value it has is told too.
  await enter(row(group(t, 'corners'), 'Radius').querySelector('input')!, '12');
  assert.deepEqual([probe.commits.length, probe.commits[0]!.label, probe.value().rest], [1, 'Corners, radius', REST]);
  assert.deepEqual(heard, ['corners.radius rest 2']);
  // A colour that is not one's to change does not go with its group either.
  toState(t, 'Hover');
  click(group(t, 'fill').querySelector('.pu-lookeditor__head button')!);
  assert.equal(probe.commits.length, 1);
  toState(t, 'Pressed');
  assert.equal(row(group(t, 'fill'), 'Colour').hasAttribute('data-disabled'), false);
});

test('the sentence of a row, by its name; of a group’s first choice on the group’s, and of a gradient’s colours under them', () => {
  const gradient = { ...REST, fills: [{ paint: { kind: 'linear', angle: 90, stops: [[0, '#000000'], [1, '#ffffff']] }, opacity: 1 }] } as Look;
  const { t } = shown({ rest: gradient }, { row: (name) => ({ about: `Of ${name}` }), shadows: { row: (name) => ({ about: `Of ${name}` }) } });
  const about = (at: Element, name: string): string => row(at, name).querySelector('.pu-value-row__about')!.textContent!;
  const fill = group(t, 'fill');
  assert.deepEqual([about(fill, 'Shape'), about(fill, 'Angle'), about(fill, 'Opacity')], ['Of fill.gradient', 'Of fill.angle', 'Of fill.opacity']);
  assert.deepEqual([about(group(t, 'words'), 'Colour'), about(group(t, 'words'), 'Capitals'), about(group(t, 'words'), 'Room')], ['Of words.colour', 'Of words.caps', 'Of words.room']);
  assert.equal(about(group(t, 'shadows'), 'Blur'), 'Of blur');
  assert.equal(fill.querySelector('.pu-lookeditor__about')!.textContent, 'Of fill.kind');
  assert.equal(dom.document.getElementById(fill.getAttribute('aria-describedby')!)!.textContent, 'Of fill.kind');
  assert.equal(fill.querySelector('.pu-lookrow__about')!.textContent, 'Of fill.stops');
  assert.equal(dom.document.getElementById(fill.querySelector('.pu-stops')!.getAttribute('aria-describedby')!)!.textContent, 'Of fill.stops');
  cleanup();
  const mixed = shown({ rest: gradient }, { row: (name) => (name === 'fill.stops' ? { about: 'Of all.', mixed: true } : undefined) }).t;
  assert.equal(mixed.q('.pu-stops').getAttribute('aria-description'), 'Mixed. Of all.');
  cleanup();
  const without = shown({ rest: gradient }).t;
  assert.deepEqual([group(without, 'fill').getAttribute('aria-describedby'), without.host.querySelector('[class*="__about"]')], [null, null]);
});

test('a shadow of a look may be more than whole where the application says so; the look’s own fill may not', async () => {
  const { t, probe } = shown({ rest: REST }, { shadows: { opacityMost: 200 } });
  await enter(group(t, 'shadows').querySelector<HTMLInputElement>('.pu-listitem__control input')!, '160');
  assert.equal(probe.value().rest.shadows[0]!.opacity, 1.6);
  assert.equal(row(group(t, 'fill'), 'Opacity').querySelector('input')!.getAttribute('aria-valuemax'), '100');
});

test('the fills the application has: the others are not offered, one that is there is shown and kept, and a gradient begins as one of its own', () => {
  const words = (t: Tree, i = 0): string[] => Array.from(group(t, 'fill').querySelectorAll('[role="radiogroup"]')[i]?.querySelectorAll('[role="radio"]') ?? [], (one) => one.textContent!);
  const plain = shown({ rest: REST }, { fillKinds: ['none', 'solid'] });
  assert.deepEqual(words(plain.t), ['None', 'Colour']);
  pick(group(plain.t, 'border'), 'Line');
  assert.ok(Array.from(group(plain.t, 'border').querySelectorAll('[role="radio"]')).some((one) => one.textContent === 'Gradient'), 'of the fill alone');
  cleanup();
  const radial = shown({ rest: REST }, { fillKinds: ['solid', 'radial'] });
  pick(group(radial.t, 'fill'), 'Gradient');
  assert.equal(radial.probe.value().rest.fills[0]!.paint.kind, 'radial');
  assert.deepEqual([words(radial.t), words(radial.t, 1)], [['Colour', 'Gradient'], []], 'one shape is no choice');
  cleanup();
  const conic = { kind: 'conic', angle: 30, x: 0.5, y: 0.5, stops: [[0, '#000000'], [1, '#ffffff']] } as const;
  const { t, probe } = shown({ rest: { ...REST, fills: [{ paint: conic, opacity: 1 }] } }, { fillKinds: ['none', 'solid', 'linear'] });
  assert.deepEqual([words(t), words(t, 1)], [['None', 'Colour', 'Gradient'], ['Linear', 'Conic']]);
  assert.equal(probe.commits.length, 0);
  pick(group(t, 'fill'), 'Linear');
  assert.deepEqual([probe.value().rest.fills[0]!.paint, words(t, 1)], [{ kind: 'linear', angle: 30, stops: conic.stops }, []]);
  cleanup();
  const none = shown({ rest: { ...REST, fills: [] } }, { fillKinds: ['solid'] });
  assert.deepEqual(words(none.t), ['None', 'Colour']);
  pick(group(none.t, 'fill'), 'Colour');
  assert.deepEqual([words(none.t), none.probe.value().rest.fills.length], [[], 1]);
  assert.ok(row(group(none.t, 'fill'), 'Colour'));
});

test('one’s own colour control has every colour’s row, by its name, the shadows’ too; and the list of the shadows is given what is its', async () => {
  const given = new Map<string, Parameters<NonNullable<LookEditorProps['colour']>>[0]>();
  const chosen: (number | null)[] = [];
  const shadow = REST.shadows[0]!;
  const { t, probe } = shown(
    { rest: { ...REST, shadows: [shadow, { ...shadow, blur: 1 }] } },
    { colour: (one) => (given.set(one.row, one), h('i', null, one.value)), shadows: { onChosen: (i) => void chosen.push(i), mayMove: () => 'As they are', row: (name) => (name === 'blur' ? { mixed: true } : undefined) } },
  );
  assert.deepEqual([...given.keys()], ['fill.colour', 'words.colour', 'shadows.colour']);
  await act(async () => given.get('shadows.colour')!.onCommit({ value: '#ff0000', from: '#000000', gesture: 'pick:1', label: 'Red' }));
  assert.deepEqual([probe.value().rest.shadows[0]!.colour, probe.commits[0]!.label], ['#ff0000', 'Shadows, red']);
  const list = Array.from(t.host.querySelectorAll<HTMLElement>('.pu-listitem__row'));
  await press(list[0]!, 'ArrowDown', 0, { altKey: true });
  assert.equal(probe.commits.length, 1, 'refused');
  click(list[1]!.querySelector('.pu-listitem__name')!);
  assert.deepEqual(chosen, [1]);
  await enter(row(group(t, 'shadows'), 'Blur').querySelector('input')!, '20');
  assert.equal(probe.commits.length, 2, 'mixed, through the list and the editor');
});

test('a value that is not to be changed is not lost by another row’s choice: what would take it away is off, the rest is not', () => {
  const locks = new Set<string>();
  const row = (name: LookRow): LookRowSays | undefined => (locks.has(name) ? { disabled: 'Set by the theme' } : undefined);
  const stops = [[0, '#000000'], [1, '#ffffff']] as const;
  const at = (t: Tree, name: string, word: string): HTMLElement => Array.from(group(t, name).querySelectorAll<HTMLElement>('[role="radio"]')).find((one) => one.textContent!.startsWith(word))!;
  const isOff = (t: Tree, name: string, ...of: string[]): boolean[] => of.map((word) => at(t, name, word).matches('[aria-disabled="true"], :disabled'));
  locks.add('fill.colour').add('corners.radius').add('border.width');
  const { t, probe } = shown({ rest: { ...REST, border: { width: 0.1, paint: { kind: 'solid', colour: '#ffffff' }, opacity: 1, style: 'solid' } } }, { row });
  assert.deepEqual(isOff(t, 'fill', 'None', 'Gradient'), [true, true]);
  assert.deepEqual(isOff(t, 'corners', 'Pill', 'Round', 'Circle'), [true, false, true]);
  assert.deepEqual(isOff(t, 'border', 'None', 'Dashes'), [true, false], 'dashes keep the width');
  for (const word of ['None', 'Gradient']) click(at(t, 'fill', word));
  click(at(t, 'corners', 'Pill'));
  assert.equal(probe.commits.length, 0);
  click(at(t, 'border', 'Dashes'));
  assert.equal(probe.commits.length, 1);
  cleanup();
  locks.clear();
  locks.add('fill.angle');
  const turned = shown({ rest: { ...REST, fills: [{ paint: { kind: 'linear', angle: 90, stops }, opacity: 1 }] } }, { row });
  assert.deepEqual(isOff(turned.t, 'fill', 'None', 'Radial', 'Conic'), [true, true, false], 'a radial gradient has no angle');
});

test('a value that is not to be changed is not given back with its group either where its choice is not drawn', () => {
  const linear = { kind: 'linear', angle: 90, stops: [[0, '#000000'], [1, '#ffffff']] } as const;
  const line = { width: 0.1, paint: { kind: 'solid', colour: '#ffffff' }, opacity: 1, style: 'dashed' } as const;
  const hover = { fills: [{ paint: linear, opacity: 1 }], border: line };
  const cases: [LookRow, LookEditorProps['fillKinds'], string][] = [['fill.gradient', ['none', 'solid', 'linear'], 'fill'], ['fill.kind', ['linear'], 'fill'], ['fill.gradient', ['linear'], 'fill'], ['border.paint', undefined, 'border']];
  for (const [held, fillKinds, name] of cases) {
    const { t, probe } = shown({ rest: REST, hover }, { state: 'hover', ...(fillKinds ? { fillKinds } : {}), row: (one) => (one === held ? { disabled: 'Set by the theme' } : undefined) });
    const back = (of: string): HTMLElement => group(t, of).querySelector('.pu-lookeditor__head button')!;
    click(back(name));
    assert.deepEqual([probe.commits.length, probe.value().hover, back(name).getAttribute('aria-disabled')], [0, hover, 'true'], held);
    click(back(name === 'fill' ? 'border' : 'fill'));
    assert.equal(probe.commits.length, 1, 'the other group is');
    cleanup();
  }
});

test('with a shadow’s row that is not to be changed the shadows are not given back to rest', () => {
  const own = { rest: REST, hover: { shadows: [REST.shadows[0]!, { ...REST.shadows[0]!, blur: 1 }] } };
  const back = (t: Tree): HTMLElement => group(t, 'shadows').querySelector<HTMLElement>('.pu-lookeditor__head button')!;
  // Of a shadow that is not the chosen one, whose rows are not drawn.
  const held = shown(own, { state: 'hover', shadows: { row: (name, _, i) => (name === 'blur' && i === 1 ? { disabled: 'Set by the theme' } : undefined) } });
  click(back(held.t));
  assert.deepEqual([held.probe.commits.length, back(held.t).matches('[aria-disabled="true"], :disabled')], [0, true]);
  cleanup();
  const free = shown(own, { state: 'hover', shadows: { row: () => undefined } });
  click(back(free.t));
  assert.deepEqual(free.probe.value(), { rest: REST });
});
