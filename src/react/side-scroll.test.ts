// A row that scrolls sideways: where it is at its end, and how a thing is brought in, by what the row itself says of its
// room: the fade at the end it scrolls toward, its own padding at its start, and the empty room it keeps after its last
// thing; and whose a wheel turned over it is.
import { dom } from './dom.test-helper.ts';
import { placeAt } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { markEnd, showWhole, wheelTurns } from './side-scroll.ts';

let undo = (): void => {};
afterEach(() => {
  undo();
  dom.document.body.replaceChildren();
  dom.document.documentElement.removeAttribute('data-os');
});

/** A row 200 px wide at 100, holding `whole` px, with these styles; and a thing of `width` px standing `at` px from its start. */
function row(whole: number, styles: Record<string, string>, thing = { at: 0, width: 60 }) {
  const box = dom.document.createElement('div');
  const item = dom.document.createElement('button');
  box.append(item);
  dom.document.body.append(box);
  const rtl = styles.direction === 'rtl';
  const { getComputedStyle } = dom;
  dom.getComputedStyle = (() => ({ ...styles, getPropertyValue: (name: string) => styles[name] ?? '' })) as unknown as typeof getComputedStyle;
  undo = () => void (dom.getComputedStyle = getComputedStyle);
  placeAt(box, { left: 100, top: 0, width: 200, height: 40 });
  Object.defineProperty(box, 'clientWidth', { value: 200 });
  Object.defineProperty(box, 'scrollWidth', { value: whole });
  item.getBoundingClientRect = () => {
    const left = rtl ? 300 - thing.at - thing.width - box.scrollLeft : 100 + thing.at - box.scrollLeft;
    return { left, right: left + thing.width, width: thing.width } as DOMRect;
  };
  return { box, item };
}
/** Whether the row says it is at its end, scrolled there. */
const ends = (box: HTMLElement, left: number): boolean => {
  box.scrollLeft = left;
  markEnd(box);
  return box.hasAttribute('data-end');
};

test('a row is at its end when nothing is left to scroll, or only the empty room it keeps there', () => {
  const plain = row(500, {}).box;
  assert.deepEqual([0, 298, 299, 300].map((left) => ends(plain, left)), [false, false, true, true]);
  undo();
  const roomy = row(500, { scrollPaddingInlineEnd: '16px' }).box;
  assert.deepEqual([282, 283, 300].map((left) => ends(roomy, left)), [false, true, true]);
  undo();
  assert.ok(ends(row(216, { scrollPaddingInlineEnd: '16px' }).box, 0), 'all that is left is that room');
  undo();
  assert.ok(ends(row(500, { direction: 'rtl' }).box, -300), 'right to left the row scrolls below zero');
});

test('a thing is brought in clear of the fade at the end and of the row’s own room at its start, and no further', () => {
  const styles = { '--fade': '24px', paddingInlineStart: '6px' };
  const brought = (at: number, from: number, more: Record<string, string> = {}, width = 60) => {
    undo();
    const { box, item } = row(500, { ...styles, ...more }, { at, width });
    box.scrollLeft = from;
    showWhole(box, item, '--fade');
    return box.scrollLeft;
  };
  assert.equal(brought(180, 0), 180 + 60 + 24 - 200, 'cut at the end');
  assert.equal(brought(6, 40), 0, 'the first, back at its own room');
  assert.equal(brought(80, 0), 0, 'in sight already');
  assert.equal(brought(100, 0, {}, 190), 94, 'wider than there is room for: from its start');
  assert.equal(brought(180, 0, { direction: 'rtl' }), -(180 + 60 + 24 - 200));
  assert.equal(brought(6, -40, { direction: 'rtl' }), 0);
  assert.equal(brought(0, 40, { paddingInlineStart: '' }), 0, 'a row with no room of its own');
  assert.equal(brought(90, 200, { scrollPaddingInlineStart: '16px' }), 74, 'in a row that fades at its start too, clear of that');
});

test('a wheel turned over the row is the row’s on Windows and Linux, and with ⇧ on any system; a pinch, or a turn with ⌘ held, never', () => {
  const { box } = row(500, {});
  const turns = (os: string, held: Partial<WheelEvent> = {}) => {
    dom.document.documentElement.setAttribute('data-os', os);
    return wheelTurns({ deltaY: 100, ...held } as WheelEvent, box);
  };
  assert.deepEqual(['windows', 'linux', 'mac', 'ios'].map((os) => turns(os)), ['within', 'within', false, false]);
  assert.equal(turns('mac', { shiftKey: true }), 'within');
  assert.deepEqual([turns('windows', { ctrlKey: true }), turns('mac', { metaKey: true, shiftKey: true })], [false, false]);
});
