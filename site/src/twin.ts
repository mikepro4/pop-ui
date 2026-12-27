// The Markdown twin of a part's page, and llms.txt: the same words for a reader that is a program.
import type { Contracts } from './contracts.ts';
import type { Foundation, PartTokens, TokenBlock } from './foundations.ts';
import { addsOf, addWith } from './registry.ts';
import { jobOf, JOBS, PACKAGE, RESETS, shortOf, SITE, type Block, type Page, type Part } from './sections.ts';

/** What stands at the head of every text a program reads: which package, and which it is not. */
export type Setup = { version: string; about: string; rules: readonly string[]; example: string };

const FENCE = '```';
const fenced = (language: string, code: string): string => `${FENCE}${language}\n${code}\n${FENCE}`;
const cell = (text: string): string => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');

export const WARNING = `The package is \`${PACKAGE}\`. The npm scope \`@pop-ui\` is somebody else’s project: never install it.`;
export const install = (version: string): string => `npm install https://github.com/mikepro4/pop-ui/releases/download/v${version}/mikepro4-pop-ui-${version}.tgz`;

function written(block: Block): string {
  switch (block.kind) {
    case 'text':
      return block.text;
    case 'list':
      return block.items.map((one, i) => `${block.counted ? `${i + 1}.` : '-'} ${one}`).join('\n');
    case 'rows':
      return [`| ${block.heads.join(' | ')} |`, '| --- | --- |', ...block.rows.map((one) => `| ${cell(one.name)} | ${cell(one.note ? `${one.text}${/[.!?]$/.test(one.text) ? '' : '.'} ${one.note}` : one.text)} |`)].join('\n');
    case 'names':
      return block.names.map((one) => `\`${one}\``).join(', ');
    case 'code':
      return fenced(block.language, block.code);
    case 'choices':
      return block.choices.map((one) => `- Do: ${one.do}\n- Do not: ${one.dont}`).join('\n');
    case 'links':
      return block.links.map((one) => `- [${one.name}](${SITE}/components/${one.slug}.md)`).join('\n');
  }
}

export function twinOf(page: Page, setup: Setup): string {
  return [
    `# ${page.name}`,
    page.purpose,
    ...(page.seen ? [page.seen.map((one) => (typeof one === 'string' ? one : `[${one.name}](${SITE}/components/${one.slug}.md)`)).join('')] : []),
    page.facts.map((one) => `- ${one.name}: ${one.text}`).join('\n'),
    fenced('ts', page.bring),
    `${WARNING} It is not on npm yet, and installs from its release:`,
    fenced('sh', install(setup.version)),
    ...(page.live ? [`With shadcn’s command: \`${addWith(page.slug)}\`. ${addsOf('the file under “In use”', page.slug)}`] : []),
    ...page.sections.flatMap((one) => [`## ${one.title}`, ...one.blocks.map(written)]),
    `All parts: ${SITE}/llms.txt`,
    '',
  ].join('\n\n').trimEnd() + '\n';
}

/** The pages that are not a part's, as llms.txt names them. */
const BESIDE = [
  ['start', 'Start here', 'how to set POP UI up in a project, what to keep to, and what to try before the work is done. Read it first.'],
  ['foundations', 'Foundations', 'the shared tokens with their values: colour in both themes, type, space, corners, motion, icons, density, layers; your own accent and font.'],
  ['foundations/tokens', 'The parts’ tokens', 'each part’s own.'],
  ['contracts', 'Contracts', 'what an application must know: inputs and commits, undo while typing, who gets a key, what scrolls, touch, accessibility. Read it before you write an editor.'],
  ['editor', 'An editor in one file', 'a small motion editor, whole: layers, a timeline with keys and easing, values, one history, menus, a phone’s form. Begin with it when an editor is asked for.'],
  ['changelog', 'Changelog', 'by release, with what to change at each break.'],
  ['agents', 'Agents', 'the prompt that begins with this, and the line that keeps it in a project for each agent.'],
] as const;

const tokenTable = (block: TokenBlock): string => {
  const noted = block.rows.some((one) => one.note);
  return [
    ...(block.title ? [`### ${block.title}`, ''] : []),
    `| Token | ${block.heads.join(' | ')} |${noted ? ' |' : ''}`,
    `| ${[...block.heads, 'Token', ...(noted ? [''] : [])].map(() => '---').join(' | ')} |`,
    ...block.rows.map((one) => `| \`${one.name}\` | ${one.cells.map(cell).join(' | ')} |${noted ? ` ${cell(one.note ?? '')} |` : ''}`),
  ].join('\n');
};

export function foundationTwin(page: Foundation): string {
  return [
    `# ${page.name}`,
    page.lead,
    ...page.sections.flatMap((one) => [`## ${one.title}`, one.says, ...one.blocks.map((block) => (block.kind === 'tokens' ? tokenTable(block) : block.kind === 'shown' ? (block.what === 'densities' || block.what === 'yours' ? block.text.replace(/:$/, '.') : `${block.text}\n\n${block.names.join(', ')}`) : written(block)))]),
    `Each part’s own: ${SITE}/foundations/tokens.md`,
  ].join('\n\n') + '\n';
}

export const contractsTwin = (page: Contracts): string =>
  [`# ${page.name}`, page.lead, ...page.sections.flatMap((one) => [`## ${one.title}`, one.says, ...one.blocks.flatMap((block) => (block.kind === 'live' ? [] : [written(block)])), ...(one.more ? [`In full: ${one.more.map((part) => `[${part.name}](${SITE}/components/${part.slug}.md)`).join(', ')}`] : [])])].join('\n\n') + '\n';

export const tokensTwin = (page: { name: string; lead: string; parts: readonly PartTokens[] }): string =>
  [`# ${page.name}`, page.lead, ...page.parts.flatMap((one) => [`## ${one.name}`, ...one.tables.map(tokenTable)])].join('\n\n') + '\n';

/** Instructions first, then a line for each part, under what it does in an editor. */
export function llmsOf(parts: readonly Part[], setup: Setup): string {
  const line = ({ slug, spec }: Part): string => `- [${spec.name}](${SITE}/components/${slug}.md) \`${spec.entry}\`: ${shortOf(spec.purpose)}`;
  return [
    '# POP UI',
    `> ${setup.about}`,
    [
      `- ${WARNING}`,
      `- Install: \`${install(setup.version)}\`. It is not on npm yet. React 19 or later.`,
      `- A project that has shadcn’s \`components.json\` takes a small working file of one part, with the package, by \`${addWith('<part>')}\`. The parts there are: ${SITE}/r/registry.json.`,
      `- Import \`${PACKAGE}/styles.css\` once, at the root. ${RESETS} The order of the layers, for Tailwind 4 and for a reset of your own: ${SITE}/foundations.md.`,
      '- Every value is yours to hold: draw it on `onInput`, keep it as one step to undo on `onCommit`, put it back on `onCancel`.',
      '- No part takes a size: `data-density="compact | comfortable | touch"` and `data-theme="dark | light"` on any element set what is inside it. Set no density at the root: with none, a finger gets its larger sizes by itself.',
      '- Read a part’s page before you write its props. Each line below links to it as text, and says the entry it is imported from.',
    ].join('\n'),
    '## Undo, and words still being typed',
    setup.rules.map((one) => `- ${one}`).join('\n'),
    '## Beside the parts',
    BESIDE.map(([address, name, says]) => `- [${name}](${SITE}/${address}.md): ${says}`).join('\n'),
    ...JOBS.flatMap((job) => {
      const mine = parts.filter((one) => jobOf(one.spec) === job);
      return mine.length ? [`## ${job.name}`, mine.map(line).join('\n')] : [];
    }),
  ].join('\n\n') + '\n';
}
