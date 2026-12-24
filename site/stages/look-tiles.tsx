import { LookTiles, PLAIN_LOOKS, iconByName } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const lined = ['paper', 'outline', 'dashes', 'rim'];
const looks = PLAIN_LOOKS.map((one) => ({
  ...one,
  group: lined.includes(one.id) ? 'lined' : 'filled',
}));

export default function LabelLooks() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string | null>('value');
  return (
    <LookTiles
      {...knobs}
      items={looks}
      groups={[{ id: 'filled', name: 'Filled' }, { id: 'lined', name: 'With a line' }]}
      iconFor={iconByName}
      value={value}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Look', value: 'ink', sample: 'Save' },
  first: ['value', 'sample', 'label', 'search', 'preview', 'hint', 'loading'],
  knobs: { value: { options: ['ink', 'paper', 'outline', 'dashes', 'dusk', 'lamp', 'rim', 'pane', 'status', 'round', null] } },
  inCode: { items: 'The looks: ids, names and the looks themselves.', groups: 'Chips that narrow the tiles to one group.', iconFor: 'Draws the icon a look names.', more: 'The way to the whole library.' },
  width: 320,
};
