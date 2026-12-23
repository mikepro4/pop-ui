// ⌫ and ⌦ take something away only by themselves. With ⌘, ⌃, ⌥ or ⇧ held each is another key, the application's (an
// Ungroup on ⌘ ⌫), and goes on to it untouched: held to by every part that deletes by them, with one thing of it in hand.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { Layers } from './layer-tree.ts';
import { Lights } from './lights.ts';
import { ListItem } from './list-item.ts';
import { Markers } from './markers.ts';
import { Palette } from './palette.ts';
import { PictureField } from './picture-field.ts';
import { Stops } from './stops.ts';
import { Timeline } from './timeline.ts';

afterEach(cleanup);
const noop = (): void => {};
const Icon = (): ReactNode => h('svg');
/** The changes a control tells: `gone` hears the one that is kept. */
const told = (gone: () => void) => ({ onInput: noop, onCommit: gone, onCancel: noop });
const track = { kind: 'track', id: 'o', name: 'Opacity', keys: [{ id: 'k', t: 0, v: 0, ease: 'linear' }, { id: 'l', t: 1, v: 1, ease: 'linear' }] };
const timeline = (gone: () => void, ...more: ReactNode[]): ReactNode =>
  h(Timeline, { length: 2, fps: 24, time: 0, onTime: noop, rows: [track], selected: more.length ? [] : ['k'], onSelect: noop, onKeysInput: noop, onKeysCommit: gone, onKeysCancel: noop, newId: () => 'n' } as never, h(Timeline.Ruler), ...more);
const COLOURS = [[0, '#101418'], [0.5, '#d2467a'], [1, '#ffffff']];
const light = (id: string, x: number) => ({ id, x, y: 0.5, rx: 0.3, ry: 0.3, power: 1, colour: '#ffffff', form: 'ellipse' });

/** A part, the thing of it that has the keyboard, and the part itself, which tells `gone` when that thing is taken away. */
const PARTS: readonly (readonly [string, string, (gone: () => void) => ReactNode])[] = [
  ['Layers', '[data-id="a"]', (gone) => h(Layers, { nodes: [{ id: 'a', kind: 't', name: 'Title' }, { id: 'b', kind: 't', name: 'Plate' }], kinds: { t: { name: 'Text', icon: Icon, hue: 1 } }, selected: ['a'], onSelect: noop, onDelete: gone } as never)],
  ['ListItem.List', '.pu-listitem__row', (gone) => h(ListItem.List, { label: 'Lights', order: ['a', 'b'], selected: ['a'], onSelect: noop, onRemove: gone, children: ['a', 'b'].map((id) => h(ListItem, { key: id, id, name: id } as never)) } as never)],
  ['Palette', '.pu-palette__list', (gone) => h(Palette, { label: 'Brand', editable: true, value: [{ id: 'a', name: 'Sky', value: '#88aaff' }, { id: 'b', name: 'Clay', value: '#cc8866' }], usedBy: () => 0, ...told(gone) } as never)],
  ['Handle, a path’s point', '.pu-handle', (gone) => h(Frame, { title: 'Path' } as never, h(Handle, { kind: 'path', label: 'Point', x: 0.5, y: 0.5, ...told(noop), onRemove: gone } as never))],
  ['PictureField', '.pu-picturefield__press', (gone) => h(PictureField, { label: 'Photo', value: { name: 'boat.png' }, onChoose: noop, onRemove: gone } as never)],
  ['Stops, a colour', '.pu-stops__stop[aria-selected="true"]', (gone) => h(Stops, { label: 'Colours', value: COLOURS, selected: 1, ...told(gone) } as never)],
  ['Stops, its bin', '.pu-stops__edit .pu-iconbutton', (gone) => h(Stops, { label: 'Colours', value: COLOURS, selected: 1, ...told(gone) } as never)],
  ['Lights', '[data-light="a"]', (gone) => h(Lights, { value: { zoom: 1, x: 0, y: 0, turn: 0, edge: 2, aspect: 1.78, reading: 'sequence', sequence: [[0, '#000000'], [1, '#ffffff']], lights: [light('a', 0.2), light('b', 0.6)] }, selected: ['a'], onSelect: noop, ...told(gone) } as never)],
  ['Timeline, a key', '[data-pu-key]', (gone) => timeline(gone)],
  ['Timeline, a marker', '.pu-markers__tab', (gone) => timeline(noop, h(Markers, { markers: [{ id: 'm', t: 1, name: 'Chorus' }], onMarkersInput: noop, onMarkersCommit: gone, onMarkersCancel: noop } as never))],
];

for (const [name, selector, part] of PARTS) {
  test(`${name}: ⌫ and ⌦ take it away by themselves; with ⌘, ⌃, ⌥ or ⇧ held they go on to the application`, () => {
    // An application's own keys, heard on the page.
    const past: string[] = [];
    const hear = (event: KeyboardEvent): void => void past.push(`${event.key}${event.defaultPrevented ? ', used' : ''}`);
    dom.addEventListener('keydown', hear);
    try {
      for (const key of ['Backspace', 'Delete']) {
        let gone = 0;
        mount(part(() => void (gone += 1)));
        const press = (held: KeyboardEventInit): void => {
          const event = new dom.KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true, composed: true, ...held });
          act(() => void dom.document.activeElement!.dispatchEvent(event));
        };
        act(() => dom.document.querySelector<HTMLElement>(selector)!.focus());
        for (const held of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }, { metaKey: true, shiftKey: true }]) {
          press(held);
          assert.deepEqual([gone, past.splice(0)], [0, [key]], `${Object.keys(held).join(' ')} ${key}`);
        }
        press({});
        assert.deepEqual([gone, past.splice(0).filter((one) => !one.endsWith('used'))], [1, []], `${key} by itself`);
        cleanup();
      }
    } finally {
      dom.removeEventListener('keydown', hear);
    }
  });
}
