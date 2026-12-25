'use client';
// The values of the layer in hand on the first page. Two of them are keyed over time: what is set at a moment is a key there.
import { createElement as h, type ReactElement } from 'react';
import { ValueRow } from '../../src/draft/index.ts';
import { Panel, Section, type Commit } from '../../src/react/index.ts';
import { changed, editor, keyAt, setAt, toggleKey, useEditor, valueOf, type Doc, type Editor, type Keyed, type Layer } from './home-store.ts';

function Values({ layer, time, one }: { layer: Layer; time: number; one: Editor }): ReactElement {
  /** A plain number of the layer. */
  const plain = (label: string, key: 'x' | 'w' | 'h', least?: number): ReactElement => {
    const put = (value: number) => (doc: Doc) => changed(doc, layer.id, (was) => ({ ...was, [key]: value }));
    return h(ValueRow, {
      key, label, value: Math.round(layer[key]), step: 1, resetValue: 0, unit: 'px', ...(least === undefined ? {} : { min: least }),
      onInput: (value: number) => one.draw(put(value)),
      onCommit: (commit: Commit<number>) => one.keep(commit.label, commit.gesture, put(commit.value)),
      onCancel: one.putBack,
    });
  };
  /** One that is keyed over time. */
  const keyed = (label: string, key: Keyed, more: { unit: string; resetValue: number; min?: number; max?: number; look?: 'track' }): ReactElement => {
    const over = layer[key];
    const put = (value: number) => (doc: Doc) => changed(doc, layer.id, (was) => ({ ...was, [key]: setAt(was[key], time, value) }));
    return h(ValueRow, {
      key, label, value: Math.round(valueOf(over, time)), step: 1, ...more,
      keyed: !over.keys.length ? 'none' : keyAt(over, time) ? 'here' : 'some',
      onKey: () => one.keep(keyAt(over, time) ? 'Delete the keyframe' : 'Add a keyframe', `key:${layer.id}:${key}:${time}:${over.keys.length}`, (doc) => changed(doc, layer.id, (was) => ({ ...was, [key]: toggleKey(was[key], time) }))),
      onInput: (value: number) => one.draw(put(value)),
      onCommit: (commit: Commit<number>) => one.keep(commit.label, commit.gesture, put(commit.value)),
      onCancel: one.putBack,
    });
  };
  return h('div', null,
    h(Section, { title: 'Place', children: [plain('X', 'x'), keyed('Y', 'y', { unit: 'px', resetValue: 0 }), plain('Width', 'w', 1), plain('Height', 'h', 1)] }),
    h(Section, { title: 'Look', children: keyed('Opacity', 'opacity', { unit: '%', resetValue: 100, min: 0, max: 100, look: 'track' }) }));
}

export function EditorValues({ one = editor }: { one?: Editor }): ReactElement {
  const { doc, layer: id, time } = useEditor(one);
  const layer = doc.layers.find((layer) => layer.id === id);
  return h(Panel, { id: 'home-values', title: layer?.name ?? 'Nothing chosen', label: 'Values', level: 2, sheet: false, children: layer ? h(Values, { key: layer.id, layer, time, one }) : h('p', { className: 'home-editor__none' }, 'Press a layer, on the picture or in the list.') });
}
