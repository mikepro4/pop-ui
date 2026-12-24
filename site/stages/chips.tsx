import { Chips } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Kinds() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string | null>('value');
  return (
    <Chips
      {...knobs}
      options={[
        { value: 'all', label: 'All', count: 30 },
        { value: 'text', label: 'Text', count: 12 },
        { value: 'shape', label: 'Shapes', count: 10 },
        { value: 'image', label: 'Images', count: 8 },
      ]}
      value={value}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Kinds', value: 'all' },
  first: ['label', 'value', 'counts', 'clearable', 'scroll', 'loading', 'disabled'],
  defaults: { counts: 'corner', loading: 0 },
  knobs: { value: { options: ['all', 'text', 'shape', 'image', null] }, loading: { min: 0, max: 8 } },
  inCode: { options: 'Up to about eight, each with its words, icon, count or hue.', multiple: 'Several at once: the value is then a list.' },
  width: 320,
};
