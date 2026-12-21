// The bounded assertions on DOM values: a failed equality on a DOM node, an event, a window or a React element says
// one short line, quickly, and Node's own function still runs for small values. A real React tree is mounted first:
// the fibers React hangs on each element are what make a printout of one enormous. (The same on plain values is in
// scripts/bounded-assert.test.mjs.)
//
// Run it with `npm test -- src/react/safe-assert.test.ts`: under the runner's memory cap, a wrap that failed would be
// stopped, not left to take the machine's memory.
import { dom } from './dom.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import legacy from 'node:assert';
import { equal as namedEqual, deepStrictEqual as namedDeepStrictEqual } from 'node:assert/strict';
import { deepEqual as namedLegacyDeepEqual } from 'node:assert';
import * as strictSpace from 'node:assert/strict';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';

function mount() {
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      createElement(
        'ul',
        null,
        ['one', 'two', 'three'].map((id) => createElement('li', { key: id }, createElement('button', { id, className: 'primary wide' }, `Button ${id}`))),
      ),
    ),
  );
  const [one, two, three] = ['one', 'two', 'three'].map((id) => host.querySelector(`#${id}`) as HTMLButtonElement) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  return { host, one, two, three, unmount: () => act(() => root.unmount()) };
}

const tree = mount();
const { one, two, three } = tree;

/**
 * Runs a check that must fail, and returns its error: an AssertionError, thrown in under 2,000 ms, under 400
 * characters. A runaway failure takes seconds.
 */
function failure(check: () => unknown): assert.AssertionError {
  const started = performance.now();
  let error: unknown;
  try {
    check();
  } catch (caught) {
    error = caught;
  }
  const ms = performance.now() - started;
  assert.ok(error instanceof assert.AssertionError, `the check did not fail with an AssertionError (${String(error)})`);
  assert.ok(ms < 2000, `the failure took ${ms.toFixed(1)} ms`);
  assert.ok(error.message.length < 400, `the message is ${error.message.length} characters long`);
  return error;
}

const passes = (check: () => unknown) => assert.doesNotThrow(check);

const objects = [
  ['node:assert/strict', assert],
  ['node:assert', legacy],
] as const;
const EQUAL = ['equal', 'strictEqual', 'deepEqual', 'deepStrictEqual'] as const;
const NOT_EQUAL = ['notEqual', 'notStrictEqual', 'notDeepEqual', 'notDeepStrictEqual'] as const;

test('two different elements fail in one short line with every equal form, on both assert objects', () => {
  for (const [label, object] of objects) {
    for (const form of EQUAL) {
      const error = failure(() => object[form](one, two));
      assert.equal(error.message, 'expected <button #two .primary>, got <button #one .primary>', `${label} ${form}`);
      // On node:assert/strict, equal is Node's strictEqual and deepEqual its deepStrictEqual, and say so.
      assert.equal(error.operator, label === 'node:assert/strict' ? form.replace(/^(equal|deepEqual)$/, (f) => (f === 'equal' ? 'strictEqual' : 'deepStrictEqual')) : form);
      assert.equal(error.generatedMessage, true);
      assert.equal(error.actual, undefined, 'the error holds neither value, so a reporter cannot print them either');
    }
  }
});

test('the error starts at the test’s own line, not inside the helper', () => {
  const error = failure(() => assert.equal(one, two));
  const first = error.stack?.split('\n').find((line) => line.trim().startsWith('at '));
  assert.match(first ?? '', /safe-assert\.test\.ts:/);
  assert.doesNotMatch(first ?? '', /test-helper/);
});

test('an element against null and undefined fails shortly; the test’s own message comes first', () => {
  assert.equal(failure(() => assert.equal(one, null)).message, 'expected null, got <button #one .primary>');
  assert.equal(failure(() => assert.strictEqual(undefined, one)).message, 'expected <button #one .primary>, got undefined');
  assert.equal(failure(() => legacy.equal(one, null, 'the first button is gone')).message, 'the first button is gone: expected null, got <button #one .primary>');
  // An Error given as the message is thrown as it is, as Node does.
  const own = new Error('mine');
  assert.throws(() => assert.equal(one, null, own), (thrown) => thrown === own);
});

test('the not-equal forms fail shortly on the same element, and pass on two different ones', () => {
  for (const [label, object] of objects) {
    for (const form of NOT_EQUAL) {
      const error = failure(() => object[form](one, one));
      assert.equal(error.message, 'expected a value other than <button #one .primary>, got that same value', `${label} ${form}`);
      passes(() => object[form](one, two));
    }
  }
});

test('the same element passes every equal form', () => {
  for (const [, object] of objects) {
    for (const form of EQUAL) passes(() => object[form](one, one));
    passes(() => object.partialDeepStrictEqual(one, one));
  }
});

test('two events fail shortly', () => {
  const heard: Event[] = [];
  for (const button of [one, two]) {
    button.addEventListener('click', (event) => void heard.push(event), { once: true });
    button.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true }));
  }
  const [first, second] = heard;
  assert.ok(first && second && first.target === one);
  assert.equal(failure(() => assert.strictEqual(first, second)).message, 'expected <click event>, got <click event>');
  assert.match(failure(() => assert.deepStrictEqual(first, second)).message, /^expected <click event>, got <click event>/);
  passes(() => assert.equal(first, first));
  passes(() => assert.deepStrictEqual(first, first));
});

test('the window against the document, and a text node, are named shortly', () => {
  assert.equal(failure(() => assert.equal(dom, dom.document)).message, 'expected <#document>, got <window>');
  const text = one.firstChild;
  assert.equal(failure(() => assert.equal(text, two.firstChild)).message, 'expected <#text "Button two">, got <#text "Button one">');
});

test('a React element against an element, and two of React’s fibers, fail shortly', () => {
  const element = createElement('button', { id: 'one' });
  assert.equal(failure(() => assert.deepEqual(element, one)).message, 'expected <button #one .primary>, got <React element button>');
  const fiber = (node: Element) => (node as unknown as Record<string, unknown>)[Object.keys(node).find((key) => key.startsWith('__reactFiber$')) ?? ''];
  assert.ok(fiber(one), 'React put a fiber on the element');
  assert.match(failure(() => assert.deepStrictEqual(fiber(one), fiber(two))).message, /^expected <React fiber button>, got <React fiber button>/);
  // Two React elements alike are deeply equal, as Node says; the verdict is Node's own, only the printout is spared.
  passes(() => assert.deepStrictEqual(createElement('b', { id: 'x' }), createElement('b', { id: 'x' })));
  assert.match(failure(() => assert.deepStrictEqual(createElement('b', { id: 'x' }), createElement('b', { id: 'y' }))).message, /^expected <React element b>, got <React element b>/);
});

test('arrays of elements: a different length or order names the first index that differs and both lengths', () => {
  assert.equal(
    failure(() => assert.deepStrictEqual([one, two], [one, two, three])).message,
    'the arrays differ at index 2: expected <button #three .primary>, got nothing (got 2 items, expected 3)',
  );
  assert.equal(
    failure(() => assert.deepEqual([two, one], [one, two])).message,
    'the arrays differ at index 0: expected <button #one .primary>, got <button #two .primary> (got 2 items, expected 2)',
  );
  passes(() => assert.deepStrictEqual([one, two], [one, two]));
  passes(() => assert.notDeepStrictEqual([one, two], [two, one]));
  // A NodeList is not an array: spread it to compare its items.
  const buttons = tree.host.querySelectorAll('button');
  passes(() => assert.deepStrictEqual([...buttons], [one, two, three]));
  assert.match(failure(() => assert.deepStrictEqual([...buttons], [one, three])).message, /^the arrays differ at index 1: .* \(got 3 items, expected 2\)$/);
  // partialDeepStrictEqual cannot compare two different elements in part without printing them: it passes on arrays
  // equal in full, and otherwise fails closed with one plain line (assert on the parts instead).
  passes(() => assert.partialDeepStrictEqual([one, two, three], [one, two, three]));
  assert.equal(
    failure(() => assert.partialDeepStrictEqual([one, two, three], [one, three])).message,
    'Array(3) against Array(2): too large to compare in part without printing: assert on the parts',
  );
});

test('named and namespace imports follow the wrap', () => {
  assert.equal(failure(() => namedEqual(one, two)).message, 'expected <button #two .primary>, got <button #one .primary>');
  assert.equal(failure(() => namedDeepStrictEqual([one], [two])).message, 'the arrays differ at index 0: expected <button #two .primary>, got <button #one .primary> (got 1 item, expected 1)');
  assert.equal(failure(() => namedLegacyDeepEqual(one, null)).message, 'expected null, got <button #one .primary>');
  assert.equal(failure(() => strictSpace.strictEqual(one, two)).message, 'expected <button #two .primary>, got <button #one .primary>');
});

test('numbers, strings and plain objects still fail with Node’s own message', () => {
  const numbers = failure(() => assert.equal(1, 2));
  assert.equal(numbers.generatedMessage, true);
  assert.match(numbers.message, /strictly equal/);
  assert.equal(numbers.actual, 1);
  const strings = failure(() => legacy.equal('a', 'b'));
  assert.equal(strings.generatedMessage, true);
  assert.equal(strings.expected, 'b');
  const objectsDiffer = failure(() => assert.deepStrictEqual({ size: 1 }, { size: 2 }));
  assert.equal(objectsDiffer.generatedMessage, true);
  assert.match(objectsDiffer.message, /size/);
  passes(() => legacy.deepEqual({ size: 1 }, { size: '1' }));
  passes(() => assert.equal(3, 3));
});

test('same() passes on the same node and says both shortly when they differ', () => {
  passes(() => same(one, one));
  const error = failure(() => same(one, two, 'the focused button'));
  assert.equal(error.message, 'the focused button: expected <button #two .primary>, got <button #one .primary>');
  assert.equal(error.operator, 'same');
  assert.match(error.stack?.split('\n').find((line) => line.trim().startsWith('at ')) ?? '', /safe-assert\.test\.ts:/);
});

test('unmounts', () => {
  tree.unmount();
  tree.host.remove();
  passes(() => assert.equal(tree.host.isConnected, false));
});
