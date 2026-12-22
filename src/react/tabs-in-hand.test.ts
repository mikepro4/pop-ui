// A list's controls out of the tab order but those of the item in hand: each control's own tabindex kept, one its part
// writes meanwhile read again (also in the very change that brings its item into hand), and every one given back at the
// end.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { tabsOnlyIn } from './tabs-in-hand.ts';

let list: HTMLElement;
let hand = 'a';
const make = (html: string) => {
  list = dom.document.createElement('div');
  list.innerHTML = html;
  dom.document.body.append(list);
  return tabsOnlyIn(list, '.part', (el) => el.closest('.part')!.id === hand);
};
const stops = () => [...list.querySelectorAll('button')].map((b) => b.getAttribute('tabindex'));
const heard = () => new Promise((done) => setTimeout(done, 0));
afterEach(() => list.remove());

const THREE = '<div class="part" id="a"><button></button></div><div class="part" id="b"><button tabindex="3"></button><button></button></div><div class="part" id="c"><button tabindex="-1"></button></div>';

test('each is given back what it had, as its item comes into hand and at the end', () => {
  hand = 'a';
  const tabs = make(THREE);
  assert.deepEqual(stops(), [null, '-1', '-1', '-1']);
  hand = 'b';
  tabs.again();
  assert.deepEqual(stops(), ['-1', '3', null, '-1']);
  hand = 'a';
  tabs.again();
  tabs.stop();
  assert.deepEqual(stops(), [null, '3', null, '-1']);
});

test('a −1 its own part writes while it is out of the order is what it is given back', async () => {
  hand = 'a';
  const tabs = make(THREE);
  const [, first, second] = [...list.querySelectorAll('button')];
  first!.setAttribute('tabindex', '-1');
  await heard();
  hand = 'b';
  tabs.again();
  assert.deepEqual(stops(), ['-1', '-1', null, '-1']);
  hand = 'a';
  tabs.again();
  // Written and not heard yet as the list goes away.
  second!.setAttribute('tabindex', '-1');
  tabs.stop();
  assert.deepEqual(stops(), [null, '-1', '-1', '-1']);
});

test('written in the very change that brings its item into hand, it stands as written', async () => {
  hand = 'a';
  const tabs = make(THREE);
  const first = list.querySelectorAll('button')[1]!;
  first.setAttribute('tabindex', '-1');
  await heard();
  first.setAttribute('tabindex', '0');
  hand = 'b';
  tabs.again();
  await heard();
  assert.deepEqual(stops(), ['-1', '0', null, '-1']);
  tabs.stop();
});
