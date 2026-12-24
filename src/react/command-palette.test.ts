// The command palette: opened over the page by its key and closed again, the commands worked out for what had the keyboard and run
// on it once it has it back, a few letters and the row in hand, the sections, the line that is always last, a row's own menu, and
// what a reader hears. (Its sources, and its form under a finger: command-sources.test.ts.)
import { contextMenu, dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick } from './render.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { type as send, type Press } from './typist.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, startTransition, StrictMode, useState, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { TextIcon } from '../icons/icons.ts';
import { CommandPalette, type CommandPaletteProps, type PaletteItem } from './command-palette.ts';
import { ContextMenuProvider, defineMenus, type Command, type MenuDefinition, type MenuTarget } from './context-menu.ts';
import { Dialog } from './dialog.ts';
import { IconButton } from './icon-button.ts';
import { JobRows } from './job-rows.ts';
import { Layers } from './layer-tree.ts';
import type { Messages } from './messages.ts';
import { MessagesProvider } from './messages-provider.ts';

const doc = dom.document;
let clip: string | null = null;
Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (words: string) => void (clip = words) } });
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  doc.documentElement.setAttribute('data-os', 'mac');
  doc.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  clip = null;
  log.length = 0;
});
afterEach(() => {
  cleanup();
  mock.timers.tick(10_000);
  mock.timers.reset();
});

/** What was run, on what, and what had the keyboard then. */
const log: string[] = [];
const ran = (id: string) => (target: MenuTarget): void => void log.push(`${id} on ${target.name || target.tier}, ${doc.activeElement?.id || 'nothing'} in hand, ${palette() ? 'open' : 'closed'}`);
/** What the page allows, and the dialog a command opens. */
const app = { locked: false, asks: () => {}, removes: (_: string) => {} };
const MENUS = defineMenus({
  commands: {
    duplicate: { label: 'Duplicate', keys: '⌘ D', run: ran('duplicate') },
    forward: { label: 'Bring forward', keys: '⌘ ]', run: ran('forward') },
    left: { label: 'Align left', keys: '⌥ A', run: ran('left') },
    right: { label: 'Align right', run: ran('right') },
    delete: { label: ({ name }) => `Delete ${name || 'it'}`, danger: true, enabled: ({ tier }) => (app.locked ? 'The layer is locked' : tier === 'thing' || 'Choose a layer first'), run: (target) => (ran('delete')(target), app.removes(target.name)) },
    export: { label: 'Export', more: true, run: (target) => (ran('export')(target), app.asks()) },
    grid: { label: 'Show the grid', checked: () => true, run: ran('grid') },
  },
  menus: { layer: ['duplicate', 'forward', 'left', 'right', 'delete'], window: ['export', 'grid'] },
  rules: [{ match: '.layer', menu: 'layer', name: '' }],
  window: 'window',
});
const WHERE = { duplicate: 'Edit', left: 'Arrange', export: 'File' };

type Page = Partial<CommandPaletteProps> & {
  start?: boolean;
  /** Tells the application's state what the palette asks. */
  tell?(set: (open: boolean) => void, open: boolean): void;
  provided?: boolean;
  messages?: Partial<Messages>;
  /** Drawn only while it is open. */
  only?: boolean;
  children?: ReactNode;
};

/** An editor: two layers, a text, what opens the palette, and the dialog that Export asks its question in. */
function Editor({ start = false, tell = (set, next) => set(next), provided = true, only = false, messages, children, ...props }: Page): ReactNode {
  const [open, setOpen] = useState(start);
  const [asking, setAsking] = useState(false);
  const [layers, setLayers] = useState(['Title', 'Glow']);
  app.asks = () => setAsking(true);
  app.removes = (name) => setLayers(layers.filter((one) => one !== name));
  const page = h(
    'main',
    null,
    h('button', { id: 'opener', type: 'button', onClick: () => setOpen(true) }, 'Find'),
    h('div', { id: 'layers' }, layers.map((name) => h('button', { key: name, id: name, type: 'button', className: 'layer' }, name))),
    h('input', { id: 'text', defaultValue: 'Words' }),
    children,
    open || !only ? h(CommandPalette, { open, onOpenChange: (next) => tell(setOpen, next), where: WHERE, ...(provided ? {} : { registry: MENUS }), ...props }) : null,
    h(Dialog, { open: asking, title: 'Export', onClose: () => setAsking(false), children: h('input', { id: 'name' }) }),
  );
  const under = provided ? h(ContextMenuProvider, { registry: MENUS, children: page }) : page;
  return messages ? h(MessagesProvider, { messages, children: under }) : under;
}

const q = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const all = (selector: string): HTMLElement[] => Array.from(doc.querySelectorAll<HTMLElement>(selector));
const palette = (): HTMLElement | null => doc.querySelector<HTMLElement>('.pu-command[data-state="open"], .pu-command-sheet[data-state="open"]');
const field = (): HTMLInputElement => q<HTMLInputElement>('.pu-command__field');
const rows = (): HTMLElement[] => all('[role="option"]');
const wordsOf = (row: Element | null | undefined): string => row?.querySelector('.pu-command__label')?.textContent ?? '';
/** What is listed: each section by its title, with its rows. */
const listed = (): string[] => all('.pu-command__section').map((one) => `${one.querySelector('.pu-command__title')!.textContent}: ${[...one.querySelectorAll('[role="option"]')].map(wordsOf).join(', ')}`);
const labels = (): string[] => rows().map(wordsOf);
const inHand = (): string => all('[role="option"][data-marked]').map(wordsOf).join();
const rowOf = (label: string): HTMLElement => rows().find((row) => wordsOf(row) === label)!;
const said = (): string => doc.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const isOn = (element: Element | null): boolean => doc.activeElement === element;
/** The page as a Mac has it, with nothing left of what was mounted before. */
const afresh = (): void => (cleanup(), doc.documentElement.setAttribute('data-os', 'mac'));
/** A key pressed, held for so many repeats, which go where the keyboard is by then, and let go. */
function type(target: Element, key: Press, held = 0): KeyboardEvent {
  const event = send(target, key);
  for (let i = 0; i < held; i += 1) send(doc.activeElement ?? doc.body, key, { repeat: true });
  send(doc.activeElement ?? doc.body, key, { up: true });
  return event;
}
const pass = (ms: number): Promise<void> => act(async () => mock.timers.tick(ms));
/** Promises kept, and what React does with them. */
const settle = (): Promise<void> => act(async () => {});

const K = ['⌘', 'k', 'KeyK'] as const;
const ESC = ['', 'Escape', 'Escape'] as const;
const ENTER = ['', 'Enter', 'Enter'] as const;
const DOWN = ['', 'ArrowDown', 'ArrowDown'] as const;
const UP = ['', 'ArrowUp', 'ArrowUp'] as const;
const TAB = ['', 'Tab', 'Tab'] as const;
const BACK = ['', 'Backspace', 'Backspace'] as const;
const LAST = ['⌘', 'Enter', 'Enter'] as const;
const over = (element: Element, more: PointerEventInit = {}): void => fire(element, new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, movementX: 1, ...more }));

/** The page, with the palette opened by its key from what has the id. */
function opened(props: Page = {}, from = 'Title'): HTMLElement {
  mount(h(Editor, props));
  const had = q(`#${from}`);
  focusByKeys(had);
  type(had, K);
  assert.ok(palette() !== null && isOn(field()));
  return had;
}

// ------------------------------------------------------------------------------------------------ opened and closed

test('⌘ K opens it from anywhere, a text too, with the keyboard in its field, and closes it; the keyboard is back where it was', () => {
  mount(h(Editor));
  assert.ok(palette() === null, 'it does not open by itself');
  for (const id of ['Title', 'text']) {
    const had = q(`#${id}`);
    focusByKeys(had);
    const event = type(had, K);
    assert.ok(event.defaultPrevented && palette() !== null && isOn(field()), id);
    type(field(), K);
    assert.ok(palette() === null, id);
    same(doc.activeElement, had);
  }
});

test('its key is Ctrl K off a Mac, any other that is given, or none', () => {
  doc.documentElement.setAttribute('data-os', 'windows');
  const m = mount(h(Editor));
  type(doc.body, K);
  assert.ok(palette() === null);
  type(doc.body, ['Ctrl', 'k', 'KeyK']);
  assert.ok(palette() !== null);
  m.unmount();
  mount(h(Editor, { keys: ['⌘ P'] }));
  type(doc.body, ['Ctrl', 'k', 'KeyK']);
  assert.ok(palette() === null);
  type(doc.body, ['Ctrl', 'p', 'KeyP']);
  assert.ok(palette() !== null);
  afresh();
  mount(h(Editor, { keys: false }));
  type(doc.body, K);
  assert.ok(palette() === null);
  press(q('#opener'));
  assert.ok(palette() !== null);
});

test('Esc empties the field, and again closes it; held, it is one Esc. A press on the scrim closes it at once', async () => {
  const had = opened();
  await typeInto(field(), 'ali');
  type(field(), ESC, 3);
  assert.ok(palette() !== null && field().value === '', 'the same press, held, does not go on to close it');
  type(field(), ESC);
  assert.ok(palette() === null);
  same(doc.activeElement, had);
  await pass(200);
  type(had, K);
  await typeInto(field(), 'ali');
  press(q('.pu-command-layer > .pu-dialog__scrim'));
  assert.ok(palette() === null);
  same(doc.activeElement, had);
  assert.deepEqual(log, []);
});

test('each opening begins anew, one that comes while the last is still going too', async () => {
  const had = opened({ sources: [{ id: 'pages', title: 'Pages', find: () => [] }] });
  for (const ms of [0, 500]) {
    await typeInto(field(), 'ali');
    type(field(), TAB);
    assert.equal(q('.pu-command__within').textContent, 'Commands');
    type(field(), K);
    await pass(ms);
    type(had, K);
    assert.equal(field().value, '');
    assert.ok(q('.pu-command__within') === null);
  }
});

test('over a dialog that asks its question it does not open', () => {
  mount(h(Editor));
  act(() => app.asks());
  type(q('#name'), K);
  assert.ok(palette() === null);
});

test('it takes no press to itself: the keyboard stays in the field, and comes to it from the panel round it', () => {
  opened();
  for (const at of ['.pu-command__title', '.pu-command__row', '.pu-command__esc', '.pu-command__find']) {
    const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    fire(q(at), new dom.PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    fire(q(at), down);
    assert.ok(down.defaultPrevented, at);
  }
  const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fire(field(), down);
  assert.ok(!down.defaultPrevented, 'the caret goes where it is pressed');
  act(() => palette()!.focus());
  assert.ok(isOn(field()));
});

test('the tile at the field’s end does as Esc does, and says which', async () => {
  const had = opened();
  await typeInto(field(), 'ali');
  const tile = q('.pu-command__esc');
  assert.equal(tile.getAttribute('aria-label'), 'Clear the search');
  press(tile);
  assert.equal(field().value, '');
  assert.equal(tile.getAttribute('aria-label'), 'Close');
  await pass(600);
  press(tile);
  assert.ok(palette() === null);
  same(doc.activeElement, had);
});

// --------------------------------------------------------------------------------------------------- the commands

test('a command is worked out for what had the keyboard, and run on it once the palette is closed and it has it back', async () => {
  const had = opened();
  await typeInto(field(), 'title');
  assert.deepEqual(labels(), ['Delete Title']);
  assert.equal(rowOf('Delete Title').getAttribute('data-danger'), 'true');
  type(field(), ENTER);
  assert.deepEqual(log, ['delete on Title, Title in hand, closed']);
  same(had, q('#Title') ?? had);
});

/** An application whose commands act on what is chosen, as they do from its menus: a menu's thing is chosen as it opens. */
const chosen = { now: ['Title'] as readonly string[], told: [] as string[] };
const choose = (names: readonly string[]): void => void (chosen.now = names);
const ofChosen: Command = {
  label: () => `Delete ${chosen.now.join(', ')}`,
  enabled: () => chosen.now.length > 0 || 'Nothing is chosen',
  run: ({ name, tier }) => void log.push(`delete ${chosen.now.join(', ')} from ${name || tier}`),
};
const beforeOpen = ({ tier, name }: MenuTarget): void => {
  chosen.told.push(tier);
  if (!chosen.now.includes(name)) choose(name ? [name] : []);
};
function Chosen({ menus = {}, find, children, ...more }: { menus?: Partial<MenuDefinition>; find?: Partial<CommandPaletteProps>; children?: ReactNode; beforeOpen?: typeof beforeOpen }): ReactNode {
  const [registry] = useState(() =>
    defineMenus({ commands: { delete: ofChosen, paste: { label: 'Paste', run: ran('paste') } }, menus: { layer: ['delete'], window: ['paste'] }, rules: [{ match: '.layer', menu: 'layer', name: '' }], surfaces: [{ match: '#stage', menu: 'window' }], window: 'window', ...menus }),
  );
  const [open, setOpen] = useState(false);
  const page = [
    h('div', { key: 'stage', id: 'stage' }, h('button', { id: 'ground', type: 'button' }, 'Ground')),
    ...['Title', 'Glow', 'Sky'].map((name) => h('button', { key: name, id: name, type: 'button', className: 'layer' }, name)),
    h('input', { key: 'text', id: 'text' }),
    h('button', { key: 'away', id: 'away', type: 'button' }, 'Away'),
  ];
  return h(ContextMenuProvider, { registry, ...more, children: [h('main', { key: 'page' }, page, children), h(CommandPalette, { key: 'palette', open, onOpenChange: setOpen, ...find })] });
}
async function openedOn(had: HTMLElement): Promise<void> {
  focusByKeys(had);
  type(had, K);
  await settle();
  assert.ok(palette() !== null);
}

test('what is run hears that it was asked for by the keyboard, and where the menu of what had it would have stood', () => {
  const targets: MenuTarget[] = [];
  const registry = defineMenus({ commands: { mark: { label: 'Mark it', run: (target) => void targets.push(target) } }, menus: { window: ['mark'], layer: ['mark'] }, rules: [{ match: '.layer', menu: 'layer', name: '' }], window: 'window' });
  mount(h(Editor, { registry }));
  const had = q('#Glow');
  had.getBoundingClientRect = () => ({ left: 100, right: 300, top: 40, bottom: 68, width: 200, height: 28 }) as DOMRect;
  focusByKeys(had);
  type(had, K);
  type(field(), ENTER);
  const [{ element, ...rest }] = targets as [MenuTarget];
  assert.ok(element === had && targets.length === 1);
  assert.deepEqual(rest, { menu: 'layer', tier: 'thing', name: 'Glow', count: 1, at: { x: 116, y: 64 }, how: 'keyboard' });
});

test('opened on a thing it is as that thing’s own menu: it is chosen first, and what a command says, whether it is on and what it does are of that', async () => {
  mount(h(Chosen, { beforeOpen }));
  for (const [was, now] of [[['Title'], 'Glow'], [[], 'Glow'], [['Title', 'Glow', 'Sky', 'Fog', 'Rain'], 'Title, Glow, Sky, Fog, Rain']] as const) {
    choose(was);
    chosen.told.length = log.length = 0;
    await openedOn(q('#Glow'));
    await typeInto(field(), 'del');
    assert.deepEqual(labels(), [`Delete ${now}`], `${was.length} chosen`);
    assert.ok(!rows()[0]!.hasAttribute('aria-disabled'));
    type(field(), ENTER);
    assert.deepEqual(log, [`delete ${now} from Glow`]);
    assert.deepEqual(chosen.told, ['thing'], 'told once');
    await pass(500);
  }
});

test('its sections are settled by what can be done once the thing it opened on is chosen', async () => {
  mount(h(Chosen, { beforeOpen, find: { sections: true, where: { delete: 'Layer', paste: 'Page' } } }));
  choose([]);
  await openedOn(q('#Glow'));
  assert.deepEqual(listed(), ['Layer: Delete Glow', 'Page: Paste']);
});

test('opened anywhere else it leaves what is chosen alone: an application that lets go of it there, for a menu, is not asked to', async () => {
  mount(h(Chosen, { beforeOpen }));
  choose(['Title']);
  chosen.told.length = 0;
  for (const id of ['away', 'ground', 'text']) {
    await openedOn(q(`#${id}`));
    await typeInto(field(), 'del');
    assert.deepEqual(labels(), ['Delete Title'], id);
    type(field(), K);
    await pass(500);
  }
  assert.deepEqual(chosen.told, []);
});

test('on a part with a menu of its own inside a thing the commands are the thing’s, and it is the thing that is chosen; where there is none round it, they are the part’s', async () => {
  const lock = (key: string): ReactNode => h(IconButton, { key, id: key, icon: TextIcon, label: `Lock ${key}`, menu: [{ id: 'own', label: 'Lock for ever', onSelect: () => {} }] });
  const menus: Partial<MenuDefinition> = { commands: { delete: ofChosen, copy: { label: ({ name }) => `Copy ${name}`, enabled: ({ menu }) => menu === 'layer' || 'Choose a layer', run: ran('copy') }, paste: { label: 'Paste', run: ran('paste') } } };
  mount(h(Chosen, { beforeOpen, menus: { ...menus, rules: [{ match: '.layer', menu: 'layer', name: '@data-name' }] }, children: [h('div', { key: 'node', className: 'layer', 'data-name': 'Fog' }, lock('in')), h('div', { key: 'bare' }, lock('out'))] }));
  choose(['Title']);
  chosen.told.length = 0;
  await openedOn(q('#in'));
  await typeInto(field(), 'fog');
  assert.deepEqual(labels(), ['Copy Fog', 'Delete Fog']);
  assert.ok(rows().every((row) => !row.hasAttribute('aria-disabled')));
  assert.deepEqual(chosen.told, ['thing'], 'told once, of the thing');
  type(field(), ENTER);
  assert.deepEqual(log, ['copy on Fog, in in hand, closed']);
  await pass(500);
  await openedOn(q('#out'));
  await typeInto(field(), 'copy');
  assert.deepEqual(labels(), ['Copy Lock out']);
  assert.deepEqual(chosen.told, ['thing', 'own']);
});

test('in the layers the row that the keyboard is on is chosen, as its menu does, whatever the registry knows of layers; its name is the commands’', async () => {
  const nodes = ['Title', 'Glow', 'Sky'].map((name) => ({ id: name, name, kind: 'text' }));
  const layers = (menu?: false) => h(Layers, { nodes, kinds: { text: { name: 'Text', icon: TextIcon, hue: 1 } }, selected: chosen.now, onSelect: (ids) => choose(ids), onRename: () => undefined, ...(menu === false ? { menu } : {}) });
  const called: Command = { label: ({ name }) => `Copy ${name || 'nothing'}`, run: ran('copy') };
  const kinds: readonly (readonly [string, Partial<MenuDefinition>, false?])[] = [
    ['the registry’s menu for a layer', { rules: [] }, false],
    ['none', { rules: [], menus: { window: ['paste'] } }, false],
    ['its own, with lines of the registry’s after them', { rules: [], extend: { layer: ['copy'] }, commands: { delete: ofChosen, copy: called, paste: { label: 'Paste', run: ran('paste') } } }],
  ];
  for (const [kind, menus, menu] of kinds) {
    choose(['Title']);
    log.length = 0;
    const m = mount(h(Chosen, { menus, children: layers(menu) }));
    const row = all('[role="treeitem"]').find((one) => one.textContent!.includes('Glow'))!;
    await openedOn(row);
    await typeInto(field(), menus.extend ? 'copy' : 'del');
    assert.deepEqual(labels(), [menus.extend ? 'Copy Glow' : 'Delete Glow'], kind);
    assert.deepEqual(chosen.now, ['Glow'], kind);
    m.unmount();
    await pass(500);
  }
});

test('a part that draws itself as its menu opens does so here too, and React has nothing against it', async (t) => {
  const errors: unknown[] = [];
  t.mock.method(console, 'error', (...said: unknown[]) => void errors.push(said[0]));
  const asked: string[] = [];
  const jobs = [{ id: 'film', title: 'The film', state: 'making' as const }];
  mount(h(Chosen, { children: h(JobRows, { jobs, menu: (job) => (asked.push(job.id), [{ id: 'own', label: 'Its own' }]) }) }));
  const row = q('.pu-jobs__row');
  asked.length = 0;
  await openedOn(row);
  assert.ok(asked.length > 0);
  assert.deepEqual(errors, []);
});

test('a command that throws for what had the keyboard is not offered for it, and nothing comes down with it: a line of the console says which', async (t) => {
  const warned: string[] = [];
  t.mock.method(console, 'warn', (words: string) => void warned.push(words));
  // Each written for its own menu's kind: of anything else it is asked in vain.
  const key = (target: MenuTarget): string => target.element.querySelector('.key')!.id;
  const commands: MenuDefinition['commands'] = {
    label: { label: (target) => `Move ${key(target)}`, run: ran('label') },
    enabled: { label: 'Ease the key', enabled: (target) => key(target) !== '', run: ran('enabled') },
    checked: { label: 'Hold the key', checked: (target) => key(target) !== '', run: ran('checked') },
    paste: { label: 'Paste', run: ran('paste') },
  };
  mount(h(Chosen, { menus: { commands, menus: { layer: ['paste'], window: ['label', 'enabled', 'checked'] } } }));
  await openedOn(q('#Glow'));
  assert.deepEqual(labels(), ['Paste']);
  assert.deepEqual(warned.map((words) => /"(\w+)".*“Glow”/.exec(words)?.[1]), ['label', 'enabled', 'checked']);
  type(field(), ENTER);
  assert.deepEqual(log, ['paste on Glow, Glow in hand, closed']);
});

test('nor is there any where the registry itself throws for what had the keyboard; and one that has begun to throw since is gone as it is pressed', async (t) => {
  const warned: string[] = [];
  t.mock.method(console, 'warn', (words: string) => void warned.push(words));
  const m = mount(h(Chosen, { menus: { rules: [{ match: '.layer', menu: 'layer', name: (element) => element.querySelector('b')!.id }] } }));
  await openedOn(q('#Glow'));
  assert.deepEqual([listed(), warned.length], [[], 1]);
  m.unmount();
  await pass(500);
  let gone = false;
  const breaks: Command = { label: 'Break', enabled: () => !gone || Boolean(q('#nowhere').id), run: ran('break') };
  mount(h(Chosen, { menus: { commands: { break: breaks, delete: ofChosen, paste: { label: 'Paste', run: ran('paste') } } } }));
  await openedOn(q('#Glow'));
  assert.equal(inHand(), 'Break');
  gone = true;
  type(field(), ENTER);
  assert.ok(palette() !== null && log.length === 0);
  assert.ok(!labels().includes('Break'));
});

test('where each command lives, written anew at each drawing of the page, asks nothing of the commands again', async () => {
  let asked = 0;
  const registry = defineMenus({ commands: { copy: { label: 'Copy', enabled: () => (asked += 1) > 0, run: ran('copy') } }, menus: { window: ['copy'] }, window: 'window' });
  let draw = (): void => {};
  let lives = 'Edit';
  function Page(): ReactNode {
    const [, again] = useState(0);
    draw = () => act(() => again((n) => n + 1));
    return h(CommandPalette, { open: true, onOpenChange: () => undefined, registry, where: { copy: lives } });
  }
  mount(h(Page));
  const once = asked;
  draw();
  draw();
  assert.equal(asked, once);
  assert.match(rows()[0]!.textContent!, /Edit/);
  lives = 'File';
  draw();
  assert.match(rows()[0]!.textContent!, /File/);
});

test('with nothing in hand it is the window’s; a text’s four lines are there only for a text, in the words in force', async () => {
  mount(h(Editor, { messages: { frame: { copy: 'Copier' } } }));
  type(doc.body, K);
  await typeInto(field(), 'grid');
  type(field(), ENTER);
  assert.deepEqual(log, ['grid on window, nothing in hand, closed']);
  await pass(200);
  type(doc.body, K);
  await typeInto(field(), 'cop');
  assert.deepEqual(labels(), []);
  type(field(), K);
  await pass(200);
  const text = q<HTMLInputElement>('#text');
  act(() => (text.focus(), text.setSelectionRange(0, 4)));
  type(text, K);
  await typeInto(field(), 'cop');
  assert.deepEqual(labels(), ['Copier']);
  type(field(), ENTER);
  assert.equal(clip, 'Word');
  assert.ok(isOn(text));
});

test('a command is found by the words it is given too, as a row of the application’s is; its menu says nothing of them', async () => {
  const registry = defineMenus({
    commands: { prefer: { label: 'Preferences', words: 'settings options', run: ran('prefer') }, full: { label: 'Full screen', words: 'fullscreen', run: ran('full') } },
    menus: { window: ['prefer', 'full'] },
    window: 'window',
  });
  opened({ registry });
  for (const [words, label] of [['settings', 'Preferences'], ['fullscreen', 'Full screen']] as const) {
    await typeInto(field(), words);
    assert.deepEqual(labels(), [label]);
  }
  type(field(), ENTER);
  assert.deepEqual(log, ['full on window, Title in hand, closed']);
  assert.ok(!JSON.stringify(registry.lines({ ...registry.resolve(doc.body), at: { x: 0, y: 0 }, how: 'pointer' })).includes('settings'));
});

test('its commands are the provider’s, or those it is given, or none', () => {
  opened();
  assert.ok(labels().includes('Duplicate'));
  afresh();
  opened({ provided: false });
  assert.ok(labels().includes('Duplicate'));
  afresh();
  opened({ registry: null });
  assert.deepEqual(labels(), []);
});

test('one that is off comes last and says why, at rest under the pointer and at once by the arrows; to run it does nothing but say it', async () => {
  opened({}, 'opener');
  await typeInto(field(), 'e');
  assert.equal(labels().at(-1), 'Delete it');
  const row = rowOf('Delete it');
  assert.equal(row.getAttribute('aria-disabled'), 'true');
  const why = q(`[id="${row.getAttribute('aria-describedby')}"]`);
  assert.ok(why.textContent === 'Choose a layer first' && why.hidden, 'a reader’s: at a desk it is not written in the row');
  type(field(), UP);
  assert.equal(inHand(), 'Delete it');
  assert.equal(q('[role="tooltip"]').textContent, 'Choose a layer first');
  type(field(), ENTER);
  assert.equal(said(), 'Choose a layer first');
  press(row);
  assert.equal(said(), '', 'the same words again are news: the region is emptied first');
  await pass(80);
  assert.equal(said(), 'Choose a layer first');
  assert.ok(palette() !== null && log.length === 0);
  type(field(), UP);
  assert.ok(q('[role="tooltip"]') === null, 'gone with the hand');
});

test('what the arrows brought beside a row stays as the list comes to that row, and goes as it is scrolled by hand: nothing hangs in the air', async () => {
  opened({}, 'opener');
  await typeInto(field(), 'e');
  const box = q('[role="listbox"]');
  box.getBoundingClientRect = () => ({ top: 0, bottom: 60, height: 60 }) as DOMRect;
  Object.defineProperty(box, 'offsetHeight', { value: 60 });
  const row = rowOf('Delete it');
  row.getBoundingClientRect = () => ({ top: 90 - box.scrollTop, bottom: 124 - box.scrollTop, height: 34 }) as DOMRect;
  const scrolls = (): void => fire(box, new dom.Event('scroll'));
  type(field(), UP);
  assert.equal(box.scrollTop, 70);
  scrolls();
  assert.ok(q('[role="tooltip"]') !== null);
  box.scrollTop = 20;
  scrolls();
  assert.ok(q('[role="tooltip"]') === null);
  assert.equal(inHand(), 'Delete it', 'the row is in hand still');
});

test('a row that a narrow window cuts is read whole in its tooltip, at once by the arrows; where it lives and why it is off with it', async () => {
  const proto = dom.HTMLElement.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'scrollWidth');
  // What is written in capitals is wider than its room.
  Object.defineProperty(proto, 'scrollWidth', { configurable: true, get(this: HTMLElement) { return /^[A-Z ]+$/.test(this.textContent ?? '') ? 400 : 0; } });
  try {
    const layers: PaletteItem[] = [['Whole', 'Layer'], ['A LONG NAME', 'Layer'], ['Short', 'A LONG PLACE'], ['A LONG NAME OFF', 'Layer']].map(([label, where], i) => ({ id: label!, label: label!, where: where!, ...(i === 3 ? { disabled: 'It is locked' } : {}), run: () => {} }));
    opened({ registry: null, sources: [{ id: 'layers', title: 'Layers', find: () => layers }] });
    const tip = (): string[] => all('[role="tooltip"] > *').map((line) => line.textContent!);
    assert.deepEqual(tip(), []);
    for (const lines of [['A LONG NAME', 'Layer'], ['Short', 'A LONG PLACE'], ['A LONG NAME OFF', 'Layer', 'It is locked'], []]) {
      type(field(), DOWN);
      assert.deepEqual(tip(), lines);
    }
  } finally {
    if (had) Object.defineProperty(proto, 'scrollWidth', had);
    else delete (proto as { scrollWidth?: number }).scrollWidth;
  }
});

test('a command turned off since the palette opened is not run: it says why, and is shown off', async () => {
  opened();
  await typeInto(field(), 'delete');
  app.locked = true;
  try {
    type(field(), ENTER);
    assert.ok(palette() !== null && log.length === 0);
    assert.equal(said(), 'The layer is locked');
    assert.equal(rowOf('Delete Title').getAttribute('aria-disabled'), 'true');
  } finally {
    app.locked = false;
  }
});

test('a first command turned off since the palette opened is shown off where it stands: a press on it does not send its section away', async () => {
  opened({ sections: true, where: { duplicate: 'Edit', forward: 'Edit', left: 'Edit', right: 'Edit', delete: 'Layer', export: 'File' } });
  await settle();
  const stood = ['Edit: Duplicate, Bring forward, Align left, Align right', 'Layer: Delete Title', 'File: Export…', 'Commands: Show the grid'];
  assert.deepEqual(listed(), stood);
  app.locked = true;
  try {
    press(rowOf('Delete Title'));
    assert.ok(palette() !== null && log.length === 0);
    assert.equal(rowOf('Delete Title').getAttribute('aria-disabled'), 'true');
    assert.deepEqual(listed(), stood);
    // Asked anew, it stands after those in which something can be done.
    await typeInto(field(), 'e');
    await typeInto(field(), '');
    assert.equal(listed().at(-1), 'Layer: Delete Title');
  } finally {
    app.locked = false;
  }
});

test('a section that comes on, or goes off, while the palette is open does not move: a press runs what stood under the pointer', async () => {
  const run = (id: string) => () => void log.push(id);
  const page = (off: readonly string[], more: readonly string[] = []): ReactNode => {
    const source = (id: string) => ({ id, title: id, find: () => [{ id: `${id}1`, label: `Row ${id}`, disabled: off.includes(id), run: run(id) }] });
    return h(Editor, { start: true, registry: null, sources: [...more, 'A', 'B', 'C'].map(source) });
  };
  for (const words of ['', 'row']) {
    const m = mount(page(['A']));
    await settle();
    if (words) await typeInto(field(), words);
    const stood = ['B: Row B', 'C: Row C', 'A: Row A'];
    assert.deepEqual(listed(), stood, 'what can do nothing is last as it opens');
    const under = rows()[0]!;
    m.render(page([]));
    assert.deepEqual(listed(), stood, 'on again');
    m.render(page(['B']));
    assert.deepEqual(listed(), stood, 'the first is off');
    m.render(page([], ['D']));
    assert.deepEqual(listed(), [...stood, 'D: Row D'], 'one that was not there stands under them');
    log.length = 0;
    press(rows()[0]!);
    assert.deepEqual([rows().length ? under.isConnected : true, log], [true, ['B']]);
    afresh();
  }
});

test('a row that has gone off stands where it stood in its section, under the finger that is on it', async () => {
  const page = (off: string): ReactNode => h(Editor, { start: true, registry: null, sources: [{ id: 'pages', title: 'Pages', find: () => ['One', 'Two', 'Three'].map((label) => ({ id: label, label, disabled: label === off, run: () => void log.push(label) })) }] });
  const m = mount(page(''));
  await settle();
  over(rowOf('Two'));
  m.render(page('Two'));
  assert.deepEqual(labels(), ['One', 'Two', 'Three']);
  assert.equal(rowOf('Two').getAttribute('aria-disabled'), 'true');
  press(rows()[1]!);
  assert.deepEqual(log, [], 'and not the one that would have come there');
  await typeInto(field(), 't');
  assert.deepEqual(labels(), ['Three', 'Two']);
});

test('a section that is full has a newcomer under what stands, past its most: one that went and came back, the very word typed, and the only one that can be run', async () => {
  const FIVE = ['Glow one', 'Glow two', 'Glow three', 'Glow four', 'Glow fifth'];
  const page = (names: readonly string[], off: readonly string[] = []): ReactNode => h(Editor, { start: true, registry: null, sources: [{ id: 'looks', title: 'Looks', find: () => names.map((label) => ({ id: label, label, disabled: off.includes(label), run: () => void log.push(label) })) }, { id: 'pages', title: 'Pages', find: () => [{ id: 'p', label: 'Glow page', run() {} }] }] });
  const shown = (): string[] => listed()[0]!.replace('Looks: ', '').split(', ');
  for (const words of ['', 'glow']) {
    const m = mount(page(FIVE));
    await settle();
    if (words) await typeInto(field(), words);
    const four = shown();
    assert.equal(four.length, 4);
    const [fifth] = FIVE.filter((one) => !four.includes(one));
    // One goes, the fifth fills its place, and it is back.
    m.render(page(FIVE.filter((one) => one !== four[1])));
    assert.deepEqual(shown(), [four[0], four[2], four[3], fifth]);
    m.render(page(FIVE));
    assert.deepEqual(shown(), [four[0], four[2], four[3], fifth, four[1]]);
    m.render(page(FIVE));
    assert.equal(shown().length, 5, 'and stays');
    cleanup();
    // One is off: the fifth was there to be shown and was not, and nothing under the section moves for it. All four are: it is shown.
    const n = mount(page(FIVE));
    await settle();
    if (words) await typeInto(field(), words);
    n.render(page(FIVE, [four[0]!]));
    assert.deepEqual(shown(), four);
    n.render(page(FIVE, four));
    assert.deepEqual(shown(), [...four, fifth]);
    if (words) {
      n.render(page(['Glow', ...FIVE], four));
      assert.deepEqual(shown(), [...four, fifth, 'Glow']);
    }
    afresh();
  }
  // And with all of them on.
  const m = mount(page(FIVE));
  await settle();
  await typeInto(field(), 'glow');
  const four = shown();
  m.render(page(['Glow', ...FIVE]));
  assert.deepEqual(shown(), [...four, 'Glow']);
});

test('a dialog that the command opens gives the keyboard back to what had it before the palette', async () => {
  const had = opened();
  await typeInto(field(), 'exp');
  assert.deepEqual(labels(), ['Export…']);
  type(field(), ENTER);
  assert.ok(q('[role="dialog"]') !== null);
  type(q('#name'), ESC);
  same(doc.activeElement, had);
});

test('what had the keyboard goes with the command: the keyboard goes to the nearest that is left', async () => {
  opened();
  await typeInto(field(), 'delete');
  type(field(), ENTER);
  assert.ok(q('#Title') === null);
  await pass(1);
  assert.ok(isOn(q('#Glow')));
});

test('for a second it says where the command lives; a row of the application’s says no such thing', async () => {
  opened({ sources: [{ id: 'pages', title: 'Pages', find: () => [{ id: 'home', label: 'Home', where: 'Page', run: () => log.push('home') }] }] });
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.equal(said(), 'Lives in Edit');
  const line = q('.pu-command__told');
  assert.equal(line.textContent, 'Lives in Edit');
  assert.equal(line.getAttribute('aria-hidden'), 'true');
  await pass(999);
  assert.ok(q('.pu-command__told') !== null);
  await pass(1);
  assert.ok(q('.pu-command__told') === null);
  type(q('#Title'), K);
  await typeInto(field(), 'home');
  type(field(), ENTER);
  assert.ok(log.at(-1) === 'home' && q('.pu-command__told') === null);
});

test('closed before what was found is said, it is not said any more: neither over where the command lives, nor of a palette that is gone', async () => {
  opened();
  await typeInto(field(), 'dup');
  await pass(200);
  type(field(), ENTER);
  assert.equal(said(), 'Lives in Edit');
  await pass(100);
  assert.equal(said(), 'Lives in Edit');
  type(q('#Title'), K);
  await typeInto(field(), 'ali');
  await pass(200);
  type(field(), K);
  await pass(1000);
  assert.equal(said(), 'Lives in Edit');
});

test('what is run is told after it has run, so that the page keeps it; nothing is told of the line that is always last', async () => {
  const kept: string[] = [];
  opened({ onRun: ({ id }) => void kept.push(`${id} after ${log.length}`), trailing: (words) => ({ id: 'ask', label: `Search for ${words}`, run: () => log.push(`ask ${words}`) }) });
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.deepEqual(kept, ['duplicate after 1']);
  type(q('#Title'), K);
  await typeInto(field(), ' two  words ');
  type(field(), ENTER);
  assert.equal(log.at(-1), 'ask two  words');
  assert.equal(kept.length, 1);
});

test('nothing runs under an open palette: it waits for an application that closes it later, and is dropped by one that refuses', async () => {
  let closes: (() => void) | undefined;
  opened({ tell: (set, next) => (next ? set(true) : (closes = () => startTransition(() => set(false)))) });
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.ok(palette() !== null && log.length === 0);
  await act(async () => closes!());
  assert.deepEqual(log, ['duplicate on Title, Title in hand, closed']);

  type(q('#Title'), K);
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  type(field(), DOWN);
  await act(async () => closes!());
  assert.equal(log.length, 1, 'what was pressed next is another matter');

  type(q('#Title'), K);
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  press(q('.pu-command__title'));
  await act(async () => closes!());
  assert.equal(log.length, 1, 'with the pointer too');
});

test('held, a key that runs is one press: an application that has not closed it yet is asked once', async () => {
  const asks: boolean[] = [];
  opened({ tell: (set, next) => (next ? set(true) : asks.push(next)), trailing: (words) => ({ id: 'ask', label: `Search for ${words}`, run: () => {} }) });
  await typeInto(field(), 'dup');
  type(field(), ENTER, 3);
  assert.equal(asks.length, 1);
  type(field(), LAST, 3);
  assert.equal(asks.length, 2);
});

test('an application that draws it only while it is open runs what was chosen all the same', async () => {
  opened({ only: true, start: true }, 'Title');
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.ok(palette() === null);
  assert.equal(log.length, 1);
  assert.match(log[0]!, /^duplicate on .*, closed$/);
  // And one that takes it away a moment after it was asked to.
  let closes!: () => void;
  afresh();
  opened({ only: true, start: true, tell: (set, next) => (next ? set(true) : (closes = () => set(false))) }, 'Title');
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.equal(log.length, 1);
  act(() => closes());
  assert.ok(palette() === null);
  await pass(1);
  assert.equal(log.length, 2);
});

// ------------------------------------------------------------------------------------------------ what it finds

test('“ali” puts Align left first, “bf” Bring forward; what was run lately is before its equals; the letters are marked', async () => {
  opened({ recent: ['right'] });
  await typeInto(field(), 'bf');
  assert.deepEqual(labels(), ['Bring forward']);
  assert.deepEqual(all('.pu-command__letters').map((one) => one.textContent), ['B', 'f']);
  await typeInto(field(), 'ali');
  assert.deepEqual(labels(), ['Align right', 'Align left']);
  assert.deepEqual(all('.pu-command__letters').map((one) => one.textContent), ['Ali', 'Ali']);
  assert.equal(inHand(), 'Align right');
});

test('a row found by what stands beside its name says so: the letters are marked there, under every row that is called so', async () => {
  const layers = ['Glow', 'Shadow'].map((label): PaletteItem => ({ id: label, label, where: label === 'Glow' ? 'Shape' : 'Light', run: () => {} }));
  opened({ sources: [{ id: 'layers', title: 'Layers', find: () => layers }] });
  const marks = (): string[] => rows().map((row) => `${wordsOf(row)}: ${[...row.querySelectorAll('.pu-command__letters')].map((one) => `${one.closest('.pu-command__where') ? 'beside ' : ''}${one.textContent}`).join()}`);
  await typeInto(field(), 'sha');
  assert.deepEqual(marks(), ['Shadow: Sha', 'Glow: beside Sha']);
  await typeInto(field(), 'p');
  assert.ok(!labels().includes('Glow'), 'one letter is asked of names');
});

test('before anything is typed: what was run lately, else the first commands', () => {
  opened({ recent: ['left', 'duplicate', 'gone'] });
  assert.deepEqual(listed(), ['Recent: Align left, Duplicate']);
  afresh();
  opened();
  assert.deepEqual(listed(), ['Commands: Duplicate, Bring forward, Align left, Align right, Delete Title, Export…']);
});

test('the commands stand in sections by where each lives, if that is asked for: under what was run lately, each with its chip, its place not said twice', async () => {
  opened({ sections: true, recent: ['left'] });
  await settle();
  assert.deepEqual(listed(), ['Recent: Align left', 'Edit: Duplicate', 'Commands: Bring forward, Align right, Delete Title, Show the grid', 'File: Export…']);
  assert.deepEqual(all('.pu-command .pu-chips__word').map((one) => one.textContent), ['All', 'Edit', 'Commands', 'Arrange', 'File']);
  assert.deepEqual(['Align left', 'Duplicate'].map((name) => rowOf(name).querySelector('.pu-command__where')?.textContent), ['Arrange', undefined]);
  press(all('.pu-command .pu-chips__chip')[4]!);
  assert.deepEqual(listed(), ['File: Export…']);
});

test('a row of the application’s that is on has a tick, and is told as on; one that can be and is not is told so', async () => {
  const themes = { id: 'themes', title: 'Theme', find: () => [{ id: 'dark', label: 'Dark', checked: true, run() {} }, { id: 'light', label: 'Light', checked: false, run() {} }, { id: 'more', label: 'More', run() {} }] };
  opened({ sources: [themes] });
  await settle();
  assert.deepEqual(['Dark', 'Light', 'More'].map((name) => [rowOf(name).getAttribute('aria-checked'), rowOf(name).querySelector('.pu-command__tick') !== null]), [['true', true], ['false', false], [null, false]]);
});

test('nothing found is one quiet line, said once typing has rested', async () => {
  opened();
  await pass(1000);
  assert.equal(said(), '', 'as it opens a reader has its name and the row in hand to say');
  await typeInto(field(), 'zz');
  assert.equal(q('.pu-command__none').textContent, 'Nothing found for “zz”');
  assert.equal(field().getAttribute('aria-expanded'), 'false');
  assert.ok(!field().hasAttribute('aria-activedescendant'));
  await pass(299);
  assert.equal(said(), '');
  await pass(1);
  assert.equal(said(), 'Nothing found for “zz”');
  await typeInto(field(), 'ali');
  await pass(200);
  await typeInto(field(), 'alig');
  await pass(299);
  assert.equal(said(), 'Nothing found for “zz”');
  await pass(1);
  assert.equal(said(), '2 found');
});

const PAGES: PaletteItem[] = Array.from({ length: 14 }, (_, i) => ({ id: `page-${i}`, label: `Page ${i}`, run: () => void log.push(`page ${i}`) }));
const LAYERS: PaletteItem[] = ['Title', 'Glow'].map((label) => ({ id: label, label, where: 'Text layer', run: () => void log.push(label) }));
const SOURCES = [
  { id: 'pages', title: 'Pages', find: () => PAGES },
  { id: 'layers', title: 'Layers', find: () => LAYERS },
];

test('⇥ narrows to the next section, with its title before the words, and ⇧ ⇥ goes back; ⌘ 1 is all of them again', async () => {
  opened({ sources: SOURCES });
  const chip = (): string => all('[role="radio"]').find((one) => one.getAttribute('aria-checked') === 'true')!.textContent!;
  assert.deepEqual(all('[role="radio"]').map((one) => one.textContent), ['All', 'Commands', 'Pages', 'Layers']);
  assert.deepEqual(listed().slice(1), ['Pages: Page 0, Page 1, Page 2, Page 3', 'Layers: Title, Glow']);
  assert.ok(type(field(), TAB).defaultPrevented && isOn(field()));
  assert.equal(chip(), 'Commands');
  type(field(), TAB);
  assert.equal(chip(), 'Pages');
  assert.equal(q('.pu-command__within').textContent, 'Pages');
  assert.equal(field().getAttribute('aria-describedby'), q('.pu-command__within').id);
  assert.equal(labels().length, 12);
  await pass(300);
  assert.equal(said(), 'Pages, 12 found');
  await typeInto(field(), 'page 13');
  assert.deepEqual(listed(), ['Pages: Page 13']);
  type(field(), ['⇧', 'Tab', 'Tab']);
  assert.equal(chip(), 'Commands');
  assert.equal(field().value, 'page 13', 'the words stay');
  type(field(), ['⇧', 'Tab', 'Tab']);
  assert.equal(chip(), 'All');
  type(field(), ['⇧', 'Tab', 'Tab']);
  assert.equal(chip(), 'Layers', 'and round');
  type(field(), ['⌘', '1', 'Digit1']);
  assert.equal(chip(), 'All');
  type(field(), ['⌘', '3', 'Digit3']);
  assert.equal(chip(), 'Pages');
  assert.ok(!type(field(), ['⌘', '5', 'Digit5']).defaultPrevented, 'there is no fifth: the browser’s own');
  press(all('[role="radio"]')[3]!);
  assert.equal(chip(), 'Layers');
  assert.ok(isOn(field()));
});

test('⌫ in an empty field goes back to all; held on from the words, it does not', async () => {
  opened({ sources: SOURCES });
  type(field(), TAB);
  await typeInto(field(), 'a');
  assert.ok(!send(field(), BACK).defaultPrevented);
  await typeInto(field(), '');
  for (const _ of [1, 2]) send(field(), BACK, { repeat: true });
  send(field(), BACK, { up: true });
  assert.ok(q('.pu-command__within') !== null);
  type(field(), BACK);
  assert.ok(q('.pu-command__within') === null);
});

test('with one section there is nothing to choose from: no chips, and ⇥ still leaves the keyboard in the field', () => {
  opened();
  assert.equal(all('[role="radio"]').length, 0);
  assert.ok(type(field(), TAB).defaultPrevented && isOn(field()) && q('.pu-command__within') === null);
  assert.ok(!type(field(), ['⌘', '1', 'Digit1']).defaultPrevented);
});

test('the line that is always last: while words are typed, run by ⌘ ↵ from any row, and by ↵ once nothing else answers', async () => {
  const trailing = (words: string): PaletteItem => ({ id: 'ask', label: `Search for “${words}”`, run: () => log.push(`ask ${words}`) });
  const had = opened({ trailing });
  assert.ok(!labels().some((label) => label.startsWith('Search')));
  type(field(), LAST);
  assert.ok(palette() !== null && log.length === 0);
  await typeInto(field(), 'ali');
  assert.deepEqual(labels(), ['Align left', 'Align right', 'Search for “ali”']);
  assert.equal(inHand(), 'Align left');
  assert.deepEqual(rows().map((row) => row.querySelectorAll('.pu-command__letters').length), [1, 1, 0], 'the letters are marked where they found a row');
  type(field(), LAST);
  assert.deepEqual(log, ['ask ali']);
  assert.ok(palette() === null && isOn(had));
  type(had, K);
  await typeInto(field(), 'zz');
  assert.equal(q('.pu-command__none').textContent, 'Nothing found for “zz”');
  assert.equal(inHand(), 'Search for “zz”');
  assert.equal(rowOf('Search for “zz”').getAttribute('aria-label'), 'Search for “zz”, Command Return');
  type(field(), ENTER);
  assert.deepEqual(log, ['ask ali', 'ask zz']);
});

test('a row that is off is in hand only where no other row answers; ↵ then says why, and shows it: it does not go to the line that is always last', async () => {
  const pages = { id: 'pages', title: 'Pages', find: () => [{ id: 'gone', label: 'Deleted pages', run: () => {} }] };
  const trailing = (words: string): PaletteItem => ({ id: 'ask', label: `Search for ${words}`, run: () => log.push('ask') });
  for (const [props, inhand] of [[{}, 'Delete it'], [{ trailing }, 'Delete it'], [{ sources: [pages], trailing }, 'Deleted pages']] as const) {
    opened(props, 'opener');
    await typeInto(field(), 'del');
    assert.ok(labels().includes('Delete it'));
    assert.equal(inHand(), inhand);
    if (inhand === 'Delete it') {
      await pass(1000);
      assert.equal(doc.querySelector('.pu-tooltip')?.textContent ?? '', '', 'in hand by itself, it says nothing yet');
      type(field(), ENTER);
      await settle();
      assert.ok(palette() !== null && log.length === 0);
      assert.equal(said(), 'Choose a layer first');
      assert.equal(q('.pu-tooltip').textContent, 'Choose a layer first');
    }
    afresh();
    await pass(1000);
  }
});

// ------------------------------------------------------------------------------------------------ the row in hand

test('↑ and ↓ go through every row and round; held, they stop at the ends; the field says which it is', async () => {
  opened({ sources: SOURCES });
  await typeInto(field(), 'l');
  const every = labels();
  assert.ok(every.length > 4);
  const active = (): string => wordsOf(q(`[id="${field().getAttribute('aria-activedescendant')}"]`));
  assert.equal(active(), every[0]);
  type(field(), DOWN);
  assert.equal(active(), every[1]);
  assert.equal(inHand(), every[1]);
  type(field(), UP, 3);
  assert.equal(active(), every[0], 'held');
  type(field(), UP);
  assert.equal(active(), every.at(-1));
  type(field(), DOWN);
  assert.equal(active(), every[0]);
  type(field(), DOWN, every.length + 3);
  assert.equal(active(), every.at(-1), 'held');
  assert.ok(isOn(field()));
});

test('Page Down and Page Up go by the rows that are in sight, less one, and stop at the ends', async () => {
  opened({ sources: SOURCES });
  const every = labels();
  assert.ok(every.length > 9);
  const page = (name: 'PageDown' | 'PageUp', held = 0): string => (type(field(), ['', name, name], held), inHand());
  assert.deepEqual([page('PageDown'), page('PageUp')], [every[8], every[0]], 'where nothing is measured, by eight');
  const box = q('[role="listbox"]');
  Object.defineProperty(box, 'clientHeight', { value: 170 });
  for (const row of rows()) Object.defineProperty(row, 'offsetHeight', { value: 34 });
  assert.deepEqual([page('PageDown'), page('PageDown'), page('PageUp')], [every[4], every[8], every[4]]);
  assert.deepEqual([page('PageUp'), page('PageUp')], [every[0], every[0]]);
  assert.deepEqual([page('PageDown', every.length), page('PageDown')], [every.at(-1), every.at(-1)]);
});

test('the list follows the row in hand, with the room round the rows, and the first of a section with its title; new words are read from the top', async () => {
  opened({ sources: SOURCES });
  const box = q('[role="listbox"]');
  // A list 120 px tall, its titles of 28 px and its rows of 34 one under the other.
  const HEIGHT = 120;
  Object.defineProperty(box, 'offsetHeight', { value: HEIGHT });
  box.getBoundingClientRect = () => ({ top: 0, bottom: HEIGHT, height: HEIGHT }) as DOMRect;
  let y = 0;
  for (const one of box.querySelectorAll<HTMLElement>('.pu-command__title, .pu-command__row')) {
    const [top, height] = [y, one.matches('.pu-command__title') ? 28 : 34];
    one.getBoundingClientRect = () => ({ top: top - box.scrollTop, bottom: top + height - box.scrollTop, height }) as DOMRect;
    y += height;
  }
  const [first, second, third] = labels();
  type(field(), DOWN);
  assert.deepEqual([inHand(), box.scrollTop], [second, 0], 'it is there already');
  type(field(), DOWN);
  assert.deepEqual([inHand(), box.scrollTop], [third, 28 + 3 * 34 + 6 - HEIGHT]);
  type(field(), UP);
  type(field(), UP);
  assert.deepEqual([inHand(), box.scrollTop], [first, 0]);
  type(field(), UP);
  assert.equal(box.scrollTop, y + 6 - HEIGHT, 'round to the last');
  type(field(), UP);
  type(field(), UP);
  assert.deepEqual([inHand(), box.scrollTop], ['Page 3', y - 28 - 3 * 34 - 6], 'the room is over it as it is under it');
  const scrolled = (): boolean => (fire(box, new dom.Event('scroll')), box.hasAttribute('data-scrolled'));
  assert.ok(scrolled());
  await typeInto(field(), 'l');
  assert.equal(box.scrollTop, 0);
  assert.ok(!scrolled());
});

test('the line that is always last stands over the foot of the list: a row comes up clear of it, and it moves nothing itself', async () => {
  opened({ sources: SOURCES, trailing: (words) => ({ id: 'ask', label: `Search for ${words}`, run: () => {} }) });
  await typeInto(field(), 'l');
  const box = q('[role="listbox"]');
  const [HEIGHT, FOOT] = [160, 46];
  Object.defineProperty(box, 'offsetHeight', { value: HEIGHT });
  box.getBoundingClientRect = () => ({ top: 0, bottom: HEIGHT, height: HEIGHT }) as DOMRect;
  Object.defineProperty(q('.pu-command__trail'), 'offsetHeight', { value: FOOT });
  let y = 0;
  for (const one of box.querySelectorAll<HTMLElement>('.pu-command__title, .pu-command__section > .pu-command__row')) {
    const [top, height] = [y, one.matches('.pu-command__title') ? 28 : 34];
    one.getBoundingClientRect = () => ({ top: top - box.scrollTop, bottom: top + height - box.scrollTop, height }) as DOMRect;
    y += height;
  }
  const last = rows().at(-1)!;
  last.getBoundingClientRect = () => ({ top: HEIGHT - FOOT + 6, bottom: HEIGHT - 6, height: 34 }) as DOMRect;
  type(field(), UP);
  assert.deepEqual([inHand(), box.scrollTop], [wordsOf(last), 0], 'in sight as it is');
  type(field(), UP);
  assert.deepEqual([inHand(), box.scrollTop], [wordsOf(rows().at(-2)), y + 6 + FOOT - HEIGHT]);
  type(field(), DOWN);
  assert.deepEqual([inHand(), box.scrollTop], [wordsOf(last), y + 6 + FOOT - HEIGHT]);
});

test('a key pressed on a section’s chip or on the tile at the field’s end, where a reader’s cursor may be, is that button’s', async () => {
  opened({ sources: SOURCES });
  await typeInto(field(), 'l');
  for (const button of [all('[role="radio"]')[2]!, q('.pu-command__esc')]) {
    act(() => button.focus());
    assert.ok(!type(button, ENTER).defaultPrevented, 'the browser presses it');
    assert.ok(palette() !== null && log.length === 0, 'and no row is run');
    act(() => button.focus());
    type(button, TAB);
    assert.ok(q('.pu-command__within') === null, 'nor is another section walked to');
  }
});

test('the pointer takes the row it moves to, not one that comes under it; new words put the best row in hand again', async () => {
  opened();
  await typeInto(field(), 'l');
  const [first, second, third] = rows();
  over(third!);
  assert.equal(inHand(), wordsOf(third));
  type(field(), UP);
  assert.equal(inHand(), wordsOf(second));
  over(first!, { movementX: 0, clientX: 0, clientY: 0 });
  assert.equal(inHand(), wordsOf(second), 'the list moved, and the pointer did not');
  over(first!, { movementX: 0, clientX: 3, clientY: 0 });
  assert.equal(inHand(), wordsOf(first));
  over(second!, { pointerType: 'touch' });
  assert.equal(inHand(), wordsOf(first), 'a finger presses and does not rest');
  over(third!, { clientX: 4 });
  await typeInto(field(), 'al');
  assert.equal(inHand(), labels()[0]);
});

test('the pointer takes the first row too, which is in hand as the palette opens: once it goes, a click there runs nothing', async () => {
  const page = (names: readonly string[]): ReactNode => h(Editor, { start: true, registry: null, sources: [{ id: 'pages', title: 'Pages', find: () => names.map((label) => ({ id: label, label, run: () => void log.push(label) })) }] });
  const m = mount(page(['One', 'Two', 'Three']));
  await settle();
  assert.equal(inHand(), 'One');
  over(rowOf('One'));
  m.render(page(['Two', 'Three']));
  await settle();
  assert.deepEqual([labels(), inHand()], [['Two', 'Three'], '']);
  // What stands where the first row stood, straight under the title.
  press(q('.pu-command__title').nextElementSibling!);
  assert.deepEqual(log, []);
  over(rowOf('Two'));
  press(rowOf('Two'));
  assert.deepEqual(log, ['Two']);
});

test('a press runs the row; ↵ held from before, or an input method’s, runs nothing', async () => {
  opened();
  await typeInto(field(), 'dup');
  const composing = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', isComposing: true });
  fire(field(), composing);
  send(field(), ENTER, { repeat: true });
  assert.ok(palette() !== null && log.length === 0);
  press(rowOf('Duplicate'));
  assert.deepEqual(log, ['duplicate on Title, Title in hand, closed']);
});

// --------------------------------------------------------------------------------------------------------- its menus

test('a right click on a row, and ⇧ F10 for the one in hand, open its own two lines: Run, and Copy its name', async () => {
  for (const provided of [true, false]) {
    opened({ provided });
    await typeInto(field(), 'ali');
    assert.ok(rightClick(rowOf('Align right')).defaultPrevented);
    const lines = (): string[] => all('[role="menuitem"] .pu-menu__word').map((one) => one.textContent!);
    assert.deepEqual(lines(), ['Run', 'Copy its name']);
    over(rowOf('Align left'));
    assert.equal(inHand(), 'Align right', 'the row that its menu is of, whatever the pointer crosses on its way there');
    press(all('[role="menuitem"]')[1]!);
    await settle();
    assert.equal(clip, 'Align right');
    assert.ok(isOn(field()));
    type(field(), DOWN);
    type(field(), UP);
    type(field(), ['⇧', 'F10', 'F10']);
    await pass(1);
    assert.deepEqual(lines(), ['Run', 'Copy its name']);
    press(all('[role="menuitem"]')[0]!);
    assert.match(log.at(-1)!, /^right on Title, Title in hand, closed$|^left on Title, Title in hand, closed$/);
    afresh();
    await pass(1000);
  }
});

test('in the field a right click opens the text’s own menu, with a provider and without; never the browser’s', async () => {
  for (const provided of [true, false]) {
    opened({ provided });
    await typeInto(field(), 'ali');
    act(() => field().select());
    assert.ok(contextMenuOn(field()).defaultPrevented);
    assert.deepEqual(all('[role="menuitem"] .pu-menu__word').map((one) => one.textContent), ['Cut', 'Copy', 'Paste', 'Select all']);
    press(all('[role="menuitem"]')[1]!);
    assert.equal(clip, 'ali');
    assert.ok(palette() !== null);
    afresh();
    await pass(1000);
  }
  opened({ provided: false });
  assert.ok(contextMenuOn(q('.pu-command__title')).defaultPrevented);
  assert.equal(all('[role="menuitem"]').length, 0);
  for (const pointerType of ['touch', 'pen']) {
    const held = Object.assign(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 0 }), { pointerType });
    fire(field(), held);
    assert.ok(!held.defaultPrevented && all('[role="menuitem"]').length === 0, `${pointerType}: the system’s own, to choose and to paste with`);
  }
});

function contextMenuOn(target: Element): MouseEvent {
  let event!: MouseEvent;
  act(() => (event = contextMenu(target)));
  return event;
}

// ------------------------------------------------------------------------------------------------------- a reader

test('a modal dialog by its name, holding a combobox over a listbox of options in named groups, each told whole', async () => {
  opened({ sources: SOURCES });
  const dialog = palette()!;
  assert.deepEqual([dialog.getAttribute('role'), dialog.getAttribute('aria-modal'), dialog.getAttribute('aria-label')], ['dialog', 'true', 'Find']);
  assert.ok(!dialog.hasAttribute('aria-labelledby') && !dialog.hasAttribute('aria-describedby'));
  assert.deepEqual([field().getAttribute('role'), field().getAttribute('aria-label'), field().getAttribute('aria-expanded'), field().getAttribute('aria-autocomplete')], ['combobox', 'Find', 'true', 'list']);
  assert.equal(field().placeholder, 'Find by name or initials');
  const list = q('[role="listbox"]');
  assert.equal(field().getAttribute('aria-controls'), list.id);
  assert.equal(list.getAttribute('aria-label'), 'Find');
  for (const group of all('[role="group"]')) assert.equal(q(`[id="${group.getAttribute('aria-labelledby')}"]`).textContent, group.querySelector('.pu-command__title')!.textContent);
  await typeInto(field(), 'ali');
  const [left, right] = rows();
  assert.deepEqual([left!.getAttribute('aria-label'), left!.getAttribute('aria-posinset'), left!.getAttribute('aria-setsize'), left!.getAttribute('aria-selected')], ['Align left, Option A, Arrange', '1', '2', 'true']);
  assert.deepEqual([right!.getAttribute('aria-label'), right!.getAttribute('aria-selected')], ['Align right', 'false']);
  await typeInto(field(), 'grid');
  assert.equal(rows()[0]!.getAttribute('aria-checked'), 'true');
  afresh();
  opened({ label: 'Find anything', placeholder: 'Commands and pages' });
  assert.deepEqual([palette()!.getAttribute('aria-label'), field().getAttribute('aria-label'), field().placeholder], ['Find anything', 'Find anything', 'Commands and pages']);
});

test('the listbox holds every option, the line that is always last too; it is none while it has none, and then the field says that nothing is open', async () => {
  const trailing = (words: string): PaletteItem => ({ id: 'ask', label: `Search for ${words}`, run: () => {} });
  const box = (): HTMLElement => q(`[id="${field().getAttribute('aria-controls')}"]`);
  for (const props of [{}, { trailing }]) {
    opened(props);
    await typeInto(field(), 'ali');
    assert.equal(box().getAttribute('role'), 'listbox');
    assert.ok(rows().length > 1 && rows().every((row) => box().contains(row)));
    const was = box();
    await typeInto(field(), 'alzz');
    assert.ok(box() === was, 'the same box: what it is called is all that changes');
    const { length } = rows();
    assert.equal(length, 'trailing' in props ? 1 : 0);
    assert.deepEqual([box().getAttribute('role'), box().getAttribute('aria-label'), field().getAttribute('aria-expanded')], length ? ['listbox', 'Find', 'true'] : [null, null, 'false']);
    afresh();
  }
});

test('each option has an id of its own, that is no other’s and holds whatever its row is called', async () => {
  const odd = ['one two', 'one', 'two one'].map((id): PaletteItem => ({ id, label: `Page ${id}`, run: () => {} }));
  opened({ sources: [{ id: 'a', title: 'A', find: () => odd }, { id: 'b', title: 'B', find: () => odd }] });
  await typeInto(field(), 'page');
  const ids = rows().map((row) => row.id);
  assert.equal(new Set(ids).size, 6);
  assert.ok(ids.every((id) => !/\s/.test(id)));
});

test('with an icon in any row the names stand clear of it in every row, and do not move as the last of the icons goes; none has any, and they stand at the start', async () => {
  const kept = (): boolean => q('.pu-command__all').hasAttribute('data-icons');
  opened({ sources: [{ id: 'pages', title: 'Pages', find: () => [{ id: 'home', label: 'Home', icon: TextIcon, run: () => {} }] }] });
  assert.ok(kept());
  await typeInto(field(), 'align');
  assert.ok(labels().length > 0 && all('.pu-command__icon').length === 0 && kept());
  afresh();
  await pass(1000);
  opened();
  assert.ok(!kept());
});

test('it never grows narrower while it is open', async () => {
  const wide = { now: 640 };
  const proto = dom.HTMLElement.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'offsetWidth')!;
  Object.defineProperty(proto, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('pu-command') ? wide.now : 0; } });
  try {
    const before = opened();
    const grown = (): string => palette()!.style.getPropertyValue('--pu-command-grown');
    assert.equal(grown(), '640px');
    wide.now = 812;
    await typeInto(field(), 'a');
    assert.equal(grown(), '812px');
    wide.now = 700;
    await typeInto(field(), 'al');
    assert.equal(grown(), '812px');
    type(field(), ESC);
    type(field(), ESC);
    await pass(200);
    type(before, K);
    assert.equal(grown(), '700px', 'and begins anew');
  } finally {
    Object.defineProperty(proto, 'offsetWidth', had);
  }
});

test('a server’s markup is one hidden place, the browser agrees with it, and at rest it hears its key alone', async () => {
  const html = renderToString(h(Editor, { start: true }));
  assert.ok(!html.includes('pu-command__'));
  const host = doc.createElement('div');
  host.innerHTML = html;
  doc.body.append(host);
  const errors = mock.method(console, 'error', () => {});
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => void (root = hydrateRoot(host, h(StrictMode, null, h(Editor, { start: true })))));
  assert.ok(palette() !== null && isOn(field()));
  await typeInto(field(), 'dup');
  type(field(), ENTER);
  assert.equal(log.length, 1);
  assert.equal(errors.mock.callCount(), 0);
  errors.mock.restore();
  await act(async () => root.unmount());
  host.remove();

  const heard = attachedListeners();
  try {
    const m = mount(h(Editor, { provided: false }));
    const rest = heard.byType();
    type(q('#Title'), K);
    await pass(1000);
    type(field(), K);
    await pass(1000);
    assert.deepEqual(heard.byType(), rest);
    m.unmount();
    assert.deepEqual(Object.entries(heard.byType()).filter(([, n]) => n > 0), []);
  } finally {
    heard.stop();
  }
});

test('drawn at the end of the body, it carries the application’s own attributes: the window, the sheet, and the line it leaves', async () => {
  const scope = { 'data-app': 'editor' };
  for (const density of [undefined, 'touch']) {
    mount(h('div', { 'data-density': density }, h(Editor, { start: true, scope })));
    assert.equal(palette()!.closest('[data-app="editor"]')?.parentElement === doc.body, true, density ?? 'a desk');
    afresh();
  }
  mount(h(Editor, { scope }));
  act(() => q('#Title').focus());
  type(doc.activeElement!, K);
  await settle();
  act(() => rowOf('Duplicate').click());
  await pass(1);
  assert.equal(q('.pu-command__told').getAttribute('data-app'), 'editor');
});
