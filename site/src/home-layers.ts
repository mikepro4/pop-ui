'use client';
// What the first page's picture is made of, as a list: chosen, renamed, reordered, hidden and locked, each act one step to undo.
import { createElement as h, useMemo, type ReactElement } from 'react';
import { Layers, type LayerFlag, type LayerNode, type LayerPlace } from '../../src/draft/index.ts';
import { ImageIcon, ShapeIcon, TextIcon } from '../../src/icons/index.ts';
import { Panel, type Commit } from '../../src/react/index.ts';
import { changed, editor, useEditor, type Doc, type Editor } from './home-store.ts';

const KINDS = {
  text: { name: 'Text', icon: TextIcon, hue: 2 },
  image: { name: 'Picture', icon: ImageIcon, hue: 3 },
  shape: { name: 'Shape', icon: ShapeIcon, hue: 7 },
} as const;

const flagged = (doc: Doc, key: 'hidden' | 'locked', flags: readonly LayerFlag[]): Doc => ({ layers: doc.layers.map((one) => ({ ...one, [key]: flags.find((flag) => flag.id === one.id)?.on ?? one[key] ?? false })) });

function moved(doc: Doc, places: readonly LayerPlace[]): Doc {
  const layers = doc.layers.filter((one) => !places.some((place) => place.id === one.id));
  for (const { id, index } of places.toSorted((a, b) => a.index - b.index)) {
    const one = doc.layers.find((layer) => layer.id === id);
    if (one) layers.splice(index, 0, one);
  }
  return { layers };
}

export function EditorLayers({ one = editor }: { one?: Editor }): ReactElement {
  const { doc, layer: id, naming } = useEditor(one);
  const nodes = useMemo(() => doc.layers.map(({ id, kind, name, hidden, locked }): LayerNode => ({ id, kind, name, hidden: !!hidden, locked: !!locked })), [doc]);
  const flag = (key: 'hidden' | 'locked') => (commit: Commit<readonly LayerFlag[]>): void => one.keep(commit.label, commit.gesture, (doc) => flagged(doc, key, commit.value));
  return h(Panel, { id: 'home-layers', title: 'Layers', level: 2, sheet: false, flush: true, children: h(Layers, {
    label: 'Layers', nodes, kinds: KINDS, selected: id ? [id] : [],
    onSelect: (ids: string[]) => one.choose(ids.at(-1) ?? null),
    renaming: naming, onRenamingChange: (naming: string | null) => one.set({ naming }),
    onRename: (id: string, commit: Commit<string>) => one.keep(commit.label, commit.gesture, (doc) => changed(doc, id, (was) => ({ ...was, name: commit.value }))),
    onMove: (commit: Commit<readonly LayerPlace[]>) => one.keep(commit.label, commit.gesture, (doc) => moved(doc, commit.value)),
    onHide: flag('hidden'), onLock: flag('locked'),
  }) });
}
