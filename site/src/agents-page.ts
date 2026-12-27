// "Use with your agent": the control that stands on every part's page, and the page of its own.
import { createElement as h, Fragment, type ReactElement, type ReactNode } from 'react';
import { AGENTS, AGENTS_PAGE, BRING, BRING_TAILWIND, KEEP_CODE, keepLine, labelOf, LINE, promptFor, TEXTS } from './agents.ts';
import { drawCode } from './code.ts';
import { byPress, copied, copies, Installs, Shell, prose } from './part-page.ts';
import { addsOf, addWith } from './registry.ts';
import { KEEP_OPTIONS, WITH_TAILWIND } from './sections.ts';

/** The agents by name: a press copies the line that keeps the text where that one looks for it. */
const names = (): ReactElement =>
  h('ul', { className: 'doc-agents' }, AGENTS.map((one) => h('li', { key: labelOf(one) }, copies(keepLine(one.folder), labelOf(one)), one.was ? h('span', { className: 'doc-agents__was' }, `${one.was} before`) : null)));

/**
 * On a part's page: how it comes into a project. By a command, for who has shadcn's there and for a part that has a file above;
 * and by hand. The line that installs the package stands on every part's page, for nobody would guess it: npm knows no such name.
 */
export const InYourProject = ({ slug, install, live }: { slug: string; install: string; live: boolean }): ReactElement =>
  h('section', { className: 'doc-section', 'aria-labelledby': 'in-your-project' },
    h('div', null, h('h2', { id: 'in-your-project' }, 'In your project'), h('p', { className: 'doc-section__more' }, h('a', { href: '/start' }, 'A first panel, in three steps'))),
    h('div', { className: 'doc-section__body' },
      live ? h(Fragment, null, h('p', null, 'With shadcn’s command:'), copied(addWith(slug)), h('p', null, prose(addsOf('the file above', slug)))) : null,
      h('p', null, live ? 'Or by hand. Install the package, bring its styles once at the root, and take the file above. It is not on npm yet, so the line has the address of its release:' : 'Install the package, and bring its styles once at the root. It is not on npm yet, so the line has the address of its release:'),
      copied(install), copied(BRING)));

/** The prompt, and the press that copies it: the first thing, and the largest. */
const drawPrompt = (prompt: string): ReactElement =>
  h('div', { className: 'doc-prompt' }, h('p', { id: 'prompt' }, prompt), copies(prompt, 'Copy prompt', 'doc-prompt__copy'));

/** On a part's page: its own prompt, then the agents. */
export function UseWithAgent({ part }: { part: { name: string; slug: string } }): ReactElement {
  return h('section', { className: 'doc-section doc-with', 'aria-labelledby': 'with-your-agent' },
    h('div', null, h('h2', { id: 'with-your-agent' }, 'Use with your agent'), h('p', { className: 'doc-section__more' }, h('a', { href: '/agents' }, 'How it works'))),
    h('div', { className: 'doc-section__body' }, drawPrompt(promptFor(part)), h('div', { className: 'doc-with__keep' }, h('p', null, 'Or copy the line that keeps POP UI’s rules in your project, for'), names())));
}

const section = (id: string, title: string, says: string, ...body: ReactNode[]): ReactElement =>
  h('section', { className: 'doc-section', 'aria-labelledby': id },
    h('div', null, h('h2', { id }, title), h('p', { className: 'doc-section__says' }, prose(says))),
    h('div', { className: 'doc-section__body' }, ...body));

export function AgentsPage({ install }: { install: string }): ReactElement {
  const page = AGENTS_PAGE;
  return h(Shell, { address: 'agents' },
    h('main', null,
      h('div', { className: 'doc-title' }, h('h1', null, page.name), h('p', { className: 'doc-lead' }, page.lead)),
      drawPrompt(promptFor()),
      section('keep', page.keep, page.keepSays, h('p', null, page.keepText, byPress(page.keepPress)), names(), drawCode(KEEP_CODE)),
      section('hand', page.hand, page.handSays, h('p', null, page.handText), h(Installs, { npm: install }), h('p', null, page.handThen), copied(BRING), h('p', null, BRING_TAILWIND), copied(WITH_TAILWIND), h('p', null, prose(KEEP_OPTIONS))),
      section('other', page.other, page.otherSays, h('p', null, page.otherText), copied(LINE)),
      section('reads', page.reads, page.readsSays, h('dl', { className: 'doc-rows' }, TEXTS.map((one) => h('div', { key: one.href }, h('dt', null, h('a', { href: one.href }, one.name)), h('dd', null, prose(one.text))))))));
}
