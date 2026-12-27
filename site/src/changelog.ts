// CHANGELOG.md as the site shows it: a page for each release, made as the site is built. The words are the file's own; what
// is added is an address for each release, and a link from a part's name to its page.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leadsTo, SITE, type Part } from './sections.ts';

export type Entry = { text: string; under: readonly Entry[]; code?: string };
export type ChangeBlock = { kind: 'text'; text: string } | { kind: 'entries'; entries: readonly Entry[] } | { kind: 'table'; heads: readonly string[]; rows: readonly (readonly string[])[] };
export type ChangeGroup = { id: string; title: string; count: number; blocks: readonly ChangeBlock[] };
export type Release = { slug: string; name: string; date: string; says: string; groups: readonly ChangeGroup[]; source: string };

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'CHANGELOG.md');
const idOf = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The lines of a group as its paragraphs, its lists and its tables. A line that is none of what the file is written in stops the build. */
function blocksOf(lines: readonly string[]): ChangeBlock[] {
  type Open = { text: string; under: Open[]; code?: string };
  const out: (Exclude<ChangeBlock, { kind: 'entries' }> | { kind: 'entries'; entries: Open[] })[] = [];
  let open: Open[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (!line.trim()) continue;
    const item = /^( *)- (.*)$/.exec(line);
    const last = out.at(-1);
    if (item) {
      const [, room = '', text = ''] = item;
      const deep = room.length / 2;
      const one: Open = { text, under: [] };
      if (deep === 0) {
        if (last?.kind === 'entries') last.entries.push(one);
        else out.push({ kind: 'entries', entries: [one] });
      } else {
        const over = open[deep - 1];
        if (!over) throw new Error(`CHANGELOG.md: “${line.trim().slice(0, 60)}” stands under nothing`);
        over.under.push(one);
      }
      open = [...open.slice(0, deep), one];
    } else if (/^ *```/.test(line)) {
      const end = lines.findIndex((other, at) => at > i && /^ *```$/.test(other));
      const over = open.at(-1);
      if (end < 0 || !over) throw new Error('CHANGELOG.md: a block of code that does not end, or stands under nothing');
      const room = /^ */.exec(line)?.[0].length ?? 0;
      over.code = lines.slice(i + 1, end).map((one) => one.slice(room)).join('\n');
      i = end;
    } else if (line.startsWith('|')) {
      const after = lines.findIndex((other, at) => at > i && !other.startsWith('|'));
      const end = after < 0 ? lines.length : after;
      // Its second line is only what makes it a table.
      const [heads = [], , ...rows] = lines.slice(i, end).map((one) => one.split('|').slice(1, -1).map((cell) => cell.trim()));
      out.push({ kind: 'table', heads, rows });
      open = [];
      i = end - 1;
    } else if (/^\S/.test(line)) {
      out.push({ kind: 'text', text: line });
      open = [];
    } else throw new Error(`CHANGELOG.md: “${line.trim().slice(0, 60)}” is written in a way the site does not read (site/src/changelog.ts)`);
  }
  return out;
}

export function readChangelog(text = readFileSync(FILE, 'utf8')): Release[] {
  const releases = text.split(/^## /m).slice(1).map((source): Release => {
    const [head = '', ...lines] = source.trimEnd().split('\n');
    const [, name = '', date = ''] = /^(\S+)(?: \((.+)\))?$/.exec(head) ?? [];
    if (!name) throw new Error(`CHANGELOG.md: “${head}” is not a release`);
    const body = lines.join('\n').trim();
    const [says = '', ...groups] = body.split(/^### /m);
    return {
      slug: name.toLowerCase(), name, date, says: says.trim(), source: body,
      groups: groups.map((group) => {
        const [title = '', ...rest] = group.trimEnd().split('\n');
        const blocks = blocksOf(rest);
        return { id: idOf(title), title, count: blocks.reduce((sum, one) => sum + (one.kind === 'entries' ? one.entries.length : 0), 0), blocks };
      }),
    };
  });
  if (!releases.length) throw new Error('CHANGELOG.md has no release');
  return releases;
}

/** The page of a part by each name it brings: its component, its hook, its functions. */
export function pagesByName(parts: readonly Part[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { slug, spec } of parts) for (const name of spec.exports) if (new RegExp(`^export (?:declare )?(?:function|const) ${name}\\b`, 'm').test(spec.api)) out[name] ??= slug;
  return out;
}

/** The same words with every link whole, for where they are read outside the repository. */
export const withWholeLinks = (text: string): string => text.replace(/(\[[^[\]]+\]\()(?!https:)([^)\s]+)\)/g, (_, words: string, to: string) => `${words}${leadsTo(to)})`);

export const RELEASED = 'What has changed, by release. Each break is written with what to change.';

export const changelogTwin = (releases: readonly Release[]): string =>
  ['# Changelog', RELEASED, releases.map((one) => `- [${one.name}](${SITE}/changelog/${one.slug}.md)${one.date ? `, ${one.date}` : ''}: ${one.groups.map((group) => `${group.title} ${group.count}`).join(', ')}`).join('\n')].join('\n\n') + '\n';

export const releaseTwin = (one: Release): string => `# POP UI ${one.name}${one.date ? ` (${one.date})` : ''}\n\n${withWholeLinks(one.source.replace(/^### /gm, '## '))}\n\nAll releases: ${SITE}/changelog.md\n`;
