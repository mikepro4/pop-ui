// TopBar: what leaves at each width of the bar's own box, in its fixed order, each part then a line at the main
// menu's top; the main menu opened from the mark's button; renaming in place with one commit; visiting; the phone's
// bar under the touch scope; no Play anywhere; its ground's menu.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, rightClick, typeKey } from './render.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, type ReactNode } from 'react';
import { SHED_AT, SHED_ORDER, shedAt, TopBar, type TopBarProps } from './top-bar.ts';
import type { Commit } from './types.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
});

const Icon = (): ReactNode => h('svg', null);
const added: string[] = [];
const renamed: Commit<string>[] = [];

function props(more: Partial<TopBarProps> = {}): TopBarProps {
  return {
    logo: h('span', { id: 'mark' }, 'M'),
    menu: [{ id: 'projects', label: 'All projects' }],
    place: 'Harbour',
    title: 'Spring launch',
    onRename: (c) => renamed.push(c),
    status: h('i', { id: 'saved', 'aria-label': 'Saved' }),
    add: { onAdd: () => added.push('library'), keys: 'A' },
    adds: [
      { id: 'text', label: 'Text', icon: Icon, keys: 'T', onAdd: () => added.push('text') },
      { id: 'shape', label: 'Shape', icon: Icon, keys: 'S', onAdd: () => added.push('shape') },
    ],
    zoom: h('button', { type: 'button', id: 'zoom' }, '100%'),
    zoomLine: { id: 'zoom', label: 'Zoom 100%' },
    mode: h('div', { id: 'mode' }, 'mode'),
    actions: [
      { id: 'share', node: h('button', { type: 'button', id: 'share' }, 'Share'), menuLine: { id: 'share', label: 'Share…' } },
      { id: 'export', node: h('button', { type: 'button', id: 'export' }, 'Export'), keep: true },
    ],
    ...more,
  };
}

function bar(width: number, more: Partial<TopBarProps> = {}, wrap?: Record<string, string>) {
  undo.push(measure('pu-topbar', width, 40));
  let commits = 0;
  const tree = h(Profiler, { id: 'b', onRender: () => (commits += 1) }, h(TopBar, props(more)));
  mount(wrap ? h('div', wrap, tree) : tree);
  return { commits: () => commits };
}

const has = (id: string) => dom.document.getElementById(id) !== null;
const menuWords = () =>
  Array.from(dom.document.querySelector('[data-pu-menu-level="0"]')?.children ?? []).map((c) => (c.querySelector('.pu-menu__word') ?? c).textContent?.trim()).filter(Boolean);
const openMain = () => act(() => (dom.document.querySelector('.pu-topbar__menu') as HTMLButtonElement).click());

test('shedAt: the place under 1100, the kinds under 980, the zoom under 880, the actions not kept under 800, Add…’s word under 700', () => {
  assert.deepEqual([...SHED_ORDER], ['place', 'adds', 'zoom', 'actions', 'addWord']);
  assert.deepEqual(Object.values(SHED_AT), [1100, 980, 880, 800, 700]);
  assert.deepEqual([1440, 1100, 1099, 980, 979, 880, 879, 800, 799, 700, 699, 360].map((w) => shedAt(w)), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(shedAt(1000, { place: 900 }), 0, 'the bar’s own widths');
});

test('by its own width, the parts leave in order, and each becomes a line at the top of the main menu', () => {
  const at = (width: number) => {
    cleanup();
    for (const fn of undo.reverse()) fn();
    undo = [];
    bar(width);
    return {
      shed: dom.document.querySelector('.pu-topbar')?.getAttribute('data-shed'),
      parts: [has('zoom'), has('share'), !!dom.document.querySelector('.pu-topbar__place'), !!dom.document.querySelector('.pu-topbar__kinds'), !!dom.document.querySelector('.pu-topbar__word')],
    };
  };
  assert.deepEqual(at(1440), { shed: '0', parts: [true, true, true, true, true] });
  assert.deepEqual(at(1099), { shed: '1', parts: [true, true, false, true, true] });
  assert.deepEqual(at(979), { shed: '2', parts: [true, true, false, false, true] });
  assert.deepEqual(at(879), { shed: '3', parts: [false, true, false, false, true] });
  assert.deepEqual(at(799), { shed: '4', parts: [false, false, false, false, true] });
  assert.deepEqual(at(699), { shed: '5', parts: [false, false, false, false, false] });
  // What stays: the mode and the kept action at the end, Add… with its plus.
  assert.ok(has('mode') && has('export') && dom.document.querySelector('.pu-topbar__add'));
  assert.equal(dom.document.querySelector('.pu-topbar__add')?.getAttribute('aria-label'), 'Add');
  openMain();
  assert.deepEqual(menuWords(), ['Harbour', 'Text', 'Shape', 'Zoom 100%', 'Share…', 'All projects']);
  act(() => (dom.document.querySelector('[data-pu-line="add-text"]') as HTMLElement).click());
  assert.equal(added.at(-1), 'text', 'a shed kind still adds');
});

test('the main menu opens from the mark’s button, as a menu button, and tells what it now holds', () => {
  bar(1099);
  const button = dom.document.querySelector<HTMLButtonElement>('.pu-topbar__menu')!;
  assert.equal(button.getAttribute('aria-label'), 'Main menu');
  assert.equal(button.getAttribute('aria-haspopup'), 'menu');
  assert.ok(button.querySelector('#mark'), 'the consumer’s mark in it');
  openMain();
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(menuWords(), ['Harbour', 'All projects']);
});

test('a resize inside a step renders nothing', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const { commits } = bar(1200);
  const before = commits();
  undo.push(measure('pu-topbar', 1150, 40));
  resize.fire();
  assert.equal(commits(), before);
  undo.push(measure('pu-topbar', 1050, 40));
  resize.fire();
  assert.ok(commits() > before, "a step crossed: it renders");
});

test('the middle only adds: Add… opens the consumer’s library, a kind adds by one press; no Play anywhere', () => {
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__add') as HTMLButtonElement).click());
  act(() => (dom.document.querySelector('[aria-label="Text"]') as HTMLButtonElement).click());
  assert.deepEqual(added.slice(-2), ['library', 'text']);
  assert.equal(dom.document.querySelector('.pu-topbar__adding')?.getAttribute('aria-label'), 'Add');
  assert.equal(dom.document.querySelector('.pu-topbar__add')?.getAttribute('data-pu-focus'), 'on-accent');
  assert.ok(!/play/i.test(dom.document.querySelector('.pu-topbar')?.textContent ?? ''));
});

test('renaming in place: a press, words, ↵ is one commit; Esc puts it back with none', () => {
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  field.value = 'Autumn';
  typeKey(field, 'Enter');
  assert.equal(renamed.length, 1);
  assert.equal(renamed[0]?.value, 'Autumn');
  assert.equal(renamed[0]?.from, 'Spring launch');
  assert.match(renamed[0]?.gesture ?? '', /^type:\d+$/);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const again = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  again.value = 'Nope';
  typeKey(again, 'Escape');
  assert.equal(renamed.length, 1);
  assert.ok(dom.document.querySelector('.pu-topbar__field') === null);
  assert.equal(dom.document.querySelector('.pu-topbar__title')?.getAttribute('aria-label'), 'Spring launch, in Harbour');
});

test('visiting: Not saved in the status’s place, Save to my project at the end in place of the kept actions', () => {
  const saved: number[] = [];
  bar(1440, { visiting: { onSave: () => saved.push(1) } });
  assert.equal(dom.document.querySelector('.pu-topbar__unsaved')?.textContent, 'Not saved');
  assert.ok(!has('saved') && !has('export'));
  const save = Array.from(dom.document.querySelectorAll('button')).find((b) => b.textContent === 'Save to my project')!;
  act(() => save.click());
  assert.equal(saved.length, 1);
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-visiting'));
});

test('under the touch scope: the phone’s bar (the title and its state one target, More with the adds first, the first kept action)', () => {
  bar(390, {}, { 'data-density': 'touch' });
  const el = dom.document.querySelector('.pu-topbar')!;
  assert.ok(el.hasAttribute('data-phone'));
  assert.ok(dom.document.querySelector('.pu-topbar__title .pu-topbar__under #saved'), 'the state under the title, inside its target');
  assert.ok(has('export'));
  assert.ok(!has('share') && !has('zoom') && !dom.document.querySelector('.pu-topbar__add'));
  act(() => (dom.document.querySelector('[aria-label="More"]') as HTMLButtonElement).click());
  assert.deepEqual(menuWords(), ['Text', 'Shape', 'Share…', 'All projects']);
});

test('a right click on the bar’s ground opens its menu, not the browser’s; on a control, the control answers', () => {
  bar(1440);
  const ground = dom.document.querySelector('.pu-topbar__start')!;
  const event = rightClick(ground);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(menuWords(), ['All projects']);
  act(() => dom.document.body.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  const onShare = rightClick(dom.document.getElementById('share')!);
  assert.equal(onShare.defaultPrevented, false);
  assert.equal(dom.document.querySelector('.pu-topbar')?.getAttribute('data-menu'), 'bar', 'a registry may answer for it');
});

test('← → move inside a cluster', () => {
  bar(1440);
  const zoom = dom.document.getElementById('zoom')!;
  act(() => zoom.focus());
  typeKey(zoom, 'ArrowRight');
  assert.equal(dom.document.activeElement?.id, 'share');
  typeKey(dom.document.activeElement!, 'ArrowLeft');
  assert.equal(dom.document.activeElement?.id, 'zoom');
});

// ------------------------------------------------------------------------------------------- the review's round

test('its form comes from the room, not the pointer: under a finger at a desk’s width the desk’s bar with every part; alone under 640 px, or told, the phone’s', () => {
  bar(1440, {}, { 'data-density': 'touch' });
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
  assert.ok(dom.document.querySelector('.pu-topbar__add') && has('zoom') && has('mode') && has('share'));
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  bar(600);
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'), 'its own box under 640 px');
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  bar(1440, { form: 'phone' });
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'), 'told');
  cleanup();
  bar(600, { form: 'desk' });
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
});

test('inside a shell, the shell’s form decides it', async () => {
  const { ShellFormContext } = await import('./dock-slot.ts');
  undo.push(measure('pu-topbar', 1440, 40));
  mount(h(ShellFormContext.Provider, { value: 'phone' }, h(TopBar, props())));
  assert.ok(dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
  cleanup();
  mount(h(ShellFormContext.Provider, { value: 'desk' }, h(TopBar, props())));
  assert.ok(!dom.document.querySelector('.pu-topbar')?.hasAttribute('data-phone'));
});

test('renaming: the ↵ that confirms a composition renames nothing; an empty name cancels; ↵ and Esc give the keyboard back to the title', () => {
  const before = renamed.length;
  bar(1440);
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  const field = dom.document.querySelector<HTMLInputElement>('.pu-topbar__field')!;
  field.value = 'Kanji';
  act(() => {
    field.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true }));
  });
  assert.equal(renamed.length, before, 'the composition’s Enter');
  assert.ok(dom.document.querySelector('.pu-topbar__field'), 'still renaming');
  field.value = '   ';
  typeKey(field, 'Enter');
  assert.equal(renamed.length, before, 'no words: no commit');
  assert.ok(dom.document.activeElement?.classList.contains('pu-topbar__title'), 'focus back on the title');
  act(() => (dom.document.querySelector('.pu-topbar__title') as HTMLButtonElement).click());
  typeKey(dom.document.querySelector('.pu-topbar__field')!, 'Escape');
  assert.ok(dom.document.activeElement?.classList.contains('pu-topbar__title'));
});

test('custom widths keep the order: a part leaves only after the ones before it', () => {
  assert.equal(shedAt(1150, { adds: 1200 }), 0);
  assert.equal(shedAt(1050, { adds: 1200 }), 2);
  assert.equal(shedAt(900, { place: 800 }), 0);
});
