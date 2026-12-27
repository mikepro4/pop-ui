// Every part that answers a hold, standing in a row that has a menu of its own (ValueRow.Custom): one hold opens one
// menu, and it is the part's; so does a right click, and ⇧ F10 or the Menu key. Where a part has nothing to answer a
// hold with (beside its tabs, on a picture with no menu), the hold is the row's. A finger then rests on every kind of
// place of every part, for what no stage names. The last test reads the sources, so that a part written later is
// walked too.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, rightClick, sizeAll } from './render.test-helper.ts';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, createElement as h, useEffect, type ReactNode } from 'react';
import { Angle } from './angle.ts';
import { AnswererChip } from './answerer-chip.ts';
import { BezierPad } from './bezier-pad.ts';
import { CanvasRulers } from './canvas-rulers-alone.ts';
import { CanvasView } from './canvas-view.ts';
import { Card } from './card.ts';
import { Chips } from './chips.ts';
import { ColourPicker } from './colour-picker.ts';
import { ColourValue } from './colour-value.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Chat } from './chat.ts';
import { ChatList } from './chat-list.ts';
import { Composer } from './composer.ts';
import { CommandPalette } from './command-palette.ts';
import { CurveEditor } from './curve-editor.ts';
import { CurvesView } from './curves-view.ts';
import { Dial } from './dial.ts';
import { EaseLibrary } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { FontPicker } from './font-picker.ts';
import { Focus } from './focus-point.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { createBoxHitTest } from './hit-test.ts';
import { IconButton } from './icon-button.ts';
import { Inspector } from './inspector.ts';
import { JobRows } from './job-rows.ts';
import { defineKeys } from './key-table.ts';
import { Keyframe } from './keyframe.ts';
import { KeysSheet } from './keys-sheet.ts';
import { Layers } from './layer-tree.ts';
import { LayersRail } from './layers-rail.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Markers } from './markers.ts';
import { typedFieldAt } from './menu-host.ts';
import { Minimap } from './minimap.ts';
import { Palette } from './palette.ts';
import { Panel } from './panel.ts';
import { PictureField } from './picture-field.ts';
import { ReadinessBadge } from './readiness-badge.ts';
import { ReadinessList } from './readiness-list.ts';
import { createReadiness } from './readiness-store.ts';
import { RestOptions } from './rest-options.ts';
import { ScenesView } from './scenes-view.ts';
import { Section } from './section.ts';
import { SideNav } from './side-nav.ts';
import { SpringPad } from './spring-pad.ts';
import { StaggerPad } from './stagger-pad.ts';
import { StepsCard } from './steps-card.ts';
import { SelectionBox } from './selection-box.ts';
import { Stops } from './stops.ts';
import { Suggestions } from './suggestions.ts';
import { Swatch } from './swatch.ts';
import { TabBar } from './tab-bar.ts';
import { Tabs } from './tabs.ts';
import { Talk } from './talk.ts';
import type { Turn } from './talk-model.ts';
import { Timeline } from './timeline.ts';
import { Toaster, useToast } from './toast.ts';
import { ToolRail } from './tool-rail.ts';
import { TransitionLane } from './transition-lane.ts';
import { TurnHandle } from './turn-handle.ts';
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
/** What the application was told to do: never by a hold that something has answered, nor by its lift. */
let done = 0;
const acts = (): void => void (done += 1);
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
  /** What a hold opens. `own` (the default): one menu, the part's. `row`: the part has none there, and the row's is the
   *  one. `asks`: the application is asked, once, and no menu is drawn here. `name`: its name is shown, and no menu.
   *  `none`: nothing: it stands over the page, not in the row, or it is a field's words, the system's to select. */
  opens?: 'own' | 'row' | 'asks' | 'name' | 'none';
  /** The name of the menu it opens, where the part has more than one. */
  whose?: string;
  /** What a right click opens, where that is not what a hold does (which says a name, or is the system's). `none`: nothing,
   *  and never the browser's: it stands over the page. */
  right?: 'own' | 'row' | 'none';
  /** Drawn so at a desk alone: under a finger the part has another form. */
  desk?: boolean;
  /** What is held has more words than room. */
  cut?: boolean;
};
const NUMBER = { label: 'Own', value: 34, min: 0, max: 90, step: 1, resetValue: 12, onInput: acts, onCommit: acts };
const HANDLE = { kind: 'point', label: 'Own', x: 0.35, y: 0.62, onInput: acts, onCommit: acts } as const;
const DIAL_OFF = (): ReactNode => h(Dial, { ...NUMBER, disabled: true, onMenu: () => void (asked += 1) });
const EASINGS = (): ReactNode => h(EaseLibrary, { onPick: acts });
const CURVES = { tracks: [TRACK], length: 2.4, fps: 24, defaultSelected: ['b'], onInput: acts, onCommit: acts };
const EDITOR = (): ReactNode => h(CurveEditor, { ...CURVES, library: false });
const EDITOR_AND_EASINGS = (): ReactNode => h(CurveEditor, CURVES);
const LIGHTS = (): ReactNode => h(Lights, { value: LIGHT, onInput: acts, onCommit: acts } as never);
const NAMED_HANDLE = (): ReactNode => h(Frame, { title: 'Picture' }, h(Handle, HANDLE));
const JOB = { id: 'j', title: 'Own', state: 'making' } as const;
const OPTIONS = ['One', 'Two'].map((name) => ({ id: name, name, why: '', picture: null }));
const ANSWER: Turn = { kind: 'answer', id: 'a', by: 'Ada', state: 'done', text: 'It is slower now.', undoable: true, changes: [{ id: 'c', label: 'Slower title', where: 'Scene 1' }] };
const talk = (...turns: Turn[]): ReactNode => h(Talk, { turns, onUndo: acts, onGoTo: acts, onReply: acts, onBackTo: acts, onStop: acts, onJobStop: acts, onKeep: acts });
const ANSWERED = (): ReactNode => talk(ANSWER);
const READINESS = (): ReactNode => {
  const store = createReadiness();
  for (const [id, state] of [['a', 'failed'], ['b', 'failed'], ['c', 'loading']] as const) store.set({ id, name: `${id}.jpg`, kind: 'k', state, ...(state === 'failed' && { reason: 'Not found' }) });
  return h('div', null, h(ReadinessBadge, { store, onOpen: acts }), h(ReadinessList, { store, kinds: { k: { name: 'Picture', plural: 'Pictures' } }, open: true, onClose: noop, onRetry: acts, onReplace: acts }));
};
const NEXT = (): ReactNode => h(Suggestions, { items: [{ id: 'a', text: 'Own' }], onPick: acts, onDraft: acts, onDismiss: acts });
const TIMELINE = (): ReactNode => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }], defaultSelected: ['b'], onKeysCommit: acts } as never, h(Timeline.Transport), h(Timeline.Ruler), h(Timeline.Playhead));
const STOPS = (): ReactNode => h(Stops, { label: 'Own', value: [[0, '#000000'], [1, '#ffffff']], onInput: acts, onCommit: acts });
const CHOSEN = { hit: createBoxHitTest([{ id: 'a', box: { x: 10, y: 10, w: 50, h: 50 } }]), selected: ['a'], onSelect: acts, onInput: acts, onCommit: acts };
const PICTURE = (): ReactNode => h(CanvasView, { frame: { width: 100, height: 100 }, label: 'Own' }, h(CanvasView.Zoom), h(SelectionBox, { ...CHOSEN, turn: true }));
/** Laid out, so that a finger at 20 px is on its guide. */
after(sizeAll('pu-canvas-rulers', 300, 100));
const TOLD = (): ReactNode => h(CanvasRulers, { frame: { width: 100, height: 100 }, place: { scale: 0.4, x: 0, y: 0 }, guides: [{ id: 'a', axis: 'x', at: 50 }], onGuidesCommit: acts });
const GUIDED = (): ReactNode => h(CanvasView, { frame: { width: 100, height: 100 }, label: 'Own', rulers: true, guides: [{ id: 'a', axis: 'x', at: 50 }], onGuidesCommit: acts });
function Says(): ReactNode {
  const { show } = useToast();
  useEffect(() => void show('Own'), [show]);
  return null;
}
const TOAST = (): ReactNode => h(Toaster, null, h(Says));
const SPRING = (): ReactNode => h(SpringPad, { ease: 'spring(0.6, 0.3)', span: 0.3, onCommit: acts });
const STAGGER = { value: { gap: 0.04, order: 'forward', pace: 'linear' }, count: 5, onCommit: acts } as const;
const BARS = (): ReactNode => h(StaggerPad, STAGGER);
const PLACE = { id: 'a', label: 'Own', icon: Icon };
const TOOL = { ...PLACE, hint: 'What it does' };
const COLOURS = { label: 'Own', value: [{ id: 'a', name: 'Sky', value: '#3cb4c8', group: 'Own' }], onCommit: acts };
const TABLE = defineKeys({ places: ['Everywhere'], everywhere: 'Everywhere', groups: ['Edit'], rows: [{ keys: '⌘ D', does: 'Duplicate', group: 'Edit', where: 'Everywhere' }] });
const KEYS = (): ReactNode => h(KeysSheet, { open: true, onOpenChange: noop, table: TABLE, showOnTouch: true });
const MARKS = { markers: [{ id: 'm', t: 0.8, name: 'Lands' }, { id: 'l', t: 1.5, name: 'Falls', long: 0.5 }], workArea: { from: 0.5, to: 2 } };
const MOMENTS = (): ReactNode =>
  h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }], onKeysCommit: acts } as never, h(Timeline.Ruler), h(Markers, { ...MARKS, onMarkersCommit: acts, onWorkAreaCommit: acts }));
const THINGS = [{ id: 'things', title: 'Things', find: () => [{ id: 'a', label: 'Own', run: acts }] }];
const FOUND = (): ReactNode => h(CommandPalette, { open: true, onOpenChange: acts, sources: THINGS });
const FILM = { scenes: ['a', 'b', 'c'].map((id) => ({ id, name: `Scene ${id}`, seconds: 2 })), open: 'b', onOpen: acts, acts: [{ id: 'one', name: 'One', first: 'a', last: 'b' }] };
const SCENES = (): ReactNode => h(ScenesView, FILM, h(Minimap));
const JOINS = { joins: [{ scene: 'a', kind: 'k', frames: 12, ease: 'in-out' }], kinds: [{ id: 'k', name: 'Own' }], selected: 'a' } as const;
const TRANSITIONS = (): ReactNode => h(ScenesView, FILM, h(TransitionLane, { ...JOINS, onJoinsCommit: acts, onCutCommit: acts }));
const TRANSITIONS_SHOWN = (): ReactNode => h(ScenesView, FILM, h(TransitionLane, JOINS));
const CURVES_IN_TIME = (): ReactNode => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }] } as never, h(Timeline.Transport), h(Timeline.Ruler), h(Timeline.Playhead), h(CurvesView, { tracks: [TRACK], defaultSelected: ['b'], library: false, onCommit: acts }));
const SCENES_IN_TIME = (): ReactNode => h(Timeline, { length: 2, fps: 24, time: 1, onTime: acts, rows: [] } as never, h(Timeline.Transport), h(Timeline.Ruler), h(Timeline.Playhead), h(ScenesView, { ...FILM, onOrderCommit: acts, onLengthCommit: acts }, h(Minimap)));
const STAGES: Stage[] = [
  { part: 'BezierPad', file: 'bezier-pad.ts', on: '.pu-bezierpad__handle', tree: () => h(BezierPad, { ease: 'out', onInput: acts, onCommit: acts }) },
  { part: 'CanvasView', file: 'canvas-view.ts', on: '.pu-canvas', opens: 'row', tree: PICTURE },
  // The picture hears every press, by where its guides are drawn: canvas-guides.test.ts lays one out.
  { part: 'CanvasView, a guide', file: 'canvas-rulers.ts', on: '[data-guide]', keys: null, opens: 'row', tree: GUIDED },
  // The right click comes where the rulers meet: it is let by to the row.
  { part: 'CanvasRulers, a guide', file: 'canvas-rulers-alone.ts', on: '[data-guide]', right: 'row', tree: TOLD },
  { part: 'Card', file: 'card.ts', on: '.pu-card__press', tree: () => h(Card, { name: 'Own', picture: () => null, onOpen: acts, onRename: acts }) },
  { part: 'Chips', file: 'chips.ts', on: '.pu-chips button', keys: null, opens: 'row', tree: () => h(Chips, { label: 'Own', multiple: true, value: ['x'], options: [{ value: 'x', label: 'X' }], onCommit: acts }) },
  { part: 'ColourValue, bare', file: 'colour-value.ts', on: '.pu-colourvalue__field', tree: () => h(ColourValue, { bare: true, label: 'Own', value: { value: '#d2467a' }, onCommit: acts }) },
  { part: 'ColourValue, with a row of its own', file: 'colour-value.ts', on: '.pu-colourvalue__field', tree: () => h(ColourValue, { label: 'Own', value: { value: '#d2467a' }, onCommit: acts }) },
  { part: 'CommandPalette', file: 'command-palette.ts', on: '.pu-command__row', keys: '.pu-command__field', tree: FOUND },
  { part: 'CurveEditor', file: 'curve-editor.ts', on: '.pu-curves__svg', keys: '.pu-curves [data-pu-key]', tree: EDITOR },
  { part: 'CurveEditor, a number of it', file: 'curve-editor.ts', on: '.pu-curves .pu-value', keys: '.pu-curves .pu-value [role="spinbutton"]', desk: true, tree: EDITOR },
  { part: 'CurveEditor, an easing of its library', file: 'curve-editor.ts', on: '.pu-curves [data-pu-item]', keys: null, desk: true, tree: EDITOR_AND_EASINGS },
  { part: 'CurvesView', file: 'curve-editor.ts', on: '.pu-curves__svg', keys: '.pu-curves [data-pu-key]', desk: true, tree: CURVES_IN_TIME },
  { part: 'Dial', file: 'dial.ts', on: '.pu-dial__name', keys: null, opens: 'asks', tree: () => h(Dial, { ...NUMBER, onMenu: () => void (asked += 1) }) },
  { part: 'Dial that is off, its name', file: 'dial.ts', on: '.pu-dial__name', keys: null, opens: 'row', tree: DIAL_OFF },
  { part: 'Dial that is off, its figure', file: 'dial.ts', on: '.pu-dial__figure', keys: null, opens: 'row', tree: DIAL_OFF },
  { part: 'EaseLibrary', file: 'ease-library.ts', on: '[role="option"]', keys: null, tree: EASINGS },
  { part: 'EaseLibrary, a group’s title', file: 'ease-library.ts', on: '.pu-easelibrary__title', keys: null, opens: 'row', tree: EASINGS },
  { part: 'EaseRow', file: 'ease-row.ts', on: '.pu-easerow__glyph', tree: () => h(EaseRow, { label: 'Own', ease: 'out', onInput: acts, onCommit: acts }) },
  { part: 'FontPicker', file: 'font-picker.ts', on: '.pu-select__field', tree: () => h(FontPicker, { label: 'Own', families: [{ family: 'A face' }], value: 'A face', onCommit: acts }) },
  { part: 'Frame', file: 'frame.ts', on: '.pu-frame__picture', keys: null, tree: () => h(Frame, { title: 'Own', menu: LINES }) },
  { part: 'Frame with no menu', file: 'frame.ts', on: '.pu-frame__picture', keys: null, opens: 'row', tree: () => h(Frame, { title: 'Own' }) },
  { part: 'Frame with no menu, beside its handle', file: 'frame.ts', on: '.pu-frame__picture', keys: null, opens: 'row', tree: NAMED_HANDLE },
  { part: 'Handle', file: 'handle.ts', on: '.pu-handle', tree: () => h(Frame, { title: 'Picture' }, h(Handle, { ...HANDLE, menu: LINES })) },
  { part: 'Handle with no menu', file: 'handle.ts', on: '.pu-handle', keys: null, opens: 'name', right: 'row', tree: NAMED_HANDLE },
  { part: 'IconButton', file: 'icon-button.ts', on: '.pu-iconbutton', tree: () => h(IconButton, { icon: Icon, label: 'Own', menu: LINES }) },
  { part: 'IconButton with no menu', file: 'icon-button.ts', on: '.pu-iconbutton', keys: null, opens: 'name', right: 'row', tree: () => h(IconButton, { icon: Icon, label: 'Own' }) },
  { part: 'Inspector, its subject', file: 'inspector.ts', on: '.pu-inspector__word', keys: '.pu-inspector__subject button', tree: () => h(Inspector, { subject: { kind: 'one', name: 'Own' }, menu: LINES, tabs: [{ id: 'a', label: 'A' }], tab: 'a', onTab: noop, children: null } as never) },
  { part: 'JobRows', file: 'job-rows.ts', on: '.pu-jobs__title', keys: '.pu-jobs__act', tree: () => h(JobRows, { jobs: [JOB], onStop: acts, menu: () => LINES }) },
  { part: 'JobRows with no menu', file: 'job-rows.ts', on: '.pu-jobs__title', keys: '.pu-jobs__act', opens: 'row', tree: () => h(JobRows, { jobs: [JOB], onStop: acts }) },
  { part: 'Keyframe', file: 'keyframe.ts', on: '.pu-keyframe', tree: () => h(Keyframe, { state: 'none', label: 'Own', onToggle: acts }) },
  { part: 'KeysSheet', file: 'keys-sheet.ts', on: '.pu-keyssheet__row', keys: null, tree: KEYS },
  { part: 'Layers', file: 'layer-row.ts', on: '[role="treeitem"]', tree: () => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onRename: acts } as never) },
  { part: 'Layers that are only read', file: 'layer-row.ts', on: '[role="treeitem"]', opens: 'row', tree: () => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop } as never) },
  { part: 'LayersRail', file: 'layers-rail.ts', on: '.pu-layersrail__tile', tree: () => h(LayersRail, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onOpen: acts, onHide: acts } as never) },
  { part: 'LayersRail that is only read', file: 'layers-rail.ts', on: '.pu-layersrail__tile', opens: 'row', tree: () => h(LayersRail, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onOpen: acts } as never) },
  { part: 'LibraryBrowser', file: 'library-tile.ts', on: '[data-item]', tree: () => h(LibraryBrowser, { open: true, onOpenChange: acts, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind: acts, items: [{ id: 'i', kind: 'k', name: 'Own' }], renderPicture: () => null, onAdd: noop } as never) },
  { part: 'Lights, their ground', file: 'lights.ts', on: '.pu-lights__ground', keys: null, tree: LIGHTS },
  { part: 'Lights, the handle of one', file: 'lights.ts', on: '.pu-lights .pu-handle', tree: LIGHTS },
  { part: 'Lights, one in their list', file: 'lights.ts', on: '.pu-lights__name', keys: null, tree: LIGHTS },
  { part: 'Lights, the strength of one', file: 'lights.ts', on: '.pu-lights__amount .pu-value', keys: '.pu-lights__amount [role="slider"]', tree: LIGHTS },
  { part: 'ListItem', file: 'list-item.ts', on: '.pu-listitem__row', tree: () => h(ListItem.List, { label: 'List', order: ['a'], onMove: acts, children: h(ListItem, { key: 'a', id: 'a', label: 'Own', onRemove: acts }) }) },
  { part: 'Palette', file: 'palette.ts', on: '[role="option"]', keys: '.pu-palette__list', tree: () => h(Palette, { ...COLOURS, editable: true }) },
  { part: 'Palette, a row of swatches', file: 'palette.ts', on: '[role="option"]', keys: '.pu-palette__list', tree: () => h(Palette, { ...COLOURS, layout: 'compact' }) },
  { part: 'Palette with no menu, only read', file: 'palette.ts', on: '[role="option"]', keys: null, opens: 'row', tree: () => h(Palette, { ...COLOURS, menu: () => null }) },
  { part: 'Panel', file: 'panel.ts', on: '#ground', keys: '#own', tree: () => h(Panel, { id: 'own', title: 'Own', menu: LINES, children: h('div', { id: 'ground' }) }) },
  { part: 'PictureField', file: 'picture-field.ts', on: '.pu-picturefield__press', tree: () => h(PictureField, { label: 'Own', value: { name: 'boat.png' }, onChoose: acts, onRemove: acts }) },
  { part: 'ReadinessList, what could not load', file: 'readiness-list.ts', on: '[data-id="a"] .pu-readylist__row', whose: 'a.jpg menu', tree: READINESS },
  { part: 'ReadinessList, why it could not', file: 'readiness-list.ts', on: '[data-id="b"] .pu-readylist__reason', keys: null, whose: 'b.jpg menu', tree: READINESS },
  { part: 'ReadinessList, a button of what could not load', file: 'readiness-list.ts', on: '[data-id="b"] .pu-readylist__acts button', keys: null, whose: 'b.jpg menu', tree: READINESS },
  { part: 'RestOptions', file: 'rest-options.ts', on: '[data-option]', tree: () => h(RestOptions, { label: 'Options', options: [{ id: 'one', name: 'Own', why: 'Softer', picture: null }], onKeep: acts }) },
  { part: 'ScenesView', file: 'scenes-view.ts', on: '[data-pu-scene="a"]', keys: '.pu-scenes__strip', tree: SCENES },
  { part: 'ScenesView, an act', file: 'scene-acts.ts', on: '.pu-scenes__act', tree: SCENES },
  { part: 'ScenesView, its ruler', file: 'scenes-view.ts', on: '.pu-scenes__ruler', keys: null, opens: 'row', tree: SCENES },
  { part: 'ScenesView in a Timeline, its ruler', file: 'scenes-view.ts', on: '.pu-scenes__ruler', tree: SCENES_IN_TIME },
  { part: 'Section', file: 'section.ts', on: '.pu-section__toggle', tree: () => h(Section, { title: 'Own', menu: LINES, children: null }) },
  { part: 'SideNav, a place', file: 'side-nav.ts', on: '.pu-sidenav__item', tree: () => h(SideNav, { label: 'Side', current: 'a', groups: [{ id: 'g', items: [{ ...PLACE, menu: LINES }] }] }) },
  { part: 'SideNav, a place with no menu', file: 'side-nav.ts', on: '.pu-sidenav__item', opens: 'row', tree: () => h(SideNav, { label: 'Side', current: 'a', groups: [{ id: 'g', items: [PLACE] }] }) },
  { part: 'SideNav, its ground', file: 'side-nav.ts', on: '.pu-sidenav__nav', keys: null, tree: () => h(SideNav, { label: 'Side', current: null, groups: [], menu: LINES }) },
  { part: 'SpringPad, its picture', file: 'spring-pad.ts', on: '.pu-springpad__graph', keys: null, tree: SPRING },
  { part: 'StaggerPad, its bars', file: 'stagger-pad.ts', on: '.pu-staggerpad__bars', tree: BARS },
  { part: 'SelectionBox', file: 'selection-box.ts', on: '.pu-selection', opens: 'row', tree: PICTURE },
  { part: 'Stops', file: 'stops.ts', on: '.pu-stops__stop', tree: STOPS },
  { part: 'Suggestions', file: 'suggestions.ts', on: '.pu-suggestions__chip', tree: NEXT },
  { part: 'Suggestions, beside them', file: 'suggestions.ts', on: '.pu-suggestions', keys: null, opens: 'row', tree: NEXT },
  { part: 'Stops, beside its bar', file: 'stops.ts', on: '.pu-stops__head', keys: null, tree: STOPS },
  { part: 'Swatch', file: 'swatch.ts', on: '.pu-swatch', tree: () => h(Swatch, { value: '#3cb4c8', label: 'Own', onPress: acts, menu: LINES }) },
  { part: 'TabBar', file: 'foot-row.ts', on: '.pu-tabbar__item', keys: null, opens: 'name', right: 'row', tree: () => h(TabBar, { items: [PLACE], value: 'a', onSelect: acts }) },
  { part: 'Tabs', file: 'tabs.ts', on: '[role="tab"]', keys: null, opens: 'name', right: 'row', tree: () => h(Tabs, { label: 'Own', tabs: [{ id: 'a', label: 'A', icon: Icon }], value: 'a', onValue: acts } as never) },
  { part: 'Tabs, beside them', file: 'tabs.ts', on: '[role="tablist"]', keys: null, opens: 'row', tree: () => h(Tabs, { label: 'Own', tabs: [{ id: 'a', label: 'A' }], value: 'a', onValue: acts } as never) },
  { part: 'Talk, a turn', file: 'talk.ts', on: '.pu-talk__turn', tree: ANSWERED },
  { part: 'Talk, a change in a turn', file: 'talk.ts', on: '.pu-talk__change', tree: ANSWERED },
  { part: 'Talk, beside its turns', file: 'talk.ts', on: '.pu-talk__log', opens: 'row', tree: ANSWERED },
  { part: 'Timeline', file: 'timeline.ts', on: '[data-pu-key="b"]', tree: TIMELINE },
  { part: 'Timeline, a row’s diamond', file: 'timeline.ts', on: '.pu-timeline .pu-keyframe', tree: TIMELINE },
  { part: 'Timeline, Play', file: 'timeline.ts', on: '.pu-transport__play', keys: null, tree: TIMELINE },
  { part: 'Timeline, an icon beside Play', file: 'timeline.ts', on: '.pu-transport .pu-iconbutton', keys: null, opens: 'name', right: 'own', desk: true, tree: TIMELINE },
  { part: 'Timeline, the field of its clock', file: 'timeline.ts', on: '.pu-transport__time', keys: null, opens: 'none', right: 'own', desk: true, tree: TIMELINE },
  { part: 'Timeline, the ground under its rows', file: 'timeline.ts', on: '.pu-timeline__rows', keys: null, opens: 'row', tree: TIMELINE },
  // A marker has a menu of its own. The loop's ends and its foot open the ruler's, as the ruler does.
  { part: 'Timeline, its ruler', file: 'timeline.ts', on: '.pu-timeline__ruler', keys: null, whose: 'Timeline menu', tree: MOMENTS },
  { part: 'Timeline, a marker', file: 'timeline.ts', on: '[data-pu-marker="m"] [data-pu-moment="flag"]', whose: 'Lands · 0.80 s', tree: MOMENTS },
  { part: 'Timeline, the end of a long marker', file: 'timeline.ts', on: '[data-pu-marker="l"] [data-pu-moment="end"]', whose: 'Falls · 1.50 s', tree: MOMENTS },
  { part: 'Timeline, where the loop begins', file: 'timeline.ts', on: '[data-pu-moment="from"]', whose: 'Timeline menu', tree: MOMENTS },
  { part: 'Timeline, where the loop ends', file: 'timeline.ts', on: '[data-pu-moment="to"]', whose: 'Timeline menu', tree: MOMENTS },
  { part: 'Timeline, the loop’s foot', file: 'timeline.ts', on: '[data-pu-moment="area"]', whose: 'Timeline menu', tree: MOMENTS },
  { part: 'Toast, a line that is cut', file: 'toast.ts', on: '.pu-toast__line', keys: null, opens: 'name', right: 'none', cut: true, tree: TOAST },
  { part: 'Toast, a line that is whole', file: 'toast.ts', on: '.pu-toast__line', keys: null, opens: 'none', right: 'none', tree: TOAST },
  { part: 'ToolRail', file: 'foot-row.ts', on: '.pu-toolrail__chip', keys: null, opens: 'name', right: 'row', tree: () => h(ToolRail, { label: 'Tools', tools: [TOOL], onPick: noop }) },
  { part: 'ToolRail, beside its tools', file: 'foot-row.ts', on: '.pu-toolrail', keys: null, opens: 'row', tree: () => h(ToolRail, { label: 'Tools', tools: [TOOL], onPick: noop }) },
  { part: 'TransitionLane', file: 'transition-lane.ts', on: '[data-pu-join="a"]', tree: TRANSITIONS },
  { part: 'TransitionLane, the edge of the one that is chosen', file: 'transition-lane.ts', on: '[data-pu-join="a"] [data-pu-edge]', tree: TRANSITIONS },
  { part: 'TransitionLane that is only shown, a plain cut', file: 'transition-lane.ts', on: '[data-pu-join="b"]', opens: 'row', tree: TRANSITIONS_SHOWN },
  { part: 'Value', file: 'value.ts', on: '.pu-value', keys: '.pu-value [role="slider"]', tree: () => h(Value, { ...NUMBER, look: 'track' }) },
  { part: 'ValueRange', file: 'value-range.ts', on: '.pu-range', keys: '.pu-range__end', opens: 'row', tree: () => h(ValueRange, { label: 'Own', min: 0, max: 1, step: 0.01, resetValue: [0, 1], value: [0.2, 0.5], onInput: acts, onCommit: acts }) },
  { part: 'ValueRow', file: 'value-row.ts', on: '.pu-value-row .pu-value-row .pu-value-row__name', keys: '.pu-value-row .pu-value-row [role="slider"]', tree: () => h(ValueRow, { ...NUMBER, look: 'track' }) },
  { part: 'ChatList, a chat', file: 'chat-list.ts', on: '.pu-chatlist__row', keys: null, tree: () => h(ChatList, { label: 'Own', chats: [{ id: 'a', title: 'Opening', group: 'today' }], groups: [], onOpen: noop, onRename: noop }) },
  {
    part: 'Chat, its head',
    file: 'chat-parts.ts',
    on: '.pu-chat__head',
    keys: null,
    desk: true,
    tree: () => h(Chat, { label: 'Own', title: 'Opening', housing: 'floating', onHousing: noop, composer: h(Composer, { onSend: noop }), children: null } as never),
  },
];
/** Parts in other states, where a finger rests on every kind of place too: off, only read, or given a menu with no lines. */
const STATES: Pick<Stage, 'part' | 'tree'>[] = [
  { part: 'BezierPad that is off', tree: () => h(BezierPad, { ease: 'out', onCommit: acts, disabled: 'Not now' }) },
  { part: 'Chips, one with a reason', tree: () => h(Chips, { label: 'Own', multiple: true, value: ['x'], options: [{ value: 'x', label: 'X', disabled: 'Not now' }], onCommit: acts }) },
  {
    part: 'Composer, with something of everything',
    tree: () =>
      h(Composer, {
        onSend: acts,
        attachments: [{ id: 'a', label: 'bay.png' }],
        onRemoveAttachment: acts,
        waiting: [{ id: 'w', text: 'Then the title' }],
        onWaiting: acts,
        held: 'Not connected yet.',
        heldAction: { label: 'Connect', onPress: acts },
        addMenu: LINES,
        end: h(AnswererChip, { name: 'Ada', state: 'not-connected', sheet: 'Of Ada' } as never),
      }),
  },
  { part: 'EaseRow, a menu with no lines', tree: () => h(EaseRow, { label: 'Own', ease: 'out', onInput: acts, onCommit: acts, menu: [] }) },
  { part: 'Focus', tree: () => h(Focus, { label: 'Own', picture: () => null, ratio: 1.5, value: { x: 0.4, y: 0.6 }, onInput: acts, onCommit: acts } as never) },
  { part: 'Frame, a menu with no lines', tree: () => h(Frame, { title: 'Own', menu: [] }, h(Handle, { ...HANDLE, menu: [] })) },
  { part: 'Handle that is off', tree: () => h(Frame, { title: 'Picture' }, h(Handle, { ...HANDLE, disabled: true })) },
  { part: 'IconButton, a menu with no lines', tree: () => h(IconButton, { icon: Icon, label: 'Own', menu: [] }) },
  { part: 'Layers that only move', tree: () => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['a'], onSelect: noop, onMove: acts } as never) },
  { part: 'Palette whose colours only move', tree: () => h(Palette, { ...COLOURS, groups: [{ id: 'Own', name: 'Grounds' }, { id: 'b', name: 'Accents' }], editable: true, menu: () => [] }) },
  { part: 'Panel, a menu with no lines', tree: () => h(Panel, { id: 'own', title: 'Own', menu: [], children: null }) },
  { part: 'ScenesView, a menu with no lines', tree: () => h(ScenesView, { ...FILM, menu: () => [] }) },
  { part: 'ScenesView that is ordered, a menu with no lines', tree: () => h(ScenesView, { ...FILM, menu: () => [], onOrderCommit: noop }) },
  { part: 'Section, a menu with no lines', tree: () => h(Section, { title: 'Own', menu: [], children: null }) },
  {
    part: 'SideNav, links, a name that is typed, news, and what is still to come',
    tree: () =>
      h(SideNav, {
        label: 'Side',
        current: 'a',
        head: h('b', { className: 'who' }, 'Studio'),
        find: { label: 'Find', onFind: acts },
        foot: h('b', { className: 'foot' }, 'Help'),
        menu: LINES,
        groups: [{ id: 'g', label: 'Group', add: { label: 'New', onAdd: acts }, loading: 1, items: [{ ...PLACE, href: '/a', onRename: acts, count: 3 }, { ...PLACE, id: 'b', href: '/b', badge: 2 }, { ...PLACE, id: 'c', disabled: 'Not now' }] }],
      }),
  },
  { part: 'SpringPad that is off', tree: () => h(SpringPad, { ease: 'spring(0.6, 0.3)', span: 0.3, onCommit: acts, disabled: 'Not now' }) },
  { part: 'StepsCard', tree: () => h(StepsCard, { title: 'Own', steps: [{ id: 'a', title: 'Open it', state: 'next', action: 'Open' }], onAction: acts }) },
  { part: 'StaggerPad that is off', tree: () => h(StaggerPad, { ...STAGGER, disabled: 'Not now' }) },
  { part: 'StaggerPad over several', tree: () => h(StaggerPad, { ...STAGGER, mixed: true }) },
  { part: 'StaggerPad, ticks', tree: () => h(StaggerPad, { ...STAGGER, count: 60 }) },
  {
    part: 'Talk, a turn of each kind',
    tree: () =>
      talk(
        { kind: 'said', id: 's', text: 'Slower, please.', attachments: [{ id: 't', label: 'Title' }] },
        { kind: 'question', id: 'q', by: 'Ada', text: 'Which one?', replies: ['The first', 'The second'] },
        { kind: 'choices', id: 'o', by: 'Ada', text: 'Two of them.', options: OPTIONS },
        { kind: 'jobs', id: 'j', by: 'Ada', text: 'On their way.', jobs: [JOB] },
        { kind: 'answer', id: 'f', by: 'Ada', state: 'failed', text: '', reason: 'It broke off.' },
        { kind: 'steps', id: 'w', startedAt: 1, steps: [{ id: '1', label: 'Read it', state: 'now' }] },
      ),
  },
  { part: 'Timeline, a menu with no lines', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }], onKeysCommit: acts, menu: () => [] } as never, h(Timeline.Ruler)) },
  { part: 'Timeline, its markers only read', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }] } as never, h(Timeline.Ruler), h(Markers, MARKS)) },
  { part: 'TabBar, a link, news and a reason', tree: () => h(TabBar, { items: [{ ...PLACE, href: '/a' }, { ...PLACE, id: 'b', badge: 2 }, { ...PLACE, id: 'c', disabled: 'Not now' }], value: 'a', onSelect: acts }) },
  // None is chosen: one that is goes with a finger that moves on after a hold nothing answered, a tick to each frame.
  { part: 'TransitionLane, a menu with no lines', tree: () => h(ScenesView, FILM, h(TransitionLane, { ...JOINS, selected: null, onSelect: acts, onJoinsCommit: acts, onCutCommit: acts, menu: () => [] })) },
  { part: 'TurnHandle', tree: () => h('div', { 'data-density': 'touch' }, h(CanvasView, { frame: { width: 100, height: 100 } }, h(TurnHandle, { box: { x: 10, y: 10, w: 50, h: 50 }, onInput: acts, onCommit: acts }))) },
  { part: 'ToolRail, what it is for, a way down and one to take away', tree: () => h(ToolRail, { label: 'Tools', where: PLACE, tools: [{ ...TOOL, tools: [TOOL] }, { ...PLACE, id: 'b', disabled: 'Not now' }, { ...PLACE, id: 'c', tone: 'danger' }], onPick: acts }) },
  { part: 'Timeline, folded', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: acts, rows: [{ kind: 'track', ...TRACK }], folded: true } as never, h(Timeline.Transport)) },
  { part: 'Angle', tree: () => h(Angle, NUMBER) },
  { part: 'Dial with no menu', tree: () => h(Dial, NUMBER) },
  { part: 'Stops with no menu', tree: () => h(Stops, { label: 'Own', value: [[0, '#000000'], [0.5, '#888888'], [1, '#ffffff']], onInput: acts, onCommit: acts, menu: false }) },
  { part: 'ValueRow with no menu', tree: () => h(ValueRow, { ...NUMBER, look: 'track', menu: false }) },
  { part: 'ValueRow, an angle’s with no menu', tree: () => h(ValueRow.Custom, { label: 'Turn', menu: false, children: h(Angle, NUMBER) }) },
];

/** The names shown over what is held. */
const names = (): number => dom.document.querySelectorAll('[role="tooltip"]').length;
const menus = (): (string | null)[] => [...dom.document.querySelectorAll('[role="menu"]')].map((menu) => menu.getAttribute('aria-label') ?? menu.closest('[aria-label]')?.getAttribute('aria-label') ?? null);
/** Menus with no line to press: an empty box. */
const empty = (): number => [...dom.document.querySelectorAll('[role="menu"]')].filter((menu) => !menu.querySelector('[role^="menuitem"]')).length;
/** Dialogs, but for the sheet that a menu is drawn in under a finger. */
const dialogs = (): number => [...dom.document.querySelectorAll('[role="dialog"]')].filter((dialog) => !dialog.querySelector('[role="menu"]')).length;
/** What is drawn as held, dragged or scrubbed; `data-held` is a part's own word for something else too. */
const inHand = (): number => dom.document.querySelectorAll('#part [data-held], #part [data-dragging], #part [data-scrubbing], #part [data-scrub]').length;
let pointers = 300;

/** Time passes, on both clocks: a name that was shown has gone, and the next press is no double tap of the last. */
const later = (): Promise<void> =>
  act(async () => {
    mock.timers.tick(5000);
    for (let i = 0; i < 40; i += 1) runFrame();
  });

/** When a phone sends the contextmenu it makes of a finger held still: before our time or after it, as its maker set it. A
 *  touch screen on a desk sends it as the finger lifts. */
const PHONES = ['before', 'after', 'at the lift'] as const;
type Phone = (typeof PHONES)[number];

/** A finger held still and lifted; with `phone`, on a browser that says so itself, of whatever is under the finger then.
 *  Where `held` answers true the finger goes on before it lifts, as a thumb does. */
async function hold(on: Element, phone?: Phone, held?: () => boolean | void): Promise<void> {
  // One finger alone on the glass: each has an id of its own, and is the first of its kind.
  const at = { pointerType: 'touch', pointerId: (pointers += 1), isPrimary: true, y: 12 };
  const say = (now: Phone): Promise<void> | false =>
    now === phone &&
    act(async () => {
      const under = dom.document.querySelector('.pu-sheet__scrim, [role="menu"]') ?? on;
      under.dispatchEvent(new dom.PointerEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, button: 0, pointerType: 'touch', pointerId: at.pointerId, clientX: 20, clientY: 12 }));
    });
  await act(async () => pointer(on, 'pointerdown', 20, at));
  await act(async () => mock.timers.tick(400));
  await say('before');
  await act(async () => mock.timers.tick(60));
  await say('after');
  const goes = held?.() ? [24, 32, 48, 64] : [];
  for (const x of goes) {
    await act(async () => pointer(on, 'pointermove', x, at));
    await act(async () => runFrame());
  }
  await act(async () => pointer(on, 'pointerup', goes.at(-1) ?? 20, at));
  await say('at the lift');
}

const show = (stage: Stage, density: 'compact' | 'touch'): Element => {
  asked = 0;
  mount(h('div', { 'data-density': density }, h(ValueRow.Custom, { label: 'Row', onReset: noop, onKey: noop, children: stage.tree() })));
  const on = dom.document.querySelector(stage.on);
  assert.ok(on, `${stage.part}: what is held is there`);
  if (stage.cut) Object.defineProperty(on, 'scrollWidth', { configurable: true, value: 300 });
  return on;
};

/** One menu, and whose: the row's is called by the row's name. */
function one(stage: Stage, how: string): void {
  const opens = stage.opens ?? 'own';
  const open = menus();
  if (opens !== 'own' && opens !== 'row') return assert.deepEqual([open, asked, names()], [[], opens === 'asks' ? 1 : 0, opens === 'name' ? 1 : 0], `${stage.part}: ${how}`);
  assert.equal(open.length, 1, `${stage.part}: ${how} opens one menu, not ${JSON.stringify(open)}`);
  assert.equal(open[0] === 'Row menu', opens === 'row', `${stage.part}: ${how} opens ${open[0]}`);
  if (stage.whose) assert.equal(open[0], stage.whose, `${stage.part}: ${how} opens the menu of another thing`);
}

for (const density of ['compact', 'touch'] as const)
  for (const stage of STAGES.filter((stage) => density === 'compact' || !stage.desk))
    test(`${stage.part} in a row, ${density === 'touch' ? 'under a finger' : 'on a desk with a screen that is touched'}: a hold has one answer`, async () => {
      await hold(show(stage, density));
      one(stage, 'a hold');
      for (const phone of PHONES) {
        cleanup();
        await later();
        await hold(show(stage, density), phone);
        one(stage, `a hold, with the phone’s own word for it ${phone === 'at the lift' ? phone : `${phone} ours`}`);
      }
    });

for (const stage of STAGES)
  test(`${stage.part} in a row: a right click and ⇧ F10 have one answer`, async () => {
    const event = rightClick(show(stage, 'compact'));
    assert.ok(event.defaultPrevented, 'never the browser’s own');
    one(stage.right ? { ...stage, opens: stage.right } : stage, 'a right click');
    if (stage.keys === null) return;
    cleanup();
    show(stage, 'compact');
    const focused = dom.document.querySelector<HTMLElement>(stage.keys ?? stage.on)!;
    act(() => focused.focus());
    await act(async () => key(focused, 'keydown', 'F10', { shiftKey: true }));
    one(stage, '⇧ F10');
  });

// One finger, on every kind of place of a part (one of each class): its hold is answered by one thing that is seen (a
// menu, a name, a question, the thing lifted) with one tick, or by nothing and no tick. A hold that ticks and shows
// nothing has taken the row's menu away. A right click, and ⇧ F10 on what takes focus, open one menu, the part's or that
// of what is round it: nowhere two, and nowhere none but in words and on a link, whose menu is the browser's.
// Each tree once; the editor without its library, which is drawn again too slowly for so many presses.
const TREES = [...STAGES, ...STATES].filter((stage, i, all) => stage.tree !== EDITOR_AND_EASINGS && all.findIndex(({ tree }) => tree === stage.tree) === i);
const MENUS = defineMenus({
  commands: { here: { label: 'Of the place', run: noop }, app: { label: 'Of the application', run: noop } },
  menus: { place: ['here'], app: ['app'] },
  surfaces: [{ match: '#place', menu: 'place' }],
  window: 'app',
  nouns: { place: 'Place', app: 'App' },
});
const ROUND: Record<string, (part: ReactNode) => ReactNode> = {
  'a row': (part) => h(ValueRow.Custom, { label: 'Row', onReset: noop, onKey: noop, children: part }),
  'a provider': (part) => h(ContextMenuProvider, { registry: MENUS, children: h('div', { id: 'place' }, part) }),
};
const WALKS = Object.entries(ROUND).flatMap(([round, stands]) => TREES.map(({ part, tree }) => ({ stands, part: `${part} in ${round}`, tree })));
for (const { stands, part, tree } of WALKS)
  test(`${part}: wherever a finger rests on it, one thing answers`, async () => {
    let ticks = 0;
    Object.defineProperty(dom.window.navigator, 'vibrate', { configurable: true, value: () => (ticks += 1) > 0 });
    mount(stands(h('div', { id: 'part' }, tree())));
    const been = new Set<string>();
    const next = (): Element | undefined => [...dom.document.querySelectorAll('#part [class]')].find((el) => !been.has(el.getAttribute('class')!) && been.add(el.getAttribute('class')!));
    const close = async (): Promise<void> => {
      for (let i = 0; i < 3 && menus().length; i += 1) await act(async () => key(dom.document.activeElement ?? dom.document.body, 'keydown', 'Escape'));
      act(() => (dom.document.activeElement as HTMLElement | null)?.blur());
      await later();
      assert.deepEqual([menus(), names()], [[], 0], `${part}: closed again`);
    };
    for (let el = next(); el; el = next()) {
      const place = `${part}: ${el.tagName.toLowerCase()}.${el.getAttribute('class')}`;
      const held = el;
      const answers: string[] = [];
      // As a phone that says nothing, the finger going on after the hold where that carries nothing; then, still, with one of
      // the ways a phone may say so itself, each place the next of them.
      for (const phone of [undefined, PHONES[been.size % PHONES.length]!]) {
        if (!held.isConnected) break;
        asked = ticks = done = 0;
        let lifted = false;
        const before = dialogs();
        const rests = inHand();
        await hold(held, phone, () => {
          lifted = dom.document.querySelector('#part [data-lifted], #part [data-dragging]') !== null;
          // The ⋯ of a scene that is lifted opens its menu as the finger lifts, where that has not gone on.
          return !lifted && !phone && !held.closest('[data-pu-more]');
        });
        assert.equal(empty(), 0, `${place}: a hold opens an empty box, a phone’s word ${phone}`);
        const seen = menus().length + names() + asked;
        assert.ok(seen <= 1, `${place}: ${JSON.stringify(menus())}, ${names()} names, asked ${asked}, a phone’s word ${phone}`);
        assert.deepEqual([seen && done, seen && dialogs() - before], [0, 0], `${place}: the lift of an answered hold is a press too, a phone’s word ${phone}`);
        if (menus().length) assert.ok(dom.document.activeElement?.closest('[role="menu"]'), `${place}: the menu has lost the keyboard to ${dom.document.activeElement?.className}, a phone’s word ${phone}`);
        assert.equal(ticks, seen || lifted ? 1 : 0, `${place}: ${ticks} ticks, and ${seen || lifted ? 'one thing' : 'nothing'} is seen, a phone’s word ${phone}`);
        answers.push(JSON.stringify([menus(), names(), asked, lifted]));
        await close();
        assert.equal(inHand(), rests, `${place}: still drawn as held, a phone’s word ${phone}`);
      }
      assert.deepEqual([...new Set(answers)], answers.slice(0, 1), `${place}: with a phone’s own word for it the answer is the same`);
      asked = 0;
      const right = rightClick(held);
      // A link that has no menu of its own keeps the browser's.
      const link = held.closest('a[href]') !== null;
      if (right.defaultPrevented || !(link || typedFieldAt(held))) assert.deepEqual([menus().length + asked, empty(), right.defaultPrevented], [1, 0, true], `${place}: a right click opens ${JSON.stringify(menus())}`);
      await close();
      if (!held.isConnected || !held.matches('button, input, [tabindex]')) continue;
      act(() => (held as HTMLElement).focus());
      await act(async () => key(held, 'keydown', 'F10', { shiftKey: true }));
      if (!link || menus().length) assert.deepEqual([menus().length, empty()], [1, 0], `${place}: ⇧ F10 opens ${JSON.stringify(menus())}`);
      await close();
    }
  });

const inRow = (child: ReactNode): void => void mount(h(ValueRow.Custom, { label: 'Row', onReset: noop, onKey: noop, children: child }));

test('a dial that still runs on after a flick: a finger resting on its name opens no menu, the row’s neither', async () => {
  asked = 0;
  inRow(h(Dial, { ...NUMBER, step: 0.02, onMenu: () => void (asked += 1) }));
  const ruler = dom.document.querySelector('.pu-dial__ruler')!;
  const flick = { pointerType: 'touch', pointerId: (pointers += 1) };
  await act(async () => pointer(ruler, 'pointerdown', 600, flick));
  for (const x of [590, 570, 550, 530]) {
    await act(async () => pointer(ruler, 'pointermove', x, flick));
    await act(async () => runFrame());
  }
  await act(async () => pointer(ruler, 'pointerup', 530, flick));
  const name = dom.document.querySelector('.pu-dial__name')!;
  await hold(name);
  assert.ok(dom.document.querySelector('.pu-dial[data-running]'), 'it runs still');
  assert.deepEqual([menus(), asked], [[], 0]);
});

test('what a press drags from the start is no hold, however long the finger rests on it: no menu, by our time or by the phone’s own word', async () => {
  for (const phone of [undefined, 'before', 'after'] as const) {
    inRow(h(ColourPicker, { inline: true, open: true, onOpenChange: noop, value: { value: '#d2467a' }, onCommit: noop }));
    await hold(dom.document.querySelector('.pu-colourpicker__slide')!, phone);
    assert.deepEqual([menus(), names()], [[], 0], `a colour’s field, a phone’s word ${phone}`);
    cleanup();
    await later();
  }
});

test('a picture with no menu: a tap is a press on it, and a hold is the row’s alone, no press as it lifts', async () => {
  const told: string[] = [];
  inRow(h(Frame, { title: 'Own', onPicture: (_at, how) => void told.push(how) }));
  const picture = dom.document.querySelector('.pu-frame__picture')!;
  const at = { pointerType: 'touch', pointerId: 1, y: 12 };
  await act(async () => pointer(picture, 'pointerdown', 20, at));
  await act(async () => pointer(picture, 'pointerup', 20, at));
  assert.deepEqual([told, menus()], [['press'], []]);
  await later();
  await act(async () => pointer(picture, 'pointerdown', 20, at));
  await act(async () => mock.timers.tick(460));
  await act(async () => pointer(picture, 'pointerup', 20, at));
  assert.deepEqual([told, menus()], [['press'], ['Row menu']]);
});

test('every source that answers a hold is on a stage here', () => {
  const dir = new URL('./', import.meta.url);
  const answers = readdirSync(dir).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.includes('.test') && /\b(useOwnMenu|useLongPress)\(/.test(readFileSync(new URL(file, dir), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '')));
  assert.deepEqual(
    answers.filter((file) => file !== 'part-menu.ts' && file !== 'use-long-press.ts').sort(),
    [...new Set(STAGES.map((stage) => stage.file))].sort(),
  );
});
