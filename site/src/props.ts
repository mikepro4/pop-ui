// The props of a part, read from the declarations its spec shows (which a test holds to the code): each with its type, the
// sentence written over it, and what it is when it is left out. The panel of a part's stage is made from them, so that a
// control is a prop, by the prop's own name and words, and a prop the code gains has one too.
import { declarationsIn } from '../../scripts/words.mjs';
import type { Spec } from '../../src/spec.ts';

export type Prop = { name: string; optional: boolean; /** Its type, as words. */ type: readonly string[]; /** Written over it. */ says: string };

type Found = Map<string, Prop>;
/** A type by its name: what it is put together from, and the names of what it is given (`T`). */
type Named = { params: readonly string[]; words: readonly string[] };
type Find = (name: string) => Named | null;

const OPEN = '{(<[';
const CLOSE = '})>]';

/** Words parted at a sign that stands in no bracket. An arrow's end is no bracket: "=>" is one word. */
function parted(words: readonly string[], sign: string): string[][] {
  const out: string[][] = [[]];
  let depth = 0;
  for (const word of words) {
    if (OPEN.includes(word)) depth += 1;
    else if (CLOSE.includes(word)) depth -= 1;
    if (word === sign && !depth) out.push([]);
    else out.at(-1)!.push(word);
  }
  return out.filter((one) => one.length);
}

const inside = (words: readonly string[], open: string, close: string): boolean => {
  if (words[0] !== open || words.at(-1) !== close) return false;
  let depth = 0;
  return words.every((word, i) => {
    if (word === open) depth += 1;
    else if (word === close) depth -= 1;
    return depth > 0 || i === words.length - 1;
  });
};

const written = (comment: string): string =>
  comment
    .replace(/^\/\*\*?|\*\/$/g, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\*? ?/, '').trim())
    .join(' ')
    .trim();

/** The first place of a sign that stands in no bracket. */
function placeOf(words: readonly string[], sign: string): number {
  let depth = 0;
  return words.findIndex((word) => {
    if (OPEN.includes(word)) depth += 1;
    else if (CLOSE.includes(word)) depth -= 1;
    return word === sign && !depth;
  });
}

/** Finds any type the package's specs show, that of the spec it is asked from first. */
export function typesOf(specs: readonly Spec[]): (from: Spec) => Find {
  const read = new Map<Spec, Map<string, Named>>();
  const of = (spec: Spec): Map<string, Named> => {
    const had = read.get(spec);
    if (had) return had;
    const all = new Map(
      declarationsIn(spec.api).flatMap((one): [string, Named][] => {
        const words = one.words.at(-1) === ';' ? one.words.slice(0, -1) : one.words;
        const from = words.findIndex((word) => word === 'type' || word === 'interface');
        if (from < 0) return [];
        const start = words[from] === 'type' ? placeOf(words, '=') + 1 : words.indexOf('{', from);
        const params = words[from + 2] === '<' ? parted(words.slice(from + 3, words[from] === 'type' ? start - 2 : start - 1), ',').map(([name = '']) => name) : [];
        return [[one.name, { params, words: words.slice(start) }]];
      }),
    );
    read.set(spec, all);
    return all;
  };
  return (from) => (name) => of(from).get(name) ?? specs.map((spec) => of(spec).get(name)).find(Boolean) ?? null;
}

/** The props a type names, through what it is put together from. What React gives every element is not among them. */
function gathered(words: readonly string[], find: Find, into: Found): Found {
  const all = parted(words, '&');
  if (all.length > 1) {
    for (const one of all) gathered(one, find, into);
    return into;
  }
  if (inside(words, '(', ')')) return gathered(words.slice(1, -1), find, into);
  const either = parted(words, '|');
  if (either.length > 1) {
    // One of several forms: a prop is what the first form that takes it says, and may be left out where one form has none.
    for (const one of either)
      for (const [name, prop] of gathered(one, find, new Map())) if (!into.has(name) || into.get(name)!.type.join() === 'undefined') into.set(name, prop);
    return into;
  }
  if (inside(words, '{', '}')) {
    let says = '';
    for (const member of parted(words.slice(1, -1), ';')) {
      const rest = member.filter((word) => {
        if (word.startsWith('/*')) says = written(word);
        return !word.startsWith('/*');
      });
      const [name = ''] = rest;
      const optional = rest[1] === '?';
      const type = rest.slice(optional ? 2 : 1);
      if (/^[\w$]+$/.test(name)) into.set(name, { name, optional, says, type: type[0] === ':' ? type.slice(1) : ['method', ...type] });
      says = '';
    }
    return into;
  }
  const [name = '', ...rest] = words;
  if (name === 'Omit') {
    const [from = [], without = []] = parted(rest.slice(1, -1), ',');
    const left = new Set(without.map((word) => word.replace(/^['"]|['"]$/g, '')));
    for (const [key, prop] of gathered(from, find, new Map())) if (!left.has(key)) into.set(key, prop);
    return into;
  }
  const type = find(name);
  if (!type) return into;
  const given = new Map(parted(rest.slice(1, -1), ',').map((one, i) => [type.params[i] ?? '', one]));
  return gathered(type.words.flatMap((word) => given.get(word) ?? [word]), find, into);
}

/** The props of the part `name`, or those the type `name` holds, in the order they are written. */
export function propsOf(name: string, spec: Spec, specs: readonly Spec[]): Prop[] {
  const isType = (words: readonly string[]): boolean => /^(?:type|interface)$/.test(words.find((word) => !word.startsWith('/*') && word !== 'export') ?? '');
  const named = declarationsIn(spec.api).filter((one) => one.name === name);
  const type = named.find((one) => !isType(one.words));
  if (!type && named.length) return [...gathered([name], typesOf(specs)(spec), new Map()).values()];
  // "const X: typeof XPart & { … }": what XPart takes.
  const same = type?.words.indexOf('typeof') ?? -1;
  if (type && same > 0 && same === type.words.indexOf(':') + 1) return propsOf(type.words[same + 1] ?? '', spec, specs);
  // "function X(props: XProps)", "function X({ a, b }: XProps)", or "const X: ((props: XProps) => JSX.Element) & …"
  const opened = type?.words[type.words.indexOf('(') + 1] === '{' ? type.words.indexOf('}') : -1;
  const at = opened < 0 ? (type?.words.indexOf('props') ?? -1) : opened;
  if (!type || at < 0) throw new Error(`${name}: its spec shows no props`);
  const taken: string[] = [];
  let depth = 0;
  for (const word of type.words.slice(at + 2)) {
    if (OPEN.includes(word)) depth += 1;
    else if (CLOSE.includes(word)) depth -= 1;
    if (depth < 0) break;
    taken.push(word);
  }
  return [...gathered(taken, typesOf(specs)(spec), new Map()).values()];
}

export type Kind =
  | { kind: 'number' }
  | { kind: 'text' }
  | { kind: 'switch' }
  /** Off, on, or on with its reason in words. */
  | { kind: 'reason' }
  | { kind: 'icon' }
  | { kind: 'two' }
  /** Something the stage's own code holds under a name: only its file can say so (`named` in knob.ts). */
  | { kind: 'named' }
  | { kind: 'choice'; options: readonly (string | number | boolean | null)[] }
  /** Nothing a control on a page can give: a function, a ref, an element, a list. */
  | { kind: 'code' };

const literal = (word: string): string | number | boolean | null =>
  /^['"]/.test(word) ? word.slice(1, -1) : /^\d+$/.test(word) ? Number(word) : word === 'true' ? true : word === 'false' ? false : null;

/** What sort of control a prop's type asks for. */
export function kindOf(type: readonly string[], find: Find): Kind {
  // A name among them that stands for a few words is those words: "Side | 'start'".
  const spread = (all: readonly string[]): string[][] =>
    parted(all, '|').flatMap((one) => {
      const named = one.length === 1 && /^[A-Z]\w*$/.test(one[0] ?? '') ? find(one[0]!) : null;
      const words = named ? parted(named.words, '|') : [];
      return words.length > 1 && words.every((word) => word.length === 1 && /^['"]/.test(word[0] ?? '')) ? words : [one];
    });
  const either = spread(type).filter((one) => !['undefined', 'null'].includes(one.join('')));
  const words = either.map((one) => one.join(' '));
  if (words.some((one) => one === 'IconLike' || one === 'IconComponent')) return { kind: 'icon' };
  if (words.length === 2 && words.includes('boolean') && words.includes('string')) return { kind: 'reason' };
  const options = words.flatMap((one) => (one === 'boolean' && words.length > 1 ? [true, false] : [literal(one)]));
  if (options.length > 1 && options.every((one) => one !== null)) return { kind: 'choice', options };
  if (words.length !== 1) return { kind: 'code' };
  if (/^readonly \[ number , number \]$/.test(words[0] ?? '')) return { kind: 'two' };
  const [only = ''] = words;
  if (only === 'boolean') return { kind: 'switch' };
  if (only === 'number') return { kind: 'number' };
  if (only === 'string' || only === 'ReactNode') return { kind: 'text' };
  const named = /^[A-Z]\w*$/.test(only) ? find(only) : null;
  return named && !named.words.includes('{') && !named.words.includes('=>') ? kindOf(named.words, find) : { kind: 'code' };
}

/** What a prop is when it is left out, where the words over it say so: "Default 8.", "plain (default)", "Default true". */
export function defaultOf(says: string, kind: Kind): string | number | boolean | undefined {
  const found = /\bDefault(?: is|:)? ['"“]?(-?[\w.]+?)['"”]?(?=[.,;:( )]|$)/.exec(says)?.[1] ?? /['"“]?(\w+)['"”]?(?::[^.;(]*)? \((?:the )?default\b/.exec(says)?.[1];
  const share = /\bDefault (\d+) \/ (\d+)/.exec(says);
  if (kind.kind === 'number' && share) return Math.round((100 * Number(share[1])) / Number(share[2])) / 100;
  if (kind.kind === 'number') return found !== undefined && /^-?[\d.]+$/.test(found) ? Number(found.replace(/\.$/, '')) : undefined;
  if (kind.kind === 'switch') return found === 'true';
  if (kind.kind === 'choice') return kind.options.find((one) => one !== null && String(one) === found) as string ?? (kind.options.includes(false) ? false : undefined);
  return undefined;
}
