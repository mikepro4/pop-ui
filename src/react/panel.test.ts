// Panel and Section. A panel: a named region whose title is a heading, its body the one scroller, a sheet under the
// touch scope with its actions on the first line, its ground's menu by a right click, ⇧ F10 or a finger held still.
// A section: the disclosure pattern, folded by a press (⌥: the whole group), saying its values folded, inert folded,
// remembering on this device after the first paint, moving only after a press; its menu on the head.
import { dom, pointer } from './dom.test-helper.ts';
import { drawnAsTold } from './frame.test-helper.ts';
import { cleanup, fire, mount, rightClick, typeKey, wait } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Panel, onGround } from './panel.ts';
import { Section, STORE_PREFIX } from './section.ts';

afterEach(() => {
  cleanup();
  dom.localStorage.clear();
});

const menu = () => dom.document.querySelector<HTMLElement>('[role="menu"]');
const click = (el: Element, more: { altKey?: boolean } = {}) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, ...more }));

function panel(props: Record<string, unknown> = {}, wrap?: Record<string, string>) {
  const tree = h(Panel, {
    id: 'inspector',
    title: 'Light',
    actions: h('button', { type: 'button', id: 'reset', 'aria-label': 'Reset all' }),
    menu: [{ id: 'collapse', label: 'Collapse all' }],
    ...props,
    children: h(
      'div',
      { id: 'rows' },
      h('button', { type: 'button', id: 'inner', onContextMenu: (e: ReactMouseEvent) => e.preventDefault() }, 'own menu'),
      h('p', { id: 'ground' }, 'rows'),
    ),
  });
  return mount(wrap ? h('div', wrap, tree) : tree);
}

// ------------------------------------------------------------------------------------------------------- Panel

test('Panel: a region landmark named by its title, the title a heading of level 2 (or `level`), the actions at the head’s end', () => {
  const m = panel();
  const region = m.find('#inspector')!;
  assert.equal(region.tagName, 'SECTION');
  const heading = region.querySelector('[role=heading][aria-level="2"]')!;
  assert.equal(heading.tagName, 'DIV', 'what a page says of its own h2 is not said of it');
  assert.equal(heading.textContent, 'Light');
  assert.equal(region.getAttribute('aria-labelledby'), heading.id);
  assert.ok(region.querySelector('.pu-panel__head > .pu-panel__actions > #reset'));
  assert.ok(region.querySelector('.pu-panel__body #rows'), 'its children in the body');
  m.unmount();
  const n = panel({ level: 3, label: 'Light settings' });
  assert.ok(n.find('#inspector [role=heading][aria-level="3"]'));
  assert.equal(n.find('#inspector')?.getAttribute('aria-label'), 'Light settings');
  assert.equal(n.find('#inspector')?.getAttribute('aria-labelledby'), null);
});

test('Panel: under the touch scope the same children stand in a sheet with its title, its actions first; sheet={false} keeps the panel', () => {
  panel({}, { 'data-density': 'touch' });
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
  assert.ok(sheet);
  assert.equal(sheet.getAttribute('role'), 'region');
  assert.equal(sheet.getAttribute('aria-label'), 'Light');
  assert.equal(sheet.querySelector('.pu-sheet__title')?.textContent, 'Light');
  const first = sheet.querySelector('.pu-sheet__inner > .pu-panel__sheet')?.firstElementChild;
  assert.ok(first?.matches('.pu-panel__actions[data-in-sheet]') && first.querySelector('#reset'), 'its actions on the sheet’s first line');
  assert.ok(sheet.querySelector('#ground'));
  assert.equal(sheet.getAttribute('data-detent'), 'half');
  assert.ok(dom.document.querySelector('section.pu-panel') === null);
  cleanup();
  panel({ sheet: false }, { 'data-density': 'touch' });
  assert.ok(dom.document.querySelector('section.pu-panel'));
  assert.ok(dom.document.querySelector('.pu-sheet') === null);
});

test('Panel: a right click on its ground opens its menu; a control that answered first keeps its own', () => {
  const m = panel();
  const ground = rightClick(m.find('#ground')!, 40, 40);
  assert.ok(ground.defaultPrevented, 'never the browser’s');
  assert.ok(menu(), 'its menu');
  assert.equal(menu()?.textContent?.includes('Collapse all'), true);
  typeKey(menu()!, 'Escape');
  assert.ok(menu() === null);
  rightClick(m.find('#inner')!, 40, 40);
  assert.ok(menu() === null, 'the control’s own menu, not the panel’s');
});

test('Panel: ⇧ F10 with focus on the panel itself opens its menu; a finger held still on its ground too, not on a control', async () => {
  const m = panel();
  const region = m.find('#inspector')!;
  assert.equal(region.getAttribute('tabindex'), '-1', 'focusable for its menu, never a ⇥ stop');
  act(() => region.focus());
  typeKey(region, 'F10', { shiftKey: true });
  assert.ok(menu());
  typeKey(menu()!, 'Escape');
  // (Its ground, where no words are: a finger's hold on words is the system's, a selection.)
  await act(async () => pointer(m.find('#rows')!, 'pointerdown', 40, { pointerType: 'touch', pointerId: 3 }));
  await wait(480);
  await act(async () => pointer(m.find('#rows')!, 'pointerup', 40, { pointerType: 'touch', pointerId: 3, buttons: 0 }));
  assert.ok(menu(), 'a hold on the ground');
  typeKey(menu()!, 'Escape');
  await act(async () => pointer(m.find('#ground')!, 'pointerdown', 40, { pointerType: 'touch', pointerId: 5 }));
  await wait(480);
  await act(async () => pointer(m.find('#ground')!, 'pointerup', 40, { pointerType: 'touch', pointerId: 5, buttons: 0 }));
  assert.ok(menu() === null, 'not on its words');
  await act(async () => pointer(m.find('#inner')!, 'pointerdown', 40, { pointerType: 'touch', pointerId: 4 }));
  await wait(480);
  await act(async () => pointer(m.find('#inner')!, 'pointerup', 40, { pointerType: 'touch', pointerId: 4, buttons: 0 }));
  assert.ok(menu() === null, 'a hold on a control is the control’s');
  assert.equal(onGround(m.find('#ground'), region), true);
  assert.equal(onGround(m.find('#inner'), region), false);
});

test('Panel: render: rest, loading, with tabs, with a foot, flush; no menu, no tab stop', () => {
  const m = panel({ menu: false, foot: h('span', { id: 'foot' }, 'foot'), flush: true });
  const region = m.find('#inspector')!;
  assert.equal(region.getAttribute('tabindex'), null);
  assert.ok(region.querySelector('.pu-panel__foot > #foot'));
  assert.ok(region.querySelector('.pu-panel__body[data-flush]'));
  m.unmount();
  const loading = panel({ loading: true });
  assert.equal(loading.find('#inspector')?.getAttribute('aria-busy'), 'true');
  assert.ok(loading.find('.pu-panel__body .pu-skeleton-rows'), 'quiet rows of a row’s height');
  assert.ok(loading.find('#ground') === null);
  assert.ok(loading.find('.pu-panel__head [role=heading]'), 'the head stays');
  loading.unmount();
  const tabs = panel({ head: h('div', { role: 'tablist', id: 'tabs' }, 'A B') });
  assert.ok(tabs.find('.pu-panel__head > #tabs'), 'tabs in the title’s place');
  assert.ok(tabs.find('.pu-panel__head [role=heading]') === null);
  for (const density of ['compact', 'comfortable'] as const) {
    tabs.unmount();
    const d = panel({}, { 'data-density': density });
    assert.ok(d.find('section.pu-panel'), density);
    d.unmount();
  }
});

test('Panel: dock outside a panel group warns once while developing and changes nothing', () => {
  const warned: string[] = [];
  const before = console.warn;
  console.warn = (m: string) => warned.push(m);
  const dock = { side: 'start' as const, min: 200, max: 400, rest: 280 };
  const m = panel({ dock });
  m.render(h(Panel, { id: 'inspector', title: 'Light', dock, children: 'x' }));
  console.warn = before;
  assert.equal(warned.length, 1);
  assert.match(warned[0] ?? '', /PanelGroup/);
});

test('Panel: under the touch scope its head (tabs) is the sheet’s first line, before its actions, reached by a finger and by keys; at a desk and with no head, as before', async () => {
  const { Tabs } = await import('./tabs.ts');
  const chosen: string[] = [];
  function Viewed(props: { wrap?: Record<string, string> }) {
    const [view, setView] = useState('design');
    const tree = h(Panel, {
      id: 'inspector',
      label: 'Inspector',
      actions: h('button', { type: 'button', id: 'reset', 'aria-label': 'Reset all' }),
      head: h(Tabs, {
        id: 'views',
        label: 'Views',
        value: view,
        onSelect: (id: string) => {
          chosen.push(id);
          setView(id);
        },
        tabs: [
          { id: 'design', label: 'Design' },
          { id: 'motion', label: 'Motion' },
          { id: 'effects', label: 'Effects' },
        ],
      }),
      children: h('p', { id: 'view' }, view),
    });
    return props.wrap ? h('div', props.wrap, tree) : tree;
  }
  const m = mount(h(Viewed, { wrap: { 'data-density': 'touch' } }));
  const sheet = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
  const ground = sheet.querySelector('.pu-panel__sheet')!;
  const first = ground.firstElementChild!;
  assert.ok(first.matches('.pu-panel__head[data-in-sheet]'), 'the head is the sheet’s first line');
  assert.ok(first.querySelector('[role="tablist"][aria-label="Views"]'), 'with its tabs');
  assert.ok(first.nextElementSibling?.matches('.pu-panel__actions[data-in-sheet]'), 'then its actions');
  const tabs = Array.from(first.querySelectorAll<HTMLElement>('[role="tab"]'));
  assert.deepEqual(tabs.map((t) => t.textContent), ['Design', 'Motion', 'Effects']);
  act(() => tabs[2]!.click());
  assert.equal(dom.document.getElementById('view')?.textContent, 'effects', 'a tap shows another view');
  const now = () => Array.from(first.querySelectorAll<HTMLElement>('[role="tab"]'));
  act(() => now()[2]!.focus());
  typeKey(now()[2]!, 'ArrowLeft');
  assert.equal(dom.document.getElementById('view')?.textContent, 'motion', 'the arrows too');
  assert.equal(dom.document.activeElement?.textContent, 'Motion');
  assert.deepEqual(chosen, ['effects', 'motion']);
  m.unmount();

  const desk = mount(h(Viewed, {}));
  assert.ok(desk.find('section.pu-panel > .pu-panel__head > [role="tablist"]'), 'at a desk, in the panel’s own head');
  assert.ok(desk.find('[data-in-sheet]') === null);
  desk.unmount();
  panel({}, { 'data-density': 'touch' });
  assert.ok(dom.document.querySelector('.pu-panel__head[data-in-sheet]') === null, 'no head, no line for it');
});

test('Panel: what stands under its head is out of the scrolling body, and in the sheet between its actions and the rest; marks and keys reach either form', () => {
  const keys: string[] = [];
  const more = { under: h('p', { id: 'under' }), 'data-subject': 'one', onKeyDown: (e: { key: string }) => void keys.push(e.key) };
  const m = panel(more);
  const region = m.find('#inspector')!;
  assert.deepEqual(Array.from(region.children).map((c) => c.className), ['pu-panel__head', 'pu-panel__under', 'pu-panel__body']);
  assert.ok(region.querySelector('.pu-panel__under > #under'));
  assert.equal(region.getAttribute('data-subject'), 'one');
  typeKey(m.find('#inner')!, 'x');
  assert.deepEqual(keys, ['x']);
  m.unmount();
  panel({ ...more, head: h('i') }, { 'data-density': 'touch' });
  const ground = dom.document.querySelector('.pu-panel__sheet')!;
  assert.deepEqual(Array.from(ground.children).slice(0, 3).map((c) => c.className), ['pu-panel__head', 'pu-panel__actions', 'pu-panel__under']);
  assert.equal(ground.getAttribute('data-subject'), 'one');
  typeKey(dom.document.getElementById('inner')!, 'y');
  assert.deepEqual(keys, ['x', 'y']);
});

test('Panel: a key its own handler answered opens no menu of the panel’s', () => {
  const m = panel({ onKeyDown: (e: { preventDefault(): void }) => e.preventDefault() });
  act(() => m.find('#inspector')!.focus());
  typeKey(m.find('#inspector')!, 'F10', { shiftKey: true });
  assert.ok(menu() === null);
});

// ----------------------------------------------------------------------------------------------------- Section

function sections(props: Record<string, unknown> = {}) {
  return mount(
    h(
      Section.Group,
      null,
      h(Section, { title: 'Glow', count: 2, hint: '0.64 s · 12 px', actions: h('button', { type: 'button', id: 'act' }, 'a'), ...props, children: h('input', { id: 'glow' }) }),
      h(Section, { title: 'Shadow', defaultOpen: false, hint: 'Off', children: h('input', { id: 'shadow' }) }),
    ),
  );
}
const toggles = () => Array.from(dom.document.querySelectorAll<HTMLButtonElement>('.pu-section__toggle'));

test('Section: the disclosure: a heading holding a button with aria-expanded and aria-controls; the body inert when folded', () => {
  sections();
  const [glow, shadow] = toggles();
  assert.deepEqual(['role', 'aria-level'].map((name) => glow?.parentElement?.getAttribute(name)), ['heading', '3'], 'a heading of level 3 by default');
  assert.equal(glow?.getAttribute('aria-expanded'), 'true');
  const body = dom.document.getElementById(glow?.getAttribute('aria-controls') ?? '');
  assert.ok(body?.classList.contains('pu-section__body'));
  assert.equal(body?.hasAttribute('inert'), false);
  assert.equal(shadow?.getAttribute('aria-expanded'), 'false');
  const folded = dom.document.getElementById(shadow?.getAttribute('aria-controls') ?? '');
  assert.equal(folded?.hasAttribute('inert'), true);
  assert.ok(glow?.querySelector('.pu-section__chevron + .pu-section__title'), 'the chevron before the title, always drawn');
  assert.ok(shadow?.querySelector('.pu-section__chevron'));
  assert.equal(glow?.textContent, 'Glow2', 'the name, then the count; no hint while open');
  assert.equal(shadow?.querySelector('.pu-section__hint')?.textContent, 'Off', 'folded, it says its values');
});

test('Section: a press folds; ⌥ with a press folds every section of the group; its actions do not fold it', () => {
  const m = sections();
  click(m.host.querySelector('#act')!);
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'true', 'an action is not the toggle');
  click(toggles()[0]!);
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'false');
  assert.ok(m.host.querySelector('.pu-section')?.hasAttribute('data-animate'), 'it moves after a press');
  click(toggles()[0]!, { altKey: true });
  assert.deepEqual(toggles().map((t) => t.getAttribute('aria-expanded')), ['true', 'true'], 'both open to match');
  click(toggles()[1]!, { altKey: true });
  assert.deepEqual(toggles().map((t) => t.getAttribute('aria-expanded')), ['false', 'false'], 'both folded');
});

test('Section: controlled and uncontrolled; onOpenChange; disabled does not fold', () => {
  const seen: boolean[] = [];
  const m = mount(h(Section, { title: 'Glow', open: true, onOpenChange: (o: boolean) => seen.push(o), children: 'x' }));
  click(toggles()[0]!);
  assert.deepEqual(seen, [false]);
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'true', 'controlled: the prop decides');
  m.unmount();
  const off = mount(h(Section, { title: 'Glow', disabled: true, children: 'x' }));
  click(toggles()[0]!);
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'true');
  assert.equal(toggles()[0]?.getAttribute('aria-disabled'), 'true');
  assert.ok(off.host.querySelector('.pu-section[data-disabled]'));
});

test('Section: storageKey: the first render uses defaultOpen; the remembered choice after mount, with no movement; a press remembers', () => {
  dom.localStorage.setItem(`${STORE_PREFIX}inspector.glow`, 'folded');
  const m = mount(h(Section, { title: 'Glow', storageKey: 'inspector.glow', children: 'x' }));
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'false', 'remembered, after the first paint');
  assert.equal(m.host.querySelector('.pu-section')?.hasAttribute('data-animate'), false, 'restored without movement');
  click(toggles()[0]!);
  assert.equal(dom.localStorage.getItem(`${STORE_PREFIX}inspector.glow`), 'open');
});

test('Section: a server renders defaultOpen, whatever was remembered', async () => {
  const { renderToString } = await import('react-dom/server');
  dom.localStorage.setItem(`${STORE_PREFIX}inspector.glow`, 'folded');
  const html = renderToString(h(Section, { title: 'Glow', storageKey: 'inspector.glow', children: 'x' }));
  assert.match(html, /aria-expanded="true"/);
  assert.doesNotMatch(html, /inert/);
});

test('Section: loading keeps the head with quiet rows; its menu by a right click on the head, ⇧ F10 and a hold', async () => {
  const m = mount(h(Section, { title: 'Glow', loading: true, menu: [{ id: 'reset', label: 'Reset the section' }], children: h('input', { id: 'glow' }) }));
  assert.ok(m.host.querySelector('.pu-section__rows .pu-skeleton-rows'));
  assert.ok(m.host.querySelector('#glow') === null);
  const event = rightClick(m.host.querySelector('.pu-section__head')!, 20, 20);
  assert.ok(event.defaultPrevented);
  assert.ok(menu());
  typeKey(menu()!, 'Escape');
  assert.ok(menu() === null);
  same(dom.document.activeElement, toggles()[0] ?? null, 'focus back on the toggle');
  typeKey(toggles()[0]!, 'F10', { shiftKey: true });
  assert.ok(menu());
  typeKey(menu()!, 'Escape');
  await act(async () => pointer(toggles()[0]!, 'pointerdown', 20, { pointerType: 'touch', pointerId: 5 }));
  await wait(480);
  await act(async () => pointer(toggles()[0]!, 'pointerup', 20, { pointerType: 'touch', pointerId: 5, buttons: 0 }));
  assert.ok(menu(), 'a hold on the head');
  assert.equal(toggles()[0]?.getAttribute('aria-expanded'), 'true', 'the hold did not fold it');
});

test('Section: render: open, folded with a hint, in compact, comfortable and touch', () => {
  for (const density of ['compact', 'comfortable', 'touch'] as const) {
    const m = mount(
      h('div', { 'data-density': density }, h(Section, { title: 'Glow', defaultOpen: false, hint: '0.64 s', children: 'x' }), h(Section, { title: 'Size', children: 'y' })),
    );
    const [folded, open] = Array.from(m.host.querySelectorAll('.pu-section'));
    assert.equal(folded?.getAttribute('data-open'), 'false', density);
    assert.equal(folded?.querySelector('.pu-section__hint')?.textContent, '0.64 s');
    assert.equal(open?.getAttribute('data-open'), 'true');
    assert.ok(open?.querySelector('.pu-section__hint') === null, 'no hint while open');
    m.unmount();
  }
});

test('the grounds that hold a long press select no text and show no callout under a finger: a panel’s sheet, a panel and a row at touch density', async () => {
  const { readFileSync } = await import('node:fs');
  const panelCss = readFileSync(new URL('../styles/components/panel.css', import.meta.url), 'utf8');
  const rowCss = readFileSync(new URL('../styles/components/value-row.css', import.meta.url), 'utf8');
  const holds = /-webkit-touch-callout: none;\s*user-select: none;\s*-webkit-user-select: none;/;
  const rule = (css: string, selector: string) => new RegExp(`${selector.replace(/[.[\]"()]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
  assert.match(rule(panelCss, '.pu-panel__sheet'), holds);
  assert.match(rule(panelCss, '[data-density="touch"] .pu-panel'), holds);
  assert.match(rule(panelCss, ':root:not([data-density]) .pu-panel'), holds);
  assert.match(rule(rowCss, '[data-density="touch"] .pu-value-row'), holds);
  assert.match(rule(rowCss, ':root:not([data-density]) .pu-value-row'), holds);
  // A value alone too (its root holds the long press), its number still text.
  const valueCss = readFileSync(new URL('../styles/components/value.css', import.meta.url), 'utf8');
  assert.match(rule(valueCss, '[data-density="touch"] .pu-value'), holds);
  assert.match(rule(valueCss, ':root:not([data-density]) .pu-value'), holds);
  assert.match(rule(valueCss, '.pu-value .pu-value__input'), /user-select: text;\s*-webkit-user-select: text;/);
  // What they hold stays text: a panel's body's words and every field.
  const text = /user-select: text;\s*-webkit-user-select: text;/;
  assert.match(panelCss, new RegExp(String.raw`\.pu-panel__sheet > :not\(\.pu-panel__head, \.pu-panel__actions\),\s*\[data-density="touch"\] \.pu-panel__body,\s*:is\(\.pu-panel, \.pu-panel__sheet\) :is\(input, textarea, \[contenteditable\]\) \{\s*user-select: text;\s*-webkit-user-select: text;`));
  assert.match(rule(panelCss, ':root:not([data-density]) .pu-panel__body'), text);
  assert.match(rule(rowCss, '.pu-value-row :is(input, textarea, [contenteditable])'), text);
});

test('Panel: drawn while the browser is telling sizes, it begins to watch nothing that can no longer be told: what has come waits for the next frame, what has gone is let go at once', async (t) => {
  const rows = [1, 3, 1, 2];
  const page = drawnAsTold((n) => h(Panel, { id: 'one', title: 'Light', children: Array.from({ length: rows[n]! }, (_, i) => h('p', { key: i }, `row ${i}`)) }));
  t.after(page.undo);
  const body = dom.document.querySelector<HTMLElement>('.pu-panel__body')!;
  Object.defineProperty(body, 'clientHeight', { configurable: true, value: 100 });
  Object.defineProperty(body, 'scrollHeight', { configurable: true, get: () => body.children.length * 60 });
  await page.frame();
  assert.equal(body.getAttribute('tabindex'), null);
  for (const [count, stop] of [[3, '0'], [1, null], [2, '0']] as const) {
    await page.drawn();
    assert.equal(body.children.length, count);
    await page.frame();
    assert.equal(body.getAttribute('tabindex'), stop, `${count} rows, read in the frame after`);
    assert.deepEqual(page.late, []);
  }
});
