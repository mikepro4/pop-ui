// The code of what stands on a stage: the stage's own file with the panel's values written into it. The part is drawn from the
// same file and the same values, and a test draws what is copied and compares the two.
import { isIcon, isNamed, type Value, type Values } from './knob.ts';

const ICONS = '@mikepro4/pop-ui/icons';

/** A value as TypeScript writes it. */
function written(value: Value): string {
  if (isIcon(value)) return value.icon;
  if (isNamed(value)) return value.named;
  if (typeof value === 'string') return `'${value.replace(/[\\']/g, '\\$&').replaceAll('\n', '\\n')}'`;
  return Array.isArray(value) ? `[${value.join(', ')}]` : String(value);
}

/** A prop as JSX writes it. */
function attribute(name: string, value: Value): string {
  if (value === true) return name;
  if (typeof value === 'string' && !/["\\\n&{}]/.test(value)) return `${name}="${value}"`;
  return `${name}={${written(value)}}`;
}

const words = (value: Value): string => (typeof value === 'string' && value.trim() === value && !/[<>{}&\n]/.test(value) ? value : `{${written(value)}}`);

/** The props a stage's file holds as states of its own: they are not among those it spreads. */
export const heldBy = (code: string): string[] => [...code.matchAll(/useKnob(?:<[^(]*>)?\('(\w+)'\)/g)].map(([, name = '']) => name);
/** Those it writes by itself, between its marks. */
const saidBy = (code: string): string[] => [...code.matchAll(/\bknobs\.(\w+)/g)].map(([, name = '']) => name);

/** What a stage's file is for a reader: up to where it speaks of its panel. */
export const codeOf = (file: string): string => {
  const end = file.indexOf('\nexport const stage');
  if (end < 0) throw new Error('it has no `export const stage`');
  return file.slice(0, end).trimEnd();
};

export type Density = 'compact' | 'comfortable' | 'touch';

/**
 * What a file holds for a prop that is left out is left out too: whatever nothing reads goes, with the words over it, and then
 * what that alone had read. A new project's own rules may refuse a name that is never read, and this file is built there.
 */
function tidied(code: string): string {
  // Read is what is neither a key of an object (`name:`) nor a thing of something else (`.name`), and `...name` is.
  const kept = (names: readonly string[], own: string): string[] => names.filter((name) => new RegExp(`(?<![\\w$-]|(?<!\\.\\.)\\.)${name.replace(/^type |^.* as /, '')}(?![\\w$:-])`).test(code.replace(own, '')));
  for (let before = ''; before !== code; ) {
    before = code;
    for (const [own, type = '', names = '', from] of code.matchAll(/^import (type )?\{ ([^}]*) \} from ('[^']*');\n/gm)) {
      const read = kept(names.split(', '), own);
      code = code.replace(own, read.length ? `import ${type}{ ${read.join(', ')} } from ${from};\n` : '');
    }
    // One of the file's own, or a state and what is made inside the component: up to the line that begins what comes after it.
    for (const [own, , name = '', setter = name] of code.matchAll(/^(?=( {2})?\S)(?:\1\/\/.*\n)*\1const (?:(?=\w)|\[)(\w+)(?:, (\w+)\])?(?:: [^=\n]*)? = [\s\S]*?;\n(?=\n*\1[^\s)\]}])/gm))
      if (!kept([name, setter], own).length) code = code.replace(own, '');
    code = code.replace(/\n{3,}/g, '\n\n');
  }
  return code;
}

export function printed(code: string, order: readonly string[], values: Values, density?: Density): string {
  const taken = [...heldBy(code), ...saidBy(code)];
  const names = order.filter((name) => !taken.includes(name) && values[name] !== undefined);
  let out = code
    .replace(/^import \{[^}]*\} from '\.\.\/src\/knob\.ts';\n/m, '')
    .replace(/^ *const knobs = useKnobs\([^)]*\);\n/m, '')
    // A state says its type only where its first value does not.
    .replace(/useKnob(<[^(]*>)?\('(\w+)'\)/g, (_, type: string | undefined, name: string) => `useState${type && !/^<(?:number|string|boolean)>$/.test(type) ? type : ''}(${written(values[name])})`)
    .replace(/^( *)\{\.\.\.knobs\}\n/gm, (_, room: string) => names.map((name) => `${room}${attribute(name, values[name])}\n`).join(''))
    // A hook's options are an object, not props.
    .replace(/^( *)\.\.\.knobs,\n/gm, (_, room: string) => names.map((name) => `${room}${name}: ${written(values[name])},\n`).join(''))
    .replace(/([\w-]+)=\{knobs\.(\w+)\}/g, (_, prop: string, name: string) => attribute(prop, values[name]))
    .replace(/(?<!\$)\{knobs\.(\w+)\}/g, (_, name: string) => words(values[name]))
    .replace(/\bknobs\.(\w+)/g, (_, name: string) => written(values[name]));

  // Where nothing is given, nothing is held open for it.
  out = out.replace(/^( *)(<[\w.]+)\n *\/>/gm, '$1$2 />').replace(/^( *)\{\n *\},\n/gm, '');

  const icons = [...new Set(order.flatMap((name) => { const value = values[name]; return isIcon(value) ? [value.icon] : []; }))].sort();
  const had = new RegExp(`^import \\{ ([^}]*) \\} from '${ICONS}';\n`, 'm').exec(out);
  if (had) out = out.replace(had[0], '');
  const all = [...new Set([...(had?.[1]?.split(', ') ?? []), ...icons])].sort();
  if (all.length) out = `import { ${all.join(', ')} } from '${ICONS}';\n${out}`;

  if (/\buseState\b/.test(out)) {
    const react = /^import \{ ([^}]*) \} from 'react';\n/m.exec(out);
    const hooks = [...new Set([...(react?.[1]?.split(', ') ?? []), 'useState'])].sort();
    out = `import { ${hooks.join(', ')} } from 'react';\n${react ? out.replace(react[0], '') : out}`;
  }
  out = tidied(out);
  // The scope the stage is set to is an element round what is drawn.
  if (density) out = out.replace(/(?<=^export default function [\s\S]*)^  return \(\n([\s\S]*?)^  \);$/m, (_, drawn: string) => `  return (\n    <div data-density="${density}">\n${drawn.replace(/^(?=.)/gm, '  ')}    </div>\n  );`);
  return out;
}
