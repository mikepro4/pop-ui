// The first page of ui.poppp.design: what the kit is in one sentence, the prompt that gives it to an agent, and a small editor
// made of its parts, to be used where it stands. It is written out whole as the site is built (build.mjs) and reads with no
// script; what is live in it stands in islands, each taken over when a reader is near it (home-client.ts).
import { createElement as h, type ReactElement } from 'react';
import { AGENTS, promptFor } from './agents.ts';
import { copies, Shell } from './part-page.ts';

export const HOME = {
  title: 'POP UI: the interface kit for design and motion applications',
  name: 'The interface kit for design and motion applications.',
  /** What is in it, and on what terms. */
  says: (parts: number): string => `${parts} parts for React: a timeline, curves, layers, selection, colour, menus. Free, under the MIT licence.`,
  /** What stands on the line of the presses until one is made. */
  rests: (version: string): string => (version.includes('-') ? `${version} is a prerelease. It installs from its GitHub release, and is not on npm.` : `${version} installs from its GitHub release. It is not on npm.`),
  prompted: 'The prompt is copied. Give it to your agent in your project: it reads the setup, then asks what to build.',
  start: 'Start by hand, in five steps',
  installed: 'The line is copied. Run it in your project’s folder. It needs React 19 or later.',
} as const;

/** The live pieces of the page, by the names its places have. */
export type Island = 'picture' | 'layers' | 'values' | 'time' | 'scrub' | 'curve' | 'key';

const CARDS: readonly { live: Island; name: string; says: string }[] = [
  { live: 'scrub', name: 'Scrub a value', says: 'Every move of the hand is an input, to draw. Letting go is one commit, to keep.' },
  { live: 'curve', name: 'Shape a curve', says: 'Pull a handle and the marks show the spacing at equal times. Let go, and it runs.' },
  { live: 'key', name: 'Key it on a timeline', says: 'Move the playhead, then change the value: a key stands there, and its curve with it.' },
];

/** The agents once each, in the maker's own words for them. */
const NAMES = [...new Set(AGENTS.map((one) => one.name))];

/** The install line, with its middle left out where it has no room: what is installed stays in sight. */
function Line({ install }: { install: string }): ReactElement {
  const cut = install.lastIndexOf('/') + 1;
  return h('div', { className: 'home-install' },
    h('code', { 'aria-label': install }, h('span', null, install.slice(0, cut)), h('span', null, install.slice(cut))),
    copies(install, 'Copy', 'home-install__copy', { says: HOME.installed, name: 'Copy the install line' }));
}

export type HomeProps = { parts: number; /** How many of them can be tried: the others show nothing by themselves. */ tried: number; version: string; install: string; /** Each island as it stands before it runs. */ drawn: Readonly<Record<Island, string>> };

export function HomePage({ parts, tried, version, install, drawn }: HomeProps): ReactElement {
  const island = (live: Island, className = ''): ReactElement => h('div', { className: `doc-waits ${className}`.trim(), 'data-island': live, dangerouslySetInnerHTML: { __html: drawn[live] } });
  return h(Shell, { address: '', text: '/llms.txt', className: 'home' },
    h('main', null,
      h('div', { className: 'home-head' },
        h('h1', null, HOME.name),
        h('p', { className: 'home-says' }, HOME.says(parts)),
        copies(promptFor(), 'Copy prompt', 'home-prompt', { says: HOME.prompted }),
        // Where nothing can be pressed the prompt is there to be read, and to be chosen by hand.
        h('noscript', null, h('p', { className: 'home-words' }, promptFor())),
        h('p', { className: 'home-agents' }, `For ${NAMES.slice(0, -1).join(', ')} and ${NAMES.at(-1)}`),
        h(Line, { install }),
        h('p', { className: 'home-told', role: 'status', 'data-told': '' }, HOME.rests(version)),
        h('p', { className: 'home-start' }, h('a', { href: '/start' }, HOME.start))),
      h('section', { className: 'home-editor', 'aria-label': 'A small editor made of these parts', 'data-near': '' }, island('layers', 'home-editor__layers'), island('picture', 'home-editor__rest'), island('values', 'home-editor__values'), island('time', 'home-editor__time')),
      h('div', { className: 'home-cards' }, CARDS.map((one) =>
        h('section', { key: one.live, className: `home-card home-card--${one.live}`, 'aria-labelledby': `card-${one.live}` },
          h('div', { className: 'home-card__stage' }, island(one.live)),
          h('h2', { id: `card-${one.live}` }, one.name), h('p', null, one.says)))),
      h('p', { className: 'home-all' }, h('a', { href: '/components' }, `All ${parts} parts, ${tried} of them live`), h('a', { href: '/editor' }, 'An editor in one file, to take'))));
}
