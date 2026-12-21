// EaseGlyph, rendered by React 19 over a small DOM: its name or none, its kind, the path from the model, the dot run
// by one animation that stopping cancels (and none under reduced motion), and a drag drawn into it by ref then put
// right by the next render.
import { dom } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { EaseGlyph, paintGlyph } from './ease-glyph.ts';
import { mountTree } from './render.test-helper.ts';

type Anim = { cancelled: boolean };
function watchAnimations(): { started: Anim[]; stop(): void } {
  const started: Anim[] = [];
  const proto = dom.HTMLElement.prototype as unknown as { animate?: unknown };
  const had = proto.animate;
  proto.animate = function () {
    const a: Anim = { cancelled: false };
    started.push(a);
    return { cancel: () => void (a.cancelled = true) };
  };
  return { started, stop: () => void (proto.animate = had) };
}

test('hidden from assistive technology by default; role img with a label; its kind on the root', () => {
  const t = mountTree(h('div', null, h(EaseGlyph, { ease: 'spring(0.6, 0.3)' }), h(EaseGlyph, { ease: 'out', label: 'Out' })));
  const [plain, named] = t.host.querySelectorAll('.pu-easeglyph');
  assert.equal(plain!.getAttribute('aria-hidden'), 'true');
  assert.equal(plain!.getAttribute('data-kind'), 'spring');
  assert.equal(named!.getAttribute('role'), 'img');
  assert.equal(named!.getAttribute('aria-label'), 'Out');
  assert.equal(named!.getAttribute('data-kind'), 'curve');
  assert.match(t.q('.pu-easeglyph__curve').getAttribute('d') ?? '', /^M3 /);
  assert.equal(t.host.querySelectorAll('.pu-easeglyph__end').length, 4);
  t.unmount();
});

test('run starts one animation and stopping it cancels it; under reduced motion none starts', () => {
  const anims = watchAnimations();
  const t = mountTree(h(EaseGlyph, { ease: 'out', run: true }));
  assert.equal(anims.started.length, 1);
  assert.ok(t.q('.pu-easeglyph').hasAttribute('data-run'));
  t.render(h(EaseGlyph, { ease: 'out', run: false }));
  assert.equal(anims.started[0]!.cancelled, true);
  assert.ok(t.host.querySelector('.pu-easeglyph__dot') === null);
  t.unmount();
  const had = dom.matchMedia;
  (dom as unknown as { matchMedia: unknown }).matchMedia = (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} });
  const still = mountTree(h(EaseGlyph, { ease: 'out', run: true }));
  assert.equal(anims.started.length, 1, 'no animation under reduced motion');
  still.unmount();
  (dom as unknown as { matchMedia: unknown }).matchMedia = had;
  anims.stop();
});

test('a drag drawn into it by ref, and the props drawn again by the next render', () => {
  const t = mountTree(h(EaseGlyph, { ease: 'linear' }));
  const path = t.q('.pu-easeglyph__curve');
  const straight = path.getAttribute('d');
  paintGlyph(t.q('.pu-easeglyph'), 'hold');
  assert.notEqual(path.getAttribute('d'), straight);
  t.render(h(EaseGlyph, { ease: 'linear' }));
  assert.equal(path.getAttribute('d'), straight);
  t.unmount();
});
