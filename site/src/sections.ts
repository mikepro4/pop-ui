// What a part's page says, made from its spec: one list of sections, each a few plain blocks. The page (part-page.ts) and
// its Markdown twin (twin.ts) both draw this list and neither reads the spec by itself, so the two say the same.
import type { Spec } from '../../src/spec.ts';

/** A row of a list of things: its name, what is said of it, and what is said under that. */
export type Row = { name: string; text: string; note?: string };

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: readonly string[]; counted?: boolean }
  | { kind: 'rows'; heads: readonly [string, string]; rows: readonly Row[]; keys?: boolean }
  | { kind: 'names'; names: readonly string[] }
  | { kind: 'code'; language: 'ts' | 'tsx' | 'css' | 'html' | 'sh'; code: string }
  | { kind: 'choices'; choices: readonly { do: string; dont: string }[] }
  | { kind: 'links'; links: readonly { name: string; slug: string }[] };

export type Section = { id: string; title: string; blocks: readonly Block[] };

export type Page = {
  slug: string;
  name: string;
  purpose: string;
  /** In few words, under the name. */
  facts: readonly Row[];
  /** The line that brings it into a file. */
  bring: string;
  /** The part is live at the head of its page, with its code: the page leaves its first section to that. */
  live: boolean;
  /** Where it is seen, for one that shows nothing by itself: words, and links to other parts. */
  seen?: readonly (string | { slug: string; name: string })[];
  sections: readonly Section[];
};

/**
 * A part as the build finds it: its spec, its address, which is the name of the spec's file, and which of its names another
 * entry of the package gives.
 */
export type Part = { slug: string; spec: Spec; elsewhere?: Readonly<Record<string, string>> };

export const PACKAGE = '@mikepro4/pop-ui';
export const SITE = 'https://ui.poppp.design';
export const REPOSITORY = 'https://github.com/mikepro4/pop-ui';

/** Where a link in a file of the repository leads from the site: to a page of the site by its path, and to another file of the repository on GitHub. */
export const leadsTo = (to: string): string => (to.startsWith(`${SITE}/`) ? to.slice(SITE.length) : to.startsWith('https:') ? to : `${REPOSITORY}/blob/main/${to}`);

/**
 * What an application's own stylesheet begins with. Tried in Tailwind 4 under Next.js and Vite. It is right for every version of
 * the package as long as it is the first to load: the first sheet a page loads settles the order of its layers.
 */
export const WITH_TAILWIND = `@layer theme, base, pop-ui, components, utilities;
@import 'tailwindcss';
@import '${PACKAGE}/styles.css';`;
/** What it is for, said wherever it stands. */
export const RESETS = 'What resets bare elements has to come before the layer `pop-ui`, or buttons lose their ground, corners and padding. The first stylesheet a page loads settles the order of its layers, so import your own before any that brings POP UI’s, with the order as its first line.';
export const KEEP_OPTIONS = 'Keep what your import of Tailwind says after its name, such as `prefix(…)` or `source(…)`.';
export const OWN_RESET = 'Styles of your own for bare elements, a reset or `h2 { … }`, belong in a layer named before `pop-ui`, as `reset` is: outside any layer they win over every layer. Tailwind 3’s are outside, so there the stylesheet begins with `@layer reset, pop-ui;` and has `@layer reset { @tailwind base; }` in place of `@tailwind base;`.';

/** The parts by what they do in an editor, not by what kind of control they are. Each part stands under one. */
export const JOBS: readonly { id: string; name: string; says: string; families: readonly string[] }[] = [
  { id: 'time', name: 'Time', says: 'Keys, easing, and the timeline they stand on.', families: ['time'] },
  { id: 'values', name: 'Values', says: 'A number in its row, a choice, a colour, and choosing by what a thing looks like.', families: ['values', 'colour', 'looking'] },
  { id: 'labels', name: 'Labels', says: 'Words on a plate, painted by a look that is plain data.', families: ['labels'] },
  { id: 'canvas', name: 'The picture and the canvas', says: 'Handles, the view, what is chosen, pictures and type.', families: ['picture', 'canvas', 'pictures'] },
  { id: 'frame', name: 'The editor’s frame', says: 'Layers, panels that fold, tabs, and how a thing says that it is loading.', families: ['structure', 'shell', 'feedback'] },
  { id: 'commands', name: 'Commands', says: 'Menus, dialogs, tooltips, toasts, and every key.', families: ['overlays', 'keys'] },
  { id: 'chat', name: 'Chat', says: 'A talk beside the work. Who answers is yours to bring.', families: ['chat'] },
  { id: 'foundations', name: 'Foundations', says: 'Tokens, densities, type, colour and icons, and the hooks the parts are built on.', families: ['foundations', 'hooks'] },
];

export function jobOf(spec: Spec): (typeof JOBS)[number] {
  const job = JOBS.find((one) => one.families.includes(spec.family));
  if (!job) throw new Error(`${spec.name}: no group of the site holds the family “${spec.family}” (JOBS, site/src/sections.ts)`);
  return job;
}

/** Up to the first full stop that ends a sentence. */
export const firstSentence = (text: string): string => /^[\s\S]*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

/** A few words that say nothing by themselves ("On or off.") are followed by the sentence after them. */
const LEAST = 24;

/** What it is in one breath, for a list: its first sentence, as far as a colon or a semicolon that begins to explain it. */
export function shortOf(text: string): string {
  let first = firstSentence(text);
  while (first.length < LEAST && first.length < text.length) first += firstSentence(text.slice(first.length));
  let depth = 0;
  for (let i = 0; i < first.length; i += 1) {
    if (first[i] === '(') depth += 1;
    else if (first[i] === ')') depth -= 1;
    else if (i >= LEAST && !depth && /^[:;]\s/.test(first.slice(i, i + 2))) return `${first.slice(0, i)}.`;
  }
  return first;
}

/** The words an application writes to have the part. A name that is only a type is brought as one. */
export function bringOf({ spec }: Part): string {
  const [first] = spec.exports;
  if (spec.entry === '/styles.css' || !first) return `import '${PACKAGE}/styles.css';`;
  const type = new RegExp(`^export (?:type|interface) ${first}\\b`, 'm').test(spec.api);
  return `import ${type ? 'type ' : ''}{ ${first} } from '${PACKAGE}${spec.entry}';`;
}

/** A spec's weight is held to the code within three in a hundred, so no more figures are said than that. */
const kB = (bytes: number): string => `${bytes < 10_000 ? (bytes / 1000).toFixed(1) : Math.round(bytes / 1000)} kB`;

const says = (id: string, title: string, ...blocks: readonly (Block | false)[]): Section | null => {
  const kept = blocks.filter((one): one is Block => one !== false);
  return kept.length ? { id, title, blocks: kept } : null;
};
const list = (items: readonly string[], counted = false): Block | false => items.length > 0 && { kind: 'list', items, counted };

/** A list whose one row says that there is none is a sentence. */
function keysOf(spec: Spec): Block | false {
  const [only] = spec.keys;
  if (spec.keys.length === 1 && only?.keys === '—') return { kind: 'text', text: only.does };
  return spec.keys.length > 0 && { kind: 'rows', heads: ['Keys', 'What they do'], keys: true, rows: spec.keys.map((one) => ({ name: one.keys, text: one.does })) };
}

/** `staged` is the code of the part's stage as it begins, where it has one: it stands for the spec's example. `seen` is the
 *  sentence of a part that has none (SEEN, stages.mjs). */
export function pageOf(part: Part, all: readonly Part[], staged?: string, seen?: string): Page {
  if (!staged && !part.spec.example) throw new Error(`${part.spec.name} has neither a stage (site/stages/${part.slug}.tsx) nor an example`);
  const { slug, spec } = part;
  const job = jobOf(spec);
  const beside = all.filter((one) => one !== part && jobOf(one.spec) === job);
  const styles = spec.entry === '/styles.css';
  const others = Object.entries(part.elsewhere ?? {});
  const elsewhere = [...new Set(others.map(([, entry]) => entry))].map((entry) => `From \`${PACKAGE}${entry}\`, and not \`${PACKAGE}${spec.entry}\`: ${others.filter(([, one]) => one === entry).map(([name]) => `\`${name}\``).join(', ')}.`);
  const sections = [
    says('usage', 'In use', { kind: 'code', language: styles && !staged ? 'css' : 'tsx', code: staged ?? spec.example ?? '' }),
    // A stage shows the thing at work; an example beside it says how an application sets it up.
    says('example', styles ? 'In a stylesheet' : 'In an application', staged !== undefined && spec.example !== undefined && { kind: 'code', language: styles ? 'css' : 'tsx', code: spec.example }),
    says('contract', 'What it keeps to', list(spec.contract, true)),
    says('lacks', 'What it does not do', list(spec.lacks ?? [])),
    says('anatomy', 'What it is made of', spec.anatomy.length > 0 && { kind: 'rows', heads: ['Part', 'Measure'], rows: spec.anatomy.map((one) => ({ name: one.part, text: one.measure, ...(one.note ? { note: one.note } : {}) })) }),
    says('states', 'Its states', spec.states.length > 0 && { kind: 'rows', heads: ['State', 'What it shows'], rows: spec.states.map((one) => ({ name: one.state, text: one.shows })) }),
    says('keys', 'Keys', keysOf(spec)),
    says('pointer', 'Mouse and trackpad', list(spec.pointer)),
    says('touch', 'Under a finger', list(spec.touch)),
    says('accessibility', 'For a screen reader', {
      kind: 'rows',
      heads: ['What', 'How'],
      rows: [
        { name: 'Role', text: spec.a11y.role },
        { name: 'Name', text: spec.a11y.name },
        { name: 'Says', text: spec.a11y.says },
      ],
    }, list(spec.a11y.notes ?? [])),
    says('choices', 'Do and do not', spec.doDont.length > 0 && { kind: 'choices', choices: spec.doDont }),
    says('api', 'API', spec.exports.length > 0 && { kind: 'names', names: spec.exports }, elsewhere.length > 0 && { kind: 'text', text: elsewhere.join(' ') }, { kind: 'code', language: styles && !spec.exports.length ? 'css' : 'ts', code: spec.api }),
    says('tokens', 'Tokens it reads', spec.tokens.length > 0 && { kind: 'names', names: spec.tokens }),
    says('size', 'Size', spec.size !== undefined && { kind: 'text', text: `${kB(spec.size)}, minified and gzipped, with everything of POP UI it needs and without React or the styles. Parts share much of it, so a second one adds less.` }),
    says('beside', `Also in ${job.name}`, beside.length > 0 && { kind: 'links', links: beside.map((one) => ({ name: one.spec.name, slug: one.slug })) }),
  ];
  return {
    slug,
    name: spec.name,
    purpose: spec.purpose,
    live: staged !== undefined,
    ...(seen === undefined ? {} : { seen: seen.split(/\{([^}]*)\}/).map((one, i) => (i % 2 ? { slug: one, name: all.find(({ slug }) => slug === one)?.spec.name ?? one } : one)) }),
    bring: bringOf(part),
    facts: [
      { name: 'Status', text: spec.entry === '/draft' ? 'A draft: it may change in any release.' : 'Out of the drafts: a break is written in the changelog.' },
      { name: 'Roadmap', text: spec.release },
      ...(spec.size === undefined ? [] : [{ name: 'Size', text: `${kB(spec.size)} gzipped` }]),
    ],
    sections: sections.filter((one) => one !== null),
  };
}
