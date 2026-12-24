// A part drawn again listens as it did: no element of it has a listener more than after the first drawing (one more each
// time, and a move of the pointer runs them all: a page grows slow by being used), and the ref a page gives a part is taken
// once and let go once, by the cleanup it gives back where it has one.
import { dom, frame, pointer } from './dom.test-helper.ts';
import { cleanup, mount, sizeAll } from './render.test-helper.ts';
import { measure } from './frame.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, lazy, startTransition, StrictMode, Suspense, useState, type ReactElement, type ReactNode, type Ref } from 'react';
import { Angle } from './angle.ts';
import { Badge } from './badge.ts';
import { Beats } from './beats.ts';
import { BezierPad } from './bezier-pad.ts';
import { Button } from './button.ts';
import { CanvasView } from './canvas-view.ts';
import { Card } from './card.ts';
import { Chips } from './chips.ts';
import { ChoiceTurn } from './choice-turn.ts';
import { ColourPicker } from './colour-picker.ts';
import { ColourValue } from './colour-value.ts';
import { CommandPalette } from './command-palette.ts';
import { CurveEditor } from './curve-editor.ts';
import { CurvesView } from './curves-view.ts';
import { Dial } from './dial.ts';
import { Dialog } from './dialog.ts';
import { EaseGlyph } from './ease-glyph.ts';
import { EaseLibrary } from './ease-library.ts';
import { EaseRow } from './ease-row.ts';
import { EditorShell } from './editor-shell.ts';
import { EmptyState } from './empty-state.ts';
import { Focus } from './focus-point.ts';
import { FoldStrip } from './fold-strip.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { createBoxHitTest } from './hit-test.ts';
import { IconButton } from './icon-button.ts';
import { Inspector } from './inspector.ts';
import { InspectorRail } from './inspector-rail.ts';
import { JobRows } from './job-rows.ts';
import { Keyframe } from './keyframe.ts';
import { PLAIN_LOOKS } from '../looks/plain-looks.ts';
import { iconByName } from './icon-by-name.ts';
import { Label } from './label.ts';
import { Plate } from './plate.ts';
import { Layers } from './layer-tree.ts';
import { LayersRail } from './layers-rail.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Lights } from './lights.ts';
import { ListItem, ListItems } from './list-item.ts';
import { Markers } from './markers.ts';
import { Menu } from './menu.ts';
import { Minimap } from './minimap.ts';
import { Pair } from './pair.ts';
import { Palette } from './palette.ts';
import { Panel } from './panel.ts';
import { PanelGroup } from './panel-group.ts';
import { PictureField } from './picture-field.ts';
import { PlainLights } from './plain-lights.ts';
import { Popover } from './popover.ts';
import { ProgressRing } from './progress-ring.ts';
import { ReadinessBadge } from './readiness-badge.ts';
import { ReadinessList } from './readiness-list.ts';
import { createReadiness } from './readiness-store.ts';
import { RestOptions } from './rest-options.ts';
import { ScenesView } from './scenes-view.ts';
import { Scrollbars } from './scrollbars.ts';
import { Section } from './section.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { SelectionBox } from './selection-box.ts';
import { Sheet } from './sheet.ts';
import { SideNavShell } from './side-nav-shell.ts';
import { SideNav } from './side-nav.ts';
import { SpringPad } from './spring-pad.ts';
import { StaggerPad } from './stagger-pad.ts';
import { Steps } from './steps.ts';
import { Stops } from './stops.ts';
import { Swatch } from './swatch.ts';
import { TabBar } from './tab-bar.ts';
import { Tabs } from './tabs.ts';
import { Talk } from './talk.ts';
import { Textarea, TextField } from './text-field.ts';
import { StyleTiles } from './style-tiles.ts';
import { Tiles } from './tiles.ts';
import { Timeline } from './timeline.ts';
import { Checkbox, Switch } from './toggle.ts';
import { ToolRail } from './tool-rail.ts';
import { Tooltip } from './tooltip.ts';
import { TransitionLane } from './transition-lane.ts';
import { TopBar } from './top-bar.ts';
import { usePointerDrag } from './use-pointer-drag.ts';
import { joinRefs } from './parts.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';
import { Value } from './value.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
});

/** The listeners each element has now, by what is listened to. A removal of what was never added counts for nothing. */
function listening(): (el: EventTarget) => Record<string, number> {
  const live = new WeakMap<EventTarget, { type: string; listener: unknown; capture: boolean }[]>();
  // Where this DOM really has them: its own EventTarget is not the one its elements are made from.
  let proto = Object.getPrototypeOf(dom.document.createElement('i')) as EventTarget;
  while (!Object.hasOwn(proto, 'addEventListener')) proto = Object.getPrototypeOf(proto);
  const { addEventListener: add, removeEventListener: remove } = proto;
  const captures = (options: unknown): boolean => (typeof options === 'boolean' ? options : Boolean((options as { capture?: boolean } | undefined)?.capture));
  const at = (target: EventTarget, type: string, listener: unknown, options: unknown): number =>
    (live.get(target) ?? []).findIndex((one) => one.type === type && one.listener === listener && one.capture === captures(options));
  proto.addEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    if (listener && at(this, type, listener, options) < 0) live.set(this, [...(live.get(this) ?? []), { type, listener, capture: captures(options) }]);
    return add.call(this, type, listener as EventListener, options as AddEventListenerOptions);
  } as EventTarget['addEventListener'];
  proto.removeEventListener = function (this: EventTarget, type: string, listener: unknown, options?: unknown) {
    const found = at(this, type, listener, options);
    if (found >= 0) live.get(this)!.splice(found, 1);
    return remove.call(this, type, listener as EventListener, options as EventListenerOptions);
  } as EventTarget['removeEventListener'];
  undo.push(() => {
    proto.addEventListener = add;
    proto.removeEventListener = remove;
  });
  return (el) => {
    const out: Record<string, number> = {};
    for (const { type } of live.get(el) ?? []) out[type] = (out[type] ?? 0) + 1;
    return out;
  };
}

const on = (): void => undefined;
const Icon = (): ReactNode => h('svg');
const picture = (): ReactNode => h('i');
type Props = Record<string, unknown>;
const ease = { ease: 'cubic-bezier(0.3, 0, 0.2, 1)', onCommit: on };
const value = { min: 0, max: 100, step: 1, resetValue: 0, onCommit: on, onInput: on };
const LIGHTS = { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 1.78, reading: 'sequence', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [{ id: 'a', x: 0.6, y: 0.33, rx: 0.5, ry: 0.3, angle: 0, strength: 0.8 }, { id: 'b', x: 1.2, y: 0.67, rx: 0.4, ry: 0.25, angle: 30, strength: 0.7 }] };
const KINDS = { t: { name: 'Text', icon: Icon, hue: 1 } };
const NODES = [{ id: 'g', kind: 't', name: 'Group', children: [{ id: 'a', kind: 't', name: 'Title' }] }];
const TABS = [{ id: 'a', label: 'Design' }, { id: 'b', label: 'Motion' }];
const NEEDED = createReadiness();
NEEDED.set({ id: 'f', kind: 'font', name: 'Sans One', state: 'failed', reason: 'The server did not answer' });
const OPTIONS = [{ id: 'o', name: 'Dusk', why: 'Softer', picture: h('i') }, { id: 'p', name: 'Noon', why: 'Harder', picture: h('i') }];

/** What stands on a timeline's moments, in one. */
const moments = (n: number, part: ReactElement): ReactElement =>
  h(Timeline, { length: 2, fps: 24, time: n / 24, onTime: () => on(), rows: [{ kind: 'bar', id: 'title', name: 'Title', hue: 1, from: 0, to: 2 }] } as never, h(Timeline.Ruler), part);

/** Every part that gives a page its element, by name: drawn for the `n`th time, with functions of its own each time. */
const PARTS: Record<string, (n: number, ref: Ref<never>) => ReactElement> = {
  Angle: (n, ref) => h(Angle, { label: 'Turn', value: n, resetValue: 0, onCommit: () => on(), ref } as never),
  Badge: (n, ref) => h(Badge, { children: `${n}`, ref } as never),
  Beats: (n) => moments(n, h(Beats, { tempo: { bpm: 100 + n, first: 0, perBar: 4 }, cuts: [{ t: n / 24, label: 'cut in' }] } as never)),
  BezierPad: (_, ref) => h(BezierPad, { ...ease, onInput: () => on(), ref } as never),
  Button: (n, ref) => h(Button, { onClick: () => on(), ref, children: `Save ${n}` } as never),
  CanvasView: (n, ref) =>
    h(CanvasView, {
      frame: { width: 1600, height: 900 },
      label: `Picture ${n}`,
      ref,
      children: h(SelectionBox, { hit: createBoxHitTest([{ id: 'a', box: { x: 100 + n, y: 100, w: 400, h: 200 } }]), selected: ['a'], turn: true, onSelect: () => on(), onInput: () => on(), onCommit: () => on() }),
    } as never),
  Card: (n, ref) => h(Card, { name: `Item ${n}`, picture, ref } as never),
  Checkbox: (n, ref) => h(Checkbox, { label: 'Loop', value: n % 2 === 0, onCommit: () => on(), ref } as never),
  Chips: (n, ref) => h(Chips, { label: 'Kinds', multiple: true, value: [], options: [{ value: 'a', label: 'Text', count: n }, { value: 'b', label: 'Lines' }], onCommit: () => on(), ref } as never),
  ChoiceTurn: (n) => h(ChoiceTurn, { text: `Three, by light ${n}`, options: OPTIONS, onKeep: () => on(), onPreview: () => on() } as never),
  ColourPicker: (n, ref) => h(ColourPicker, { inline: true, open: true, onOpenChange: on, value: { value: `#2030${10 + n}` }, onCommit: () => on(), ref } as never),
  ColourValue: (n, ref) => h(ColourValue, { label: 'Tint', value: { value: `#2030${10 + n}` }, onCommit: () => on(), ref } as never),
  CommandPalette: (n) => h(CommandPalette, { open: true, onOpenChange: () => on(), registry: null, sources: [{ id: 's', title: 'Layers', find: () => [{ id: 'a', label: `Glow ${n}`, icon: Icon, run: () => on() }] }], recent: ['a'], trailing: () => null } as never),
  CurveEditor: (_, ref) => h(CurveEditor, { tracks: [{ id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'out' }] }], length: 2, fps: 24, onCommit: () => on(), ref } as never),
  Dial: (n, ref) => h(Dial, { label: 'Glow', value: n, ...value, onCommit: () => on(), ref } as never),
  Dialog: (n, ref) => h(Dialog, { open: true, onOpenChange: () => on(), title: `Item ${n}`, children: 'words', ref } as never),
  EaseGlyph: (_, ref) => h(EaseGlyph, { ease: 'out', label: 'Out', ref } as never),
  EaseLibrary: (_, ref) => h(EaseLibrary, { onPick: () => on(), ref } as never),
  EaseRow: (_, ref) => h(EaseRow, { ...ease, onCommit: () => on(), ref } as never),
  EditorShell: (_, ref) => h(EditorShell, { ref, children: h('p', null, 'x') } as never),
  EmptyState: (n, ref) => h(EmptyState, { title: `Nothing ${n}`, ref } as never),
  Focus: (n, ref) => h(Focus, { picture: null, ratio: 1.6, value: { x: 0.5, y: n / 100, crop: { left: 0.2, top: 0.2, right: 0.8, bottom: 0.8 } }, onInput: () => on(), onCommit: () => on(), ref } as never),
  FoldStrip: (n) => h(FoldStrip, { length: 2, fps: 24, time: n / 24, onTime: () => on() } as never),
  FontPicker: (_, ref) => h(FontPicker, { label: 'Font', families: [{ family: 'Sans One' }], value: 'Sans One', onCommit: () => on(), ref } as never),
  Frame: (n, ref) => h(Frame, { title: `Picture ${n}`, onView: () => on(), ref } as never),
  Handle: (n, ref) => h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', x: n / 100, y: 0.5, label: 'Glow', onInput: () => on(), onCommit: () => on(), ref } as never)),
  IconButton: (n, ref) => h(IconButton, { icon: Icon, label: `Play ${n}`, onClick: () => on(), ref } as never),
  Inspector: (n, ref) => h(Inspector, { subject: { kind: 'one', name: `Title ${n}` }, tabs: TABS, tab: 'a', onTab: () => on(), children: 'rows', ref } as never),
  InspectorRail: (n, ref) => h(InspectorRail, { subject: { kind: 'one', name: `Title ${n}` }, tabs: TABS, renderTab: () => null, onOpen: () => on(), ref } as never),
  JobRows: (n) => h(JobRows, { jobs: [{ id: 'j', title: 'Boats', state: 'making', progress: n / 40 }, { id: 'k', title: `Sea ${n}`, state: 'failed', action: 'Again' }], onStop: () => on(), onAction: () => on() } as never),
  Keyframe: (n, ref) => h(Keyframe, { state: n % 2 ? 'none' : 'here', label: 'Glow', onToggle: () => on(), ref } as never),
  Label: (n, ref) => h(Label, { look: PLAIN_LOOKS[0]!.look, iconFor: iconByName, onClick: () => on(), children: `Try ${n}`, ref } as never),
  Layers: (_, ref) => h(Layers, { nodes: NODES, kinds: KINDS, selected: ['g'], onSelect: () => on(), onMove: () => on(), onRename: () => on(), ref } as never),
  LayersRail: (_, ref) => h(LayersRail, { nodes: NODES, kinds: KINDS, selected: [], onSelect: () => on(), onOpen: () => on(), ref } as never),
  LibraryBrowser: (n) => h(LibraryBrowser, { open: true, onOpenChange: on, kinds: [{ id: 'k', label: 'Boxes' }], kind: 'k', onKind: on, items: [{ id: 'i', kind: 'k', name: `Box ${n}` }], renderPicture: () => null, onAdd: () => on() } as never),
  Lights: (n, ref) => h(Lights, { value: { ...LIGHTS, turn: n }, selected: ['a'], onSelect: () => on(), onInput: () => on(), onCommit: () => on(), ref } as never),
  ListItem: (n, ref) => h(ListItems, { label: 'Lights', order: ['a', 'b'], selected: ['b'], onMove: () => on() } as never, h(ListItem, { key: 'a', id: 'a', label: `Light ${n}`, ref } as never), h(ListItem, { key: 'b', id: 'b', label: 'Light 2', onRemove: () => on() } as never)),
  Markers: (n, ref) => moments(n, h(Markers, { markers: [{ id: 'm', t: n / 24, name: 'Lands' }], workArea: { from: 0.5, to: 1 + n / 100 }, onMarkersCommit: () => on(), onWorkAreaCommit: () => on(), ref } as never)),
  Menu: (n) => h(Menu, { label: 'More', open: true, onOpenChange: on, items: [{ id: 'a', label: `Reset ${n}`, onSelect: on }], trigger: h('button', { type: 'button' }, 'More') } as never),
  Minimap: (n) => h(Minimap, { spans: [{ id: 'x', from: 0, to: 2 }], length: 8, view: { from: n / 24, to: 4 }, onView: () => on() } as never),
  Pair: (n, ref) => h(Pair, { label: 'Size', value: [40 + n, 50], sides: [{ label: 'Width', prefix: 'W', step: 1, resetValue: 1 }, { label: 'Height', prefix: 'H', step: 1, resetValue: 1 }], onCommit: () => on(), ref } as never),
  Palette: (n, ref) => h(Palette, { value: [{ id: 'a', name: `Sky ${n}`, value: '#3cb4c8' }, { id: 'b', name: 'Wheat', value: '#e8d5b0' }], onCommit: () => on(), ref } as never),
  Plate: (n, ref) => h(Plate, { look: PLAIN_LOOKS[0]!.look, children: `Pro ${n}`, ref } as never),
  Panel: (n, ref) => h(Panel, { id: 'p', title: `Light ${n}`, children: 'rows', ref } as never),
  PanelGroup: (n, ref) =>
    h(PanelGroup, {
      label: 'Workspace',
      ref,
      children: [
        h(Panel, { key: 'l', id: 'layers', title: `Layers ${n}`, dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'rows' }),
        h(PanelGroup.Fill, { key: 'f', label: 'Picture', children: 'picture' }),
        h(Panel, { key: 'i', id: 'inspector', title: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264 }, children: 'rows' }),
      ],
    } as never),
  PictureField: (n, ref) => h(PictureField, { label: 'Photo', value: { name: `boat ${n}.png` }, onChoose: () => on(), ref } as never),
  PlainLights: (n, ref) => h(PlainLights, { value: { ...LIGHTS, turn: n }, ratio: 1.78, ref } as never),
  Popover: (n, ref) => h(Popover, { label: 'Key', open: true, onOpenChange: on, trigger: h('button', { type: 'button' }, 'Key'), children: `words ${n}`, ref } as never),
  ProgressRing: (n) => h(ProgressRing, { value: n / 40, label: 'Export' } as never),
  ReadinessBadge: (n) => h(ReadinessBadge, { store: NEEDED, rest: `Saved ${n}`, onOpen: () => on() } as never),
  ReadinessList: (n) => h(ReadinessList, { store: NEEDED, kinds: { font: { name: 'Font', plural: `Fonts ${n}` } }, anchor: { x: 10, y: 10 }, onPick: () => on(), onRetry: () => on(), onClose: () => on() } as never),
  RestOptions: (n, ref) => h(RestOptions, { label: 'Others', options: [{ id: 'o', name: `Item ${n}`, why: 'Softer', picture: h('i') }], onKeep: () => on(), ref } as never),
  ScenesView: (n, ref) => h(Timeline, { length: 4, fps: 24, time: n / 24, onTime: () => on(), rows: [] } as never, h(ScenesView, { scenes: [{ id: 'a', name: `The harbour ${n}`, seconds: 4 }, { id: 'b', name: 'Out at sea', seconds: 0.2 }, { id: 'c', name: 'Home', seconds: 12 }], open: 'a', onOpen: () => on(), onLengthCommit: () => on(), onOrderCommit: () => on(), acts: [{ id: 'one', name: 'Away', first: 'a', last: 'b' }], ref } as never, h(Minimap))),
  Scrollbars: (n) => h('div', null, h(Scrollbars), h('div', { 'data-wheel': 'x' }, `Strip ${n}`)),
  Section: (n, ref) => h(Section, { title: `Glow ${n}`, children: 'rows', ref } as never),
  Segmented: (_, ref) => h(Segmented, { label: 'Fit', value: 'fill', options: ['fill', 'crop'], onCommit: () => on(), ref } as never),
  Select: (_, ref) => h(Select, { label: 'Weight', value: 'm', options: [{ value: 'm', label: 'Medium' }], onCommit: () => on(), ref } as never),
  Sheet: (n, ref) => h(Sheet, { open: true, onOpenChange: () => on(), title: `Size ${n}`, children: 'rows', ref } as never),
  SideNav: (n, ref) => h(SideNav, { label: 'Studio', current: 'a', groups: [{ id: 'g', label: 'Places', items: [{ id: 'a', label: `Start ${n}`, href: '#a' }, { id: 'b', label: 'Drafts', icon: Icon, onRename: () => on() }], add: { label: 'New', onAdd: () => on() } }], menu: [{ id: 'm', label: 'Sort', onSelect: () => on() }], onNavigate: () => on(), ref } as never),
  SideNavShell: (n, ref) => h(SideNavShell, { side: h('p', null, `Side ${n}`), phone: h('p', null, 'Bar'), children: 'main', ref } as never),
  SpringPad: (_, ref) => h(SpringPad, { ease: 'spring(0.6, 0.3)', onInput: () => on(), onCommit: () => on(), ref } as never),
  StaggerPad: (n, ref) => h(StaggerPad, { value: { gap: 0.05 + n / 1000, order: 'forward', pace: 'in' }, count: 5, onInput: () => on(), onCommit: () => on(), ref } as never),
  Steps: (n, ref) => h(Steps, { steps: [{ id: 's', label: `Drew ${n} of 40`, state: 'now' }], onStop: () => on(), ref } as never),
  Stops: (n, ref) => h(Stops, { label: 'Colours', value: [[0, '#101418'], [0.5, `#d246${10 + n}`], [1, '#f0c04a']], onInput: () => on(), onCommit: () => on(), ref } as never),
  CurvesView: (n) => h(Timeline, { length: 3, fps: 24, time: n / 24, onTime: () => on(), rows: [] } as never, h(Timeline.Ruler), h(CurvesView, { tracks: [{ id: 'o', name: `Opacity ${n}`, unit: '%', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1.5, v: 100, ease: 'out' }] }], onCommit: () => on() } as never)),
  TransitionLane: (n) => h(ScenesView, { scenes: [{ id: 'a', name: `The harbour ${n}`, seconds: 4 }, { id: 'b', name: 'Home', seconds: 12 }], open: 'a', onOpen: () => on() } as never, h(TransitionLane, { joins: [{ scene: 'a', kind: 'k', frames: 12, ease: 'in-out' }], kinds: [{ id: 'k', name: 'Dissolve' }], onJoinsCommit: () => on() } as never)),
  Swatch: (n, ref) => h(Swatch, { value: '#3cb4c8', label: `Half ${n}`, onClick: () => on(), ref } as never),
  TabBar: (n, ref) => h(TabBar, { value: 'a', items: [{ id: 'a', label: 'Start', icon: Icon, badge: n }, { id: 'b', label: 'Drafts', icon: Icon, href: '#b' }], onSelect: () => on(), ref } as never),
  Tabs: (_, ref) => h(Tabs, { label: 'Parts', tabs: TABS, value: 'a', onChange: () => on(), ref } as never),
  Talk: (n, ref) => h(Talk, { turns: [{ kind: 'said', id: 's', text: 'Make it calmer' }, { kind: 'answer', id: 'a', by: 'Kit', state: 'done', text: `Done ${n}`, undoable: true }], onUndo: () => on(), ref } as never),
  TextField: (n, ref) => h(TextField, { label: 'Name', value: `Frame ${n}`, onCommit: () => on(), ref } as never),
  Textarea: (n, ref) => h(Textarea, { label: 'Caption', value: `Two ${n}`, onCommit: () => on(), ref } as never),
  StyleTiles: (n, ref) => h(StyleTiles, { label: 'Style', value: 'a', items: [{ id: 'a', name: `Style ${n}`, group: 'x' }, { id: 'b', name: 'Style 2', group: 'y' }], groups: [{ id: 'x', name: 'Big' }, { id: 'y', name: 'Small' }], search: true, more: { count: 9, onOpen: () => on() }, render: (item: { name: string }) => item.name, onCommit: () => on(), ref } as never),
  Tiles: (n, ref) => h(Tiles, { label: 'Colour', value: 'a', items: [{ id: 'a', name: `Item ${n}` }, { id: 'b', name: 'Item 2' }], onCommit: () => on(), ref } as never),
  Timeline: (n, ref) =>
    h(Timeline, { length: 2, fps: 24, time: n / 24, onTime: () => on(), rows: [{ kind: 'bar', id: 'title', name: 'Title', hue: 1, from: 0, to: 2 }, { kind: 'track', id: 'o', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }] }], onKeysCommit: () => on(), ref } as never, h(Timeline.Ruler), h(Timeline.Playhead), h(Timeline.Transport, { playing: false, onPlay: () => on() } as never)),
  ToolRail: (n, ref) => h(ToolRail, { label: 'Text tools', tools: [{ id: 'a', label: `Size ${n}`, icon: Icon }, { id: 'b', label: 'Effects', icon: Icon, tools: [{ id: 'c', label: 'Glow', icon: Icon }] }], onPick: () => on(), ref } as never),
  Tooltip: (n, ref) => h(Tooltip, { label: `Glow ${n}`, children: h('button', { type: 'button', ref } as never, 'Glow') } as never),
  TopBar: (n) => h(TopBar, { title: `Film ${n}`, menu: [], onRename: () => on(), add: { onAdd: () => on() } } as never),
  Switch: (n, ref) => h(Switch, { label: 'Loop', value: n % 2 === 0, onCommit: () => on(), ref } as never),
  ValueRange: (n, ref) => h(ValueRange, { label: 'Levels', value: [n, 70], min: 0, max: 100, step: 1, resetValue: [0, 100], onCommit: () => on(), ref } as never),
  ValueRow: (n, ref) => h(ValueRow, { label: 'Glow', look: 'track', value: n, ...value, onCommit: () => on(), ref } as never),
  Value: (n, ref) => h(Value, { label: 'Width', prefix: 'W', value: n, ...value, onCommit: () => on(), ref } as never),
};

/** The parts that take no ref. */
const NO_REF = ['Beats', 'ChoiceTurn', 'ColourPicker', 'CommandPalette', 'CurvesView', 'FoldStrip', 'JobRows', 'LibraryBrowser', 'Menu', 'Minimap', 'ProgressRing', 'ReadinessBadge', 'ReadinessList', 'Scrollbars', 'TopBar', 'TransitionLane'];
const said = (el: Element): string => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
const TIMES = 20;

/** The part on a page, and what draws the page again. */
async function drawn(name: string, ref?: Ref<never>): Promise<{ again(): void; unmount(): void }> {
  undo.push(sizeAll('pu-frame__picture', 400, 225), measure('pu-group', 1440, 800), measure('pu-canvas', 800, 450));
  let next: () => void = on;
  function Page(): ReactNode {
    const [n, set] = useState(1);
    next = () => set((was) => was + 1);
    return PARTS[name]!(n, ref as Ref<never>);
  }
  const m = mount(h(Page));
  await act(async () => frame());
  return { again: () => act(() => next()), unmount: m.unmount };
}

/** An element of the part whose drag is heard on it: what the count has to see, or it says nothing. */
const DRAGGED: Record<string, string> = { CanvasView: '.pu-canvas', Handle: '.pu-handle', PanelGroup: '.pu-dock__edge', Focus: '.pu-focuspoint__body', Lights: '.pu-lights__ground', Dial: '.pu-dial__ruler' };

for (const name of Object.keys(PARTS)) {
  test(`${name}, drawn ${TIMES} times more: every element listens as it did after the first`, async () => {
    const heard = listening();
    const page = await drawn(name);
    const first = [...dom.document.body.querySelectorAll('*')].map((el) => [el, heard(el)] as const);
    if (DRAGGED[name]) assert.ok(heard(dom.document.querySelector(DRAGGED[name])!).pointerdown, DRAGGED[name]);
    for (let i = 0; i < TIMES; i += 1) page.again();
    await act(async () => frame());
    for (const [el, had] of first) if (el.isConnected) assert.deepEqual(heard(el), had, said(el));
  });

  test(`${name}: the page's own ref is given its element once, and lets go of it as it asked to, once`, async () => {
    const told: string[] = [];
    // One function for the page's life, which gives back what lets go: React then never says null.
    const page = await drawn(name, ((el: Element | null) => {
      told.push(el ? 'taken' : 'null');
      return () => void told.push('let go');
    }) as Ref<never>);
    for (let i = 0; i < TIMES; i += 1) page.again();
    const kept = told.splice(0);
    page.unmount();
    const has = !NO_REF.includes(name);
    assert.deepEqual([kept, told], has ? [['taken'], ['let go']] : [[], []]);
  });
}

test('refs joined: the same one for the same refs; each lets go by its own cleanup, or by null where it gave none', () => {
  const [object, other] = [{ current: null as Element | null }, { current: null as Element | null }];
  const told: string[] = [];
  const plain = (el: Element | null): void => void told.push(`plain ${el?.id ?? 'null'}`);
  const tidy = (el: Element | null) => (told.push(`tidy ${el?.id ?? 'null'}`), () => void told.push('tidied'));
  const one = joinRefs<Element | null>(object, plain, undefined, tidy);
  assert.ok(joinRefs<Element | null>(object, null as never, plain, tidy) === one);
  for (const refs of [[object, plain], [object, tidy, plain], [other, plain, tidy]]) assert.ok(joinRefs<Element | null>(...refs) !== one);
  const a = dom.document.createElement('i');
  a.id = 'a';
  const off = one(a) as () => void;
  assert.ok(object.current === a);
  assert.deepEqual(told.splice(0), ['plain a', 'tidy a']);
  off();
  assert.equal(object.current, null);
  assert.deepEqual(told, ['plain null', 'tidied']);
});

/** The ways a page joins the drag's ref with its own by hand, a new function at each draw. */
const BY_HAND: Record<string, (ref: (el: HTMLElement | null) => unknown) => Ref<HTMLElement>> = {
  'which gives back what lets go': (ref) => (el) => ref(el) as () => void,
  'which forgets to': (ref) => (el) => void ref(el),
};
for (const strict of [false, true])
  for (const [how, byHand] of Object.entries(BY_HAND))
    test(`a drag's ref in a page's own ${how}, drawn at every move${strict ? ' (strict mode)' : ''}: one drag, each move heard once`, async () => {
      const heard = listening();
      const told: string[] = [];
      let show: (on: boolean) => void = on;
      function Probe(): ReactNode {
        const [x, setX] = useState(0);
        const [shown, setShown] = useState(true);
        show = setShown;
        const drag = usePointerDrag<HTMLElement>({
          onStart: () => void told.push('start'),
          onMove: (at) => (told.push(`${at.dx}`), setX(at.dx)),
          onEnd: (_, moved) => void told.push(moved ? 'end' : 'press'),
          onCancel: () => void told.push('cancel'),
        });
        return shown ? h('div', { ref: byHand(drag.ref), 'data-x': x, style: { touchAction: 'none' } } as never) : null;
      }
      const m = mount(strict ? h(StrictMode, null, h(Probe)) : h(Probe));
      const box = m.find('[data-x]')!;
      const move = async (x: number): Promise<void> => {
        await act(async () => {
          pointer(box, 'pointermove', x);
          await frame();
        });
      };
      await act(async () => pointer(box, 'pointerdown', 10));
      for (const x of [20, 30, 40]) await move(x);
      assert.equal(box.dataset.x, '30');
      await act(async () => pointer(box, 'pointerup', 40));
      assert.deepEqual(told.splice(0), ['start', '10', '20', '30', 'end']);
      assert.deepEqual(heard(box), { pointerdown: 1, pointermove: 1, pointerup: 1, pointercancel: 1, lostpointercapture: 1 });
      if (how.includes('forgets')) return;
      // Gone from the page under the hand, the part that asked still there: it is told once, and nothing hears that hand more.
      const watched = attachedListeners();
      undo.push(watched.stop);
      await act(async () => pointer(box, 'pointerdown', 10));
      await move(30);
      assert.ok(watched.byType()['window pointermove']);
      await act(async () => show(false));
      assert.deepEqual(watched.byType(), {});
      assert.deepEqual(told, ['start', '20', 'cancel']);
    });

/** Parts with a drag on an element of their own, by where the hand takes it: each tells how the drag ended, and nothing else. */
const TAKEN: Record<string, [at: string, part: (end: (how: string) => void, value: unknown, set: (value: never) => void) => ReactElement]> = {
  'a drag of a page’s own': ['[data-own]', (end) => h(Own, { end })],
  Handle: ['.pu-handle', (end, v, set) => h(Frame, { title: 'Glow' }, h(Handle, { kind: 'point', label: 'Glow', x: 0.5, y: 0.5, ...(v as object), onInput: set, onCommit: () => end('commit'), onCancel: () => end('cancel') } as never))],
  Focus: ['.pu-focuspoint__body', (end, v, set) => h(Focus, { picture: null, ratio: 1.6, value: v ?? { x: 0.5, y: 0.5, crop: { left: 0.2, top: 0.2, right: 0.6, bottom: 0.6 } }, onInput: set, onCommit: () => end('commit'), onCancel: () => end('cancel') } as never)],
  Lights: ['.pu-lights__ground', (end, v, set) => h(Lights, { value: v ?? LIGHTS, selected: ['a'], onSelect: on, onInput: set, onCommit: () => end('commit'), onCancel: () => end('cancel') } as never)],
  Dial: ['.pu-dial__ruler', (end, v, set) => h(Dial, { label: 'Glow', ...value, value: v ?? 50, onInput: set, onCommit: () => end('commit'), onCancel: () => end('cancel') } as never)],
  PanelGroup: ['.pu-dock__edge', (end) => h(PanelGroup, { label: 'Workspace', onLayout: () => end('commit'), children: h(Panel, { id: 'layers', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: 'rows' }) } as never)],
};
function Own({ end }: { end(how: string): void }): ReactNode {
  const drag = usePointerDrag<HTMLElement>({ onMove: on, onEnd: (_, moved) => end(moved ? 'commit' : 'press'), onCancel: () => end('cancel') });
  return h('div', { ref: drag.ref, 'data-own': '', style: { touchAction: 'none' } } as never);
}
for (const [name, [at, part]] of Object.entries(TAKEN))
  test(`${name}, hidden for a moment under the hand by a Suspense fallback: the drag goes on, and ends in one commit`, async () => {
    undo.push(sizeAll('pu-frame__picture', 400, 225), sizeAll('pu-lights__ground', 400, 225), sizeAll('pu-dial__ruler', 300, 40), measure('pu-group', 1440, 800));
    const ends: string[] = [];
    let come: (it: { default: () => ReactNode }) => void = on;
    // Drawn for the first time in the middle of the drag: the whole of the boundary waits for it.
    const Late = lazy(() => new Promise<{ default: () => ReactNode }>((done) => (come = done)));
    let more: (is: boolean) => void = on;
    function Page(): ReactNode {
      const [v, set] = useState<unknown>();
      const [late, setLate] = useState(false);
      more = setLate;
      return h(Suspense, { fallback: h('p', { id: 'wait' }) }, part((how) => ends.push(how), v, set as never), late ? h(Late) : null);
    }
    const m = mount(h(Page));
    await act(async () => frame());
    const box = m.find(at)!;
    const move = async (x: number): Promise<void> => {
      await act(async () => {
        pointer(box, 'pointermove', x);
        await frame();
      });
    };
    await act(async () => pointer(box, 'pointerdown', 100));
    await move(120);
    await act(async () => more(true));
    assert.ok(m.find('#wait'));
    await move(130);
    await act(async () => come({ default: () => null }));
    assert.ok(m.find('#wait') === null);
    await move(140);
    await act(async () => pointer(box, 'pointerup', 140));
    assert.deepEqual(ends, ['commit']);
  });

test('one drag on two elements: the one the hand is not on goes from the page, and the drag goes on', async () => {
  const told: string[] = [];
  let show: (on: boolean) => void = on;
  function Two(): ReactNode {
    const [both, setBoth] = useState(true);
    show = setBoth;
    const drag = usePointerDrag<HTMLElement>({ onMove: on, onEnd: () => void told.push('end'), onCancel: () => void told.push('cancel') });
    const style = { touchAction: 'none' };
    return [h('div', { key: 'a', ref: drag.ref, id: 'a', style } as never), both ? h('div', { key: 'b', ref: drag.ref, style } as never) : null];
  }
  const box = mount(h(Two)).find('#a')!;
  await act(async () => pointer(box, 'pointerdown', 10));
  await act(async () => {
    pointer(box, 'pointermove', 30);
    await frame();
  });
  await act(async () => show(false));
  assert.deepEqual(told, []);
  await act(async () => pointer(box, 'pointerup', 30));
  assert.deepEqual(told, ['end']);
});

test('gone in a transition with the part that asked, its effects not cleaned up yet: nothing is told, and nothing hears the hand', async () => {
  const ends: string[] = [];
  const watched = attachedListeners();
  undo.push(watched.stop);
  let leave: () => void = on;
  function Page(): ReactNode {
    const [shown, setShown] = useState(true);
    leave = () => startTransition(() => setShown(false));
    return shown ? h(Own, { end: (how) => ends.push(how) }) : null;
  }
  const box = mount(h(Page)).find('[data-own]')!;
  await act(async () => pointer(box, 'pointerdown', 10));
  await act(async () => {
    pointer(box, 'pointermove', 30);
    await frame();
  });
  // As in a page, where React cleans up after it has drawn: `act` would do it at once.
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined };
  const was = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = false;
  undo.push(() => void (env.IS_REACT_ACT_ENVIRONMENT = was));
  const seen = new Promise<Record<string, number>>((done) => {
    const { MutationObserver } = dom as unknown as typeof globalThis;
    const watch = new MutationObserver(() => {
      watch.disconnect();
      done(watched.byType());
    });
    watch.observe(box.parentElement!, { childList: true });
  });
  leave();
  assert.deepEqual(await seen, {});
  assert.deepEqual(ends, []);
});
