// Every part that answers a hold, standing in a row that has a menu of its own (ValueRow.Custom): one hold opens one
// menu, and it is the part's; so does a right click, and ⇧ F10 or the Menu key. The last test reads the sources, so that
// a part written later is walked too.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, rightClick } from './render.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, createElement as h, type ReactNode } from 'react';
import { BezierPad } from './bezier-pad.ts';
import { Card } from './card.ts';
import { Chips } from './chips.ts';
import { ColourValue } from './colour-value.ts';
import { CurveEditor } from './curve-editor.ts';
import { Dial } from './dial.ts';
import { EaseLibrary } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { IconButton } from './icon-button.ts';
import { Inspector } from './inspector.ts';
import { Keyframe } from './keyframe.ts';
import { Layers } from './layer-tree.ts';
import { LayersRail } from './layers-rail.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Panel } from './panel.ts';
import { PictureField } from './picture-field.ts';
import { RestOptions } from './rest-options.ts';
import { Section } from './section.ts';
import { Stops } from './stops.ts';
import { Swatch } from './swatch.ts';
import { Tabs } from './tabs.ts';
import { Timeline } from './timeline.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';
import { Value } from './value.ts';

useTestClock();
// One run of the timers for the whole file: what one test left to run (a guard on a finger's lift) has run by the next.
before(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  cleanup();
  act(() => mock.timers.tick(5000));
});
after(() => mock.timers.reset());

const noop = (): void => {};
const Icon = (): ReactNode => h('svg');
const LINES = [{ id: 'own', label: 'A line of its own', onSelect: noop }];
const KINDS = { t: { name: 'Text', icon: Icon, hue: 1 as const } };
const NODES = [{ id: 'a', kind: 't', name: 'Own' }];
const TRACK = { id: 'o', name: 'Own', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' as const }, { id: 'b', t: 1, v: 50, ease: 'linear' as const }] };
const LIGHT = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'sequence' as const, sequence: [[0, '#000000'], [1, '#ffffff']] as [number, string][], lights: [{ id: 'a', x: 0.3, y: 0.5, rx: 0.2, ry: 0.2, angle: 0, strength: 0.8 }] };
/** What a part told the application, whose menu it is (a dial's). */
let asked = 0;

type Stage = {
  part: string;
  /** The source that answers the hold. */
  file: string;
  tree: () => ReactNode;
  /** What is held, and pressed with the right button. */
  on: string;
  /** What has the keyboard, when it is something else; null: its menu is not asked for by a key there. */
  keys?: string | null;
  /** What a hold opens. `own` (the default): one menu, the part's. `row`: the part has none in a row, and the row's is
   *  the one. `asks`: the application is asked, once, and no menu is drawn here. `name`: its name is shown, and no menu. */
  opens?: 'own' | 'row' | 'asks' | 'name';
  /** What a right click opens, where a hold shows a name. */
  right?: 'row' | 'none';
};
const STAGES: Stage[] = [
  { part: 'BezierPad', file: 'bezier-pad.ts', on: '.pu-bezierpad__handle', tree: () => h(BezierPad, { ease: 'out', onCommit: noop }) },
  { part: 'Card', file: 'card.ts', on: '.pu-card__press', tree: () => h(Card, { name: 'Own', picture: () => null, onOpen: noop, onRename: noop }) },
  { part: 'Chips', file: 'chips.ts', on: '.pu-chips button', keys: null, opens: 'row', tree: () => h(Chips, { label: 'Own', multiple: true, value: ['x'], options: [{ value: 'x', label: 'X' }], onCommit: noop }) },
  { part: 'ColourValue, bare', file: 'colour-value.ts', on: '.pu-colourvalue__field', tree: () => h(ColourValue, { bare: true, label: 'Own', value: { value: '#d2467a' }, onCommit: noop }) },
  { part: 'ColourValue, with a row of its own', file: 'colour-value.ts', on: '.pu-colourvalue__field', tree: () => h(ColourValue, { label: 'Own', value: { value: '#d2467a' }, onCommit: noop }) },
  { part: 'CurveEditor', file: 'curve-editor.ts', on: '.pu-curves__svg', keys: '.pu-curves [data-pu-key]', tree: () => h(CurveEditor, { tracks: [TRACK], length: 2.4, fps: 24, defaultSelected: ['b'], onCommit: noop }) },
  { part: 'Dial', file: 'dial.ts', on: '.pu-dial__name', keys: null, opens: 'asks', tree: () => h(Dial, { label: 'Own', value: 0.5, min: 0, max: 1, step: 0.01, resetValue: 0, onCommit: noop, onMenu: () => void (asked += 1) }) },
  { part: 'EaseLibrary', file: 'ease-library.ts', on: '[role="option"]', keys: null, tree: () => h(EaseLibrary, { onPick: noop }) },
  { part: 'EaseRow', file: 'ease-row.ts', on: '.pu-easerow__glyph', tree: () => h(EaseRow, { label: 'Own', ease: 'out', onCommit: noop }) },
  { part: 'FontPicker', file: 'font-picker.ts', on: '.pu-select__field', tree: () => h(FontPicker, { label: 'Own', families: [{ family: 'A face' }], value: 'A face', onCommit: noop }) },
  { part: 'Frame', file: 'frame.ts', on: '.pu-frame__picture', keys: null, tree: () => h(Frame, { title: 'Own', menu: LINES }) },
  { part: 'Handle', file: 'handle.ts', on: '.pu-handle', tree: () => h(Frame, { title: 'Picture' }, h(Handle, { kind: 'point', label: 'Own', x: 0.5, y: 0.5, onInput: noop, onCommit: noop, menu: LINES })) },
  { part: 'IconButton', file: 'icon-button.ts', on: '.pu-iconbutton', tree: () => h(IconButton, { icon: Icon, label: 'Own', menu: LINES }) },
  { part: 'IconButton with no menu', file: 'icon-button.ts', on: '.pu-iconbutton', keys: null, opens: 'name', right: 'row', tree: () => h(IconButton, { icon: Icon, label: 'Own' }) },
  { part: 'Inspector, its subject', file: 'inspector.ts', on: '.pu-inspector__word', keys: '.pu-inspector__subject button', tree: () => h(Inspector, { subject: { kind: 'one', name: 'Own' }, menu: LINES, tabs: [{ id: 'a', label: 'A' }], tab: 'a', onTab: noop, children: null } as never) },
  { part: 'Keyframe', file: 'keyframe.ts', on: '.pu-keyframe', tree: () => h(Keyframe, { state: 'none', label: 'Own', onToggle: noop }) },
  { part: 'Layers', file: 'layer-row.ts', on: '[role="treeitem"]', tree: () => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onRename: noop } as never) },
  { part: 'LayersRail', file: 'layers-rail.ts', on: '.pu-layersrail__tile', tree: () => h(LayersRail, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onOpen: noop, onHide: noop } as never) },
  { part: 'LibraryBrowser', file: 'library-browser.ts', on: '[data-item]', tree: () => h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind: noop, items: [{ id: 'i', kind: 'k', name: 'Own' }], renderPicture: () => null, onAdd: noop } as never) },
  { part: 'Lights, their ground', file: 'lights.ts', on: '.pu-lights__ground', keys: null, tree: () => h(Lights, { value: LIGHT, onInput: noop, onCommit: noop } as never) },
  { part: 'Lights, one in their list', file: 'lights.ts', on: '.pu-lights__name', keys: null, tree: () => h(Lights, { value: LIGHT, onInput: noop, onCommit: noop } as never) },
  { part: 'ListItem', file: 'list-item.ts', on: '.pu-listitem__row', tree: () => h(ListItem.List, { label: 'List', order: ['a'], onMove: noop, children: h(ListItem, { key: 'a', id: 'a', label: 'Own', onRemove: noop }) }) },
  { part: 'Panel', file: 'panel.ts', on: '#ground', keys: '#own', tree: () => h(Panel, { id: 'own', title: 'Own', menu: LINES, children: h('div', { id: 'ground' }) }) },
  { part: 'PictureField', file: 'picture-field.ts', on: '.pu-picturefield__press', tree: () => h(PictureField, { label: 'Own', value: { name: 'boat.png' }, onChoose: noop, onRemove: noop }) },
  { part: 'RestOptions', file: 'rest-options.ts', on: '[data-option]', tree: () => h(RestOptions, { label: 'Options', options: [{ id: 'one', name: 'Own', why: 'Softer', picture: null }], onKeep: noop }) },
  { part: 'Section', file: 'section.ts', on: '.pu-section__toggle', tree: () => h(Section, { title: 'Own', menu: LINES, children: null }) },
  { part: 'Stops', file: 'stops.ts', on: '.pu-stops__stop', tree: () => h(Stops, { label: 'Own', value: [[0, '#000000'], [1, '#ffffff']], onCommit: noop }) },
  { part: 'Swatch', file: 'swatch.ts', on: '.pu-swatch', tree: () => h(Swatch, { value: '#3cb4c8', label: 'Own', onPress: noop, menu: LINES }) },
  { part: 'Tabs', file: 'tabs.ts', on: '[role="tab"]', keys: null, opens: 'name', right: 'row', tree: () => h(Tabs, { label: 'Own', tabs: [{ id: 'a', label: 'A', icon: Icon }], value: 'a', onValue: noop } as never) },
  { part: 'Timeline', file: 'timeline.ts', on: '[data-pu-key="b"]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', ...TRACK }], defaultSelected: ['b'], onKeysCommit: noop } as never) },
  { part: 'Value', file: 'value.ts', on: '.pu-value', keys: '.pu-value [role="slider"]', tree: () => h(Value, { label: 'Own', look: 'track', min: 0, max: 1, step: 0.01, resetValue: 0, value: 0.5, onCommit: noop }) },
  { part: 'ValueRange', file: 'value-range.ts', on: '.pu-range', keys: '.pu-range__end', opens: 'row', tree: () => h(ValueRange, { label: 'Own', min: 0, max: 1, step: 0.01, resetValue: [0, 1], value: [0.2, 0.5], onCommit: noop }) },
  { part: 'ValueRow', file: 'value-row.ts', on: '.pu-value-row .pu-value-row .pu-value-row__name', keys: '.pu-value-row .pu-value-row [role="slider"]', tree: () => h(ValueRow, { label: 'Own', look: 'track', min: 0, max: 1, step: 0.01, resetValue: 0, value: 0.5, onCommit: noop }) },
];

const menus = (): (string | null)[] => [...dom.document.querySelectorAll('[role="menu"]')].map((menu) => menu.getAttribute('aria-label') ?? menu.closest('[aria-label]')?.getAttribute('aria-label') ?? null);
let pointers = 300;

async function hold(on: Element): Promise<void> {
  const at = { pointerType: 'touch', pointerId: (pointers += 1), y: 12 };
  await act(async () => pointer(on, 'pointerdown', 20, at));
  await act(async () => mock.timers.tick(460));
  await act(async () => pointer(on, 'pointerup', 20, at));
}

const show = (stage: Stage, density: 'compact' | 'touch'): Element => {
  asked = 0;
  mount(h('div', { 'data-density': density }, h(ValueRow.Custom, { label: 'Row', onReset: noop, onKey: noop, children: stage.tree() })));
  const on = dom.document.querySelector(stage.on);
  assert.ok(on, `${stage.part}: what is held is there`);
  return on;
};

/** One menu, and whose: the row's is called by the row's name. */
function one(stage: Stage, how: string): void {
  const opens = stage.opens ?? 'own';
  const open = menus();
  if (opens === 'asks' || opens === 'name') return assert.deepEqual([open, asked], [[], opens === 'asks' ? 1 : 0], `${stage.part}: ${how}`);
  assert.equal(open.length, 1, `${stage.part}: ${how} opens one menu, not ${JSON.stringify(open)}`);
  assert.equal(open[0] === 'Row menu', opens === 'row', `${stage.part}: ${how} opens ${open[0]}`);
}

for (const density of ['compact', 'touch'] as const)
  for (const stage of STAGES)
    test(`${stage.part} in a row, ${density === 'touch' ? 'under a finger' : 'on a desk with a screen that is touched'}: a hold has one answer`, async () => {
      await hold(show(stage, density));
      one(stage, 'a hold');
    });

for (const stage of STAGES)
  test(`${stage.part} in a row: a right click and ⇧ F10 have one answer`, async () => {
    const event = rightClick(show(stage, 'compact'));
    assert.ok(event.defaultPrevented, 'never the browser’s own');
    if (stage.right) assert.deepEqual(menus(), ['Row menu']);
    else one(stage, 'a right click');
    if (stage.keys === null) return;
    cleanup();
    show(stage, 'compact');
    const focused = dom.document.querySelector<HTMLElement>(stage.keys ?? stage.on)!;
    act(() => focused.focus());
    await act(async () => key(focused, 'keydown', 'F10', { shiftKey: true }));
    one(stage, '⇧ F10');
  });

test('every source that answers a hold is on a stage here', () => {
  const dir = new URL('./', import.meta.url);
  const answers = readdirSync(dir).filter((file) => file.endsWith('.ts') && !file.includes('.test') && /\b(useOwnMenu|useLongPress)\(/.test(readFileSync(new URL(file, dir), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '')));
  assert.deepEqual(
    answers.filter((file) => file !== 'part-menu.ts' && file !== 'use-long-press.ts').sort(),
    [...new Set(STAGES.map((stage) => stage.file))].sort(),
  );
});
