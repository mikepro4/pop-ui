// Builds the examples as a stranger would: each file of examples/ in a new project of Vite's and in one of Next.js's, with the
// package as it is published, and nothing of this repository beside it.
//
//   node scripts/examples.mjs                     the package as this checkout packs it   (npm run examples)
//   node scripts/examples.mjs --from <package>    a release's: the address of its tarball, or a file
//   node scripts/examples.mjs --only vite         one of the two
//   node scripts/examples.mjs --audit             each is opened, too, and gone through by the package's own audit (it asks for a Chrome)
//   node scripts/examples.mjs --keep              the projects stay, and it says where
import { cpSync, globSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { audited, buildProject, compiler, has, inNewFolder, root, said, TYPES, VITE, vitePreview, writeProject } from './project.mjs';

/** Next.js is the one the site of this repository is built with. */
const { next } = JSON.parse(readFileSync(path.join(root, 'site/package.json'), 'utf8')).dependencies;

/** @typedef {{ name: string, build: string, serve: (port: number) => string[], at: string, dependencies?: Record<string, string>, devDependencies: Record<string, string>, files: Record<string, string> }} Project  `at` is where the example goes */
/** @type {Record<string, Project>} */
const PROJECTS = {
  vite: {
    name: 'Vite',
    build: 'tsc && vite build',
    serve: vitePreview,
    at: 'src',
    devDependencies: { ...TYPES, ...VITE },
    files: {
      'index.html': '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>One file</title>\n    <style>:root { color-scheme: light dark } body { margin: 0 }</style>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n',
      'vite.config.ts': "import react from '@vitejs/plugin-react';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [react()] });\n",
      // The package's own declarations are checked here too.
      'tsconfig.json': compiler({ jsx: 'react-jsx', types: ['vite/client'], skipLibCheck: false }, ['src']),
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport Example from './example';\n\ncreateRoot(document.getElementById('root')!).render(<Example />);\n",
    },
  },
  next: {
    name: 'Next.js',
    build: 'next build',
    serve: (port) => ['next', 'start', '-H', '127.0.0.1', '-p', String(port)],
    at: 'app',
    dependencies: { next },
    devDependencies: TYPES,
    files: {
      'tsconfig.json': compiler({ jsx: 'preserve', skipLibCheck: true, allowJs: true, esModuleInterop: true, resolveJsonModule: true, incremental: true, plugins: [{ name: 'next' }] }),
      'app/layout.tsx': "import type { ReactNode } from 'react';\n\nexport const metadata = { title: 'One file' };\nexport const viewport = { viewportFit: 'cover' as const };\n\nexport default function Layout({ children }: { children: ReactNode }) {\n  return (\n    <html lang=\"en\" style={{ colorScheme: 'light dark' }}>\n      <body style={{ margin: 0 }}>{children}</body>\n    </html>\n  );\n}\n",
      'app/page.tsx': "export { default } from './example';\n",
    },
  },
};

const only = said('only');
if (only && !PROJECTS[only]) throw new Error(`--only ${only}: there are ${Object.keys(PROJECTS).join(' and ')}`);
await inNewFolder(async (folder, from) => {
  for (const file of globSync('examples/*/*.tsx', { cwd: root }).sort())
    for (const [kind, project] of Object.entries(PROJECTS)) {
      if (only && only !== kind) continue;
      const at = path.join(folder, `${path.basename(path.dirname(file))}-${kind}`);
      console.log(`\n${file}, in a new project of ${project.name}`);
      writeProject(at, from, project);
      cpSync(path.join(root, file), path.join(at, project.at, 'example.tsx'));
      // A file that does not say itself that it runs in the browser is drawn there by a page that does.
      if (kind === 'next' && !/^'use client'/.test(readFileSync(path.join(root, file), 'utf8'))) writeFileSync(path.join(at, 'app/page.tsx'), `'use client';\n\n${project.files['app/page.tsx']}`);
      buildProject(at);
      if (has('audit')) await audited(at, project.serve, ['/']);
      if (!has('keep')) rmSync(at, { recursive: true, force: true });
    }
  console.log(`\nEach is built${has('audit') ? ', and the audit finds nothing' : ''}, from ${from}.`);
});
