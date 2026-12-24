import { dom } from './dom.test-helper.ts';
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createChatWindow, type ChatWindow, type Grip, type WindowAsk } from './chat-window.ts';
import { standIn, type ChatStand } from './chat.test-helper.ts';
import type { DragAt } from './use-pointer-drag.ts';

type Told = [string, unknown][];

/** A window with no React round it: `ask` is what it is asked to be, `again()` says that has changed. */
function open(asked: Partial<WindowAsk> = {}, stand: ChatStand = standIn()) {
  const told: Told = [];
  const ask: WindowAsk = {
    housing: 'floating',
    large: false,
    round: false,
    from: 'floating',
    place: undefined,
    bounds: undefined,
    top: undefined,
    dock: undefined,
    dockWidth: undefined,
    size: (w, h) => (h === undefined ? `${w} px` : `${w} × ${h}`),
    onPlaceInput: (place) => void told.push(['input', place]),
    onPlace: (place) => void told.push(['place', place]),
    onDockInput: (w) => void told.push(['dock input', w]),
    onDockWidth: (w) => void told.push(['dock', w]),
    ...asked,
  };
  const make = (name: string, into: HTMLElement): HTMLElement => {
    const el = dom.document.createElement('div');
    el.className = name;
    into.append(el);
    return el;
  };
  const root = make('pu-chat', stand.holder);
  const frame = make('pu-chat__frame', root);
  const body = make('pu-chat__body', frame);
  const room = make('pu-chat__room', body);
  const foot = make('pu-chat__foot', frame);
  const window = createChatWindow(() => ask);
  const draw = (): void => {
    root.dataset.housing = ask.housing;
    root.dataset['fold'] = ask.housing === 'folded' ? (ask.round ? 'button' : 'field') : '';
    if (ask.dock?.side === 'start') root.dataset['side'] = 'start';
  };
  draw();
  const detach = window.attach({ root, frame, body, room, foot });
  window.settle();
  const again = (next: Partial<WindowAsk>): void => {
    window.look();
    Object.assign(ask, next);
    draw();
    window.settle();
  };
  live.push(() => {
    detach();
    stand.undo();
  });
  return { window, stand, ask, again, detach, root, frame, body, room, foot, told, seen: () => stand.seen(), style: (name: string) => root.style.getPropertyValue(`--pu-chat-${name}`) };
}
const live: (() => void)[] = [];
afterEach(() => {
  for (const undo of live.splice(0)) undo();
});

const at = (dx: number, dy = 0, x = dx, y = dy): DragAt => ({ x, y, dx, dy }) as DragAt;
/** A drag of so many steps, let go at its end unless `held`. */
function drag(window: ChatWindow, grip: Grip, dx: number, dy: number, { steps = 4, held = false, tag }: { steps?: number; held?: boolean; tag?: HTMLElement } = {}): void {
  assert.equal(window.take(grip, at(0), tag), true, 'taken hold of');
  for (let i = 1; i <= steps; i += 1) window.move(at((dx * i) / steps, (dy * i) / steps));
  if (!held) window.drop();
}
const PLACE = { x: 300, y: 100, w: 400, h: 500 };

it('its room gone in the middle of a drag, there is nothing in the hand any more, and it stands where it is told once there is room', () => {
  const { window, stand, again, told, seen } = open({ place: PLACE });
  drag(window, 'move', 40, 20, { held: true });
  stand.size(0, 0);
  again({ place: { ...PLACE, x: 320 } });
  stand.size(1200, 800);
  assert.equal(seen().x, 320);
  assert.deepEqual(told.filter(([what]) => what === 'place'), []);
});

describe('where a chat’s window stands', () => {
  it('opens in the corner at the end of the foot, and is written from there', () => {
    const { seen, style, told } = open();
    assert.deepEqual(seen(), { x: 812, y: 232, w: 380, h: 560 });
    assert.equal(style('inset'), 'auto 8px 8px auto');
    assert.deepEqual(told, []);
  });

  it('stands where it is given, and is written from the sides it is nearest to', () => {
    const { seen, style } = open({ place: { x: 40, y: 200, w: 400, h: 500 } });
    assert.deepEqual(seen(), { x: 40, y: 200, w: 400, h: 500 });
    assert.equal(style('inset'), 'auto auto 100px 40px');
  });

  it('is whole in a page smaller than the one its place was kept on, and as it was in one as large', () => {
    const kept = { x: 1300, y: 300, w: 640, h: 900 };
    const { stand, seen, told, ask } = open({ place: kept, onPlace: undefined });
    assert.deepEqual(seen(), { x: 552, y: 112, w: 640, h: 680 });
    stand.size(500, 460);
    assert.deepEqual(seen(), { x: 8, y: 52, w: 484, h: 400 });
    assert.deepEqual(told, []);
    assert.equal(ask.place, kept);
  });

  it('stays at the side it is nearest to as the page grows, and is what it was after a page too small for it', () => {
    const { stand, seen, told } = open({ place: { x: 700, y: 60, w: 460, h: 600 } });
    stand.size(1500, 900);
    assert.deepEqual(seen(), { x: 1000, y: 60, w: 460, h: 600 });
    stand.size(400, 500);
    assert.deepEqual(seen(), { x: 8, y: 60, w: 384, h: 425 });
    stand.size(1200, 800);
    assert.deepEqual(seen(), { x: 700, y: 60, w: 460, h: 600 });
    assert.deepEqual(told, []);
  });

  it('takes a place that is given anew, and not the same one again', () => {
    const { again, seen, window } = open({ place: PLACE });
    drag(window, 'move', 100, 50);
    assert.deepEqual(seen(), { x: 400, y: 150, w: 400, h: 500 });
    again({ place: { ...PLACE } });
    assert.deepEqual(seen(), { x: 400, y: 150, w: 400, h: 500 }, 'as the person left it');
    again({ place: { x: 20, y: 30, w: 400, h: 500 } });
    assert.deepEqual([seen(), again({ large: false })][0], { x: 400, y: 150, w: 400, h: 500 }, 'it sets off from where it was');
  });

  it('keeps what is asked free at the top, and the bounds it is given', () => {
    const { seen, window, stand } = open({ top: 60, bounds: { minW: 200, maxW: 420, maxH: 480 } });
    assert.deepEqual(seen(), { x: 812, y: 312, w: 380, h: 480 });
    stand.glide()?.finish();
    drag(window, 'move', 0, -600);
    stand.glide()?.finish();
    assert.equal(seen().y, 60);
    drag(window, 'w', -500, 0);
    assert.equal(seen().w, 420);
  });

  it('is in the middle and as tall as there is room when it is large, and cannot be dragged there', () => {
    const { again, seen, stand, window } = open({ place: PLACE });
    again({ large: true });
    stand.glide()!.finish();
    assert.deepEqual(seen(), { x: 120, y: 8, w: 960, h: 784 });
    assert.equal(window.take('move', at(0)), false);
    assert.equal(window.take('e', at(0)), false);
    again({ large: false });
    stand.glide()!.finish();
    assert.deepEqual(seen(), PLACE);
  });

  it('folds in the corner it is nearest to, as far from its sides as it was', () => {
    const { again, root, style } = open({ place: { x: 40, y: 200, w: 400, h: 560 } });
    again({ housing: 'folded' });
    assert.equal(style('inset'), 'auto auto 40px 40px');
    assert.equal(style('w'), '340px');
    assert.equal(root.dataset['corner'], 'bottom left');
  });

  it('folds from a column in the corner at the end of the foot, a little further in', () => {
    const { root, style } = open({ housing: 'folded', from: 'docked' });
    assert.equal(style('inset'), 'auto 16px 16px auto');
    assert.equal(root.dataset['corner'], 'bottom right');
    const start = open({ housing: 'folded', from: 'docked', dock: { side: 'start' } });
    assert.equal(start.style('inset'), 'auto auto 16px 16px');
  });

  it('folds to a button at the end of the foot, wherever it was, and opens where it was', () => {
    for (const [asked, inset] of [[{}, 'auto 16px 16px auto'], [{ dock: { side: 'start' } }, 'auto auto 16px 16px']] as const) {
      const { again, seen, stand, style, root } = open({ place: { x: 40, y: 60, w: 400, h: 500 }, round: true, ...asked });
      again({ housing: 'folded' });
      stand.glide()!.finish();
      assert.deepEqual([style('inset'), style('w')], [inset, '400px'], 'its own size is the button’s, not written on it');
      assert.deepEqual([seen().w, seen().h, seen().y], [40, 40, 744]);
      // The page round it changes.
      stand.size(1000, 700);
      assert.deepEqual([style('inset'), seen().y], [inset, 644]);
      again({ housing: 'floating' });
      stand.glide()!.finish();
      assert.deepEqual(seen(), { x: 40, y: 60, w: 400, h: 500 });
      assert.equal(root.hasAttribute('data-moving'), false);
      for (const undo of live.splice(0)) undo();
    }
  });

  it('writes nothing while what it stands in has no size, and stands in it as soon as it is shown', () => {
    const stand = standIn({ w: 0, h: 0 });
    const { root, seen } = open({ place: PLACE }, stand);
    assert.equal(root.getAttribute('style'), null);
    stand.size(1200, 800);
    assert.deepEqual(seen(), PLACE);
    assert.equal(stand.glides(), 0);
  });

  it('is written from the left where the page reads from the right', () => {
    const stand = standIn();
    stand.holder.dir = 'rtl';
    const { window, seen, stand: page } = open({}, stand);
    assert.deepEqual(seen(), { x: 8, y: 232, w: 380, h: 560 });
    assert.equal(window.mirrored(), true);
    assert.equal(window.cornered(), 'bottom-end');
    window.corner('top-start');
    page.glide()!.finish();
    assert.deepEqual(seen(), { x: 812, y: 8, w: 380, h: 560 });
  });
});

describe('a window moved and sized by hand', () => {
  it('goes with the pointer, tells each step of the way if it is asked to, and its place once, as it is let go', () => {
    const { window, seen, told, root, stand } = open({ place: PLACE });
    drag(window, 'move', 100, 60, { held: true });
    assert.deepEqual(seen(), { x: 400, y: 160, w: 400, h: 500 });
    assert.equal(root.style.getPropertyValue('--pu-chat-inset'), '160px auto auto 400px', 'from the top left while it is in the hand');
    assert.deepEqual(told, [25, 50, 75, 100].map((dx) => ['input', { x: 300 + dx, y: 100 + dx * 0.6, w: 400, h: 500 }]));
    window.drop();
    assert.deepEqual(told.slice(4), [['place', { x: 400, y: 160, w: 400, h: 500 }]]);
    assert.equal(stand.glides(), 0, 'let go where it is, it goes nowhere');
    assert.equal(root.style.getPropertyValue('--pu-chat-inset'), 'auto 400px 140px auto', 'and from the sides it is nearest to at rest');
  });

  it('tells nothing of a drag that ends where it began', () => {
    const { window, told } = open({ place: PLACE });
    window.take('move', at(0));
    window.move(at(30));
    window.move(at(0));
    window.drop();
    assert.deepEqual(told.filter(([name]) => name === 'place'), []);
  });

  it('tells nothing more while the page’s edge holds it, and says its size from the first moment an edge of it is pulled', () => {
    const { window, told } = open({ place: PLACE });
    window.take('move', at(0));
    for (const dx of [-400, -420, -460]) window.move(at(dx));
    assert.deepEqual(told, [['input', { ...PLACE, x: 8 }]]);
    window.back();
    const tag = dom.document.createElement('span');
    window.take('e', at(0), tag);
    window.move(at(0));
    assert.equal(tag.textContent, '400 × 500');
  });

  it('goes into a corner it is let go near to, and is told of there and not where it was let go', () => {
    const { window, seen, told, stand } = open({ place: PLACE });
    drag(window, 'move', 470, 170, { held: true });
    assert.deepEqual(seen(), { x: 770, y: 270, w: 400, h: 500 });
    window.drop();
    assert.deepEqual(seen(), { x: 770, y: 270, w: 400, h: 500 }, 'it sets off from where it was let go');
    assert.deepEqual(told.at(-1), ['place', { x: 792, y: 292, w: 400, h: 500 }]);
    stand.glide()!.finish();
    assert.deepEqual(seen(), { x: 792, y: 292, w: 400, h: 500 });
    assert.equal(window.cornered(), 'bottom-end');
  });

  it('is not put into a corner by being made larger or smaller', () => {
    const { window, seen, told } = open({ place: { x: 40, y: 40, w: 400, h: 500 } });
    drag(window, 'se', 30, 30);
    assert.deepEqual(seen(), { x: 40, y: 40, w: 430, h: 530 });
    assert.deepEqual(told.at(-1), ['place', { x: 40, y: 40, w: 430, h: 530 }]);
  });

  it('is sized by each edge and corner, the opposite one staying where it is, within its bounds and the page', () => {
    const right = PLACE.x + PLACE.w;
    const foot = PLACE.y + PLACE.h;
    for (const grip of ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'] as const) {
      for (const [dx, dy] of [[40, 30], [-40, -30], [2000, 2000], [-2000, -2000]] as const) {
        const { window, seen, told } = open({ place: PLACE });
        drag(window, grip, dx, dy);
        const now = seen();
        const say = `${grip} by ${dx}, ${dy}: ${JSON.stringify(now)}`;
        if (!grip.includes('w')) assert.equal(now.x, PLACE.x, say);
        if (grip.includes('w')) assert.equal(now.x + now.w, right, say);
        if (!grip.startsWith('n')) assert.equal(now.y, PLACE.y, say);
        if (grip.startsWith('n')) assert.equal(now.y + now.h, foot, say);
        if (!/[ew]/.test(grip)) assert.equal(now.w, PLACE.w, say);
        if (!/[ns]/.test(grip)) assert.equal(now.h, PLACE.h, say);
        assert.ok(now.w >= 320 && now.w <= 640 && now.h >= 400 && now.h <= 680, say);
        assert.ok(now.x >= 8 && now.y >= 8 && now.x + now.w <= 1192 && now.y + now.h <= 792, say);
        assert.equal(told.filter(([name]) => name === 'place').length, 1, say);
        for (const undo of live.splice(0)) undo();
      }
    }
  });

  it('is back where it was when the drag is given up, and the application is told of that as of a step', () => {
    const { window, seen, told, stand, root } = open({ place: PLACE });
    drag(window, 'nw', -60, -60, { held: true });
    window.back();
    assert.deepEqual(seen(), { x: 240, y: 40, w: 460, h: 560 }, 'it sets off from where it was');
    stand.glide()!.finish();
    assert.deepEqual(seen(), PLACE);
    assert.deepEqual(told.at(-1), ['input', PLACE]);
    assert.deepEqual(told.filter(([name]) => name === 'place'), []);
    assert.equal(root.hasAttribute('data-dragging'), false);
  });

  it('is marked while it is in the hand, on itself and on the page, and not after', () => {
    const page = dom.document.documentElement;
    const gestures = { move: 'carry', n: 'resize-ns', s: 'resize-ns', e: 'resize-ew', w: 'resize-ew', ne: 'resize-nesw', sw: 'resize-nesw', nw: 'resize-nwse', se: 'resize-nwse' } as const;
    for (const [grip, gesture] of Object.entries(gestures)) {
      const { window, root } = open({ place: PLACE });
      window.take(grip as Grip, at(0));
      assert.deepEqual([root.dataset['dragging'], page.getAttribute('data-pu-gesture')], [grip, gesture]);
      window.drop();
      assert.deepEqual([root.dataset['dragging'], page.getAttribute('data-pu-gesture')], [undefined, null]);
      for (const undo of live.splice(0)) undo();
    }
  });

  it('leaves alone a mark that another gesture has put on the page', () => {
    const page = dom.document.documentElement;
    const { window } = open({ place: PLACE });
    page.setAttribute('data-pu-gesture', 'pan');
    window.take('move', at(0));
    assert.equal(page.getAttribute('data-pu-gesture'), 'pan');
    window.drop();
    assert.equal(page.getAttribute('data-pu-gesture'), 'pan');
    page.removeAttribute('data-pu-gesture');
  });

  it('has its size said beside the edge that is pulled, at the pointer, and nothing said once it is let go', () => {
    const { window } = open({ place: PLACE });
    const tag = dom.document.createElement('span');
    window.take('e', at(0, 0, 3, 200), tag);
    window.move(at(40, 5, 43, 205));
    assert.equal(tag.textContent, '440 × 500');
    assert.equal(tag.style.top, '205px');
    window.move(at(-20, 9, -17, 209));
    assert.equal(tag.textContent, '380 × 500');
    window.drop();
    assert.equal(tag.textContent, '');
    const foot = dom.document.createElement('span');
    window.take('s', at(0, 0, 120, 3), foot);
    window.move(at(0, 0, 124, 3));
    assert.equal(foot.textContent, '380 × 500', 'before it has changed, too');
    assert.equal(foot.style.left, '124px');
    window.back();
    assert.equal(foot.textContent, '');
  });

  it('stays inside what it stands in as that changes under the drag, which goes on from there', () => {
    const { window, seen, stand, told } = open({ place: PLACE });
    drag(window, 'move', 400, 100, { held: true });
    assert.deepEqual(seen(), { x: 700, y: 200, w: 400, h: 500 });
    stand.size(900, 700);
    assert.deepEqual(seen(), { x: 492, y: 192, w: 400, h: 500 });
    window.move(at(300, 100));
    assert.deepEqual(seen(), { x: 492, y: 192, w: 400, h: 500 });
    window.move(at(100, 0));
    assert.deepEqual(seen(), { x: 400, y: 100, w: 400, h: 500 });
    window.drop();
    assert.equal(told.filter(([name]) => name === 'place').length, 1);
    // At the right it stays at the right, and the drag goes on from where it is then.
    for (const undo of live.splice(0)) undo();
    const far = open({ place: { x: 700, y: 100, w: 460, h: 500 } });
    drag(far.window, 'move', -50, 0, { held: true });
    far.stand.size(1500, 800);
    assert.deepEqual(far.seen(), { x: 950, y: 100, w: 460, h: 500 });
  });

  it('is the hand’s while it is in it: an application that gives each step back does not stop it, or end it early', () => {
    const { window, seen, told, ask, again } = open({ place: PLACE });
    ask.onPlaceInput = (place) => {
      told.push(['input', place]);
      again({ place });
    };
    drag(window, 'move', 100, 50, { held: true });
    assert.deepEqual(seen(), { x: 400, y: 150, w: 400, h: 500 });
    window.drop();
    assert.deepEqual(told.filter(([name]) => name === 'place'), [['place', { x: 400, y: 150, w: 400, h: 500 }]]);
    assert.deepEqual(seen(), { x: 400, y: 150, w: 400, h: 500 });
  });

  it('is out of the hand as soon as it is something else: folded, docked or large', () => {
    for (const next of [{ housing: 'folded' }, { housing: 'docked' }, { large: true }] as const) {
      const { window, root, again, told } = open({ place: PLACE });
      drag(window, 'move', 100, 50, { held: true });
      again(next);
      assert.equal(root.hasAttribute('data-dragging'), false);
      window.move(at(200, 50));
      window.drop();
      assert.deepEqual(told.filter(([name]) => name === 'place'), []);
      for (const undo of live.splice(0)) undo();
    }
  });

  it('takes one drag at a time, and none of what is not there to be dragged', () => {
    const { window, again } = open({ place: PLACE });
    assert.equal(window.take('dock', at(0)), false, 'a window has no column’s edge');
    assert.equal(window.take('move', at(0)), true);
    assert.equal(window.take('e', at(0)), false);
    window.back();
    again({ housing: 'folded' });
    assert.equal(window.take('move', at(0)), false);
    again({ housing: 'docked' });
    assert.equal(window.take('move', at(0)), false);
    assert.equal(window.take('e', at(0)), false);
  });

  it('lets go of everything as it is taken from the page in the middle of a drag', () => {
    const { window, detach, root, stand } = open({ place: PLACE });
    drag(window, 'move', 100, 50, { held: true });
    detach();
    assert.equal(dom.document.documentElement.hasAttribute('data-pu-gesture'), false);
    assert.equal(root.hasAttribute('data-dragging'), false);
    window.move(at(200, 50));
    window.drop();
    stand.size(500, 500);
    assert.equal(root.style.getPropertyValue('--pu-chat-inset'), '150px auto auto 400px');
    assert.equal(stand.watching(), 0);
  });
});

describe('a window sized by the keyboard and by a double press', () => {
  const press = (key: string, shiftKey = false) => ({ key, shiftKey });

  it('grows and shrinks at its end and its foot by 8, by 40 with ⇧, to its least and most, and to its rest', () => {
    const { window, seen, told, stand } = open({ place: PLACE });
    const steps: [Grip, string, boolean, Partial<typeof PLACE>][] = [
      ['e', 'ArrowRight', false, { w: 408 }],
      ['e', 'ArrowLeft', true, { w: 368 }],
      ['s', 'ArrowDown', false, { h: 508 }],
      ['s', 'ArrowUp', true, { h: 468 }],
      ['e', 'Home', false, { w: 320 }],
      ['e', 'End', false, { w: 640 }],
      ['e', 'Enter', false, { w: 380 }],
      ['s', 'Enter', false, { h: 560 }],
    ];
    let now = { ...PLACE };
    for (const [grip, key, shift, change] of steps) {
      told.length = 0;
      now = { ...now, ...change };
      assert.equal(window.key(grip, press(key, shift)), true);
      stand.glide()?.finish();
      assert.deepEqual(seen(), now, `${grip} ${key}`);
      assert.deepEqual(told, [['place', now]], 'each key is one change, told once');
    }
    for (const key of ['ArrowUp', 'a', ' ', 'Tab', 'Escape']) assert.equal(window.key('e', press(key)), false, key);
    assert.equal(window.key('s', press('ArrowRight')), false);
  });

  it('comes in from the margin when there is no more room on the edge’s side', () => {
    const { window, seen, stand } = open();
    window.key('e', press('ArrowRight', true));
    assert.deepEqual(seen(), { x: 772, y: 232, w: 420, h: 560 });
    window.key('s', press('ArrowDown', true));
    assert.deepEqual(seen(), { x: 772, y: 192, w: 420, h: 600 });
    assert.equal(stand.glides(), 0, 'a held arrow is not a row of glides');
    assert.equal(window.cornered(), 'bottom-end');
  });

  it('is at once a step larger by an arrow, and goes to its least, its most and its rest', () => {
    const { window, stand } = open({ place: PLACE });
    window.key('e', press('ArrowRight'));
    assert.equal(stand.glides(), 0);
    for (const [i, name] of ['Home', 'End', 'Enter'].entries()) {
      window.key('e', press(name));
      assert.equal(stand.glides(), i + 1, name);
    }
  });

  it('tells nothing when a key has nothing left to change, and the key is the edge’s all the same', () => {
    const { window, told } = open({ place: { ...PLACE, w: 640 } });
    assert.equal(window.key('e', press('End')), true);
    assert.equal(window.key('e', press('ArrowRight')), true);
    assert.deepEqual(told, []);
  });

  it('goes back to the size it rests at by a double press, in the directions that are pressed', () => {
    const { window, seen, told, stand } = open({ place: PLACE });
    const pressed: [Grip, typeof PLACE][] = [['w', { ...PLACE, x: 320, w: 380 }], ['s', { ...PLACE, x: 320, w: 380, h: 560 }]];
    for (const [grip, now] of pressed) {
      window.rest(grip);
      stand.glide()!.finish();
      assert.deepEqual(seen(), now);
      assert.deepEqual(told.at(-1), ['place', now]);
    }
    window.rest('ne');
    assert.equal(told.length, 2, 'it rests already');
  });

  it('says of the edges that take the focus how large the window is, and between what', () => {
    const { window, again, stand } = open({ place: PLACE });
    const said = (el: Element): (string | null)[] => ['now', 'min', 'max', 'text'].map((name) => el.getAttribute(`aria-value${name}`));
    const [end, foot] = [dom.document.createElement('div'), dom.document.createElement('div')];
    window.edge('e', end);
    window.edge('s', foot);
    assert.deepEqual([said(end), said(foot)], [['400', '320', '640', '400 px'], ['500', '400', '680', '500 px']]);
    drag(window, 'se', 20, 30, { held: true });
    window.drop();
    assert.deepEqual([said(end)[0], said(foot)[0]], ['420', '530']);
    stand.size(400, 900);
    assert.deepEqual(said(end), ['384', '320', '384', '384 px']);
    window.edge('e', null);
    window.edge('s', null);
    again({ place: { ...PLACE, w: 333 } });
    assert.equal(said(end)[0], '384', 'one that has gone is written no more');
  });

  it('goes into the corner it is sent to, once', () => {
    const { window, seen, told, stand } = open({ place: PLACE });
    assert.equal(window.cornered(), undefined);
    const corners = { 'top-start': [8, 8], 'top-end': [792, 8], 'bottom-start': [8, 292], 'bottom-end': [792, 292] } as const;
    for (const [name, [x, y]] of Object.entries(corners)) {
      window.corner(name as keyof typeof corners);
      stand.glide()!.finish();
      assert.deepEqual(seen(), { x, y, w: 400, h: 500 });
      assert.equal(window.cornered(), name);
      assert.deepEqual(told.at(-1), ['place', { x, y, w: 400, h: 500 }]);
    }
    window.corner('bottom-end');
    assert.equal(told.length, 4);
  });

  it('is in no corner while it is large, and is not sent to one', () => {
    const { window, told, again } = open({ place: { x: 8, y: 8, w: 400, h: 500 } });
    assert.equal(window.cornered(), 'top-start');
    again({ large: true });
    assert.equal(window.cornered(), undefined);
    window.corner('bottom-end');
    assert.deepEqual(told, []);
  });
});

describe('a docked column', () => {
  const press = (key: string, shiftKey = false) => ({ key, shiftKey });

  it('is as wide as it was given, held to its least and most, and 340 when nobody said', () => {
    assert.equal(open({ housing: 'docked' }).style('w'), '340px');
    assert.equal(open({ housing: 'docked', dockWidth: 900 }).style('w'), '480px');
    assert.equal(open({ housing: 'docked', dockWidth: 100, dock: { min: 250 } }).style('w'), '250px');
    assert.equal(open({ housing: 'docked', dock: { rest: 400 } }).style('w'), '400px');
  });

  it('is pulled by its inner edge, on whichever side it is, and in a page that reads from the right', () => {
    for (const [side, dir, dx] of [['end', 'ltr', -50], ['start', 'ltr', 50], ['end', 'rtl', 50], ['start', 'rtl', -50]] as const) {
      const stand = standIn();
      stand.holder.dir = dir;
      const { window, style, told } = open({ housing: 'docked', dock: { side } }, stand);
      drag(window, 'dock', dx, 90);
      assert.equal(style('w'), '390px', `${side} ${dir}`);
      assert.deepEqual(told.at(-1), ['dock', 390]);
      assert.equal(told.filter(([name]) => name === 'dock').length, 1);
      window.key('dock', press(dx < 0 ? 'ArrowRight' : 'ArrowLeft', true));
      assert.equal(style('w'), '350px', 'the arrow that points into it makes it narrower');
      for (const undo of live.splice(0)) undo();
    }
  });

  it('is told of at each step and once at the end, and is as wide as it was when the drag is given up', () => {
    const { window, style, told, root } = open({ housing: 'docked', dockWidth: 360 });
    const tag = dom.document.createElement('span');
    window.take('dock', at(0, 0, 3, 300), tag);
    window.move(at(-30, 4, -27, 304));
    assert.equal(tag.textContent, '390 px');
    assert.equal(tag.style.top, '304px');
    assert.deepEqual([root.dataset['dragging'], dom.document.documentElement.getAttribute('data-pu-gesture')], ['dock', 'edge-col']);
    window.back();
    assert.deepEqual([style('w'), told], ['360px', [['dock input', 390], ['dock input', 360]]]);
  });

  it('is the hand’s while it is in it, for an application that gives each step back too', () => {
    const { window, style, ask, again } = open({ housing: 'docked', dockWidth: 360 });
    ask.onDockInput = (dockWidth) => again({ dockWidth });
    window.take('dock', at(0));
    window.move(at(-30));
    window.move(at(-60));
    assert.equal(style('w'), '420px');
    window.back();
    assert.equal(style('w'), '360px');
  });

  it('goes by keys to its least, its most and its rest, and says so', () => {
    const { window, style, told } = open({ housing: 'docked' });
    const edge = dom.document.createElement('div');
    window.edge('dock', edge);
    for (const [key, w] of [['Home', 300], ['End', 480], ['Enter', 340]] as const) {
      window.key('dock', press(key));
      assert.equal(style('w'), `${w}px`);
      assert.deepEqual(told.at(-1), ['dock', w]);
      assert.deepEqual(['now', 'min', 'max', 'text'].map((name) => edge.getAttribute(`aria-value${name}`)), [String(w), '300', '480', `${w} px`]);
    }
    assert.equal(window.key('dock', press('ArrowUp')), false);
    window.key('dock', press('ArrowLeft'));
    window.rest('dock');
    assert.deepEqual([style('w'), told.at(-1)], ['340px', ['dock', 340]]);
  });

  it('is no wider than what it stands in, and is as wide as it was when that is wide again', () => {
    const { stand, style, told } = open({ housing: 'docked', dockWidth: 460 });
    stand.size(320, 800);
    assert.equal(style('w'), '320px');
    stand.size(1200, 800);
    assert.equal(style('w'), '460px');
    assert.deepEqual(told, []);
  });

  it('takes a width given anew, and keeps its own while it is only drawn again', () => {
    const { window, again, style } = open({ housing: 'docked', dockWidth: 360 });
    drag(window, 'dock', -40, 0);
    again({ dockWidth: 360 });
    assert.equal(style('w'), '400px');
    again({ dockWidth: 320 });
    assert.equal(style('w'), '320px');
  });
});

describe('a window on its way', () => {
  const FIRST = { x: 812, y: 232, w: 380, h: 560 };
  /** As written on the frame: from the root's top left, which already stands where the window goes. */
  const px = (x: number, y: number, w: number, h: number) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });

  it('goes from where it was to where it is asked, its place and its size together, in one movement', () => {
    const { again, stand, seen, root } = open({ place: PLACE });
    again({ housing: 'docked' });
    const glide = stand.glide()!;
    assert.deepEqual(glide.frames, [px(300 - 860, 100, 400, 500), px(0, 0, 340, 800)]);
    assert.deepEqual([glide.duration, glide.easing], [360, 'cubic-bezier(0.2, 0, 0, 1)']);
    assert.equal(root.dataset['moving'], 'size');
    assert.deepEqual(seen(), PLACE);
    glide.at = 0.5;
    assert.deepEqual(seen(), { x: 580, y: 50, w: 370, h: 650 });
    glide.finish();
    assert.deepEqual(seen(), { x: 860, y: 0, w: 340, h: 800 });
    assert.equal(root.hasAttribute('data-moving'), false);
    assert.equal(stand.glide(), undefined);
  });

  it('lays its words out once for a glide: at the size they will have', () => {
    const { again, stand, room, window } = open({ place: PLACE });
    again({ large: true });
    assert.deepEqual([room.style.width, room.style.height], ['960px', '664px']);
    stand.glide()!.finish();
    assert.deepEqual([room.style.width, room.style.height], ['', '']);
    again({ large: false });
    stand.glide()!.finish();
    window.corner('top-start');
    assert.equal(stand.glide()!.frames[0]!['width'], '400px');
    assert.equal(room.style.width, '', 'and not at all when it only goes somewhere else');
  });

  it('keeps its words as large as they were while it is folded, out of sight', () => {
    const { again, stand, room } = open({ place: PLACE });
    again({ housing: 'folded' });
    assert.deepEqual([room.style.width, room.style.height], ['400px', '380px']);
    stand.glide()!.finish();
    assert.deepEqual([room.style.width, room.style.height], ['400px', '380px']);
    again({ housing: 'docked' });
    assert.deepEqual([room.style.width, room.style.height], ['340px', '680px']);
    stand.glide()!.finish();
    assert.deepEqual([room.style.width, room.style.height], ['', '']);
  });

  it('goes into its button and comes out of it in one movement, and what is typed is as wide as it was all the while', () => {
    const { again, stand, seen, room, foot } = open({ place: PLACE, round: true });
    const sizes = (): string[] => [room.style.width, room.style.height, foot.style.width];
    again({ housing: 'folded' });
    assert.deepEqual(stand.glide()!.frames, [px(300 - 1144, 100 - 744, 400, 500), px(0, 0, 40, 40)]);
    assert.deepEqual(sizes(), ['400px', '380px', '400px']);
    stand.glide()!.finish();
    assert.deepEqual(sizes(), ['400px', '380px', '400px']);
    again({ housing: 'docked' });
    assert.deepEqual([seen(), sizes()], [{ x: 1144, y: 744, w: 40, h: 40 }, ['340px', '680px', '340px']], 'at once as wide as it will be');
    stand.glide()!.finish();
    assert.deepEqual(sizes(), ['', '', '']);
    // Between the other housings the field goes with the window's edge.
    again({ housing: 'floating' });
    assert.deepEqual(sizes(), ['400px', '380px', '']);
    stand.glide()!.finish();
    again({ round: false, housing: 'folded' });
    assert.deepEqual(sizes(), ['400px', '380px', '']);
    // Folded, it may be asked to be the other of the two.
    again({ round: true });
    assert.deepEqual([stand.glides(), sizes()], [5, ['400px', '380px', '400px']]);
  });

  it('writes only what has changed: what is written on a window has the browser look at it again', () => {
    const { again, root } = open({ place: PLACE });
    const written: string[] = [];
    const write = root.style.setProperty.bind(root.style);
    root.style.setProperty = (name: string, value: string | null) => {
      written.push(name);
      write(name, value);
    };
    again({ top: 9 });
    again({ place: { ...PLACE, w: 420 } });
    assert.deepEqual(written.filter((name) => name.startsWith('--pu-chat')), ['--pu-chat-w']);
  });

  it('is sent on from where it is seen, and never jumps', () => {
    const { again, stand, seen } = open();
    again({ large: true });
    stand.glide()!.at = 0.5;
    const caught = seen();
    again({ housing: 'folded' });
    assert.deepEqual(seen(), caught);
    assert.deepEqual([stand.glides(), stand.running()], [2, 1]);
    stand.glide()!.at = 0.25;
    const again2 = seen();
    again({ housing: 'floating', large: false });
    assert.deepEqual(seen(), again2);
    stand.glide()!.finish();
    assert.deepEqual(seen(), FIRST);
  });

  it('goes on as it does when it is drawn again on its way, or asked for what it is becoming', () => {
    const { window, again, stand, ask } = open({ place: PLACE });
    window.corner('top-end');
    const glide = stand.glide()!;
    glide.at = 0.4;
    // As an application does that keeps the place it is told of.
    again({ place: { x: 792, y: 8, w: 400, h: 500 } });
    assert.ok(stand.glide() === glide);
    window.look();
    window.settle();
    assert.ok(stand.glide() === glide);
    // What it stands in is told of as large as it was, which an observer does as it begins.
    stand.look();
    assert.ok(stand.glide() === glide);
    assert.equal(stand.glides(), 1);
    assert.equal(ask.large, false);
    // To another place, it ends the one it was on.
    again({ place: { x: 40, y: 40, w: 400, h: 500 } });
    assert.deepEqual([stand.glides(), stand.running()], [2, 1]);
  });

  it('comes from nowhere when it was not to be seen before', () => {
    const { again, stand, frame } = open({ place: PLACE });
    const nowhere = dom.document.createElement('i').getBoundingClientRect();
    frame.getBoundingClientRect = () => nowhere;
    again({ housing: 'docked' });
    assert.equal(stand.glides(), 0);
  });

  it('goes on from where it is seen when what it stands in changes, and is at once in a page that changes at rest', () => {
    const { again, stand, seen } = open({ place: PLACE });
    again({ large: true });
    stand.glide()!.at = 0.5;
    const caught = seen();
    stand.size(1000, 800);
    assert.deepEqual(seen(), caught);
    stand.glide()!.finish();
    assert.deepEqual(seen(), { x: 20, y: 8, w: 960, h: 784 });
    stand.size(1200, 800);
    assert.equal(stand.glide(), undefined);
    assert.deepEqual(seen(), { x: 120, y: 8, w: 960, h: 784 });
  });

  it('is moved from where it is seen when it is taken hold of, the point it was taken at under the pointer, still growing', () => {
    const { window, again, stand, seen, told } = open({ place: { x: 100, y: 100, w: 400, h: 500 } });
    again({ place: { x: 500, y: 180, w: 600, h: 600 } });
    stand.glide()!.at = 0.5;
    assert.deepEqual(seen(), { x: 300, y: 140, w: 500, h: 550 });
    // The pointer comes down a quarter into the head, and a slop of 4 px later it is a drag.
    window.press();
    window.take('move', at(4, 0, 125));
    window.move(at(4, 0, 125));
    const now = seen();
    assert.equal(now.w, 500, 'it is seen as large as it was');
    assert.ok(Math.abs(now.x - 300) <= 1 && Math.abs(now.y - 140) <= 1, JSON.stringify(now));
    stand.glide()!.finish();
    const rest = seen();
    assert.deepEqual([rest.w, rest.h, rest.y], [600, 600, 140]);
    assert.ok(Math.abs((425 - rest.x) / rest.w - 0.25) < 0.01, 'a quarter of it is still left of the pointer');
    window.move(at(54, 10, 175, 10));
    assert.deepEqual(seen(), { x: rest.x + 50, y: 150, w: 600, h: 600 });
    window.drop();
    assert.deepEqual(told.at(-1), ['place', { x: rest.x + 50, y: 150, w: 600, h: 600 }]);
  });

  it('is sized from where it is seen when an edge of it is taken hold of on its way', () => {
    const { window, again, stand, seen } = open({ place: { x: 100, y: 100, w: 400, h: 500 } });
    again({ place: { x: 500, y: 180, w: 600, h: 600 } });
    stand.glide()!.at = 0.5;
    window.take('e', at(3));
    assert.equal(stand.glide(), undefined);
    assert.deepEqual(seen(), { x: 300, y: 140, w: 500, h: 550 });
    window.move(at(43));
    assert.deepEqual(seen(), { x: 300, y: 140, w: 540, h: 550 });
  });

  it('is there at once where less motion is asked for, or the page cannot move it', () => {
    const { again, stand, seen, root, room } = open({ place: PLACE }, standIn({ move: '0ms' }));
    again({ housing: 'docked' });
    assert.equal(stand.glides(), 0);
    assert.deepEqual(seen(), { x: 860, y: 0, w: 340, h: 800 });
    assert.deepEqual([root.hasAttribute('data-moving'), room.style.width], [false, '']);
  });

  it('is drawn where it belongs at first, with no movement', () => {
    for (const housing of ['floating', 'docked', 'folded'] as const) assert.equal(open({ housing, place: PLACE }).stand.glides(), 0);
  });

  it('is seen and moved at the scale it is drawn at', () => {
    const { again, stand, seen } = open({ place: PLACE }, standIn({ scale: 0.5 }));
    again({ housing: 'docked' });
    assert.deepEqual(stand.glide()!.frames[0], px(300 - 860, 100, 400, 500));
    stand.glide()!.at = 0.5;
    const caught = seen();
    again({ housing: 'floating' });
    assert.deepEqual(seen(), caught);
  });
});

describe('what a window stands in', () => {
  const within = (style: string, inner = ''): { holder: HTMLElement; root: HTMLElement; undo(): void } => {
    const stand = standIn();
    stand.holder.style.position = '';
    const holder = dom.document.createElement('div');
    holder.style.cssText = style;
    const between = dom.document.createElement('div');
    between.style.cssText = inner;
    stand.holder.append(holder);
    holder.append(between);
    const root = dom.document.createElement('div');
    root.className = 'pu-chat';
    root.dataset.housing = 'floating';
    between.append(root);
    return { holder, root, undo: stand.undo };
  };
  const attached = (root: HTMLElement): (() => void) => {
    const part = (): HTMLElement => {
      const el = dom.document.createElement('div');
      el.className = 'pu-chat__frame';
      root.append(el);
      return el;
    };
    return createChatWindow(() => ({ housing: 'floating', large: false, from: 'floating' }) as WindowAsk).attach({ root, frame: part(), body: part(), room: part(), foot: part() });
  };

  it('is the nearest thing round it that is placed itself', () => {
    for (const style of ['position: relative', 'position: absolute', 'transform: scale(0.5)', 'contain: layout', 'contain: strict']) {
      const { root, undo } = within(style);
      const detach = attached(root);
      assert.equal(root.hasAttribute('data-in-window'), false, style);
      detach();
      undo();
    }
  });

  it('is the browser’s window where there is no such thing, whose size it then hears of', () => {
    const { root, undo } = within('', 'position: static');
    const added: string[] = [];
    const { addEventListener, removeEventListener } = dom;
    dom.addEventListener = ((type: string) => void added.push(type)) as typeof addEventListener;
    dom.removeEventListener = ((type: string) => void added.splice(added.indexOf(type), 1)) as typeof removeEventListener;
    // A page that is placed itself is still the page.
    dom.document.documentElement.style.position = 'relative';
    const detach = attached(root);
    dom.document.documentElement.style.position = '';
    assert.equal(root.hasAttribute('data-in-window'), true);
    assert.deepEqual(added, ['resize']);
    detach();
    assert.deepEqual(added, []);
    Object.assign(dom, { addEventListener, removeEventListener });
    undo();
  });
});

describe('a docked window whose room is not laid out yet', () => {
  it('says of its own edge how wide it is, and nothing of the edges of a floating one', () => {
    const { window } = open({ housing: 'docked' }, standIn({ w: 0, h: 0 }));
    const [dock, end] = [dom.document.createElement('div'), dom.document.createElement('div')];
    window.edge('dock', dock);
    window.edge('e', end);
    assert.deepEqual([dock.hasAttribute('aria-valuenow'), end.hasAttribute('aria-valuenow')], [true, false]);
  });
});
