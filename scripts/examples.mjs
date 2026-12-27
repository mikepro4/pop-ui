// Builds the examples as a stranger would: each file of examples/ in a new project of Vite's and in one of Next.js's, with the
// package as it is published, and nothing of this repository beside it. The projects are made in a folder of their own and
// taken away again.
//
//   node scripts/examples.mjs                     the package as this checkout packs it   (npm run examples)
//   node scripts/examples.mjs --from <package>    a release's: the address of its tarball, or a file
//   node scripts/examples.mjs --only vite         one of the two
//   node scripts/examples.mjs --audit             each is opened, too, and gone through by the package's own audit (it asks for a Chrome)
//   node scripts/examples.mjs --keep              the projects stay, and it says where
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const words = process.argv.slice(2);
const has = (/** @type {string} */ word) => words.includes(`--${word}`);
const said = (/** @type {string} */ word) => (has(word) ? words[words.indexOf(`--${word}`) + 1] : undefined);
/** React and Next.js are the ones this repository is tested with. */
const { react, 'react-dom': reactDom, '@types/react': typesReact, '@types/react-dom': typesDom } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).devDependencies;
const { next } = JSON.parse(readFileSync(path.join(root, 'site/package.json'), 'utf8')).dependencies;
const TYPES = { '@types/react': typesReact, '@types/react-dom': typesDom, typescript: '5.9.3' };

const json = (/** @type {unknown} */ value) => `${JSON.stringify(value, null, 2)}\n`;
/** As strict as TypeScript is by a word; where it can, the package's own declarations are checked with it. */
const compiler = (/** @type {object} */ more) => json({ compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], module: 'ESNext', moduleResolution: 'bundler', strict: true, noEmit: true, isolatedModules: true, ...more }, include: ['**/*.ts', '**/*.tsx'], exclude: ['node_modules'] });

/** @typedef {{ dependencies: Record<string, string>, devDependencies: Record<string, string>, build: string, serve: (port: number) => string[], at: string, files: Record<string, string> }} Project  `at` is where the example goes */
/** @type {Record<string, Project>} */
const PROJECTS = {
  vite: {
    dependencies: {},
    devDependencies: { ...TYPES, vite: '8.4.6', '@vitejs/plugin-react': '6.4.0' },
    build: 'tsc && vite build',
    serve: (port) => ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    at: 'src',
    files: {
      'index.html': '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>One file</title>\n    <style>:root { color-scheme: light dark } body { margin: 0 }</style>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n',
      'vite.config.ts': "import react from '@vitejs/plugin-react';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [react()] });\n",
      'tsconfig.json': compiler({ jsx: 'react-jsx', types: ['vite/client'], skipLibCheck: false }),
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport Example from './example';\n\ncreateRoot(document.getElementById('root')!).render(<Example />);\n",
    },
  },
  next: {
    dependencies: { next },
    devDependencies: TYPES,
    build: 'next build',
    serve: (port) => ['next', 'start', '-H', '127.0.0.1', '-p', String(port)],
    at: 'app',
    files: {
      'tsconfig.json': compiler({ jsx: 'preserve', skipLibCheck: true, allowJs: true, esModuleInterop: true, resolveJsonModule: true, incremental: true, plugins: [{ name: 'next' }] }),
      'app/layout.tsx': "import type { ReactNode } from 'react';\n\nexport const metadata = { title: 'One file' };\nexport const viewport = { viewportFit: 'cover' as const };\n\nexport default function Layout({ children }: { children: ReactNode }) {\n  return (\n    <html lang=\"en\" style={{ colorScheme: 'light dark' }}>\n      <body style={{ margin: 0 }}>{children}</body>\n    </html>\n  );\n}\n",
      'app/page.tsx': "export { default } from './example';\n",
    },
  },
};

const run = (/** @type {string} */ cwd, /** @type {string} */ command, /** @type {string[]} */ ...args) => {
  const { status, error } = spawnSync(command, args, { cwd, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', CI: '1' } });
  if (error || status !== 0) throw new Error(`${command} ${args.join(' ')}: ${error?.message ?? `ended with ${status}`}`);
};
/** @returns {Promise<number>} */
const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    server.close(() => done(port));
  });
});

/** The project served as its framework serves it, and gone through by the command that came with the package. */
async function audited(/** @type {string} */ at, /** @type {Project} */ { serve }) {
  const port = await freePort();
  const [command = '', ...args] = serve(port);
  const server = spawn(process.execPath, [path.join(at, 'node_modules', command, command === 'next' ? 'dist/bin/next' : 'bin/vite.js'), ...args], { cwd: at, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    const address = `http://127.0.0.1:${port}`;
    for (let tries = 0; !(await fetch(address).then((answer) => answer.ok, () => false)); tries += 1) {
      if (tries > 200 || server.exitCode !== null) throw new Error(`${command} does not serve what it built`);
      await new Promise((done) => setTimeout(done, 100));
    }
    run(at, process.execPath, path.join(at, 'node_modules/@mikepro4/pop-ui/dist/cli.js'), 'audit', address, ...words.filter((one) => one.startsWith('--chrome')));
  } finally {
    server.kill();
  }
}

const only = said('only');
if (only && !PROJECTS[only]) throw new Error(`--only ${only}: there are ${Object.keys(PROJECTS).join(' and ')}`);
const work = mkdtempSync(path.join(tmpdir(), 'pop-ui-examples-'));
try {
  let from = said('from');
  if (from && existsSync(from)) from = path.resolve(from);
  if (!from) {
    run(root, 'npm', 'pack', '--silent', '--pack-destination', work);
    from = path.join(work, globSync('*.tgz', { cwd: work })[0] ?? '');
  }
  for (const file of globSync('examples/*/*.tsx', { cwd: root }).sort())
    for (const [name, project] of Object.entries(PROJECTS)) {
      if (only && only !== name) continue;
      const at = path.join(work, `${path.basename(path.dirname(file))}-${name}`);
      console.log(`\n${file}, in a new project of ${name === 'vite' ? 'Vite' : 'Next.js'}`);
      for (const [to, text] of Object.entries({ ...project.files, 'package.json': json({ name: 'an-example', private: true, type: 'module', scripts: { build: project.build }, dependencies: { react, 'react-dom': reactDom, '@mikepro4/pop-ui': /^https?:/.test(from) ? from : `file:${from}`, ...project.dependencies }, devDependencies: project.devDependencies }) })) {
        mkdirSync(path.dirname(path.join(at, to)), { recursive: true });
        writeFileSync(path.join(at, to), text);
      }
      cpSync(path.join(root, file), path.join(at, project.at, 'example.tsx'));
      run(at, 'npm', 'install', '--no-audit', '--no-fund', '--loglevel=error');
      run(at, 'npm', 'run', '--silent', 'build');
      if (has('audit')) await audited(at, project);
      if (!has('keep')) rmSync(at, { recursive: true, force: true });
    }
  console.log(`\nEach is built${has('audit') ? ', and the audit finds nothing' : ''}, from ${from}.${has('keep') ? `\nThey stay in ${work}` : ''}`);
} finally {
  if (!has('keep')) rmSync(work, { recursive: true, force: true });
}
