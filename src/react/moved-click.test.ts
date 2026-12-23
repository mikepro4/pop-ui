// A press that has the page drawn again as it begins: its click is stopped where another thing has come under the finger,
// and goes on where what was pressed is still there, moved a little or drawn anew. For that one click and no other: not the
// next tap's, not another finger's, not a mouse's.
//
// The page here is laid out by hand, a thing's place in its data-at ("left top width height"), so that a point has
// something under it, as in a browser; and its own box in data-box, where a finger has room round it.
import { dom } from './dom.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { stopMovedClick } from './moved-click.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';

const doc = dom.document;
const placeOf = (el: Element, box?: string | null): number[] => (box ?? el.getAttribute('data-at') ?? '0 0 390 844').split(' ').map(Number);
/** What is drawn last at a point, in `root`. */
const at = (root: Document | ShadowRoot, x: number, y: number): Element | null => {
  const inside = [...root.querySelectorAll('[data-at]')].filter((el) => {
    const [left, top, width, height] = placeOf(el) as [number, number, number, number];
    return x >= left && y >= top && x < left + width && y < top + height;
  });
  return inside.at(-1) ?? (root === doc ? doc.body : null);
};
const boxes = dom.Element.prototype.getBoundingClientRect;
before(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  doc.elementFromPoint = (x: number, y: number) => at(doc, x, y);
  dom.Element.prototype.getBoundingClientRect = function (this: Element) {
    const [left, top, width, height] = placeOf(this, this.getAttribute('data-box')) as [number, number, number, number];
    return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height } as DOMRect;
  };
});
after(() => {
  mock.timers.reset();
  delete (doc as Partial<Document>).elementFromPoint;
  dom.Element.prototype.getBoundingClientRect = boxes;
});
afterEach(() => {
  doc.body.innerHTML = '';
});

/** An event comes to a thing; the window is told, as by a browser, that one in a shadow root came to the root's host. */
const fire = (on: Element, event: Event): boolean => {
  const { host } = on.getRootNode() as ShadowRoot;
  if (host) Object.defineProperty(event, 'target', { get: () => (event.currentTarget === dom ? host : on) });
  return on.dispatchEvent(event);
};

type Point = { x: number; y: number };
const POINT: Point = { x: 100, y: 100 };
/** A finger lands at a point; `lifts` is the rest of its tap, as Chrome makes it: a mouse's press and the click go to what is
 *  there by then. One that lands beside a thing is given to it (`on`), and its click comes a little way inside (`click`). */
function land(by: string = 'touch', point: Point = POINT, id = 7, root: Document | ShadowRoot = doc, on: Element = at(root, point.x, point.y)!, click: Point = point) {
  const event = (type: string) => new dom.PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerType: by, pointerId: id, clientX: point.x, clientY: point.y });
  const hear = (press: Event): void => stopMovedClick(dom as unknown as Window, press as PointerEvent);
  dom.addEventListener('pointerdown', hear, true);
  fire(on, event('pointerdown'));
  dom.removeEventListener('pointerdown', hear, true);
  // What was pressed may have left the page: its pointer's events come to the page then, its touch's to it alone.
  const send = (type: string): void => void fire(on.isConnected ? on : doc.body, event(type));
  return {
    /** Whether the click of it was heard, or where it was stopped. */
    lifts(cancelable = true): 'heard' | 'stopped at the lift' | 'stopped at the click' {
      send('pointerup');
      const end = new dom.Event('touchend', { bubbles: true, composed: true, cancelable });
      if (by !== 'mouse' && !fire(on, end)) return 'stopped at the lift';
      const under = at(root, click.x, click.y)!;
      const made = { bubbles: true, composed: true, cancelable: true, detail: 1 };
      // (A mouse has pressed before it lifts.)
      const pressed = by === 'touch' ? fire(under, new dom.MouseEvent('mousedown', made)) : undefined;
      const heard = fire(under, new dom.PointerEvent('click', { ...made, pointerType: by }));
      if (by === 'touch') assert.equal(pressed, heard, 'the mousedown, which gives focus, goes on where the click does');
      return heard ? 'heard' : 'stopped at the click';
    },
    cancels: () => send('pointercancel'),
  };
}

const DELETE = '<button data-at="60 80 80 44">Delete</button>';
const UNDO = '<button data-at="60 80 80 44">Undo</button>';
/** What the page is, what the press has it draw, and whether the click goes on. */
const CASES: Readonly<Record<string, { was: string; draws(): void; heard: boolean }>> = {
  'nothing moves': { was: DELETE, draws: () => {}, heard: true },
  'another button comes where it was': { was: DELETE, draws: () => (doc.querySelector('button')!.setAttribute('data-at', '140 80 80 44'), doc.body.insertAdjacentHTML('afterbegin', UNDO)), heard: false },
  'its icon was pressed, and its words have come under the finger': {
    was: '<button data-at="90 80 120 44"><svg data-at="95 90 20 20"></svg><span data-at="120 90 80 20">Delete</span></button>',
    draws: () => [['button', '60 80 120 44'], ['svg', '65 90 20 20'], ['span', '90 90 80 20']].forEach(([what, to]) => doc.querySelector(what!)!.setAttribute('data-at', to!)),
    heard: true,
  },
  'a wide button has moved further, and is under the finger still': { was: '<button data-at="10 80 300 44">Export</button>', draws: () => doc.querySelector('button')!.setAttribute('data-at', '80 90 300 44'), heard: true },
  'it is drawn anew where it was': { was: DELETE, draws: () => void (doc.body.innerHTML = DELETE), heard: true },
  'it is drawn anew, a few pixels off': { was: DELETE, draws: () => void (doc.body.innerHTML = DELETE.replace('60 80', '66 84')), heard: true },
  'all is drawn anew, and another comes where it was': { was: DELETE, draws: () => void (doc.body.innerHTML = UNDO + DELETE.replace('60 80', '140 80')), heard: false },
  'all is drawn anew, a row lower, and the finger is on one with the same words': { was: '<button data-at="60 70 80 44">Delete</button>', draws: () => void (doc.body.innerHTML = '<button data-at="60 48 80 64">Delete</button><button data-at="60 112 80 64">Delete</button>'), heard: false },
  'two with an icon alone, drawn anew: nothing tells them apart': { was: '<button data-at="60 80 80 44"></button>', draws: () => void (doc.body.innerHTML = '<button data-at="60 80 80 44"></button>'), heard: false },
  'with an icon and a name, drawn anew': { was: '<button aria-label="Delete" data-at="60 80 80 44"></button>', draws: () => void (doc.body.innerHTML = '<button aria-label="Delete" data-at="60 80 80 44"></button>'), heard: true },
  'with an icon and a name, drawn anew under another name': { was: '<button aria-label="Delete" data-at="60 80 80 44"></button>', draws: () => void (doc.body.innerHTML = '<button aria-label="Undo" data-at="60 80 80 44"></button>'), heard: false },
  'the words of a label, and its box has come': { was: '<label><span data-at="60 80 80 44">On</span><input type="checkbox" data-at="140 80 44 44"></label>', draws: () => (doc.querySelector('span')!.setAttribute('data-at', '0 80 80 44'), doc.querySelector('input')!.setAttribute('data-at', '80 80 44 44')), heard: true },
  'a row, and its picture has come': { was: '<ul><li><span data-at="60 80 80 44">Glow</span><img data-at="0 80 60 44"></li></ul>', draws: () => (doc.querySelector('span')!.setAttribute('data-at', '140 100 80 44'), doc.querySelector('img')!.setAttribute('data-at', '80 100 60 44')), heard: true },
  'a row, and the next has come': { was: '<ul><li><span data-at="60 80 80 44">Glow</span></li><li><span data-at="60 124 80 44">Blur</span></li></ul>', draws: () => doc.querySelectorAll('span').forEach((el, i) => el.setAttribute('data-at', `60 ${40 + 44 * i} 80 44`)), heard: false },
  'its button has moved off the finger, by a few pixels, and the page is there': { was: '<button data-at="96 80 80 44">Delete</button>', draws: () => doc.querySelector('button')!.setAttribute('data-at', '106 80 80 44'), heard: false },
  'the room round a small button, and it stays': { was: '<button data-box="104 86 28 28" data-at="96 78 44 44">Delete</button>', draws: () => {}, heard: true },
  'the room round a small button, and another comes there beside it': { was: '<button data-box="104 86 28 28" data-at="96 78 44 44">Delete</button>', draws: () => doc.body.insertAdjacentHTML('beforeend', '<button data-box="68 86 28 28" data-at="60 78 44 44">Undo</button>'), heard: false },
  'its button has gone, and the page is there': { was: DELETE, draws: () => doc.querySelector('button')!.remove(), heard: false },
  'the bare page, and a button comes': { was: '', draws: () => void (doc.body.innerHTML = UNDO), heard: false },
  'the bare page, and it stays bare': { was: '', draws: () => void (doc.body.innerHTML = DELETE.replace('60 80', '200 400')), heard: true },
  'a card of the page’s own, a few pixels off': { was: '<div data-at="40 60 200 90"><b data-at="60 80 80 30">Glow</b></div>', draws: () => (doc.querySelector('div')!.setAttribute('data-at', '40 90 200 90'), doc.querySelector('b')!.setAttribute('data-at', '60 92 80 0')), heard: true },
  'a card of the page’s own, and the next has come': { was: '<div data-at="40 60 200 90"></div><div data-at="40 150 200 90"></div>', draws: () => doc.querySelectorAll('div').forEach((el, i) => el.setAttribute('data-at', `40 ${-30 + 90 * i} 200 90`)), heard: false },
};

test('a click goes on where what was pressed is still under the finger, and is stopped where another thing has come there', () => {
  for (const [what, { was, draws, heard }] of Object.entries(CASES))
    // A touchend that can be stopped, and one that cannot (a page that scrolls): then the click itself is.
    for (const cancelable of [true, false]) {
      doc.body.innerHTML = was;
      const press = land();
      draws();
      assert.equal(press.lifts(cancelable), heard ? 'heard' : `stopped at the ${cancelable ? 'lift' : 'click'}`, what);
    }
});

test('a finger just beside a control, which the browser gives to it: heard where that still is, stopped where another has come', () => {
  // As Chrome tells it: the press is the control's, at the finger's own place, and the click comes a little way inside, where
  // only Chrome knows. A round one's box is more than can be hit, and so is that of a link that runs on into the next line.
  const LABEL = '<label data-at="60 80 80 44">On <input type="checkbox" aria-label="On" data-at="240 80 44 44"></label>';
  const PILL = '<button data-box="54 80 92 44" data-at="60 80 80 44">Delete</button>';
  const LINK = '<a href="#a" data-box="0 80 390 44" data-at="60 80 80 20">Delete</a>';
  const LINE = `${DELETE}<i data-at="60 121 80 6"></i>`;
  const beside = [
    ['above a button', DELETE, 100, 72, 100, 83],
    ['below it', DELETE, 100, 131, 100, 121],
    ['to its left', DELETE, 52, 100, 63, 100],
    ['to its right', DELETE, 148, 100, 137, 100],
    ['above the words of a label', LABEL, 100, 72, 100, 83],
    ['off the curve of a round one', PILL, 52, 88, 61, 90],
    ['in the corner of its box', PILL, 56, 82, 63, 86],
    ['before a link’s first word, where its next line begins further out', LINK, 54, 90, 63, 90],
    ['below a button whose edge a thin line of the page lies over', LINE, 100, 129, 100, 119],
  ] as const;
  const page = doc.createElement('div');
  const root = page.attachShadow({ mode: 'open' });
  (root as unknown as { elementFromPoint: unknown }).elementFromPoint = (x: number, y: number) => at(root, x, y);
  page.setAttribute('data-at', '0 0 390 844');
  for (const [where, was, left, top, x, y] of beside)
    for (const [lies, home] of [['on the page', doc.body], ['in a shadow root', root]] as const)
      for (const then of ['nothing moves', 'it is drawn anew', 'another has come'] as const) {
        doc.body.replaceChildren(page);
        root.innerHTML = '';
        home.innerHTML = was;
        const press = land('touch', { x: left, y: top }, 7, home === root ? root : doc, home.firstElementChild!, { x, y });
        if (then === 'it is drawn anew') home.innerHTML = was;
        if (then === 'another has come') home.append(Object.assign(doc.createElement('b'), { innerHTML: UNDO }));
        assert.equal(press.lifts() === 'heard', then !== 'another has come', `${where}, ${lies}, ${then}`);
      }
});

test('a pen’s click is held to the same, a mouse’s is not: it never goes to a neighbour', () => {
  const watch = attachedListeners();
  for (const by of ['pen', 'mouse']) {
    doc.body.innerHTML = DELETE;
    const press = land(by);
    assert.equal(Object.keys(watch.byType()).length > 0, by === 'pen', by);
    doc.body.innerHTML = UNDO;
    assert.equal(press.lifts() === 'heard', by === 'mouse', by);
  }
  watch.stop();
});

test('it is for that one click: another finger’s tap, the next tap, and one after a scroll are heard', () => {
  const watch = attachedListeners();
  const elsewhere = { x: 300, y: 700 };
  const draw = (): void => void (doc.body.innerHTML = `${UNDO}<button data-at="260 680 80 44">Play</button>`);
  const tap = (point: Point): string | undefined => {
    const on = at(doc, point.x, point.y)!;
    const by = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 8, clientX: point.x, clientY: point.y };
    on.dispatchEvent(new dom.PointerEvent('pointerdown', by));
    on.dispatchEvent(new dom.PointerEvent('pointerup', by));
    if (!on.dispatchEvent(new dom.Event('touchend', { bubbles: true, cancelable: true }))) return undefined;
    return on.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) ? on.textContent! : undefined;
  };
  for (const end of ['its lift', 'its click', 'a scroll', 'no click'] as const) {
    doc.body.innerHTML = `${DELETE}<button data-at="260 680 80 44">Play</button>`;
    const press = land();
    draw();
    assert.equal(tap(elsewhere), 'Play', `${end}: another finger’s tap, while it is held`);
    if (end === 'a scroll') press.cancels();
    else if (end === 'no click') doc.querySelector('button')!.dispatchEvent(new dom.PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch' }));
    else assert.equal(press.lifts(end === 'its lift'), `stopped at the ${end === 'its lift' ? 'lift' : 'click'}`);
    if (end === 'no click') mock.timers.tick(80);
    assert.equal(tap(POINT), 'Undo', `${end}: the next tap`);
    mock.timers.tick(80);
    assert.deepEqual(watch.byType(), {}, `${end}: nothing is listened to`);
  }
  watch.stop();
});

test('in a shadow root what was pressed is what lies in it, not its host; where a page tells nothing of a point, the click goes on', () => {
  const host = doc.body.appendChild(doc.createElement('div'));
  host.setAttribute('data-at', '0 0 390 844');
  const root = host.attachShadow({ mode: 'open' });
  (root as unknown as { elementFromPoint: unknown }).elementFromPoint = (x: number, y: number) => at(root, x, y);
  for (const [comes, then] of [[UNDO, 'stopped at the lift'], [DELETE, 'heard']] as const) {
    root.innerHTML = DELETE;
    const press = land('touch', POINT, 7, root);
    root.innerHTML = comes;
    assert.equal(press.lifts(), then, comes);
  }
  const { elementFromPoint } = doc;
  delete (doc as Partial<Document>).elementFromPoint;
  try {
    doc.body.innerHTML = DELETE;
    const press = land();
    doc.body.innerHTML = UNDO;
    assert.equal(press.lifts(), 'heard');
  } finally {
    doc.elementFromPoint = elementFromPoint;
  }
});
