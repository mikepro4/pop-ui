import { useState } from 'react';
import { Layers, type LayerFlag, type LayerNode, type LayerPlace } from '@mikepro4/pop-ui/draft';
import { GroupIcon, ImageIcon, ShapeIcon, TextIcon } from '@mikepro4/pop-ui/icons';
import { useKnobs, type StageOf } from '../src/knob.ts';

const kinds = {
  group: { name: 'Group', icon: GroupIcon, hue: 1 },
  text: { name: 'Text', icon: TextIcon, hue: 2 },
  image: { name: 'Picture', icon: ImageIcon, hue: 3 },
  shape: { name: 'Shape', icon: ShapeIcon, hue: 4 },
} as const;

const start: LayerNode[] = [
  {
    id: 'title',
    kind: 'group',
    name: 'Title',
    children: [
      { id: 'headline', kind: 'text', name: 'Headline' },
      { id: 'line', kind: 'text', name: 'The line under it' },
    ],
  },
  { id: 'glow', kind: 'shape', name: 'Glow' },
  { id: 'portrait', kind: 'image', name: 'Portrait' },
  { id: 'ground', kind: 'shape', name: 'Ground', locked: true },
];

type Nodes = readonly LayerNode[];

const each = (nodes: Nodes, change: (node: LayerNode) => LayerNode): LayerNode[] =>
  nodes.map((node) =>
    change(node.children ? { ...node, children: each(node.children, change) } : node),
  );

const flat = (nodes: Nodes): LayerNode[] =>
  nodes.flatMap((node) => [node, ...flat(node.children ?? [])]);

function moved(all: Nodes, places: readonly LayerPlace[]): LayerNode[] {
  const at = (nodes: Nodes, parent: string | null): LayerNode[] => {
    const rest = nodes
      .filter((node) => !places.some((place) => place.id === node.id))
      .map((node) => (node.children ? { ...node, children: at(node.children, node.id) } : node));
    for (const { id, index } of places.filter((place) => place.parent === parent)) {
      const node = flat(all).find((one) => one.id === id);
      if (node) rest.splice(index, 0, node);
    }
    return rest;
  };
  return at(all, null);
}

export default function Tree() {
  const knobs = useKnobs();
  const [nodes, setNodes] = useState(start);
  const [selected, setSelected] = useState<readonly string[]>(['headline']);
  const flag = (key: 'hidden' | 'locked', flags: readonly LayerFlag[]) =>
    setNodes((now) =>
      each(now, (node) => {
        const own = flags.find((one) => one.id === node.id);
        return own ? { ...node, [key]: own.on } : node;
      }),
    );
  const rename = (id: string, name: string) =>
    setNodes((now) => each(now, (node) => (node.id === id ? { ...node, name } : node)));
  return (
    <Layers
      {...knobs}
      nodes={nodes}
      kinds={kinds}
      defaultOpen={['title']}
      selected={selected}
      onSelect={setSelected}
      onRename={(id, commit) => rename(id, commit.value)}
      onMove={(commit) => setNodes((now) => moved(now, commit.value))}
      onHide={(commit) => flag('hidden', commit.value)}
      onLock={(commit) => flag('locked', commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Layers', holdChooses: true },
  first: ['label', 'find', 'finding', 'path', 'nameCut', 'emptyName', 'foldPast', 'holdChooses'],
  defaults: { nameCut: 'middle' },
  knobs: { foldPast: { min: 1, max: 100, step: 1 } },
  inCode: { choosing: 'Whether several are being chosen; left out, the tree keeps it.', renderChoosing: 'What to do with them, in the bar.', nodes: 'The layers, a tree.', kinds: 'What each kind is called, its icon and its hue.', selected: 'The chosen layers.', open: 'The open groups; left out, the tree keeps them.', defaultOpen: 'The groups open at first.', renaming: 'The layer whose name is typed; left out, the tree keeps it.', solo: 'The one layer looked at alone.' },
  width: 280,
};
