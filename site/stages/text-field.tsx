import { TextField } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function LayerName() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string>('value');
  return (
    <TextField
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Name', value: 'Headline', showLabel: true },
  first: ['label', 'value', 'placeholder', 'icon', 'trailing', 'clearable', 'hint', 'error'],
  defaults: { type: 'text', expand: false, maxLength: 0 },
  knobs: { maxLength: { min: 0, max: 200 } },
  width: 240,
};
