// Builds the package into dist/: TypeScript writes one .js and one .d.ts per source file (never a bundle, so
// "use client" stays at the head of every client file, and relative imports are rewritten from .ts to .js), then
// the declarations' imports are spelt .js as well, and the stylesheets are copied into dist/styles, each with the order of the layers at its head
// and with what it says of `:hover` held to a pointer that hovers (scripts/styles/hover.mjs). Tests and their helpers are left out.
//
//   node scripts/build.mjs        (or npm run build)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gateHover } from './styles/hover.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

rmSync(dist, { recursive: true, force: true });

const tsc = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
if (!existsSync(tsc)) {
  console.error('The build needs TypeScript: run npm ci first.');
  process.exit(1);
}
const run = spawnSync(tsc, ['-p', path.join(root, 'tsconfig.build.json')], { stdio: 'inherit' });
if (run.status !== 0) process.exit(run.status ?? 1);

/**
 * Every file under `dir` whose name ends in `ending`.
 * @param {string} dir @param {string} ending @returns {string[]}
 */
function filesUnder(dir, ending) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? filesUnder(full, ending) : name.endsWith(ending) ? [full] : [];
  });
}

// TypeScript rewrites the imports of the .js files but writes the declaration files' imports as the source spells
// them; a consumer's TypeScript reads ".js" everywhere, so the declarations are spelt the same way.
for (const file of filesUnder(dist, '.d.ts')) {
  const text = readFileSync(file, 'utf8');
  const fixed = text.replace(/((?:from|import)\s*\(?\s*)(['"])(\.{1,2}\/[^'"]+)\.ts\2/g, '$1$2$3.js$2');
  if (fixed !== text) writeFileSync(file, fixed);
}

const styles = path.join(root, 'src', 'styles');

/**
 * The first statement of every sheet but index.css, which has its own two. A page may load any of them first (the package gives
 * each one), and the first sheet of a page settles the order of its layers. Read from index.css, so there is one order.
 */
const [outer = '', inner = ''] = [...readFileSync(path.join(styles, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/^@layer ([^;{]+);/gm)].map(([, names]) => names);
if (!/(?:^|, )pop-ui$/.test(outer) || !inner.startsWith('pop-ui.')) throw new Error('src/styles/index.css no longer begins with its two orders of layers');
const ORDER = `@layer ${outer.replace(/pop-ui$/, inner)};\n`;

/**
 * Copies every .css file under `from` to the same place under `to`.
 * @param {string} from @param {string} to
 */
function copyCss(from, to) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const source = path.join(from, name);
    if (statSync(source).isDirectory()) copyCss(source, path.join(to, name));
    else if (name.endsWith('.css')) writeFileSync(path.join(to, name), (source === path.join(styles, 'index.css') ? '' : ORDER) + gateHover(readFileSync(source, 'utf8')));
  }
}
copyCss(styles, path.join(dist, 'styles'));

console.log('Built dist/: one .js and one .d.ts per source file, and the stylesheets in dist/styles.');
