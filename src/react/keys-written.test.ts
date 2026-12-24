// Every key the package's own menus and buttons write is a key the part answers, on a Mac and off one. Each part is
// mounted, its written keys are read (a menu's lines, and aria-keyshortcuts on its buttons), and each is pressed as that
// platform writes it. A key with no form off a Mac is not written there. The last test reads the sources, so that a key
// written later is walked too.
import { dom, contextMenu } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { act, createElement as h, useEffect, type ReactNode } from 'react';
import { BezierPad } from './bezier-pad.ts';
import { CanvasView } from './canvas-view.ts';
import { Card } from './card.ts';
import { ChoiceTurn } from './choice-turn.ts';
import { ColourPicker } from './colour-picker.ts';
import { ColourValue } from './colour-value.ts';
import { Chat } from './chat.ts';
import { ChatList } from './chat-list.ts';
import { Composer } from './composer.ts';
import { CommandPalette } from './command-palette.ts';
import { Confirm } from './confirm.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { CurveEditor } from './curve-editor.ts';
import { CurvesView } from './curves-view.ts';
import { Dialog } from './dialog.ts';
import { EaseRow } from './ease-row.ts';
import { Inspector } from './inspector.ts';
import { ariaKeys } from './key-format.ts';
import { US_SIGNS } from './key-names.ts';
import { defineKeys } from './key-table.ts';
import { KeysSheet } from './keys-sheet.ts';
import { Layers } from './layer-tree.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Markers } from './markers.ts';
import { Palette } from './palette.ts';
import { PictureField } from './picture-field.ts';
import { Popover } from './popover.ts';
import { ScenesView } from './scenes-view.ts';
import { SideNav } from './side-nav.ts';
import { SpringPad } from './spring-pad.ts';
import { StaggerPad } from './stagger-pad.ts';
import { Stops } from './stops.ts';
import { Suggestions } from './suggestions.ts';
import { TextField } from './text-field.ts';
import { Timeline } from './timeline.ts';
import { Toaster, useToast } from './toast.ts';
import { ToolRail } from './tool-rail.ts';
import { TransitionLane } from './transition-lane.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

const noop = (): void => {};
const Icon = (): ReactNode => h('svg');
const TRACKS = [{ id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' as const }, { id: 'b', t: 1, v: 50, ease: 'cubic-bezier(0.3, 0, 0.7, 1)' as const }, { id: 'c', t: 2, v: 100, ease: 'out' as const }] }];
const BAR = { kind: 'bar', id: 'bar', name: 'Title', hue: 1, from: 0, to: 2 };
const NODES = [{ id: 'a', kind: 't', name: 'Title' }, { id: 'g', kind: 't', name: 'Group', children: [{ id: 'b', kind: 't', name: 'Glow' }] }];
const OPTIONS = ['One', 'Two'].map((name) => ({ id: name, name, why: '', picture: () => null }));
const LIGHT = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 16 / 9, reading: 'sequence' as const, sequence: [[0, '#000000'], [1, '#ffffff']] as [number, string][], lights: ['a', 'b'].map((id, i) => ({ id, x: 0.3 + i * 0.3, y: 0.5, rx: 0.2, ry: 0.2, angle: 0, strength: 0.8 })) };

/** Says that something was done as it comes. */
function Told(): null {
  const toasts = useToast();
  useEffect(() => void toasts.show({ title: 'Glow deleted', undo: noop }), []);
  return null;
}
const NO_MENUS = defineMenus({ commands: { none: { label: 'None', run: noop } }, menus: { window: ['none'] }, window: 'window' });
/** A Timeline with a marker and a span that loops. */
const marked = (): ReactNode =>
  h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop, children: [h(Timeline.Ruler, { key: 'r' }), h(Markers, { key: 'm', markers: [{ id: 'm', t: 1.5, name: 'Lands' }], onMarkersCommit: noop, workArea: { from: 0.5, to: 1 }, onWorkAreaCommit: noop })] } as never);
const FILM = { scenes: ['a', 'b', 'c'].map((id, i) => ({ id, name: `Scene ${id}`, seconds: 2 + i })), open: 'b', acts: [{ id: 'one', name: 'One', first: 'a', last: 'b' }], onOpen: noop, onAdd: noop, onRename: noop, onDuplicate: noop, onRemove: noop, onSplit: noop, onLengthCommit: noop, onOrderCommit: noop };
const CHATS = { chats: [{ id: 'a', title: 'Opening', group: 'today' }, { id: 'b', title: 'Ending', group: 'today' }], groups: [], onOpen: noop, onNew: noop, onRename: noop, onDelete: noop, onPin: noop };
const chat = (more: object = {}): ReactNode => h(Chat, { title: 'Opening', housing: 'floating', onHousing: noop, onLarge: noop, onPlace: noop, composer: h(Composer, { onSend: noop }), children: null, ...more } as never);

type Stage = {
  part: string;
  /** The sources whose keys it walks. */
  files: string[];
  tree: () => ReactNode;
  /** What has the keyboard; and what the menu is opened on, when that is something else. */
  at: string;
  menu?: string;
  /** Its menu by ⇧ F10 (a graph's is read from where a press lands, and this small DOM lays nothing out). */
  keyboard?: true;
  /** Only its menu's keys: its buttons act on something else than what has the keyboard here. */
  menuOnly?: true;
  /** Where its buttons are read, when not in the whole page. */
  within?: string;
  /** After it is mounted, each time. */
  ready?: () => void;
  /** Opens its menu, where a press does and no right click. */
  open?: () => void;
};
const STAGES: Stage[] = [
  { part: 'EaseRow', files: ['ease-menu.ts'], at: '.pu-easerow__glyph', tree: () => h(EaseRow, { ease: 'out', onCommit: noop }) },
  { part: 'BezierPad', files: [], at: '.pu-bezierpad__handle', tree: () => h(BezierPad, { ease: 'out', onCommit: noop }) },
  { part: 'SpringPad', files: ['ease-menu.ts'], at: '.pu-springpad [role="slider"]', menu: '.pu-springpad__graph', tree: () => h(SpringPad, { ease: 'spring(0.6, 0.3)', onCommit: noop }) },
  { part: 'StaggerPad', files: ['stagger-pad.ts'], at: '.pu-staggerpad__bars', tree: () => h(StaggerPad, { value: { gap: 0.04, order: 'forward', pace: 'linear' }, count: 5, onCommit: noop }) },
  { part: 'StaggerPad, its curve', files: ['stagger-pad.ts'], at: '.pu-staggerpad .pu-bezierpad__handle', menu: '.pu-staggerpad .pu-bezierpad__pad', tree: () => h(StaggerPad, { value: { gap: 0.04, order: 'forward', pace: 'linear' }, count: 5, onCommit: noop }) },
  { part: 'CurveEditor', files: ['curve-editor.ts'], keyboard: true, at: '.pu-curves [data-pu-key]', tree: () => h(CurveEditor, { tracks: TRACKS, length: 2.4, fps: 24, defaultSelected: ['b'], onCommit: noop }) },
  { part: 'CurveEditor, its ground', files: ['curve-editor.ts'], at: '.pu-curves [data-pu-key]', menu: '.pu-curves__svg', tree: () => h(CurveEditor, { tracks: TRACKS, length: 2.4, fps: 24, onCommit: noop }) },
  { part: 'CurvesView in a Timeline', files: ['curve-editor.ts', 'timeline.ts', 'transport.ts'], keyboard: true, at: '.pu-curves [data-pu-key]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1.5, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }] } as never, h(Timeline.Ruler), h(Timeline.Transport, { playing: false, onPlay: noop, loop: false, onLoop: noop }), h(CurvesView, { tracks: TRACKS, defaultSelected: ['b'], onCommit: noop })) },
  { part: 'Timeline, a key', files: ['timeline-lines.ts', 'timeline.ts'], at: '[data-pu-key="b"]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], defaultSelected: ['b'], onKeysCommit: noop } as never) },
  { part: 'Timeline, a lane', files: ['timeline-lines.ts'], at: '[data-pu-key="b"]', menu: '[data-pu-lane]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop } as never) },
  { part: 'Timeline, a bar', files: ['timeline-lines.ts'], at: '[data-pu-key="b"]', menu: '[data-pu-bar]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [BAR, { kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop, children: [h(Timeline.Ruler, { key: 'r' })] } as never) },
  { part: 'Timeline, the ruler', files: ['timeline-lines.ts', 'timeline.ts'], at: '[data-pu-key="b"]', menu: '[data-pu-ruler]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [BAR, { kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop, children: [h(Timeline.Ruler, { key: 'r' })] } as never) },
  { part: 'Timeline, a name', menuOnly: true, files: ['timeline-lines.ts', 'timeline-rows.ts'], at: '[data-pu-name]', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 0.5, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop } as never) },
  { part: 'Timeline, a row’s diamond', files: ['timeline-rows.ts'], menuOnly: true, at: '[data-pu-name]', menu: '[data-pu-name] .pu-keyframe', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 1, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop } as never) },
  { part: 'Markers, a flag', files: ['markers.ts'], menuOnly: true, at: '.pu-markers__tab', tree: () => marked() },
  { part: 'Markers, the ruler', files: ['markers.ts', 'timeline-lines.ts'], menuOnly: true, at: '.pu-timeline__ruler', tree: () => marked() },
  { part: 'Transport in a Timeline', files: ['transport.ts'], at: '[data-pu-key="b"]', menu: 'none', tree: () => h(Timeline, { length: 2.4, fps: 24, time: 0.5, onTime: noop, rows: [{ kind: 'track', ...TRACKS[0]! }], onKeysCommit: noop, children: h(Timeline.Transport, { playing: false, onPlay: noop, loop: false, onLoop: noop }) } as never) },
  { part: 'Layers', files: ['layer-tree.ts', 'layer-row.ts'], at: '[role="treeitem"]', tree: () => h(Layers, { nodes: NODES, kinds: { t: { name: 'Text', icon: Icon, hue: 1 } }, selected: ['a'], onSelect: noop, onRename: noop, onHide: noop, onLock: noop, onDelete: noop, path: true } as never) },
  { part: 'Card', files: ['card.ts'], at: '.pu-card__press', tree: () => h(Card, { name: 'Box', picture: () => null, onOpen: noop, onRename: noop }) },
  { part: 'LibraryBrowser', files: ['library-browser.ts', 'library-tile.ts'], at: '[data-item]', tree: () => h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind: noop, items: [{ id: 'i', kind: 'k', name: 'Box', own: true }], renderPicture: () => null, onAdd: noop, onBookmark: noop, onRename: noop, onDelete: noop } as never) },
  { part: 'LibraryBrowser, a thing that is heard', files: ['library-tile.ts'], at: '[data-item]', tree: () => h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'k', label: 'Hums', plays: true }], kind: 'k', onKind: noop, items: [{ id: 'i', kind: 'k', name: 'Hum' }], renderPicture: () => null, onAdd: noop, onPlay: noop } as never) },
  { part: 'LibraryBrowser, its details, heard', files: ['library-details.ts'], at: '.pu-librarybrowser__details', within: ':is(.pu-librarybrowser__details, .pu-librarybrowser__detailsfoot)', ready: () => void answered(dom.document.querySelector('[data-item]')!, 'Shift+Space'), menu: 'none', tree: () => h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'k', label: 'Hums', plays: true }], kind: 'k', onKind: noop, items: [{ id: 'i', kind: 'k', name: 'Hum' }], renderPicture: () => null, onAdd: noop, onPlay: noop } as never) },
  { part: 'LibraryBrowser, its details', files: ['library-browser.ts', 'library-details.ts'], at: '.pu-librarybrowser__details', within: ':is(.pu-librarybrowser__details, .pu-librarybrowser__detailsfoot)', ready: () => void answered(dom.document.querySelector('[data-item]')!, 'Space'), menu: 'none', tree: () => h(LibraryBrowser, { open: true, onOpenChange: noop, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind: noop, items: [{ id: 'i', kind: 'k', name: 'Box', own: true }], renderPicture: () => null, onAdd: noop, onLike: noop, onBookmark: noop, onRename: noop, actions: () => [{ id: 'put', label: 'Put on', keys: '⌥ ⌘ P', onSelect: noop }] } as never) },
  { part: 'Lights, their ground', files: ['lights.ts'], at: '[data-light]', menu: '.pu-lights__ground', tree: () => h(Lights, { value: LIGHT, onInput: noop, onCommit: noop } as never) },
  { part: 'Lights', files: ['lights.ts'], at: '[data-light]', tree: () => h(Lights, { value: LIGHT, onInput: noop, onCommit: noop } as never) },
  { part: 'ListItem', files: ['list-item.ts'], at: '.pu-listitem__row', tree: () => h(ListItem.List, { label: 'L', order: ['a', 'b'], onMove: noop, children: ['a', 'b'].map((id) => h(ListItem, { key: id, id, label: id, onRemove: noop })) }) },
  { part: 'ValueRow', files: ['value-row.ts', 'keyframe.ts'], at: '[role="slider"]', menu: '.pu-value-row__name', tree: () => h(ValueRow, { label: 'Glow', look: 'track', value: 1, min: 0, max: 2, step: 1, resetValue: 0, keyed: 'none', onKey: noop, onCommit: noop }) },
  { part: 'TextField', files: [], at: '.pu-textfield__input', menu: 'none', tree: () => h(TextField, { label: 'T', value: 'x', expand: true, onCommit: noop }) },
  { part: 'ColourValue', files: ['colour-value.ts'], at: '.pu-colour-value [tabindex="0"], .pu-swatch', tree: () => h(ColourValue, { label: 'Fill', value: { value: '#112233' }, onCommit: noop, pickFromScreen: async () => false } as never) },
  { part: 'Stops', files: ['stops.ts'], at: '.pu-stops__stop[aria-selected="true"]', tree: () => h(Stops, { label: 'Fill', selected: 1, value: [[0, '#000000'], [0.5, '#808080'], [1, '#ffffff']], onCommit: noop }) },
  { part: 'ColourPicker', files: ['colour-panel.ts'], at: '.pu-popover [role="slider"]', menu: 'none', tree: () => h(ColourPicker, { value: { value: '#112233' }, open: true, onOpenChange: noop, onCommit: noop, pickFromScreen: async () => false } as never) },
  { part: 'ScenesView in a Timeline', files: ['scenes-view.ts', 'timeline.ts'], keyboard: true, at: '.pu-scenes__strip', tree: () => h(Timeline, { length: 3, fps: 24, time: 1, onTime: noop, rows: [] }, h(ScenesView, FILM)) },
  { part: 'ScenesView, an act', files: ['scenes-view.ts'], menuOnly: true, at: 'button.pu-scenes__act', tree: () => h(ScenesView, FILM) },
  { part: 'TransitionLane', files: ['transition-lines.ts'], menuOnly: true, keyboard: true, at: '[data-pu-join="a"]', tree: () => h(ScenesView, FILM, h(TransitionLane, { joins: [{ scene: 'a', kind: 'k', frames: 12, ease: 'in-out' }], kinds: [{ id: 'k', name: 'Dissolve' }], onJoinsCommit: noop, onCutCommit: noop, onPlay: noop })) },
  { part: 'Popover', files: ['popover.ts'], at: '#in', menu: 'none', tree: () => h(Popover, { label: 'P', title: 'P', open: true, children: h('button', { id: 'in', type: 'button' }) }) },
  { part: 'Inspector', files: ['inspector.ts'], at: '#row', menu: 'none', tree: () => h(Inspector, { subject: { kind: 'one', name: 'T' }, tabs: [{ id: 'a', label: 'A' }], tab: 'a', onTab: noop, search: { query: '', onQuery: noop }, children: h('button', { id: 'row', type: 'button' }) }) },
  { part: 'Chat', files: ['chat.ts', 'chat-parts.ts'], at: '.pu-chat .pu-composer__input', menu: '.pu-chat__head', tree: () => chat() },
  { part: 'Chat, folded', files: ['chat.ts', 'chat-parts.ts'], at: '.pu-chat .pu-composer__input', menu: 'none', tree: () => chat({ housing: 'folded', last: 'Done.' }) },
  { part: 'Chat, folded to its button', files: ['chat-button.ts'], at: '.pu-chatbutton', menu: '.pu-chatbutton', tree: () => chat({ housing: 'folded', foldTo: 'button' }) },
  {
    part: 'ChatList',
    files: ['chat-list.ts'],
    at: '.pu-chatlist__field',
    menu: '.pu-chatlist__row',
    tree: () => h(ChatList, CHATS),
    ready: () => {
      const field = dom.document.querySelector<HTMLElement>('.pu-chatlist__field')!;
      act(() => field.focus());
      act(() => void field.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'ArrowDown' })));
    },
  },
  { part: 'Composer', files: ['composer.ts'], at: '.pu-composer__input', menu: 'none', tree: () => h(Composer, { defaultValue: 'words', onSend: noop }) },
  { part: 'Composer, while an answer is made', files: ['composer.ts'], at: '.pu-composer__input', menu: 'none', tree: () => h(Composer, { working: true, onStop: noop, onSend: noop }) },
  { part: 'Suggestions', files: ['suggestions.ts'], at: '.pu-suggestions__chip', tree: () => h(Suggestions, { items: [{ id: 'a', text: 'Do it' }], onPick: noop, onDraft: noop, onDismiss: noop }) },
  { part: 'KeysSheet', files: ['keys-sheet.ts'], at: '.pu-keyssheet__close', menu: 'none', tree: () => h(KeysSheet, { open: true, onOpenChange: noop, table: defineKeys({ places: ['Anywhere'], everywhere: 'Anywhere', groups: ['Edit'], rows: [{ keys: '⌘ D', does: 'Duplicate', where: 'Anywhere', group: 'Edit' }] }) }) },
  { part: 'CanvasView, its zoom', files: ['canvas-zoom.ts'], at: '.pu-canvas', open: () => act(() => dom.document.querySelector<HTMLElement>('.pu-zoom')!.click()), tree: () => h(CanvasView, { frame: { width: 100, height: 100 }, selection: { x: 0, y: 0, w: 10, h: 10 }, children: h(CanvasView.Zoom) }) },
  { part: 'CanvasView, a guide', files: ['canvas-rulers.ts'], keyboard: true, at: '[data-guide]', tree: () => h(CanvasView, { frame: { width: 100, height: 100 }, rulers: true, guides: [{ id: 'a', axis: 'x', at: 50 }], onGuidesCommit: noop }) },
  { part: 'PictureField', files: ['picture-field.ts'], at: '.pu-picturefield__press', tree: () => h(PictureField, { label: 'Photo', value: { name: 'boat.png' }, onChoose: noop, onRemove: noop }) },
  { part: 'Dialog', files: ['dialog.ts'], at: '.pu-dialog', menu: '.pu-dialog__title', tree: () => h(ContextMenuProvider, { registry: NO_MENUS, children: h(Dialog, { open: true, title: 'T', onClose: noop }) }) },
  { part: 'CommandPalette', files: ['command-palette.ts'], at: '.pu-command__field', within: '.pu-command', menu: '.pu-command__row', tree: () => h(ContextMenuProvider, { registry: NO_MENUS, children: h(CommandPalette, { open: true, onOpenChange: noop }) }) },
  { part: 'Confirm', files: ['confirm.ts'], at: '.pu-dialog', menu: 'none', tree: () => h(Confirm, { open: true, title: 'T?', confirm: 'Yes', onAnswer: noop }) },
  { part: 'Toaster', files: ['toast.ts'], at: '.pu-toast .pu-iconbutton', menu: 'none', tree: () => h(Toaster, { children: h(Told) }) },
  { part: 'Palette', files: ['palette.ts'], at: '.pu-palette__list', menu: '.pu-palette__row', tree: () => h(Palette, { label: 'P', editable: true, value: ['a', 'b'].map((id) => ({ id, name: id, value: '#112233' })), onCommit: noop }) },
  { part: 'ChoiceTurn', files: ['choice-turn.ts'], at: '.pu-restoptions__option', tree: () => h(ChoiceTurn, { text: 'Two of them.', options: OPTIONS, onKeep: noop, onRefer: noop }) },
  { part: 'ChoiceTurn, Full screen', files: ['choice-turn.ts'], at: '.pu-choice__window .pu-restoptions__option', within: '.pu-choice__window', menu: 'none', tree: () => h(ChoiceTurn, { text: 'Two of them.', options: OPTIONS, full: true, onKeep: noop, onRefer: noop }) },
  { part: 'SideNav, a place', files: ['side-nav.ts'], at: '[data-place]', tree: () => h(SideNav, { label: 'S', current: 'a', groups: [{ id: 'g', items: [{ id: 'a', label: 'A', icon: Icon, onRename: noop }] }] }) },
  { part: 'ToolRail, a level down', files: ['tool-rail.ts'], menu: 'none', at: '.pu-toolrail__chip', ready: () => act(() => dom.document.querySelector<HTMLElement>('.pu-toolrail__chip')!.click()), tree: () => h(ToolRail, { label: 'T', tools: [{ id: 'a', label: 'A', icon: Icon, tools: [{ id: 'b', label: 'B', icon: Icon }] }], onPick: noop }) },
];

/** What is written and is no key, a press with ⌥: nothing is told of it as of a key. */
const GESTURES = ['⌥ Click', 'Alt Click'];
/** Files whose keys belong to someone else, or are walked by a test of their own. */
const ELSEWHERE: Record<string, string> = {
  'field-commands.ts': 'the browser’s own clipboard keys',
  'layers-rail.ts': 'the keys of Layers, which the application gives the unfolded tree',
  'rest-options.ts': '↵ is the option’s own press; ⌘ Z the application’s undo, which its button also does',
  'top-bar.ts': '⌘ S is the application’s save',
  'text-field.ts': '⇧ ↵: walked below, in the field',
  'editor-shell.ts': 'its keys are matched from the same string they are written from',
  'keys-sheet-messages.ts': 'no key: the sheet’s name, “Keys”',
};

/** `own`: written on something that is no button (a key of the Timeline): it is that thing's own key. A list says once the keys
 *  of whichever of its options has the keyboard. */
type Written = { what: string; tiles: string[]; aria: string | null; own?: number };

function read(stage: Stage): Written[] {
  const out: Written[] = [];
  if (!stage.menuOnly) for (const [i, el] of Array.from(dom.document.querySelectorAll(`${stage.within ?? ''} [aria-keyshortcuts]`)).entries()) {
    for (const aria of el.getAttribute('aria-keyshortcuts')!.split(' ')) out.push({ what: el.getAttribute('aria-label') ?? el.textContent ?? '', tiles: [], aria, ...(el.localName === 'button' || el.localName === 'input' || el.getAttribute('role') === 'listbox' ? {} : { own: i }) });
  }
  if (stage.menu === 'none') return out;
  const on = dom.document.querySelector<HTMLElement>(stage.menu ?? stage.at)!;
  if (stage.open) stage.open();
  else if (stage.keyboard) {
    act(() => on.focus());
    answered(on, 'Shift+F10');
  } else act(() => void contextMenu(on));
  const lines = Array.from(dom.document.querySelectorAll('.pu-menu__line'));
  assert.ok(lines.length > 0, `${stage.part}: its menu opens`);
  for (const line of lines) {
    const tiles = Array.from(line.querySelectorAll('.pu-key-tile')).map((t) => t.textContent ?? '');
    if (tiles.length) out.push({ what: line.querySelector('.pu-menu__word')?.textContent ?? '', tiles, aria: line.getAttribute('aria-keyshortcuts') });
  }
  return out;
}

/** Presses a key as aria-keyshortcuts names it, on a US keyboard, and says whether it was answered. */
function answered(target: Element, aria: string): boolean {
  const names = aria.split('+');
  const name = names.pop()!;
  const held = (m: string): boolean => names.includes(m);
  const typed = name === 'Plus' ? '+' : name === 'Space' ? ' ' : name;
  // A digit or a sign is typed by its key, the second one of a key with ⇧.
  const [place, signs] = Object.entries(US_SIGNS).find(([, two]) => two.includes(typed)) ?? [];
  const shift = held('Shift') || signs?.[1] === typed;
  const key = signs ? signs[shift ? 1 : 0]! : name.length === 1 && !shift ? name.toLowerCase() : typed;
  const code = place ?? (/^[A-Z]$/.test(name) ? `Key${name}` : name);
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, code, altKey: held('Alt'), ctrlKey: held('Control'), metaKey: held('Meta'), shiftKey: shift });
  // A button's own keys press it: the browser does that, not a handler.
  if (target.localName === 'button' && names.length === 0 && (key === 'Enter' || key === ' ')) return true;
  // Copy and paste may be answered by the browser's own clipboard event, which the key must be left to make: then the
  // part keeps the key from the application, and that is what is heard here.
  let reached = false;
  const heard = (): void => void (reached = true);
  dom.addEventListener('keydown', heard);
  act(() => void target.dispatchEvent(event));
  dom.removeEventListener('keydown', heard);
  return event.defaultPrevented || (/^(Control|Meta)\+[CV]$/.test(aria) && !reached);
}

const seen = new Map<string, Set<string>>();
/** What each part writes a key beside on a Mac: off one it writes a key there too, but for these. */
const onMac = new Map<string, string[]>();
const NO_FORM: Record<string, string[]> = { 'Timeline, a key': ['Copy easing', 'Paste easing'] };
before(() => {
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async () => undefined, readText: async () => 'linear' } });
});

for (const os of ['mac', 'windows'] as const)
  for (const stage of STAGES)
    test(`${stage.part}, ${os}: every key it writes, it answers`, async () => {
      dom.document.documentElement.setAttribute('data-os', os);
      const show = (): void => {
        mount(stage.tree());
        stage.ready?.();
      };
      show();
      const written = read(stage);
      assert.ok(written.length > 0, 'it writes some');
      if (os === 'mac') onMac.set(stage.part, written.map((w) => w.what));
      else {
        const here = written.map((w) => w.what);
        // One for one: a button and a line of one name each keep theirs.
        const lost = (onMac.get(stage.part) ?? []).filter((what) => {
          const i = here.indexOf(what);
          if (i >= 0) here.splice(i, 1);
          return i < 0;
        });
        assert.deepEqual(lost, NO_FORM[stage.part] ?? [], 'what it writes no key beside here');
      }
      for (const { what, tiles, aria, own } of written) {
        const said = `${what}: ${tiles.join(' ') || aria}`;
        if (GESTURES.includes(tiles.join(' '))) {
          assert.ok(aria === null, `${said}: no key`);
          continue;
        }
        if (os === 'mac' && aria) for (const f of stage.files) seen.set(f, (seen.get(f) ?? new Set()).add(aria));
        assert.ok(aria, `${said}: what is written is said too`);
        if (os === 'windows') assert.ok(!/[⌃⌘⌥⇧]/.test(tiles.join('')), `${said}: written as this platform writes it`);
        // Anew for each: one key's act (a row renamed, a search opened) is not in the next one's way.
        cleanup();
        dom.document.documentElement.setAttribute('data-os', os);
        show();
        const target = own === undefined ? dom.document.querySelector<HTMLElement>(stage.at)! : dom.document.querySelectorAll<HTMLElement>('[aria-keyshortcuts]')[own]!;
        act(() => target.focus());
        assert.ok(answered(target, aria), `${said} is not answered`);
        await act(async () => undefined);
      }
    });

test('⌃ ⌘ C off a Mac: the easing parts say Ctrl C, which they answer; the Timeline, whose Ctrl C copies the keys, writes no key', () => {
  for (const [part, want] of [['EaseRow', 'Ctrl C'], ['BezierPad', 'Ctrl C'], ['SpringPad', 'Ctrl C'], ['CurveEditor', 'Ctrl C'], ['Timeline, a key', '']] as const) {
    dom.document.documentElement.setAttribute('data-os', 'windows');
    const stage = STAGES.find((s) => s.part === part)!;
    mount(stage.tree());
    read(stage);
    const line = Array.from(dom.document.querySelectorAll('.pu-menu__line')).find((l) => l.querySelector('.pu-menu__word')!.textContent === 'Copy easing')!;
    assert.deepEqual([Array.from(line.querySelectorAll('.pu-key-tile')).map((t) => t.textContent).join(' '), line.getAttribute('aria-keyshortcuts')], [want, want ? 'Control+C' : null], part);
    assert.ok(want || line.querySelector('.pu-menu__keys') === null, 'nor the room of one');
    cleanup();
  }
});

test('no key is written in a source that these stages do not walk', () => {
  const dir = new URL('./', import.meta.url);
  const missed: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts') && !f.includes('.test'))) {
    if (file in ELSEWHERE) continue;
    const text = readFileSync(new URL(file, dir), 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
    const keys = new Set<string>();
    for (const m of text.matchAll(/\bkeys: '([^']+)'/g)) keys.add(m[1]!);
    for (const m of text.matchAll(/'((?:[⌃⌥⇧⌘] )+(?:F\d+|[^\s'])|F9)'/g)) if (file === 'timeline-lines.ts' || file === 'layer-row.ts' || file === 'ease-menu.ts') keys.add(m[1]!);
    // A grip's ⌥ ↑ and ⌥ ↓ are written as one.
    for (const k of [...keys].flatMap((one) => (one === '⌥ ↑ ↓' ? ['⌥ ↑', '⌥ ↓'] : [one]))) {
      const aria = ariaKeys(k, 'mac');
      if (!GESTURES.includes(k) && !(aria && seen.get(file)?.has(aria))) missed.push(`${file}: ${k}`);
    }
  }
  assert.deepEqual(missed, []);
});
