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
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { nameOf, same, tooLarge } from './bounded-assert.mjs';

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
 * Runs a check that must fail and returns its error: an AssertionError, thrown in under 2,000 ms, with a message under
 * 400 characters, and the process grown by under 200 MB. A runaway failure takes seconds and gigabytes.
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
  assert.ok(ms < 2000, `the failure took ${ms.toFixed(1)} ms`);
  assert.ok(error.message.length < 400, `the message is ${error.message.length} characters long`);
  assert.ok(grew < 200, `the process grew by ${grew.toFixed(1)} MB`);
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
  assert.ok(ms < 2000, `the failure took ${ms.toFixed(1)} ms`);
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

test('an Assert instance’s own rejects, match and doesNotMatch are bounded, and the class is otherwise Node’s', async () => {
  const checker = new legacy.Assert();
  const rejecter = async () => {
    throw Object.assign(new Error('broke'), { data: one });
  };
  assert.equal((await rejection(() => checker.rejects(rejecter, { data: two }))).message, 'the error thrown has "data" Object{1 key}, expected Object{1 key}');
  assert.equal((await rejection(() => checker.rejects(Promise.resolve(), { data: two }))).message, 'Missing expected rejection.');
  assert.equal(failure(() => checker.match(/** @type {any} */ (one), /x/)).message, 'The "string" argument must be of type string. Received Object{1 key}');
  assert.equal(failure(() => checker.doesNotMatch('ab'.repeat(20_000), /a/)).message, `The input was expected to not match the regular expression /a/. Input: "${'ab'.repeat(30)}…" (40,000 characters)`);
  checker.match('abc', /b/);
  checker.doesNotMatch('abc', /d/);
  await checker.doesNotReject(Promise.resolve());
  // Node compares its own prototype functions by identity: they are untouched.
  for (const name of ['rejects', 'match', 'doesNotMatch']) assert.equal(/** @type {any} */ (legacy.Assert.prototype)[name][WRAPPED], undefined, name);
  assert.equal(legacy.Assert.name, 'Assert');
  assert.ok(checker instanceof legacy.Assert);
  assert.ok(checker.constructor === legacy.Assert);
  assert.ok(Object.getPrototypeOf(checker) === legacy.Assert.prototype);
  assert.ok(legacy.strict.Assert === legacy.Assert);
  // The same enumerable keys as an instance of Node's own class: the bounded functions are not enumerable.
  const Original = /** @type {any} */ (legacy.Assert)[WRAPPED];
  for (const options of [{ strict: false }, {}]) assert.deepEqual(Object.keys(new legacy.Assert(options)), Object.keys(new Original(options)));
  const Base = /** @type {typeof legacy.Assert} */ (/** @type {unknown} */ (legacy.Assert));
  class Mine extends /** @type {new (options?: object) => InstanceType<typeof legacy.Assert>} */ (Base) {}
  const mine = new Mine();
  assert.ok(mine instanceof Mine && mine instanceof legacy.Assert);
  assert.equal((await rejection(() => mine.rejects(rejecter, { data: two }))).message, 'the error thrown has "data" Object{1 key}, expected Object{1 key}');
  assert.throws(() => /** @type {any} */ (legacy.Assert)(), { code: 'ERR_CONSTRUCT_CALL_REQUIRED' });
});

test('the stack starts at the test’s own line, for a short failure and for Node’s own', () => {
  assert.match(firstFrame(failure(() => assert.deepStrictEqual(one, two))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => assert.deepStrictEqual({ a: 1 }, { a: 2 }))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => legacy.equal(1, 2))), /bounded-assert\.test\.mjs:/);
  assert.match(firstFrame(failure(() => same(one, two))), /bounded-assert\.test\.mjs:/);
});

test('too large: a bounded walk with bounds of 400 values, depth 8, 20,000 characters, 1,000 lines and 2,000 items', () => {
  assert.equal(tooLarge(null), false);
  assert.equal(tooLarge(12), false);
  assert.equal(tooLarge('x'.repeat(20_000)), false);
  assert.equal(tooLarge('x'.repeat(20_001)), true);
  assert.equal(tooLarge('a\n'.repeat(1_000)), false);
  assert.equal(tooLarge('a\n'.repeat(1_001)), true, 'more lines than the bound, in fewer characters');
  // Characters and lines are counted over the whole walk, together.
  assert.equal(tooLarge({ a: 'a\n'.repeat(600), b: 'b\n'.repeat(600) }), true);
  assert.equal(tooLarge(Array.from({ length: 5 }, () => 'line\n'.repeat(1_000))), true);
  assert.equal(tooLarge({ a: 'x'.repeat(12_000), b: 'y'.repeat(12_000) }), true);
  assert.equal(tooLarge({ size: 1, nested: { list: [1, 2, 3] } }), false);
  assert.equal(tooLarge(Array.from({ length: 399 }, (_, i) => i)), false, 'the array and 399 items: 400 values');
  assert.equal(tooLarge(Array.from({ length: 401 }, (_, i) => i)), true, 'more values than the walk counts');
  assert.equal(tooLarge(new Array(2_000)), false, 'holes show no value');
  assert.equal(tooLarge(new Array(2_001)), true, 'a long array, even of holes');
  assert.equal(tooLarge(new Uint8Array(2_001)), true);
  assert.equal(tooLarge(new Map(Array.from({ length: 300 }, (_, i) => [i, i]))), true);
  assert.equal(tooLarge(new Set([1, 2, 3])), false);
  /** @type {Record<string, unknown>} */
  const seven = {};
  let at = seven;
  for (let i = 0; i < 7; i += 1) at = /** @type {Record<string, unknown>} */ (at.inner = {});
  assert.equal(tooLarge(seven), false, 'an object at depth 7');
  /** @type {Record<string, unknown>} */
  const eight = {};
  at = eight;
  for (let i = 0; i < 8; i += 1) at = /** @type {Record<string, unknown>} */ (at.inner = {});
  assert.equal(tooLarge(eight), true, 'an object at depth 8');
  /** @type {Record<string, unknown>} */
  const cycle = { name: 'loop' };
  cycle.self = cycle;
  assert.equal(tooLarge(cycle), false, 'a small cycle is walked once');
  let reads = 0;
  const getter = Object.defineProperty({}, 'value', { enumerable: true, get: () => (reads += 1) });
  assert.equal(tooLarge(getter), true, 'an own getter: Node would run it to print it');
  assert.equal(reads, 0, 'the walk ran no getter');
  assert.equal(tooLarge(Promise.resolve(one)), true);
});

test('too large: an error by its message, stack, cause and errors; a buffer and a DataView by their bytes', () => {
  assert.equal(tooLarge(new Error('small')), false);
  assert.equal(tooLarge(new Error('x', { cause: one })), true, 'a large cause, though not enumerable');
  assert.equal(tooLarge(new AggregateError([one], 'many')), true, 'large errors, though not enumerable');
  assert.equal(tooLarge(new Error('\n'.repeat(1_001))), true, 'a message of many lines');
  assert.equal(tooLarge(new ArrayBuffer(2_000)), false);
  assert.equal(tooLarge(new ArrayBuffer(2_001)), true);
  assert.equal(tooLarge(new DataView(new ArrayBuffer(4_096), 0, 4)), true, 'a DataView prints the whole buffer it views');
  assert.equal(tooLarge(new DataView(new ArrayBuffer(16))), false);
});

test('too large: symbol descriptions, function names and constructor names count against 20,000 characters and 1,000 lines', () => {
  const lines = (/** @type {number} */ count) => 'a\n'.repeat(count);
  /** A class whose own name is `name`, as a printout shows it. */
  const named = (/** @type {string} */ name) => Object.defineProperty(class {}, 'name', { value: name });
  // A symbol: alone, as a value, and as a key (printed `[Symbol(description)]`).
  assert.equal(tooLarge(Symbol(lines(1_000))), false);
  assert.equal(tooLarge(Symbol(lines(1_001))), true);
  assert.equal(tooLarge(Symbol('x'.repeat(20_000))), false);
  assert.equal(tooLarge(Symbol('x'.repeat(20_001))), true);
  assert.equal(tooLarge({ s: Symbol(lines(1_001)) }), true);
  assert.equal(tooLarge([Symbol(lines(600)), Symbol(lines(600))]), true, 'counted together');
  assert.equal(tooLarge({ [Symbol(lines(1_001))]: 1 }), true);
  assert.equal(tooLarge(Object.defineProperty({}, Symbol(lines(1_001)), { value: 1, enumerable: false })), false, 'a key that is not printed');
  // A function's own name.
  assert.equal(tooLarge(Object.defineProperty(function () {}, 'name', { value: lines(1_000) })), false);
  assert.equal(tooLarge(Object.defineProperty(function () {}, 'name', { value: lines(1_001) })), true);
  assert.equal(tooLarge({ run: Object.defineProperty(() => {}, 'name', { value: 'x'.repeat(20_001) }) }), true);
  // A class, the class it extends, and an instance, printed under its constructor's name.
  const Long = named(lines(1_001));
  assert.equal(tooLarge(Long), true);
  assert.equal(tooLarge(class extends Long {}), true, '[class (anonymous) extends …]');
  assert.equal(tooLarge(new Long()), true);
  assert.equal(tooLarge({ inner: new Long() }), true);
  assert.equal(tooLarge(Object.create(Object.create(Long.prototype))), true, 'the constructor found along the prototypes');
  assert.equal(tooLarge(new (named(lines(1_000)))()), false);
  let reads = 0;
  const Got = class {
    static get name() {
      reads += 1;
      return 'Got';
    }
  };
  assert.equal(tooLarge(new Got()), true, 'a name from a getter cannot be known without running it');
  assert.equal(reads, 0, 'the walk ran no getter');
});

test('symbols, functions and classes with long names fail in one short line', () => {
  const lines = (/** @type {string} */ letter) => `${letter}\n`.repeat(15_000);
  const name = (/** @type {Function} */ fn, /** @type {string} */ text) => Object.defineProperty(fn, 'name', { value: text });
  // A name in a short line is escaped as a string is: a new line shows as \n.
  assert.match(failure(() => assert.strictEqual(Symbol(lines('a')), Symbol(lines('a')))).message, /^expected Symbol\(a\\na\\n.*…\), got Symbol\(a\\na\\n.*…\)$/);
  assert.match(failure(() => assert.deepStrictEqual({ s: Symbol(lines('a')) }, { s: Symbol(lines('a')) })).message, /^expected Object\{1 key\}, got Object\{1 key\}/);
  assert.match(failure(() => assert.strictEqual(name(function () {}, lines('a')), name(function () {}, lines('b')))).message, /^expected \[Function: b\\nb\\n.*…\], got \[Function: a\\na\\n.*…\]$/);
  const One = /** @type {new () => object} */ (name(class {}, lines('a')));
  const Two = /** @type {new () => object} */ (name(class {}, lines('b')));
  assert.match(failure(() => assert.strictEqual(One, Two)).message, /^expected \[Function: b\\nb\\n/);
  assert.match(failure(() => assert.deepStrictEqual(new One(), new Two())).message, /^expected b\\nb\\n.*…\{0 keys\}, got a\\na\\n.*…\{0 keys\}/);
  for (const message of [failure(() => assert.strictEqual(Symbol(lines('a')), Symbol(lines('a')))).message]) assert.ok(!message.includes('\n'), 'one line');
  for (const message of [failure(() => assert.deepStrictEqual(new One(), new Two())).message]) assert.ok(message.length < 400);
});

test('too large: a Symbol.toStringTag, own or inherited, data or getter, counts against 20,000 characters and 1,000 lines', () => {
  const lines = (/** @type {number} */ count) => 'a\n'.repeat(count);
  const tagged = (/** @type {string} */ tag) => Object.defineProperty({}, Symbol.toStringTag, { value: tag });
  assert.equal(tooLarge(tagged(lines(1_000))), false);
  assert.equal(tooLarge(tagged(lines(1_001))), true, 'an own tag, not enumerable');
  // Without a prototype nothing but the tag is counted (an ordinary object's constructor name, `Object`, counts too).
  const bare = (/** @type {string} */ tag) => Object.defineProperty(Object.create(null), Symbol.toStringTag, { value: tag });
  assert.equal(tooLarge(bare('x'.repeat(20_000))), false);
  assert.equal(tooLarge(bare('x'.repeat(20_001))), true);
  assert.equal(tooLarge(tagged('x'.repeat(20_000))), true, 'the tag and the name Object together');
  assert.equal(tooLarge(Object.create(tagged(lines(1_001)))), true, 'an inherited data tag');
  assert.equal(tooLarge({ inner: Object.create(tagged(lines(1_001))) }), true);
  let reads = 0;
  class Tagged {
    get [Symbol.toStringTag]() {
      reads += 1;
      return 'Tagged';
    }
  }
  assert.equal(tooLarge(new Tagged()), true, 'a tag from a getter of its own class cannot be known without running it');
  assert.equal(reads, 0, 'the walk ran no getter');
  // The language's own tag getters return short names: a typed array, an iterator.
  assert.equal(tooLarge(new Uint8Array(3)), false);
  assert.equal(tooLarge([1, 2].values()), false);
  assert.equal(tooLarge(new Map([[1, 2]])), false);
});

test('too large: every name along the prototypes, wherever Node would find the one it prints', () => {
  const long = 'a\n'.repeat(15_000);
  const Long = Object.defineProperty(class {}, 'name', { value: long });
  // The constructor 40 prototypes down.
  /** @type {object} */
  let deep = Long.prototype;
  for (let i = 0; i < 40; i += 1) deep = Object.create(deep);
  assert.equal(tooLarge(Object.create(deep)), true);
  // A first constructor the object is not an instance of (Node skips it and prints a deeper one).
  const skipped = Object.create(Object.defineProperty(Object.create(Long.prototype), 'constructor', { value: class Short {} }));
  assert.equal(tooLarge(skipped), true);
  // A class whose own name was deleted, so it takes its parent's.
  const Child = class extends Long {};
  Reflect.deleteProperty(Child, 'name');
  assert.equal(tooLarge(Child), true);
  assert.equal(tooLarge({ Child }), true);
  assert.equal(tooLarge(new Child()), true);
  // An own name of '' (Node moves on to the next named constructor).
  const Empty = Object.defineProperty(class extends Long {}, 'name', { value: '' });
  assert.equal(tooLarge(new Empty()), true);
  // A chain of 1,000 prototypes is too long to follow; 990 is not.
  const chain = (/** @type {number} */ steps) => {
    /** @type {object} */
    let at = {};
    for (let i = 1; i < steps; i += 1) at = Object.create(at);
    return at;
  };
  assert.equal(tooLarge(chain(990)), false);
  assert.equal(tooLarge(chain(1_000)), true);
});

test('ordinary values keep Node’s own verdicts and messages: small class instances and plain objects', () => {
  class Point {
    /** @param {number} x */
    constructor(x) {
      this.x = x;
    }
  }
  const points = Array.from({ length: 133 }, (_, i) => new Point(i));
  assert.equal(tooLarge(points), false);
  assert.equal(tooLarge(Array.from({ length: 399 }, (_, i) => i)), false);
  assert.equal(tooLarge({ size: 1, name: 'Glow', nested: { on: true } }), false);
  assert.equal(tooLarge(new Point(1)), false);
  const moved = points.slice();
  moved[70] = new Point(-1);
  for (const error of [
    failure(() => assert.deepStrictEqual(points, moved)),
    failure(() => assert.deepStrictEqual(new Point(1), new Point(2))),
    failure(() => assert.deepStrictEqual({ size: 1, name: 'Glow' }, { size: 2, name: 'Glow' })),
  ]) {
    assert.equal(error.generatedMessage, true);
    assert.match(error.message, /^Expected values to be strictly deep-equal/, 'Node’s own message');
  }
  assert.match(failure(() => assert.deepStrictEqual(new Point(1), new Point(2))).message, /Point \{/);
});

test('the shapes found in review, with 15,000-line tags and names, fail in one short line', () => {
  const long = (/** @type {string} */ letter) => `${letter}\n`.repeat(15_000);
  const ownTag = (/** @type {string} */ letter) => Object.defineProperty({}, Symbol.toStringTag, { value: long(letter) });
  const getterTag = (/** @type {string} */ letter) => {
    class Tagged {
      get [Symbol.toStringTag]() {
        return long(letter);
      }
    }
    return new Tagged();
  };
  const inheritedTag = (/** @type {string} */ letter) => Object.create(ownTag(letter));
  for (const make of [ownTag, getterTag, inheritedTag]) {
    assert.match(failure(() => assert.strictEqual(make('a'), make('b'))).message, /^expected .*, got /);
  }
  const named = (/** @type {string} */ letter) => Object.defineProperty(class {}, 'name', { value: long(letter) });
  const deep = (/** @type {string} */ letter) => {
    /** @type {object} */
    let at = named(letter).prototype;
    for (let i = 0; i < 40; i += 1) at = Object.create(at);
    return Object.create(at);
  };
  const skipped = (/** @type {string} */ letter) =>
    Object.create(Object.defineProperty(Object.create(named(letter).prototype), 'constructor', { value: class Short {} }));
  const deleted = (/** @type {string} */ letter) => {
    const Child = class extends named(letter) {};
    Reflect.deleteProperty(Child, 'name');
    return Child;
  };
  const empty = (/** @type {string} */ letter) => new (Object.defineProperty(class extends named(letter) {}, 'name', { value: '' }))();
  for (const make of [deep, skipped, deleted, (/** @type {string} */ letter) => ({ C: deleted(letter) }), (/** @type {string} */ letter) => new (deleted(letter))(), empty]) {
    assert.match(failure(() => assert.strictEqual(make('a'), make('b'))).message, /^expected .*, got /);
  }
});

test('too large: a proxy by its shape, and what cannot be read by the walk’s catch', async () => {
  assert.equal(tooLarge(new Proxy({}, {})), true);
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  assert.equal(tooLarge({ inner: proxy }), true, 'a revoked proxy inside a plain object');
  assert.equal(tooLarge({ inner: new Proxy({}, { ownKeys: () => { throw new Error('no keys'); } }) }), true, 'a throwing ownKeys');
  // Proxies are told by their shape before they are read. What reaches the catch is a value whose own property throws
  // when its descriptor is read: a module namespace whose exports are not yet set.
  const dir = mkdtempSync(path.join(tmpdir(), 'pop-ui-walk-'));
  try {
    const file = path.join(dir, 'early.mjs');
    writeFileSync(
      file,
      `import * as self from './early.mjs';\nimport { tooLarge } from ${JSON.stringify(new URL('./bounded-assert.mjs', import.meta.url).href)};\nexport const early = tooLarge({ inner: self });\nexport const later = () => tooLarge({ inner: self });\n`,
    );
    const module = await import(new URL(`file://${file}`).href);
    assert.equal(module.early, true, 'read before its exports were set: the catch says large');
    assert.equal(module.later(), false, 'the same namespace once set: two small exports');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('strings of many lines, errors and DataViews that pass the bounds fail in one short line', () => {
  assert.match(failure(() => assert.strictEqual('a\n'.repeat(5_000), 'b\n'.repeat(5_000))).message, /^expected "b\\nb\\n.*" \(10,000 characters\), got "a\\na\\n/);
  const five = (/** @type {string} */ letter) => Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`s${i}`, `${letter}\n`.repeat(1_000)]));
  assert.equal(failure(() => assert.deepStrictEqual(five('a'), five('b'))).message, 'expected Object{5 keys}, got Object{5 keys} (not deeply equal; too large to print, so compare a smaller part to see where)');
  assert.equal(failure(() => assert.strictEqual(new Error('x', { cause: one }), new Error('x', { cause: two }))).message, 'expected Error("x"), got Error("x")');
  assert.match(failure(() => assert.deepStrictEqual(new Error('\n'.repeat(15_000)), new Error('x\n'.repeat(15_000)))).message, /^expected Error\("x\\nx\\n/);
  const view = (/** @type {number} */ fill) => new DataView(new Uint8Array(4 * 1024 * 1024).fill(fill).buffer);
  assert.equal(failure(() => assert.deepStrictEqual(view(1), view(2))).message, 'expected DataView{0 keys}, got DataView{0 keys} (not deeply equal; too large to print, so compare a smaller part to see where)');
});

const WRAPPED = Symbol.for('pop-ui.bounded-assert');
/** Node's own function from under the wrap. */
const nodeOwn = (/** @type {Function} */ fn) => /** @type {(...args: unknown[]) => unknown} */ (/** @type {any} */ (fn)[WRAPPED]);
/** 'pass' or 'fail': how a check ended. */
function outcome(/** @type {() => unknown} */ check) {
  try {
    check();
    return 'pass';
  } catch (error) {
    if (error instanceof assert.AssertionError) return 'fail';
    throw error;
  }
}
const numbers450 = () => Array.from({ length: 450 }, (_, i) => i);
const holey = () => {
  const list = numbers450();
  delete list[7];
  return list;
};
const at7 = (/** @type {unknown} */ value) => {
  const list = /** @type {unknown[]} */ (numbers450());
  list[7] = value;
  return list;
};
class List extends Array {}
const mark = Symbol('mark');

test('the deep verdict on a large pair is Node’s own on the whole pair: no pass where Node fails, no fail where it passes', () => {
  /** @type {Array<[string, unknown, unknown]>} */
  const pairs = [
    ['an extra non-index property', Object.assign(numbers450(), { extra: 1 }), numbers450()],
    ['a hole against undefined', holey(), at7(undefined)],
    ['a hole against null', holey(), at7(null)],
    ['a subclass of Array', List.from(numbers450()), numbers450()],
    ['a symbol key', Object.assign(numbers450(), { [mark]: 1 }), numbers450()],
    ['the same, nested', { list: Object.assign(numbers450(), { extra: 1 }) }, { list: numbers450() }],
    ['equal arrays', numbers450(), numbers450()],
    ['an item that differs', at7(-1), numbers450()],
  ];
  for (const [label, actual, expected] of pairs) {
    const strict = isDeepStrictEqual(actual, expected) ? 'pass' : 'fail';
    const loose = outcome(() => nodeOwn(legacy.deepEqual)(actual, expected, 'a verdict'));
    assert.equal(outcome(() => assert.deepStrictEqual(actual, expected)), strict, `deepStrictEqual, ${label}`);
    assert.equal(outcome(() => assert.notDeepStrictEqual(actual, expected)), strict === 'pass' ? 'fail' : 'pass', `notDeepStrictEqual, ${label}`);
    assert.equal(outcome(() => legacy.deepEqual(actual, expected)), loose, `deepEqual, ${label}`);
    assert.equal(outcome(() => legacy.notDeepEqual(actual, expected)), loose === 'pass' ? 'fail' : 'pass', `notDeepEqual, ${label}`);
    const thrower = () => {
      throw Object.assign(new Error('x'), { list: actual });
    };
    assert.equal(outcome(() => assert.throws(thrower, { list: expected })), strict, `throws, ${label}`);
  }
  assert.equal(
    failure(() => assert.deepStrictEqual(Object.assign(numbers450(), { extra: 1 }), numbers450())).message,
    'the arrays differ in something other than their items: a hole, an extra property, a symbol key or their prototype (both have 450 items)',
  );
  assert.equal(failure(() => assert.deepStrictEqual(at7(-1), numbers450())).message, 'the arrays differ at index 7: expected 7, got -1 (got 450 items, expected 450)');
});

test('partialDeepStrictEqual on a large pair: decided for plain objects and arrays, and failing closed for any other shape', () => {
  const closed = /: too large to compare in part without printing: assert on the parts$/;
  const bigMap = new Map(Array.from({ length: 300 }, (_, i) => [i, i]));
  const bigSet = new Set(numbers450());
  const bytes = new Uint8Array(2_001).map((_, i) => i % 256);
  /** @type {Array<[string, unknown, unknown]>} */
  const shapes = [
    ['a large Map against a one-entry subset', bigMap, new Map([[3, 3]])],
    ['a large Set against a one-item subset', bigSet, new Set([3])],
    ['Uint8Array(2001) against Uint8Array(3)', bytes, bytes.slice(0, 3)],
    ['a Buffer against a Uint8Array', Buffer.from(bytes), new Uint8Array(bytes)],
    ['a differing symbol key', Object.assign({ list: numbers450() }, { [mark]: 1 }), { [mark]: 2 }],
    ['arrays with an extra property', Object.assign(numbers450(), { extra: 1 }), Object.assign([0, 1], { extra: 2 })],
    ['arrays with a hole', holey(), [6, 8]],
  ];
  for (const [label, actual, expected] of shapes) {
    const error = failure(() => assert.partialDeepStrictEqual(actual, expected));
    assert.match(error.message, closed, label);
  }
  /** @type {Array<[string, unknown, unknown]>} */
  const plain = [
    ['Dates with different times', { list: numbers450(), when: new Date(1) }, { when: new Date(2) }],
    ['RegExps with different flags', { list: numbers450(), pattern: /a/g }, { pattern: /a/i }],
    ['Errors with different messages', { list: numbers450(), error: new Error('one') }, { error: new Error('two') }],
    ['a subset of keys', { list: numbers450(), size: 1, nested: { a: 1, b: 2 } }, { nested: { b: 2 } }],
    ['items in order', numbers450(), [3, 10, 400]],
    ['items out of order', numbers450(), [10, 3]],
    ['a missing key', { list: numbers450() }, { gone: 1 }],
    ['the same, nested in plain arrays', { rows: [numbers450(), numbers450()] }, { rows: [[1, 2]] }],
  ];
  for (const [label, actual, expected] of plain) {
    const node = outcome(() => nodeOwn(assert.partialDeepStrictEqual)(actual, expected));
    assert.equal(outcome(() => assert.partialDeepStrictEqual(actual, expected)), node, label);
  }
  assert.equal(failure(() => assert.partialDeepStrictEqual({ list: numbers450(), when: new Date(1) }, { when: new Date(2) })).message, 'at the key "when": expected Date{0 keys}, got Date{0 keys}');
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
  assert.equal(nameOf({ [Symbol('only')]: 1 }), 'Object{1 key}', 'a symbol key is a key a printout shows');
});

test('same() passes on the same value and names both shortly when they differ', () => {
  same(one, one);
  const error = failure(() => same(one, two, 'the graph'));
  assert.equal(error.message, 'the graph: expected Object{1 key}, got Object{1 key}');
  assert.equal(error.operator, 'same');
});
