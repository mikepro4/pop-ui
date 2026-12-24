import { Label, LookTiles, PLAIN_LOOKS, iconByName } from '@mikepro4/pop-ui/draft';
import type { LabelLook, LookState } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const lined = ['paper', 'outline', 'dashes', 'rim'];
const looks = PLAIN_LOOKS.map((one) => ({
  ...one,
  group: lined.includes(one.id) ? 'lined' : 'filled',
}));

const pair = (look: LabelLook, _: LookState, sample: string) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
    <Label look={{ ...look, icon: null }}>{sample}</Label>
    <Label look={{ ...look, icon: null, words: { ...look.words, size: 11 } }}>{sample}</Label>
  </span>
);

export default function LabelLooks() {
  const knobs = useKnobs({ pair });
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
  first: ['value', 'sample', 'picture', 'label', 'search', 'preview', 'hint', 'loading'],
  knobs: { picture: { named: ['pair'] }, value: { options: ['ink', 'paper', 'outline', 'dashes', 'dusk', 'lamp', 'rim', 'pane', 'status', 'round', null] } },
  inCode: { items: 'The looks: ids, names and the looks themselves.', groups: 'Chips that narrow the tiles to one group.', iconFor: 'Draws the icon a look names.', more: 'The way to the whole library.' },
  width: 320,
};
