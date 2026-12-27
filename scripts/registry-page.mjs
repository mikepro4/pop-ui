// The registry as somebody has it who takes from it: every item in a new project of Vite's with Tailwind 4 and shadcn's theme, each
// file where shadcn's command puts it, and nothing changed in any. All of them are type checked and built as Vite's template would.
// With --audit each stands in a card of a page of that project, light and dark by the class `dark`, at a desk and under a finger,
// and the package's own audit goes through it.
//
//   node scripts/registry-page.mjs                          the package as this checkout packs it   (npm run registry)
//   node scripts/registry-page.mjs --audit --only menu,dial these alone are opened
//   node scripts/registry-page.mjs --audit --way scheme     a page with no class: `scheme`, by its color-scheme; `words`, by its colours alone
//   node scripts/registry-page.mjs --audit --views 360-dark  the views of `pop-ui audit`; without it, a desk and the narrowest phone in light and dark
//   node scripts/registry-page.mjs --from <package>         a release's: the address of its tarball, or a file
//   node scripts/registry-page.mjs --keep                   the project stays, and it says where
import { itemOf } from '../site/src/registry.ts';
import { findParts, readSetup } from '../site/src/specs.ts';
import { readStages, startCode } from '../site/stages.mjs';
import { audited, buildProject, compiler, has, inNewFolder, said, TYPES, VITE, vitePreview, writeProject } from './project.mjs';

const WAYS = ['class', 'scheme', 'words'];
const way = said('way') ?? 'class';
if (!WAYS.includes(way)) throw new Error(`--way ${way}: there are ${WAYS.join(', ')}`);

const DARK = '--background: oklch(0.145 0 0); --foreground: oklch(0.985 0 0); --card: oklch(0.205 0 0); --muted: oklch(0.708 0 0); --border: oklch(1 0 0 / 10%); --ring: oklch(0.556 0 0);';
/** What shadcn's own set-up leaves in a project's stylesheet, by the names its components use; and under it the two other ways a page has of being dark. */
const CSS = `@import "tailwindcss";

@custom-variant dark (&:is(.dark *));

:root { --background: oklch(1 0 0); --foreground: oklch(0.145 0 0); --card: oklch(1 0 0); --muted: oklch(0.51 0 0); --border: oklch(0.922 0 0); --ring: oklch(0.708 0 0); }
.dark { ${DARK} }

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-muted: var(--muted);
  --color-border: var(--border);
  --color-ring: var(--ring);
}

@layer base {
  * { @apply border-border outline-ring/50; }
  body { @apply bg-background text-foreground; }
}

:root[data-way="scheme"] { color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root:is([data-way="scheme"], [data-way="words"]) { ${DARK} } }
`;
const PAGE = `import { lazy, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const files = import.meta.glob<{ default: ComponentType }>('./components/pop-ui/*.tsx');
const [, way = 'class', name = ''] = location.pathname.split('/');
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');
root.dataset.way = way;
if (way === 'class') {
  const follow = () => root.classList.toggle('dark', system.matches);
  follow();
  system.addEventListener('change', follow);
}

const file = files['./components/pop-ui/' + name + '.tsx'];
const Part = file && lazy(file);
document.title = name || 'A project';
createRoot(document.getElementById('root')!).render(
  <main className="mx-auto grid max-w-3xl gap-6 p-4 sm:p-8">
    <h1 className="text-2xl font-semibold">A project</h1>
    <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <p className="mb-6 text-sm text-muted">{name}</p>
      <Suspense fallback={null}>{Part && <Part />}</Suspense>
    </section>
  </main>,
);
`;

const [parts, setup] = [await findParts(), readSetup()];
const { stages } = await readStages(parts);
const items = parts.flatMap((part) => {
  const stage = stages.get(part.slug);
  return stage ? [itemOf(part, startCode(stage), setup)] : [];
});
const only = said('only')?.split(',');
const names = items.map((one) => one.name).filter((name) => !only || only.includes(name));

await inNewFolder(async (folder, from) => {
  const project = {
    build: 'tsc && vite build',
    devDependencies: { ...TYPES, ...VITE, tailwindcss: '^4', '@tailwindcss/vite': '^4' },
    files: {
      'index.html': '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>A project</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n',
      'vite.config.ts': "import tailwindcss from '@tailwindcss/vite';\nimport react from '@vitejs/plugin-react';\nimport { defineConfig } from 'vite';\n\nexport default defineConfig({ plugins: [react(), tailwindcss()] });\n",
      'tsconfig.json': compiler({ jsx: 'react-jsx', types: ['vite/client'], skipLibCheck: true }),
      'src/index.css': CSS,
      'src/main.tsx': PAGE,
      ...Object.fromEntries(items.flatMap((one) => one.files.map((file) => [`src/${file.path}`, file.content]))),
    },
  };
  writeProject(folder, from, project);
  buildProject(folder);
  console.log(`\nEvery item of the registry, ${items.length}, is built in one project, from ${from}.`);
  if (!has('audit')) return;
  await audited(folder, vitePreview, names.map((name) => `/${way}/${name}`), ['--views', said('views') ?? 'desk,360', '--all']);
  console.log(`\nThe audit finds nothing in ${names.length === items.length ? 'any of them' : names.join(', ')}.`);
});
