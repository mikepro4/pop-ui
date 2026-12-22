// The ring of a known share: whole at every share, what it says for itself and when it says nothing.
import { mountTree, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { ProgressRing } from './progress-ring.ts';

afterEach(cleanup);

test('one element at every share, the share its only change: at nothing, at a half and whole', () => {
  const stage = mountTree(h(ProgressRing, { value: 0 }));
  const ring = stage.q('.pu-ring');
  const share = (): string => ring.style.getPropertyValue('--pu-ready-share');
  assert.equal(share(), '0');
  const markup = stage.host.innerHTML;
  for (const [value, drawn] of [[0.5, '0.5'], [1, '1'], [-2, '0'], [7, '1'], [Number.NaN, '0'], [Infinity, '0']] as const) {
    stage.render(h(ProgressRing, { value }));
    assert.equal(share(), drawn, String(value));
    assert.equal(stage.host.innerHTML.replace(/--pu-ready-share: [\d.]+/, '--pu-ready-share: 0'), markup, 'nothing else of it changes');
  }
  assert.ok(stage.q('.pu-ring') === ring);
  assert.equal(ring.childElementCount, 0);
});

test('its size is the icon’s: md unless said', () => {
  const stage = mountTree(h(ProgressRing, { value: 0.2 }));
  assert.equal(stage.q('.pu-ring').dataset.size, 'md');
  stage.render(h(ProgressRing, { value: 0.2, size: 'lg' }));
  assert.equal(stage.q('.pu-ring').dataset.size, 'lg');
});

test('beside words it is decoration; with a label it is a progress a reader hears, whole only once it is', () => {
  const stage = mountTree(h(ProgressRing, { value: 0.55 }));
  const ring = stage.q('.pu-ring');
  assert.deepEqual([ring.getAttribute('aria-hidden'), ring.getAttribute('role'), ring.getAttribute('aria-valuenow')], ['true', null, null]);
  const said = (value: number): (string | null)[] => {
    stage.render(h(ProgressRing, { value, label: 'Export' }));
    return ['role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-hidden'].map((name) => stage.q('.pu-ring').getAttribute(name));
  };
  assert.deepEqual(said(0.55), ['progressbar', 'Export', '0', '100', '55', null]);
  assert.equal(said(0.999)[4], '99');
  assert.equal(said(1)[4], '100');
});

test('on a server it is drawn at its share', () => {
  assert.match(renderToString(h(ProgressRing, { value: 0.25, label: 'Export' })), /--pu-ready-share:0\.25/);
});
