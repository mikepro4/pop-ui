// What a finger presses rather than holds for a menu: an element with the role of a control is a control, as a native
// one is, and words inside it are its own.
import { dom } from './dom.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { controlAt } from './menu-host.ts';

afterEach(() => {
  dom.document.body.innerHTML = '';
});

/** A control of `role` holding words, in a plain block; controlAt from its words and from the block round it. */
function check(role: string): void {
  const block = dom.document.createElement('div');
  block.innerHTML = `<div role="${role}" id="control"><span id="inside">words</span></div>`;
  dom.document.body.append(block);
  const control = dom.document.getElementById('control')!;
  same(controlAt(control), control, `a ${role} is a control`);
  same(controlAt(dom.document.getElementById('inside')!), control, `words inside a ${role} are the ${role}'s`);
  assert.ok(controlAt(block) === null, 'the block round it is not');
}

test('a textbox by its role is a control', () => check('textbox'));
test('a searchbox by its role is a control', () => check('searchbox'));
test('a treeitem by its role is a control', () => check('treeitem'));
