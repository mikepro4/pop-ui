// What focus.ts counts as focusable: what ⇥ reaches, in its order, and what a script may focus. happy-dom lays
// nothing out: what it can tell of what is drawn is the computed display and visibility of inline styles (which
// checkVisibility reads there), so the cases of hidden elements below are written with inline styles; a stylesheet's
// own rules, a box of no size and the like are a browser's to show. (Its default style draws no audio at all, with
// controls or without: an audio with controls, which ⇥ reaches in a browser, is not in the page below.)
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { focusables, isFocusable } from './focus.ts';
import { Popover } from './popover.ts';
import { Sheet, type Detent } from './sheet.ts';

/** Every kind of element a page holds, each with an id that says what it is. */
const PAGE = `
  <a id="link" href="#x">A link</a>
  <a id="no-href">An anchor with no address</a>
  <button id="button">A button</button>
  <button id="off" disabled>Off</button>
  <button id="minus" tabindex="-1">Out of the order</button>
  <button id="minus-two" tabindex="-2">Out of the order too</button>
  <input id="field">
  <input id="secret" type="hidden">
  <input id="off-field" disabled>
  <select id="choice"><option>One</option></select>
  <textarea id="text"></textarea>
  <fieldset disabled><legend><input id="in-legend"></legend><input id="in-fieldset"></fieldset>
  <div id="editable" contenteditable="true">Edited in place</div>
  <div id="not-editable" contenteditable="false">Not edited</div>
  <details><summary id="summary">More</summary><button id="folded">Folded away</button></details>
  <details open><summary id="open-summary">Less</summary><button id="unfolded">Shown</button></details>
  <iframe id="frame" title="A frame"></iframe>
  <iframe id="frame-in-order" title="A frame in the order" tabindex="0"></iframe>
  <video id="video" controls></video>
  <video id="still"></video>
  <div id="zero" tabindex="0">In the order</div>
  <div id="word" tabindex="soon">A tabindex that is no number</div>
  <div id="plain">Plain</div>
  <div hidden><button id="in-hidden">Hidden</button></div>
  <button id="hidden" hidden>Hidden</button>
  <div inert><button id="in-inert">Inert</button></div>
  <button id="no-display" style="display: none">Not drawn</button>
  <div style="display: none"><button id="in-no-display">Not drawn</button></div>
  <button id="unseen" style="visibility: hidden">Not seen</button>
  <img alt="" usemap="#used" width="20" height="20"><map name="used"><area id="area" href="#a" shape="rect" coords="0,0,20,20" alt="A place"></map>
  <map name="unused"><area id="area-unused" href="#b" shape="rect" coords="0,0,5,5" alt="Nowhere"></map>
  <input type="radio" name="size" id="small"><input type="radio" name="size" id="medium" checked><input type="radio" name="size" id="large">
  <input type="radio" name="side" id="left"><input type="radio" name="side" id="right">
  <input type="radio" id="alone"><input type="radio" id="alone-too">
  <form><input type="radio" name="size" id="form-small"><input type="radio" name="size" id="form-large" checked></form>
  <span id="second" tabindex="2">Second</span>
  <span id="first" tabindex="1">First</span>
`;

function page(): HTMLElement {
  const root = dom.document.createElement('div');
  root.innerHTML = PAGE;
  dom.document.body.append(root);
  return root;
}

afterEach(() => {
  cleanup();
  dom.document.body.replaceChildren();
});

test('⇥ reaches links, buttons, fields, then the rest: a positive tabindex first by its number, then in the document’s order', () => {
  const ids = focusables(page()).map((el) => el.id);
  assert.deepEqual(ids, [
    'first',
    'second',
    'link',
    'button',
    'field',
    'choice',
    'text',
    'in-legend',
    'editable',
    'summary',
    'open-summary',
    'unfolded',
    'video',
    'zero',
    'area',
    'medium',
    'left',
    'alone',
    'alone-too',
    'form-large',
  ]);
});

test('⇥ skips what is off, hidden, inert, folded away, not drawn, out of the order or not a control, and every frame', () => {
  const ids = new Set(focusables(page()).map((el) => el.id));
  for (const id of ['no-href', 'off', 'minus', 'minus-two', 'secret', 'off-field', 'in-fieldset', 'not-editable', 'folded', 'frame', 'frame-in-order', 'still', 'word', 'plain', 'in-hidden', 'hidden', 'in-inert', 'no-display', 'in-no-display', 'unseen', 'area-unused']) {
    assert.equal(ids.has(id), false, id);
  }
});

test('one stop for a group of radios, by its name and its form: the checked one, else the first that is on', () => {
  const ids = focusables(page()).map((el) => el.id);
  assert.deepEqual(ids.filter((id) => ['small', 'medium', 'large', 'left', 'right', 'alone', 'alone-too', 'form-small', 'form-large'].includes(id)), ['medium', 'left', 'alone', 'alone-too', 'form-large']);
  const root = dom.document.createElement('div');
  root.innerHTML = '<input type="radio" name="g" id="g-off" disabled><input type="radio" name="g" id="g-on"><input type="radio" name="g" id="g-last">';
  dom.document.body.append(root);
  assert.deepEqual(focusables(root).map((el) => el.id), ['g-on']);
});

test('a script may focus what has any tabindex, a negative one too, but never a control that is off', () => {
  const root = page();
  const can = (id: string): boolean => isFocusable(root.querySelector(`#${id}`));
  for (const id of ['link', 'button', 'minus', 'minus-two', 'field', 'editable', 'summary', 'video', 'zero', 'first', 'frame-in-order']) assert.equal(can(id), true, id);
  for (const id of ['no-href', 'off', 'off-field', 'in-fieldset', 'secret', 'not-editable', 'frame', 'still', 'word', 'plain']) assert.equal(can(id), false, id);
  assert.equal(isFocusable(null), false);
});

test('a positive tabindex on a control that is off is still skipped; a second summary is not its details’ own', () => {
  const root = dom.document.createElement('div');
  root.innerHTML = '<button id="off" tabindex="3" disabled>Off</button><details open><summary id="own">Own</summary><summary id="other">Other</summary></details>';
  dom.document.body.append(root);
  assert.deepEqual(focusables(root).map((el) => el.id), ['own']);
});

// ⇥ held in a modal layer: the layer turns ⇥ from its last stop to its first and ⇧⇥ from its first to its last. A frame
// as the last thing in it is never a stop, so ⇥ is never sent into a document whose keys the layer does not hear; a
// group of radios last is one stop, so ⇥ from its checked radio comes round.

/** The last things of a layer's body: a frame, or a group of radios whose first is checked. */
const ENDS = {
  frame: [h('button', { key: 'b', id: 'last' }, 'Last'), h('iframe', { key: 'f', id: 'frame', title: 'A frame' })],
  radios: [
    h('button', { key: 'b', id: 'before' }, 'Before'),
    h('input', { key: 'a', type: 'radio', name: 'end', id: 'last', defaultChecked: true }),
    h('input', { key: 'z', type: 'radio', name: 'end', id: 'other' }),
  ],
};

/** Less motion asked for: a closing sheet leaves at once. */
function stillMotion(): () => void {
  const before = dom.matchMedia;
  (dom as unknown as { matchMedia: unknown }).matchMedia = (query: string) =>
    ({ matches: query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
  return () => {
    (dom as unknown as { matchMedia: unknown }).matchMedia = before;
  };
}

for (const [end, children] of Object.entries(ENDS)) {
  test(`a modal sheet whose body ends with ${end === 'frame' ? 'a frame' : 'a group of radios'}: ⇥ and ⇧⇥ come round inside it`, () => {
    const restore = stillMotion();
    try {
      function Page() {
        const [open, setOpen] = useState<Detent | 'closed'>('half');
        return h(Sheet, { modal: true, closable: true, title: 'Glow', detent: open, onDetent: setOpen, children });
      }
      mount(h(Page));
      const layer = dom.document.querySelector<HTMLElement>('.pu-sheet')!;
      const stops = focusables(layer);
      assert.equal(stops.at(-1)?.id, 'last', 'its last stop');
      act(() => dom.document.getElementById('last')!.focus());
      const tab = typeKey(dom.document.getElementById('last')!, 'Tab');
      assert.equal(tab.defaultPrevented, true, '⇥ from the last stop is the layer’s');
      assert.ok(dom.document.activeElement === stops[0], 'round to its first stop');
      const back = typeKey(stops[0]!, 'Tab', { shiftKey: true });
      assert.equal(back.defaultPrevented, true);
      assert.equal(dom.document.activeElement?.id, 'last', '⇧⇥ from the first goes to the last stop, not the frame');
    } finally {
      restore();
    }
  });

  test(`a modal popover whose body ends with ${end === 'frame' ? 'a frame' : 'a group of radios'}: ⇥ and ⇧⇥ come round inside it`, () => {
    const m = mount(h('main', null, h(Popover, { label: 'Key', modal: true, trigger: h('button', { type: 'button', id: 'trigger' }, 'Open'), children: [h('input', { key: 'i', id: 'first' }), ...children] })));
    press(m.find('#trigger')!);
    const layer = dom.document.querySelector<HTMLElement>('[role="dialog"]')!;
    const stops = focusables(layer);
    assert.equal(stops.at(-1)?.id, 'last', 'its last stop');
    act(() => dom.document.getElementById('last')!.focus());
    const tab = typeKey(dom.document.getElementById('last')!, 'Tab');
    assert.equal(tab.defaultPrevented, true, '⇥ from the last stop is the layer’s');
    assert.ok(dom.document.activeElement === stops[0], 'round to its first stop');
    const back = typeKey(stops[0]!, 'Tab', { shiftKey: true });
    assert.equal(back.defaultPrevented, true);
    assert.equal(dom.document.activeElement?.id, 'last');
  });
}
