// What the scripts share that build something in a new project, as a stranger has one: with the package as it is published, and
// nothing of this repository beside it. The projects are made in a folder of their own and taken away again.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const words = process.argv.slice(2);
export const has = (/** @type {string} */ word) => words.includes(`--${word}`);
export const said = (/** @type {string} */ word) => (has(word) ? words[words.indexOf(`--${word}`) + 1] : undefined);

/** React is the one this repository is tested with. */
const { react, 'react-dom': reactDom, '@types/node': typesNode, '@types/react': typesReact, '@types/react-dom': typesDom } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).devDependencies;
export const REACT = { react, 'react-dom': reactDom };
/** The types a new project of either framework has from its own template. */
export const TYPES = { '@types/node': typesNode, '@types/react': typesReact, '@types/react-dom': typesDom, typescript: '5.9.3' };
export const VITE = { vite: '8.4.6', '@vitejs/plugin-react': '6.4.0' };

export const json = (/** @type {unknown} */ value) => `${JSON.stringify(value, null, 2)}\n`;
/** As strict as TypeScript is by a word, and in what Vite's own template asks beside it: nothing in a file is left unread.
 * `include` is `src` where the packages' declarations are checked too: Vite's settings file would have Vite's own checked with them. */
export const compiler = (/** @type {object} */ more, include = ['**/*.ts', '**/*.tsx']) => json({
  compilerOptions: {
    target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', noEmit: true, isolatedModules: true,
    strict: true, noUnusedLocals: true, noUnusedParameters: true, noFallthroughCasesInSwitch: true, verbatimModuleSyntax: true, erasableSyntaxOnly: true, ...more,
  },
  include,
  exclude: ['node_modules'],
});

export const run = (/** @type {string} */ cwd, /** @type {string} */ command, /** @type {string[]} */ ...args) => {
  const { status, error } = spawnSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', CI: '1' } });
  if (error || status !== 0) throw new Error(`${command} ${args.join(' ').slice(0, 200)}: ${error?.message ?? `ended with ${status}`}`);
};

/** The files of a project, written; its package.json has the package as `from` gives it. */
export function writeProject(/** @type {string} */ at, /** @type {string} */ from, /** @type {{ build: string, files: Record<string, string>, dependencies?: Record<string, string>, devDependencies: Record<string, string> }} */ { build, files, dependencies, devDependencies }) {
  const own = { name: 'a-project', private: true, type: 'module', scripts: { build }, dependencies: { ...REACT, '@mikepro4/pop-ui': /^https?:/.test(from) ? from : `file:${from}`, ...dependencies }, devDependencies };
  for (const [to, text] of Object.entries({ ...files, 'package.json': json(own) })) {
    mkdirSync(path.dirname(path.join(at, to)), { recursive: true });
    writeFileSync(path.join(at, to), text);
  }
}
export function buildProject(/** @type {string} */ at) {
  run(at, 'npm', 'install', '--no-audit', '--no-fund', '--loglevel=error');
  run(at, 'npm', 'run', '--silent', 'build');
}

/** Does `work` in a folder that is gone when it is done (it stays with --keep), given the package: the address or the file after --from, or what this checkout packs. */
export async function inNewFolder(/** @type {(folder: string, from: string) => Promise<void>} */ work) {
  const folder = mkdtempSync(path.join(tmpdir(), 'pop-ui-project-'));
  try {
    let from = said('from');
    if (from && existsSync(from)) from = path.resolve(from);
    if (!from) {
      run(root, 'npm', 'pack', '--silent', '--pack-destination', folder);
      from = path.join(folder, globSync('*.tgz', { cwd: folder })[0] ?? '');
    }
    await work(folder, from);
    if (has('keep')) console.log(`It stays in ${folder}`);
  } finally {
    if (!has('keep')) rmSync(folder, { recursive: true, force: true });
  }
}

/** @returns {Promise<number>} */
const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    server.close(() => done(port));
  });
});

/** The built project served by its framework, and `pages` of it gone through by the audit that came with the package. */
export async function audited(/** @type {string} */ at, /** @type {(port: number) => string[]} */ serve, /** @type {readonly string[]} */ pages, /** @type {readonly string[]} */ options = []) {
  const port = await freePort();
  const [command = '', ...args] = serve(port);
  const server = spawn(process.execPath, [path.join(at, 'node_modules', command, command === 'next' ? 'dist/bin/next' : 'bin/vite.js'), ...args], { cwd: at, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    const address = `http://127.0.0.1:${port}`;
    for (let tries = 0; !(await fetch(address).then((answer) => answer.ok, () => false)); tries += 1) {
      if (tries > 200 || server.exitCode !== null) throw new Error(`${command} does not serve what it built`);
      await new Promise((done) => setTimeout(done, 100));
    }
    run(at, process.execPath, path.join(at, 'node_modules/@mikepro4/pop-ui/dist/cli.js'), 'audit', ...pages.map((page) => address + page), ...options, ...words.filter((one) => one.startsWith('--chrome')));
  } finally {
    server.kill();
  }
}
export const vitePreview = (/** @type {number} */ port) => ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
