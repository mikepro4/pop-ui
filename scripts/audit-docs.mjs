// The audit over the documentation: every page the site build left in site/out, with nothing passed over.
//
//   npm run site && npm run audit:docs                    every page
//   npm run audit:docs -- --share 2/4                     the second quarter of them (CI looks at the four side by side)
//   npm run audit:docs -- --only menu /components/menu    these pages alone, with any option of `pop-ui audit`
//
// It serves the pages itself, on a port nobody uses, and runs the command as anybody would. It ends as the command does: 0 where
// nothing was found, 1 where something was, 2 where it could not look.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSite } from '../site/serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'site', 'out');
if (!existsSync(path.join(out, 'index.html'))) {
  console.error('There is no built documentation: npm ci --prefix site, then npm run site.');
  process.exit(2);
}

const args = process.argv.slice(2);
const at = args.indexOf('--share');
const [, share = '1', of = '1'] = /^(\d+)\/(\d+)$/.exec(at < 0 ? '1/1' : (args.splice(at, 2)[1] ?? '')) ?? [];
const named = args.filter((one) => one.startsWith('/'));
const options = args.filter((one) => !one.startsWith('/'));

/** Every page, by its address: `/`, `/components`, `/components/menu`… The one for what is missing is asked for by a name nothing has. */
const pages = readdirSync(out, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.html'))
  .map((file) => `/${file.split(path.sep).join('/').replace(/\.html$/, '').replace(/^404$/, 'nothing-here')}`.replace(/\/index$/, '/'))
  .sort();
const mine = named.length ? named : pages.filter((_, i) => i % Number(of) === Number(share) - 1);

const server = createSite(out);
server.listen(0, '127.0.0.1', () => {
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const child = spawn(process.execPath, [path.join(root, 'src', 'cli.ts'), 'audit', ...mine.map((page) => `http://localhost:${port}${page}`), ...options], { stdio: 'inherit' });
  for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP'])) process.on(signal, () => child.kill(signal));
  child.on('exit', (code) => {
    server.close();
    server.closeAllConnections();
    process.exitCode = code ?? 2;
  });
});
