import { dom } from './dom.test-helper.ts';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { glide, seenIn } from './chat-glide.ts';
import { durationOf } from './leaving.ts';
import { placeAt } from './render.test-helper.ts';

/** A root at a place in the page, drawn at `scale`, and the frame in it, at rest in it. */
function stand({ scale = 1, move = '360ms' }: { scale?: number; move?: string } = {}) {
  const root = dom.document.createElement('div');
  const frame = dom.document.createElement('div');
  root.append(frame);
  dom.document.body.append(root);
  root.style.setProperty('--pu-chat-move', move);
  const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    ({ left, top, x: left, y: top, width, height, right: left + width, bottom: top + height, toJSON() {} }) as DOMRect;
  /** At `x`, `y` in the page and `w` by `h` of its own pixels. */
  const put = (el: HTMLElement, x: number, y: number, w: number, h: number): void => {
    placeAt(el, { left: x, top: y, width: w, height: h });
    el.getBoundingClientRect = () => rect(x, y, w * scale, h * scale);
  };
  put(root, 500, 100, 400, 600);
  put(frame, 500, 100, 400, 600);
  const runs: { frames: Keyframe[]; options: KeyframeAnimationOptions; cancelled: boolean; onfinish: (() => void) | null }[] = [];
  frame.animate = ((frames: Keyframe[], options: KeyframeAnimationOptions) => {
    const run = { frames, options, cancelled: false, onfinish: null as (() => void) | null, cancel: () => void (run.cancelled = true) };
    runs.push(run);
    return run;
  }) as unknown as typeof frame.animate;
  return { root, frame, rect, put, runs };
}
afterEach(() => {
  dom.document.body.replaceChildren();
});

describe('how a chat’s window goes from one place to another', () => {
  it('sets off from where it was seen and comes to rest in its root, in one movement of place and size', () => {
    const { root, frame, rect, runs } = stand();
    const going = glide(root, frame, rect(100, 50, 300, 500), () => undefined)!;
    assert.deepEqual(runs[0]!.frames, [
      { left: '-400px', top: '-50px', width: '300px', height: '500px' },
      { left: '0px', top: '0px', width: '400px', height: '600px' },
    ]);
    assert.equal(runs[0]!.options.duration, 360);
    assert.equal(going.sized, true);
    assert.equal(root.dataset['moving'], 'size');
  });

  it('says that it only moves when its size stays', () => {
    const { root, frame, rect } = stand();
    assert.equal(glide(root, frame, rect(100, 50, 400, 600), () => undefined)!.sized, false);
    assert.equal(root.dataset['moving'], 'place');
  });

  it('is counted in the root’s own pixels, at whatever scale it is drawn', () => {
    const { root, frame, rect, runs } = stand({ scale: 0.5 });
    glide(root, frame, rect(300, 50, 150, 250), () => undefined);
    assert.deepEqual(runs[0]!.frames[0], { left: '-400px', top: '-100px', width: '300px', height: '500px' });
    assert.deepEqual(seenIn(root, rect(300, 50, 150, 250)), { x: -400, y: -100, w: 300, h: 500 });
    root.getBoundingClientRect = () => rect(0, 0, 0, 0);
    assert.deepEqual(seenIn(root, rect(10, 20, 30, 40)), { x: 10, y: 20, w: 30, h: 40 }, 'one that is not shown has no scale');
  });

  it('holds the root as tall as it is while the frame is out of it, and gives its own height back', () => {
    const { root, frame, rect, runs } = stand();
    let ended = 0;
    root.style.height = 'auto';
    glide(root, frame, rect(100, 50, 300, 500), () => void (ended += 1));
    assert.equal(root.style.height, '600px');
    runs[0]!.onfinish!();
    assert.equal(root.style.height, 'auto');
    assert.equal(root.hasAttribute('data-moving'), false);
    assert.deepEqual([ended, runs[0]!.cancelled], [1, true]);
  });

  it('is stopped once, where it was going, and tells nobody', () => {
    const { root, frame, rect, runs } = stand();
    let ended = 0;
    const going = glide(root, frame, rect(100, 50, 300, 500), () => void (ended += 1))!;
    going.stop();
    assert.deepEqual([runs[0]!.cancelled, runs[0]!.onfinish, root.hasAttribute('data-moving'), root.style.height], [true, null, false, '']);
    root.style.height = '70px';
    root.dataset['moving'] = 'place';
    going.stop();
    assert.deepEqual([root.style.height, root.dataset['moving'], ended], ['70px', 'place', 0], 'what came after it is left alone');
  });

  it('is nothing where there is nothing to see: it is there, less motion was asked for, or the page cannot', () => {
    const { root, frame, rect, runs } = stand();
    assert.equal(glide(root, frame, rect(500, 100, 400, 600), () => undefined), null);
    assert.equal(glide(root, frame, rect(500.3, 99.8, 400.2, 600.4), () => undefined), null, 'half a pixel is no way to go');
    assert.notEqual(glide(root, frame, rect(500.6, 100, 400, 600), () => undefined), null);
    const less = stand({ move: '0ms' });
    assert.equal(glide(less.root, less.frame, rect(100, 50, 300, 500), () => undefined), null);
    const unset = stand({ move: '' });
    assert.equal(glide(unset.root, unset.frame, rect(100, 50, 300, 500), () => undefined), null);
    Object.defineProperty(frame, 'animate', { value: undefined });
    assert.equal(glide(root, frame, rect(100, 50, 300, 500), () => undefined), null);
    assert.equal(runs.length, 1);
  });

  it('reads a length of time in seconds and in thousandths of one', () => {
    for (const [said, ms] of [['360ms', 360], ['0.36s', 360], ['.36s', 360], ['1s', 1000], ['0ms', 0], ['0s', 0], ['', 0], ['none', 0]] as const) {
      assert.equal(durationOf(stand({ move: said }).root, '--pu-chat-move'), ms, said);
    }
  });
});
