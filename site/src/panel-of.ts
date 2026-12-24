// The controls of a stage's panel, made from the props of its part (props.ts) and what the stage's file says of them.
import type { Spec } from '../../src/spec.ts';
import type { StageOf, Value } from './knob.ts';
import { defaultOf, kindOf, propsOf, typesOf, type Kind } from './props.ts';

/** One control: one prop, by its name, with the sentence the code has over it. */
export type Knob = {
  name: string;
  kind: Exclude<Kind['kind'], 'code'>;
  says: string;
  optional: boolean;
  /** What it is when it is left out. */
  fallback?: Value;
  /** What the code holds for it, by name. */
  named?: readonly string[];
  options?: readonly (string | number | boolean | null)[];
  /** Left out, it is what its place makes it (the scope, the row it is in): the choice has a word for that. */
  auto?: true;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  names?: readonly [string, string];
};

/** What every part takes and no page has a use for: where it hangs in a form or a document. One that `first` names is meant. */
const PLUMBING = new Set(['id', 'name', 'className', 'ref', 'defaultValue', 'autoComplete', 'spellCheck', 'otherKeys', 'units', 'menu', 'render']);

/** The first two sentences: a control's tooltip is no page. */
const short = (says: string): string => (/^[\s\S]*?[.!?](?=\s|$)(?:\s[\s\S]*?[.!?](?=\s|$))?/.exec(says)?.[0] ?? says).replace(/`/g, '');

/** `held`: the props the stage's code keeps as states. A state always has a value, so none of them can be left out. */
export function panelOf(slug: string, spec: Spec, specs: readonly Spec[], stage: StageOf, held: readonly string[]): Knob[] {
  const wrong: string[] = [];
  const find = typesOf(specs)(spec);
  const props = stage.of === null ? [] : propsOf(stage.of ?? spec.exports[0] ?? '', spec, specs);
  for (const [name, part] of Object.entries(stage.also ?? {})) {
    const home = specs.find((one) => one.exports.includes(part));
    const prop = home && propsOf(part, home, specs).find((one) => one.name === name);
    if (prop) props.push(prop);
    else wrong.push(`also names ${name} of ${part}, which has none`);
  }
  const knobs = props.flatMap((prop): Knob[] => {
    const given = stage.knobs?.[prop.name];
    const own = given?.named ? ({ kind: 'named' } as const) : given?.options ? ({ kind: 'choice', options: given.options } as const) : given?.kind ? { kind: given.kind } : kindOf(prop.type, find);
    if (PLUMBING.has(prop.name) && !stage.first.includes(prop.name)) return [];
    if (stage.inCode?.[prop.name]) return [];
    if (own.kind === 'code') {
      if (!prop.type.includes('=>') && prop.type[0] !== 'method') wrong.push(`${prop.name} (${prop.type.join(' ')}) has no control: give its options, or say in inCode why it has none`);
      return [];
    }
    const fallback = stage.defaults && prop.name in stage.defaults ? stage.defaults[prop.name] : defaultOf(prop.says, own);
    const auto = own.kind === 'choice' && prop.optional && prop.name in (stage.defaults ?? {}) && fallback === undefined;
    const open = !auto && fallback === undefined && stage.start[prop.name] === undefined;
    if (open && (own.kind === 'number' || own.kind === 'two' || own.kind === 'choice')) wrong.push(`${prop.name}: what is it when it is left out? Say it in defaults, or begin with one`);
    const optional = prop.optional && !held.includes(prop.name) && !stage.also?.[prop.name];
    if (!optional && stage.start[prop.name] === undefined) wrong.push(`${prop.name} is always given: say it in start`);
    const { options: _, kind: __, ...more } = given ?? {};
    return [{ name: prop.name, kind: own.kind, says: short(prop.says), optional, ...(fallback === undefined ? {} : { fallback }), ...(own.kind === 'choice' ? { options: own.options } : {}), ...(auto ? { auto } : {}), ...more }];
  });
  for (const [name, { says, ...one }] of Object.entries(stage.own ?? {})) {
    if (props.some((prop) => prop.name === name)) wrong.push(`own names ${name}, which is a prop of it`);
    if (stage.start[name] === undefined) wrong.push(`${name} is always given: say it in start`);
    if (!one.options && !one.kind) wrong.push(`${name} has no control: give its kind, or its options`);
    knobs.push({ ...one, name, kind: one.options ? 'choice' : (one.kind ?? 'text'), says, optional: false });
  }
  const has = new Set([...props.map((one) => one.name), ...Object.keys(stage.own ?? {})]);
  for (const [where, names] of Object.entries({ start: Object.keys(stage.start), touch: Object.keys(stage.touch ?? {}), first: stage.first, defaults: Object.keys(stage.defaults ?? {}), knobs: Object.keys(stage.knobs ?? {}), inCode: Object.keys(stage.inCode ?? {}) }))
    for (const name of names) if (!has.has(name)) wrong.push(`${where} names ${name}, which is no prop of it`);
  for (const name of stage.first) if (has.has(name) && !knobs.some((one) => one.name === name)) wrong.push(`first names ${name}, which has no control`);
  if (wrong.length) throw new Error(`site/stages/${slug}.tsx:\n  ${wrong.join('\n  ')}`);
  const place = (one: Knob): number => (stage.first.includes(one.name) ? stage.first.indexOf(one.name) : stage.first.length);
  return knobs.sort((a, b) => place(a) - place(b));
}
