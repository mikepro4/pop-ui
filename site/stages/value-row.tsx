import { ValueRow } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Glow() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<number>('value');
  const [keyed, setKeyed] = useKnob<'none' | 'some' | 'here'>('keyed');
  return (
    <ValueRow
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
      keyed={keyed}
      onKeep={setValue}
      onKey={() => setKeyed(keyed === 'here' ? 'none' : 'here')}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Glow', about: 'How far the light spills.', value: 24, min: 0, max: 100, step: 1, resetValue: 0, unit: 'px', look: 'track', keyed: 'some' },
  first: ['label', 'value', 'keyed', 'look', 'unit', 'about', 'linked'],
  defaults: { look: 'field', keyed: 'none', precision: 1 },
  knobs: { step: { min: 0 }, precision: { min: 0, max: 6 }, pixelsPerStep: { min: 1, max: 20 } },
  inCode: { held: 'The values several things hold, each with how many.', onKeep: 'Which of them was pressed.' },
  width: 280,
};
