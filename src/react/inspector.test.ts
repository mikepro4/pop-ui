// Inspector: the housing. The same tabs in the same places for one thing, several and none, one that does not apply
// dimmed and said; the subject's line with its menu; the search opened by / and closed by Esc with the keyboard given
// back at the same key, its count shown and said once, a store that answers late; each view's scroll kept; the status;
// the rail and its flyouts. Its look is in src/styles/inspector.test.ts.
import { dom, contextMenu, pointer } from './dom.test-helper.ts';
import { cleanup, fire, mount, placeAt, press, rightClick, sizeAll, typeKey, watchListeners } from './render.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Inspector, LATE_MOST, SAY_AFTER, WAY_MOST, type InspectorProps, type InspectorRailProps, type InspectorSubject } from './inspector.ts';
import { MessagesProvider } from './messages-provider.ts';
import { PanelGroup } from './panel-group.ts';
import { Popover } from './popover.ts';
import { Section } from './section.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import type { Tab } from './tabs.ts';
import { TextField } from './text-field.ts';
import { ValueRow } from './value-row.ts';

afterEach(() => {
  cleanup();
  mock.timers.reset();
  mock.restoreAll();
});

type View = 'design' | 'motion' | 'effects';
const Icon = (): ReactNode => h('svg', { className: 'icon' });
const TABS: Tab<View>[] = [
  { id: 'design', label: 'Design', icon: Icon, keys: '⌥ 1' },
  { id: 'motion', label: 'Motion', icon: Icon, dot: 'key' },
  { id: 'effects', label: 'Effects', count: 2 },
];
const ONE: InspectorSubject = { kind: 'one', name: 'Title', what: 'Text', icon: Icon, hue: 2 };
const SEVERAL: InspectorSubject = { kind: 'several', count: 3, what: '2 words, 1 picture' };
const NONE: InspectorSubject = { kind: 'none', name: 'Frame 1', icon: Icon };

const MENU = [{ id: 'rename', label: 'Rename', onSelect() {} }];
type Heard = { tabs: string[]; queries: string[] };
type Props = Partial<Omit<InspectorProps<View>, 'search' | 'children'>> & { heard?: Heard; find?: boolean; start?: string; late?: boolean | 'debounced' | number; lateClear?: number; rows?: (view: View, query: string) => ReactNode; found?: (query: string) => number };
/** What a late store has been told and has not answered yet. */
const waiting: (() => void)[] = [];
let setSubject: (subject: InspectorSubject) => void = () => {};
let setQueryFrom: (query: string) => void = () => {};

function Page(props: Props): ReactNode {
  const { heard, find = true, start = '', late = false, lateClear, rows, found, ...more } = props;
  const [tab, setTab] = useState<View>(props.tab ?? 'design');
  const [query, setQuery] = useState(start);
  const [subject, set] = useState<InspectorSubject>(props.subject ?? ONE);
  setSubject = set;
  setQueryFrom = setQuery;
  const body = rows ? rows(tab, query) : query ? h('button', { key: 'hit', type: 'button', id: 'hit' }, `results of ${query}`) : h('button', { key: tab, type: 'button', id: `row-${tab}` }, `the rows of ${tab}`);
  return h(Inspector<View>, {
    id: 'inspector',
    applies: (t: View) => (subject.kind === 'none' && t !== 'design' ? 'Choose a layer first' : true),
    ...more,
    tabs: TABS,
    subject,
    tab,
    onTab: (t) => {
      heard?.tabs.push(t);
      setTab(t);
    },
    ...(find
      ? {
          search: {
            query,
            onQuery: (q: string) => {
              heard?.queries.push(q);
              if (late === 'debounced') waiting.length = 0;
              if (typeof late === 'number') setTimeout(() => setQuery(q), q === '' ? (lateClear ?? late) : late);
              else if (late) waiting.push(() => setQuery(q));
              else setQuery(q);
            },
            ...(query ? { found: found ? found(query) : 12, total: 142 } : {}),
          },
        }
      : {}),
    children: body,
  } as InspectorProps<View>);
}

const doc = dom.document;
const root = () => doc.querySelector<HTMLElement>('[data-pu-panel]')!;
const tabs = () => Array.from(doc.querySelectorAll<HTMLElement>('[role="tab"]'));
const field = () => doc.querySelector<HTMLInputElement>('.pu-inspector__find input');
const findButton = () => doc.querySelector<HTMLButtonElement>('.pu-inspector__acts button')!;
const more = () => doc.querySelector<HTMLButtonElement>('.pu-inspector__acts [aria-haspopup="menu"]');
const lines = () => Array.from(doc.querySelectorAll('[role="menuitem"]')).map((l) => l.textContent?.trim());
const finding = () => root().hasAttribute('data-finding');
const said = () => doc.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const active = () => doc.activeElement;
const type = async (words: string): Promise<void> => {
  for (let i = 1; i <= words.length; i++) await typeInto(field()!, words.slice(0, i));
};
const heard = (): Heard => ({ tabs: [], queries: [] });

// ------------------------------------------------------------------------------------------------- the subjects

test('one, several and none: the same tabs in the same order and places, one that does not apply dimmed and said why, never removed', () => {
  mount(h(Page));
  const before = tabs();
  const words = () => tabs().map((t) => [t.id, t.querySelector('.pu-tabs__word')?.textContent]);
  const first = words();
  assert.equal(root().getAttribute('data-subject'), 'one');
  assert.deepEqual(tabs().map((t) => t.getAttribute('aria-disabled')), [null, null, null]);
  for (const subject of [SEVERAL, NONE]) {
    act(() => setSubject(subject));
    assert.equal(root().getAttribute('data-subject'), subject.kind);
    assert.deepEqual(words(), first);
    for (const [i, t] of tabs().entries()) same(t, before[i]!, 'the very element: nothing is drawn anew');
  }
  assert.deepEqual(tabs().map((t) => t.getAttribute('aria-disabled')), [null, 'true', 'true']);
  assert.equal(tabs()[1]!.getAttribute('aria-description'), 'Choose a layer first', 'a reader hears why');
  assert.equal(tabs()[1]!.getAttribute('tabindex'), '-1', 'it can take the keyboard, and the arrows skip it');
  // What another subject's view held is not said of this one.
  assert.ok(tabs()[1]!.querySelector('.pu-tabs__dot') === null && tabs()[2]!.querySelector('.pu-tabs__count') === null);
  act(() => setSubject(ONE));
  assert.ok(tabs()[1]!.querySelector('.pu-tabs__dot') && tabs()[2]!.querySelector('.pu-tabs__count'));
});

test('a press on a dimmed tab shows no other view; an empty reason still dims', () => {
  const to = heard();
  mount(h(Page, { heard: to, subject: NONE }));
  press(tabs()[1]!);
  assert.deepEqual(to.tabs, []);
  cleanup();
  mount(h(Page, { applies: () => '' }));
  assert.equal(tabs()[1]!.getAttribute('aria-disabled'), 'true');
  assert.equal(tabs()[1]!.getAttribute('aria-description'), null, 'and says nothing, rather than an empty reason');
});

test('a region holding a tablist and the chosen tab’s panel; the subject is a heading that says its name and what it is', () => {
  mount(h(Page));
  assert.equal(root().tagName, 'SECTION');
  assert.equal(root().getAttribute('aria-label'), 'Inspector');
  assert.equal(doc.querySelector('[role="tablist"]')!.getAttribute('aria-label'), 'Inspector views');
  const view = doc.querySelector('[role="tabpanel"]')!;
  assert.equal(view.getAttribute('aria-labelledby'), tabs()[0]!.id);
  assert.equal(tabs()[0]!.getAttribute('aria-controls'), view.id);
  assert.equal(view.getAttribute('tabindex'), null, 'its rows are the stops, not the view round them');
  const name = () => doc.querySelector('.pu-inspector__name[role=heading]')!;
  assert.equal(name().getAttribute('aria-label'), 'Title, Text');
  assert.equal(doc.querySelector('.pu-inspector__tile')!.getAttribute('data-pu-kind-hue'), '2');
  act(() => setSubject(SEVERAL));
  assert.equal(name().getAttribute('aria-label'), '3 chosen, 2 words, 1 picture');
  assert.equal(doc.querySelector('.pu-inspector__tile')!.getAttribute('data-pu-kind-hue'), null);
  act(() => setSubject(NONE));
  assert.equal(name().getAttribute('aria-label'), 'Frame 1');
});

test('the align bar is first in the body for several, and for nothing else; not over a search’s results', async () => {
  mount(h(Page, { arrange: h('div', { id: 'align' }) }));
  assert.ok(doc.getElementById('align') === null);
  act(() => setSubject(SEVERAL));
  assert.ok(doc.querySelector('[role="tabpanel"]')!.firstElementChild!.querySelector('#align'));
  press(findButton());
  await type('glow');
  assert.ok(doc.getElementById('align') === null);
});

test('its words are messages, each replaced alone', () => {
  mount(h(MessagesProvider, { messages: { inspector: { inspector: 'Inspecteur', severalChosen: (n: number) => `${n} choisis` } }, children: h(Page, { subject: SEVERAL }) }));
  assert.equal(root().getAttribute('aria-label'), 'Inspecteur');
  assert.match(doc.querySelector('.pu-inspector__name')!.getAttribute('aria-label')!, /^3 choisis/);
  assert.equal(findButton().getAttribute('aria-label'), 'Find a value');
});

// ---------------------------------------------------------------------------------------------------- the search

test('/ opens the search with the keyboard in it at that key; each letter is a query; Esc clears, closes and gives the keyboard back', async () => {
  const to = heard();
  const app: string[] = [];
  const listener = (e: KeyboardEvent): void => void app.push(e.key);
  dom.addEventListener('keydown', listener);
  try {
    mount(h(Page, { heard: to }));
    const row = doc.getElementById('row-design')!;
    act(() => row.focus());
    const slash = typeKey(row, '/');
    assert.ok(slash.defaultPrevented, 'not typed into the field');
    assert.ok(finding());
    same(active(), field(), 'the keyboard is in it as the key ends');
    assert.equal(field()!.getAttribute('type'), 'search');
    assert.equal(field()!.getAttribute('aria-label'), 'Find a value');
    assert.ok(doc.querySelector('.pu-inspector__name') === null, 'the field stands in the name’s place');
    // Nothing typed: the row it was opened from is still there.
    typeKey(field()!, 'Escape');
    assert.ok(!finding() && field() === null);
    same(active(), row);
    assert.deepEqual(to.queries, []);
    typeKey(row, '/');
    await type('glo');
    assert.deepEqual(to.queries, ['g', 'gl', 'glo']);
    assert.ok(doc.getElementById('hit'), 'the results are the consumer’s');
    const esc = typeKey(field()!, 'Escape');
    assert.ok(esc.defaultPrevented);
    assert.deepEqual(to.queries, ['g', 'gl', 'glo', '']);
    assert.ok(!finding());
    same(active(), findButton(), 'the row it came from went with the results: the search’s own button');
    assert.deepEqual(app, [], 'neither key is also the application’s');
  } finally {
    dom.removeEventListener('keydown', listener);
  }
});

test('/ held is one press: its repeats are no letters of the query, and a / typed after it is', () => {
  mount(h(Page));
  const row = doc.getElementById('row-design')!;
  act(() => row.focus());
  typeKey(row, '/');
  const press = (repeat: boolean): boolean => {
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '/', repeat });
    fire(field()!, event);
    return event.defaultPrevented;
  };
  assert.equal(press(true), true);
  assert.equal(press(true), true);
  assert.equal(press(false), false);
  assert.equal(press(true), false, 'held again, on purpose');
});

test('/ is a character in a text, and not the inspector’s with a modifier, without a search, or in what floats out of a row', () => {
  mount(h(Page, { rows: () => h('div', null, h('input', { id: 'text' }), h(Popover, { label: 'P', open: true, initialFocus: 'none', children: h('button', { type: 'button', id: 'far' }) }), h('button', { type: 'button', id: 'near' })) }));
  assert.ok(!typeKey(doc.getElementById('text')!, '/').defaultPrevented);
  assert.ok(!typeKey(doc.getElementById('far')!, '/').defaultPrevented);
  const chord = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: '/', metaKey: true });
  fire(doc.getElementById('near')!, chord);
  assert.ok(!finding());
  typeKey(doc.getElementById('near')!, '/', { shiftKey: true });
  assert.ok(finding(), 'a layout that types / with ⇧');
  cleanup();
  mount(h(Page, { find: false }));
  assert.ok(!typeKey(doc.getElementById('row-design')!, '/').defaultPrevented);
  assert.ok(doc.querySelector('.pu-inspector__acts') === null, 'no search and no menu: no buttons');
});

test('one button on one spot: Find, then Stop finding, which clears and keeps the keyboard on itself', async () => {
  const to = heard();
  mount(h(Page, { heard: to }));
  const button = findButton();
  press(button);
  same(active(), field());
  same(findButton(), button, 'the same button');
  assert.equal(button.getAttribute('aria-label'), 'Stop finding');
  await type('gl');
  press(button);
  assert.deepEqual(to.queries, ['g', 'gl', '']);
  same(active(), button);
  assert.equal(button.getAttribute('aria-label'), 'Find a value');
});

test('↵ and leaving the field send no query again; the search stays open while its results are used', async () => {
  const to = heard();
  mount(h(Page, { heard: to }));
  press(findButton());
  await type('gl');
  typeKey(field()!, 'Enter');
  act(() => doc.getElementById('hit')!.focus());
  assert.deepEqual(to.queries, ['g', 'gl']);
  assert.ok(finding());
  assert.equal(field()!.value, 'gl');
});

test('the Esc that ends an input method’s word is that word’s: the search stays, and the browser does not empty it', async () => {
  const to = heard();
  mount(h(Page, { heard: to }));
  press(findButton());
  await type('gl');
  const esc = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape', isComposing: true });
  fire(field()!, esc);
  assert.ok(esc.defaultPrevented && finding());
  assert.deepEqual(to.queries, ['g', 'gl']);
});

test('the count is over the results at once, and said once the typing has rested; none is said with the words typed', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  mount(h(Page, { found: (q) => (q === 'zz' ? 0 : 12) }));
  press(findButton());
  assert.ok(doc.querySelector('.pu-inspector__count') === null, 'nothing typed, nothing counted');
  await type('g');
  act(() => mock.timers.tick(SAY_AFTER - 1));
  await typeInto(field()!, 'gl');
  const count = doc.querySelector('.pu-inspector__count')!;
  assert.equal(count.textContent, '12 of 142 values');
  same(doc.querySelector('[role="tabpanel"]')!.firstElementChild, count, 'before the results');
  act(() => mock.timers.tick(SAY_AFTER - 1));
  assert.equal(said(), '', 'the typing has not rested');
  act(() => mock.timers.tick(1));
  assert.equal(said(), '12 of 142 values');
  await typeInto(field()!, 'zz');
  assert.equal(doc.querySelector('.pu-inspector__count')!.textContent, 'No value matches “zz”');
  act(() => mock.timers.tick(SAY_AFTER));
  assert.equal(said(), 'No value matches “zz”');
});

test('a store that answers late: closed by Esc, the letters still on their way do not open the search again', async () => {
  const to = heard();
  waiting.length = 0;
  mount(h(Page, { heard: to, late: true }));
  press(findButton());
  await type('glo');
  assert.equal(field()!.value, 'glo', 'what is typed is drawn, not what comes back');
  typeKey(field()!, 'Escape');
  assert.deepEqual(to.queries, ['g', 'gl', 'glo', '']);
  for (const answer of waiting.splice(0)) {
    act(answer);
    assert.ok(!finding(), 'still closed');
  }
  act(() => setQueryFrom('size'));
  assert.ok(finding(), 'a query of the page’s own opens it');
  assert.equal(field()!.value, 'size');
});

const answerAll = (): void => {
  for (const answer of waiting.splice(0)) act(answer);
};

test('the page clears the query itself: the same letter typed again is a query, for a store that answers at once, late, or only the last', async () => {
  for (const late of [false, true, 'debounced'] as const) {
    const to = heard();
    waiting.length = 0;
    mount(h(Page, { heard: to, late, menu: MENU }));
    press(findButton());
    await typeInto(field()!, 'g');
    answerAll();
    act(() => more()!.focus());
    act(() => setQueryFrom(''));
    assert.ok(finding(), 'the search stays open');
    assert.equal(field()!.value, '');
    act(() => field()!.focus());
    await typeInto(field()!, 'g');
    answerAll();
    assert.deepEqual(to.queries, ['g', 'g'], String(late));
    assert.ok(doc.getElementById('hit'), 'and its results are there');
    act(() => more()!.focus());
    act(() => setQueryFrom(''));
    typeKey(field()!, 'Escape');
    assert.deepEqual(to.queries, ['g', 'g'], 'nothing to clear: nothing sent');
    cleanup();
  }
});

/** The page's timers and its clock, moved together. */
function clock(): (ms: number) => void {
  mock.timers.enable({ apis: ['setTimeout'] });
  let at = 0;
  mock.method(performance, 'now', () => at);
  return (ms) => {
    for (let i = 0; i < ms; i += 50) {
      at += 50;
      act(() => mock.timers.tick(50));
    }
  };
}

test('a store 600 ms late: the query that stood at Esc never opens the search again, however long its clearing takes', async () => {
  const pass = clock();
  mount(h(Page, { late: 600 }));
  press(findButton());
  await typeInto(field()!, 'g');
  pass(800);
  assert.ok(doc.getElementById('hit'), 'it stands');
  typeKey(field()!, 'Escape');
  for (let i = 0; i < 24; i += 1) {
    pass(50);
    assert.ok(!finding(), `${(i + 1) * 50} ms after Esc`);
  }
  assert.ok(doc.getElementById('row-design'), 'cleared');
  act(() => setQueryFrom('g'));
  assert.ok(finding(), 'and then the same words, given by the page, open it at once');
});

test('a store 600 ms late: letters that land after Esc stand as long as they were typed apart, and do not open the search', async () => {
  const pass = clock();
  mount(h(Page, { late: 600 }));
  press(findButton());
  await typeInto(field()!, 'g');
  pass(500);
  await typeInto(field()!, 'gl');
  pass(50);
  typeKey(field()!, 'Escape');
  for (let i = 0; i < 30; i += 1) {
    pass(50);
    assert.ok(!finding(), `${(i + 1) * 50} ms after Esc`);
  }
  assert.ok(doc.getElementById('row-design'));
  // All of it has landed: one of those letters, from the page now, is the page's.
  act(() => setQueryFrom('gl'));
  assert.ok(finding());
});

test('the query that stood at Esc, sent again a moment before it, does not open the search though its clearing is slower than the letters', async () => {
  const pass = clock();
  mount(h(Page, { late: 300, lateClear: 1500 }));
  press(findButton());
  await typeInto(field()!, 'g');
  pass(400);
  await typeInto(field()!, 'gl');
  pass(50);
  await typeInto(field()!, 'g');
  pass(50);
  typeKey(field()!, 'Escape');
  for (let i = 0; i < 34; i += 1) {
    pass(50);
    assert.ok(!finding(), `${(i + 1) * 50} ms after Esc`);
  }
  assert.ok(doc.getElementById('row-design'), 'cleared at last');
});

test('a letter that never landed, however long ago it was sent: the page’s own same query opens the search within a second and a half', async () => {
  const pass = clock();
  waiting.length = 0;
  mount(h(Page, { late: 'debounced' }));
  press(findButton());
  await typeInto(field()!, 'g');
  await typeInto(field()!, '');
  pass(3000);
  typeKey(field()!, 'Escape');
  answerAll();
  act(() => setQueryFrom('g'));
  pass(WAY_MOST + LATE_MOST - 50);
  assert.ok(!finding(), 'it could still be the letter on its way');
  pass(50);
  assert.ok(finding(), 'it is the page’s, however long the search had been open');
});

/** A letter typed, and Esc 100 ms before it lands: a store 2 s late, whose letter then stands 1.9 s before its clearing. */
async function lateLetter(): Promise<(ms: number) => void> {
  const pass = clock();
  mount(h(Page, { late: 2000 }));
  press(findButton());
  await typeInto(field()!, 'g');
  pass(1900);
  typeKey(field()!, 'Escape');
  pass(100 + WAY_MOST + LATE_MOST - 50);
  assert.ok(!finding(), 'the letter landed, and may be on its way still');
  pass(50);
  assert.ok(finding(), 'it stood too long: taken for the page’s own');
  return pass;
}

test('a store 2 s late: the search that opened by itself after Esc closes again as the clearing lands', async () => {
  const pass = await lateLetter();
  pass(450);
  assert.ok(finding(), 'the letter stands until then');
  pass(50);
  assert.ok(!finding(), 'closed as the clearing landed');
  assert.ok(doc.getElementById('row-design'));
  pass(5000);
  assert.ok(!finding(), 'and it stays closed');
  act(() => setQueryFrom('g'));
  assert.ok(finding(), 'a query of the page’s own opens it at once');
  act(() => setQueryFrom(''));
  assert.ok(finding(), 'and is the page’s to clear');
});

test('a store 2 s late: typed in or gone into since it opened by itself, the search stays as the clearing lands', async () => {
  let pass = await lateLetter();
  act(() => field()!.focus());
  await typeInto(field()!, 'gl');
  act(() => field()!.blur());
  pass(500);
  assert.ok(finding(), 'typed in');
  pass(1500);
  assert.ok(doc.getElementById('hit'), 'and what was typed is found');
  cleanup();
  mock.timers.reset();
  mock.restoreAll();
  pass = await lateLetter();
  act(() => field()!.focus());
  pass(500);
  assert.ok(finding(), 'the keyboard is in it');
  same(active(), field());
});

test('a store 3 s late: two letters land one after the other in the search that opened by itself, and it closes as the clearing does; not when the page gave a query of its own meanwhile', async () => {
  for (const own of [false, true]) {
    const pass = clock();
    mount(h(Page, { late: 3000 }));
    press(findButton());
    await typeInto(field()!, 'g');
    pass(1800);
    await typeInto(field()!, 'gl');
    pass(1000);
    typeKey(field()!, 'Escape');
    pass(200 + WAY_MOST + LATE_MOST);
    assert.ok(finding(), 'the first letter stood too long');
    pass(500);
    assert.equal(doc.getElementById('hit')?.textContent, 'results of gl', 'the second lands on it');
    if (own) act(() => setQueryFrom('size'));
    pass(900);
    assert.equal(finding(), own);
    cleanup();
    mock.timers.reset();
    mock.restoreAll();
  }
});

test('Esc before a letter has landed: a query of the page’s own opens the search after it, one of the letters sent a moment later', async () => {
  clock();
  waiting.length = 0;
  mount(h(Page, { late: 'debounced' }));
  press(findButton());
  await typeInto(field()!, 'g');
  typeKey(field()!, 'Escape');
  answerAll();
  assert.ok(!finding(), 'the letter never landed');
  act(() => setQueryFrom('size'));
  assert.ok(finding());
  assert.equal(field()!.value, 'size');
  cleanup();

  mount(h(Page, { late: 'debounced' }));
  press(findButton());
  await typeInto(field()!, 'g');
  typeKey(field()!, 'Escape');
  answerAll();
  act(() => setQueryFrom('g'));
  act(() => mock.timers.tick(LATE_MOST - 1));
  assert.ok(!finding(), 'taken for the letter on its way');
  act(() => mock.timers.tick(1));
  assert.ok(finding(), 'still there: it is the page’s');
});

test('a query given at the start stands in the field; the inspector going away sends nothing', async () => {
  const to = heard();
  const m = mount(h(Page, { heard: to, start: 'glow' }));
  assert.ok(finding());
  await typeInto(field()!, 'glows');
  m.unmount();
  assert.deepEqual(to.queries, ['glows']);
});

test('a tab pressed while finding shows its view: the search ends, the keyboard stays on the tab; the chosen one too, and the arrows', async () => {
  const to = heard();
  mount(h(Page, { heard: to }));
  for (const [at, shown] of [[1, 'row-motion'], [1, 'row-motion']] as const) {
    press(findButton());
    await type('g');
    act(() => tabs()[at]!.focus());
    press(tabs()[at]!);
    assert.ok(!finding());
    assert.ok(doc.getElementById(shown), 'its rows, not the results');
    same(active(), tabs()[at]!);
  }
  assert.deepEqual(to.tabs, ['motion']);
  assert.deepEqual(to.queries, ['g', '', 'g', '']);
  press(findButton());
  await type('g');
  act(() => tabs()[1]!.focus());
  typeKey(tabs()[1]!, 'ArrowRight');
  assert.ok(!finding());
  same(active(), tabs()[2]!);
});

test('Inspector.Found: a group named by where it is; results and rows are the consumer’s elements, kept as they were given', () => {
  mount(h(Inspector.Found, { where: 'Design · Colour', children: h('p', { id: 'r' }) }));
  const group = doc.querySelector('[role="group"]')!;
  assert.equal(doc.getElementById(group.getAttribute('aria-labelledby')!)!.textContent, 'Design · Colour');
  assert.ok(group.querySelector('[role=heading][aria-level="3"]') && group.querySelector('#r'));
});

/** The names of the rows drawn, as they are seen: what is marked in brackets. */
const seen = (): string[] =>
  Array.from(doc.querySelectorAll('.pu-value-row__word')).map((word) =>
    [...(word.querySelector('[aria-hidden]') ?? word).childNodes].map((piece) => ((piece as Element).className === 'pu-value-row__found' ? `[${piece.textContent}]` : piece.textContent)).join(''),
  );

test('Inspector.Found: the words looked for are marked in the name of every kind of row, and a name none of them stands in is as ever', () => {
  const row = (label: string, more = {}) => h(ValueRow, { key: label, label, value: 1, min: 0, max: 9, step: 1, resetValue: 0, onCommit: () => undefined, ...more });
  const rows = [
    row('Corner radius'),
    row('Radius of its CORNERS', { keyed: 'here' }),
    row('Opacity'),
    row('A corner'),
    h(ValueRow.Custom, { key: 'c', label: 'Corners cut', children: h(Segmented, { label: 'Corners cut', value: 'a', options: ['a', 'b'], onCommit: () => undefined }) }),
    h(ValueRow.Custom, { key: 'd', label: 'Corner of the eye', children: h(Select, { label: 'Corner of the eye', value: 'a', options: [{ value: 'a', label: 'Corner' }], onCommit: () => undefined }) }),
  ];
  mount(h(Inspector.Found, { where: 'Design', found: [' Corner', 'corner radius', 'a cor', 'cut', ''], children: rows }));
  assert.deepEqual(seen(), ['[Corner radius]', 'Radius of its [CORNER]S', 'Opacity', '[A corner]', '[Corner]s [cut]', '[Corner] of the eye']);
  assert.equal(doc.querySelectorAll('mark').length, 0);
  cleanup();
  mount(h(Inspector.Found, { where: 'Design', children: rows }));
  assert.equal(doc.querySelectorAll('.pu-value-row__found').length, 0, 'told of no words, nothing is marked');
});

test('a marked name is one name to a reader, and names its row and its control', () => {
  mount(h(Inspector.Found, { where: 'Design', found: ['rad'], children: h(ValueRow, { label: 'Corner radius', value: 1, min: 0, max: 9, step: 1, resetValue: 0, onCommit: () => undefined }) }));
  const name = doc.querySelector('.pu-value-row__name')!;
  const heard = name.cloneNode(true) as Element;
  for (const quiet of heard.querySelectorAll('[aria-hidden="true"]')) quiet.remove();
  assert.equal(heard.textContent, 'Corner radius');
  assert.equal(heard.querySelector('.pu-value-row__whole')!.childNodes.length, 1, 'in one piece');
  assert.equal(doc.querySelector('.pu-value-row')!.getAttribute('aria-labelledby'), name.id);
});

test('a row inside a found row’s control is no result: its name is not marked', () => {
  const inner = h(ValueRow, { label: 'Radius inside', value: 1, min: 0, max: 9, step: 1, resetValue: 0, onCommit: () => undefined });
  mount(h(Inspector.Found, { where: 'Design', found: ['radius'], children: h(ValueRow.Custom, { label: 'Radius', children: inner }) }));
  assert.deepEqual(seen(), ['[Radius]', 'Radius inside']);
});

// ---------------------------------------------------------------------------------------------------- the scroll

/** The body scrolls as a browser's would: no further than its content, which `most` says. */
function scrolls(most: () => number): HTMLElement {
  const body = doc.querySelector<HTMLElement>('.pu-panel__body')!;
  let at = 0;
  Object.defineProperty(body, 'scrollTop', { configurable: true, get: () => Math.min(at, most()), set: (to: number) => (at = Math.max(0, Math.min(to, most()))) });
  return body;
}
const scrollTo = (body: HTMLElement, to: number): void => {
  body.scrollTop = to;
  fire(body, new dom.Event('scroll'));
};

test('each view keeps its place: another tab starts at its own, and back again nothing is lost; a search starts at its top and gives the place back', async () => {
  mount(h(Page));
  const body = scrolls(() => 500);
  scrollTo(body, 200);
  press(tabs()[1]!);
  assert.equal(body.scrollTop, 0);
  scrollTo(body, 90);
  press(tabs()[0]!);
  assert.equal(body.scrollTop, 200);
  press(tabs()[1]!);
  assert.equal(body.scrollTop, 90);
  press(findButton());
  await type('g');
  assert.equal(body.scrollTop, 0);
  scrollTo(body, 60);
  await type('gl');
  assert.equal(body.scrollTop, 0, 'other results, from their top');
  typeKey(field()!, 'Escape');
  assert.equal(body.scrollTop, 90);
  act(() => setSubject({ kind: 'one', name: 'Other' }));
  assert.equal(body.scrollTop, 90, 'per view, not per subject');
});

test('rows that come after their view get its place once there is room; a person who has scrolled since keeps theirs', () => {
  let most = 500;
  const m = mount(h(Page));
  const body = scrolls(() => most);
  scrollTo(body, 200);
  press(tabs()[1]!);
  most = 0;
  press(tabs()[0]!);
  fire(body, new dom.Event('scroll'));
  assert.equal(body.scrollTop, 0, 'no room yet');
  most = 500;
  m.render(h(Page));
  assert.equal(body.scrollTop, 200);
  press(tabs()[1]!);
  most = 0;
  press(tabs()[0]!);
  fire(body, new dom.WheelEvent('wheel', { bubbles: true }));
  most = 500;
  scrollTo(body, 20);
  m.render(h(Page));
  assert.equal(body.scrollTop, 20);
});

test('a panel that becomes a sheet: the body it scrolled hears nothing more, and the sheet’s keeps the places', () => {
  let touch: (on: boolean) => void = () => {};
  const Scope = (): ReactNode => {
    const [on, set] = useState(false);
    touch = set;
    return h('div', { 'data-density': on ? 'touch' : 'compact' }, h(Page));
  };
  mount(h(Scope));
  const old = doc.querySelector<HTMLElement>('.pu-panel__body')!;
  let live = 1;
  const remove = old.removeEventListener.bind(old);
  old.removeEventListener = ((type: string, ...rest: [never]) => {
    if (type === 'scroll') live -= 1;
    remove(type, ...rest);
  }) as typeof old.removeEventListener;
  act(() => touch(true));
  assert.ok(doc.querySelector('.pu-sheet__body'));
  assert.equal(live, 0);
  const sheet = doc.querySelector<HTMLElement>('.pu-sheet__body')!;
  sheet.scrollTop = 40;
  fire(sheet, new dom.Event('scroll'));
  press(tabs()[1]!);
  press(tabs()[0]!);
  assert.equal(sheet.scrollTop, 40, 'the sheet’s own place, though nothing but the panel had drawn again');
});

// ---------------------------------------------------------------------------------------------------- the status

test('the status: what loads and how far, said as it appears and not at each step; failed, why and what can be done', () => {
  const did: string[] = [];
  const m = mount(h(Page, { status: { loading: 'Loading its picture', share: 0.62 } }));
  const line = () => doc.querySelector('.pu-inspector__status')!;
  assert.equal(line().textContent, 'Loading its picture…62%');
  assert.ok(line().querySelector('.pu-inspector__ring'));
  assert.equal(said(), 'Loading its picture…');
  m.render(h(Page, { status: { loading: 'Loading its picture', share: 0.9 } }));
  assert.equal(line().querySelector('.pu-inspector__share')!.textContent, '90%');
  assert.equal(said(), 'Loading its picture…');
  m.render(h(Page, { status: { loading: 'Getting ready' } }));
  assert.ok(line().querySelector('.pu-spinner'), 'no share: a spinner');
  m.render(h(Page, { status: { failed: 'no such file', onRetry: () => did.push('retry'), onReplace: () => did.push('replace') } }));
  assert.equal(said(), 'Could not load: no such file');
  assert.equal(line().querySelector('.pu-inspector__why')!.textContent, 'Could not load: no such file', 'the reason whole, on the page itself');
  const buttons = Array.from(line().querySelectorAll('button'));
  assert.deepEqual(buttons.map((b) => b.textContent), ['Try again', 'Replace…']);
  for (const b of buttons) press(b);
  assert.deepEqual(did, ['retry', 'replace']);
  m.render(h(Page, { status: h('b', { id: 'own' }) }));
  assert.ok(line().querySelector('#own'), 'or a line of the consumer’s own');
  m.render(h(Page));
  assert.ok(doc.querySelector('.pu-inspector__status') === null);
});

// ------------------------------------------------------------------------------------------------------ the menus

test('the ⋯ of an open menu closes it, and does not open it again', () => {
  mount(h(Page, { menu: MENU }));
  press(more()!);
  assert.deepEqual(lines(), ['Rename']);
  press(more()!);
  assert.deepEqual(lines(), []);
  press(more()!);
  assert.deepEqual(lines(), ['Rename'], 'and the next press opens it');
});

test('inside a provider, a finger held on the subject’s buttons is not the subject’s', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: h(Page, { menu: MENU }) }));
  const held: string[][] = [];
  for (const el of [findButton(), doc.querySelector('.pu-inspector__word')!]) {
    act(() => pointer(el, 'pointerdown', 40, { pointerType: 'touch', pointerId: 5 }));
    act(() => mock.timers.tick(460));
    act(() => pointer(el, 'pointerup', 40, { pointerType: 'touch', pointerId: 5, buttons: 0 }));
    held.push(lines() as string[]);
    const menu = doc.querySelector('[role="menu"]');
    if (menu) typeKey(menu, 'Escape');
  }
  assert.ok(!held[0]!.includes('Rename'), 'on Find');
  assert.ok(held[1]!.includes('Rename'), 'on the name');
});

test('a system whose hold is shorter sends the finger’s own contextmenu first: inside a provider the same rule', () => {
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, window: 'window' });
  for (const [where, want] of [['.pu-inspector__acts button', false], ['.pu-inspector__word', true]] as const) {
    mount(h(ContextMenuProvider, { registry, children: h(Page, { menu: MENU }) }));
    const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 10, clientY: 10 });
    Object.defineProperty(event, 'pointerType', { value: 'touch' });
    fire(doc.querySelector(where)!, event);
    assert.equal(lines().includes('Rename'), want, where);
    cleanup();
  }
});

test('the subject’s menu: its ⋯, a right click on the line, ⇧ F10 on its buttons; the keyboard goes back to the ⋯', () => {
  mount(h(Page, { menu: MENU, panelMenu: [{ id: 'fold', label: 'Fold', onSelect() {} }] }));
  assert.equal(more()!.getAttribute('aria-label'), 'More for Title');
  press(more()!);
  assert.deepEqual(lines(), ['Rename']);
  assert.equal(more()!.getAttribute('aria-expanded'), 'true');
  typeKey(doc.querySelector('[role="menu"]')!, 'Escape');
  same(active(), more());
  const event = rightClick(doc.querySelector('.pu-inspector__word')!);
  assert.ok(event.defaultPrevented);
  assert.deepEqual(lines(), ['Rename'], 'the subject’s, not the panel’s');
  typeKey(doc.querySelector('[role="menu"]')!, 'Escape');
  act(() => findButton().focus());
  typeKey(findButton(), 'F10', { shiftKey: true });
  assert.deepEqual(lines(), ['Rename']);
  typeKey(doc.querySelector('[role="menu"]')!, 'Escape');
  rightClick(doc.querySelector('.pu-panel__body')!);
  assert.deepEqual(lines(), ['Fold'], 'on the body’s ground, the panel’s');
});

test('a finger held on the subject opens its menu, and not on its buttons or in its field', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  mount(h(Page, { menu: MENU }));
  const hold = (el: Element, id: number): void => {
    act(() => pointer(el, 'pointerdown', 40, { pointerType: 'touch', pointerId: id }));
    act(() => mock.timers.tick(460));
    act(() => pointer(el, 'pointerup', 40, { pointerType: 'touch', pointerId: id, buttons: 0 }));
  };
  hold(findButton(), 7);
  assert.deepEqual(lines(), []);
  press(findButton());
  hold(field()!, 6);
  assert.deepEqual(lines(), [], 'in the field a hold is the system’s, which selects a word');
  press(findButton());
  hold(doc.querySelector('.pu-inspector__word')!, 8);
  assert.deepEqual(lines(), ['Rename']);
});

test('a finger held in the menu of the search’s own text is not the subject’s', async () => {
  mount(h(Page, { menu: MENU }));
  press(findButton());
  rightClick(field()!);
  const menu = doc.querySelector('[role="menu"]')!;
  assert.ok(!lines().includes('Rename'), 'the text’s menu');
  mock.timers.enable({ apis: ['setTimeout'] });
  act(() => pointer(menu, 'pointerdown', 40, { pointerType: 'touch', pointerId: 9 }));
  act(() => mock.timers.tick(460));
  act(() => pointer(menu, 'pointerup', 40, { pointerType: 'touch', pointerId: 9, buttons: 0 }));
  assert.ok(!lines().includes('Rename'));
});

test('inside a provider: the subject’s lines, then the registry’s for a subject', () => {
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, extend: { subject: ['undo'] }, window: 'window' });
  mount(h(ContextMenuProvider, { registry, children: h(Page, { menu: MENU }) }));
  act(() => void contextMenu(doc.querySelector('.pu-inspector__word')!));
  assert.deepEqual(lines(), ['Rename', 'Undo']);
  typeKey(doc.querySelector('[role="menu"]')!, 'Escape');
  press(more()!);
  assert.deepEqual(lines(), ['Rename', 'Undo']);
});

// ------------------------------------------------------------------------------------------------------- the rail

function Rail(props: Partial<InspectorRailProps<View>>): ReactNode {
  return h(Inspector.Rail<View>, { subject: ONE, tabs: TABS, renderTab: (t: View) => h('button', { type: 'button', id: `fly-${t}` }), onOpen() {}, ...props });
}
const railTabs = () => Array.from(doc.querySelectorAll<HTMLButtonElement>('.pu-inspectorrail__tab > button'));
const flyout = () => doc.querySelector<HTMLElement>('.pu-popover');

test('the rail: every tab by its name, one press from its view in a flyout; Esc gives the keyboard back; another tab’s takes its place', () => {
  mount(h(Rail));
  assert.equal(doc.querySelector('[role="region"]')!.getAttribute('aria-label'), 'Inspector, folded');
  assert.equal(doc.querySelector('[role="img"]')!.getAttribute('aria-label'), 'Title, Text');
  assert.deepEqual(railTabs().map((b) => b.getAttribute('aria-label')), ['Design', 'Motion, keyed', 'Effects, 2']);
  assert.equal(railTabs()[2]!.textContent, 'E', 'a tab with no icon shows its letter');
  press(railTabs()[1]!);
  assert.equal(flyout()!.getAttribute('aria-label'), 'Motion');
  same(active(), doc.getElementById('fly-motion'));
  typeKey(active()!, 'Escape');
  assert.ok(flyout() === null);
  same(active(), railTabs()[1]!);
  press(railTabs()[1]!);
  press(railTabs()[0]!);
  assert.deepEqual(Array.from(doc.querySelectorAll('.pu-popover')).map((p) => p.getAttribute('aria-label')), ['Design']);
});

test('the rail’s flyout opens toward the picture: by the dock’s side, right to left too; alone, toward the wider side', () => {
  const side = (): string | null => {
    press(railTabs()[0]!);
    const at = flyout()!.getAttribute('data-side');
    typeKey(active()!, 'Escape');
    return at;
  };
  for (const [dock, dir, want] of [['end', 'ltr', 'left'], ['start', 'ltr', 'right'], ['end', 'rtl', 'right'], ['start', 'rtl', 'left']] as const) {
    const own = { side: dock, min: 240, max: 400, rest: 264, folded: true, rail: h(Rail) };
    mount(h('div', { dir }, h(PanelGroup, { children: [h(PanelGroup.Fill, { key: 'f', children: 'x' }), h(Page, { key: 'i', dock: own } as Props)] })));
    // In the middle of the window there is room on either side.
    placeAt(railTabs()[0]!, { left: 500, top: 100, width: 28, height: 28 });
    assert.equal(side(), want, `${dock}, ${dir}`);
    cleanup();
  }
  mount(h(Rail));
  placeAt(doc.querySelector('.pu-inspectorrail')!, { left: 900, top: 0, width: 40, height: 700 });
  placeAt(railTabs()[0]!, { left: 906, top: 100, width: 28, height: 28 });
  assert.equal(side(), 'left');
});

test('a flyout stands 8 px from the rail itself, not from the tab’s button in it', () => {
  const undo = sizeAll('pu-popover', 264, 300);
  try {
    mount(h(Rail));
    placeAt(doc.querySelector('.pu-inspectorrail')!, { left: 900, top: 0, width: 40, height: 700 });
    placeAt(doc.querySelector('.pu-inspectorrail__tab')!, { left: 906, top: 100, width: 28, height: 28 });
    placeAt(railTabs()[0]!, { left: 906, top: 100, width: 28, height: 28 });
    press(railTabs()[0]!);
    assert.equal(parseFloat(flyout()!.style.left) + 264, 900 - 8);
  } finally {
    undo();
  }
});

test('the panel opened while a flyout has the keyboard: what was typed is kept, and the keyboard goes to the same tab in the panel', async () => {
  const kept: string[] = [];
  let fold: (folded: boolean) => void = () => {};
  const Docked = (): ReactNode => {
    const [folded, set] = useState(true);
    fold = set;
    const rail = h(Rail, { renderTab: () => h(TextField, { label: 'Name', value: 'Title', onCommit: (c: { value: string }) => void kept.push(c.value) }) });
    const dock = { side: 'end' as const, min: 240, max: 400, rest: 264, folded, onFold: set, rail };
    return h('div', null, h('button', { type: 'button', id: 'away' }), h(PanelGroup, { children: [h(PanelGroup.Fill, { key: 'f', children: 'x' }), h(Inspector<View>, { key: 'i', id: 'inspector', dock, subject: ONE, tabs: TABS, tab: 'design', onTab() {}, children: 'rows' })] }));
  };
  mount(h(Docked));
  press(railTabs()[1]!);
  same(active(), flyout()!.querySelector('input'));
  await typeInto(flyout()!.querySelector('input')!, 'Titles');
  act(() => fold(false));
  assert.ok(flyout() === null);
  assert.deepEqual(kept, ['Titles']);
  assert.equal(active()!.getAttribute('data-tab'), 'motion');
  assert.ok(active()!.closest('.pu-panel__head'));
  // The keyboard in the field's own menu, which stands outside the flyout: the same.
  act(() => fold(true));
  press(railTabs()[2]!);
  await typeInto(flyout()!.querySelector('input')!, 'Titled');
  rightClick(flyout()!.querySelector('input')!);
  assert.ok(doc.querySelector('[role="menu"]')?.contains(active()));
  act(() => fold(false));
  assert.deepEqual(kept, ['Titles', 'Titled']);
  assert.equal(active()!.getAttribute('data-tab'), 'effects');
  // The keyboard elsewhere: it stays there.
  act(() => fold(true));
  press(railTabs()[0]!);
  act(() => doc.getElementById('away')!.focus());
  act(() => fold(false));
  assert.equal(active()!.id, 'away');
});

test('in a dock the dock’s button opens the panel, on its spot; alone the rail draws its own. A flyout goes with the rail', () => {
  let opened = 0;
  mount(h(Rail, { onOpen: () => void (opened += 1) }));
  const own = doc.querySelector<HTMLButtonElement>('.pu-inspectorrail > button')!;
  assert.equal(own.getAttribute('aria-label'), 'Open the inspector');
  press(own);
  assert.equal(opened, 1);
  cleanup();

  let fold: (folded: boolean) => void = () => {};
  const Docked = (): ReactNode => {
    const [folded, set] = useState(true);
    fold = set;
    const dock = { side: 'end' as const, min: 240, max: 400, rest: 264, folded, onFold: set, rail: h(Rail) };
    return h(PanelGroup, { children: [h(PanelGroup.Fill, { key: 'f', children: 'x' }), h(Inspector<View>, { key: 'i', id: 'inspector', dock, subject: ONE, tabs: TABS, tab: 'design', onTab() {}, menu: MENU, panelMenu: [{ id: 'own', label: 'The panel’s', onSelect() {} }], children: 'rows' })] });
  };
  mount(h(Docked));
  assert.ok(doc.querySelector('.pu-inspectorrail > button') === null, 'the dock draws it');
  assert.equal(doc.querySelector('.pu-dock__rail > button')!.getAttribute('aria-label'), 'Open the inspector');
  press(railTabs()[0]!);
  assert.ok(flyout());
  act(() => fold(false));
  assert.ok(flyout() === null, 'unfolded by a key');
  act(() => fold(true));
  assert.ok(flyout() === null, 'and it does not come back');
});

test('docked, the rail’s own ground answers with the panel’s menu, not the subject’s', () => {
  const registry = defineMenus({ commands: { undo: { label: 'Undo', run() {} } }, menus: { window: ['undo'] }, window: 'window' });
  const dock = { side: 'end' as const, min: 240, max: 400, rest: 264, folded: true, rail: h(Rail) };
  mount(h(ContextMenuProvider, { registry, children: h(PanelGroup, { children: [h(PanelGroup.Fill, { key: 'f', children: 'x' }), h(Inspector<View>, { key: 'i', id: 'inspector', dock, subject: ONE, tabs: TABS, tab: 'design', onTab() {}, menu: MENU, panelMenu: [{ id: 'own', label: 'The panel’s', onSelect() {} }], children: 'rows' })] }) }));
  act(() => void contextMenu(doc.querySelector('.pu-dock__rail')!));
  assert.deepEqual(lines(), ['The panel’s']);
});

test('on the rail a tab that does not apply is dimmed, opens nothing and says why; one that stops applying closes its flyout', () => {
  const m = mount(h(Rail));
  press(railTabs()[1]!);
  assert.ok(flyout());
  m.render(h(Rail, { applies: (t: View) => (t === 'motion' ? 'Nothing moves' : true) }));
  assert.ok(flyout() === null);
  const motion = railTabs()[1]!;
  assert.equal(motion.getAttribute('aria-disabled'), 'true');
  assert.equal(doc.getElementById(motion.getAttribute('aria-describedby')!)!.textContent, 'Nothing moves');
  press(motion);
  assert.ok(flyout() === null);
});

// --------------------------------------------------------------------------------------------- its forms, and its end

test('under the touch scope: a sheet whose first line is the tabs, then the subject and its search, then the rows; / and Esc work there too', async () => {
  mount(h('div', { 'data-density': 'touch' }, h(Page, { menu: MENU })));
  const sheet = doc.querySelector('.pu-sheet')!;
  const ground = sheet.querySelector('.pu-panel__sheet')!;
  assert.equal(ground.getAttribute('data-subject'), 'one');
  assert.deepEqual(Array.from(ground.children).map((c) => c.className.split(' ')[0]), ['pu-panel__head', 'pu-panel__under', 'pu-tabs__view']);
  assert.ok(ground.children[1]!.querySelector('.pu-inspector__subject'));
  act(() => doc.getElementById('row-design')!.focus());
  typeKey(doc.getElementById('row-design')!, '/');
  assert.ok(ground.hasAttribute('data-finding'));
  same(active(), field());
  typeKey(field()!, 'Escape');
  assert.ok(!ground.hasAttribute('data-finding'));
});

test('in strict mode, opened, searched and gone: no listener stays on the window or the document', async () => {
  const listeners = watchListeners();
  try {
    const m = mount(h(StrictMode, null, h(Page, { menu: MENU })));
    press(findButton());
    await type('gl');
    typeKey(field()!, 'Escape');
    m.unmount();
    assert.equal(listeners.live(), 0);
  } finally {
    listeners.stop();
  }
});

test('the server’s markup is the browser’s first: hydrated with nothing said, whatever the subject', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  for (const props of [{}, { subject: SEVERAL, arrange: 'align' }, { subject: NONE, status: { loading: 'Loading' } }, { start: 'glow' }] as Props[]) {
    const tree = h(Page, { menu: MENU, ...props, rows: () => h(Section, { title: 'Layer', children: 'rows' }) });
    const host = doc.createElement('div');
    host.innerHTML = renderToString(tree);
    doc.body.append(host);
    const faults: string[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, tree, { onRecoverableError: (e) => faults.push(String(e)) });
    });
    assert.deepEqual(faults, []);
    act(() => root!.unmount());
    host.remove();
  }
});

test('what a consumer keeps in its rows stays while a search’s count comes and goes: its children keep their place', async () => {
  let mounts = 0;
  const Kept = (): ReactNode => {
    const once = useRef(false);
    if (!once.current) {
      once.current = true;
      mounts += 1;
    }
    return h('i', { id: 'kept' });
  };
  mount(h(Page, { subject: SEVERAL, arrange: 'align', rows: () => h(Kept) }));
  const kept = doc.getElementById('kept');
  press(findButton());
  await type('gl');
  typeKey(field()!, 'Escape');
  same(doc.getElementById('kept'), kept);
  assert.equal(mounts, 1);
});

test('a flyout’s tab stands in the panel’s own container and view, so its names’ column is the panel’s', () => {
  mount(h(Rail));
  press(railTabs()[0]!);
  assert.equal(doc.querySelector('.pu-inspectorrail__fly > .pu-inspector__view > #fly-design') !== null, true);
});
