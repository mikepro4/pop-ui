import { Value } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Opacity() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<number>('value');
  return (
    <Value
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Opacity', value: 80, min: 0, max: 100, step: 1, resetValue: 100, unit: '%', look: 'track' },
  first: ['label', 'value', 'look', 'unit', 'min', 'max', 'step'],
  defaults: { look: 'field', keyed: 'none', precision: 1 },
  knobs: { step: { min: 0 }, precision: { min: 0, max: 6 }, pixelsPerStep: { min: 1, max: 20 } },
  width: 200,
};
