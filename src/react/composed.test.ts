// ↵, Esc and the arrows of a word that an input method is writing (Japanese, Chinese, Korean) are that word's: no field of the
// kit answers one. One table of every field that a person types in, each asked with both of the ways a browser says it, and
// then with a plain ↵, which it does answer. The sources are read for a field that has no line there, and for a part that asks
// the question in words of its own.
import { dom } from './dom.test-helper.ts';
import { typeInto } from './consumers.test-helper.ts';
import { cleanup, fire, mount, press, sizeAll } from './render.test-helper.ts';
import { type } from './typist.test-helper.ts';
import { afterEach, test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { LockIcon } from '../icons/icons.ts';
import { CanvasView } from './canvas-view.ts';
import { ChatList } from './chat-list.ts';
import { ColourPicker } from './colour-picker.ts';
import { CommandPalette } from './command-palette.ts';
import { isComposed } from './composed.ts';
import { Composer } from './composer.ts';
import { CurveEditor } from './curve-editor.ts';
import { Dial, TYPE_WAIT_MS } from './dial.ts';
import { EaseLibrary } from './ease-library.ts';
import { FontPicker } from './font-picker.ts';
import { Inspector } from './inspector.ts';
import { KeysSheet } from './keys-sheet.ts';
import { Layers } from './layer-tree.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Markers } from './markers.ts';
import { Palette } from './palette.ts';
import { ScenesView } from './scenes-view.ts';
import { Select } from './select.ts';
import { SideNav } from './side-nav.ts';
import { StyleTiles } from './style-tiles.ts';
import { Textarea, TextField } from './text-field.ts';
import { TextInPlace } from './text-in-place.ts';
import { Timeline, type TimelineRow } from './timeline.ts';
import { TopBar } from './top-bar.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

/** How often a part has told its application something. */
let told = 0;
const tell = (): void => void (told += 1);
const one = <E extends HTMLElement = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
/** A key on what stands at `selector`, with the keyboard there. */
const key = (selector: string, ...is: [string, string]) => (): void => {
  act(() => one(selector).focus());
  type(one(selector), ['', ...is]);
};
const pressed = (selector: string) => (): void => press(one(selector));
/** What was begun comes to its end: a chart is measured, a menu opens, a command runs. */
const settled = (): Promise<void> => act(async () => {});
/** The line of an open menu that says `label`. */
const chosen = (label: string): void => press([...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((line) => line.textContent.includes(label))!);

const opacity = { id: 'o', name: 'Opacity', unit: '%', keys: [{ id: 'a', t: 0, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'out' }] };
const rows: TimelineRow[] = [{ kind: 'track', ...opacity }];
const timeline = (...inside: ReactNode[]): ReactNode => h(Timeline, { length: 2, fps: 24, time: 0, onTime: tell, rows, selected: ['b'], onSelect: tell, onKeysInput: tell, onKeysCommit: tell, onKeysCancel: tell, newId: () => 'n' }, h(Timeline.Ruler), ...inside);
const tree = { nodes: [{ id: 'a', kind: 't', name: 'Title' }, { id: 'b', kind: 't', name: 'Tile' }], kinds: { t: { name: 'Text', icon: LockIcon, hue: 1 } }, selected: ['a'], onSelect: tell, onRename: tell } as const;
const library = (more = {}): ReactNode => h(LibraryBrowser, { open: true, onOpenChange: tell, kinds: [{ id: 'one', label: 'Boxes' }], kind: 'one', onKind: tell, items: [{ id: 'i', kind: 'one', name: 'Box', own: true }], renderPicture: () => null, onAdd: tell, onRename: tell, ...more });
const scenes = [{ id: 'a', name: 'The harbour', seconds: 4 }, { id: 'b', name: 'Home', seconds: 8 }];

type Line = {
  /** The source that draws the field. */
  of: string;
  /** The field: its selector. */
  at: string;
  part: ReactNode;
  /** What brings it on. */
  before?(): unknown;
  /** What is typed there before the keys. */
  typed?: string;
  /** The key of its own, where ↵ is nothing there. */
  only?: string;
};
const LINES: readonly Line[] = [
  { of: 'text-field', at: '.pu-textfield__input', part: h(TextField, { label: 'Name', defaultValue: '', onCommit: tell }) },
  { of: 'text-field', at: '.pu-textarea__input', part: h(Textarea, { label: 'Words', defaultValue: '', onCommit: tell }), only: 'Escape' },
  { of: 'composer', at: '.pu-composer__input', part: h(Composer, { onSend: tell }) },
  { of: 'chat-list', at: '.pu-chatlist__field', part: h(ChatList, { chats: [{ id: 'a', title: 'The harbour', group: 'g' }], groups: [{ id: 'g', label: 'Today' }], onOpen: tell }), typed: 'harbour' },
  { of: 'command-palette', at: '.pu-command__field', part: h(CommandPalette, { open: true, onOpenChange: tell, sources: [{ id: 's', title: 'Scenes', find: () => [{ id: 'a', label: 'The harbour', run: tell }] }] }), typed: 'harbour' },
  { of: 'curve-editor', at: '.pu-curves__naming', part: h(CurveEditor, { tracks: [opacity], length: 2, fps: 24, onInput: tell, onCommit: tell, onCancel: tell, onSave: tell }), before: () => (key('.pu-curves__key', 'ContextMenu', 'ContextMenu')(), settled().then(() => chosen('Keep'))) },
  { of: 'dial', at: '.pu-dial__input', part: h(Dial, { label: 'Width', defaultValue: 4, step: 1, resetValue: 0, typing: 'keyboard', onCommit: tell }), before: () => (press(one('.pu-dial__figure')), act(() => new Promise<void>((done) => void setTimeout(done, TYPE_WAIT_MS + 40)))), typed: '9' },
  { of: 'ease-library', at: '.pu-easelibrary__find', part: h(EaseLibrary, { layout: 'dock', value: 'linear', first: [{ name: 'Slowing', ease: 'out' }], onPick: tell }), typed: 'slow', only: 'ArrowDown' },
  { of: 'ease-library', at: '.pu-easelibrary__naming', part: h(EaseLibrary, { layout: 'dock', value: 'out', first: [{ name: 'Slowing', ease: 'out' }], onPick: tell, onSave: tell }), before: () => (press([...dom.document.querySelectorAll('.pu-easelibrary__shelf')].at(-1)!), press(one('.pu-easelibrary__keep-as'))) },
  { of: 'font-picker', at: '.pu-fontpicker__query', part: h(FontPicker, { label: 'Font', families: [{ family: 'Inter' }, { family: 'Lora' }], defaultValue: 'Inter', onCommit: tell }), before: pressed('.pu-select__field'), typed: 'Lora' },
  { of: 'keys-sheet', at: '.pu-keyssheet__field', part: h(KeysSheet, { open: true, onOpenChange: tell }), only: 'Escape' },
  { of: 'layer-tree', at: '.pu-layers__input', part: h(Layers, { ...tree, finding: true, onFindingChange: tell }), typed: 'Tile', only: 'Escape' },
  { of: 'rename-field', at: '.pu-layerrow__field', part: h(Layers, tree), before: key('.pu-layerrow[tabindex="0"]', 'F2', 'F2') },
  { of: 'library-browser', at: '.pu-librarybrowser__field', part: library(), typed: 'Box', only: 'ArrowDown' },
  { of: 'scene-find', at: '.pu-scenes__field', part: h(ScenesView, { scenes, open: 'a', onOpen: tell, find: true }), typed: 'Home' },
  { of: 'select', at: '.pu-select__query', part: h(Select, { label: 'Size', search: true, defaultValue: 'a', options: [{ value: 'a', label: 'Small' }, { value: 'b', label: 'Large' }], onCommit: tell }), before: pressed('.pu-select__field'), typed: 'Large' },
  { of: 'text-in-place', at: '.pu-textinplace__input', part: h(CanvasView, { frame: { width: 1920, height: 1080 }, label: 'Picture' }, h(TextInPlace, { box: { x: 200, y: 200, w: 400, h: 100 }, label: 'Title', value: '', oneLine: true, onCommit: tell, onClose: tell })) },
  { of: 'top-bar', at: '.pu-topbar__field', part: h(TopBar, { menu: [], title: 'Spring launch', onRename: tell }), before: pressed('.pu-topbar__title') },
  { of: 'transport', at: '.pu-transport__time', part: timeline(h(Timeline.Transport, { key: 't', playing: false, onPlay: tell })), typed: '1' },
  { of: 'value', at: '.pu-value__input', part: h(ValueRow, { label: 'Width', defaultValue: 4, step: 1, resetValue: 0, onCommit: tell }), typed: '9' },
];

/** The two ways a browser says that a key is an input method's: while the word is open, and as Safari sends the ↵ that ended it. */
const WAYS = { 'while the word is open': { isComposing: true, keyCode: 229 }, 'as Safari ends one': { isComposing: false, keyCode: 229 } } as const;

/** A key of a word's, on `field`. */
function composed(field: Element, name: string, { isComposing, keyCode }: { isComposing: boolean; keyCode: number }): KeyboardEvent {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, code: name, isComposing });
  Object.defineProperty(event, 'keyCode', { value: keyCode });
  fire(field, event);
  return event;
}

/** What a page can see of a field: what it holds, whether it has the keyboard, and what is drawn round it. */
const seen = (at: string): unknown[] => [one<HTMLInputElement>(at)?.value, dom.document.activeElement === one(at), dom.document.body.innerHTML];

test('no field answers a key of a word that is being composed, however the browser says it; it does answer ↵', async () => {
  const undo = sizeAll('pu-topbar', 1400, 40);
  const faults: string[] = [];
  for (const line of LINES) {
    const say = (what: string): void => void faults.push(`${line.of} (${line.at}): ${what}`);
    const m = mount(line.part);
    await settled();
    try {
      await line.before?.();
    } catch (error) {
      say(`cannot be brought on: ${(error as Error).message}`);
    }
    await settled();
    const field = one<HTMLInputElement>(line.at);
    if (!field) say('is not there');
    else {
      act(() => field.focus());
      await typeInto(field, line.typed ?? 'きょう');
      for (const [way, is] of Object.entries(WAYS))
        for (const name of ['Enter', 'ArrowDown', 'ArrowUp', 'Escape']) {
          const was = seen(line.at);
          told = 0;
          composed(field, name, is);
          if (told) say(`${name} ${way} tells the page`);
          if (JSON.stringify(seen(line.at)) !== JSON.stringify(was)) say(`${name} ${way} changes the page`);
        }
      const was = seen(line.at);
      told = 0;
      const its = line.only ?? 'Enter';
      const { defaultPrevented } = type(field, ['', its, its]);
      if (!told && !defaultPrevented && JSON.stringify(seen(line.at)) === JSON.stringify(was)) say(`${its} by itself does nothing, so its line says nothing`);
    }
    await settled();
    m.unmount();
  }
  undo();
  assert.equal(faults.join('\n'), '');
});

test('a key is a word’s by either of its two signs, and by no other', () => {
  assert.equal(isComposed({ isComposing: true, keyCode: 13 }), true);
  assert.equal(isComposed({ isComposing: false, keyCode: 229 }), true);
  assert.equal(isComposed({ isComposing: false, keyCode: 13 }), false);
  assert.equal(isComposed({}), false);
});

const here = new URL('./', import.meta.url);
/** The parts' own sources without their comments, by name. */
const sources = readdirSync(here)
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts') && !file.includes('.test'))
  .map((file) => ({ file, text: readFileSync(new URL(file, here), 'utf8').replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*$/gm, '') }));

test('every part asks one helper whether a key is a word’s, and every field a person types in has its line', () => {
  // Typing itself says it by a sign of its own, which is no key's.
  const typing = /\(event\.nativeEvent as InputEvent\)\.isComposing|(?<=element\.value, )native\.isComposing/g;
  const own = sources.filter(({ file, text }) => file !== 'composed.ts' && /\b229\b|(?:event|press|native|nativeEvent)\.isComposing\b/i.test(text.replace(typing, ''))).map(({ file }) => file);
  assert.deepEqual(own, []);
  const without: string[] = [];
  for (const { file, text } of sources)
    for (const drawn of text.matchAll(/(?:\bh|createElement)\('(?:input|textarea)', \{/g)) {
      const its = text.slice(drawn.index, drawn.index + 1600).split(/(?:\bh|createElement)\((?!'(?:input|textarea)', \{)/)[0]!;
      if (/type: '(?:hidden|file)'|type: 'checkbox'|role: 'switch'/.test(its)) continue;
      const name = /className: '([\w-]+)/.exec(its)?.[1];
      if (!LINES.some((line) => `${line.of}.ts` === file && (!name || line.at.includes(name)))) without.push(`${file}: ${name ?? 'a field'}`);
    }
  assert.deepEqual(without, []);
});
