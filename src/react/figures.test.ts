// Figures written as time goes by: only where they are others, in a box of their own; their room is theirs at rest and
// only grows as they move, so what stands beside them is laid out again when a figure is added and not at each frame.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { Figures, writeFigures } from './figures.ts';

afterEach(cleanup);

test('drawn with their text and its room, each digit of it a 0; a text that is the same is not written again', () => {
  const m = mount(h(Figures, { className: 'mine', text: '−12.50 px', 'data-pu-flag': '' }));
  const box = m.find('.mine')!;
  assert.deepEqual([box.textContent, box.getAttribute('data-room'), box.getAttribute('data-pu-flag')], ['−12.50 px', '−00.00 px', '']);
  const text = box.firstElementChild!.firstChild as Text;
  let written = 0;
  Object.defineProperty(text, 'nodeValue', { configurable: true, set: (to: string) => ((written += 1), void (text.data = to)) });
  writeFigures(box, '−12.50 px', false);
  writeFigures(box, '−13.50 px', false);
  writeFigures(box, '−13.50 px', true);
  assert.deepEqual([written, box.textContent], [1, '−13.50 px']);
});

test('as they move the room only grows, by a figure or a sign that has none in it; at rest it is their own', () => {
  const m = mount(h(Figures, { className: 'mine' }));
  const box = m.find('.mine')!;
  const room = (text: string, still = false): string | null => (writeFigures(box, text, still), box.getAttribute('data-room'));
  assert.equal(room('9.5', true), '0.0');
  assert.deepEqual([room('9.52'), room('9.6'), room('9'), room('10.04')], ['0.00', '0.00', '0.00', '00.00']);
  assert.equal(room('−0.5'), '−0.0', 'a sign it had no room for');
  assert.equal(room('9.9', true), '0.0');
  assert.equal(box.textContent, '9.9');
});
