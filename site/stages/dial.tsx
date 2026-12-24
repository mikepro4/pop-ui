import { Dial } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Exposure() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<number>('value');
  return (
    <Dial
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Exposure', value: 0, min: -3, max: 3, step: 0.1, resetValue: 0 },
  first: ['label', 'value', 'min', 'max', 'step', 'compact'],
  defaults: { keyed: 'none', precision: 2, typing: undefined },
  knobs: { step: { min: 0, step: 0.1 }, precision: { min: 0, max: 6 }, pixelsPerStep: { min: 2, max: 40 } },
  width: 328,
};
