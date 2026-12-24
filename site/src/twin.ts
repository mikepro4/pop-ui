// The Markdown twin of a part's page, and llms.txt: the same words for a reader that is a program.
import { jobOf, JOBS, PACKAGE, shortOf, SITE, type Block, type Page, type Part } from './sections.ts';

/** What stands at the head of every text a program reads: which package, and which it is not. */
export type Setup = { version: string; about: string; rules: readonly string[] };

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
    page.facts.map((one) => `- ${one.name}: ${one.text}`).join('\n'),
    fenced('ts', page.bring),
    `${WARNING} It is not on a registry yet, and installs from its release:`,
    fenced('sh', install(setup.version)),
    ...page.sections.flatMap((one) => [`## ${one.title}`, ...one.blocks.map(written)]),
    `All parts: ${SITE}/llms.txt`,
    '',
  ].join('\n\n').trimEnd() + '\n';
}

/** Instructions first, then a line for each part, under what it does in an editor. */
export function llmsOf(parts: readonly Part[], setup: Setup): string {
  const line = ({ slug, spec }: Part): string => `- [${spec.name}](${SITE}/components/${slug}.md) \`${spec.entry}\`: ${shortOf(spec.purpose)}`;
  return [
    '# POP UI',
    `> ${setup.about}`,
    [
      `- ${WARNING}`,
      `- Install: \`${install(setup.version)}\`. It is not on a registry yet. React 19 or later.`,
      `- Import \`${PACKAGE}/styles.css\` once, at the root.`,
      '- Every value is yours to hold: draw it on `onInput`, keep it as one step to undo on `onCommit`, put it back on `onCancel`.',
      '- No part takes a size: `data-density="compact | comfortable | touch"` and `data-theme="dark | light"` on any element set what is inside it.',
      '- Read a part’s page before you write its props. Each line below links to it as text, and says the entry it is imported from.',
    ].join('\n'),
    '## Undo, and words still being typed',
    setup.rules.map((one) => `- ${one}`).join('\n'),
    ...JOBS.flatMap((job) => {
      const mine = parts.filter((one) => jobOf(one.spec) === job);
      return mine.length ? [`## ${job.name}`, mine.map(line).join('\n')] : [];
    }),
  ].join('\n\n') + '\n';
}
