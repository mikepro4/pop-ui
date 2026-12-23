// Before and after: the line moved by a mouse, a finger and the keys, where it stands said, both ways of reading, and the
// line that follows the pointer on a tile.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type JSX } from 'react';
import { renderToString } from 'react-dom/server';
import { BeforeAfter, type BeforeAfterProps } from './before-after.ts';
import { cleanup, leave, mountTree, placeAt, typeKey } from './render.test-helper.ts';

afterEach(cleanup);

/** One of 200 px, from 100 px of the window, and every share it told. */
function drawn(props: Partial<BeforeAfterProps> = {}, dir?: 'rtl') {
  const told: number[] = [];
  const draws = { before: 0, after: 0 };
  const Picture = ({ side }: { side: 'before' | 'after' }): JSX.Element => {
    draws[side] += 1;
    return h('i', { 'data-side': side });
  };
  const pictures = { before: h(Picture, { side: 'before' }), after: h(Picture, { side: 'after' }) };
  const of = (more: Partial<BeforeAfterProps> = {}): JSX.Element => h('div', dir ? { dir } : null, h(BeforeAfter, { ...pictures, label: 'Glow', onShare: (share) => void told.push(share), ...props, ...more }));
  const t = mountTree(of());
  const root = t.q('.pu-beforeafter');
  const slider = t.q('[role="slider"]');
  for (const el of [root, slider]) if (el) placeAt(el, { left: 100, top: 0, width: 200, height: 100 });
  return { ...t, of, told, draws, root, slider, at: () => Number(root.style.getPropertyValue('--pu-beforeafter-at')) };
}

/** A pointer's event at a place of the window, inside act, and the frame a drag's move waits for. */
async function send(target: Element | Window, type: string, x: number, more: Parameters<typeof pointer>[3] = {}): Promise<void> {
  await act(async () => {
    pointer(target, type, x, more);
    if (type === 'pointermove') await frame();
  });
}

test('two pictures, each named by its side, and a line between them that says how much is before', () => {
  const d = drawn();
  assert.equal(d.root.getAttribute('role'), 'group');
  assert.equal(d.root.getAttribute('aria-label'), 'Glow');
  assert.deepEqual(Array.from(d.host.querySelectorAll('.pu-beforeafter__side'), (side) => [side.getAttribute('aria-label'), side.querySelector('[data-side]')?.getAttribute('data-side')]), [['Before', 'before'], ['After', 'after']]);
  const said = (): (string | null)[] => ['aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext', 'tabindex'].map((name) => d.slider.getAttribute(name));
  assert.deepEqual(said(), ['Before and after', '0', '100', '50', '50% before', '0']);
  assert.equal(d.at(), 0.5);
  typeKey(d.slider, 'ArrowRight');
  assert.deepEqual(said().slice(3, 5), ['51', '51% before']);
  assert.deepEqual(d.draws, { before: 1, after: 1 }, 'neither picture is drawn again as it moves');
  assert.match(renderToString(h(BeforeAfter, { before: h('i'), after: h('b'), defaultShare: 0.25 })), /25% before/, 'and on a server');
});

test('taken near the line, it is held where it was taken; the share is told once a frame, and Esc puts it back', async () => {
  const d = drawn();
  await send(d.slider, 'pointerdown', 210);
  assert.deepEqual(d.told, [], 'taken 10 px beside it, it does not jump');
  await send(dom, 'pointermove', 230);
  await send(dom, 'pointermove', 250);
  assert.deepEqual(d.told, [0.6, 0.7]);
  assert.equal(d.at(), 0.7);
  await send(dom, 'pointermove', 900);
  assert.equal(d.at(), 1, 'no further than the end');
  await send(dom, 'pointermove', 250);
  await act(async () => void dom.dispatchEvent(new dom.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
  assert.equal(d.at(), 0.5, 'as it was');
  await send(dom, 'pointermove', 120);
  await send(dom, 'pointerup', 120);
  assert.equal(d.at(), 0.5, 'and it is let go of');
});

test('a mouse pressed anywhere else brings the line there, and drags it on from there', async () => {
  const d = drawn();
  await send(d.slider, 'pointerdown', 140);
  assert.deepEqual(d.told, [0.2], 'at the press');
  await send(dom, 'pointermove', 160);
  assert.deepEqual(d.told, [0.2, 0.3], 'under the pointer');
  await send(dom, 'pointerup', 160);
  assert.deepEqual(d.told, [0.2, 0.3]);
});

test('a finger’s tap brings it where the finger lifts; a swipe up or down that starts on it moves nothing', async () => {
  const d = drawn();
  const touch = { pointerType: 'touch' };
  await send(d.slider, 'pointerdown', 140, touch);
  assert.deepEqual(d.told, [], 'it may yet be a scroll');
  await send(dom, 'pointerup', 140, touch);
  assert.deepEqual(d.told, [0.2]);

  await send(d.slider, 'pointerdown', 260, touch);
  await send(dom, 'pointermove', 262, { ...touch, y: 40 });
  await send(dom, 'pointercancel', 262, { ...touch, y: 40 });
  assert.deepEqual(d.told, [0.2], 'the page’s scroll');

  await send(d.slider, 'pointerdown', 260, touch);
  await send(dom, 'pointermove', 250, touch);
  await send(dom, 'pointermove', 240, touch);
  assert.deepEqual(d.told, [0.2, 0.75, 0.7], 'dragged from there, it is under the finger');
  await send(dom, 'pointerup', 240, touch);
});

test('a finger’s tap on the line itself leaves it where it is', async () => {
  const d = drawn();
  await send(d.slider, 'pointerdown', 210, { pointerType: 'touch' });
  await send(dom, 'pointerup', 210, { pointerType: 'touch' });
  assert.deepEqual(d.told, []);
});

test('the arrows move it a hundredth, a tenth with ⇧; Page Up and Page Down a tenth; Home and End to its ends', () => {
  const d = drawn();
  const by = (key: string, more: Parameters<typeof typeKey>[2] = {}): number => {
    const event = typeKey(d.slider, key, more);
    assert.equal(event.defaultPrevented, true, `${key} scrolls nothing`);
    return d.at();
  };
  assert.deepEqual([by('ArrowRight'), by('ArrowUp'), by('ArrowLeft'), by('ArrowDown')], [0.51, 0.52, 0.51, 0.5]);
  assert.deepEqual([by('ArrowRight', { shiftKey: true }), by('ArrowDown', { shiftKey: true })], [0.6, 0.5]);
  assert.deepEqual([by('PageUp'), by('PageDown')], [0.6, 0.5]);
  assert.deepEqual([by('Home'), by('ArrowLeft'), by('End'), by('PageUp')], [0, 0, 1, 1]);
  assert.deepEqual(d.told.slice(-2), [0, 1], 'at an end a step more is nothing, and is not told');
  for (const [key, more] of [['ArrowRight', { metaKey: true }], ['ArrowLeft', { altKey: true }], ['a', {}], ['Enter', {}], [' ', {}]] as const) assert.equal(typeKey(d.slider, key, more).defaultPrevented, false, `${key} is someone else’s`);
  assert.equal(d.at(), 1);
});

test('read right to left, before is on the right, and a key moves the line the way it points', async () => {
  const d = drawn({}, 'rtl');
  await send(d.slider, 'pointerdown', 260);
  await send(dom, 'pointerup', 260);
  assert.equal(d.at(), 0.2);
  typeKey(d.slider, 'ArrowLeft');
  assert.equal(d.at(), 0.21);
  typeKey(d.slider, 'ArrowRight', { shiftKey: true });
  assert.equal(d.at(), 0.11);
});

test('told where it stands, it stands there: it moves when the application says so', async () => {
  const d = drawn({ share: 0.3 });
  assert.equal(d.at(), 0.3);
  typeKey(d.slider, 'ArrowRight');
  assert.deepEqual([d.told, d.at()], [[0.31], 0.3], 'asked, not done');
  d.render(d.of({ share: 0.31 }));
  assert.equal(d.at(), 0.31);
  d.render(d.of({ share: Number.NaN }));
  assert.equal(d.at(), 0.5, 'what is no share is the middle');
  d.render(d.of({ share: 7 }));
  assert.equal(d.at(), 1);

  // An application that applies it late is told each place once, and the last one wins.
  const told: number[] = [];
  const Late = (): JSX.Element => {
    const [share] = useState(0.5);
    return h(BeforeAfter, { before: null, after: null, share, onShare: (next) => void told.push(next) });
  };
  const late = mountTree(h(Late));
  const slider = late.q('[role="slider"]');
  placeAt(slider, { left: 0, top: 0, width: 100, height: 50 });
  placeAt(late.q('.pu-beforeafter'), { left: 0, top: 0, width: 100, height: 50 });
  await act(async () => {
    pointer(slider, 'pointerdown', 50);
    pointer(dom, 'pointermove', 60);
    await frame();
    pointer(dom, 'pointermove', 60.001);
    await frame();
    pointer(dom, 'pointermove', 50);
    await frame();
    pointer(dom, 'pointerup', 50);
  });
  assert.deepEqual(told, [0.6, 0.5]);
});

test('on a tile the thing stands as it is after, and the line is under a mouse while that is over it', async () => {
  let pressed = 0;
  const d = drawn({ follow: true });
  d.render(h('button', { onClick: () => void (pressed += 1) }, d.of()));
  const root = d.q('.pu-beforeafter');
  placeAt(root, { left: 100, top: 0, width: 200, height: 100 });
  const at = (): number => Number(root.style.getPropertyValue('--pu-beforeafter-at'));
  assert.equal(d.host.querySelector('[role="slider"], [tabindex], .pu-beforeafter__grip'), null, 'nothing to hold: the tile takes the keys and the press');
  assert.deepEqual([at(), root.hasAttribute('data-whole')], [0, true], 'the thing itself, and no line');
  assert.equal(root.querySelector('.pu-beforeafter__side')?.getAttribute('aria-hidden'), 'true', 'what it was is not read where it is not seen');

  await send(root, 'pointermove', 150, { buttons: 0 });
  assert.deepEqual([at(), root.hasAttribute('data-whole')], [0.25, false]);
  await send(root, 'pointermove', 280, { buttons: 0, pointerType: 'pen' });
  assert.equal(at(), 0.9);
  root.click();
  assert.equal(pressed, 1);
  leave(root);
  assert.deepEqual([at(), root.hasAttribute('data-whole')], [0, true], 'it goes back');

  await send(root, 'pointermove', 150, { pointerType: 'touch' });
  assert.equal(at(), 0, 'a finger that passes over it is a scroll, or its press');
  assert.deepEqual(d.told, [], 'and none of it is a choice');
});

test('a line that follows goes back to where it was told to rest, and stands still while the grid under it scrolls', async () => {
  const d = drawn({ follow: true, defaultShare: 0.5 });
  assert.deepEqual([d.at(), d.root.hasAttribute('data-whole')], [0.5, false]);
  d.host.setAttribute('data-scrolling', '');
  await send(d.root, 'pointermove', 150, { buttons: 0 });
  assert.equal(d.at(), 0.5);
  d.host.removeAttribute('data-scrolling');
  await send(d.root, 'pointermove', 150, { buttons: 0 });
  assert.equal(d.at(), 0.25);
  leave(d.root);
  assert.equal(d.at(), 0.5);

  const rtl = drawn({ follow: true }, 'rtl');
  await send(rtl.root, 'pointermove', 150, { buttons: 0 });
  assert.equal(rtl.at(), 0.75, 'read right to left too');
});
