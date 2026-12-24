import { useState } from 'react';
import { LayersRail } from '@mikepro4/pop-ui/draft';
import { ImageIcon, ShapeIcon, TextIcon } from '@mikepro4/pop-ui/icons';
import { useKnobs, type StageOf } from '../src/knob.ts';

const kinds = {
  text: { name: 'Text', icon: TextIcon, hue: 2 },
  image: { name: 'Picture', icon: ImageIcon, hue: 3 },
  shape: { name: 'Shape', icon: ShapeIcon, hue: 4 },
} as const;

const nodes = [
  { id: 'headline', kind: 'text', name: 'Headline' },
  { id: 'glow', kind: 'shape', name: 'Glow' },
  { id: 'portrait', kind: 'image', name: 'Portrait' },
  { id: 'ground', kind: 'shape', name: 'Ground' },
];

export default function FoldedLayers() {
  const knobs = useKnobs();
  const [selected, setSelected] = useState<readonly string[]>(['headline']);
  return (
    <LayersRail
      {...knobs}
      nodes={nodes}
      kinds={kinds}
      selected={selected}
      onSelect={setSelected}
      onOpen={() => console.log('open the panel')}
      onAdd={() => console.log('add a layer')}
      onFind={() => console.log('find a layer')}
    />
  );
}

export const stage: StageOf = {
  start: {},
  first: ['openButton', 'adding', 'label'],
  defaults: { openButton: true },
  inCode: { nodes: 'The layers it shows.', kinds: 'What each kind is called, its icon and its hue.', selected: 'The chosen layers.', keys: 'The tools’ keys, for their tooltips.', foot: 'Your buttons at its foot.' },
};
