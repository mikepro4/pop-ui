// What the page of a release says on GitHub: what it looks like, how to begin, and its section of CHANGELOG.md.
//
//   node scripts/notes.mjs v0.2.0     prints it; the release workflow gives it to the release
//
// A prerelease has no section, and its page says where the changes are written. A release without one is refused.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readChangelog, withWholeLinks } from '../site/src/changelog.ts';
import { REPOSITORY, SITE } from '../site/src/sections.ts';
import { install } from '../site/src/twin.ts';

/** The first commands under “Begin” in the README: a new project with the editor of its picture in it. */
const COMMANDS = /^## Begin\n[^]*?```sh\n([^]*?)```/m.exec(readFileSync(new URL('../README.md', import.meta.url), 'utf8'))?.[1]?.trimEnd();
if (!COMMANDS) throw new Error('README.md has lost the commands under “Begin”');

function beginning(/** @type {string} */ version) {
  const picture = `${REPOSITORY.replace('github.com', 'raw.githubusercontent.com')}/v${version}/docs/pictures/editor`;
  return `<a href="${SITE}/editor"><picture><source media="(prefers-color-scheme: dark)" srcset="${picture}-dark.png"><img src="${picture}-light.png" alt="A small motion editor made with POP UI: layers, a picture, a timeline and the values of what is chosen."></picture></a>

This editor is one file written with POP UI. [Use it](${SITE}/editor), or have it in a new Next.js project of your own ([where it goes, and the same with Vite](${REPOSITORY}/blob/v${version}/README.md#begin)):

\`\`\`sh
${COMMANDS}
\`\`\`

Or install the package alone, in any project with React 19:

\`\`\`sh
${install(version)}
\`\`\`
`;
}

export function notesOf(/** @type {string} */ tag, releases = readChangelog()) {
  const version = tag.replace(/^v/, '');
  const release = releases.find((one) => one.name === version);
  if (release) return `${beginning(version)}\n${withWholeLinks(release.source)}\n`;
  if (!version.includes('-')) throw new Error(`CHANGELOG.md has no section “## ${version}”: a release says what is new in it`);
  return `The package of ${tag}, built by this repository's workflow from the tag. What changed is in CHANGELOG.md.\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [tag = ''] = process.argv.slice(2);
  if (!/^v\d+\.\d+\.\d+/.test(tag)) throw new Error('node scripts/notes.mjs <a tag, such as v0.2.0>');
  process.stdout.write(notesOf(tag));
}
