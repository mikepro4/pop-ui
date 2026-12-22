// A marker's popover: its name, moment, length and colour, each one commit as it changes and none as it closes; what is
// typed is kept by ↵, by ⇥ and by a press elsewhere, and given back by Esc; a marker is never left without a name; the
// popover goes with its marker, and the keyboard to where it came from.
import { dom, key } from './dom.test-helper.ts';
import { frame, wait } from './clock.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode } from 'react';
import { focused, FPS, mark, open, said, tap, xAt, type Page } from './markers.test-helper.ts';
import { MOMENTS_MESSAGES } from './moments-messages.ts';

afterEach(cleanup);

const frames = (n: number): number => Math.round((n / FPS) * 1e6) / 1e6;
const last = <T>(list: readonly T[]): T => list.at(-1)!;
const field = (p: Page, of: 'name' | 'time' | 'long' | 'hue'): HTMLInputElement => p.m.find(`[data-pu-field="${of}"] input`)!;
const hue = (p: Page, name: string): HTMLElement => p.m.find(`.pu-markerpopover__hues [aria-label="${name}"]`)!;
const there = (p: Page): boolean => p.m.find('.pu-markerpopover') !== null;
const ruler = (p: Page): HTMLElement => p.m.find('.pu-timeline__ruler')!;
const press = async (el: Element, name: string, more: object = {}): Promise<void> => {
  await act(async () => key(el, 'keydown', name, more));
  await act(async () => key(dom.document.activeElement ?? el, 'keyup', name, more));
  await wait(5);
};

test('it is a dialog named by its marker; the name typed over and ↵ names a new one, and the keyboard is where it was', async () => {
  const p = open({ time: 1 });
  act(() => ruler(p).focus());
  await act(async () => p.acts.add());
  const dialog = p.m.find('[role="dialog"]')!;
  assert.equal(dialog.getAttribute('aria-label'), 'Marker 1, marker at 1.00 seconds');
  await typeInto(field(p, 'name'), 'Lands');
  assert.deepEqual(last(p.told.inputs), [{ id: 'new1', t: 1, name: 'Lands' }]);
  assert.equal(p.tab('new1').textContent, 'Lands', 'the flag says it as it is typed');
  await press(field(p, 'name'), 'Enter');
  assert.deepEqual(p.told.markers.map((c) => [c.label, c.value[0]!.name, c.from[0]?.name]), [
    ['Add marker', 'Marker 1', undefined],
    ['Rename marker', 'Lands', 'Marker 1'],
  ]);
  assert.equal(said(), 'Rename marker, Lands');
  assert.ok(!there(p));
  assert.ok(dom.document.activeElement === ruler(p), 'the arrows step the playhead again');
  // ↵ with nothing typed: done, and nothing to keep. Opened from the flag, it goes back to the flag.
  act(() => p.tab('new1').focus());
  await act(async () => p.acts.edit('new1'));
  await press(field(p, 'name'), 'Enter');
  assert.ok(!there(p));
  assert.equal(focused(), 'new1');
  assert.equal(p.told.markers.length, 2);
});

test('Esc gives back what was typed and stays; with nothing typed it closes. A marker always has a name', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })] });
  act(() => p.tab('a').focus());
  await act(async () => p.acts.edit('a'));
  await typeInto(field(p, 'name'), 'Lan');
  await press(field(p, 'name'), 'Escape');
  assert.ok(there(p));
  assert.equal(field(p, 'name').value, 'Lands');
  assert.equal(p.tab('a').textContent, 'Lands');
  assert.deepEqual([p.told.markers.length, p.told.cancels.length], [0, 1]);
  await act(async () => field(p, 'name').focus());
  // The Esc that closes it is its own: the application, which may put something else away by it, does not hear it.
  const outside: string[] = [];
  const hear = (event: KeyboardEvent): void => void (event.type === 'keydown' && outside.push(event.key));
  dom.addEventListener('keydown', hear);
  await press(field(p, 'name'), 'Escape');
  dom.removeEventListener('keydown', hear);
  assert.ok(!there(p));
  assert.deepEqual([focused(), outside], ['a', []]);
  // Emptied, or nothing but spaces: the name it had, and the field still open.
  await act(async () => p.acts.edit('a'));
  for (const text of ['', '   ']) {
    await typeInto(field(p, 'name'), text);
    await press(field(p, 'name'), 'Enter');
    assert.ok(there(p));
    assert.equal(p.now().markers[0]!.name, 'Lands');
    assert.equal(p.told.markers.length, 0);
  }
  // The spaces round a name are not kept.
  await typeInto(field(p, 'name'), '  Comes down ');
  await press(field(p, 'name'), 'Enter');
  assert.equal(last(p.told.markers).value[0]!.name, 'Comes down');
});

test('opened at its name, the name is chosen, once: come back to by hand, or come to from another field, it is left as it is', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })] });
  const range = (): (number | null)[] => [field(p, 'name').selectionStart, field(p, 'name').selectionEnd];
  const back = async (at: number): Promise<void> => {
    act(() => field(p, 'time').focus());
    field(p, 'name').setSelectionRange(at, at);
    act(() => field(p, 'name').focus());
  };
  await act(async () => p.acts.edit('a'));
  assert.deepEqual(range(), [0, 5]);
  await back(2);
  assert.deepEqual(range(), [2, 2]);
  await press(field(p, 'name'), 'Escape');
  assert.ok(!there(p));
  await act(async () => p.acts.edit('a'));
  assert.deepEqual(range(), [0, 5], 'opened again, chosen again');
  await press(field(p, 'name'), 'Escape');
  await act(async () => p.acts.edit('a', 'hue'));
  await back(3);
  assert.deepEqual(range(), [3, 3]);
});

test('a key of an input method’s is its own; ↵ held presses nothing of what the keyboard goes back to', async () => {
  const outside = dom.document.createElement('button');
  dom.document.body.append(outside);
  const p = open({ time: 1 });
  outside.focus();
  await act(async () => p.acts.add());
  await typeInto(field(p, 'name'), 'かな');
  for (const more of [{ isComposing: true }, { keyCode: 229 }])
    for (const name of ['Enter', 'Escape']) {
      const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
      if (!('isComposing' in more)) Object.defineProperty(event, 'keyCode', { value: 229 });
      await act(async () => void field(p, 'name').dispatchEvent(event));
      await wait(5);
      assert.ok(there(p), `${name}, ${Object.keys(more)[0]}`);
    }
  const enter = async (el: Element, repeat: boolean): Promise<boolean> => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat });
    await act(async () => void el.dispatchEvent(event));
    await wait(5);
    return event.defaultPrevented;
  };
  await enter(field(p, 'name'), false);
  assert.ok(!there(p));
  assert.equal(last(p.told.markers).value[0]!.name, 'かな');
  assert.ok(dom.document.activeElement === outside);
  assert.ok(await enter(outside, true), 'the button that opened it is not pressed again');
  await act(async () => key(outside, 'keyup', 'Enter'));
  assert.ok(!(await enter(outside, false)), 'until the key is pressed anew');
  outside.remove();
});

test('what is typed is kept by a press elsewhere, which closes it; closing commits nothing of its own', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' }), mark('b', 3)] });
  await act(async () => p.acts.edit('a'));
  await typeInto(field(p, 'name'), 'Settles');
  await tap(p.m.find('.pu-timeline__ruler')!, xAt(1));
  await wait(10);
  assert.ok(!there(p));
  assert.deepEqual(p.told.markers.map((c) => c.value[0]!.name), ['Settles']);
  await act(async () => p.acts.edit('a'));
  const close = (): Promise<void> => act(async () => p.m.find('.pu-popover [aria-label="Close"]')!.click());
  await close();
  await wait(10);
  assert.ok(!there(p));
  assert.equal(p.told.markers.length, 1);
  // A button that takes no focus as it is pressed (Safari's) closes it with the field still in hand: that is kept too.
  await act(async () => p.acts.edit('a'));
  await typeInto(field(p, 'name'), 'Rests');
  await close();
  await wait(10);
  assert.ok(!there(p));
  assert.deepEqual([p.told.markers.length, last(p.told.markers).value[0]!.name, p.told.cancels.length], [2, 'Rests', 0]);
});

test('a length is no longer than what is left of the timeline, on a frame or not, and a double press of its name takes it away', async () => {
  const p = open({ markers: [mark('a', 2), mark('far', 3, { long: 2 })] });
  p.set({ length: 3.36 });
  await act(async () => p.acts.edit('a', 'long'));
  assert.equal(field(p, 'long').getAttribute('aria-valuemax'), '1.36');
  await typeInto(field(p, 'long'), '9');
  await press(field(p, 'long'), 'Enter');
  assert.equal(last(p.told.markers).value[0]!.long, 1.36, 'to the very end, which is no frame here');
  const twice = (of: string): Promise<void> => act(async () => void p.m.find(`[data-pu-field="${of}"] .pu-value-row__name`)!.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, detail: 2 })));
  await twice('time');
  assert.equal(p.told.markers.length, 1, 'a moment has nothing to go back to');
  await twice('long');
  assert.ok(!('long' in last(p.told.markers).value[0]!));
  assert.equal(p.told.markers.length, 2);
  // One that runs past the end keeps the length it has while the rest of it is changed.
  await act(async () => p.acts.edit('far', 'long'));
  assert.equal(field(p, 'long').getAttribute('aria-valuemax'), '2');
  // A hue may be given as its number or as the attribute it is.
  p.set({ markers: [mark('a', 2, { hue: '4' })] });
  await act(async () => p.acts.edit('a', 'hue'));
  assert.equal(hue(p, 'Green').getAttribute('aria-checked'), 'true');
  assert.ok(dom.document.activeElement === hue(p, 'Green'));
});

test('its moment and its length are typed and stepped on frames, inside the timeline; a colour is one press; each is one commit', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })] });
  await act(async () => p.acts.edit('a', 'time'));
  assert.ok(dom.document.activeElement === field(p, 'time'));
  assert.equal(field(p, 'time').value, '2.000');
  const type = async (of: 'time' | 'long', text: string): Promise<void> => {
    await act(async () => field(p, of).focus());
    await typeInto(field(p, of), text);
    await press(field(p, of), 'Enter');
  };
  await type('time', '1.37');
  assert.deepEqual([last(p.told.markers).label, last(p.told.markers).value[0]!.t], ['Move marker', 1.375]);
  assert.equal(said(), 'Move marker, 1.38 seconds');
  await type('time', '90');
  assert.equal(last(p.told.markers).value[0]!.t, 4, 'no farther than the length');
  await type('time', '12f');
  assert.equal(last(p.told.markers).value[0]!.t, 0.5, 'in frames, if they are said');
  await type('long', '0.49');
  assert.deepEqual([last(p.told.markers).label, last(p.told.markers).value[0]!.long], ['Change marker length', 0.5]);
  assert.equal(said(), 'Change marker length, 0.50 seconds long');
  await type('long', '0');
  assert.ok(!('long' in last(p.told.markers).value[0]!));
  const commits = p.told.markers.length;
  await act(async () => hue(p, 'Blue').click());
  assert.equal(p.told.markers.length, commits + 1);
  assert.deepEqual([last(p.told.markers).label, last(p.told.markers).value[0]!.hue], ['Change marker colour', 1]);
  assert.equal(said(), `${last(p.told.markers).label}, ${MOMENTS_MESSAGES.hues[1]}`);
  assert.equal(hue(p, 'Blue').getAttribute('aria-checked'), 'true');
  await act(async () => hue(p, 'Blue').click());
  assert.equal(p.told.markers.length, commits + 1, 'the one it has is no change');
  await act(async () => hue(p, 'None').click());
  assert.ok(!('hue' in last(p.told.markers).value[0]!));
  assert.equal(said(), 'Change marker colour, None');
  assert.equal(p.m.all('.pu-markerpopover__hues [role="radio"]').length, 8);
  assert.ok(there(p), 'it stays for the next');
  assert.equal(p.told.times.length, 0);
});

test('opened at a field, what is typed there is heard at once, in React’s StrictMode too', async () => {
  const p = open({ markers: [mark('a', 2)], wrap: (page) => h(StrictMode, null, page) });
  for (const [of, text] of [['long', '0.5'], ['time', '1'], ['name', 'Lands']] as const) {
    await act(async () => p.acts.edit('a', of));
    assert.ok(dom.document.activeElement === field(p, of), of);
    await typeInto(field(p, of), text);
    await press(field(p, of), 'Enter');
  }
  assert.deepEqual(p.told.markers.map((c) => c.label), ['Change marker length', 'Move marker', 'Rename marker']);
  assert.deepEqual(last(p.told.markers).value, [{ id: 'a', t: 1, name: 'Lands', long: 0.5 }]);
});

test('its moment stepped by the arrows in its field: the flag goes with each, and ↵ makes one commit of them, Esc none', async () => {
  const p = open({ markers: [mark('a', 2)] });
  await act(async () => p.acts.edit('a', 'time'));
  const steps = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i += 1) await act(async () => key(field(p, 'time'), 'keydown', 'ArrowUp', { repeat: i > 0 }));
    await act(async () => key(field(p, 'time'), 'keyup', 'ArrowUp'));
  };
  await steps(4);
  assert.deepEqual(p.drawn('a'), [frames(52), frames(52)]);
  assert.equal(p.told.markers.length, 0);
  await press(field(p, 'time'), 'Enter');
  assert.deepEqual(p.told.markers.map((c) => [c.value[0]!.t, c.from[0]!.t]), [[frames(52), 2]]);
  assert.ok(there(p), 'only the name is done with ↵');
  await steps(3);
  assert.deepEqual(p.drawn('a'), [frames(55), frames(55)]);
  await press(field(p, 'time'), 'Escape');
  assert.deepEqual(p.drawn('a'), [frames(52), frames(52)]);
  assert.deepEqual([p.told.markers.length, p.told.cancels.length], [1, 1]);
});

test('the popover of a marker that goes, goes; one a slow store is late with is waited for', async () => {
  const p = open({ markers: [mark('a', 2)], applies: 'nothing' });
  act(() => p.tab('a').focus());
  await act(async () => p.acts.add(1));
  assert.ok(!there(p));
  p.set({ markers: [mark('a', 2), last(p.told.markers).value[1]!] });
  assert.ok(there(p), 'it has come: its popover opens');
  await frame();
  assert.ok(dom.document.activeElement === field(p, 'name'));
  p.set({ markers: [mark('a', 2)] });
  await wait(10);
  assert.ok(!there(p));
  assert.equal(focused(), 'a');
  await act(async () => p.acts.add(3));
  await wait(1100);
  p.set({ markers: [mark('a', 2), last(p.told.markers).value[1]!] });
  assert.ok(!there(p), 'a second later it is not opened out of the blue');
  // Nor when one that went with its popover open comes back at once.
  await act(async () => p.acts.edit('a'));
  assert.ok(there(p));
  p.set({ markers: [] });
  p.set({ markers: [mark('a', 2)] });
  await wait(10);
  assert.ok(!there(p));
});

test('refused, a field gives back what it had: a name, a moment, a colour', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })], answers: () => false });
  await act(async () => p.acts.edit('a'));
  await typeInto(field(p, 'name'), 'Settles');
  await press(field(p, 'name'), 'Enter');
  assert.equal(p.tab('a').textContent, 'Lands');
  await act(async () => p.acts.edit('a', 'time'));
  await typeInto(field(p, 'time'), '3');
  await press(field(p, 'time'), 'Enter');
  assert.deepEqual(p.drawn('a'), [2, 2]);
  assert.equal(field(p, 'time').value, '2.000');
  await act(async () => hue(p, 'Teal').click());
  assert.equal(hue(p, 'None').getAttribute('aria-checked'), 'true');
  assert.equal(p.told.markers.length, 3);
  assert.equal(said(), '');
});

test('under a finger it is a sheet with its bin as a button at the foot; it raises no keyboard unless its name was asked for', async () => {
  const p = open({ markers: [mark('a', 2, { name: 'Lands' })], wrap: (page) => h('div', { 'data-density': 'touch' }, page) });
  await wait(20);
  await act(async () => p.acts.edit('a'));
  await wait(40);
  assert.ok(p.m.find('.pu-sheet .pu-markerpopover'));
  assert.ok(dom.document.activeElement?.className.includes('pu-sheet__title'), dom.document.activeElement?.className);
  const bins = p.m.all('.pu-sheet button').filter((el) => el.textContent === 'Delete marker' || el.getAttribute('aria-label') === 'Delete marker');
  assert.equal(bins.length, 1, 'one bin');
  await act(async () => bins[0]!.click());
  assert.deepEqual(last(p.told.markers).value, []);
  assert.ok(there(p), 'on its way down it is seen still, with the marker it had');
  assert.equal(field(p, 'name').value, 'Lands');
  await wait(400);
  assert.ok(!there(p));
  p.set({ markers: [mark('a', 2, { name: 'Lands' })] });
  await act(async () => p.acts.edit('a', 'name'));
  await wait(40);
  assert.ok(dom.document.activeElement === field(p, 'name'));
  await act(async () => p.m.find('.pu-sheet__done')!.click());
  await wait(400);
  // A row takes its form for a finger once it is there, and the field asked for has the keyboard in that form too.
  await act(async () => p.acts.edit('a', 'time'));
  await wait(60);
  assert.ok(dom.document.activeElement?.closest('[data-pu-field="time"]'));
});
