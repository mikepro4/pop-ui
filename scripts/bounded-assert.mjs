// Bounded assertions: a failed assertion on a value too large to print says one short line.
//
// Why. When `assert.strictEqual(a, b)` or `assert.deepStrictEqual(a, b)` fails, Node writes the failure by printing
// both values in full (every level, getters read, custom printing off) and comparing the two printouts line by line.
// The comparison keeps a copy of its working buffer at every step, in memory outside the JavaScript heap, where
// `--max-old-space-size` does not reach. A DOM element reaches its document, its window and the React tree hung on
// it, so the printouts are enormous: such a test process grows by gigabytes a second. Passing a message does not
// help (Node still adds the diff for the strict forms). Large plain values do the same: an array of 50,000 numbers
// against the same array reversed passes 2 GB in under a second.
//
// What. This file wraps the functions of `node:assert` and `node:assert/strict` that print values when they fail.
// When either value is too large to print (`tooLarge`: a DOM node, window or event, a React element or fiber, or any
// value whose bounded walk reaches LIMITS), the wrap decides the assertion itself, without printing. The verdict is
// always Node's own on the whole pair: identity for the equal forms (`==` for the loose pair), and for the deep forms
// `util.isDeepStrictEqual`, or Node's loose deepEqual given a message (which then writes no printout). Two arrays are
// read item by item only afterwards, to name in the message the first index that differs. Node has no partial
// comparison that prints nothing, so partialDeepStrictEqual on a large pair is decided here for plain objects and
// plain arrays only, and fails with one plain line for any other shape: it never passes what it cannot decide. A
// failure throws an AssertionError made from a short message only, naming each side in a few bounded words:
//   expected <button #two .primary>, got <button #one .primary>
//   the arrays differ at index 25000: expected -1, got 25000 (got 50000 items, expected 50000)
// Small values go to Node's own function untouched, so an ordinary failure keeps Node's own message and diff.
//
// What the walk counts: every value it meets up to the bounds; every string and symbol description, keys (symbols
// included), an error's message and stack, every name along a function's prototypes, and every constructor's names
// and `Symbol.toStringTag` along an object's prototypes. It cannot foresee everything Node prints. What it misses is
// caught by the runner's memory caps, which is why the caps stay. One such gap is known: an AssertionError that a
// test builds itself with large `actual` and `expected` and a strict operator still prints both (the class is not
// replaced: others compare it by identity).
//
// It is a preload: scripts/test.mjs passes `--import` with this file to every test process, so every test file is
// covered, whatever it imports. src/react/safe-assert.test-helper.ts imports it too, so a DOM test run by hand is
// covered as well. Named imports (`import { equal } from 'node:assert'`) are copies taken when the module is first
// imported; `syncBuiltinESMExports()` brings them up to date after the wrap.
//
// `same(actual, expected, message?)` is the plain way to say "these two are the same value".

import assert from 'node:assert';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, types } from 'node:util';

/**
 * Where the walk stops: reaching any of these makes a value too large to print. Characters and lines are counted over
 * every string the walk meets, together: Node's diff grows with the square of the printout's lines.
 */
export const LIMITS = Object.freeze({ values: 400, depth: 8, characters: 20_000, lines: 1_000, items: 2_000 });

/** The longest a short name of one side may be. */
const NAME_MAX = 80;
const TEXT_MAX = 60;
const LARGE = Symbol('large');
const NOTHING = Symbol('nothing');
const WRAPPED = Symbol.for('pop-ui.bounded-assert');
const HERE = [import.meta.url, fileURLToPath(import.meta.url)];

/** @typedef {(this: unknown, ...args: unknown[]) => unknown} Fn */
/** @typedef {'node' | 'window' | 'event' | 'React element' | 'React fiber' | 'proxy'} Kind */

const typedLength = /** @type {(this: unknown) => number} */ (Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), 'length')?.get);
const mapSize = /** @type {(this: unknown) => number} */ (Object.getOwnPropertyDescriptor(Map.prototype, 'size')?.get);
const setSize = /** @type {(this: unknown) => number} */ (Object.getOwnPropertyDescriptor(Set.prototype, 'size')?.get);
const bufferLength = /** @type {(this: unknown) => number} */ (Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength')?.get);
const viewBuffer = /** @type {(this: unknown) => unknown} */ (Object.getOwnPropertyDescriptor(DataView.prototype, 'buffer')?.get);

/**
 * What the walk has counted: characters and lines of the strings a printout would show, and, for this walk only, the
 * names already read from each function (null when a name cannot be known without running a getter).
 * @typedef {{ characters: number, lines: number }} Cost
 * @typedef {Cost & { names: Map<object, Cost | null> }} Budget
 */

/** Steps along a prototype chain before it counts as too large: chains this long are not written by hand. */
const STEPS = 1_000;

/**
 * The built-in prototypes whose `Symbol.toStringTag` is a getter of the language's own, which returns a short name:
 * %TypedArray%.prototype (a typed array's own kind) and Iterator.prototype. Any other getter is never run.
 */
const BUILT_IN_TAGS = new Set(
  [Object.getPrototypeOf(Uint8Array.prototype), /** @type {any} */ (globalThis).Iterator?.prototype].filter(
    (proto) => Reflect.getOwnPropertyDescriptor(proto ?? {}, Symbol.toStringTag)?.get,
  ),
);

const newBudget = () => /** @type {Budget} */ ({ characters: 0, lines: 0, names: new Map() });

/** The characters and lines of a string. */
function costOf(/** @type {string} */ text) {
  let lines = 0;
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) lines += 1;
  return { characters: text.length, lines };
}

/** Adds a cost to the budget; true when the budget is spent. */
function spendCost(/** @type {Budget} */ budget, /** @type {Cost} */ cost) {
  budget.characters += cost.characters;
  budget.lines += cost.lines;
  return budget.characters > LIMITS.characters || budget.lines > LIMITS.lines;
}

/** Counts a string the printout would show against the budget; true when the budget is spent. */
function spend(/** @type {Budget} */ budget, /** @type {string} */ text) {
  budget.characters += text.length;
  if (budget.characters > LIMITS.characters) return true;
  for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) budget.lines += 1;
  return budget.lines > LIMITS.lines;
}

/** Counts a symbol's description, which a printout shows as `Symbol(description)`, as a value or as a key. */
const spendSymbol = (/** @type {Budget} */ budget, /** @type {symbol} */ symbol) => spend(budget, symbol.description ?? '');

/**
 * Every name a printout could show for a function: each own `name` along the function's prototype chain, read
 * through descriptors (Node prints the first it finds, and a class the one it extends). Counting them all is more
 * than Node prints, so no rule of Node's for which one it picks can get past it. Null when a name comes from a
 * getter, a proxy is met or the chain is endless.
 */
function namesOf(/** @type {Budget} */ budget, /** @type {object} */ fn) {
  const known = budget.names.get(fn);
  if (known !== undefined) return known;
  /** @type {Cost | null} */
  let cost = { characters: 0, lines: 0 };
  /** @type {object | null} */
  let at = fn;
  for (let step = 0; at !== null; step += 1) {
    if (step >= STEPS || types.isProxy(at)) {
      cost = null;
      break;
    }
    const described = Reflect.getOwnPropertyDescriptor(at, 'name');
    if (described?.get) {
      cost = null;
      break;
    }
    if (typeof described?.value === 'string') {
      const own = costOf(described.value);
      cost.characters += own.characters;
      cost.lines += own.lines;
    }
    at = Object.getPrototypeOf(at);
  }
  budget.names.set(fn, cost);
  return cost;
}

/** Counts a function's names (`[Function: name]`, `[class name extends Other]`); true when too large. */
function spendFunction(/** @type {Budget} */ budget, /** @type {object} */ fn) {
  const cost = namesOf(budget, fn);
  return cost === null || spendCost(budget, cost);
}

/**
 * Counts what a printout shows before an object's braces: the name of its constructor (`Thing {`) and its
 * `Symbol.toStringTag` (`Object [tag] {`). Node looks for each along the object's prototypes, with rules of its own
 * (it skips a constructor the object is not an instance of, or one with an empty name). This counts every
 * `constructor`'s names and every tag along the whole chain, the object itself included, read through descriptors:
 * more than Node prints, never less. A tag from a getter is too large unless the getter is the language's own.
 */
function spendPrefix(/** @type {Budget} */ budget, /** @type {object} */ object) {
  /** @type {object | null} */
  let at = object;
  for (let step = 0; at !== null; step += 1) {
    if (step >= STEPS || types.isProxy(at)) return true;
    const maker = Reflect.getOwnPropertyDescriptor(at, 'constructor')?.value;
    if (typeof maker === 'function' && spendFunction(budget, maker)) return true;
    const tag = Reflect.getOwnPropertyDescriptor(at, Symbol.toStringTag);
    if (tag?.get && !BUILT_IN_TAGS.has(at)) return true;
    if (typeof tag?.value === 'string' && spend(budget, tag.value)) return true;
    at = Object.getPrototypeOf(at);
  }
  return false;
}

/** Counts a buffer's bytes, which a printout shows as three characters each, or says it is too large. */
function spendBuffer(/** @type {Budget} */ budget, /** @type {unknown} */ buffer) {
  if (!types.isArrayBuffer(buffer)) return true;
  const bytes = bufferLength.call(buffer);
  budget.characters += 3 * bytes;
  return bytes > LIMITS.items || budget.characters > LIMITS.characters;
}

const isObject = (/** @type {unknown} */ value) => (typeof value === 'object' && value !== null) || typeof value === 'function';

/**
 * The kinds that are too large to print however few properties they show: told by their shape, not by `instanceof`,
 * so a node, a window or an event of any DOM (any happy-dom window, a browser's) is known. `in` runs no getter.
 */
function kindOf(/** @type {unknown} */ value) {
  if (!isObject(value)) return undefined;
  const object = /** @type {object} */ (value);
  if (types.isProxy(object)) return /** @type {Kind} */ ('proxy');
  if (typeof object === 'function') return undefined;
  if ('nodeType' in object && 'nodeName' in object) return /** @type {Kind} */ ('node');
  if ('document' in object && 'navigator' in object) return /** @type {Kind} */ ('window');
  if ('type' in object && 'target' in object && 'preventDefault' in object) return /** @type {Kind} */ ('event');
  if ('$$typeof' in object) return /** @type {Kind} */ ('React element');
  if ('stateNode' in object && 'memoizedProps' in object) return /** @type {Kind} */ ('React fiber');
  return undefined;
}

/**
 * The values a printout of `object` would show one level down (own enumerable properties, the entries of a Map or a
 * Set, an error's cause and its errors), read through descriptors so no getter runs; or LARGE when the object is
 * large by itself. The strings it shows (keys, symbol keys' descriptions, an error's message and stack, a function's
 * names, the names of the constructors and the tags along its prototypes) are counted against the budget.
 */
function childrenOf(/** @type {object} */ object, /** @type {Budget} */ budget) {
  if (kindOf(object) !== undefined) return LARGE;
  if (typeof object === 'function' && spendFunction(budget, object)) return LARGE;
  if (spendPrefix(budget, object)) return LARGE;
  // A settled promise prints its value, which cannot be read here.
  if (types.isPromise(object)) return LARGE;
  if (Array.isArray(object) && object.length > LIMITS.items) return LARGE;
  if (types.isTypedArray(object) && typedLength.call(object) > LIMITS.items) return LARGE;
  // An ArrayBuffer prints its bytes; a DataView prints the whole buffer it views, however little of it that is.
  if (types.isArrayBuffer(object) && spendBuffer(budget, object)) return LARGE;
  if (types.isDataView(object) && spendBuffer(budget, viewBuffer.call(object))) return LARGE;
  if (types.isSharedArrayBuffer(object)) return LARGE;
  /** @type {unknown[]} */
  const values = [];
  if (types.isNativeError(object)) {
    // An error prints its stack (with its message) and, though they are not enumerable, its cause and its errors.
    for (const key of ['message', 'stack']) {
      const described = Reflect.getOwnPropertyDescriptor(object, key);
      // V8 keeps the stack as an accessor of its own, which formats the frames it already holds.
      const text = described && 'value' in described ? described.value : described?.get?.call(object);
      if (typeof text === 'string' && spend(budget, text)) return LARGE;
    }
    for (const key of ['cause', 'errors']) {
      const described = Reflect.getOwnPropertyDescriptor(object, key);
      if (!described || described.enumerable) continue;
      if (described.get) return LARGE;
      values.push(described.value);
    }
  }
  if (types.isMap(object)) {
    if (mapSize.call(object) > LIMITS.items) return LARGE;
    Map.prototype.forEach.call(object, (value, key) => void values.push(key, value));
  } else if (types.isSet(object)) {
    if (setSize.call(object) > LIMITS.items) return LARGE;
    Set.prototype.forEach.call(object, (value) => void values.push(value));
  }
  for (const key of Reflect.ownKeys(object)) {
    const described = Reflect.getOwnPropertyDescriptor(object, key);
    if (!described?.enumerable) continue;
    if (typeof key === 'string' ? spend(budget, key) : spendSymbol(budget, key)) return LARGE;
    // Node prints an own getter's result, which cannot be known without running it.
    if (described.get) return LARGE;
    if ('value' in described) values.push(described.value);
    if (values.length > LIMITS.values) return LARGE;
  }
  return values;
}

/**
 * True when Node's printout of `value` could be too large to diff: a DOM node, window or event, a React element or
 * fiber, a proxy; or a value whose walk, breadth first over what a printout shows, meets more than LIMITS.values
 * values, an object at LIMITS.depth, strings of more than LIMITS.characters characters or LIMITS.lines lines in all,
 * an array, a typed array, a Map, a Set or a buffer of over LIMITS.items items, or anything it cannot read.
 * Primitives, small objects and short arrays are not.
 */
export function tooLarge(/** @type {unknown} */ value) {
  const budget = newBudget();
  if (typeof value === 'string') return spend(budget, value);
  if (typeof value === 'symbol') return spendSymbol(budget, value);
  if (!isObject(value)) return false;
  try {
    const start = /** @type {object} */ (value);
    const seen = new Set([start]);
    /** @type {Array<[object, number]>} */
    const queue = [[start, 0]];
    let count = 1;
    for (let at = 0; at < queue.length; at += 1) {
      const [object, depth] = /** @type {[object, number]} */ (queue[at]);
      const children = childrenOf(object, budget);
      if (children === LARGE) return true;
      for (const child of children) {
        count += 1;
        if (count > LIMITS.values) return true;
        if (typeof child === 'string' || typeof child === 'symbol') {
          if (typeof child === 'string' ? spend(budget, child) : spendSymbol(budget, child)) return true;
          continue;
        }
        if (!isObject(child) || seen.has(/** @type {object} */ (child))) continue;
        if (depth + 1 >= LIMITS.depth) return true;
        seen.add(/** @type {object} */ (child));
        queue.push([/** @type {object} */ (child), depth + 1]);
      }
    }
    return false;
  } catch {
    // A revoked proxy, a throwing `ownKeys` or anything else that cannot be read is not printed either.
    return true;
  }
}

const clip = (/** @type {string} */ text, max = TEXT_MAX) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
/** A name to show inside a short line: escaped as JSON escapes a string (a new line as `\\n`), then clipped. */
const escaped = (/** @type {string} */ text, max = TEXT_MAX) => clip(JSON.stringify(text).slice(1, -1), max);

/** Reads a property of a DOM or React value (whose getters are its own API); a getter that throws gives undefined. */
function get(/** @type {object} */ object, /** @type {string} */ key) {
  try {
    return /** @type {Record<string, unknown>} */ (object)[key];
  } catch {
    return undefined;
  }
}

/** The name of an object's constructor, read through descriptors: `Object`, `Array`, `Map`, a class's name. */
function constructorName(/** @type {object} */ object) {
  const proto = Object.getPrototypeOf(object);
  if (proto === null) return '[Object: null prototype]';
  if (types.isProxy(proto)) return 'Object';
  const maker = Object.getOwnPropertyDescriptor(proto, 'constructor')?.value;
  const name = typeof maker === 'function' ? Object.getOwnPropertyDescriptor(maker, 'name')?.value : undefined;
  return typeof name === 'string' && name !== '' ? escaped(name, 30) : 'Object';
}

function typeName(/** @type {unknown} */ type) {
  if (typeof type === 'string') return escaped(type, 30);
  if (typeof type === 'function' || (typeof type === 'object' && type !== null)) {
    const own = get(type, 'displayName') ?? get(type, 'name');
    return typeof own === 'string' && own !== '' ? escaped(own, 30) : 'anonymous';
  }
  return String(type);
}

function nodeName(/** @type {object} */ node) {
  const type = get(node, 'nodeType');
  if (type === 1) {
    const tag = String(get(node, 'localName') ?? get(node, 'nodeName')).toLowerCase();
    const id = get(node, 'id');
    const getAttribute = get(node, 'getAttribute');
    let classes = '';
    try {
      classes = typeof getAttribute === 'function' ? String(getAttribute.call(node, 'class') ?? '') : '';
    } catch {
      // A node without attributes is named by its tag alone.
    }
    const first = classes.trim().split(/\s+/)[0];
    return `<${clip(tag, 30)}${typeof id === 'string' && id ? ` #${clip(id, 30)}` : ''}${first ? ` .${clip(first, 30)}` : ''}>`;
  }
  if (type === 3 || type === 8) return `<${String(get(node, 'nodeName'))} ${JSON.stringify(clip(String(get(node, 'data') ?? ''), 16))}>`;
  return `<${clip(String(get(node, 'nodeName')), 30)}>`;
}

/** A few words for an object: `<button #one .primary>`, `Array(1204)`, `Object{12 keys}`, `Map(3)`. */
function objectName(/** @type {object} */ object) {
  const kind = kindOf(object);
  if (kind === 'proxy') return 'Proxy';
  if (kind === 'node') return nodeName(object);
  if (kind === 'window') return '<window>';
  if (kind === 'event') return `<${clip(String(get(object, 'type')), 30)} event>`;
  if (kind === 'React element') return `<React element ${typeName(get(object, 'type'))}>`;
  if (kind === 'React fiber') return `<React fiber ${typeName(get(object, 'type'))}>`;
  if (typeof object === 'function') {
    const name = Object.getOwnPropertyDescriptor(object, 'name')?.value;
    return `[Function: ${typeof name === 'string' && name !== '' ? escaped(name, 30) : '(anonymous)'}]`;
  }
  const maker = constructorName(object);
  if (Array.isArray(object)) return `${maker}(${object.length})`;
  if (types.isTypedArray(object)) return `${maker}(${typedLength.call(object)})`;
  if (types.isMap(object)) return `${maker}(${mapSize.call(object)})`;
  if (types.isSet(object)) return `${maker}(${setSize.call(object)})`;
  if (types.isPromise(object)) return 'Promise';
  if (types.isNativeError(object)) {
    const message = Object.getOwnPropertyDescriptor(object, 'message')?.value;
    return `${maker}(${typeof message === 'string' ? JSON.stringify(clip(message, 40)) : ''})`;
  }
  // The keys a printout shows: own enumerable ones, symbols included.
  const keys = Reflect.ownKeys(object).filter((key) => Reflect.getOwnPropertyDescriptor(object, key)?.enumerable).length;
  return `${maker}{${keys.toLocaleString('en-US')} key${keys === 1 ? '' : 's'}}`;
}

/** A string in quotes, escaped as JSON, and cut at TEXT_MAX characters inside the quotes (escapes can lengthen it). */
function quote(/** @type {string} */ text, /** @type {boolean} */ cut) {
  let inside = JSON.stringify(text).slice(1, -1);
  if (inside.length > TEXT_MAX) {
    inside = inside.slice(0, TEXT_MAX);
    cut = true;
  }
  return `"${inside}${cut ? '…' : ''}"`;
}

/**
 * A short name for any value, bounded in length and never made by printing the value: `"first 60 characters…"
 * (48,211 characters)`, `null`, `-0`, `Array(1204)`, `<button #one .primary>`.
 */
export function nameOf(/** @type {unknown} */ value) {
  try {
    switch (typeof value) {
      case 'string':
        return value.length <= TEXT_MAX ? quote(value, false) : `${quote(value.slice(0, TEXT_MAX), true)} (${value.length.toLocaleString('en-US')} characters)`;
      case 'number':
        return Object.is(value, -0) ? '-0' : String(value);
      case 'bigint':
        return clip(`${value}n`);
      case 'symbol':
        return `Symbol(${escaped(value.description ?? '', 40)})`;
      case 'object':
      case 'function':
        return value === null ? 'null' : clip(objectName(value), NAME_MAX);
      default:
        return String(value);
    }
  } catch {
    return 'a value that cannot be read';
  }
}

// The real functions, kept before anything is wrapped. In Node, `assert.equal` is `Assert.prototype.equal` and
// `assert.strict.equal` is `assert.strictEqual`: a function's meaning is told by which real function it is.
const foundAssert = /** @type {any} */ (assert).Assert;
// The original class, from under the bound one when this file is loaded a second time.
const AssertClass = /** @type {(Function & { prototype: Record<string, unknown> }) | undefined} */ (foundAssert?.[WRAPPED] ?? foundAssert);
// A second copy of this file (reached by another path) finds the functions wrapped, and takes the real ones from under
// the wraps.
const realOf = (/** @type {string} */ name) => {
  const found = /** @type {Fn & { [WRAPPED]?: Fn }} */ (/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (assert))[name]);
  return /** @type {Fn} */ (found?.[WRAPPED] ?? found);
};
const real = {
  equal: realOf('equal'),
  notEqual: realOf('notEqual'),
  strictEqual: realOf('strictEqual'),
  notStrictEqual: realOf('notStrictEqual'),
  deepEqual: realOf('deepEqual'),
  notDeepEqual: realOf('notDeepEqual'),
  deepStrictEqual: realOf('deepStrictEqual'),
  notDeepStrictEqual: realOf('notDeepStrictEqual'),
  partialDeepStrictEqual: realOf('partialDeepStrictEqual'),
  throws: realOf('throws'),
  rejects: realOf('rejects'),
  fail: realOf('fail'),
  ifError: realOf('ifError'),
  match: realOf('match'),
  doesNotMatch: realOf('doesNotMatch'),
};

/** Removes this file's lines from an error's stack, so it starts at the line of the test that asserted. */
function trim(/** @type {unknown} */ error) {
  if (typeof error !== 'object' || error === null) return error;
  try {
    const stack = /** @type {{ stack?: unknown }} */ (error).stack;
    if (typeof stack !== 'string') return error;
    const kept = stack.split('\n').filter((line) => !(/^\s+at /.test(line) && HERE.some((here) => line.includes(here))));
    /** @type {{ stack?: unknown }} */ (error).stack = kept.join('\n');
  } catch {
    // A frozen error keeps its stack as it is.
  }
  return error;
}

/** Calls Node's own function, and takes this file's frames out of the stack of what it throws. */
function callReal(/** @type {Fn} */ fn, /** @type {unknown} */ self, /** @type {unknown[]} */ args) {
  try {
    return Reflect.apply(fn, self, args);
  } catch (error) {
    throw trim(error);
  }
}

/**
 * Throws a short AssertionError, made from a message only: Node neither prints the values nor writes a diff. The test's
 * own message comes first; an Error given as the message is thrown as it is, as Node does.
 */
function fail(/** @type {string} */ why, /** @type {unknown} */ message, /** @type {string} */ operator, /** @type {Function | undefined} */ from) {
  if (message instanceof Error) throw message;
  const given = message !== undefined && message !== null;
  const text = given ? `${clip(String(message), 200)}: ${why}` : why;
  // With a strict operator Node would add a diff to a message; the operator is set only afterwards, for a reader.
  const error = new assert.AssertionError(from ? { message: text, stackStartFn: from } : { message: text });
  error.operator = operator;
  error.generatedMessage = !given;
  throw trim(error);
}

const sentinel = 'bounded-assert: a verdict without a message';

/** Node's loose deep verdict. With a message, a failed loose deepEqual writes only that message: no printout, no diff. */
function looseDeepEqual(/** @type {unknown} */ actual, /** @type {unknown} */ expected) {
  try {
    real.deepEqual(actual, expected, sentinel);
    return true;
  } catch (error) {
    if (error instanceof assert.AssertionError && error.message === sentinel) return false;
    throw error;
  }
}

/** Node's partial verdict, for two values small enough to print. */
function smallPartial(/** @type {unknown} */ actual, /** @type {unknown} */ expected) {
  try {
    real.partialDeepStrictEqual(actual, expected);
    return true;
  } catch (error) {
    if (error instanceof assert.AssertionError) return false;
    throw error;
  }
}

const plainly = (/** @type {unknown} */ actual, /** @type {unknown} */ expected) => `expected ${nameOf(expected)}, got ${nameOf(actual)}`;

function notDeeply(/** @type {unknown} */ actual, /** @type {unknown} */ expected) {
  const got = nameOf(actual);
  const want = nameOf(expected);
  return `expected ${want}, got ${got}${got === want ? ' (not deeply equal; too large to print, so compare a smaller part to see where)' : ''}`;
}

const items = (/** @type {number} */ count) => `${count} item${count === 1 ? '' : 's'}`;

/**
 * For the message only, once Node's verdict on the whole pair is known: the first index where two arrays' items
 * differ, or undefined when no item does.
 */
function arraysDiffer(/** @type {unknown[]} */ actual, /** @type {unknown[]} */ expected, /** @type {(a: unknown, b: unknown) => boolean} */ agree) {
  const shared = Math.min(actual.length, expected.length);
  let at = -1;
  for (let i = 0; i < shared && at === -1; i += 1) if (!agree(actual[i], expected[i])) at = i;
  if (at === -1 && actual.length !== expected.length) at = shared;
  if (at === -1) return undefined;
  const want = at < expected.length ? nameOf(expected[at]) : 'nothing';
  const got = at < actual.length ? nameOf(actual[at]) : 'nothing';
  return `the arrays differ at index ${at}: expected ${want}, got ${got} (got ${items(actual.length)}, expected ${expected.length})`;
}

/**
 * The deep verdict when a side is large. The verdict is always Node's own comparison of the whole pair, which prints
 * nothing: `util.isDeepStrictEqual`, or the loose deepEqual given a message. Only then, for the message, two arrays
 * are read item by item to name the first index that differs.
 * @returns {string | undefined}
 */
function deepDiffers(/** @type {unknown} */ actual, /** @type {unknown} */ expected, /** @type {boolean} */ strict) {
  if (Object.is(actual, expected)) return undefined;
  const equal = (/** @type {unknown} */ a, /** @type {unknown} */ b) => (strict ? isDeepStrictEqual(a, b) : looseDeepEqual(a, b));
  if (equal(actual, expected)) return undefined;
  if (Array.isArray(actual) && Array.isArray(expected)) {
    return (
      arraysDiffer(actual, expected, equal) ??
      `the arrays differ in something other than their items: a hole, an extra property, a symbol key or their prototype (both have ${items(actual.length)})`
    );
  }
  return notDeeply(actual, expected);
}

const PARTIAL_CLOSED = 'too large to compare in part without printing: assert on the parts';
/** Thrown inside the partial walk when it meets a pair it cannot decide without printing. */
const CLOSED = Symbol('closed');

/** A plain object: Object's prototype or none, no symbol key, every own key enumerable and not a getter. */
function plainObject(/** @type {unknown} */ value) {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || kindOf(value) !== undefined) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  for (const key of Reflect.ownKeys(value)) {
    const described = Reflect.getOwnPropertyDescriptor(value, key);
    if (typeof key === 'symbol' || !described?.enumerable || !('value' in described)) return false;
  }
  return true;
}

/** A plain array: Array's prototype, no hole, no key but its indices and length, no getter. */
function plainArray(/** @type {unknown} */ value) {
  if (!Array.isArray(value) || types.isProxy(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i += 1) {
    const described = Reflect.getOwnPropertyDescriptor(value, String(i));
    if (!described?.enumerable || !('value' in described)) return false;
  }
  return true;
}

/**
 * Node's partial verdict for a large pair, decided here only for plain objects and plain arrays (Node has no partial
 * comparison that prints nothing to borrow). Equal in full is equal in part, so Node's `isDeepStrictEqual` is asked
 * first at every level; a pair of small leaves is asked of Node's own partialDeepStrictEqual (a small diff is cheap).
 * Any other large shape throws CLOSED: the assertion fails with one plain line and never passes.
 */
function partialDiffers(/** @type {unknown} */ actual, /** @type {unknown} */ expected, /** @type {Map<unknown, Set<unknown>>} */ pairs) {
  if (Object.is(actual, expected) || isDeepStrictEqual(actual, expected)) return undefined;
  const agree = (/** @type {unknown} */ a, /** @type {unknown} */ b) => {
    if (Object.is(a, b) || isDeepStrictEqual(a, b)) return true;
    if ((plainArray(a) && plainArray(b)) || (plainObject(a) && plainObject(b))) return partialDiffers(a, b, pairs) === undefined;
    // A primitive is equal in part only when it is equal in full.
    if (!isObject(a) || !isObject(b)) return false;
    if (!tooLarge(a) && !tooLarge(b)) return smallPartial(a, b);
    throw CLOSED;
  };
  if (plainArray(actual) && plainArray(expected)) {
    const got = /** @type {unknown[]} */ (actual);
    const want = /** @type {unknown[]} */ (expected);
    // As Node: each expected item is found in order, each in an item of its own.
    let next = 0;
    for (let i = 0; i < got.length && next < want.length; i += 1) if (agree(got[i], want[next])) next += 1;
    if (next === want.length) return undefined;
    return `the array does not hold, in order, the expected item at index ${next}: ${nameOf(want[next])} (got ${items(got.length)}, expected ${want.length})`;
  }
  if (plainObject(actual) && plainObject(expected)) {
    // A pair met again in a cycle is taken as agreeing, as a deep comparison does.
    const met = pairs.get(actual) ?? new Set();
    if (met.has(expected)) return undefined;
    pairs.set(actual, met.add(expected));
    for (const key of Object.keys(/** @type {object} */ (expected))) {
      const want = Object.getOwnPropertyDescriptor(expected, key)?.value;
      const described = Object.getOwnPropertyDescriptor(actual, key);
      if (!described) return `the key ${JSON.stringify(clip(key, 40))} is missing: expected ${nameOf(want)}`;
      if (!agree(described.value, want)) return `at the key ${JSON.stringify(clip(key, 40))}: expected ${nameOf(want)}, got ${nameOf(described.value)}`;
    }
    return undefined;
  }
  throw CLOSED;
}

/** The partial verdict, or the plain line that says it cannot be decided without printing. */
function partialVerdict(/** @type {unknown} */ actual, /** @type {unknown} */ expected) {
  try {
    return partialDiffers(actual, expected, new Map());
  } catch (error) {
    if (error === CLOSED) return `${nameOf(actual)} against ${nameOf(expected)}: ${PARTIAL_CLOSED}`;
    throw error;
  }
}

/** Why an equality assertion fails when a side is large, or undefined when it holds. */
function verdict(/** @type {string} */ form, /** @type {unknown} */ actual, /** @type {unknown} */ expected) {
  switch (form) {
    case 'equal':
      // eslint-disable-next-line eqeqeq -- the loose form compares as Node's does
      return actual == expected || (Number.isNaN(actual) && Number.isNaN(expected)) ? undefined : plainly(actual, expected);
    case 'strictEqual':
      return Object.is(actual, expected) ? undefined : plainly(actual, expected);
    case 'deepEqual':
      return deepDiffers(actual, expected, false);
    case 'deepStrictEqual':
      return deepDiffers(actual, expected, true);
    case 'partialDeepStrictEqual':
      return partialVerdict(actual, expected);
    default: {
      const positive = form.slice(3, 4).toLowerCase() + form.slice(4);
      if (verdict(positive, actual, expected) !== undefined) return undefined;
      const same = Object.is(actual, expected);
      return `expected a value other than ${nameOf(expected)}, got ${same ? 'that same value' : `${nameOf(actual)}, which is ${/deep/i.test(positive) ? 'deeply ' : ''}equal to it`}`;
    }
  }
}

/** @type {Map<Fn, Fn>} */
const wrappers = new Map();

function mark(/** @type {Fn} */ wrapper, /** @type {Fn} */ fn) {
  Object.defineProperty(wrapper, 'name', { value: fn.name });
  Object.defineProperty(wrapper, 'length', { value: fn.length });
  Object.defineProperty(wrapper, WRAPPED, { value: fn });
  wrappers.set(fn, wrapper);
  return wrapper;
}

function wrapEquality(/** @type {keyof typeof real} */ form) {
  const fn = real[form];
  /** @type {Fn} */
  const safe = function (...args) {
    const [actual, expected, message] = args;
    if (args.length < 2 || (!tooLarge(actual) && !tooLarge(expected))) return callReal(fn, this, args);
    const why = verdict(form, actual, expected);
    if (why !== undefined) fail(why, message, form, safe);
    return undefined;
  };
  return mark(safe, fn);
}

/** True for an object that throws and rejects match key by key. */
const matcher = (/** @type {unknown} */ value) => typeof value === 'object' && value !== null && !types.isRegExp(value);

/**
 * Why a thrown error does not match a validation object whose values, or the error's at its keys, are large; or
 * NOTHING when they are not large and Node's own function can say it.
 */
function thrownDiffers(/** @type {unknown} */ thrown, /** @type {object} */ expected) {
  if (typeof thrown !== 'object' || thrown === null) return NOTHING;
  const keys = Object.keys(expected);
  if (expected instanceof Error) keys.push('name', 'message');
  if (keys.length === 0) return NOTHING;
  const want = (/** @type {string} */ key) => get(expected, key);
  const got = (/** @type {string} */ key) => get(thrown, key);
  if (!keys.some((key) => tooLarge(want(key)) || tooLarge(got(key)))) return NOTHING;
  for (const key of keys) {
    const value = got(key);
    const pattern = want(key);
    if (typeof value === 'string' && types.isRegExp(pattern) && RegExp.prototype.exec.call(pattern, value) !== null) continue;
    const name = JSON.stringify(clip(key, 40));
    if (!(key in thrown)) return `the error thrown has no ${name}: expected ${nameOf(pattern)}`;
    if (deepDiffers(value, pattern, true) !== undefined) return `the error thrown has ${name} ${nameOf(value)}, expected ${nameOf(pattern)}`;
  }
  return undefined;
}

/**
 * A validation function that keeps what was thrown and accepts it, given to Node's own throws or rejects so Node
 * still checks the arguments, calls the function, waits for the promise and says when nothing was thrown. It carries
 * the validation object's name, as Node's message about a missing exception uses it.
 */
function catcher(/** @type {object} */ expected, /** @type {(error: unknown) => void} */ keep) {
  const accept = (/** @type {unknown} */ error) => {
    keep(error);
    return true;
  };
  const name = get(expected, 'name');
  Object.defineProperty(accept, 'name', { value: typeof name === 'string' ? name : '' });
  return accept;
}

function wrapThrows() {
  const fn = real.throws;
  /** @type {Fn} */
  const safe = function (...args) {
    const [act, expected, message] = args;
    if (!matcher(expected)) return callReal(fn, this, args);
    /** @type {unknown} */
    let thrown = NOTHING;
    callReal(fn, this, [act, catcher(/** @type {object} */ (expected), (error) => void (thrown = error)), ...args.slice(2)]);
    const why = thrownDiffers(thrown, /** @type {object} */ (expected));
    if (why === NOTHING) return callReal(fn, this, [() => { throw thrown; }, ...args.slice(1)]);
    if (why !== undefined) fail(why, message, 'throws', safe);
    return undefined;
  };
  return mark(safe, fn);
}

function wrapRejects() {
  const fn = real.rejects;
  /** @type {Fn} */
  const safe = async function (...args) {
    const [act, expected, message] = args;
    if (!matcher(expected)) return trimmed(Reflect.apply(fn, this, args));
    /** @type {unknown} */
    let thrown = NOTHING;
    await trimmed(Reflect.apply(fn, this, [act, catcher(/** @type {object} */ (expected), (error) => void (thrown = error)), ...args.slice(2)]));
    const why = thrownDiffers(thrown, /** @type {object} */ (expected));
    if (why === NOTHING) return trimmed(Reflect.apply(fn, this, [Promise.reject(thrown), ...args.slice(1)]));
    if (why !== undefined) fail(why, message, 'rejects', undefined);
    return undefined;
  };
  return mark(safe, fn);
}

async function trimmed(/** @type {unknown} */ promise) {
  try {
    return await promise;
  } catch (error) {
    throw trim(error);
  }
}

/** fail(actual, expected, message?, operator?): with two values Node prints both in full; one short line here. */
function wrapFail() {
  const fn = real.fail;
  /** @type {Fn} */
  const safe = function (...args) {
    const [actual, expected, message, operator] = args;
    if (args.length < 2 || (!tooLarge(actual) && !tooLarge(expected))) return callReal(fn, this, args);
    const op = typeof operator === 'string' ? clip(operator, 30) : '!=';
    fail(`${nameOf(actual)} ${op} ${nameOf(expected)}`, message, op === '!=' ? 'fail' : op, safe);
  };
  return mark(safe, fn);
}

/** ifError(value): a value that is not an error with a message is printed; a large one is named here instead. */
function wrapIfError() {
  const fn = real.ifError;
  /** @type {Fn} */
  const safe = function (...args) {
    const [value] = args;
    if (value === null || value === undefined || typeof get(/** @type {object} */ (Object(value)), 'message') === 'string' || !tooLarge(value)) return callReal(fn, this, args);
    fail(`ifError got unwanted exception: ${nameOf(value)}`, undefined, 'ifError', safe);
  };
  return mark(safe, fn);
}

/** match and doesNotMatch: a large value that is not a string, or a long string, is named here instead of printed. */
function wrapMatch(/** @type {'match' | 'doesNotMatch'} */ form) {
  const fn = real[form];
  /** @type {Fn} */
  const safe = function (...args) {
    const [input, pattern, message] = args;
    if (!types.isRegExp(pattern) || (typeof input === 'string' ? input.length <= LIMITS.characters : !tooLarge(input))) return callReal(fn, this, args);
    if (typeof input !== 'string') return fail(`The "string" argument must be of type string. Received ${nameOf(input)}`, message, form, safe);
    const found = RegExp.prototype.exec.call(pattern, input) !== null;
    if (found === (form === 'match')) return undefined;
    const said = form === 'match' ? 'The input did not match' : 'The input was expected to not match';
    fail(`${said} the regular expression ${clip(String(pattern), 60)}. Input: ${nameOf(input)}`, message, form, safe);
  };
  return mark(safe, fn);
}

const EQUALITY = /** @type {const} */ (['equal', 'notEqual', 'strictEqual', 'notStrictEqual', 'deepEqual', 'notDeepEqual', 'deepStrictEqual', 'notDeepStrictEqual', 'partialDeepStrictEqual']);

for (const form of EQUALITY) if (typeof real[form] === 'function') wrapEquality(form);
wrapThrows();
wrapRejects();
wrapFail();
wrapIfError();
wrapMatch('match');
wrapMatch('doesNotMatch');

/**
 * Node tells `rejects`, `doesNotReject` and `match` apart by comparing a function with `Assert.prototype.rejects` and
 * `Assert.prototype.match`; those stay Node's own on the prototype. They are wrapped on the two assert objects, and on
 * each Assert instance as properties of its own (see `boundAssert`).
 */
const PROTOTYPE_KEEPS = new Set([real.rejects, real.match, real.doesNotMatch]);

/**
 * `assert.Assert`, made so each instance carries the bounded rejects, match and doesNotMatch as properties of its own
 * (not enumerable), calling Node's own functions with the instance as `this`. Everything else is the original's: an
 * instance is built by the original constructor (with `new.target`, so a subclass still works), its prototype is the
 * original prototype (so `instanceof` holds both ways and the prototype's functions, which Node compares by identity,
 * are untouched), it keeps the name `Assert`, and a call without `new` throws Node's own error.
 */
function boundAssert(/** @type {Function} */ Original) {
  const own = [...PROTOTYPE_KEEPS].map((fn) => /** @type {[string, Fn | undefined]} */ ([fn.name, wrappers.get(fn)]));
  /** @this {unknown} */
  function Assert(/** @type {unknown[]} */ ...args) {
    if (!new.target) return Reflect.apply(Original, this, args);
    const instance = Reflect.construct(Original, args, new.target);
    for (const [key, wrapper] of own) if (wrapper) Object.defineProperty(instance, key, { value: wrapper, writable: true, configurable: true, enumerable: false });
    return instance;
  }
  Object.defineProperty(Assert, 'length', { value: Original.length });
  Object.defineProperty(Assert, WRAPPED, { value: Original });
  Assert.prototype = Original.prototype;
  Object.defineProperty(Original.prototype, 'constructor', { value: Assert, writable: true, configurable: true, enumerable: false });
  return Assert;
}

/** Puts each wrapper wherever its real function sits: on `assert`, on `assert.strict`, on `Assert.prototype`. */
function install(/** @type {Record<string, unknown> | undefined} */ target, /** @type {boolean} */ prototype) {
  if (!target) return;
  for (const key of Object.keys(target).concat(prototype ? Object.getOwnPropertyNames(target) : [])) {
    const value = target[key];
    if (typeof value !== 'function') continue;
    const wrapper = wrappers.get(/** @type {Fn} */ (value));
    if (!wrapper || (prototype && PROTOTYPE_KEEPS.has(/** @type {Fn} */ (value)))) continue;
    target[key] = wrapper;
  }
}

if (!(WRAPPED in /** @type {Fn} */ (/** @type {any} */ (assert).strictEqual))) {
  install(/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (assert)), false);
  install(/** @type {Record<string, unknown>} */ (/** @type {unknown} */ (assert.strict)), false);
  install(AssertClass?.prototype, true);
  if (typeof AssertClass === 'function') {
    const Bound = boundAssert(AssertClass);
    /** @type {any} */ (assert).Assert = Bound;
    /** @type {any} */ (assert.strict).Assert = Bound;
  }
  // Named and namespace imports of a built-in module are copies made when it is first imported; this updates them.
  syncBuiltinESMExports();
}

/** Asserts that `actual` is `expected` itself (the same node, event or object), naming both shortly if not. */
export function same(/** @type {unknown} */ actual, /** @type {unknown} */ expected, /** @type {string | Error | undefined} */ message = undefined) {
  if (Object.is(actual, expected)) return;
  fail(plainly(actual, expected), message, 'same', same);
}
