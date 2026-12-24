// How a floating part is seen to go: at once out of the page, with an inert picture of it for the time the stylesheet
// gives, none where that is 0, and none left once it is open again.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { withTimers } from './scenes.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode } from 'react';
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
    assert.ok(picture.contains(canvas), 'what is drawn on a canvas goes along');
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

test('a picture goes along itself: it is not asked for again', async () => {
  let image!: Element;
  const picture = await closedOver('<img src="/a.png" id="one" onerror="run()">', (popover) => void (image = popover.querySelector('img')!));
  assert.ok(picture.contains(image));
  assert.deepEqual([image.id, image.hasAttribute('onerror')], ['', false]);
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
