import { Switch } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Snapping() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<boolean>('value');
  return (
    <Switch
      {...knobs}
      value={value}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Snap to guides', value: true },
  first: ['label', 'value', 'hint', 'labelFirst', 'mixed', 'error', 'disabled'],
};
