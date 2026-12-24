import { Segmented } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Fit() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string>('value');
  return (
    <Segmented
      {...knobs}
      options={['Fill', 'Fit', 'Stretch']}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Fit', value: 'Fit' },
  first: ['label', 'value', 'fill', 'mixed', 'loading', 'disabled'],
  knobs: { value: { options: ['Fill', 'Fit', 'Stretch'] } },
  inCode: { options: 'Two to five, each a word or an icon with its name.' },
};
