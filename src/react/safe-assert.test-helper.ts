// For tests only (named *.test-helper.ts, so a published build leaves it out with the tests): a failed assertion on a
// DOM value says one short line instead of taking the machine's memory.
//
// Why. When `assert.equal(a, b)` fails, Node writes the failure by printing both values in full (every level, getters
// read) and comparing the two printouts line by line. A DOM node reaches its document, its window and the React tree
// hung on it, so the printouts are enormous, and the comparison copies buffers outside the JavaScript heap, where
// `--max-old-space-size` does not reach: such a test grows by gigabytes a second. Passing a message does not help.
//
// What. Importing this file wraps the equality functions of `node:assert` and of `node:assert/strict`. When either
// value is too large to print (see `tooLarge`), the wrap compares by identity itself and, on failure, throws an
// AssertionError made from a short message only, so Node prints no value and writes no diff:
//   expected <button #two>, got <button #one>
// Any other values go to Node's own function untouched. Named imports (`import { equal } from 'node:assert'`) follow
// the wrap too: `syncBuiltinESMExports()` updates them, whichever file imported them first.
//
// `same(actual, expected, message?)` is the plain way to say "these are the same node".
import assert from 'node:assert';
import { syncBuiltinESMExports } from 'node:module';
import { isDeepStrictEqual } from 'node:util';

const NAMES = [
  'equal',
  'notEqual',
  'strictEqual',
  'notStrictEqual',
  'deepEqual',
  'notDeepEqual',
  'deepStrictEqual',
  'notDeepStrictEqual',
  'partialDeepStrictEqual',
] as const;
type Name = (typeof NAMES)[number];

type Kind = 'node' | 'window' | 'event' | 'React element' | 'React fiber';
type Real = (this: unknown, ...args: unknown[]) => unknown;

const WRAPPED = Symbol.for('pop-ui.safe-assert');
/** The longest a value's short name may be. */
const NAME_MAX = 60;

/** Reads a property without letting a getter that throws end the assertion. */
function read(value: object, key: string): unknown {
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

function has(value: object, key: string): boolean {
  try {
    return key in value;
  } catch {
    return false;
  }
}

/**
 * What kind of value too large to print this is, if it is one. Told by its shape, not by `instanceof`, so a node, a
 * window or an event of any happy-dom window (or a browser's) is known.
 */
function kindOf(value: unknown): Kind | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  if (typeof read(value, 'nodeType') === 'number' && typeof read(value, 'nodeName') === 'string') return 'node';
  if (has(value, 'document') && has(value, 'navigator')) return 'window';
  if (typeof read(value, 'type') === 'string' && has(value, 'target') && typeof read(value, 'preventDefault') === 'function') return 'event';
  if (typeof read(value, '$$typeof') === 'symbol') return 'React element';
  if (typeof read(value, 'tag') === 'number' && has(value, 'stateNode') && has(value, 'memoizedProps')) return 'React fiber';
  return undefined;
}

/** The items of an array, or of a NodeList or an HTMLCollection; undefined for anything else. */
function listOf(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'object' || value === null || kindOf(value) !== undefined) return undefined;
  if (typeof read(value, 'length') === 'number' && typeof read(value, 'item') === 'function') return Array.from(value as ArrayLike<unknown>);
  return undefined;
}

/** A list is too large to print when it holds, one level deep, a value that is. */
function tooLarge(value: unknown): boolean {
  if (kindOf(value) !== undefined) return true;
  const list = listOf(value);
  return list !== undefined && list.some((item) => kindOf(item) !== undefined);
}

const clip = (text: string, max = NAME_MAX) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function nameOfType(type: unknown): string {
  if (typeof type === 'string') return type;
  if (typeof type === 'function') return String(read(type, 'displayName') ?? type.name) || 'anonymous';
  if (typeof type === 'object' && type !== null) return String(read(type, 'displayName') ?? '') || 'object';
  return String(type);
}

/** A few words for a value: `<button #two .primary>`, `<#text "Size">`, `<click event>`, `null`. */
function nameOf(value: unknown): string {
  const kind = kindOf(value);
  const object = value as object;
  if (kind === 'node') {
    const type = read(object, 'nodeType');
    if (type === 1) {
      const tag = String(read(object, 'localName') ?? read(object, 'nodeName')).toLowerCase();
      const id = read(object, 'id');
      const getAttribute = read(object, 'getAttribute');
      const classes = typeof getAttribute === 'function' ? String(getAttribute.call(object, 'class') ?? '') : '';
      const first = classes.trim().split(/\s+/)[0];
      return clip(`<${tag}${typeof id === 'string' && id ? ` #${id}` : ''}${first ? ` .${first}` : ''}>`);
    }
    if (type === 3 || type === 8) {
      const data = String(read(object, 'data') ?? '');
      return `<${String(read(object, 'nodeName'))} ${JSON.stringify(clip(data, 16))}>`;
    }
    return clip(`<${String(read(object, 'nodeName'))}>`);
  }
  if (kind === 'window') return '<window>';
  if (kind === 'event') return clip(`<${String(read(object, 'type'))} event>`);
  if (kind === 'React element') return clip(`<React element ${nameOfType(read(object, 'type'))}>`);
  if (kind === 'React fiber') return clip(`<React fiber ${nameOfType(read(object, 'type'))}>`);
  const list = listOf(value);
  if (list) return list.length === 0 ? '[no items]' : clip(`[${list.length} item${list.length === 1 ? '' : 's'}, first ${nameOf(list[0])}]`);
  if (typeof value === 'string') return JSON.stringify(clip(value, 40));
  if (typeof value === 'function') return clip(`<function ${value.name || 'anonymous'}>`);
  if (typeof value === 'object' && value !== null) {
    const maker = read(value, 'constructor');
    return clip(`<object ${typeof maker === 'function' && maker.name ? maker.name : 'without a prototype'}>`);
  }
  if (typeof value === 'symbol') return clip(value.toString());
  return String(value);
}

/** Two items of a list: the same value, or (for the deep forms) equal by value when neither is too large to print. */
function sameItem(a: unknown, b: unknown, deep: boolean): boolean {
  if (Object.is(a, b)) return true;
  if (!deep || kindOf(a) !== undefined || kindOf(b) !== undefined) return false;
  return isDeepStrictEqual(a, b);
}

/** Why two lists are not equal, or undefined when they are: the first index that differs and the two lengths. */
function listsDiffer(actual: unknown[], expected: unknown[], deep: boolean): string | undefined {
  const lengths = `(got ${actual.length} item${actual.length === 1 ? '' : 's'}, expected ${expected.length})`;
  const end = Math.max(actual.length, expected.length);
  for (let i = 0; i < end; i += 1) {
    const got = i < actual.length ? nameOf(actual[i]) : 'nothing';
    const want = i < expected.length ? nameOf(expected[i]) : 'nothing';
    if (i >= actual.length || i >= expected.length || !sameItem(actual[i], expected[i], deep)) {
      return `the lists differ at index ${i}: expected ${want}, got ${got} ${lengths}`;
    }
  }
  return undefined;
}

/** For partialDeepStrictEqual: every expected item is found in the actual list, each against an item of its own. */
function listLacks(actual: unknown[], expected: unknown[]): string | undefined {
  const left = [...actual];
  for (let i = 0; i < expected.length; i += 1) {
    const at = left.findIndex((item) => sameItem(item, expected[i], true));
    if (at === -1) {
      return `expected the list to hold ${nameOf(expected[i])} (index ${i} of the expected list), and it does not (got ${actual.length} items, expected ${expected.length})`;
    }
    left.splice(at, 1);
  }
  return undefined;
}

/** Why the assertion fails, or undefined when it holds. Used only when a value is too large to print. */
function verdict(name: Name, actual: unknown, expected: unknown): string | undefined {
  const negated = name.startsWith('not');
  const deep = name.includes('Deep');
  const a = listOf(actual);
  const e = listOf(expected);
  if (a && e) {
    const why = name === 'partialDeepStrictEqual' ? listLacks(a, e) : listsDiffer(a, e, deep);
    if (!negated) return why;
    return why === undefined ? `expected lists that differ, got the same ${a.length} item${a.length === 1 ? '' : 's'}` : undefined;
  }
  const equal = Object.is(actual, expected);
  if (negated) return equal ? `expected a value other than ${nameOf(expected)}, got that same value` : undefined;
  return equal ? undefined : `expected ${nameOf(expected)}, got ${nameOf(actual)}`;
}

/** Throws a short AssertionError: made from a message only, so Node neither prints the values nor writes a diff. */
function fail(why: string, message: unknown, operator: string, from: Function): never {
  if (message instanceof Error) throw message;
  const text = message === undefined ? why : `${String(message)}: ${why}`;
  // Only the message is given: with a strict operator, Node would add a diff of `actual` and `expected` to it. The
  // operator is set afterwards, for a reader of the error.
  const error = new assert.AssertionError({ message: text, stackStartFn: from });
  error.operator = operator;
  throw error;
}

function wrap(target: Record<string, unknown>, name: Name): void {
  const real = target[name] as Real | undefined;
  if (typeof real !== 'function' || (real as unknown as Record<symbol, unknown>)[WRAPPED]) return;
  const safe = function (this: unknown, ...args: unknown[]): unknown {
    const [actual, expected, message] = args;
    if (args.length < 2 || (!tooLarge(actual) && !tooLarge(expected))) return Reflect.apply(real, this, args);
    const why = verdict(name, actual, expected);
    if (why !== undefined) fail(why, message, name, safe);
    return undefined;
  };
  Object.defineProperty(safe, 'name', { value: name });
  Object.defineProperty(safe, WRAPPED, { value: true });
  target[name] = safe;
}

for (const target of [assert, assert.strict] as unknown as Record<string, unknown>[]) {
  for (const name of NAMES) wrap(target, name);
}
// Named and namespace imports of a built-in module are copies made when it loads; this brings them up to date.
syncBuiltinESMExports();

/** Asserts that `actual` is `expected` itself (the same node, event or element), saying both shortly if not. */
export function same(actual: unknown, expected: unknown, message?: string | Error): void {
  if (Object.is(actual, expected)) return;
  fail(`expected ${nameOf(expected)}, got ${nameOf(actual)}`, message, 'same', same);
}
