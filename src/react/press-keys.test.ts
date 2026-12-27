// ↵ and Space on anything that they press are that thing's: no shortcut of the page's hears them, whichever part draws it and
// wherever React listens. One table of everything they press (a Button and an IconButton stand in it for all who use them), and
// the sources are read for a button that has no line in it, and for a key that is stopped for React alone.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, mount, press, sizeAll, sizeWindow } from './render.test-helper.ts';
import { type, type Press } from './typist.test-helper.ts';
import { afterEach, test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { LockIcon } from '../icons/icons.ts';
import { Angle } from './angle.ts';
import { AnswererChip } from './answerer-chip.ts';
import { Button } from './button.ts';
import { CanvasView } from './canvas-view.ts';
import { Card } from './card.ts';
import { ChatButton } from './chat-button.ts';
import { ChatList } from './chat-list.ts';
import { Chat } from './chat.ts';
import { Chips } from './chips.ts';
import { ColourValue } from './colour-value.ts';
import { CommandPalette } from './command-palette.ts';
import { Composer } from './composer.ts';
import { CurveEditor } from './curve-editor.ts';
import { DialField } from './dial-field.ts';
import { Dial } from './dial.ts';
import { EaseLibrary } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { Focus } from './focus-point.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { IconButton } from './icon-button.ts';
import { Keyframe } from './keyframe.ts';
import { Layers } from './layer-tree.ts';
import { LayersRail } from './layers-rail.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Markers } from './markers.ts';
import { Menu } from './menu.ts';
import { Pair } from './pair.ts';
import { Palette } from './palette.ts';
import { PanelGroup } from './panel-group.ts';
import { Panel } from './panel.ts';
import { PresenceCursors } from './presence-cursors.ts';
import { Presence } from './presence.ts';
import { ReadinessBadge } from './readiness-badge.ts';
import { createReadiness } from './readiness-store.ts';
import { RestOptions } from './rest-options.ts';
import { ScenesView } from './scenes-view.ts';
import { Section } from './section.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { Sheet } from './sheet.ts';
import { SideNav } from './side-nav.ts';
import { Steps } from './steps.ts';
import { Stops } from './stops.ts';
import { Suggestions } from './suggestions.ts';
import { Swatch } from './swatch.ts';
import { TabBar } from './tab-bar.ts';
import { Tabs } from './tabs.ts';
import { Talk } from './talk.ts';
import { Tiles } from './tiles.ts';
import { Timeline, type TimelineRow } from './timeline.ts';
import { Checkbox, Switch } from './toggle.ts';
import { ToolRail } from './tool-rail.ts';
import { TopBar } from './top-bar.ts';
import { TransitionLane } from './transition-lane.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';

const { innerWidth, innerHeight } = dom;
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
  sizeWindow(innerWidth, innerHeight);
});

/** How often a part has told its application something. */
let told = 0;
const tell = (): void => void (told += 1);
const one = (selector: string): HTMLElement => dom.document.querySelector<HTMLElement>(selector)!;

const number = { label: 'Width', defaultValue: 4, resetValue: 0, step: 1, onCommit: tell };
const sides = [{ label: 'Width', step: 1, resetValue: 0 }, { label: 'Height', step: 1, resetValue: 0 }] as const;
const sizes = { label: 'Size', defaultValue: 'a', options: [{ value: 'a', label: 'Small' }], onCommit: tell };
const sky = { value: '#3cb4c8' };
const ramp = [[0, '#000000'], [1, '#ffffff']] as const;
const opacity = { id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'out' }] };
const rows: TimelineRow[] = [{ kind: 'track', ...opacity }];
const nodes = [{ id: 'g', kind: 't', name: 'Group', children: [{ id: 'a', kind: 't', name: 'Title' }] }];
const tree = { nodes, kinds: { t: { name: 'Text', icon: LockIcon, hue: 1 } }, selected: ['a'], onSelect: tell } as const;
const light = { id: 'l', x: 0.5, y: 0.5, rx: 0.5, ry: 0.3, angle: 0, strength: 0.8 };
const lights = h(Lights, { value: { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 1.78, reading: 'sequence', sequence: ramp, lights: [light] }, selected: [], onSelect: tell, onInput: tell, onCommit: tell, newId: () => 'n' });
const curves = h(CurveEditor, { tracks: [opacity], length: 2, fps: 24, onInput: tell, onCommit: tell, onCancel: tell });
const inRow = (part: ReactNode): ReactNode => h(ValueRow.Custom, { label: 'Width', children: part as never });
const timeline = (...inside: ReactNode[]): ReactNode => h(Timeline, { length: 2, fps: 24, time: 0, onTime: tell, rows, selected: ['b'], onSelect: tell, onKeysInput: tell, onKeysCommit: tell, onKeysCancel: tell, newId: () => 'n' }, h(Timeline.Ruler), ...inside);
const library = (more = {}): ReactNode => h(LibraryBrowser, { open: true, onOpenChange: tell, kinds: [{ id: 'one', label: 'Boxes' }, { id: 'two', label: 'Rings' }], kind: 'one', onKind: tell, items: [{ id: 'i', kind: 'one', name: 'Box' }], renderPicture: () => null, onAdd: tell, ...more });
const eases = (layout: 'dock' | 'sheet' | 'strip'): ReactNode => h(EaseLibrary, { layout, value: 'out', first: [{ name: 'Slowing', ease: 'out' }], onPick: tell, onSave: tell });
const places = [{ id: 'a', label: 'Start', icon: LockIcon }, { id: 'b', label: 'Drafts', icon: LockIcon, href: '#drafts' }];
const chat = (housing: 'floating' | 'folded'): ReactNode => h(Chat, { housing, onHousing: tell, title: 'The harbour', list: 'The others', last: 'It is wider now', composer: h(Composer, { onSend: tell }), children: 'What is said' });
const here$ = [{ id: 'ada', name: 'Ada' }, { id: 'ben', name: 'Ben' }, { id: 'cleo', name: 'Cleo' }];
const waits = createReadiness({ showAfter: 0 });
waits.set({ id: 'a', kind: 'k', name: 'Night harbour', state: 'failed' });
const film = h(ScenesView, { scenes: [{ id: 'a', name: 'The harbour', seconds: 4 }, { id: 'b', name: 'Home', seconds: 8 }], open: 'a', onOpen: tell, acts: [{ id: 'one', name: 'Away', first: 'a', last: 'b' }] });
const lane = h(ScenesView, { scenes: [{ id: 'a', name: 'The harbour', seconds: 4 }, { id: 'b', name: 'Home', seconds: 8 }], open: 'a', onOpen: tell }, h(TransitionLane, { joins: [{ scene: 'a', kind: 'k', frames: 12, ease: 'in-out' }], kinds: [{ id: 'k', name: 'Dissolve' }], onJoinsCommit: tell, onPlay: tell }));
const menu = h(Menu, { label: 'Layer', anchor: { x: 9, y: 9 }, open: true, items: [{ id: 'a', label: 'Rename', onSelect: tell }] });

type Key = ' ' | 'Enter';
type Line = {
  /** The source that draws it. */
  of: string;
  /** What is pressed there: its selectors. */
  at: string;
  part: ReactNode;
  /** The keys that press it. Default: both. One that does not goes on, as it does from anything else. */
  keys?: readonly Key[];
  /** The part answers the press by its own code and prevents it, which tells a page as much: with either key, or with this one. */
  itself?: true | Key;
  touch?: true;
  /** The window's height, where it has to be a low one. */
  low?: number;
  /** What brings it on. */
  before?(): unknown;
};
const LINES: readonly Line[] = [
  // Buttons, and what else the browser presses.
  { of: 'button', at: '.pu-button', part: [h(Button, { key: 'b', children: 'Play' }), h(Button, { key: 'l', render: h('a', { href: '#there' }), children: 'Projects' })] },
  { of: 'icon-button', at: '.pu-iconbutton', part: h(IconButton, { icon: LockIcon, label: 'Play' }) },
  { of: 'toggle', at: '.pu-toggle__input', part: [h(Switch, { key: 's', label: 'Loop', defaultValue: false, onCommit: tell }), h(Checkbox, { key: 'c', label: 'Snap', defaultValue: false, onCommit: tell })], keys: [' '] },
  { of: 'tiles', at: '.pu-tiles__tile', part: h(Tiles, { label: 'Look', items: [{ id: 'a', name: 'First' }, { id: 'b', name: 'Second' }], defaultValue: 'a', onCommit: tell }) },
  { of: 'tabs', at: 'button.pu-tabs__tab', part: h(Tabs, { label: 'Views', defaultValue: 'a', tabs: [{ id: 'a', label: 'All' }, { id: 'b', label: 'New' }] }) },
  { of: 'section', at: '.pu-section__toggle', part: h(Section, { title: 'Glow', children: 'Rows' }) },
  { of: 'card', at: '.pu-card__press', part: h(Card, { name: 'Film', picture: null, onOpen: tell }) },
  { of: 'segmented', at: '.pu-segmented__segment', part: h(Segmented, { label: 'Side', defaultValue: 'a', options: ['a', 'b'], onCommit: tell }) },
  { of: 'rest-options', at: '.pu-restoptions__option', part: h(RestOptions, { label: 'Ways', options: [{ id: 'a', name: 'First', why: 'Calm', picture: null }], onKeep: tell }) },
  { of: 'chips', at: '.pu-chips__chip', part: h(Chips, { label: 'Kinds', options: [{ value: 'a', label: 'Text' }, { value: 'b', label: 'Shape' }], defaultValue: 'a', onCommit: tell }) },
  { of: 'swatch', at: '.pu-swatch', part: h(Swatch, { ...sky, label: 'Sky', onPress: tell }) },
  { of: 'colour-value', at: '.pu-colourvalue__field', part: h(ColourValue, { label: 'Ground', defaultValue: sky, onCommit: tell }) },
  { of: 'keyframe', at: '.pu-keyframe', part: h(Keyframe, { state: 'none', label: 'Glow', onToggle: tell }) },
  { of: 'list-item', at: '.pu-listitem__grip', part: h(ListItem.List, { label: 'Lights', order: ['a', 'b'], onMove: tell }, h(ListItem, { key: 'a', id: 'a', label: 'First' }), h(ListItem, { key: 'b', id: 'b', label: 'Second' })) },
  { of: 'select', at: '.pu-select__field', part: h(Select, { ...sizes, disabled: 'Not here yet' }) },
  { of: 'font-picker', at: '.pu-select__field, .pu-fontpicker__upload', part: h(FontPicker, { label: 'Font', families: [{ family: 'Inter' }], defaultValue: 'Inter', onCommit: tell, onUpload: tell }), before: () => press(one('.pu-select__field')) },
  { of: 'value-row', at: '.pu-value-row__readout', part: h(ValueRow, number), touch: true },
  { of: 'held-values', at: '.pu-held__value', part: h(ValueRow, { ...number, held: [1, 2, 3, 4, 5].map((value) => ({ value, count: value })), onKeep: tell }) },
  { of: 'angle', at: '.pu-value-row__readout', part: inRow(h(Angle, number)), touch: true },
  { of: 'value-range', at: '.pu-value-row__readout', part: inRow(h(ValueRange, { ...number, min: 0, max: 9, defaultValue: [2, 4], resetValue: [0, 9] })), touch: true },
  { of: 'pair', at: '.pu-pair__row, .pu-pair__link', part: h(Pair, { label: 'Size', defaultValue: [1, 2], sides, linked: true, onLink: tell, onCommit: tell }), touch: true },
  { of: 'dial-field', at: '.pu-dialfield__readout', part: h(DialField, { label: 'Width', value: 4, step: 1, resetValue: 0, onCommit: tell }), touch: true },
  { of: 'dial', at: '.pu-dial__figure, .pu-dial__step, .pu-dial__reset', part: h(Dial, number) },
  { of: 'dial', at: '.pu-pad__key', part: h(Dial.Pad, { open: true, label: 'Width', value: 4, step: 1, onDone: tell, onClose: tell }) },
  { of: 'canvas-rulers', at: 'button.pu-rulers__ruler', part: h(CanvasView, { frame: { width: 1920, height: 1080 }, rulers: true, guides: [], onGuidesCommit: tell }) },
  { of: 'ease-row', at: '.pu-easerow__glyph', part: h(EaseRow, { ease: 'out', onCommit: tell }) },
  { of: 'ease-library', at: '.pu-easelibrary__shelf, .pu-easelibrary__keep-as', part: eases('dock'), before: () => press([...dom.document.querySelectorAll('.pu-easelibrary__shelf')].at(-1)!) },
  { of: 'ease-library', at: '.pu-easelibrary__chip, .pu-easelibrary__keep', part: eases('sheet'), before: () => press(one('.pu-easelibrary__tile')) },
  { of: 'ease-library', at: '.pu-easelibrary__pick, .pu-easelibrary__all', part: eases('strip') },
  { of: 'curve-editor', at: '.pu-curves__mode', part: curves },
  { of: 'timeline', at: '.pu-timeline__readout', part: timeline() },
  { of: 'transport', at: '.pu-transport__play, .pu-transport__speed', part: timeline(h(Timeline.Transport, { key: 't', playing: false, onPlay: tell, rate: 1, onRate: tell })) },
  { of: 'key-popover', at: '.pu-keypopover__pick', part: timeline(h(Timeline.KeyPopover, { key: 'k', row: 'o', keys: ['b'], open: true, onOpenChange: tell })) },
  { of: 'layer-tree', at: '.pu-layers__crumb', part: h(Layers, { ...tree, path: true }) },
  { of: 'layer-tree', at: '.pu-layers__all', part: h(Layers, { ...tree, finding: true, onFindingChange: tell }), before: () => typeInto(one('.pu-layers__input') as HTMLInputElement, 'Ti') },
  { of: 'lights', at: '.pu-lights__fold, .pu-lights__segment', part: lights },
  { of: 'library-browser', at: '.pu-librarybrowser__kind', part: library() },
  { of: 'library-browser', at: '.pu-sheet__done', part: library({ form: 'popover', title: 'Boxes', anchor: { x: 9, y: 9 } }), touch: true, low: 390 },
  { of: 'library-details', at: '.pu-librarybrowser__rename', part: library({ items: [{ id: 'i', kind: 'one', name: 'Box', own: true }], onRename: tell }), before: () => press(one('.pu-librarybrowser__name')) },
  { of: 'command-palette', at: '.pu-command__esc', part: h(CommandPalette, { open: true, onOpenChange: tell, sources: [] }) },
  { of: 'sheet', at: '.pu-sheet__back, .pu-sheet__done', part: h(Sheet, { title: 'More', detent: 'fit', detents: ['fit'], onBack: tell, onDetent: tell, children: 'Rows' }) },
  { of: 'steps', at: '.pu-steps__fold', part: h(Steps, { steps: [{ id: 's', label: 'Read the brief', state: 'done' }], over: 'done' }) },
  { of: 'talk-turns', at: '.pu-talk__change', part: h(Talk, { turns: [{ kind: 'answer', id: 't', by: 'Helper', state: 'done', text: 'Wider now', changes: [{ id: 'c', label: 'Title', where: 'Scene 1' }] }], onGoTo: tell }) },
  { of: 'talk-turns', at: '.pu-talk__reply', part: h(Talk, { turns: [{ kind: 'question', id: 'q', by: 'Helper', text: 'Which one?', replies: ['This', 'That'] }], onReply: tell }) },
  { of: 'chat-button', at: '.pu-chatbutton', part: h(ChatButton, { onPress: tell }) },
  { of: 'chat-list', at: '.pu-chatlist__new', part: h(ChatList, { chats: [{ id: 'a', title: 'The harbour', group: 'g' }], groups: [{ id: 'g', label: 'Today' }], onOpen: tell, onNew: tell }) },
  { of: 'chat-parts', at: '.pu-chat__title', part: chat('floating') },
  { of: 'chat-parts', at: '.pu-chat__line', part: chat('folded') },
  { of: 'composer', at: '.pu-composer__send', part: h(Composer, { onSend: tell }) },
  { of: 'suggestions', at: '.pu-suggestions__chip', part: h(Suggestions, { items: [{ id: 'a', text: 'Make it slower' }], onPick: tell }) },
  { of: 'answerer-chip', at: 'button.pu-answerer', part: h(AnswererChip, { name: 'Helper', state: 'connected', sheet: 'Of the helper' }) },
  { of: 'readiness-badge', at: '.pu-readybadge__button', part: h(ReadinessBadge, { store: waits, onOpen: tell }) },
  { of: 'presence', at: 'button.pu-presence__one, .pu-presence__more', part: h(Presence, { people: here$, most: 2, onPick: tell }) },
  { of: 'presence', at: '.pu-presence__all', part: h(Presence, { people: here$ }) },
  { of: 'presence', at: 'button.pu-presence__line', part: h(Presence, { people: here$, most: 2, onPick: tell }), before: () => press(one('.pu-presence__more')) },
  { of: 'presence-cursors', at: 'button.pu-people__edge', part: h(PresenceCursors, { people: here$, places: { ada: { x: -900, y: 40 } }, onPick: tell }) },
  { of: 'top-bar', at: '.pu-topbar__menu, .pu-topbar__place, .pu-topbar__title, .pu-topbar__add', part: h(TopBar, { menu: [{ id: 'a', label: 'All projects', onSelect: tell }], place: 'Northwind', onPlace: tell, title: 'Spring launch', onRename: tell, add: { onAdd: tell } }) },
  { of: 'top-bar', at: '.pu-topbar__title', part: h(TopBar, { menu: [], title: 'Spring launch', onRename: tell, form: 'phone' }) },
  { of: 'side-nav', at: '.pu-sidenav__item, .pu-sidenav__find', part: h(SideNav, { label: 'Studio', current: 'a', find: { label: 'Find', onFind: tell }, groups: [{ id: 'g', items: places }] }) },
  { of: 'tab-bar', at: 'button.pu-tabbar__item', part: h(TabBar, { items: places, value: 'a', onSelect: tell }) },
  { of: 'tab-bar', at: 'a.pu-tabbar__item', part: h(TabBar, { items: places, value: 'a', onSelect: tell }), itself: ' ' },
  { of: 'tool-rail', at: '.pu-toolrail__chip, .pu-toolrail__back', part: h(ToolRail, { label: 'Tools', tools: [{ id: 'a', label: 'Effects', icon: LockIcon, tools: [{ id: 'b', label: 'Glow', icon: LockIcon }] }], onPick: tell }), before: () => press(one('.pu-toolrail__chip')) },
  { of: 'scene-acts', at: '.pu-scenes__act', part: film },
  { of: 'scene-acts', at: '.pu-scenes__chip', part: film, touch: true },
  { of: 'scene-find', at: '.pu-scenes__key', part: film, touch: true, before: () => press(one('.pu-scenes__tool')) },
  // What the parts press by themselves.
  { of: 'select', at: '.pu-select__field', part: h(Select, sizes), itself: true },
  { of: 'menu', at: '[role="menuitem"]', part: menu, itself: true },
  { of: 'menu-sheet', at: '[role="menuitem"]', part: menu, itself: true, touch: true },
  { of: 'list-item', at: '.pu-listitem__row', part: h(ListItem.List, { label: 'Lights', order: ['a'], selected: [], onSelect: tell }, h(ListItem, { id: 'a', label: 'First' })), itself: true, keys: [' '] },
  { of: 'layer-tree', at: '.pu-layerrow[tabindex="0"]', part: h(Layers, { ...tree, onRename: tell }), itself: true, keys: ['Enter'] },
  { of: 'layers-rail', at: '.pu-layersrail__tile', part: h(LayersRail, { ...tree, onOpen: tell }), itself: true, keys: ['Enter'] },
  { of: 'lights', at: '[data-light], .pu-lights__name', part: lights, itself: true },
  { of: 'palette', at: '.pu-palette__list', part: h(Palette, { label: 'Brand', editable: true, defaultValue: [{ id: 'a', name: 'Sky', ...sky }], onCommit: tell }), itself: true },
  { of: 'stops', at: '.pu-stops__stop', part: h(Stops, { label: 'Colours', defaultValue: ramp, onCommit: tell }), itself: true, keys: ['Enter'] },
  { of: 'curve-editor', at: '.pu-curves__key', part: curves, itself: true },
  { of: 'timeline', at: '[data-pu-key]', part: timeline(), itself: true, keys: ['Enter'] },
  { of: 'transition-chip', at: '[data-pu-join]', part: lane, itself: true },
  { of: 'markers-drawn', at: '.pu-markers__tab, .pu-markers__end, .pu-workarea__grip, .pu-workarea__foot', part: timeline(h(Markers, { key: 'm', markers: [{ id: 'm', t: 1, long: 0.5, name: 'Drop' }], onMarkersCommit: tell, workArea: { from: 0.5, to: 1.5 }, onWorkAreaCommit: tell })), itself: true },
  { of: 'library-browser', at: '[data-item]', part: library(), itself: true },
  { of: 'library-tile', at: '.pu-librarybrowser__name', part: library(), itself: true },
  { of: 'panel-group', at: '.pu-dock__edge', part: h(PanelGroup, { children: [h(Panel, { key: 'p', id: 'p', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'Rows' }), h(PanelGroup.Fill, { key: 'f', children: 'Picture' })] }), itself: true, keys: ['Enter'] },
  // A slider that is drawn on a button: nothing there is pressed.
  { of: 'handle', at: '.pu-handle', part: h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', value: 'in the middle', x: 0.5, y: 0.5, onInput: tell, onCommit: tell })), keys: [] },
  { of: 'focus-point', at: '.pu-focuspoint__body', part: h(Focus, { picture: null, ratio: 1.6, value: { x: 0.5, y: 0.5, crop: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 } }, onCommit: tell }), keys: [] },
];

/** What is not as its line has it, when `key` is pressed on all that the line finds: in a part that stands in one that listens
 *  too, on a page that listens where React does and over it. */
async function faultsOf(line: Line, key: Key): Promise<string[]> {
  if (line.touch) dom.document.documentElement.setAttribute('data-density', 'touch');
  sizeWindow(innerWidth, line.low ?? innerHeight);
  const heard: string[] = [];
  const hear = (event: { type: string; defaultPrevented: boolean }): void => void (event.defaultPrevented || heard.push(event.type));
  const m = mount(h('div', { onKeyDown: hear, onKeyUp: hear }, line.part));
  await line.before?.();
  // React listens on the box it was given and, for what is drawn there, on the body: with the document as its root, that is where
  // the page's own listeners stand. With a root of its own they stand on the document.
  const places = [m.host, dom.document.body, dom.document];
  const listen = (does: 'addEventListener' | 'removeEventListener'): void => places.forEach((place) => ['keydown', 'keyup'].forEach((kind) => place[does](kind, hear as never)));
  listen('addEventListener');
  const faults: string[] = [];
  for (const selector of line.at.split(', ')) {
    const say = (what: string): void => void faults.push(`${line.of}: ${key === ' ' ? 'Space' : '↵'} on ${selector} ${what}`);
    const drawn = m.all(selector);
    if (!drawn.length) say('presses nothing, for it is not drawn');
    for (const element of drawn) {
      const pressed = ['', key, key === ' ' ? 'Space' : key] as const;
      act(() => element.focus());
      heard.length = 0;
      const { defaultPrevented } = type(element, pressed);
      if (line.keys && !line.keys.includes(key)) {
        if (defaultPrevented || !heard.length) say('is kept from the page, and presses nothing');
        continue;
      }
      const itself = line.itself === true || line.itself === key;
      if (defaultPrevented !== itself) say(defaultPrevented ? 'is kept from the browser, which is to press it' : 'is left to the browser');
      if (!itself) type(element, pressed, { up: true });
      if (heard.length) say(`is heard by the page (${heard.join(', ')})`);
      if (itself) continue;
      // With ⌘ or ⌃ held they are a command's; ↵ on a link opens it beside the page.
      const beside = key === 'Enter' && element.matches('a[href]');
      for (const held of ['⌘', '⌃'])
        for (const up of [false, true]) {
          heard.length = 0;
          const goesOn = type(element, [held, pressed[1], pressed[2]], { up }).defaultPrevented || heard.length > 0;
          if (goesOn === beside) say(`${up ? 'let go ' : ''}with ${held} held ${beside ? 'is heard by the page' : 'is kept from the page'}`);
        }
    }
  }
  listen('removeEventListener');
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
  return faults;
}

test('↵ and Space on anything they press are that thing’s, pressed and let go, for a page that listens at any place', async () => {
  const undo = sizeAll('pu-topbar', 1400, 40);
  const faults: string[] = [];
  for (const line of LINES) for (const key of [' ', 'Enter'] as const) faults.push(...(await faultsOf(line, key)));
  undo();
  assert.equal(faults.join('\n'), '');
});

/** Parts that listen round buttons of their own, with something in hand that the same keys are for. */
const mine = { bookmarks: new Set<string>(), onBookmark: tell };
const down = (at: string) => (): void => void type(one(at), ['', 'ArrowDown', 'ArrowDown']);
type Round = Partial<Line> & Pick<Line, 'of' | 'part'>;
const ROUND: readonly Round[] = [
  { of: 'library-browser', part: library(mine) },
  { of: 'library-browser', part: library({ ...mine, onLike: tell }) },
  { of: 'library-browser', part: library({ ...mine, onLike: tell, kinds: [{ id: 'one', label: 'Sounds', plays: true }], onPlay: tell }) },
  { of: 'library-browser', part: library({ ...mine, onLike: tell }), before: () => press(one('.pu-librarybrowser__name')) },
  { of: 'ease-library', part: eases('dock'), before: down('.pu-easelibrary__find') },
  { of: 'ease-library', part: eases('sheet'), before: down('.pu-easelibrary__find') },
  { of: 'list-item', part: h(ListItem.List, { label: 'Lights', order: ['a'], selected: ['a'], onSelect: tell, onMove: tell, onRemove: tell }, h(ListItem, { id: 'a', label: 'First', menu: [], actions: h(IconButton, { icon: LockIcon, label: 'Lock' }) })) },
];

/** What a line has, drawn: where it is drawn, and with what brings it on. */
async function shown(line: Round): Promise<ReturnType<typeof mount>> {
  if (line.touch) dom.document.documentElement.setAttribute('data-density', 'touch');
  sizeWindow(innerWidth, line.low ?? innerHeight);
  const m = mount(line.part);
  await line.before?.();
  return m;
}

test('with ⌘ or ⌃ held, ↵ and Space on a button are taken by nothing that stands round it in the same part', async () => {
  const undo = sizeAll('pu-topbar', 1400, 40);
  const chords: readonly Press[] = ['⌘', '⌃'].flatMap((held): Press[] => [[held, 'Enter', 'Enter'], [held, ' ', 'Space']]);
  // What a part presses by its own code is not a button of its own.
  const own = LINES.filter(({ itself }) => itself === true).map(({ at }) => at).join(', ');
  const faults: string[] = [];
  let pressed = 0;
  for (const line of [...LINES, ...ROUND]) {
    const m = await shown(line);
    for (const button of m.all('button:not(:disabled), a[href]')) {
      if (button.matches(own)) continue;
      for (const chord of chords) {
        act(() => button.focus());
        told = 0;
        const opened = m.all('.pu-librarybrowser__details').length;
        const { defaultPrevented } = type(button, chord);
        pressed += 1;
        if (defaultPrevented || told || opened !== m.all('.pu-librarybrowser__details').length) faults.push(`${line.of}: ${chord[0]} ${chord[2]} on ${button.className} is taken`);
      }
    }
    m.unmount();
    dom.document.documentElement.removeAttribute('data-density');
  }
  undo();
  assert.equal([...new Set(faults)].join('\n'), '');
  assert.ok(pressed > 500, `${pressed} presses`);
});

test('every button and box says its own tabindex: without one, Safari gives it no keyboard as it is pressed', async () => {
  const undo = sizeAll('pu-topbar', 1400, 40);
  const without: string[] = [];
  let seen = 0;
  for (const line of [...LINES, ...ROUND]) {
    const m = await shown(line);
    for (const pressed of m.all('button, input[type="checkbox"], input[type="radio"]')) {
      seen += 1;
      if (!pressed.hasAttribute('tabindex')) without.push(`${line.of}: ${pressed.className}`);
    }
    m.unmount();
    dom.document.documentElement.removeAttribute('data-density');
  }
  undo();
  assert.equal([...new Set(without)].join('\n'), '');
  assert.ok(seen > 300, `${seen} seen`);
});

const here = new URL('./', import.meta.url);
/** The parts' own sources, by name. */
const sources = readdirSync(here).filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.includes('.test')).map((file) => ({ file, text: readFileSync(new URL(file, here), 'utf8') }));

test('every button and link that a part draws by itself has its line there', () => {
  const missing: string[] = [];
  for (const { file, text } of sources)
    for (const drawn of text.matchAll(/(?:\bh|createElement)\(\s*(?:[^'()]*\?\s*)?'(?:button|a)'|renderPart\(\s*[\w.]+,\s*'(?:button|a)'/g)) {
      // Its own props end where the next element begins.
      const name = /className: '([\w-]+)/.exec(text.slice(drawn.index + drawn[0].length).split(/(?:\bh|createElement)\(/)[0]!)?.[1];
      if (!LINES.some((line) => `${line.of}.ts` === file && (!name || line.at.includes(name)))) missing.push(`${file}: ${name ?? 'a button'}`);
    }
  assert.equal(missing.join('\n'), '');
});

test('a key that a part leaves to the browser goes no further than the part: stopPropagation alone is too late', () => {
  // Where it is meant: at the edge of a modal layer (both its keys) and of a dialog, which are drawn in the body, so that React does
  // not hand what is pressed there to what draws them; ⇥ in a menu drawn as a sheet, kept from the sheet round it; and a key heard
  // on its way down, before all others.
  const meant: Record<string, number> = { 'dialog.ts': 1, 'layers.ts': 2, 'menu-sheet.ts': 1, 'stagger-pad.ts': 1 };
  const bare: string[] = [];
  for (const { file, text } of sources) {
    // Without its comments and its words, each line where it was.
    const lines = text.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$|'[^'\n]*'/gm, (skipped) => skipped.replace(/[^\n]/g, ' ')).split('\n');
    const found = lines.flatMap((line, at) => {
      const from = line.indexOf('.stopPropagation()');
      if (from < 0) return [];
      // Of a key, by the last event named before it, and with no preventDefault() in the lines of its own block.
      const event = [...`${lines.slice(0, at).join('\n')}\n${line.slice(0, from)}`.matchAll(/Keyboard|Pointer|Mouse|Touch|Clipboard|Click|ContextMenu|Focus|Wheel/g)].at(-1)?.[0];
      const block = /^\s*\}/.test(line) ? at : lines.findLastIndex((other, n) => n < at && /^\s*\}/.test(other)) + 1;
      return event === 'Keyboard' && !lines.slice(block, at + 2).join('\n').includes('.preventDefault()') ? [`${file}:${at + 1}`] : [];
    });
    if (found.length !== (meant[file] ?? 0)) bare.push(...found);
  }
  assert.equal(bare.join('\n'), '', 'goesNoFurther(event) in parts.ts: React’s root may be the document, where the page listens too');
});
