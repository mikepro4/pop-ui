import { TabBar } from '@mikepro4/pop-ui/draft';
import { ClockIcon, LayersIcon, SlidersIcon } from '@mikepro4/pop-ui/icons';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function PhoneTabs() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string>('value');
  return (
    <TabBar
      {...knobs}
      value={value}
      onSelect={setValue}
      items={[
        { id: 'layers', label: 'Layers', icon: LayersIcon },
        { id: 'values', label: 'Values', icon: SlidersIcon, badge: 3 },
        { id: 'time', label: 'Time', icon: ClockIcon, badge: 'dot' },
      ]}
    />
  );
}

export const stage: StageOf = {
  start: { value: 'layers' },
  first: ['value', 'label'],
  knobs: { value: { options: ['layers', 'values', 'time'] } },
  inCode: { items: 'Up to five places.', open: 'The one whose sheet is open.' },
  width: 360,
};
