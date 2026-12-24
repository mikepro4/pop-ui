// Reads the stages (site/stages/<part>.tsx): each part as an application would hold it, and what its panel needs to know.
// They are bundled once for Node, with the drawing of a stage beside them, so that the build knows what each page asks of
// the package and the tests can draw one.
import { build } from 'esbuild';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { panelOf } from './src/panel-of.ts';
import { codeOf, heldBy, printed } from './src/print.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', 'src');

/** The package by its own name, from its sources beside this folder: what a reader copies is what runs here. */
export const ENTRIES = { '@mikepro4/pop-ui/react': 'react/index.ts', '@mikepro4/pop-ui/draft': 'draft/index.ts', '@mikepro4/pop-ui/icons': 'icons/index.ts', '@mikepro4/pop-ui/icons/shapes': 'icons/shapes.ts', '@mikepro4/pop-ui/lights': 'lights/index.ts', '@mikepro4/pop-ui/time': 'time/index.ts' };
export const alias = Object.fromEntries(Object.entries(ENTRIES).map(([name, file]) => [name, path.join(src, file)]));

/** @typedef {import('./src/knob.ts').StageOf} StageOf */
/** @typedef {{ code: string, knobs: import('./src/panel-of.ts').Knob[], first: number, start: import('./src/knob.ts').Values, touch?: import('./src/knob.ts').Values, width?: number, height?: number, wide?: true }} Staged  what a page carries of its stage */

/** The options every bundle of the stages has. @satisfies {import('esbuild').BuildOptions} */
export const BUNDLE = /** @type {const} */ ({ bundle: true, format: 'esm', jsx: 'automatic', alias, external: ['react', 'react-dom', 'react/*', 'react-dom/*'], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' });

/** The parts that have no stage, and why. Every other one has: a test holds the two together. @type {Readonly<Record<string, string>>} */
export const WITHOUT = {
  colour: 'Variables of a stylesheet: they take no props, and every other stage is drawn in them.',
  corners: 'Variables of a stylesheet: they take no props, and every other stage has these corners.',
  cursors: 'Variables of a stylesheet: seen only as a pointer rests on a part that sets one.',
  density: 'Every stage has it: the choice beside Copy.',
  kinds: 'Classes and an attribute for elements of your own: they are seen in Layers, Timeline and ToolRail.',
  motion: 'Variables of a stylesheet: seen as any other part moves.',
  tokens: 'The list of the names of all the variables.',
  type: 'Classes and variables for words of your own: every other stage is set in them.',
  'hit-test': 'Sums, with nothing drawn: at work in SelectionBox.',
  'key-table': 'A table and its checks, with nothing drawn: KeysSheet shows one.',
  look: 'A type and its sums, with nothing drawn: Label and Plate draw one.',
  'look-states': 'A type and its sums, with nothing drawn: LookEditor makes one.',
  'safe-area': 'Room for a notch and a keyboard, which a stage in the middle of a page does not have.',
  scrollbars: 'One script for the head of a whole page: this site has it.',
  'time-model': 'Sums, with nothing drawn: Timeline and CurveEditor show them.',
  'track-bar-key': 'What Timeline hands to a row you draw yourself: types alone.',
};

/** The slugs that have a stage. */
export const stageNames = () => globSync('stages/*.tsx', { cwd: here }).map((file) => path.basename(file, '.tsx')).sort();

/**
 * Every stage, checked against the props of its part. `Stage` is the drawing of one and `parts` what stands on each: both from the
 * one bundle, so that they share what the panel holds.
 * @param {readonly import('./src/sections.ts').Part[]} parts
 */
export async function readStages(parts) {
  const names = stageNames();
  const entry = [`export { Stage } from './src/stage.ts';`, ...names.map((name, i) => `import * as s${i} from './stages/${name}.tsx';`), `export const files = { ${names.map((name, i) => `${JSON.stringify(name)}: s${i}`).join(', ')} };`].join('\n');
  const outfile = path.join(here, '.made', `stages-${process.pid}.mjs`);
  await build({ ...BUNDLE, stdin: { contents: entry, resolveDir: here, loader: 'ts' }, outfile });
  /** @type {{ Stage: typeof import('./src/stage.ts').Stage, files: Record<string, { default: import('react').ComponentType, stage: StageOf }> }} */
  const { Stage, files } = await import(`${pathToFileURL(outfile).href}?${Date.now()}`);
  const specs = parts.map((one) => one.spec);
  /** @type {Map<string, Staged>} */
  const stages = new Map();
  /** @type {string[]} */
  const wrong = [];
  for (const [slug, { stage }] of Object.entries(files)) {
    const part = parts.find((one) => one.slug === slug);
    if (!part) throw new Error(`site/stages/${slug}.tsx: no part has this name`);
    const code = codeOf(readFileSync(path.join(here, 'stages', `${slug}.tsx`), 'utf8'));
    /** @type {import('./src/panel-of.ts').Knob[]} */
    let knobs = [];
    try {
      knobs = panelOf(slug, part.spec, specs, stage, heldBy(code));
    } catch (error) {
      wrong.push(error instanceof Error ? error.message : String(error));
    }
    stages.set(slug, { code, knobs, first: stage.first.length, start: stage.start, ...(stage.touch ? { touch: stage.touch } : {}), ...(stage.width ? { width: stage.width } : {}), ...(stage.height ? { height: stage.height } : {}), ...(stage.wide ? { wide: stage.wide } : {}) });
  }
  if (wrong.length) throw new Error(wrong.join('\n'));
  return { stages, Stage, drawn: new Map(Object.entries(files).map(([slug, one]) => /** @type {const} */ ([slug, one.default]))) };
}

/** The code of a stage as it begins: what the page's text for programs shows. */
export const startCode = (/** @type {Staged} */ stage) => printed(stage.code, stage.knobs.map((one) => one.name), stage.start);

/** The package's component sheets in the order it brings them, each with the classes that are its own: those no other sheet names as often. */
const sheets = (() => {
  const files = [...readFileSync(path.join(src, 'styles', 'index.css'), 'utf8').matchAll(/@import "\.\/(components\/[^"]+)"/g)].map(([, file = '']) => file);
  /** @type {Map<string, { file: string, times: number }>} */
  const owner = new Map();
  for (const file of files) {
    const css = readFileSync(path.join(src, 'styles', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    /** @type {Map<string, number>} */
    const times = new Map();
    for (const [, one = ''] of css.matchAll(/\.(pu-[a-z][a-z_-]*)/g)) times.set(one, (times.get(one) ?? 0) + 1);
    for (const [one, n] of times) if (n > (owner.get(one)?.times ?? 0)) owner.set(one, { file, times: n });
  }
  return { files, owner };
})();

/** The component sheets a stage is drawn with. */
export const sheetsOf = (/** @type {string} */ slug) => sheetsFor(`export { Stage } from './src/stage.ts'; export { default } from './stages/${slug}.tsx';`);

/** The component sheets that some code is drawn with, each a path from src/styles: those with a class of their own named in its bundle. */
export async function sheetsFor(/** @type {string} */ contents) {
  const made = await build({ ...BUNDLE, stdin: { contents, resolveDir: here, loader: 'ts' }, minify: true, write: false });
  const named = new Set((made.outputFiles[0]?.text ?? '').match(/\bpu-[a-z][a-z_-]*/g) ?? []);
  const used = new Set([...sheets.owner].filter(([one]) => named.has(one)).map(([, { file }]) => file));
  return sheets.files.filter((file) => used.has(file));
}
