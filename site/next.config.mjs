// The pages of the parts, exported as plain files. The build puts what it needs of them into site/out (pages.mjs); this
// configuration only makes them. `.made` is written by it first: what each page says, read from the specs.
import path from 'node:path';
import { ENTRIES } from './stages.mjs';

const repository = path.resolve(import.meta.dirname, '..');

/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  distDir: '.pages',
  // The parts are read from the package's own sources beside this folder.
  turbopack: { root: repository, resolveAlias: Object.fromEntries(Object.entries(ENTRIES).map(([name, file]) => [name, `../src/${file}`])) },
  images: { unoptimized: true },
  poweredByHeader: false,
};
