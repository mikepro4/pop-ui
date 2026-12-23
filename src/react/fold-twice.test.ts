// A panel folded and opened again as quickly as a hand can: the shell's keys, its bar's buttons, an edge's ↵ and the bare
// picture turn over what was asked for last, drawn yet or not, whether the shell keeps its layout or an application
// gives it, at once, late or never; and what the application is told each time holds every panel. (A press is made here
// as a browser makes one: after it the page's microtasks run, and nothing that React has left for a task of its own.)
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { FRAME_MS, runFrame, useTestClock } from './clock.test-helper.ts';
import { fakeResize, measure } from './frame.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, useState, type ReactNode } from 'react';
import { HOLD_MOST } from './commit-hold.ts';
import { EditorShell, useEditorShell } from './editor-shell.ts';
import { Panel, type PanelDock } from './panel.ts';
import { STORE_PREFIX, type PanelLayout } from './panel-group.ts';

const DOCKS = {
  layers: { side: 'start', min: 200, max: 360, rest: 240 },
  inspector: { side: 'end', min: 240, max: 400, rest: 264 },
  timeline: { side: 'end', min: 136, max: 600, rest: 256 },
} satisfies Record<string, PanelDock>;
type Id = keyof typeof DOCKS;
const IDS = Object.keys(DOCKS) as Id[];
const KEYS = { layers: '1', inspector: '2', timeline: '3' };
/** Every panel at a size given to it, none of them its `rest`, all folded or all open. */
const all = (folded: boolean): PanelLayout => ({ layers: { size: 260, folded }, inspector: { size: 300, folded }, timeline: { size: 200, folded } });

useTestClock();
const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let undo: (() => void)[] = [];
/** The shell's box, and its two groups' as its padding, its bar and a gap leave them. */
function wide(width: number): void {
  undo.push(measure('pu-shell', width, 900), measure('pu-shell__middle', width - 16, 836), measure('pu-shell__body', width - 16, 836));
}
beforeEach(() => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  undo = [];
  wide(1440);
});
afterEach(() => {
  env.IS_REACT_ACT_ENVIRONMENT = true;
  cleanup();
  for (const fn of undo.reverse()) fn();
  dom.localStorage.clear();
});

let drawBar: () => void = () => {};
function Bar(): ReactNode {
  const { folded, fold } = useEditorShell();
  const [, draw] = useState(0);
  drawBar = () => draw((n) => n + 1);
  return [
    ...IDS.map((id) => h('button', { key: id, type: 'button', id: `bar-${id}`, 'aria-pressed': !folded(id), onClick: () => fold(id, !folded(id)) }, id)),
    h('button', { key: 'every', type: 'button', id: 'bar-every', onClick: () => IDS.forEach((id) => fold(id, true)) }, 'Only the picture'),
  ];
}

/** Who keeps the layout: the shell itself, or an application that gives it at once (each panel no wider than 300, if it
 *  says so), when it is told to, or never. */
type Keeps = 'its own' | 'given at once' | 'given up to 300' | 'given late' | 'never given';

function editor(keeps: Keeps, start: PanelLayout, props: Record<string, unknown> = {}) {
  const told: PanelLayout[] = [];
  let given = 0;
  let give: (layout: PanelLayout) => void = () => {};
  const panel = (id: Id): ReactNode => h(Panel, { id, title: id, dock: DOCKS[id], children: h('button', { type: 'button', id: `in-${id}` }, id) });
  function App(): ReactNode {
    const [layout, setLayout] = useState(start);
    give = setLayout;
    const onLayout = (next: PanelLayout): void => {
      told.push(next);
      if (keeps === 'given at once') setLayout(next);
      if (keeps === 'given up to 300') setLayout(Object.fromEntries(Object.entries(next).map(([id, { size, folded }]) => [id, { size: Math.min(size, 300), folded }])));
    };
    return h(EditorShell, { bar: h(Bar), start: panel('layers'), end: panel('inspector'), bottom: panel('timeline'), ...(keeps === 'its own' ? { defaultLayout: start } : { layout }), onLayout, ...props, children: null });
  }
  mount(h(App));
  env.IS_REACT_ACT_ENVIRONMENT = false;
  return {
    told,
    /** What it was told of one panel's fold, each time. */
    folds: (id: Id) => told.map((layout) => layout[id]?.folded),
    /** The application gives the next thing it was told, or all of them one after another. */
    async answer(most = Infinity): Promise<void> {
      for (let i = 0; i < most && given < told.length; i += 1) {
        give(told[given++]!);
        await rest();
      }
    },
  };
}

const slot = (id: Id) => dom.document.getElementById(id)!.closest<HTMLElement>('.pu-dock')!;
const isFolded = (id: Id) => slot(id).hasAttribute('data-folded');
/** What the bar says of a panel. */
const barSays = (id: Id) => (dom.document.getElementById(`bar-${id}`)!.getAttribute('aria-pressed') === 'true' ? 'open' : 'folded');
/** Takes this one away: another follows in the same test. */
function gone(): void {
  env.IS_REACT_ACT_ENVIRONMENT = true;
  cleanup();
  dom.document.documentElement.setAttribute('data-os', 'mac');
}

async function real(on: Element, event: Event): Promise<void> {
  // React reads from the window's event how soon an update is to be drawn.
  const page = dom as unknown as { event?: Event };
  page.event = event;
  on.dispatchEvent(event);
  delete page.event;
  for (let i = 0; i < 40; i += 1) await Promise.resolve();
}
/** Everything React has left for later is done. */
async function rest(): Promise<void> {
  for (let i = 0; i < 12; i += 1) await new Promise((done) => setImmediate(done));
}
const type = (key: string, more: Record<string, unknown> = {}, on: Element = dom.document.body) => real(on, new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...more }));
const byKey = (id: Id, more: Record<string, unknown> = {}) => type('¡', { code: `Digit${KEYS[id]}`, altKey: true, metaKey: true, ...more });
const byButton = (id: Id | 'every') => real(dom.document.getElementById(`bar-${id}`)!, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));

const WAYS = {
  'its key twice': [byKey, byKey],
  'its key three times': [byKey, byKey, byKey],
  'its key, then the bar’s button': [byKey, byButton],
  'the bar’s button, then its key': [byButton, byKey],
  'the bar’s button twice': [byButton, byButton],
};

for (const keeps of ['its own', 'given at once', 'given late'] as const)
  test(`presses in one frame each turn the panel over (${keeps})`, async () => {
    for (const id of IDS)
      for (const start of [false, true])
        for (const [way, presses] of Object.entries(WAYS)) {
          const what = `${id}, ${start ? 'folded' : 'open'} at first, ${way}`;
          const app = editor(keeps, all(start));
          for (const press of presses) await press(id);
          assert.deepEqual(app.folds(id), presses.map((_, i) => (i % 2 ? start : !start)), what);
          if (keeps === 'given late') await app.answer();
          await rest();
          assert.equal(isFolded(id), presses.length % 2 ? !start : start, what);
          assert.equal(barSays(id), isFolded(id) ? 'folded' : 'open', what);
          for (const other of IDS) if (other !== id) assert.equal(isFolded(other), start, `${what}: ${other}`);
          gone();
        }
  });

test('a third press after the first was answered, and before the second, turns the second over', async () => {
  const app = editor('given late', all(false));
  await byKey('layers');
  await byKey('layers');
  await app.answer(1);
  assert.equal(isFolded('layers'), true);
  await byKey('layers');
  assert.deepEqual(app.folds('layers'), [true, false, true]);
  await app.answer();
  assert.equal(isFolded('layers'), true);
});

test('every panel asked to fold in one frame is folded, by their keys or by one button for them all, however late the application', async () => {
  for (const keeps of ['its own', 'given at once', 'given late'] as const)
    for (const press of [() => byButton('every'), async () => void (await byKey('layers'), await byKey('inspector'), await byKey('timeline'))]) {
      const app = editor(keeps, all(false));
      await press();
      await app.answer();
      assert.deepEqual(IDS.map(isFolded), [true, true, true], keeps);
      gone();
    }
});

test('an application that refuses is asked anew once 400 ms have gone by with nothing new', async () => {
  const app = editor('never given', all(false));
  await byKey('layers');
  await byButton('layers');
  await rest();
  assert.equal(isFolded('layers'), false);
  for (let at = 0; at < HOLD_MOST; at += FRAME_MS) runFrame();
  await byKey('layers');
  assert.deepEqual(app.folds('layers'), [true, false, true]);
});

test('the bar is drawn with its panels, not after them; and meanwhile it says what is drawn, not what was asked for', async () => {
  editor('its own', all(false));
  assert.equal(barSays('layers'), 'open');
  await byKey('layers');
  assert.deepEqual([isFolded('layers'), barSays('layers')], [true, 'folded']);
  gone();
  const app = editor('given late', all(false));
  await byKey('layers');
  drawBar();
  await rest();
  assert.deepEqual([isFolded('layers'), barSays('layers')], [false, 'open']);
  await app.answer();
  assert.deepEqual([isFolded('layers'), barSays('layers')], [true, 'folded']);
});

test('↵ on an edge turns the panel over each time too; held, a key is one press, there and on the page', async () => {
  const app = editor('given late', all(false));
  const edge = slot('layers').querySelector('.pu-dock__edge')!;
  await type('Enter', {}, edge);
  for (let i = 0; i < 3; i += 1) await type('Enter', { repeat: true }, edge);
  await type('Enter', {}, edge);
  assert.deepEqual(app.folds('layers'), [true, false]);
  await byKey('layers');
  for (let i = 0; i < 3; i += 1) await byKey('layers', { repeat: true });
  assert.deepEqual(app.folds('layers'), [true, false, true]);
});

test('an arrow on an edge goes on from the size that is drawn: at a limit of the application’s own, one press back is one back', async () => {
  const app = editor('given up to 300', all(false));
  const edge = slot('inspector').querySelector('.pu-dock__edge')!;
  for (let i = 0; i < 3; i += 1) await type('ArrowLeft', {}, edge);
  await type('ArrowRight', {}, edge);
  assert.deepEqual([app.told[0]!.inspector!.size, app.told.at(-1)!.inspector!.size], [308, 292]);
});

test('⌘ . twice, or ⌘ . and Esc, brings the panels back, also where the application is late with the first; held, it is one press', async () => {
  for (const second of [() => type('.', { metaKey: true }), () => type('Escape')]) {
    const asked: boolean[] = [];
    editor('its own', all(false), { bare: false, onBare: (bare: boolean) => asked.push(bare) });
    await type('.', { metaKey: true });
    await type('.', { metaKey: true, repeat: true });
    await second();
    assert.deepEqual(asked, [true, false]);
    gone();
  }
});

test('what is told holds every panel at each change, at its own size: also a panel of the other group, which has told nothing', async () => {
  for (const keeps of ['its own', 'given at once'] as const) {
    const app = editor(keeps, all(false));
    await byKey('layers');
    await rest();
    const first = { ...all(false), layers: { size: 260, folded: true } };
    assert.deepEqual(app.told, [first], keeps);
    await byKey('timeline');
    assert.deepEqual(app.told, [first, { ...first, timeline: { size: 200, folded: true } }], keeps);
    gone();
  }
});

test('and a panel that is not drawn yet, or not now: what is kept coming back at the start, the shell opened in its bar form', async () => {
  dom.localStorage.setItem(`${STORE_PREFIX}twice:middle`, JSON.stringify({ step: 0, layout: { layers: { size: 220, folded: true } } }));
  const restored = editor('its own', all(false), { defaultLayout: undefined, storageKey: 'twice' });
  assert.deepEqual(restored.told.map((layout) => Object.keys(layout).sort()), [[...IDS].sort()]);
  assert.deepEqual(restored.told[0]!.layers, { size: 220, folded: true });
  gone();
  wide(660);
  for (const keeps of ['its own', 'given at once'] as const) {
    const app = editor(keeps, all(true));
    assert.ok(dom.document.getElementById('layers') === null, 'over the picture once it is asked for');
    await byKey('inspector');
    assert.equal(app.folds('inspector').at(-1), false, keeps);
    for (const layout of app.told) assert.deepEqual([Object.keys(layout).sort(), layout.layers], [[...IDS].sort(), all(true).layers], keeps);
    gone();
  }
});

test('the room folds both groups at once: what is told second holds the first, however late the application', async () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const app = editor('given late', all(false));
  wide(880);
  env.IS_REACT_ACT_ENVIRONMENT = true;
  resize.fire();
  env.IS_REACT_ACT_ENVIRONMENT = false;
  assert.equal(app.told.length, 2);
  await app.answer();
  assert.deepEqual(IDS.map(isFolded), [true, true, true]);
});

test('a panel the room has asked to fold, and that still stands open, is folded by its key: a person turns over what is seen', async () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const app = editor('given late', all(false));
  wide(880);
  env.IS_REACT_ACT_ENVIRONMENT = true;
  resize.fire();
  env.IS_REACT_ACT_ENVIRONMENT = false;
  await byKey('layers');
  assert.equal(app.folds('layers').at(-1), true);
});

test('a fold that was refused is not asked for again with the next panel’s', async () => {
  const app = editor('never given', all(false));
  await byKey('timeline');
  for (let at = 0; at < HOLD_MOST; at += FRAME_MS) runFrame();
  await byKey('layers');
  assert.deepEqual([app.folds('timeline'), app.folds('layers')], [[true, false], [false, true]]);
});
