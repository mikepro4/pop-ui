// How a coding agent is given POP UI. A person copies the prompt; it sends the agent to /start.md, which says how the
// package is set up and what to keep to. The same text is a skill as it stands (a name and a description at its head), and
// one line puts it where an agent looks for those: then it is read by itself, whenever the work calls for it.
import { PACKAGE, SITE } from './sections.ts';

export const START = `${SITE}/start.md`;
/** The skill's name, which is also its folder's. */
export const SKILL = 'pop-ui';

/** What a person gives their agent, for the whole of POP UI or for one part. */
export const promptFor = (part?: { name: string; slug: string }): string =>
  part
    ? `Use POP UI’s ${part.name} in this project. First read ${START} and do what it says, then read ${SITE}/components/${part.slug}.md. Ask me where it goes and what it works on.`
    : `Use POP UI for the editor in this project. First read ${START} and do what it says. Then ask me what to build.`;

export type Agent = { name: string; was?: string; /** Which of it, where one maker's read two folders. */ where?: string; folder: '.claude/skills' | '.agents/skills' | '.grok/skills' };

/**
 * The agents, and the folder of a project where each reads a skill, as the maker's own documentation has it. Each address
 * was read on 24 December 2026. One whose folder its maker does not write down is not here.
 */
export const AGENTS: readonly Agent[] = [
  // https://code.claude.com/docs/en/skills
  { name: 'Claude Code', folder: '.claude/skills' },
  // https://learn.chatgpt.com/docs/build-skills (developers.openai.com/codex/skills leads there)
  { name: 'Codex', folder: '.agents/skills' },
  // https://docs.grok.com/build/agents-window/skills (cursor.com/docs/context/skills leads there)
  { name: 'Grok Build', was: 'Cursor', where: 'Agents Window', folder: '.agents/skills' },
  { name: 'Grok Build', where: 'terminal', folder: '.grok/skills' },
  // https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills
  { name: 'GitHub Copilot', folder: '.agents/skills' },
  // https://geminicli.com/docs/cli/skills/
  { name: 'Gemini CLI', folder: '.agents/skills' },
  // https://docs.devin.ai/desktop/cascade/skills, and for its earlier name https://docs.devin.ai/desktop/devin-desktop-faq
  { name: 'Devin Desktop', was: 'Windsurf', folder: '.agents/skills' },
  // https://opencode.ai/docs/skills/
  { name: 'OpenCode', folder: '.agents/skills' },
];

export const labelOf = (one: Agent): string => (one.where ? `${one.name}, ${one.where}` : one.name);

/** The line that keeps the text in a project, for the agents that read `folder`. */
export const keepLine = (folder: Agent['folder']): string => `curl -fsSL --create-dirs -o ${folder}/${SKILL}/SKILL.md ${START}`;

/** For an agent that has no skills: one line for the file of instructions it reads. */
export const LINE = `Before you work on this project’s editor, read ${START}.`;

export const BRING = `import '${PACKAGE}/styles.css';`;
export const BRING_TAILWIND = 'With Tailwind 4, leave that out. Your stylesheet begins so, and is imported before any other:';

export const AGENTS_PAGE = {
  name: 'Agents',
  lead: 'Everything here is written for a program as well as for a person. Give your agent the prompt, and it finds the rest.',
  keep: 'Keep it in the project',
  keepSays: 'One file, and your agent reads it by itself whenever the work calls for it.',
  keepText: 'Run your agent’s line in the project’s folder.',
  keepPress: 'A press on a name copies it.',
  hand: 'By hand',
  handSays: 'What the text has your agent do first.',
  handText: 'The package is not on npm. It is attached to its GitHub release, and installs from there. The project needs React 19 or later.',
  handThen: 'Then, once, at the root:',
  other: 'Any other agent',
  otherSays: 'One without skills reads a file of your project’s instructions, most often `AGENTS.md`.',
  otherText: 'Put this line there:',
  reads: 'What it reads',
  readsSays: 'The same words as the pages, as text.',
} as const;

/** The texts for a program, as the page and its twin name them. */
export const TEXTS = [
  { href: '/start.md', name: 'start.md', text: 'How to set POP UI up, what to keep to, and what to try before the work is done. Everything else is reached from it.' },
  { href: '/llms.txt', name: 'llms.txt', text: 'A line for every part, under what it does in an editor.' },
  { href: '/contracts.md', name: 'contracts.md', text: 'Undo, typing, keys, scrolling, touch and accessibility, in full.' },
  { href: '/components/dial.md', name: 'components/dial.md', text: 'One part. Every page of this site is text as well, at its own address with `.md` after it.' },
] as const;

/** Who reads a folder, and the lines as they stand on the page. */
export const keptBy = (folder: Agent['folder']): string => AGENTS.filter((one) => one.folder === folder).map(labelOf).join('; ');
export const KEEP_CODE = [...new Set(AGENTS.map((one) => one.folder))].map((folder) => `# ${keptBy(folder)}\n${keepLine(folder)}`).join('\n\n');
