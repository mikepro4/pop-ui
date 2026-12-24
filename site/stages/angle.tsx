import { Angle } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Turn() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<number>('value');
  return (
    <Angle
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Turn', value: 30, resetValue: 0 },
  first: ['label', 'value', 'range', 'zero', 'step', 'snap'],
  defaults: { zero: 'end', keyed: 'none', precision: 1 },
  knobs: { value: { min: -180, max: 180 }, step: { min: 0 }, snap: { min: 1, max: 90 }, precision: { min: 0, max: 6 } },
  width: 200,
};
