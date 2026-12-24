import { ValueRange } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Levels() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<readonly [number, number]>('value');
  return (
    <ValueRange
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Levels', value: [20, 80], min: 0, max: 100, step: 1, resetValue: [0, 100], track: 'linear-gradient(to right, black, white)' },
  first: ['label', 'value', 'min', 'max', 'gap', 'moveSpan', 'track'],
  defaults: { keyed: 'none', precision: 1 },
  knobs: { step: { min: 0 }, gap: { min: 0, max: 50 }, precision: { min: 0, max: 6 } },
  inCode: { names: 'The names of the two ends.' },
  width: 240,
};
