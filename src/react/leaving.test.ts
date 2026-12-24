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
