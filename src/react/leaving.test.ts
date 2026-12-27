// How a floating part is seen to go: at once out of the page, with an inert picture of it for the time the stylesheet
// gives, none where that is 0, and none left once it is open again.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useEffect, useRef, useState, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import { useLeaving } from './leaving.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Menu } from './menu.ts';
import { Popover } from './popover.ts';
import { Select } from './select.ts';

type Moved = { on: Element; to: Keyframe };
const moved: Moved[] = [];
const proto = dom.HTMLElement.prototype as unknown as { animate?: unknown };
const styles = dom.getComputedStyle;
const style = (as: unknown): void => void ((dom as unknown as { getComputedStyle: unknown }).getComputedStyle = as);
/** A page that can move things, whose stylesheet says how long a part takes to go. */
function moving(ms: number): void {
  proto.animate = function (this: Element, to: Keyframe) {
    moved.push({ on: this, to });
    return { finish() {}, cancel() {} };
  };
  style((el: Element) => {
    const own = styles.call(dom, el as never);
    return new Proxy(own, { get: (_, name) => (name === 'getPropertyValue' ? (token: string) => (token === '--pu-duration-close' ? `${ms}ms` : token === '--pu-close-scale' ? '0.98' : own.getPropertyValue(token)) : Reflect.get(own, name)) });
  });
}
afterEach(() => {
  cleanup();
  for (const picture of pictures()) picture.remove();
  delete proto.animate;
  style(styles);
  moved.length = 0;
});
const pictures = () => [...dom.document.querySelectorAll<HTMLElement>('[data-pu-leaving]')];
const settle = () => act(async () => {});

test('a popover closed is gone at once, and a picture of it that is no part of the page goes in its time', () =>
  withTimers(async (tick) => {
    moving(100);
    const body = (open: boolean) => h(StrictMode, null, h(Popover, { label: 'Size', open, trigger: h('button', null, 'Size'), children: h('div', { id: 'own' }, h('input', { defaultValue: '1' }), h('canvas', { className: 'drawn' })) }));
    const app = mount(body(true));
    await settle();
    assert.equal(pictures().length, 0, 'strict mode closes nothing');
    app.find<HTMLInputElement>('.pu-popover input')!.value = '42';
    const canvas = app.find('.pu-popover canvas')!;
    app.render(body(false));
    await settle();
    const [picture] = pictures();
    assert.ok(picture);
    assert.equal(app.all('[role="dialog"], #own').length, 0, 'no dialog, and no id twice');
    assert.deepEqual([picture.hasAttribute('inert'), picture.getAttribute('aria-hidden')], [true, 'true']);
    assert.equal(picture.querySelector('input')!.value, '42');
    assert.ok(!picture.contains(canvas) && picture.querySelector('.drawn'), 'the canvas is the page’s own: its room is in the picture');
    assert.equal(moved.at(-1)?.to.opacity, 0);
    // Open again before it is gone: one popover, and no picture of the last.
    app.render(body(true));
    await settle();
    assert.equal(pictures().length, 0);
    app.render(body(false));
    await settle();
    await tick(99);
    assert.equal(pictures().length, 1);
    await tick(1);
    assert.equal(pictures().length, 0);
  }));

test('a menu goes so too, with the keyboard back at its button; the library’s page comes out of the dim as its sheet goes', async () => {
  moving(100);
  const app = mount(h(Menu, { items: [{ id: 'a', label: 'Copy' }], trigger: h('button', null, 'More') }));
  const button = app.find('button')!;
  act(() => button.click());
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  assert.equal(app.all('[role="menu"]').length, 0);
  assert.ok(pictures()[0]?.classList.contains('pu-menu'));
  assert.ok(dom.document.activeElement === button);
  app.unmount();
  moved.length = 0;
  const library = (open: boolean) => h(LibraryBrowser, { open, onOpenChange() {}, kinds: [{ id: 'k', label: 'Shapes' }], kind: 'k', onKind() {}, items: [], renderPicture: () => null, onAdd() {} } as never);
  const over = mount(library(true));
  over.render(library(false));
  await settle();
  assert.deepEqual(moved.map(({ on, to }) => [on.className, 'scale' in to]), [['pu-librarybrowser__dim', false], ['pu-librarybrowser__sheet', true]]);
});

test('a floating part of an application’s own goes as they do: a picture of it, in which what it names fades and draws in, gone as it is open again', () =>
  withTimers(async (tick) => {
    moving(100);
    function Note({ part }: { part: RefObject<HTMLElement | null> }) {
      const note = useRef<HTMLDivElement | null>(null);
      useLeaving(note, { part, goes: [{ at: '.dim' }, { at: '.page', shrinks: true }] });
      return h('div', { ref: note, id: 'note', role: 'status' }, h('i', { className: 'dim' }), h('p', { className: 'page' }, 'Every scene is saved.'));
    }
    function Saved({ open }: { open: boolean }) {
      const around = useRef<HTMLDivElement | null>(null);
      return h('div', { ref: around, id: 'around' }, open ? h(Note, { part: around }) : null);
    }
    const app = mount(h(Saved, { open: true }));
    assert.equal(pictures().length, 0);
    app.render(h(Saved, { open: false }));
    await settle();
    assert.equal(app.all('#note, [role="status"]').length, 0, 'it is out of the page');
    const [picture] = pictures();
    assert.ok(picture!.parentElement === app.find('#around'), 'where it stood');
    assert.deepEqual([picture!.textContent, picture!.hasAttribute('inert')], ['Every scene is saved.', true]);
    assert.deepEqual(moved.map(({ on, to }) => [on.className, to.opacity, to.scale]), [['dim', 0, undefined], ['page', 0, '0.98']]);
    app.render(h(Saved, { open: true }));
    await settle();
    assert.equal(pictures().length, 0, 'not under what is open again');
    app.render(h(Saved, { open: false }));
    await settle();
    await tick(100);
    assert.equal(pictures().length, 0, 'its time is over');
  }));

test('less motion asked for: nothing is left to be seen', async () => {
  moving(0);
  const app = mount(h(Popover, { label: 'Size', open: true, anchor: { x: 1, y: 1 }, children: 'One' }));
  app.render(null);
  await settle();
  assert.equal(pictures().length, 0);
  assert.equal(moved.length, 0);
});

/** A popover of these, closed: the picture of it. */
async function closedOver(html: string, before: (popover: HTMLElement) => void = () => {}): Promise<HTMLElement> {
  moving(100);
  const body = (open: boolean) => h(Popover, { label: 'All', open, anchor: { x: 1, y: 1 }, children: h('div', { dangerouslySetInnerHTML: { __html: html } }) });
  const app = mount(body(true));
  await settle();
  before(app.find('.pu-popover')!);
  app.render(body(false));
  await settle();
  return pictures()[0]!;
}

test('nothing in the picture runs again: a page in a frame, sound, what a script or an attribute would do', async () => {
  const picture = await closedOver(
    '<iframe srcdoc="<script>1</script>" src="/one"></iframe><audio autoplay controls src="/a.wav"></audio><embed src="/b"><object data="/c"><p>else</p></object><link rel="stylesheet" href="/d.css"><script>1</script>' +
      '<p onclick="run()" onanimationend="run()" id="one">Words</p><input autofocus name="set" type="radio" checked><details name="set" open><summary>More</summary></details>',
  );
  assert.equal(picture.querySelectorAll('iframe, audio, embed, object, link, script, [srcdoc], [src], [data], [autoplay], [autofocus], [name], [id]').length, 0);
  assert.deepEqual([...picture.querySelectorAll('*')].flatMap((el) => el.getAttributeNames().filter((name) => name.startsWith('on'))), []);
  assert.equal(picture.querySelector('p')!.textContent, 'Words');
  assert.ok(picture.querySelector('details')!.hasAttribute('open'));
  assert.ok(picture.querySelector('input')!.checked);
});

test('an element of your own is not made again: an empty box of its size stands for it', async () => {
  let made = 0;
  let connected = 0;
  if (!dom.customElements.get('x-leaving'))
    dom.customElements.define(
      'x-leaving',
      class extends dom.HTMLElement {
        constructor() {
          super();
          made++;
        }
        connectedCallback() {
          connected++;
        }
      } as never,
    );
  const picture = await closedOver('<x-leaving class="mine" style="margin-left: 4px"><b>inside</b></x-leaving><button is="x-more">More</button>', (popover) => {
    for (const el of popover.querySelectorAll<HTMLElement>('x-leaving, button')) {
      Object.defineProperty(el, 'offsetWidth', { value: 120 });
      Object.defineProperty(el, 'offsetHeight', { value: 30 });
    }
  });
  assert.deepEqual([made, connected], [1, 1]);
  assert.equal(picture.querySelectorAll('x-leaving, b, button').length, 0);
  const box = picture.querySelector<HTMLElement>('.mine')!;
  assert.deepEqual([box.localName, box.style.width, box.style.height, box.style.marginLeft, box.childNodes.length], ['div', '120px', '30px', '4px', 0]);
});

test('a film is neither loaded nor played again: a still of it, or an empty box where it has none yet', async () => {
  const drawn: unknown[][] = [];
  const canvas = dom.HTMLCanvasElement.prototype as unknown as { getContext: unknown };
  const { getContext } = canvas;
  canvas.getContext = () => ({ drawImage: (...what: unknown[]) => void drawn.push(what) });
  try {
    let film!: HTMLVideoElement;
    const picture = await closedOver('<video class="film" autoplay src="/film.mp4"></video><video class="yet" src="/yet.mp4"></video>', (popover) => {
      film = popover.querySelector<HTMLVideoElement>('.film')!;
      for (const [name, value] of Object.entries({ readyState: 4, videoWidth: 640, videoHeight: 360, offsetWidth: 160, offsetHeight: 90 })) Object.defineProperty(film, name, { value });
    });
    assert.equal(picture.querySelectorAll('video').length, 0);
    assert.equal(drawn.length, 1);
    assert.ok(drawn[0]![0] === film);
    const still = picture.querySelector<HTMLCanvasElement>('canvas.film')!;
    assert.deepEqual([still.width, still.height, still.style.width, still.style.height], [160, 90, '160px', '90px']);
    assert.equal(picture.querySelector('.yet')!.localName, 'div');
  } finally {
    canvas.getContext = getContext;
  }
});

test('an image is another one of what is already there, or its room: the page’s own stays as it was', async () => {
  let image!: HTMLImageElement;
  const picture = await closedOver('<img class="there" src="/a.png" srcset="/b.png 2x" id="one" name="one" onerror="run()"><img class="yet" src="/c.png">', (popover) => {
    image = popover.querySelector('img')!;
    for (const [name, value] of Object.entries({ complete: true, naturalWidth: 20, naturalHeight: 10, offsetWidth: 40, offsetHeight: 20, currentSrc: '/b.png' })) Object.defineProperty(image, name, { value });
    Object.defineProperty(popover.querySelector('.yet')!, 'complete', { value: false });
  });
  assert.ok(!picture.contains(image));
  assert.deepEqual([image.id, image.getAttribute('name'), image.getAttribute('onerror')], ['one', 'one', 'run()']);
  const there = picture.querySelector<HTMLElement>('.there')!;
  assert.deepEqual([there.style.width, there.id, there.hasAttribute('srcset'), there.hasAttribute('onerror')], ['40px', '', false, false]);
  assert.equal(picture.querySelector('.yet')!.localName, 'div');
});

for (const strict of [false, true])
  test(`a canvas of the application’s own is never taken from it: closed by a timer, its clean-up finds it where it put it${strict ? ', in strict mode' : ''}`, async () => {
    moving(100);
    const own = dom.document.createElement('canvas') as unknown as HTMLCanvasElement;
    own.id = 'scene';
    own.setAttribute('name', 'scene');
    own.setAttribute('onclick', 'run()');
    const ref: { current: HTMLCanvasElement | null } = { current: null };
    const thrown: unknown[] = [];
    let inPicture = false;
    let cleaned = 0;
    let close = (): void => {};
    function Scene() {
      const box = useRef<HTMLDivElement | null>(null);
      useEffect(() => {
        const at = box.current!;
        at.appendChild(own);
        return () => {
          inPicture ||= Boolean(own.closest('[data-pu-leaving]'));
          at.removeChild(own);
          cleaned++;
        };
      }, []);
      return h('div', { ref: box }, h('canvas', { ref, className: 'refd' }));
    }
    function App() {
      const [open, setOpen] = useState(true);
      close = () => setOpen(false);
      return h('main', null, h(Popover, { label: 'Scene', open, anchor: { x: 1, y: 1 }, children: h(Scene) }));
    }
    const host = dom.document.body.appendChild(dom.document.createElement('div'));
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const was = env.IS_REACT_ACT_ENVIRONMENT;
    // As in a page: the effects of a close that no key and no press asked for are cleaned up after its microtasks.
    env.IS_REACT_ACT_ENVIRONMENT = false;
    /** Until it is so, however long a busy machine takes over it, or something was thrown. */
    const until = async (so: () => unknown): Promise<void> => {
      for (let i = 0; !so() && !thrown.length && i < 2000; i++) await new Promise((done) => setTimeout(done, 5));
    };
    /** The picture, also once its time is over. */
    const pictured = () => moved.find(({ on }) => on.hasAttribute('data-pu-leaving'))?.on;
    const root = createRoot(host as never, { onUncaughtError: (error) => void thrown.push(error) });
    try {
      root.render(strict ? h(StrictMode, null, h(App)) : h(App));
      await until(() => own.isConnected);
      const refd = ref.current!;
      const before = cleaned;
      setTimeout(close, 0);
      await until(() => cleaned > before && pictured());
      assert.deepEqual(thrown, []);
      assert.equal(cleaned, before + 1);
      assert.ok(host.querySelector('main'), 'the application is still there');
      const picture = pictured();
      assert.equal(picture!.querySelectorAll('canvas, .refd').length > 0, true);
      assert.deepEqual([inPicture, own.isConnected, own.parentNode, picture!.contains(refd), refd.isConnected], [false, false, null, false, false]);
      assert.deepEqual([own.id, own.getAttribute('name'), own.getAttribute('onclick')], ['scene', 'scene', 'run()']);
    } finally {
      root.unmount();
      await until(() => !host.firstChild);
      Object.assign(env, { IS_REACT_ACT_ENVIRONMENT: was });
      host.remove();
    }
  });

test('a canvas is drawn into another, as it was; one that cannot be drawn leaves its room', async () => {
  const drawn: unknown[] = [];
  const canvas = dom.HTMLCanvasElement.prototype as unknown as { getContext: unknown };
  const { getContext } = canvas;
  canvas.getContext = () => ({
    drawImage(what: Element) {
      if (what.classList.contains('lost')) throw new Error('InvalidStateError');
      drawn.push(what);
    },
  });
  try {
    let one!: Element;
    const picture = await closedOver('<canvas class="one" width="300" height="150"></canvas><canvas class="lost"></canvas><canvas class="none" width="0" height="0"></canvas>', (popover) => {
      one = popover.querySelector('.one')!;
      for (const el of popover.querySelectorAll('canvas')) for (const [name, value] of Object.entries({ offsetWidth: 60, offsetHeight: 30 })) Object.defineProperty(el, name, { value });
    });
    assert.ok(drawn.length === 1 && drawn[0] === one && !picture.contains(one));
    assert.deepEqual(['.one', '.lost', '.none'].map((at) => { const el = picture.querySelector<HTMLElement>(at)!; return [el.localName, el.style.width, el.style.height]; }), [['canvas', '60px', '30px'], ['div', '60px', '30px'], ['div', '60px', '30px']]);
  } finally {
    canvas.getContext = getContext;
  }
});

test('open again before its picture is gone, a menu, a list or the library stands over none', async () => {
  moving(100);
  const app = mount(h('div', null, h(Menu, { items: [{ id: 'a', label: 'Copy' }], trigger: h('button', { id: 'more' }, 'More') }), h(Select, { label: 'Size', options: [{ value: 's', label: 'Small' }], defaultValue: 's', onCommit() {} })));
  for (const [at, part] of [['#more', '.pu-menu'], ['[role="combobox"]', '[role="listbox"]']] as const) {
    const button = app.find(at)!;
    act(() => button.click());
    await settle();
    assert.equal(dom.document.querySelectorAll(part).length, 1, part);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    assert.equal(pictures().length, 1, part);
    act(() => button.click());
    await settle();
    assert.equal(pictures().length, 0, part);
    await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
    for (const picture of pictures()) picture.remove();
  }
  app.unmount();
  const library = (open: boolean) => h(LibraryBrowser, { open, onOpenChange() {}, kinds: [{ id: 'k', label: 'Shapes' }], kind: 'k', onKind() {}, items: [], renderPicture: () => null, onAdd() {} } as never);
  const over = mount(library(true));
  over.render(library(false));
  await settle();
  assert.equal(pictures().length, 1);
  over.render(library(true));
  await settle();
  assert.equal(pictures().length, 0);
  // Closed and open again before the picture was put in.
  over.render(library(false));
  over.render(library(true));
  await settle();
  assert.equal(pictures().length, 0);
});
