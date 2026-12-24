import { Pair } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Size() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<readonly [number, number]>('value');
  const [linked, setLinked] = useKnob<boolean>('linked');
  return (
    <Pair
      {...knobs}
      sides={[
        { label: 'Width', prefix: 'W', step: 1, min: 1, resetValue: 100 },
        { label: 'Height', prefix: 'H', step: 1, min: 1, resetValue: 100 },
      ]}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
      linked={linked}
      onLink={setLinked}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Size', value: [200, 100], linked: true },
  first: ['label', 'value', 'linked', 'keyed', 'error'],
  defaults: { keyed: 'none' },
  knobs: { value: { names: ['Width', 'Height'] } },
  inCode: { sides: 'The two numbers, each with its name, step and ends.', mixed: 'Which of the two is mixed.' },
  width: 220,
};
