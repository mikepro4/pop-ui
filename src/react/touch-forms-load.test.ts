// The phone forms' coming, from a page where they have not been fetched: asked for as a menu or a popover finds itself
// under the touch scope; nothing drawn (and nothing said to be open) until they come, Esc giving up the opening while
// it waits; a failed fetch said once, drawn in the desk form for that opening and asked for again at the next; the
// trigger's aria-controls naming the sheet that is drawn; nothing left behind by a part unmounted while it waits.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey, wait, watchListeners } from './render.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { layersOpen } from './layers.ts';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { forgetTouchForms, formsSource } from './touch-forms-load.ts';

type Forms = Awaited<ReturnType<typeof formsSource.fetch>>;
const real = formsSource.fetch;
let realForms: Forms | null = null;

/** A fetch held until the test answers it: with the forms, or with a failure. */
function heldFetch() {
  const asked: { answer(ok: boolean): Promise<void> }[] = [];
  formsSource.fetch = () =>
    new Promise<Forms>((resolve, reject) => {
      asked.push({
        answer: async (ok) => {
          realForms ??= await real();
          await act(async () => {
            if (ok) resolve(realForms as Forms);
            else reject(new Error('the chunk answered 404'));
            await Promise.resolve();
          });
        },
      });
    });
  return asked;
}

let errors: string[] = [];
const kept = console.error;
const unhandled: unknown[] = [];
const heardUnhandled = (reason: unknown) => void unhandled.push(reason);
beforeEach(() => {
  forgetTouchForms();
  errors = [];
  console.error = (...words: unknown[]) => void errors.push(words.map(String).join(' '));
  process.on('unhandledRejection', heardUnhandled);
});
afterEach(() => {
  cleanup();
  console.error = kept;
  formsSource.fetch = real;
  process.off('unhandledRejection', heardUnhandled);
  forgetTouchForms();
});

const touch = (...children: ReactNode[]) => h('div', { 'data-density': 'touch' }, ...children);
const menu = () => mount(touch(h(Menu, { label: 'Glow', items: [{ id: 'reset', label: 'Reset' }], trigger: h('button', { type: 'button', id: 'trigger' }, 'More') })));
const sheet = () => dom.document.querySelector<HTMLElement>('.pu-sheet:not([data-closing])');
const desk = () => dom.document.querySelector<HTMLElement>('.pu-menu');
const trigger = () => dom.document.getElementById('trigger')!;

test('the fetch starts as a menu finds itself under the touch scope; while it is on its way nothing is drawn and nothing is said to be open; Esc gives the opening up', async () => {
  const asked = heldFetch();
  menu();
  await wait(0);
  assert.equal(asked.length, 1, 'asked for at mount, under touch');
  press(trigger(), { pointerType: 'touch' });
  assert.ok(sheet() === null && desk() === null, 'nothing drawn, not the desk form either');
  assert.equal(trigger().getAttribute('aria-expanded'), 'false');
  assert.equal(trigger().getAttribute('aria-controls'), null);
  assert.equal(layersOpen(dom.document), 1, 'on the stack, for Esc');
  typeKey(trigger(), 'Escape');
  assert.equal(layersOpen(dom.document), 0, 'the opening given up');
  await asked[0]!.answer(true);
  assert.ok(sheet() === null, 'nothing opens when the forms come after it was given up');
  press(trigger(), { pointerType: 'touch' });
  assert.ok(sheet(), 'the next press: the sheet');
  assert.equal(trigger().getAttribute('aria-expanded'), 'true');
  const named = trigger().getAttribute('aria-controls')!;
  assert.ok(dom.document.getElementById(named) === sheet(), 'aria-controls names the sheet that is drawn');
});

test('a fetch that fails once: said once, this opening drawn in its desk form; the next opening asks again and is a sheet; no unhandled rejection', async () => {
  const asked = heldFetch();
  menu();
  press(trigger(), { pointerType: 'touch' });
  await asked[0]!.answer(false);
  assert.equal(errors.length, 1, 'one line in the console');
  assert.match(errors[0]!, /phone forms/);
  assert.ok(desk(), 'this opening: the desk form');
  assert.equal(trigger().getAttribute('aria-expanded'), 'true');
  assert.ok(dom.document.getElementById(trigger().getAttribute('aria-controls')!) === desk());
  typeKey(dom.document.activeElement!, 'Escape');
  assert.ok(desk() === null);
  press(trigger(), { pointerType: 'touch' });
  assert.equal(asked.length, 2, 'asked for again');
  assert.ok(desk() === null && sheet() === null, 'waiting again, nothing drawn');
  await asked[1]!.answer(true);
  assert.ok(sheet(), 'the sheet');
  await wait(10);
  assert.equal(unhandled.length, 0);
});

test('a fetch that always fails: every opening asks once and is drawn in its desk form, one line said each time', async () => {
  const asked = heldFetch();
  menu();
  for (let i = 0; i < 3; i += 1) {
    press(trigger(), { pointerType: 'touch' });
    await asked[asked.length - 1]!.answer(false);
    assert.ok(desk(), `opening ${i + 1}: the desk form`);
    typeKey(dom.document.activeElement!, 'Escape');
  }
  assert.equal(asked.length, 3, 'one asking an opening');
  assert.equal(errors.length, 3);
  await wait(10);
  assert.equal(unhandled.length, 0);
});

test('a popover waiting for its form: nothing drawn, not said open; failed, its desk surface placed beside its trigger; then its sheet, named by aria-controls', async () => {
  const asked = heldFetch();
  mount(touch(h(Popover, { label: 'Key', trigger: h('button', { type: 'button', id: 'trigger' }, 'Key'), children: h('button', { type: 'button', id: 'ok' }, 'OK') })));
  press(trigger(), { pointerType: 'touch' });
  assert.ok(sheet() === null && dom.document.querySelector('.pu-popover') === null);
  assert.equal(trigger().getAttribute('aria-expanded'), 'false');
  await asked[0]!.answer(false);
  const surface = dom.document.querySelector<HTMLElement>('.pu-popover');
  assert.ok(surface?.hasAttribute('data-placed'), 'the desk surface, placed');
  assert.equal(dom.document.activeElement?.id, 'ok', 'focus moved in');
  typeKey(dom.document.activeElement!, 'Escape');
  assert.equal(dom.document.activeElement?.id, 'trigger');
  press(trigger(), { pointerType: 'touch' });
  await asked[1]!.answer(true);
  assert.ok(sheet());
  assert.ok(dom.document.getElementById(trigger().getAttribute('aria-controls')!) === sheet());
});

test('a part unmounted while its menu waits for its form leaves nothing behind', async () => {
  const asked = heldFetch();
  const watch = watchListeners();
  const m = menu();
  press(trigger(), { pointerType: 'touch' });
  m.unmount();
  await asked[0]!.answer(true);
  assert.equal(layersOpen(dom.document), 0);
  assert.equal(watch.live(), 0);
  watch.stop();
  assert.ok(dom.document.querySelector('.pu-sheet, .pu-menu') === null);
});

test('a menu opened at a point (a hold) asks for its form as it opens, and is drawn the moment it comes', async () => {
  const asked = heldFetch();
  const host = mount(touch(h('div', { id: 'row' }, 'Glow')));
  const row = host.find('#row')!;
  host.render(touch(h('div', { id: 'row' }, 'Glow'), h(Menu, { label: 'Glow menu', open: true, anchor: { x: 10, y: 10, from: row }, openedBy: 'hold', items: [{ id: 'reset', label: 'Reset' }] })));
  await wait(0);
  assert.equal(asked.length, 1);
  assert.ok(sheet() === null && desk() === null);
  await asked[0]!.answer(true);
  assert.ok(sheet()?.contains(dom.document.activeElement), 'the sheet, focus inside');
});
