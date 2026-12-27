// What an agent is given to read: /start.md, which is a skill as it stands, and the page of the agents as text.
import { AGENTS, AGENTS_PAGE, BRING, BRING_TAILWIND, KEEP_CODE, LINE, promptFor, SKILL, START, TEXTS } from './agents.ts';
import { contractsOf, ONE_HISTORY, STEP } from './contracts.ts';
import { KEEP_OPTIONS, OWN_RESET, PACKAGE, RESETS, SITE, WITH_TAILWIND } from './sections.ts';
import { install, WARNING, type Setup } from './twin.ts';

const FENCE = '```';
const fenced = (language: string, code: string): string => `${FENCE}${language}\n${code}\n${FENCE}`;

/** What an agent reads first. */
export function startOf(setup: Setup): string {
  const calls = contractsOf(setup).sections.flatMap((one) => one.blocks).find((block) => block.kind === 'rows');
  if (calls?.kind !== 'rows') throw new Error('the contracts have lost what is called and what to do (contracts.ts)');
  return [
    `---\nname: ${SKILL}\ndescription: How to build an editor with POP UI (${PACKAGE}), React parts for editing such as dials, value rows, colour, easing, a timeline, layers, inspectors, menus and undo. Use it when a project has this package, or when asked to add or change an editor, an inspector, a timeline or a control that edits a value.\n---`,
    '# POP UI',
    setup.about,
    `This text stands at ${START}. If you read a copy kept in a project, read it there: the copy may be older than the package.`,
    '## Set it up',
    `1. If \`${PACKAGE}\` is not in the project’s \`package.json\`, install it. It is not on npm, only attached to its GitHub release, so this is the whole line:`,
    fenced('sh', install(setup.version)),
    `   With pnpm, Yarn or Bun it is \`add ${PACKAGE}@\` and the same address. ${WARNING}`,
    '2. The project needs React 19 or later and `react-dom`. The package does not bring them.',
    '3. Import the styles once, at the root:',
    fenced('ts', BRING),
    `   ${RESETS} With Tailwind 4, leave out the import above. The project’s stylesheet begins so, and nothing else imports either:`,
    fenced('css', WITH_TAILWIND),
    `   ${KEEP_OPTIONS} ${OWN_RESET}`,
    '4. The parts follow the page into dark and light: `data-theme`, `dark` or `light`, on any element, or the class `dark`; where its root has neither they look at the page itself. Leave the project’s own way as it is, and give no part a theme of its own. Only a dark page that a server draws needs one of the two on its root, or its first paint is light.',
    '   Set no `data-density` on the root. With none, the parts are as dense as an editor at a desk, and as large as a finger asks where the pointer is one. A density set there takes the second away. No part takes a size.',
    '5. With React Server Components (Next.js), a file that draws a part begins with `\'use client\'`.',
    '## Find the part',
    [
      `Asked for a whole editor, begin with the one in one file (${SITE}/editor.md): a picture and its layers, a timeline with keys and easing, values, one history, menus, and a phone’s form. Change what it draws and what its changes mean.`,
      `${SITE}/llms.txt has a line for every part, under what it does in an editor.`,
      `Read the part’s own page (\`${SITE}/components/<part>.md\`) before you write its props. Do not guess one from another library.`,
      `\`${PACKAGE}/react\` holds what is out of the drafts: a break is written in the changelog. \`${PACKAGE}/draft\` works and is tested, and may change in any release. Each part’s page says which it is in.`,
      'Use a part before you make one. If none does it, make yours of the same variables and hooks.',
    ].map((one) => `- ${one}`).join('\n'),
    '## A value and its undo',
    calls.rows.map((one) => `- ${one.name}: ${one.text}`).join('\n'),
    ONE_HISTORY,
    fenced('tsx', STEP),
    '## A word that is still being typed',
    setup.rules.map((one) => `- ${one}`).join('\n'),
    '## Keep to these',
    [
      'Bind keys with `useKeys`, never by a listener of your own: it knows who gets a key.',
      'Every colour, size and duration is a variable, `--pu-…`. Write no raw value beside a part, and set the accent and the font by their variables.',
      'Give every control a `label` in the reader’s words, and give `disabled` its reason in words.',
      'Whatever a drag, a hover or a right click does must be reached by a key and by a finger as well.',
    ].map((one) => `- ${one}`).join('\n'),
    `The whole of it: ${SITE}/contracts.md. The variables: ${SITE}/foundations.md.`,
    '## Before you say it is done',
    [
      'The project’s type check passes.',
      'One drag is one step of undo, and Esc in the middle of it puts the value back.',
      'Every control works by the keyboard alone.',
      'It reads in dark and in light, and at 390 px wide nothing scrolls sideways.',
      `\`npx --no pop-ui audit <address>\` finds nothing on the running page. The command came with the package; it looks with the Chrome that is on the computer, opens no window, and says of each fault where it is and what to do.`,
    ].map((one) => `- ${one}`).join('\n'),
    `When the package is brought up to a newer release, read ${SITE}/changelog.md first. Then \`npx --no pop-ui upgrade <folder>\` brings the imports and the props of the code in that folder to it, says what it did to each file, and names those it left alone.`,
  ].join('\n\n') + '\n';
}

export function agentsTwin(setup: Setup): string {
  const page = AGENTS_PAGE;
  return [
    `# ${page.name}`, page.lead,
    '## The prompt', fenced('text', promptFor()),
    `## ${page.keep}`, page.keepSays, fenced('sh', KEEP_CODE), `${AGENTS.flatMap((one) => (one.was ? [`${one.name} was ${one.was}`] : [])).join(', and ')}.`,
    `## ${page.hand}`, page.handText, fenced('sh', install(setup.version)), page.handThen, fenced('ts', BRING), BRING_TAILWIND, fenced('css', WITH_TAILWIND), KEEP_OPTIONS,
    `## ${page.other}`, page.otherSays, fenced('text', LINE),
    `## ${page.reads}`, TEXTS.map((one) => `- [${one.name}](${SITE}${one.href}): ${one.text}`).join('\n'),
  ].join('\n\n') + '\n';
}
