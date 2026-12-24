import { LayerRow } from '@mikepro4/pop-ui/draft';
import { TextIcon } from '@mikepro4/pop-ui/icons';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Headline() {
  const knobs = useKnobs();
  return (
    <div role="tree" aria-label="Layers">
      <LayerRow
        {...knobs}
        node={{ id: 'headline', kind: 'text', name: 'Headline' }}
        kind={{ name: 'Text', icon: TextIcon, hue: 2 }}
        onEye={() => console.log('hidden or shown')}
        onLock={() => console.log('locked or unlocked')}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { depth: 0, level: 1, setSize: 1, posInSet: 1, selected: true },
  first: ['selected', 'hasChildren', 'open', 'holdsSelected', 'renaming', 'choosing', 'dimmed', 'solo', 'hiddenByGroup', 'lockedByGroup', 'query', 'depth'],
  defaults: { nameCut: 'middle', emptyName: 'cancel' },
  knobs: { depth: { min: 0, max: 8, step: 1 }, level: { min: 1, max: 9, step: 1 }, setSize: { min: 1, max: 99, step: 1 }, posInSet: { min: 1, max: 99, step: 1 } },
  inCode: { node: 'The layer.', kind: 'What its kind is called, its icon and its hue.', ordinal: 'Its number, where its neighbour has the same name.' },
  width: 280,
};
