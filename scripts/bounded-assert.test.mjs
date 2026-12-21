// Tests of the bounded assertions (scripts/bounded-assert.mjs) on plain values: a failed assertion on a value too
// large to print says one short line, quickly, without growing; small values keep Node's own message and diff.
// The runner loads the file into this process already; it is imported here for what it exports.
//
// Run it with `npm test -- scripts/bounded-assert.test.mjs`: under the runner's cap, a wrap that failed would be
// stopped, not left to take the machine's memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import legacy from 'node:assert';
import { deepStrictEqual as namedDeepStrictEqual } from 'node:assert/strict';
import { deepEqual as namedLegacyDeepEqual } from 'node:assert';
import * as space from 'node:assert';
import { LIMITS, nameOf, same, tooLarge } from './bounded-assert.mjs';

/** 100,000 objects in 1,000 chains of 100, each linked to the next; the very last one's value is `mark`. */
function graph(/** @type {number} */ mark) {
  /** @type {{ id: number, value: number, next: unknown }[]} */
  const heads = [];
  for (let chain = 0; chain < 1000; chain += 1) {
    /** @type {{ id: number, value: number, next: unknown } | null} */
    let next = null;
    for (let i = 99; i >= 0; i -= 1) next = { id: chain * 100 + i, value: chain * 100 + i, next };
    heads.push(/** @type {{ id: number, value: number, next: unknown }} */ (next));
  }
  let last = /** @type {{ value: number, next: unknown }} */ (heads[999]);
  while (last.next) last = /** @type {{ value: number, next: unknown }} */ (last.next);
  last.value = mark;
  return { heads };
}

const MB = 1024 * 1024;

/**
 * Runs a check that must fail and returns its error: an AssertionError, thrown in under 250 ms, with a message under
 * 400 characters, and the process grown by under 50 MB.
 */
function failure(/** @type {() => unknown} */ check) {
  const rss = process.memoryUsage().rss;
  const started = performance.now();
  /** @type {unknown} */
  let error;
  try {
    check();
  } catch (caught) {
    error = caught;
  }
  const ms = performance.now() - started;
  const grew = (process.memoryUsage().rss - rss) / MB;
  assert.ok(error instanceof assert.AssertionError, `the check did not fail with an AssertionError (${String(error)})`);
  assert.ok(ms < 250, `the failure took ${ms.toFixed(1)} ms`);
  assert.ok(error.message.length < 400, `the message is ${error.message.length} characters long`);
  assert.ok(grew < 50, `the process grew by ${grew.toFixed(1)} MB`);
  return error;
}

/** The same for a check that fails asynchronously. */
async function rejection(/** @type {() => Promise<unknown>} */ check) {
  const started = performance.now();
  /** @type {unknown} */
  let error;
  try {
    await check();
  } catch (caught) {
    error = caught;
  }
  const ms = performance.now() - started;
  assert.ok(error instanceof assert.AssertionError, `the check did not fail with an AssertionError (${String(error)})`);
  assert.ok(ms < 250, `the failure took ${ms.toFixed(1)} ms`);
  assert.ok(error.message.length < 400, `the message is ${error.message.length} characters long`);
  return error;
}

const firstFrame = (/** @type {Error} */ error) => error.stack?.split('\n').find((line) => line.trim().startsWith('at ')) ?? '';

const one = graph(1);
const two = graph(2);
const oneAgain = graph(1);

test('two graphs of 100,000 linked objects fail in one short line, with every equal form', () => {
  const deeply = 'expected Object{1 key}, got Object{1 key} (not deeply equal; too large to print, so compare a smaller part to see where)';
  assert.equal(failure(() => assert.deepStrictEqual(one, two)).message, deeply);
  assert.equal(failure(() => legacy.deepEqual(one, two)).message, deeply);
  assert.equal(failure(() => assert.partialDeepStrictEqual(one, two)).message, 'at the key "heads": expected Array(1000), got Array(1000)');
  assert.equal(failure(() => assert.strictEqual(one, oneAgain)).message, 'expected Object{1 key}, got Object{1 key}');
  assert.equal(failure(() => legacy.equal(one, oneAgain)).message, 'expected Object{1 key}, got Object{1 key}');
  assert.equal(failure(() => assert.notDeepStrictEqual(one, oneAgain)).message, 'expected a value other than Object{1 key}, got Object{1 key}, which is deeply equal to it');
  assert.equal(failure(() => assert.notStrictEqual(one, one)).message, 'expected a value other than Object{1 key}, got that same value');
  const error = failure(() => assert.deepStrictEqual(one, two));
  assert.equal(error.operator, 'deepStrictEqual');
  assert.equal(error.generatedMessage, true);
  assert.equal(error.actual, undefined, 'the error holds neither value, so a reporter cannot print them either');
  // The verdicts are Node's own: equal graphs pass every form that should pass.
  assert.deepStrictEqual(one, oneAgain);
  legacy.deepEqual(one, oneAgain);
  assert.partialDeepStrictEqual(one, oneAgain);
  assert.notDeepStrictEqual(one, two);
  assert.notStrictEqual(one, oneAgain);
});

test('an array of 50,000 numbers against the same with one changed names the index and both lengths', () => {
  const numbers = Array.from({ length: 50_000 }, (_, i) => i);
  const changed = numbers.slice();
  changed[25_000] = -1;
  assert.equal(failure(() => assert.deepStrictEqual(numbers, changed)).message, 'the arrays differ at index 25000: expected -1, got 25000 (got 50000 items, expected 50000)');
  // Reversed, Node's own diff passes 2 GB in under a second; here it is one line.
  assert.equal(failure(() => assert.deepStrictEqual(numbers, numbers.slice().reverse())).message, 'the arrays differ at index 0: expected 49999, got 0 (got 50000 items, expected 50000)');
  assert.equal(failure(() => legacy.deepEqual(numbers, numbers.slice(1))).message, 'the arrays differ at index 0: expected 1, got 0 (got 50000 items, expected 49999)');
  assert.equal(failure(() => assert.deepStrictEqual(numbers, [...numbers, 7])).message, 'the arrays differ at index 50000: expected 7, got nothing (got 50000 items, expected 50001)');
  // The loose form compares items loosely, as Node does.
  legacy.deepEqual(numbers, numbers.map(String));
  assert.match(failure(() => assert.deepStrictEqual(numbers, numbers.map(String))).message, /^the arrays differ at index 0: expected "0", got 0/);
  assert.deepStrictEqual(numbers, numbers.slice());
});

test('a 1 MB string against another fails in one short line that names both by their start and length', () => {
  const ab = 'ab'.repeat(512 * 1024);
  const ba = 'ba'.repeat(512 * 1024);
  const line = `expected "${'ba'.repeat(30)}…" (1,048,576 characters), got "${'ab'.repeat(30)}…" (1,048,576 characters)`;
  assert.equal(failure(() => assert.strictEqual(ab, ba)).message, line);
  assert.equal(failure(() => assert.deepStrictEqual(ab, ba)).message, line);
  assert.equal(failure(() => legacy.equal(ab, ba)).message, line);
  assert.equal(failure(() => assert.strictEqual(ab, 'ab')).message, `expected "ab", got "${'ab'.repeat(30)}…" (1,048,576 characters)`);
  assert.equal(failure(() => assert.match(ab, /c/)).message, `The input did not match the regular expression /c/. Input: "${'ab'.repeat(30)}…" (1,048,576 characters)`);
  assert.equal(failure(() => assert.doesNotMatch(ab, /b/)).message, `The input was expected to not match the regular expression /b/. Input: "${'ab'.repeat(30)}…" (1,048,576 characters)`);
  assert.strictEqual(ab, 'ab'.repeat(512 * 1024));
  assert.match(ab, /ba/);
});

test('a 10-item array against a different one still gets Node’s own message and diff', () => {
  const ten = Array.from({ length: 10 }, (_, i) => i);
  const error = failure(() => assert.deepStrictEqual(ten, [...ten.slice(0, 9), 99]));
  assert.equal(error.generatedMessage, true);
  assert.match(error.message, /Expected values to be strictly deep-equal/);
  assert.match(error.message, /99/);
  assert.deepEqual(error.actual, ten);
  // A test's own message keeps Node's diff after it for the strict forms, as Node writes it.
  assert.match(failure(() => assert.deepStrictEqual([1], [2], 'the sizes')).message, /^the sizes\n/);
});

test('numbers, strings and plain objects still fail with Node’s own message', () => {
  const numbers = failure(() => assert.equal(1, 2));
  assert.equal(numbers.generatedMessage, true);
  assert.match(numbers.message, /strictly equal/);
  assert.equal(numbers.actual, 1);
  const strings = failure(() => legacy.equal('a', 'b'));
  assert.equal(strings.expected, 'b');
  const objects = failure(() => assert.deepStrictEqual({ size: 1 }, { size: 2 }));
  assert.match(objects.message, /size/);
  legacy.deepEqual({ size: 1 }, { size: '1' });
  assert.equal(3, 3);
});

test('assert.ok and assert() print only the expression, so they are safe on large values', () => {
  const error = failure(() => assert.ok(one === two));
  assert.match(error.message, /assert\.ok\(one === two\)/);
  assert.match(failure(() => legacy(one === oneAgain)).message, /legacy\(one === oneAgain\)/);
});

test('throws and rejects with a large validation object fail shortly; small ones keep Node’s message', async () => {
  const thrower = () => {
    throw Object.assign(new Error('broke'), { data: one });
  };
  assert.equal(failure(() => assert.throws(thrower, { data: two })).message, 'the error thrown has "data" Object{1 key}, expected Object{1 key}');
  assert.equal(failure(() => legacy.throws(thrower, { data: two }, 'the data')).message, 'the data: the error thrown has "data" Object{1 key}, expected Object{1 key}');
  assert.throws(thrower, { data: oneAgain, message: /bro/ });
  // Nothing thrown, or a small mismatch: Node's own messages.
  assert.equal(failure(() => assert.throws(() => {}, { data: two })).message, 'Missing expected exception.');
  assert.match(failure(() => assert.throws(thrower, { message: 'mended' })).message, /Expected values to be strictly deep-equal/);
  const rejecter = async () => thrower();
  assert.equal((await rejection(() => assert.rejects(rejecter, { data: two }))).message, 'the error thrown has "data" Object{1 key}, expected Object{1 key}');
  await assert.rejects(rejecter, { data: oneAgain });
  assert.equal((await rejection(() => assert.rejects(Promise.resolve(), { data: two }))).message, 'Missing expected rejection.');
});

test('fail with two large values, ifError and match on a large value say one short line', () => {
  assert.equal(failure(() => /** @type {(a: unknown, b: unknown) => never} */ (legacy.fail)(one, two)).message, 'Object{1 key} != Object{1 key}');
  assert.equal(failure(() => /** @type {(a: unknown, b: unknown, m: undefined, o: string) => never} */ (legacy.fail)(one, two, undefined, 'strictEqual')).message, 'Object{1 key} strictEqual Object{1 key}');
  assert.equal(failure(() => assert.ifError(one)).message, 'ifError got unwanted exception: Object{1 key}');
  assert.equal(failure(() => assert.ifError(new Error('small'))).message, 'ifError got unwanted exception: small');
  assert.equal(failure(() => assert.match(/** @type {any} */ (one), /x/)).message, 'The "string" argument must be of type string. Received Object{1 key}');
  assert.equal(failure(() => assert.fail('plain')).message, 'plain');
});

test('named and namespace imports, Assert instances and the test context’s assert follow the wrap', (t) => {
  const deeply = /^expected Object\{1 key\}, got Object\{1 key\}/;
  assert.match(failure(() => namedDeepStrictEqual(one, two)).message, deeply);
  assert.match(failure(() => namedLegacyDeepEqual(one, two)).message, deeply);
  assert.match(failure(() => space.deepStrictEqual(one, two)).message, deeply);
  assert.match(failure(() => space.default.strict.deepEqual(one, two)).message, deeply);
  assert.match(failure(() => new legacy.Assert().deepStrictEqual(one, two)).message, deeply);
  assert.match(failure(() => new legacy.Assert({ strict: false }).deepEqual(one, two)).message, deeply);
  assert.match(failure(() => t.assert.deepStrictEqual(one, two)).message, deeply);
  assert.match(failure(() => t.assert.equal(one, oneAgain)).message, /^expected Object\{1 key\}, got Object\{1 key\}$/);
  // Node tells match from doesNotMatch, and rejects from doesNotReject, by its own functions: they still work.
  assert.match('abc', /b/);
  assert.doesNotMatch('abc', /d/);
  new legacy.Assert().match('abc', /b/);
});

test('the stack starts at the test’s own line, for a short failure and for Node’s own', () => {
  assert.match(firstFrame(failure(() => assert.deepStrictEqual(one, two))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => assert.deepStrictEqual({ a: 1 }, { a: 2 }))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => legacy.equal(1, 2))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => same(one, two))), /bounded-assert\.test\.mjs:/);
});

test('too large: a bounded walk that reads no getter and never throws', () => {
  assert.equal(tooLarge(null), false);
  assert.equal(tooLarge(12), false);
  assert.equal(tooLarge('x'.repeat(LIMITS.characters)), false);
  assert.equal(tooLarge('x'.repeat(LIMITS.characters + 1)), true);
  assert.equal(tooLarge({ size: 1, nested: { list: [1, 2, 3] } }), false);
  assert.equal(tooLarge(Array.from({ length: 10 }, (_, i) => i)), false);
  assert.equal(tooLarge(Array.from({ length: LIMITS.values + 1 }, (_, i) => i)), true, 'more values than the walk counts');
  assert.equal(tooLarge(new Array(LIMITS.items + 1)), true, 'a long array, even with holes');
  assert.equal(tooLarge(new Uint8Array(LIMITS.items + 1)), true);
  assert.equal(tooLarge(new Map(Array.from({ length: 300 }, (_, i) => [i, i]))), true);
  assert.equal(tooLarge(new Set([1, 2, 3])), false);
  /** @type {Record<string, unknown>} */
  const deep = {};
  let at = deep;
  for (let i = 0; i < LIMITS.depth; i += 1) at = /** @type {Record<string, unknown>} */ (at.inner = {});
  assert.equal(tooLarge(deep), true, 'an object at the depth bound');
  /** @type {Record<string, unknown>} */
  const cycle = { name: 'loop' };
  cycle.self = cycle;
  assert.equal(tooLarge(cycle), false, 'a small cycle is walked once');
  assert.equal(tooLarge(new Proxy({}, {})), true);
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  assert.equal(tooLarge(proxy), true);
  assert.equal(tooLarge({ inner: new Proxy({}, { ownKeys: () => { throw new Error('no keys'); } }) }), true);
  let reads = 0;
  const getter = Object.defineProperty({}, 'value', { enumerable: true, get: () => (reads += 1) });
  assert.equal(tooLarge(getter), true, 'an own getter: Node would run it to print it');
  assert.equal(reads, 0, 'the walk ran no getter');
  assert.equal(tooLarge(Promise.resolve(one)), true);
});

test('short names are bounded and made without printing the value', () => {
  assert.equal(nameOf(Array.from({ length: 1204 })), 'Array(1204)');
  assert.equal(nameOf(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, i]))), 'Object{12 keys}');
  assert.equal(nameOf(new Map([[1, 2]])), 'Map(1)');
  assert.equal(nameOf(new Float32Array(3)), 'Float32Array(3)');
  assert.equal(nameOf(Object.create(null)), '[Object: null prototype]{0 keys}');
  assert.equal(nameOf(new (class Thing { size = 1; })()), 'Thing{1 key}');
  assert.equal(nameOf(-0), '-0');
  assert.equal(nameOf(undefined), 'undefined');
  assert.equal(nameOf(new Proxy({}, {})), 'Proxy');
  assert.equal(nameOf(new RangeError('too far')), 'RangeError("too far")');
  assert.equal(nameOf(function size() {}), '[Function: size]');
  assert.equal(nameOf('x'.repeat(48_211)), `"${'x'.repeat(60)}…" (48,211 characters)`);
  assert.ok(nameOf({ ['k'.repeat(10_000)]: 1, constructor: 'x' }).length <= 80);
});

test('same() passes on the same value and names both shortly when they differ', () => {
  same(one, one);
  const error = failure(() => same(one, two, 'the graph'));
  assert.equal(error.message, 'the graph: expected Object{1 key}, got Object{1 key}');
  assert.equal(error.operator, 'same');
});
