// What the command palette asks of the application: sources that answer at once, later, for words no longer typed, or not at all;
// and that nothing which comes late moves the row in hand.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, fire, mount, press, rightClick } from './render.test-helper.ts';
import { type as send, type Press } from './typist.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useReducer, useState, type ReactNode } from 'react';
import { CommandPalette, type CommandPaletteProps, type PaletteItem, type PaletteSource } from './command-palette.ts';

const doc = dom.document;
const told: string[] = [];
const log: string[] = [];
Object.defineProperty(dom, 'reportError', { configurable: true, writable: true, value: (error: Error) => void told.push(error.message) });
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  doc.documentElement.setAttribute('data-os', 'mac');
  doc.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
  told.length = 0;
  log.length = 0;
});
afterEach(() => {
  cleanup();
  mock.timers.tick(10_000);
  mock.timers.reset();
});

const row = (label: string): PaletteItem => ({ id: label, label, run: () => void log.push(label) });
/** A source that answers at once. */
const quick = (id: string, title: string, ...labels: string[]): PaletteSource => ({ id, title, find: () => labels.map(row) });
/** A source that answers when the test says so: what it was asked, in order. */
function slow(id: string, title: string, more: Partial<PaletteSource> = {}) {
  type Asked = { words: string; give(...labels: string[]): Promise<void>; fail(): Promise<void> };
  const asked: Asked[] = [];
  const find = (words: string): Promise<readonly PaletteItem[]> =>
    new Promise((give, fail) => {
      asked.push({ words, give: (...labels) => act(async () => give(labels.map(row))), fail: () => act(async () => fail(new Error(`${id}: ${words}`))) });
    });
  return { source: { id, title, find, ...more } as PaletteSource, asked };
}

let draw = (): void => {};
/** Opened as it is mounted, with these sources and no commands. */
function Page({ sources, ...props }: { sources: () => readonly PaletteSource[] } & Partial<Omit<CommandPaletteProps, 'sources'>>): ReactNode {
  const [open, setOpen] = useState(true);
  const [, again] = useReducer((n: number) => n + 1, 0);
  draw = () => act(() => again());
  return h('main', null, h(CommandPalette, { open, onOpenChange: setOpen, registry: null, ...props, sources: sources() }));
}
const shown = (...sources: PaletteSource[]) => mount(h(Page, { sources: () => sources }));

const q = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const all = (selector: string, from: ParentNode = doc): HTMLElement[] => Array.from(from.querySelectorAll<HTMLElement>(selector));
const field = (): HTMLInputElement => q<HTMLInputElement>('.pu-command__field');
const wordsOf = (one: Element): string => one.querySelector('.pu-command__label')?.textContent ?? '';
/** Each section: its title, its rows, a dot for each that is still to come, and a line for a place that none came for. */
const listed = (): string[] =>
  all('.pu-command__section').map((one) => `${one.querySelector('.pu-command__title')!.textContent}: ${all('.pu-command__row', one).map((each) => (!each.hasAttribute('data-coming') ? wordsOf(each) : each.querySelector('.pu-skeleton') ? '·' : '_')).join(' ')}`);
const inHand = (): string => all('[role="option"][data-marked]').map(wordsOf).join();
const said = (): string => doc.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const pass = (ms: number): Promise<void> => act(async () => mock.timers.tick(ms));
const ENTER = ['', 'Enter', 'Enter'] as const;
const DOWN = ['', 'ArrowDown', 'ArrowDown'] as const;
const UP = ['', 'ArrowUp', 'ArrowUp'] as const;
function type(key: Press): void {
  send(field(), key);
  send(field(), key, { up: true });
}

test('while a source is still answering, its section holds rows to come, that are no rows: nothing is in hand, said or run', async () => {
  const pages = slow('pages', 'Pages');
  shown(pages.source);
  assert.deepEqual(listed(), ['Pages: · · ·']);
  assert.equal(all('[role="option"]').length, 0);
  for (const one of all('[data-coming]')) assert.equal(one.getAttribute('aria-hidden'), 'true');
  const list = q('[role="listbox"]');
  assert.equal(list.getAttribute('aria-busy'), 'true');
  for (const key of [ENTER, DOWN, UP]) type(key);
  assert.ok(field().getAttribute('aria-expanded') === 'false' && !field().hasAttribute('aria-activedescendant'));
  await typeInto(field(), 'ho');
  await pass(1000);
  assert.equal(said(), '');
  await pages.asked[1]!.give('Home', 'Shop');
  assert.deepEqual(listed(), ['Pages: Home Shop']);
  assert.ok(!list.hasAttribute('aria-busy'));
  assert.equal(inHand(), 'Home');
  await pass(300);
  assert.equal(said(), '2 found');
});

test('an answer to words that are no longer typed is dropped, whichever comes first', async () => {
  const pages = slow('pages', 'Pages');
  shown(pages.source);
  await typeInto(field(), 'h');
  await typeInto(field(), 'ho');
  assert.deepEqual(pages.asked.map(({ words }) => words), ['', 'h', 'ho']);
  await pages.asked[1]!.give('Home of h');
  assert.deepEqual(listed(), ['Pages: · · ·']);
  await pages.asked[2]!.give('Home of ho');
  await pages.asked[0]!.give('Home of nothing');
  assert.deepEqual(listed(), ['Pages: Home of ho']);
  await typeInto(field(), 'h');
  await pages.asked[3]!.fail();
  await typeInto(field(), 'ho');
  await pages.asked[3]!.give('Home of h');
  await pages.asked[4]!.give('Home again');
  assert.deepEqual(listed(), ['Pages: Home again']);
});

test('the same words again are not asked again; one that is given up for newer words has not failed', async () => {
  const pages = slow('pages', 'Pages');
  shown(pages.source);
  await typeInto(field(), 'h');
  await typeInto(field(), 'ho');
  await typeInto(field(), 'ho ');
  assert.deepEqual(pages.asked.map(({ words }) => words), ['', 'h', 'ho']);
  // As a request does that is called off when the next one goes out.
  await pages.asked[1]!.fail();
  assert.deepEqual([listed(), told], [['Pages: · · ·'], []]);
  await pages.asked[2]!.give('Home');
  assert.deepEqual(listed(), ['Pages: Home']);
});

test('while they come, nothing is in hand, the line that is always last neither: ↵ runs nothing by chance; it is once they have nothing', async () => {
  const pages = slow('pages', 'Pages');
  mount(h(Page, { sources: () => [pages.source], trailing: (words) => ({ id: 'ask', label: `Search for ${words}`, run: () => void log.push(`ask ${words}`) }) }));
  await typeInto(field(), 'ho');
  assert.equal(inHand(), '');
  type(ENTER);
  assert.deepEqual(log, []);
  await pages.asked[1]!.give();
  assert.equal(inHand(), 'Search for ho');
  await typeInto(field(), 'hom');
  await pages.asked[2]!.give('Home');
  assert.equal(inHand(), 'Home');
});

test('what it said of the words before stands meanwhile, as far as it answers the new ones: it does not blink at each letter', async () => {
  const pages = slow('pages', 'Pages');
  shown(pages.source);
  await pages.asked[0]!.give('Home', 'Shop', 'Hotel');
  await typeInto(field(), 'ho');
  assert.deepEqual(listed(), ['Pages: Home Hotel Shop']);
  await pages.asked[1]!.give('Home', 'Shop', 'Hotel');
  await typeInto(field(), 'hot');
  assert.deepEqual(listed(), ['Pages: Hotel · ·']);
  assert.equal(inHand(), 'Hotel');
  type(ENTER);
  assert.deepEqual(log, ['Hotel'], 'and is run as any other');
});

test('a source that had nothing does not come and go as it is asked again, and that there is nothing is said only once each has answered; what is there is read meanwhile', async () => {
  const pages = slow('pages', 'Pages');
  shown(quick('files', 'Files', 'A title'), pages.source);
  await pages.asked[0]!.give();
  assert.deepEqual(listed(), ['Files: A title']);
  await typeInto(field(), 'ti');
  assert.deepEqual(listed(), ['Files: A title']);
  const list = q('[role="listbox"]');
  assert.ok(pages.asked[1] && !list.hasAttribute('aria-busy'), 'a reader may leave out all that a busy list holds');
  await typeInto(field(), 'tim');
  assert.deepEqual(listed(), ['Pages: ·']);
  assert.equal(list.getAttribute('aria-busy'), 'true');
  await pass(1000);
  assert.ok(q('.pu-command__none') === null && said() === '');
  await pages.asked[2]!.give();
  assert.deepEqual(listed(), []);
  assert.ok(!list.hasAttribute('aria-busy'));
  const none = q('.pu-command__none').textContent!;
  assert.match(none, /tim/);
  await pass(300);
  assert.equal(said(), none);
});

test('nothing that comes late moves the row in hand, nor what stands before it; the best row is taken by the next letter', async () => {
  const pages = slow('pages', 'Pages');
  const layers = slow('layers', 'Layers');
  shown(quick('files', 'Files', 'A title', 'A subtitle'), pages.source, layers.source);
  await typeInto(field(), 'title');
  assert.equal(inHand(), 'A title');
  type(DOWN);
  await layers.asked[1]!.give('Title');
  assert.deepEqual(listed(), ['Files: A title A subtitle', 'Layers: Title', 'Pages: · · ·']);
  assert.equal(inHand(), 'A subtitle');
  await pages.asked[1]!.give('Title page');
  assert.deepEqual(listed(), ['Files: A title A subtitle', 'Layers: Title', 'Pages: Title page']);
  assert.equal(inHand(), 'A subtitle');
  // From then on they keep their places among each other, whichever is quicker.
  await typeInto(field(), 'titl');
  assert.equal(inHand(), 'A title');
  await pages.asked[2]!.give('Title page');
  await layers.asked[2]!.give('Title');
  assert.deepEqual(listed(), ['Files: A title A subtitle', 'Layers: Title', 'Pages: Title page']);
});

/** The pointer goes to a row. */
const over = (label: string): void => {
  const row = all('[role="option"]').find((one) => wordsOf(one) === label)!;
  fire(row, new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1, movementX: 1 }));
};
/** The place of the row in hand from the top of the list, titles and places held among the rest. */
const placeOf = (): number => all('.pu-command__title, .pu-command__row').findIndex((one) => one.hasAttribute('data-marked'));

test('a row taken by hand is not moved by a source that answers again: what stood over it stays, until other words are typed', async () => {
  for (const by of ['keys', 'pointer']) {
    const pages = slow('pages', 'Pages');
    const layers = slow('layers', 'Layers');
    const m = shown(pages.source, layers.source);
    await typeInto(field(), 'g');
    await pages.asked[1]!.give('Glass', 'Glade', 'Gloss', 'Gold');
    await layers.asked[1]!.give('Gloves', 'Globe', 'Grass');
    await typeInto(field(), 'gl');
    assert.deepEqual(listed(), ['Pages: Glass Glade Gloss ·', 'Layers: Globe Gloves ·']);
    if (by === 'pointer') over('Gloves');
    else for (let i = 0; i < 4; i += 1) type(DOWN);
    assert.equal(inHand(), 'Gloves');
    const place = placeOf();
    await pages.asked[2]!.give('Glade');
    assert.deepEqual(listed()[0], 'Pages: Glass Glade Gloss _', by);
    await layers.asked[2]!.give('Glory', 'Gloves', 'Glue');
    assert.deepEqual([inHand(), placeOf()], ['Gloves', place], by);
    assert.deepEqual(listed()[1], 'Layers: Globe Gloves Glue Glory', 'and under it stands all that came');
    type(ENTER);
    assert.deepEqual(log.splice(0), ['Gloves']);
    m.unmount();
    await pass(1000);
  }
});

test('what comes fills the places held over the row in hand, and no more; a section that was not there stands under it; the next letter takes it all', async () => {
  const [pages, files, layers] = [slow('pages', 'Pages'), slow('files', 'Files'), slow('layers', 'Layers')];
  shown(pages.source, files.source, layers.source);
  await typeInto(field(), 'g');
  await pages.asked[1]!.give('Glass', 'Gold');
  await files.asked[1]!.give();
  await layers.asked[1]!.give('Gloves', 'Globe');
  await typeInto(field(), 'gl');
  over('Gloves');
  const place = placeOf();
  await pages.asked[2]!.give('Glade', 'Gloss', 'Glue');
  assert.deepEqual(listed(), ['Pages: Glass Glue', 'Layers: Globe Gloves']);
  await files.asked[2]!.give('Glory');
  assert.deepEqual(listed(), ['Pages: Glass Glue', 'Layers: Globe Gloves', 'Files: Glory']);
  assert.deepEqual([inHand(), placeOf()], ['Gloves', place]);
  // Up again: what has been gone through stays as it was.
  type(UP);
  await layers.asked[2]!.give('Gloves');
  assert.deepEqual([listed()[1], inHand()], ['Layers: Globe Gloves', 'Globe']);
  await typeInto(field(), 'glo');
  assert.deepEqual(listed(), ['Pages: Gloss · ·', 'Files: Glory', 'Layers: Gloves']);
});

test('while a hand is on a row nothing over it changes its height: what comes there waits, what goes leaves its place, and a click runs the row it is on', async () => {
  const A = ['Ga', 'Gb', 'Gc', 'Gd', 'Ge'];
  let [had, off]: (readonly string[])[] = [A, []];
  const page = (): readonly PaletteSource[] => [{ id: 'a', title: 'A', find: () => had!.map((label) => ({ ...row(label), disabled: off!.includes(label) })) }, quick('b', 'B', 'G1', 'G2', 'G3'), quick('c', 'C', 'G4')];
  const be = (now: readonly string[], are: readonly string[] = []): void => ((had = now), (off = are), draw());
  const B = ['B: G1 G2 G3', 'C: G4'];
  const cases: Record<string, { from: readonly string[]; on(): void; then: string; up: string }> = {
    'one comes into a section that is full': { from: A, on: () => be(['G', ...A]), then: 'A: Ga Gb Gc Gd', up: 'A: Ga Gb Gc Gd G' },
    'one comes into a section with room': { from: A.slice(0, 3), on: () => be(A.slice(0, 4)), then: 'A: Ga Gb Gc', up: 'A: Ga Gb Gc Gd' },
    'one goes, and is back': { from: A, on: () => (be(['Ga', 'Gc', 'Gd', 'Ge']), assert.equal(listed()[0], 'A: Ga _ Gc Gd'), be(A)), then: 'A: Ga Gb Gc Gd', up: 'A: Ga Gb Gc Gd' },
    'all of them go': { from: A, on: () => be([]), then: 'A: _ _ _ _', up: '' },
    'all that stand there go off': { from: [...A, 'Gf'], on: () => be([...A, 'Gf'], ['Ga', 'Gb', 'Gc', 'Gd', 'Gf']), then: 'A: Ga Gb Gc Gd', up: 'A: Ga Gb Gc Gd Ge' },
  };
  for (const by of ['pointer', 'keys'])
    for (const [what, { from, on, then, up }] of Object.entries(cases))
      for (const words of ['', 'g']) {
        const why = `${what}, ${by}, “${words}”`;
        [had, off] = [from, []];
        const m = mount(h(Page, { sources: page }));
        if (words) await typeInto(field(), words);
        if (by === 'pointer') over('G2');
        else for (let i = 0; i < Math.min(from.length, 4) + 1; i += 1) type(DOWN);
        assert.equal(inHand(), 'G2', why);
        const place = placeOf();
        on();
        assert.deepEqual([listed(), inHand(), placeOf()], [[then, ...B], 'G2', place], why);
        // Drawn once more, and gone on from: it waits still.
        draw();
        if (by === 'pointer') over('G3');
        else type(DOWN);
        assert.deepEqual([listed(), inHand(), placeOf()], [[then, ...B], 'G3', place + 1], why);
        // In its own section there is room under the hand.
        if (up) {
          if (by === 'pointer') over('Gc');
          else for (let i = 0; i < (then.match(/G/g)!.length === 4 ? 4 : 3); i += 1) type(UP);
          assert.deepEqual([listed(), inHand()], [[up, ...B], 'Gc'], why);
          const at = placeOf();
          be(['Ga', 'Gc']);
          assert.deepEqual([listed()[0]!.slice(0, 10), placeOf()], ['A: Ga _ Gc', at], `${why}: one over it in its own section goes`);
        }
        press(all('.pu-command__title, .pu-command__row')[placeOf()]!);
        assert.deepEqual(log.splice(0), [up ? 'Gc' : 'G3'], why);
        m.unmount();
        await pass(1000);
      }
});

test('a hand that nobody has moved goes by what is best: what comes stands as it comes', async () => {
  const pages = slow('pages', 'Pages');
  const layers = slow('layers', 'Layers');
  shown(pages.source, layers.source);
  await typeInto(field(), 'g');
  await pages.asked[1]!.give('Glass', 'Gold');
  await layers.asked[1]!.give('Gloves');
  await typeInto(field(), 'gl');
  assert.equal(inHand(), 'Glass');
  await pages.asked[2]!.give('Glade');
  assert.deepEqual([listed(), inHand()], [['Pages: Glade', 'Layers: Gloves'], 'Glade']);
});

test('a row that has gone leaves nothing in hand, once it was taken by hand: ↵ runs nothing, and the next arrow goes on from the place it had', async () => {
  const ALL = ['One', 'Two', 'Three', 'Four'];
  let files = ALL;
  const without = (label: string): void => ((files = ALL.filter((one) => one !== label)), draw());
  const again = (): void => ((files = ALL), draw());
  mount(h(Page, { sources: () => [quick('files', 'Files', ...files)] }));
  for (const [key, next] of [[DOWN, 'Four'], [UP, 'Two']] as const) {
    again();
    over('Three');
    without('Three');
    assert.equal(inHand(), '');
    assert.ok(!field().hasAttribute('aria-activedescendant'));
    type(ENTER);
    assert.deepEqual(log, []);
    type(key);
    assert.equal(inHand(), next);
  }
  again();
  over('Four');
  without('Four');
  type(DOWN);
  assert.equal(inHand(), 'One', 'the last of them: round');
  type(DOWN);
  without('Two');
  assert.equal(inHand(), '');
  again();
  assert.equal(inHand(), 'Two', 'and is in hand again as it comes back');
  without('Two');
  await typeInto(field(), 'o');
  assert.equal(inHand(), 'One', 'the best there is, for the next letter');
  without('One');
  assert.equal(inHand(), 'Four', 'and the first of what stands there, for a hand that nobody has moved');
  assert.deepEqual(listed(), ['Files: Four Two'], 'one that has come back since is under it');
});

test('a row whose own menu is open is in hand: with the row gone both its lines are off, and neither runs nor copies what has come in its place', (t) => {
  let files = ['One', 'Two'];
  const copied = t.mock.fn(async (_: string) => {});
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: copied } });
  for (const by of ['keys', 'pointer']) {
    files = ['One', 'Two'];
    const m = mount(h(Page, { sources: () => [quick('files', 'Files', ...files)] }));
    assert.equal(inHand(), 'One');
    if (by === 'keys') type(['⇧', 'F10', 'F10']);
    else rightClick(all('[role="option"]')[0]!);
    const lines = (): HTMLElement[] => all('[role="menuitem"]');
    assert.deepEqual(lines().map((one) => [one.textContent!.slice(0, 3), one.hasAttribute('aria-disabled')]), [['Run', false], ['Cop', false]]);
    files = ['Two'];
    draw();
    assert.deepEqual([inHand(), ...lines().map((one) => one.getAttribute('aria-disabled'))], ['', 'true', 'true'], by);
    lines().forEach((one) => press(one));
    assert.deepEqual([log, copied.mock.callCount()], [[], 0], by);
    m.unmount();
  }
});

test('a source taken away takes its rows with it, whatever is in hand', async () => {
  const pages = slow('pages', 'Pages');
  const files = quick('files', 'Files', 'A page');
  let there = [files, pages.source];
  mount(h(Page, { sources: () => there }));
  await pages.asked[0]!.give('Home', 'Shop');
  over('Shop');
  there = [files];
  draw();
  assert.deepEqual([listed(), inHand()], [['Files: A page'], '']);
});

test('a source that fails has one line in its place, which asks it again; the others answer, and the page hears of the error', async () => {
  const pages = slow('pages', 'Pages');
  let breaks = true;
  const layers: PaletteSource = {
    id: 'layers',
    title: 'Layers',
    find: () => {
      if (breaks) throw new Error('layers');
      return [row('Title')];
    },
  };
  shown(quick('files', 'Files', 'A file'), pages.source, layers);
  assert.deepEqual(told, ['layers']);
  await pages.asked[0]!.fail();
  assert.deepEqual(told, ['layers', 'pages: ']);
  assert.deepEqual(listed(), ['Files: A file', 'Layers: Layers could not be searched', 'Pages: Pages could not be searched']);
  const [, first, second] = all('[role="option"]');
  assert.match(second!.textContent!, /Pages could not be searched Try again/);
  breaks = false;
  press(first!);
  assert.deepEqual(listed(), ['Files: A file', 'Layers: Title', 'Pages: Pages could not be searched']);
  type(UP);
  type(ENTER);
  assert.deepEqual(pages.asked.map(({ words }) => words), ['', '']);
  assert.deepEqual(listed(), ['Files: A file', 'Layers: Title', 'Pages: · · ·']);
  await pages.asked[1]!.give('Home');
  assert.deepEqual(listed(), ['Files: A file', 'Layers: Title', 'Pages: Home']);
  assert.ok(doc.activeElement === field());
});

test('one that fails at once stands after those that answer, however well it had answered before', async () => {
  let breaks = false;
  const layers: PaletteSource = {
    id: 'layers',
    title: 'Layers',
    find: () => {
      if (breaks) throw new Error('layers');
      return [row('Title')];
    },
  };
  shown(layers, quick('files', 'Files', 'A title'));
  breaks = true;
  await typeInto(field(), 'ti');
  assert.deepEqual(listed(), ['Files: A title', 'Layers: Layers could not be searched']);
  assert.equal(inHand(), 'A title');
});

test('a source that gives no list at all could not be searched, at once or later, and the page hears whose fault it is', async () => {
  const none = (id: string, title: string, said: unknown): PaletteSource => ({ id, title, find: () => said as PaletteItem[] });
  shown(none('a', 'Nothing', undefined), none('b', 'Null', null), none('c', 'Later', Promise.resolve(undefined)), none('d', 'Rows', { rows: [] }), quick('pages', 'Pages', 'Home'));
  await act(async () => {});
  assert.deepEqual(listed().sort(), ['Later: Later could not be searched', 'Nothing: Nothing could not be searched', 'Null: Null could not be searched', 'Pages: Home', 'Rows: Rows could not be searched']);
  assert.equal(told.length, 4);
  for (const id of 'abcd') assert.ok(told.some((message) => message.includes(`the source "${id}" gave no list of rows`)), id);
});

test('a row with no name, and one whose id another has already, are left out, and a line of the console says which: the others stand, and each runs itself', async (t) => {
  const warned = t.mock.method(console, 'error', () => {});
  const also = t.mock.method(console, 'warn', () => {});
  const given = [row('Home'), { ...row('x'), label: null }, null, { ...row('Shop'), id: 'Home' }, row('Shop')] as unknown as PaletteItem[];
  shown({ id: 'pages', title: 'Pages', find: () => given });
  assert.deepEqual(listed(), ['Pages: Home Shop']);
  const lines = [...warned.mock.calls, ...also.mock.calls].map(({ arguments: [line] }) => String(line));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /the source "pages".*3 of its 5 rows/);
  await typeInto(field(), 'ho');
  assert.deepEqual(listed(), ['Pages: Home Shop']);
  type(ENTER);
  assert.deepEqual(log, ['Home']);
  assert.equal(warned.mock.callCount() + also.mock.callCount(), 1, 'once');
});

test('that a source failed is said with the count, once typing rests; and it is the row in hand where there is nothing else', async () => {
  const pages = slow('pages', 'Pages');
  shown(pages.source);
  await typeInto(field(), 'ho');
  await pages.asked[1]!.fail();
  await pass(300);
  assert.equal(said(), 'Pages could not be searched');
  assert.equal(inHand(), 'Pages could not be searched');
  assert.ok(q('.pu-command__none') === null, 'it is not known whether there is nothing');
});

test('sources written anew at each drawing: one that answers later is asked once for the same words, one that answers at once gives what it has now', async () => {
  const pages = slow('pages', 'Pages');
  let files = ['One'];
  mount(h(StrictMode, null, h(Page, { sources: () => [{ ...pages.source }, quick('files', 'Files', ...files)] })));
  const once = pages.asked.length;
  assert.ok(once <= 2, 'twice under StrictMode, as every effect');
  files = ['One', 'Two'];
  draw();
  draw();
  assert.equal(pages.asked.length, once);
  assert.deepEqual(listed(), ['Files: One Two', 'Pages: · · ·']);
  await pages.asked.at(-1)!.give('Home');
  draw();
  assert.equal(pages.asked.length, once);
  assert.deepEqual(listed(), ['Files: One Two', 'Pages: Home']);
});

test('one that answers later, taken away and given back, is asked for the words typed meanwhile; for the same words it is not asked again', async () => {
  const pages = slow('pages', 'Pages');
  const files = quick('files', 'Files', 'Invoice');
  let there = [files, pages.source];
  mount(h(Page, { sources: () => there }));
  await typeInto(field(), 'i');
  await pages.asked[1]!.give('Images', 'Invoices');
  const without = (): void => ((there = [files]), draw());
  const back = (): void => ((there = [files, pages.source]), draw());
  without();
  assert.deepEqual(listed(), ['Files: Invoice']);
  back();
  assert.deepEqual(pages.asked.map(({ words }) => words), ['', 'i']);
  without();
  await typeInto(field(), 'inv');
  back();
  assert.deepEqual(pages.asked.map(({ words }) => words), ['', 'i', 'inv']);
  assert.deepEqual(listed(), ['Files: Invoice', 'Pages: Invoices ·'], 'and what it said of the words before stands meanwhile, as far as it answers these');
  await pages.asked[2]!.give('Invoices', 'Invitations');
  assert.deepEqual(listed(), ['Files: Invoice', 'Pages: Invoices Invitations']);
});

test('an answer that comes once it has closed changes nothing, and tells nobody', async () => {
  const pages = slow('pages', 'Pages');
  const m = shown(pages.source);
  send(field(), ['', 'Escape', 'Escape']);
  await pass(1000);
  assert.ok(q('.pu-command') === null);
  await pages.asked[0]!.fail();
  m.unmount();
  assert.deepEqual(told, []);
});

test('each section shows its own most, or four; a source that ranks its rows keeps their order', async () => {
  const many = Array.from({ length: 20 }, (_, i) => `Page ${20 - i}`);
  shown({ ...quick('a', 'A', ...many), most: 2 }, quick('b', 'B', ...many), { ...quick('c', 'C', 'My page', 'Page'), ranked: true });
  assert.deepEqual(all('.pu-command__section').map((one) => all('[role="option"]', one).length), [2, 4, 2]);
  await typeInto(field(), 'page');
  assert.deepEqual(listed().at(-1), 'C: My page Page');
});
