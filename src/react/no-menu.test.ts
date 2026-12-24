// A part that takes a `menu` and has none: `false`, a list with no lines, a function that gives none, or left out where
// that is none. It is one thing by every way in. A finger held still, a right click, ⇧ F10 or the Menu key go to what is
// round the part, whose menu opens under ITS name, once; alone, nothing opens: no empty box, no tick, the lift is a press
// as ever, and a part that keeps the browser's menu away still does. Words that are typed or chosen keep the browser's.
// The last test reads the sources, so that a part that takes a `menu` later is held to this too.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, createElement as h, type ReactNode } from 'react';
import { Angle } from './angle.ts';
import { BezierPad } from './bezier-pad.ts';
import { Card } from './card.ts';
import { ChatList } from './chat-list.ts';
import { Chat } from './chat.ts';
import { ColourValue } from './colour-value.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { EaseLibrary } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { IconButton } from './icon-button.ts';
import { Inspector } from './inspector.ts';
import { JobRows } from './job-rows.ts';
import { Keyframe } from './keyframe.ts';
import { LayerRow } from './layer-row.ts';
import { Layers } from './layer-tree.ts';
import { LayersRail } from './layers-rail.ts';
import { LibraryBrowser } from './library-browser.ts';
import { ListItem } from './list-item.ts';
import { Palette } from './palette.ts';
import { Panel } from './panel.ts';
import { PanelGroup } from './panel-group.ts';
import { PictureField } from './picture-field.ts';
import { RestOptions } from './rest-options.ts';
import { ScenesView } from './scenes-view.ts';
import { Section } from './section.ts';
import { SideNav } from './side-nav.ts';
import { Stops } from './stops.ts';
import { Swatch } from './swatch.ts';
import { Talk } from './talk.ts';
import { Timeline } from './timeline.ts';
import { TopBar } from './top-bar.ts';
import { Transport } from './transport.ts';
import { Value } from './value.ts';
import { TransitionLane } from './transition-lane.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
// One run of the timers for the whole file: what one test left to run (a guard on a finger's lift) has run by the next.
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
/** Time passes, on both clocks: a name that was shown has gone, and the next press is no double press of the last. */
const later = (): Promise<void> =>
  act(async () => {
    mock.timers.tick(5000);
    for (let i = 0; i < 20; i += 1) runFrame();
  });
const away = async (): Promise<void> => {
  cleanup();
  await later();
};
afterEach(away);
after(() => mock.timers.reset());

const noop = (): void => {};
const Icon = (): ReactNode => h('svg');
const LINES = [{ id: 'own', label: 'A line of its own', onSelect: noop }];
const KINDS = { t: { name: 'Text', icon: Icon, hue: 1 as const } };
const NODES = [{ id: 'a', kind: 't', name: 'Own' }];
const NUMBER = { label: 'Own', value: 34, min: 0, max: 90, step: 1, resetValue: 12, onInput: noop, onCommit: noop };
const HANDLE = { kind: 'point', label: 'Own', x: 0.35, y: 0.62, onInput: noop, onCommit: noop } as const;

/** What a part is given for its menu. */
const NONE = { 'left out': {}, false: { menu: false }, 'no lines': { menu: [] }, 'a function that gives none': { menu: () => [] }, 'a function that says none': { menu: () => null }, 'a function that says false': { menu: () => false } } as const;
type None = keyof typeof NONE;
const LISTS: readonly None[] = ['false', 'no lines'];
const ALL: readonly None[] = ['left out', 'false', 'no lines'];

type Part = {
  part: string;
  file: string;
  /** Which of them are none, for this part. */
  none: readonly None[];
  draw: (menu: object) => ReactNode;
  /** What is held, and pressed with the right button; and what has the keyboard, when that is something else. */
  on: string;
  keys?: string;
  /** A finger's hold shows its name: there is no other way for a finger to learn it. */
  named?: true;
  /** With `false`, a provider that knows the thing it is in answers its hold before its name does. */
  thing?: true;
  /** Alone, its right click is the browser's (words, or a ground of the application's own). */
  browsers?: true;
};
const PARTS: Part[] = [
  { part: 'BezierPad', file: 'bezier-pad.ts', none: LISTS, browsers: true, on: '.pu-bezierpad__handle', draw: (m) => h(BezierPad, { ease: 'out', onCommit: noop, ...m }) },
  { part: 'Card', file: 'card.ts', none: ALL, on: '.pu-card__press', draw: (m) => h(Card, { name: 'Own', picture: () => null, ...m }) },
  { part: 'Card that opens', file: 'card.ts', none: ['false'], on: '.pu-card__press', draw: (m) => h(Card, { name: 'Own', picture: () => null, onOpen: noop, ...m }) },
  { part: 'Chat', file: 'chat.ts', none: ['left out', 'no lines'], on: '.pu-chat__head', keys: '#in', draw: (m) => h(Chat, { housing: 'docked', title: 'Own', composer: h('button', { id: 'in' }), children: null, ...m }) },
  { part: 'ChatList, a chat', file: 'chat-list.ts', none: ['left out', 'a function that gives none'], on: '.pu-chatlist__row', keys: '.pu-chatlist__body', draw: (m) => h(ChatList, { chats: [{ id: 'a', title: 'Own', group: 'g' }], groups: [], onOpen: noop, ...m }) },
  { part: 'ColourValue', file: 'colour-value.ts', none: LISTS, on: '.pu-colourvalue__field', draw: (m) => h(ColourValue, { label: 'Own', value: { value: '#d2467a' }, onCommit: noop, ...m }) },
  { part: 'ColourValue, bare', file: 'colour-value.ts', none: LISTS, on: '.pu-colourvalue__field', draw: (m) => h(ColourValue, { bare: true, label: 'Own', value: { value: '#d2467a' }, onCommit: noop, ...m }) },
  { part: 'EaseRow', file: 'ease-row.ts', none: LISTS, on: '.pu-easerow__glyph', browsers: true, draw: (m) => h(EaseRow, { label: 'Own', ease: 'out', onInput: noop, onCommit: noop, ...m }) },
  { part: 'Frame', file: 'frame.ts', none: ALL, on: '.pu-frame__picture', draw: (m) => h(Frame, { title: 'Own', onPicture: noop, ...m }) },
  { part: 'Handle', file: 'handle.ts', none: [...ALL, 'a function that gives none'], named: true, on: '.pu-handle', draw: (m) => h(Frame, { title: 'Own' }, h(Handle, { ...HANDLE, ...m })) },
  { part: 'IconButton', file: 'icon-button.ts', none: ALL, named: true, thing: true, browsers: true, on: '.pu-iconbutton', draw: (m) => h(IconButton, { icon: Icon, label: 'Own', ...m }) },
  { part: 'Inspector, its subject', file: 'inspector.ts', none: ['left out', 'no lines'], browsers: true, on: '.pu-inspector__word', draw: (m) => h(Inspector, { subject: { kind: 'one', name: 'Own' }, tabs: [{ id: 'a', label: 'A' }], tab: 'a', onTab: noop, ...m } as never, null) },
  { part: 'JobRows, a job', file: 'job-rows.ts', none: ['left out', 'a function that gives none', 'a function that says false'], on: '.pu-jobs__title', keys: '.pu-jobs__act', draw: (m) => h(JobRows, { jobs: [{ id: 'j', title: 'Own', state: 'making' }], onStop: noop, ...m }) },
  { part: 'Keyframe', file: 'keyframe.ts', none: LISTS, on: '.pu-keyframe', draw: (m) => h(Keyframe, { state: 'none', label: 'Own', onToggle: noop, ...m }) },
  { part: 'LayerRow', file: 'layer-row.ts', none: ALL, on: '.pu-layerrow', draw: (m) => h(LayerRow, { node: NODES[0], kind: KINDS.t, depth: 0, level: 1, setSize: 1, posInSet: 1, ...m } as never) },
  { part: 'Layers', file: 'layer-tree.ts', none: ['left out', 'false'], on: '[role="treeitem"]', draw: (m) => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, ...m } as never) },
  { part: 'LayersRail', file: 'layers-rail.ts', none: ['left out', 'false'], on: '.pu-layersrail__tile', draw: (m) => h(LayersRail, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onOpen: noop, ...m } as never) },
  { part: 'ListItem', file: 'list-item.ts', none: ALL, on: '.pu-listitem__row', draw: (m) => h(ListItem.List, { label: 'List', order: ['a'], children: h(ListItem, { key: 'a', id: 'a', label: 'Own', ...m }) }) },
  { part: 'ListItem that is removed', file: 'list-item.ts', none: ['false'], on: '.pu-listitem__row', draw: (m) => h(ListItem.List, { label: 'List', order: ['a'], children: h(ListItem, { key: 'a', id: 'a', label: 'Own', onRemove: noop, ...m }) }) },
  { part: 'Palette, a colour of it', file: 'palette.ts', none: ['a function that gives none', 'a function that says none'], on: '[role="option"]', keys: '.pu-palette__list', draw: (m) => h(Palette, { label: 'Own', value: [{ id: 'a', name: 'Sky', value: '#3cb4c8', group: 'Own' }], onCommit: noop, ...m }) },
  { part: 'Panel', file: 'panel.ts', none: ALL, browsers: true, on: '#ground', keys: '#own', draw: (m) => h(Panel, { id: 'own', title: 'Own', children: h('div', { id: 'ground' }), ...m }) },
  { part: 'PictureField', file: 'picture-field.ts', none: ['false'], on: '.pu-picturefield__press', draw: (m) => h(PictureField, { label: 'Own', value: { name: 'boat.png' }, onChoose: noop, ...m }) },
  { part: 'ScenesView, a scene of it', file: 'scenes-view.ts', none: ['a function that gives none'], on: '[data-pu-scene="a"]', keys: '.pu-scenes__strip', draw: (m) => h(ScenesView, { scenes: [{ id: 'a', name: 'Own', seconds: 2 }], open: 'a', onOpen: noop, ...m }) },
  { part: 'Section', file: 'section.ts', none: ALL, browsers: true, on: '.pu-section__toggle', draw: (m) => h(Section, { title: 'Own', children: null, ...m }) },
  { part: 'SideNav, a place', file: 'side-nav.ts', none: ['left out', 'no lines'], on: '.pu-sidenav__item', draw: (m) => h(SideNav, { label: 'Side', current: 'a', groups: [{ id: 'g', items: [{ id: 'a', label: 'Own', icon: Icon, ...m }] }] }) },
  { part: 'SideNav, its ground', file: 'side-nav.ts', none: ['left out', 'no lines'], on: '.pu-sidenav__nav', keys: '.pu-sidenav__item', draw: (m) => h(SideNav, { label: 'Side', current: 'a', groups: [{ id: 'g', items: [{ id: 'a', label: 'Own', icon: Icon }] }], ...m }) },
  { part: 'Stops', file: 'stops.ts', none: LISTS, on: '.pu-stops__stop', draw: (m) => h(Stops, { label: 'Own', value: [[0, '#000000'], [1, '#ffffff']], onInput: noop, onCommit: noop, ...m }) },
  { part: 'Swatch', file: 'swatch.ts', none: ALL, on: '.pu-swatch', draw: (m) => h(Swatch, { value: '#3cb4c8', label: 'Own', onPress: noop, ...m }) },
  { part: 'Talk, a turn', file: 'talk.ts', none: ['a function that says false'], on: '.pu-talk__turn', draw: (m) => h(Talk, { turns: [{ kind: 'said', id: 's', text: 'Own' }], ...m }) },
  { part: 'Timeline, a key of it', file: 'timeline.ts', none: ['a function that gives none'], on: '[data-pu-key]', draw: (m) => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', id: 'o', name: 'Own', unit: '%', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }] }], onKeysCommit: noop, ...m }) },
  { part: 'TopBar', file: 'top-bar.ts', none: ['no lines'], on: '.pu-topbar', draw: (m) => h(TopBar, { title: 'Own', ...m } as never) },
  { part: 'TransitionLane, a cut of it', file: 'transition-lane.ts', none: ['a function that gives none'], on: '[data-pu-join="a"]', draw: (m) => h(ScenesView, { scenes: [{ id: 'a', name: 'Own', seconds: 2 }, { id: 'b', name: 'Next', seconds: 2 }], open: 'a', onOpen: noop }, h(TransitionLane, { joins: [], kinds: [{ id: 'k', name: 'Dissolve' }], onJoinsCommit: noop, ...m })) },
  { part: 'ValueRow', file: 'value-row.ts', none: LISTS, on: '#part .pu-value-row__name', keys: '#part [role="slider"]', draw: (m) => h(ValueRow, { ...NUMBER, look: 'track', ...m }) },
  { part: 'ValueRow.Custom', file: 'value-row.ts', none: LISTS, on: '#part .pu-value-row__name', keys: '#in', draw: (m) => h(ValueRow.Custom, { label: 'Own', onReset: noop, children: h('button', { id: 'in' }), ...m }) },
];
/** Parts whose menu has always a line of their own in it, whatever the application gives. */
const ALWAYS = ['library-browser.ts', 'rest-options.ts'];

const REGISTRY = defineMenus({
  commands: { here: { label: 'Of the thing', run: noop }, place: { label: 'Of the place', run: noop } },
  menus: { thing: ['here'], ground: ['place'] },
  surfaces: [{ match: '#place', menu: 'ground' }],
  window: 'ground',
  nouns: { thing: 'Thing', ground: 'Place' },
});
/** What is round the part, and the name of its menu. */
const ROUND: Record<string, { menu: string | null; tree: (part: ReactNode) => ReactNode }> = {
  alone: { menu: null, tree: (part) => part },
  'in a row that has a menu': { menu: 'Row menu', tree: (part) => h(ValueRow.Custom, { label: 'Row', onReset: noop, onKey: noop, children: part }) },
  'in a thing a provider knows': { menu: 'Thing menu, Boat', tree: (part) => h(ContextMenuProvider, { registry: REGISTRY, children: h('div', { 'data-menu': 'thing', 'data-menu-name': 'Boat' }, part) }) },
  'on the ground of a provider': { menu: 'Place menu', tree: (part) => h(ContextMenuProvider, { registry: REGISTRY, children: h('div', { id: 'place' }, part) }) },
};

let ticks = 0;
let heard = 0;
let pointers = 900;
const $ = (selector: string): HTMLElement => dom.document.querySelector<HTMLElement>(selector)!;
/** The menus that are open, by name; one with no lines is an empty box. */
const menus = (): string[] =>
  [...dom.document.querySelectorAll('[role="menu"]')].map((menu) => (menu.querySelector('[role^="menuitem"]') ? (menu.getAttribute('aria-label') ?? menu.closest('[aria-label]')?.getAttribute('aria-label') ?? '') : 'an empty box'));
/** The names a hold has shown (a stop that has the keyboard shows its colour: that is not one). */
const names = (): number => [...dom.document.querySelectorAll('[role="tooltip"]')].filter((tip) => /^(Own|Add)/.test(tip.textContent ?? '')).length;
const show = (tree: ReactNode): void => {
  ticks = heard = 0;
  Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: () => (ticks += 1) > 0 });
  mount(h('div', { onClick: () => void (heard += 1) }, tree));
};
/** A finger held still and lifted, then the click its browser makes of it. */
async function hold(on: Element): Promise<void> {
  const at = { pointerType: 'touch', pointerId: (pointers += 1), isPrimary: true, y: 12 };
  await act(async () => pointer(on, 'pointerdown', 20, at));
  await act(async () => mock.timers.tick(460));
  await act(async () => pointer(on, 'pointerup', 20, at));
  await act(async () => on.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
}
/** ⇧ F10 on what has the keyboard. Whether it was taken. */
async function byKeys(on: HTMLElement): Promise<boolean> {
  act(() => on.focus());
  const event = new dom.KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true });
  await act(async () => on.dispatchEvent(event));
  return event.defaultPrevented;
}

for (const [round, { menu, tree }] of Object.entries(ROUND))
  for (const { part, none, on, draw, named: says, thing, browsers, keys = on } of PARTS)
    test(`${part} with no menu, ${round}: a hold, a right click and ⇧ F10 are for what is round it`, async () => {
      const opens = menu === null ? [] : [menu];
      for (const kind of none) {
        const named = says && !(thing && kind === 'false' && round === 'in a thing a provider knows');
        const where = `${part}, its menu ${kind}, ${round}`;
        const draws = (): void => show(tree(h('div', { id: 'part' }, draw(NONE[kind]))));
        draws();
        await hold($(on));
        // A provider keeps its ground's menu from a finger that holds a control or words: then nothing answers.
        const held = named || menu === null || (round === 'on the ground of a provider' && !menus().length) ? [] : opens;
        assert.deepEqual([menus(), names()], [held, named ? 1 : 0], `${where}: a hold`);
        const answered = named || held.length ? 1 : 0;
        assert.deepEqual([ticks, heard], [answered, 1 - answered], `${where}: it ticks where something answers, and nowhere else is the lift no press`);
        await away();
        draws();
        const event = rightClick($(on));
        assert.deepEqual([menus(), event.defaultPrevented], [opens, menu !== null || !browsers], `${where}: a right click`);
        await away();
        draws();
        const taken = await byKeys($(keys));
        assert.deepEqual([menus(), taken], [opens, menu !== null], `${where}: ⇧ F10`);
        await away();
      }
    });

test('a handle with no menu of its own on a picture that has one: a right click and ⇧ F10 are the picture’s, a hold says its name', async () => {
  for (const menu of [undefined, false, [], () => []] as const) {
    const draws = (): void => show(h(Frame, { title: 'Picture', menu: LINES }, h(Handle, { ...HANDLE, ...(menu === undefined ? {} : { menu }) })));
    draws();
    rightClick($('.pu-handle'));
    assert.deepEqual(menus(), ['Picture menu']);
    await away();
    draws();
    await byKeys($('.pu-handle'));
    assert.deepEqual(menus(), ['Picture menu']);
    await away();
    draws();
    await hold($('.pu-handle'));
    assert.deepEqual([menus(), names(), ticks], [[], 1, 1]);
    await away();
  }
});

test('a handle’s own menu is the handle’s, whether it is on or off, and its lines are made once an asking', async () => {
  for (const disabled of [false, 'Not now']) {
    let made = 0;
    const menu = () => ((made += 1), LINES);
    const draws = (): void => {
      made = 0;
      show(h(Frame, { title: 'Picture', menu: LINES }, h(Handle, { ...HANDLE, disabled, menu })));
    };
    draws();
    rightClick($('.pu-handle'));
    assert.deepEqual([menus(), made], [['Own menu'], 1], `a right click, off: ${disabled}`);
    await away();
    draws();
    await byKeys($('.pu-handle'));
    assert.deepEqual([menus(), made], [['Own menu'], 1], `⇧ F10, off: ${disabled}`);
    await away();
    draws();
    await hold($('.pu-handle'));
    assert.deepEqual([menus(), ticks, heard], [['Own menu'], 1, 0], `a hold, off: ${disabled}`);
    await away();
  }
});

test('a handle that is off and has no menu says nothing under a finger: what is round it answers', async () => {
  const off = h(Frame, { title: 'Own' }, h(Handle, { ...HANDLE, disabled: 'Not now' }));
  show(off);
  await hold($('.pu-handle'));
  assert.deepEqual([menus(), names(), ticks], [[], 0, 0]);
  await away();
  show(ROUND['in a row that has a menu']!.tree(off));
  await hold($('.pu-handle'));
  assert.deepEqual([menus(), names(), ticks], [['Row menu'], 0, 1]);
});

test('a finger held on a picture, or on what stands on it, shows no menu of the phone’s; on a control that is the phone’s', async () => {
  const says = (on: Element): boolean => {
    const event = new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', clientX: 20, clientY: 12 });
    act(() => void on.dispatchEvent(event));
    return event.defaultPrevented;
  };
  const strip = h(Transport, { time: 1, length: 2.4, fps: 24, playing: false, onTime: noop, onPlay: noop } as never);
  for (const [on, tree, kept] of [
    ...PARTS.filter(({ part }) => ['Frame', 'Handle', 'Card', 'Swatch', 'Keyframe'].includes(part)).map((one) => [one.on, one.draw({ menu: false }), ['Frame', 'Handle'].includes(one.part)] as const),
    ['.pu-handle', h(Handle, HANDLE), true] as const,
    ['.pu-transport__play', strip, true] as const,
    ['.pu-transport__time', strip, false] as const,
  ]) {
    show(tree);
    assert.equal(says($(on)), kept, on);
    await away();
  }
});

test('an icon with no menu in the head of a section that has one: a right click is the section’s, a hold says the icon’s name', async () => {
  const draws = (): void => show(h(Section, { title: 'Light', menu: LINES, actions: h(IconButton, { icon: Icon, label: 'Add' }), children: null }));
  draws();
  rightClick($('.pu-iconbutton'));
  assert.deepEqual(menus(), ['Light menu']);
  await away();
  draws();
  await hold($('.pu-iconbutton'));
  assert.deepEqual([menus(), names()], [[], 1]);
});

test('an icon laid on a picture that has a menu: its own menu alone or, with none, its name; and never a press on the picture', async () => {
  for (const own of [true, false]) {
    const told: string[] = [];
    const draws = (): void => show(h(Frame, { title: 'Picture', menu: LINES, onPicture: (_at, how) => void told.push(how) }, h(IconButton, { icon: Icon, label: 'Add', ...(own ? { menu: LINES } : {}) })));
    const one = [own ? 'Add' : 'Picture menu'];
    draws();
    rightClick($('.pu-iconbutton'));
    assert.deepEqual(menus(), one);
    await away();
    draws();
    await byKeys($('.pu-iconbutton'));
    assert.deepEqual(menus(), one);
    await away();
    draws();
    await hold($('.pu-iconbutton'));
    assert.deepEqual([menus(), names(), ticks, heard, told], [own ? one : [], own ? 0 : 1, 1, 0, []]);
    await away();
  }
});

test('a right click that opens the menu of what is round a picture is no press on the picture', async () => {
  const told: string[] = [];
  const at = { pointerType: 'mouse', pointerId: 1, y: 12 };
  show(h(ValueRow.Custom, { label: 'Row', onReset: noop, children: h(Frame, { title: 'Own', onPicture: (_at, how) => void told.push(how) }) }));
  // ⌃ and a click on a Mac: a press of the first button, then a right click, then the lift.
  await act(async () => pointer($('.pu-frame__picture'), 'pointerdown', 20, at));
  rightClick($('.pu-frame__picture'));
  await act(async () => pointer($('.pu-frame__picture'), 'pointerup', 20, at));
  assert.deepEqual([menus(), told], [['Row menu'], []]);
});

/** Words that are typed: what holds them, where the field stands, and whether that has a menu of its own. */
const WORDS: Record<string, { tree: ReactNode; field: string }> = {
  'a field on a picture with no menu': { field: '#words', tree: h(Frame, { title: 'Own' }, h('input', { id: 'words', defaultValue: 'some words' })) },
  'a field on a picture that has one': { field: '#words', tree: h(Frame, { title: 'Own', menu: LINES }, h('textarea', { id: 'words', defaultValue: 'some words' })) },
  'a field in a list’s item': { field: '#words', tree: h(ListItem.List, { label: 'List', order: ['a'], children: h(ListItem, { key: 'a', id: 'a', label: 'Own', children: h('input', { id: 'words', defaultValue: 'some words' }) }) }) },
  'a field in the head of a section': { field: '#words', tree: h(Section, { title: 'Own', menu: LINES, actions: h('input', { id: 'words', defaultValue: 'some words' }), children: null }) },
  'a field in a panel': { field: '#words', tree: h(Panel, { id: 'own', title: 'Own', menu: LINES, children: h('input', { id: 'words', defaultValue: 'some words' }) }) },
  'the find field of the easings': { field: '.pu-easelibrary__find', tree: h(EaseLibrary, { onPick: noop }) },
  'a field in a row with no menu': { field: '#words', tree: h(ValueRow.Custom, { label: 'Own', onReset: noop, menu: false, children: h('input', { id: 'words', defaultValue: 'some words' }) }) },
  'a number that is typed in': { field: '#part input', tree: h(Value, NUMBER) },
  'a number that is typed in, its row with no menu': { field: '#part input', tree: h(ValueRow, { ...NUMBER, menu: false }) },
  'a layer’s name': { field: '#part input', tree: h(LayerRow, { node: NODES[0], kind: KINDS.t, depth: 0, level: 1, setSize: 1, posInSet: 1, renaming: true } as never) },
  'the name of the work in the bar': { field: '.pu-topbar__field', tree: h(TopBar, { title: 'Own', menu: LINES, onRename: noop } as never) },
};
test('a number at rest in a row with no menu is the value: a right click on it opens the menu of what is round the row', async () => {
  const at = { pointerType: 'touch', pointerId: 1, y: 12 };
  for (const inner of [h(ValueRow, { ...NUMBER, menu: false }), h(ValueRow.Custom, { label: 'Turn', menu: false, children: h(Angle, NUMBER) })])
    for (const pressed of [false, true]) {
      show(ROUND['in a row that has a menu']!.tree(h('div', { id: 'part' }, inner)));
      const input = $('#part input') as HTMLInputElement;
      // The right button's own press puts the keyboard in the field: it was at rest as the press began.
      if (pressed) await act(async () => pointer(input, 'pointerdown', 20, { ...at, pointerType: 'mouse', button: 2 }));
      if (pressed) act(() => input.focus());
      rightClick(input);
      assert.deepEqual(menus(), ['Row menu'], `pressed ${pressed}`);
      await away();
    }
});
for (const [words, { tree, field }] of Object.entries(WORDS))
  test(`words that are typed or chosen, in ${words}: the browser’s own menu, in a row that has one too`, async () => {
    for (const round of ['alone', 'in a row that has a menu', 'on the ground of a provider'] as const)
      for (const chosen of [false, true]) {
        show(ROUND[round]!.tree(h('div', { id: 'part' }, tree)));
        if (field === '.pu-topbar__field') await act(async () => $('.pu-topbar__title').click());
        const at = $(field) as HTMLInputElement;
        assert.ok(at, `${words}, ${round}: the field is there`);
        act(() => at.focus());
        at.setSelectionRange(chosen ? 0 : at.value.length, at.value.length);
        const event = rightClick(at);
        const says = `${words}, ${round}, ${chosen ? 'chosen' : 'typed'}`;
        // A provider has a menu for text: its own lines to cut, copy and paste.
        if (round === 'on the ground of a provider') assert.deepEqual([menus().length, menus()[0]?.startsWith('Text'), event.defaultPrevented], [1, true, true], `${says}: a right click opens ${menus()}`);
        else assert.deepEqual([menus(), event.defaultPrevented], [[], false], `${says}: a right click`);
        await away();
        show(ROUND[round]!.tree(h('div', { id: 'part' }, tree)));
        if (field === '.pu-topbar__field') await act(async () => $('.pu-topbar__title').click());
        act(() => $(field).focus());
        await hold($(field));
        assert.deepEqual([menus(), names(), ticks], [[], 0, 0], `${says}: what a finger holds is the system’s`);
        await away();
      }
  });

test('the clock of a transport that stands alone is a field, and its icons keep the browser’s menu away', async () => {
  show(h(Transport, { time: 1, length: 2.4, fps: 24, playing: false, onTime: noop, onPlay: noop } as never));
  assert.equal(rightClick($('.pu-transport__time')).defaultPrevented, false);
  await away();
  show(ROUND['in a row that has a menu']!.tree(h(Transport, { time: 1, length: 2.4, fps: 24, playing: false, onTime: noop, onPlay: noop } as never)));
  rightClick($('.pu-transport__play'));
  assert.deepEqual(menus(), ['Row menu']);
});

test('the rail and the edge of a docked panel: with no provider they have no menu, and a panel’s with no lines is as none', async () => {
  const group = (menu: object): ReactNode =>
    h(PanelGroup, {
      storageKey: undefined,
      children: [h(Panel, { key: 'p', id: 'own', title: 'Own', dock: { side: 'start', min: 100, max: 300, rest: 200, folded: true }, children: null, ...menu } as never), h(PanelGroup.Fill, { key: 'f', children: null })],
    } as never);
  for (const kind of ['left out', 'false', 'no lines'] as const)
    for (const on of ['.pu-dock__rail', '.pu-dock__edge']) {
      show(group(NONE[kind]));
      assert.deepEqual([rightClick($(on)).defaultPrevented, menus()], [true, []], `${on}, ${kind}: alone`);
      await away();
      show(ROUND['in a row that has a menu']!.tree(group(NONE[kind])));
      rightClick($(on));
      assert.deepEqual(menus(), ['Row menu'], `${on}, ${kind}: in a row`);
      await away();
      // Inside a provider they fold and open, whether the panel says nothing of a menu or says it has none.
      show(ROUND['on the ground of a provider']!.tree(group(NONE[kind])));
      rightClick($(on));
      assert.deepEqual([menus(), dom.document.querySelectorAll('[role="menuitem"]').length], [['Own menu'], 2], `${on}, ${kind}: in a provider`);
      await away();
    }
});

test('a bar with nothing in its menu has its mark and nothing to press, until something it sheds is in it', async () => {
  const mark = h('b', { id: 'mark' });
  const bar = (more: object): ReactNode => h(TopBar, { title: 'Own', logo: mark, menu: [], ...more } as never);
  for (const [says, more] of Object.entries({ 'on a desk': {}, 'on a phone': { form: 'phone' } })) {
    show(bar(more));
    assert.deepEqual([dom.document.querySelectorAll('[aria-haspopup="menu"]').length, dom.document.querySelectorAll('#mark').length], [0, says === 'on a desk' ? 1 : 0], says);
    await away();
    // An action that has left the bar is a line of its menu.
    const actions = [{ id: 'share', node: h('i'), menuLine: LINES[0] }];
    show(bar({ ...more, actions, shed: { actions: 5000 } }));
    const press = dom.document.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]');
    assert.equal(press.length, says === 'on a phone' ? 1 : 0, `${says}, with an action`);
    for (const one of press) {
      await act(async () => one.click());
      assert.deepEqual(menus().map((name) => name !== 'an empty box'), [true], says);
    }
    await away();
  }
});

test('a registry’s menu with no lines is no menu: what is round its thing answers, and with nothing there nothing does', async () => {
  const run = { here: { label: 'Of the thing', run: noop } };
  const registry = (menus: Record<string, string[]>) => defineMenus({ commands: run, menus: { thing: [], place: [], app: [], ...menus }, surfaces: [{ match: '#place', menu: 'place' }], window: 'app' } as never);
  const tree = (menus: Record<string, string[]>): ReactNode =>
    h(ContextMenuProvider, { registry: registry(menus), label: 'App', children: h('div', { id: 'place', 'aria-label': 'Place' }, h('div', { 'data-menu': 'thing', 'data-menu-name': 'Boat' }, h('p', { id: 'ground', tabIndex: -1 }))) });
  for (const [menusOf, opens] of [
    [{ place: ['here'], app: ['here'] }, 1],
    [{ app: ['here'] }, 1],
    [{ place: ['-', '-'] }, 0],
    [{}, 0],
  ] as [Record<string, string[]>, number][]) {
    const says = JSON.stringify(menusOf);
    const one = opens ? [menusOf.place ? 'Place menu' : 'App menu'] : [];
    show(tree(menusOf));
    const event = rightClick($('#ground'));
    assert.deepEqual([menus(), event.defaultPrevented], [one, opens === 1], `${says}: a right click`);
    await away();
    show(tree(menusOf));
    assert.deepEqual([await byKeys($('#ground')), menus()], [opens === 1, one], `${says}: ⇧ F10`);
    await away();
    show(tree(menusOf));
    await hold($('#ground'));
    assert.deepEqual([menus(), ticks, heard], [one, opens, 1 - opens], `${says}: a hold`);
    await away();
  }
});

test('every part that takes a menu is held to it here', () => {
  const dir = new URL('./', import.meta.url);
  // `menu?: … | false` or `menu?(…)` among its props; a bar's is required. What a talk hands down to its turns is the talk's,
  // and what the presses on a picture ask of its parts is no prop.
  const takes = readdirSync(dir).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.includes('.test') && /^\s+menu(\?\(|\?: (false|readonly MenuEntry)|: readonly MenuEntry\[\];$)/m.test(readFileSync(new URL(file, dir), 'utf8')));
  assert.deepEqual(
    takes.filter((file) => !ALWAYS.includes(file)).sort(),
    [...new Set(PARTS.map(({ file }) => file)), 'panel-group.ts', 'focus-point.ts', 'talk-turns.ts', 'canvas-press.ts'].sort(),
  );
});
