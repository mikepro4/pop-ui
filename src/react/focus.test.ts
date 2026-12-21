// What focus.ts counts as focusable: what ⇥ reaches, in its order, and what a script may focus.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { focusables, isFocusable } from './focus.ts';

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
  <video id="video" controls></video>
  <video id="still"></video>
  <audio id="sound" controls></audio>
  <div id="zero" tabindex="0">In the order</div>
  <div id="word" tabindex="soon">A tabindex that is no number</div>
  <div id="plain">Plain</div>
  <div hidden><button id="in-hidden">Hidden</button></div>
  <button id="hidden" hidden>Hidden</button>
  <div inert><button id="in-inert">Inert</button></div>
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
    'frame',
    'video',
    'sound',
    'zero',
  ]);
});

test('⇥ skips what is off, hidden, inert, folded away or out of the order, and what is not a control', () => {
  const ids = new Set(focusables(page()).map((el) => el.id));
  for (const id of ['no-href', 'off', 'minus', 'minus-two', 'secret', 'off-field', 'in-fieldset', 'not-editable', 'folded', 'still', 'word', 'plain', 'in-hidden', 'hidden', 'in-inert']) {
    assert.equal(ids.has(id), false, id);
  }
});

test('a script may focus what has any tabindex, a negative one too, but never a control that is off', () => {
  const root = page();
  const can = (id: string): boolean => isFocusable(root.querySelector(`#${id}`));
  for (const id of ['link', 'button', 'minus', 'minus-two', 'field', 'editable', 'summary', 'frame', 'video', 'zero', 'first']) assert.equal(can(id), true, id);
  for (const id of ['no-href', 'off', 'off-field', 'in-fieldset', 'secret', 'not-editable', 'still', 'word', 'plain']) assert.equal(can(id), false, id);
  assert.equal(isFocusable(null), false);
});

test('a positive tabindex on a control that is off is still skipped; a second summary is not its details’ own', () => {
  const root = dom.document.createElement('div');
  root.innerHTML = '<button id="off" tabindex="3" disabled>Off</button><details open><summary id="own">Own</summary><summary id="other">Other</summary></details>';
  dom.document.body.append(root);
  assert.deepEqual(focusables(root).map((el) => el.id), ['own']);
});
