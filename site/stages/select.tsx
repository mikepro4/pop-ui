import { Select } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Weight() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string | null>('value');
  return (
    <Select
      {...knobs}
      options={[
        { value: 'light', label: 'Light' },
        { value: 'regular', label: 'Regular', hint: 'Default' },
        { value: 'medium', label: 'Medium' },
        { value: 'bold', label: 'Bold' },
      ]}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Weight', value: 'regular' },
  first: ['label', 'showLabel', 'value', 'search', 'preview', 'error', 'disabled'],
  defaults: { search: 'auto', align: 'start' },
  knobs: { value: { options: ['light', 'regular', 'medium', 'bold', null] } },
  inCode: { options: 'The lines, with separators and headings among them.' },
  width: 160,
};
