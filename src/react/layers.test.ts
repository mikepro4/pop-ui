// The layer stack on its own: Esc to the top layer that answers it, kept from the layers under a modal one that does
// not; a press offered from the top, read where it truly landed (inside a shadow root too); the page inert under a
// modal layer, but for the live region, with every inert value an element had before given back, and a child added
// to the body while it is open made inert too.
import { dom, hearEsc } from './dom.test-helper.ts';
import { mount, press, typeKey, cleanup } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { rememberOpener, returnFocus } from './focus.ts';
import { besideIn, coveredIn, layersIn, layersOpen, OVER_LAYERS, useLayer, watchLayers, type LayerHandlers } from './layers.ts';

afterEach(cleanup);

function Layer(props: { id: string; open: boolean; modal?: boolean; passive?: boolean; heard: string[]; escape?: boolean; holds?: (node: Node) => boolean; beside?: string; stays?: boolean; onOutside?: () => void }) {
  const surface = useRef<HTMLDivElement | null>(null);
  const handlers: LayerHandlers = {
    holds: (node) => Boolean(surface.current?.contains(node) || props.holds?.(node)),
    surface: () => surface.current,
    modal: props.modal ?? false,
    passive: props.passive ?? false,
    ...(props.stays ? {} : {
      outside: () => {
        props.heard.push(`${props.id}:outside`);
        props.onOutside?.();
      },
    }),
    ...(props.beside === undefined ? {} : { beside: () => dom.document.getElementById(props.beside!) }),
    ...(props.escape === false ? {} : { escape: () => props.heard.push(`${props.id}:esc`) }),
  };
  useLayer(props.open, handlers);
  return h('div', { ref: surface, id: props.id, tabIndex: -1 }, h('button', { type: 'button', id: `${props.id}-in` }, props.id));
}

test('a modal layer that does not answer Esc still keeps it from the layers under it', () => {
  const heard: string[] = [];
  const esc = hearEsc();
  const m = mount(h('div', null, h(Layer, { id: 'below', open: true, heard }), h(Layer, { id: 'modal', open: true, modal: true, escape: false, heard })));
  typeKey(m.find('#modal-in')!, 'Escape');
  assert.deepEqual(heard, [], 'the layer under the modal one heard nothing');
  assert.equal(esc.count(), 1, 'the Esc is left to the application');
  esc.stop();
  m.unmount();
});

test('under a modal layer the live region stays live, and every inert value is given back as it was', () => {
  const region = dom.document.createElement('div');
  region.setAttribute('aria-live', 'polite');
  const was = dom.document.createElement('div');
  was.setAttribute('inert', 'kept');
  dom.document.body.append(region, was);
  const heard: string[] = [];
  const view = (open: boolean) => h(Layer, { id: 'modal', open, modal: true, heard });
  const m = mount(view(true));
  assert.equal(region.hasAttribute('inert'), false, 'the live region is never inert');
  assert.equal(was.getAttribute('inert'), 'kept');
  assert.equal(m.host.hasAttribute('inert'), false, 'the modal layer’s own surface is live');
  m.render(view(false));
  assert.equal(was.getAttribute('inert'), 'kept', 'what was inert before stays inert, with its value');
  assert.equal(region.hasAttribute('inert'), false);
  region.remove();
  was.remove();
  m.unmount();
});

test('a child added to the body while a modal layer is open is made inert, and live again when it closes', async () => {
  const heard: string[] = [];
  const view = (open: boolean) => h(Layer, { id: 'modal', open, modal: true, heard });
  const m = mount(view(true));
  const late = dom.document.createElement('div');
  dom.document.body.append(late);
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(late.hasAttribute('inert'), true);
  m.render(view(false));
  assert.equal(late.hasAttribute('inert'), false);
  late.remove();
  m.unmount();
});

test('a press goes no further than a modal layer, though that one leaves the stack at once as it hears it', () => {
  const heard: string[] = [];
  function Two() {
    const [open, setOpen] = useState(true);
    return h('div', null, h('p', null, 'the page'), h(Layer, { id: 'below', open: true, heard }), h(Layer, { id: 'modal', open, modal: true, heard, onOutside: () => flushSync(() => setOpen(false)) }));
  }
  const m = mount(h(Two));
  press(m.find('p')!);
  assert.deepEqual(heard, ['modal:outside'], 'the layer under the modal one is not told of the press that closed it');
  assert.equal(layersOpen(dom.document), 1);
  press(m.find('p')!);
  assert.deepEqual(heard, ['modal:outside', 'below:outside'], 'the next press is its own');
  m.unmount();
});

test('a press is read where it truly landed: inside a shadow root, the node in it, not the root’s host', () => {
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const inner = dom.document.createElement('button');
  root.append(inner);
  const heard: string[] = [];
  const m = mount(h(Layer, { id: 'menu', open: true, heard, holds: (node) => node === inner }));
  act(() => {
    inner.dispatchEvent(new dom.PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType: 'mouse' }));
  });
  assert.deepEqual(heard, [], 'a press on the element it holds, inside a shadow root, is not outside it');
  press(dom.document.body);
  assert.deepEqual(heard, ['menu:outside']);
  assert.equal(layersOpen(dom.document), 1);
  host.remove();
  m.unmount();
});

test('a press is read from its composed path: the first node in it, not its target', () => {
  const host = dom.document.createElement('div');
  const inner = dom.document.createElement('button');
  dom.document.body.append(host);
  const heard: string[] = [];
  const m = mount(h(Layer, { id: 'menu', open: true, heard, holds: (node) => node === inner }));
  const event = new dom.PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType: 'mouse' });
  // As a press inside a shadow root reaches the document: its target is the host, its path starts at the node.
  Object.defineProperty(event, 'composedPath', { value: () => [inner, host, dom.document.body, dom.document.documentElement, dom.document, dom] });
  act(() => {
    host.dispatchEvent(event);
  });
  assert.deepEqual(heard, [], 'the node it holds was pressed: not outside');
  host.remove();
  m.unmount();
});

test('the keyboard comes back to the surface on top, never to a tooltip shown over it', () => {
  const heard: string[] = [];
  const m = mount(h('div', null, h(Layer, { id: 'below', open: true, heard }), h(Layer, { id: 'tip', open: true, passive: true, heard })));
  act(() => returnFocus(dom.document, rememberOpener(null)));
  assert.equal(dom.document.activeElement?.id, 'below-in');
  m.unmount();
});

test('a press on what stands over every layer is outside none of them, but sends the tooltips away', () => {
  const heard: string[] = [];
  const m = mount(h('div', null, h('div', { [OVER_LAYERS]: '' }, h('button', { type: 'button', id: 'over' })), h('button', { type: 'button', id: 'page' }), h(Layer, { id: 'below', open: true, heard }), h(Layer, { id: 'tip', open: true, passive: true, heard })));
  press(m.find('#over')!);
  assert.deepEqual(heard, ['tip:outside']);
  press(m.find('#page')!);
  assert.deepEqual(heard, ['tip:outside', 'tip:outside', 'below:outside']);
  m.unmount();
});

test('the open layers are read from the lowest, tooltips aside, and who watches hears each come and go', () => {
  const heard: string[] = [];
  let changes = 0;
  const stop = watchLayers(dom.document, () => void (changes += 1));
  const tree = (open: boolean) => h('div', null, h(Layer, { id: 'below', open: true, heard }), h(Layer, { id: 'tip', open: true, passive: true, heard }), h(Layer, { id: 'modal', open, modal: true, heard }));
  const m = mount(tree(true));
  assert.deepEqual(layersIn(dom.document).map(({ surface, modal, at }) => [surface.id, modal, at]), [['below', false, 0], ['modal', true, 2]]);
  assert.equal(changes, 3);
  m.render(tree(false));
  assert.equal(changes, 4);
  assert.deepEqual(layersIn(dom.document).map(({ surface }) => surface.id), ['below']);
  stop();
  m.unmount();
  assert.equal(changes, 4);
  assert.deepEqual(layersIn(dom.document), []);
});

test('who watches the layers hears an open one turn modal or not, and begin to stay or not, and nothing of a closed one', () => {
  const view = (open: boolean, modal: boolean, stays: boolean, id = 'one') => h(Layer, { id, open, modal, stays, heard: [] });
  const m = mount(h('div', null, view(false, false, false), h('i', { id: 'under' })));
  const told: boolean[] = [];
  const stop = watchLayers(dom.document, () => told.push(coveredIn(dom.document.getElementById('under')!)));
  const at = (...how: Parameters<typeof view>): boolean[] => {
    m.render(h('div', null, view(...how), h('i', { id: 'under' })));
    return told.splice(0);
  };
  assert.deepEqual(at(false, true, false), [], 'closed');
  assert.deepEqual(at(false, false, true), []);
  assert.deepEqual(at(true, false, true), [false], 'opened, it is said once');
  assert.deepEqual(at(true, false, false), [true], 'a press outside closes it from now on');
  assert.deepEqual(at(true, true, false), [true], 'modal');
  assert.deepEqual(at(true, true, false), [], 'drawn again as it was');
  assert.deepEqual(at(true, false, true), [false], 'it stays, and is not modal');
  assert.deepEqual(at(true, true, true), [true]);
  stop();
  m.unmount();
});

test('what scrolls by itself can ask whether something open stands beside a thing inside it, and closes without that', () => {
  const heard: string[] = [];
  const tree = (open: boolean, beside = 'turn') =>
    h('div', null, h('div', { id: 'log' }, h('p', { id: 'turn' })), h('p', { id: 'apart' }), h(Layer, { id: 'menu', open, beside, heard }), h(Layer, { id: 'panel', open: true, heard }));
  const m = mount(tree(false));
  const said = (): boolean[] => ['log', 'turn', 'apart'].map((id) => besideIn(m.find(`#${id}`)!) !== undefined);
  assert.deepEqual(said(), [false, false, false], 'a panel is asked too, and closes without nothing');
  const told: boolean[] = [];
  const stop = watchLayers(dom.document, () => told.push(said()[0]!));
  m.render(tree(true));
  assert.deepEqual(said(), [true, true, false]);
  m.render(tree(false));
  assert.deepEqual(told, [true, false], 'and it can be heard as it opens and closes');
  m.render(tree(true, 'apart'));
  assert.deepEqual(said(), [false, false, true]);
  m.render(tree(true, 'gone'));
  assert.deepEqual(said(), [false, false, false], 'what it stood beside has left the page');
  stop();
  m.unmount();
});
