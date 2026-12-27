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
export const alias = Object.fromEntries(Object.entries({ ...ENTRIES, '@mikepro4/pop-ui/styles.css': 'styles/index.css' }).map(([name, file]) => [name, path.join(src, file)]));

/** @typedef {import('./src/knob.ts').StageOf} StageOf */
/** @typedef {{ code: string, knobs: import('./src/panel-of.ts').Knob[], first: number, start: import('./src/knob.ts').Values, touch?: import('./src/knob.ts').Values, width?: number, height?: number, wide?: true }} Staged  what a page carries of its stage */

/** The options every bundle of the stages has. A sheet that a file brings is left out of it: a page has those of its own parts. @satisfies {import('esbuild').BuildOptions} */
export const BUNDLE = /** @type {const} */ ({ bundle: true, format: 'esm', jsx: 'automatic', alias, external: ['react', 'react-dom', 'react/*', 'react-dom/*'], define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'empty' }, logLevel: 'warning' });

/**
 * The parts that show nothing by themselves, each with the one sentence its page has in the place of a stage: where it is seen.
 * `{slug}` is a link to that part's page. Every other part has a stage: the build and the tests refuse one with neither (`shownBy`).
 * @type {Readonly<Record<string, string>>}
 */
export const SEEN = {
  look: 'It is a description, and draws nothing by itself: {label} and {plate} draw the look they are given.',
  'safe-area': 'It is room and no drawing: seen at the edges of a phone’s screen, where a {sheet} stands clear of the home strip.',
  scrollbars: 'It is the bars of a whole page: seen on this one, on Windows and Linux alone.',
};

/** What is wrong where a part has neither a stage nor a sentence, or both, or its sentence leads nowhere. */
export const shownBy = (/** @type {readonly { slug: string }[]} */ parts, /** @type {{ has(slug: string): boolean }} */ stages, seen = SEEN) => unseen(parts, stages, seen).map(([, why]) => why);

/** The same, each with the part it is said of. @returns {[slug: string, why: string][]} */
function unseen(/** @type {readonly { slug: string }[]} */ parts, /** @type {{ has(slug: string): boolean }} */ stages, seen = SEEN) {
  const slugs = new Set(parts.map((one) => one.slug));
  return [
    ...parts.flatMap(({ slug }) => /** @type {[string, string][]} */ (stages.has(slug) ? (seen[slug] ? [[slug, `${slug} has a stage, and a sentence in SEEN (site/stages.mjs) that says it has none`]] : []) : seen[slug] ? [] : [[slug, `${slug} cannot be tried: give it a stage (site/stages/${slug}.tsx) or, where it shows nothing by itself, a sentence that says where it is seen (SEEN, site/stages.mjs)`]])),
    ...Object.entries(seen).flatMap(([slug, says]) => /** @type {[string, string][]} */ ([
      ...(slugs.has(slug) ? [] : [[slug, `SEEN (site/stages.mjs) names ${slug}, and no part has this name`]]),
      ...[...says.matchAll(/\{([^}]*)\}/g)].flatMap(([, to = '']) => (stages.has(to) ? [] : [[slug, `SEEN (site/stages.mjs): ${slug} is not seen in ${to}, which has no stage`]])),
    ])),
  ];
}

/** The slugs that have a stage. */
export const stageNames = (dir = 'stages') => globSync(`${dir}/*.tsx`, { cwd: here }).map((file) => path.basename(file, '.tsx')).sort();

/**
 * Every stage, checked against the props of its part. `Stage` is the drawing of one on its page, `Standing` in its tile on the wall, and `drawn` what stands on each: all from the
 * one bundle, so that they share what the panel holds. One that is wrong stops them all, unless there is a `left` to write it
 * into: then the others are read without it.
 * @param {readonly import('./src/sections.ts').Part[]} parts
 * @param {Map<string, string>} [left]  why a page cannot be made, by its name
 * @param {string} [dir]  where they stand, from this folder
 */
export async function readStages(parts, left, dir = 'stages') {
  let names = stageNames(dir);
  const { Stage, Standing, files } = await opened(names, dir).catch(async (error) => {
    if (!left) throw error;
    const had = left.size;
    for (const name of names) await opened([name], dir, 'silent').catch((why) => left.set(`components/${name}`, `its stage cannot be read: ${reason(why)}`));
    if (left.size === had) throw error;
    names = names.filter((name) => !left.has(`components/${name}`));
    return opened(names, dir);
  });
  const specs = parts.map((one) => one.spec);
  /** @type {Map<string, Staged>} */
  const stages = new Map();
  /** @type {[slug: string, why: string][]} */
  const wrong = [];
  for (const [slug, { stage }] of Object.entries(files)) {
    const part = parts.find((one) => one.slug === slug);
    if (!part) {
      wrong.push([slug, `site/stages/${slug}.tsx: no part has this name`]);
      continue;
    }
    /** @type {import('./src/panel-of.ts').Knob[]} */
    let knobs = [];
    let code = '';
    try {
      code = codeOf(readFileSync(path.join(here, dir, `${slug}.tsx`), 'utf8'));
      knobs = panelOf(slug, part.spec, specs, stage, heldBy(code));
    } catch (error) {
      wrong.push([slug, reason(error)]);
      continue;
    }
    stages.set(slug, { code, knobs, first: stage.first.length, start: stage.start, ...(stage.touch ? { touch: stage.touch } : {}), ...(stage.width ? { width: stage.width } : {}), ...(stage.height ? { height: stage.height } : {}), ...(stage.wide ? { wide: stage.wide } : {}) });
  }
  wrong.push(...unseen(parts, { has: (slug) => slug in files || !!left?.has(`components/${slug}`) }));
  if (wrong.length && !left) throw new Error(wrong.map(([, why]) => why).join('\n'));
  for (const [slug, why] of wrong) {
    left?.set(`components/${slug}`, why);
    stages.delete(slug);
  }
  return { stages, Stage, Standing, drawn: new Map(Object.entries(files).map(([slug, one]) => /** @type {const} */ ([slug, one.default]))) };
}

const reason = (/** @type {unknown} */ error) => (error instanceof Error ? error.message : String(error));

/**
 * Those stages in one bundle, as they run.
 * @returns {Promise<{ Stage: typeof import('./src/stage.ts').Stage, Standing: typeof import('./src/wall-tile.ts').Standing, files: Record<string, { default: import('react').ComponentType, stage: StageOf }> }>}
 */
async function opened(/** @type {readonly string[]} */ names, /** @type {string} */ dir, /** @type {'warning' | 'silent'} */ logLevel = 'warning') {
  const entry = [`export { Stage } from './src/stage.ts'; export { Standing } from './src/wall-tile.ts';`, ...names.map((name, i) => `import * as s${i} from './${dir}/${name}.tsx';`), `export const files = { ${names.map((name, i) => `${JSON.stringify(name)}: s${i}`).join(', ')} };`].join('\n');
  const outfile = path.join(here, '.made', `stages-${process.pid}-${(turn += 1)}.mjs`);
  await build({ ...BUNDLE, logLevel, stdin: { contents: entry, resolveDir: here, loader: 'ts' }, outfile });
  return await import(pathToFileURL(outfile).href);
}
let turn = 0;

/** What a stage's part begins with in its tile on the wall. @param {Staged} stage @returns {import('./src/wall-tile.ts').With} */
export const withOf = (stage) => ({ start: stage.start, ...(stage.touch ? { touch: stage.touch } : {}), taken: heldBy(stage.code) });

/** The code of a stage as it begins: what the page's text for programs shows. */
export const startCode = (/** @type {Staged} */ stage) => printed(stage.code, stage.knobs.map((one) => one.name), stage.start);

/**
 * The package's component sheets in the order it brings them, each with the classes that are its own. A class that several
 * name (a button inside another part) is of the one that names most of its part's classes, or, where they name as many, of
 * the one of whose names it is the largest share.
 */
const sheets = (() => {
  const files = [...readFileSync(path.join(src, 'styles', 'index.css'), 'utf8').matchAll(/@import "\.\/(components\/[^"]+)"/g)].map(([, file = '']) => file);
  const partOf = (/** @type {string} */ one) => one.split('__')[0];
  /** @type {Map<string, { file: string, of: number, share: number }>} */
  const owner = new Map();
  for (const file of files) {
    const css = readFileSync(path.join(src, 'styles', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const named = [...css.matchAll(/\.(pu-[a-z][a-z_-]*)/g)].map(([, one = '']) => one);
    const classes = [...new Set(named)];
    for (const one of classes) {
      const of = classes.filter((other) => partOf(other) === partOf(one)).length;
      const share = named.filter((other) => other === one).length / named.length;
      const now = owner.get(one);
      if (!now || of > now.of || (of === now.of && share > now.share)) owner.set(one, { file, of, share });
    }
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
