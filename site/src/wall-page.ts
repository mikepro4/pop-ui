// The wall of parts: every part of the package under what it does in an editor, at rest and at work where it stands. One that
// shows nothing by itself says where it is seen, and one drawn small is used on its page. The page
// is written out with all of them drawn; each runs once a reader is near it (wall-client.ts).
import { createElement as h, Fragment, type ReactElement } from 'react';
import { Find, Shell } from './part-page.ts';
import { jobOf, JOBS, type Part } from './sections.ts';
import { TILES, type Tile } from './wall-tiles.ts';
import type { With } from './wall-tile.ts';

/** A tile as the build made it: its part drawn, what it begins with, and which pack of scripts it comes in. */
export type Drawn = { html: string; with: With; /** None for one that asks for no script. */ pack?: number; wide?: boolean; width?: number; height?: number };
/** Where a part that draws nothing by itself is seen, in its page's own words: a part it names is a link. */
export type Seen = readonly (string | { slug: string; name: string })[];

function drawTile(part: Part, tile: Tile, drawn: Drawn | undefined, seen: Seen | undefined): ReactElement {
  const { slug, spec } = part;
  const address = `/components/${slug}`;
  const id = `tile-${slug}`;
  const { mini } = tile;
  const width = tile.width ?? drawn?.width;
  const island = drawn && h('div', { className: 'doc-waits', 'data-stands': drawn.pack === undefined ? undefined : slug, 'data-pack': drawn.pack, 'data-with': drawn.pack === undefined ? undefined : JSON.stringify(drawn.with), 'data-wide': drawn.wide ? '' : undefined, style: mini ? { width: mini.width, height: mini.height } : { width, height: drawn.height }, dangerouslySetInnerHTML: { __html: drawn.html } });
  return h('article', { key: slug, className: 'wall-tile', 'data-span': tile.span, 'data-tall': tile.tall ? '' : undefined, 'aria-labelledby': id, 'data-find': [spec.name, ...spec.exports].join(' ') },
    h('div', { className: 'wall-tile__stage' },
      // A miniature is the part itself, drawn small: it is looked at here, and used on its page.
      mini ? h('div', { className: 'wall-tile__mini', inert: true, style: { '--w': mini.width, '--h': mini.shown } as object }, island)
        : island ?? (seen ? h('p', { className: 'wall-tile__seen' }, seen.map((one, i) => h(Fragment, { key: i }, typeof one === 'string' ? one : h('a', { href: `/components/${one.slug}` }, one.name)))) : null)),
    h('div', { className: 'wall-tile__says' },
      h('h3', { id }, h('a', { href: address, 'data-opens': '' }, spec.name)), h('p', null, tile.says),
      mini ? h('p', { className: 'wall-tile__open' }, h('a', { href: address, 'aria-label': `Open ${spec.name} at full size` }, 'Open at full size')) : null));
}

/** The parts of each job, in the order they hang in. */
export function hung(parts: readonly Part[]): { job: (typeof JOBS)[number]; tiles: { part: Part; tile: Tile }[] }[] {
  const order = Object.keys(TILES);
  return JOBS.map((job) => ({
    job,
    tiles: parts.filter((one) => jobOf(one.spec) === job).toSorted((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug)).map((part) => {
      const tile = TILES[part.slug];
      if (!tile) throw new Error(`${part.slug} hangs nowhere on the wall: say what a hand does with it (TILES, site/src/wall-tiles.ts)`);
      return { part, tile };
    }),
  }));
}

export function WallPage({ parts, drawn, seen }: { parts: readonly Part[]; drawn: Readonly<Record<string, Drawn>>; seen: Readonly<Record<string, Seen>> }): ReactElement {
  const jobs = hung(parts);
  const small = parts.filter((one) => TILES[one.slug]?.mini).map((one) => one.spec.name);
  return h(Shell, { address: 'components', text: '/llms.txt', className: 'wall' },
    h('main', null,
      h('div', { className: 'wall-head' },
        h('h1', null, 'Components'),
        h('p', { className: 'doc-lead' }, `${parts.length} parts of an editor, ${Object.keys(drawn).length} of them live. Use one where it stands, or press its name for its page.${small.length ? ` ${new Intl.ListFormat('en').format(small)} ${small.length > 1 ? 'are' : 'is'} drawn small here, and used on its page.` : ''}`)),
      h('div', { className: 'wall-bar' },
        h('nav', { className: 'wall-jobs', 'aria-label': 'By job' }, jobs.map(({ job, tiles }) => h('a', { key: job.id, href: `#${job.id}` }, job.name, ' ', h('span', null, tiles.length)))),
        h(Find, { label: 'Find a part', within: 'parts-all', one: 'part', many: 'parts' })),
      h('div', { id: 'parts-all' }, jobs.map(({ job, tiles }) =>
        h('section', { key: job.id, className: 'wall-job', 'aria-labelledby': job.id, 'data-finds': '' },
          h('div', { className: 'wall-job__head' }, h('h2', { id: job.id }, job.name), h('p', null, job.says)),
          h('div', { className: 'wall-grid' }, tiles.map(({ part, tile }) => drawTile(part, tile, drawn[part.slug], seen[part.slug]))))))));
}
