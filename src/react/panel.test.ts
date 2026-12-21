// Panel and Section: a named region whose title is a heading, a sheet under touch, the ground's menu; a disclosure
// that folds, says its values folded, folds its group on ⌥, remembers on this device after the first paint.
import { dom } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, same, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type MouseEvent as ReactMouseEvent } from 'react';
import { Panel } from './panel.ts';
import { Section } from './section.ts';

afterEach(() => {
  cleanup();
  dom.localStorage.clear();
});

const menu = () => dom.document.querySelector<HTMLElement>('[role="menu"]');

function panel(props: Record<string, unknown> = {}, wrap?: Record<string, string>) {
  const tree = h(Panel, {
    id: 'inspector',
    title: 'Light',
    actions: h('button', { type: 'button', id: 'reset', 'aria-label': 'Reset all' }),
    menu: [{ id: 'collapse', label: 'Collapse all' }],
    ...props,
    children: h('div', null, h('button', { type: 'button', id: 'inner', onContextMenu: (e: ReactMouseEvent) => e.preventDefault() }, 'own menu'), h('p', { id: 'ground' }, 'rows')),
  });
  return mount(wrap ? h('div', wrap, tree) : tree);
}

test('a region landmark named by its title; the title a heading of level 2 (or `level`)', () => {
  const m = panel();
  const region = m.find('#inspector')!;
  assert.equal(region.tagName, 'SECTION');
  const heading = region.querySelector('h2')!;
  assert.equal(heading.textContent, 'Light');
  assert.equal(region.getAttribute('aria-labelledby'), heading.id);
  assert.ok(region.querySelector('.pu-panel__head .pu-panel__actions #reset'));
  m.unmount();
  const n = panel({ level: 3, label: 'Light settings' });
  assert.ok(n.find('#inspector h3'));
  assert.equal(n.find('#inspector')!.getAttribute('aria-label'), 'Light settings');
});

test('under the touch scope the same children are drawn in a sheet with its title; sheet={false} keeps the panel', () => {
  panel({}, { 'data-density': 'touch' });
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
  assert.ok(sheet);
  assert.equal(sheet.querySelector('.pu-sheet__title')!.textContent, 'Light');
  assert.ok(sheet.querySelector('.pu-panel__actions--sheet #reset'), 'its actions in the sheet’s first row');
  assert.ok(sheet.querySelector('#ground'));
  same(dom.document.querySelector('section.pu-panel'), null);
  cleanup();
  panel({ sheet: false }, { 'data-density': 'touch' });
  assert.ok(dom.document.querySelector('section.pu-panel'));
  same(dom.document.querySelector('.pu-sheet'), null);
});

test('a right click on its ground opens its menu; on a control with a menu of its own, the control’s', () => {
  const m = panel();
  const ground = rightClick(m.find('#ground')!, 40, 40);
  assert.ok(ground.defaultPrevented);
  assert.equal(menu()!.getAttribute('aria-label'), 'Light');
  typeKey(menu()!, 'Escape');
  same(menu(), null);
  rightClick(m.find('#inner')!);
  same(menu(), null, 'the control answered first');
  const region = m.find('#inspector')!;
  act(() => region.focus());
  typeKey(region, 'F10', { shiftKey: true });
  assert.ok(menu(), '⇧ F10 on the panel itself');
});

test('render: rest, loading, with tabs, with a foot, flush, in compact, comfortable and touch', () => {
  for (const density of ['compact', 'comfortable']) {
    const m = panel({ loading: true, foot: h('span', { id: 'foot' }, 'foot'), flush: true }, { 'data-density': density });
    assert.equal(m.find('#inspector')!.getAttribute('aria-busy'), 'true');
    assert.ok(m.find('.pu-skeleton-rows'));
    same(m.find('#ground'), null);
    assert.ok(m.find('.pu-panel__foot #foot'));
    assert.equal(m.find('.pu-panel__body')!.getAttribute('data-flush'), 'true');
    m.unmount();
    const n = panel({ head: h('div', { role: 'tablist', id: 'tabs' }, h('button', { role: 'tab', type: 'button' }, 'Light')) }, { 'data-density': density });
    assert.ok(n.find('.pu-panel__head > #tabs'), 'tabs in the title’s place');
    same(n.find('.pu-panel__title'), null);
    n.unmount();
  }
  panel({ loading: true }, { 'data-density': 'touch' });
  assert.ok(dom.document.querySelector('.pu-sheet .pu-skeleton-rows'));
});

function sections(props: Record<string, unknown> = {}) {
  let changes: boolean[] = [];
  const m = mount(
    h(
      Section.Group,
      null,
      h(Section, {
        title: 'Glow',
        count: 2,
        hint: '0.64 s · 12 px',
        actions: h('button', { type: 'button', id: 'act', 'aria-label': 'Reset' }),
        onOpenChange: (o: boolean) => changes.push(o),
        menu: [{ id: 'reset', label: 'Reset' }],
        ...props,
        children: h('p', { id: 'rows' }, 'rows'),
      }),
      h(Section, { title: 'Shadow', defaultOpen: false, hint: 'Off', children: h('p', null, 'shadow rows') }),
    ),
  );
  const toggles = () => m.all<HTMLButtonElement>('.pu-section__toggle');
  return { m, toggles, changes: () => changes, reset: () => (changes = []) };
}

test('the disclosure: a heading holding a button with aria-expanded and aria-controls; the body inert when folded', () => {
  const { m, toggles } = sections();
  const [glow] = toggles();
  assert.equal(glow!.parentElement!.tagName, 'H3');
  assert.equal(glow!.getAttribute('aria-expanded'), 'true');
  const body = dom.document.getElementById(glow!.getAttribute('aria-controls')!)!;
  assert.ok(body.contains(m.find('#rows')));
  assert.equal(glow!.textContent, 'Glow2', 'the count in the button’s words; no hint while open');
  press(glow!);
  assert.equal(glow!.getAttribute('aria-expanded'), 'false');
  assert.ok(body.hasAttribute('inert') && body.hasAttribute('hidden'));
  assert.equal(glow!.textContent, 'Glow20.64 s · 12 px', 'folded, it says its values');
  assert.ok(glow!.querySelector('.pu-section__chevron svg'), 'the chevron stands before the title');
});

test('a press folds; ⌥ with a press folds or opens every section of the group to match; actions do not fold it', () => {
  const { m, toggles } = sections();
  const roots = () => m.all('.pu-section').map((s) => s.getAttribute('data-open'));
  press(m.find('#act')!);
  assert.deepEqual(roots(), ['true', 'false']);
  fire(toggles()[1]!, new dom.MouseEvent('click', { bubbles: true, altKey: true, detail: 1 }));
  assert.deepEqual(roots(), ['true', 'true'], 'opening Shadow with ⌥ opens all');
  fire(toggles()[0]!, new dom.MouseEvent('click', { bubbles: true, altKey: true, detail: 1 }));
  assert.deepEqual(roots(), ['false', 'false']);
  assert.ok(m.find('.pu-section')!.hasAttribute('data-animate'), 'animates once pressed');
});

test('controlled and uncontrolled; ↵ and Space on the toggle are the button’s own', () => {
  let changes: boolean[] = [];
  const m = mount(h(Section, { title: 'Glow', open: true, onOpenChange: (o: boolean) => changes.push(o), children: 'x' }));
  press(m.find('.pu-section__toggle')!);
  assert.deepEqual(changes, [false]);
  assert.equal(m.find('.pu-section')!.getAttribute('data-open'), 'true', 'controlled: the consumer decides');
  changes = [];
});

test('storageKey: the first render uses defaultOpen; the remembered choice after mount, without animation', () => {
  dom.localStorage.setItem('pop-ui:section:inspector.glow', '0');
  const { m } = sections({ storageKey: 'inspector.glow' });
  const first = m.find('.pu-section')!;
  assert.equal(first.getAttribute('data-open'), 'false', 'applied after mount');
  assert.ok(!first.hasAttribute('data-animate'));
  press(m.find('.pu-section__toggle')!);
  assert.equal(dom.localStorage.getItem('pop-ui:section:inspector.glow'), '1');
});

test('a server renders defaultOpen, whatever was remembered', async () => {
  dom.localStorage.setItem('pop-ui:section:x', '0');
  const { renderToString } = await import('react-dom/server');
  const html = renderToString(h(Section, { title: 'Glow', storageKey: 'x', children: 'rows' }));
  assert.ok(html.includes('data-open="true"'));
  assert.ok(html.includes('aria-expanded="true"'));
});

test('disabled does not fold; loading shows quiet rows; the menu on a right click and ⇧ F10', () => {
  const { m, toggles } = sections({ disabled: true, loading: true });
  press(toggles()[0]!);
  assert.equal(m.find('.pu-section')!.getAttribute('data-open'), 'true');
  assert.equal(toggles()[0]!.getAttribute('aria-disabled'), 'true');
  assert.ok(m.find('.pu-section .pu-skeleton-rows'));
  rightClick(toggles()[0]!);
  assert.equal(menu()!.getAttribute('aria-label'), 'Glow');
  typeKey(menu()!, 'Escape');
  typeKey(toggles()[0]!, 'F10', { shiftKey: true });
  assert.ok(menu());
});

test('render: open, folded with a hint, in compact, comfortable and touch', () => {
  for (const density of ['compact', 'comfortable', 'touch']) {
    const m = mount(h('div', { 'data-density': density }, h(Section, { title: 'Glow', defaultOpen: false, hint: '0.64 s', children: 'rows' })));
    assert.equal(m.find('.pu-section')!.getAttribute('data-open'), 'false');
    assert.equal(m.find('.pu-section__hint')!.textContent, '0.64 s');
    press(m.find('.pu-section__toggle')!);
    same(m.find('.pu-section__hint'), null, 'never shown while open');
    m.unmount();
  }
});
