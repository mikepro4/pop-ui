// Skeleton and Spinner: decoration a reader never hears, unless a spinner is given its label; the shapes and the rows of
// a part; every breath set to have begun with the page; the busy parts draw the same spinner and the same rows.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { Button } from './button.ts';
import { Panel } from './panel.ts';
import { Skeleton } from './skeleton.ts';
import { Spinner } from './spinner.ts';

afterEach(() => cleanup());
const doc = dom.document;

test('every skeleton is hidden from a reader, says its shape, and takes the sizes given', () => {
  mount(h('div', null, h(Skeleton, { width: '60%' }), h(Skeleton, { shape: 'control' }), h(Skeleton, { shape: 'block', ratio: '16 / 9', height: '40px' }), h(Skeleton, { shape: 'round', width: '32px', height: '20px' }), h(Skeleton, { lines: 3 }), h(Skeleton.Rows, { count: 2, row: 'value' })));
  const all = Array.from(doc.querySelectorAll<HTMLElement>('.pu-skeleton-shape, .pu-skeleton-rows'));
  assert.equal(all.length, 6);
  for (const s of all) assert.equal(s.getAttribute('aria-hidden'), 'true');
  assert.deepEqual(all.map((s) => s.getAttribute('data-shape')), ['line', 'control', 'block', 'round', 'line', null]);
  assert.equal(all[0]!.style.width, '60%');
  assert.equal(all[2]!.style.aspectRatio, '16 / 9');
  assert.deepEqual([all[3]!.style.width, all[3]!.style.height], ['32px', ''], 'a circle has one size');
  assert.equal(all[4]!.querySelectorAll('.pu-skeleton-line').length, 3);
});

test('Skeleton.Rows: as many rows as asked, each with what its part’s row has', () => {
  mount(h('div', null, (['value', 'layer', 'menu', 'line'] as const).map((row) => h(Skeleton.Rows, { key: row, count: 3, row }))));
  const parts = Array.from(doc.querySelectorAll('.pu-skeleton-rows')).map((r) => [r.getAttribute('data-row'), r.children.length, Array.from(r.firstElementChild!.children).map((c) => c.className)]);
  assert.deepEqual(parts, [
    ['value', 3, ['pu-skeleton-bar', 'pu-skeleton-well']],
    ['layer', 3, ['pu-skeleton-kind', 'pu-skeleton-bar']],
    ['menu', 3, ['pu-skeleton-bar']],
    ['line', 3, ['pu-skeleton-bar']],
  ]);
});

test('every breath has begun with the page, whenever its skeleton came, and again when its animation starts anew', () => {
  const proto = dom.HTMLElement.prototype as unknown as { getAnimations?: () => { startTime: number }[] };
  const breaths = new Map<unknown, { startTime: number }>();
  proto.getAnimations = function (this: HTMLElement) {
    // What a part stands in is asked for its own too, by what looks at the page's theme.
    if (!this.matches('[class*="pu-skeleton"]')) return [];
    if (!breaths.has(this)) breaths.set(this, { startTime: 1234 });
    return [breaths.get(this)!];
  };
  try {
    const m = mount(h(Skeleton));
    m.render(h('div', null, h(Skeleton), h(Skeleton.Rows, { count: 1, row: 'line' })));
    assert.ok(breaths.size >= 3 && [...breaths.values()].every((b) => b.startTime === 0));
    const el = doc.querySelector('.pu-skeleton-shape')!;
    breaths.set(el, { startTime: 99 });
    act(() => void el.dispatchEvent(new dom.Event('animationstart', { bubbles: true })));
    assert.equal(breaths.get(el)!.startTime, 0);
  } finally {
    delete proto.getAnimations;
  }
});

test('Spinner: decoration without a label; with one, a status that says it; its size is the icon’s', () => {
  mount(h('p', null, h(Spinner), h(Spinner, { size: 'lg', label: 'Loading the fonts' })));
  const [plain, said] = Array.from(doc.querySelectorAll('.pu-spinner'));
  assert.deepEqual([plain!.getAttribute('aria-hidden'), plain!.getAttribute('role'), plain!.getAttribute('data-size')], ['true', null, 'md']);
  assert.deepEqual([said!.getAttribute('aria-hidden'), said!.getAttribute('role'), said!.getAttribute('aria-label'), said!.textContent, said!.getAttribute('data-size')], [null, 'status', 'Loading the fonts', 'Loading the fonts', 'lg']);
});

test('a busy button draws the same spinner, a panel still loading the same rows', () => {
  mount(h('div', null, h(Button, { loading: true, children: 'Export' }), h(Panel, { id: 'p', title: 'Light', loading: true, children: 'x' })));
  assert.equal(doc.querySelector('.pu-button .pu-spinner')!.getAttribute('data-size'), 'sm');
  assert.equal(doc.querySelector('.pu-panel__body > .pu-skeleton-rows[data-row="value"]')!.children.length, 4);
});
