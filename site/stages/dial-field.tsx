import { DialField } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Width() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<number>('value');
  return (
    <DialField
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Width', prefix: 'W', value: 1080, min: 0, max: 3840, step: 1, resetValue: 1080, unit: 'px' },
  first: ['label', 'value', 'prefix', 'unit', 'min', 'max', 'step', 'mixed', 'disabled'],
  defaults: { look: 'field', keyed: 'none', precision: 1 },
  knobs: { step: { min: 0 }, precision: { min: 0, max: 6 }, pixelsPerStep: { min: 1, max: 20 } },
  width: 160,
};
