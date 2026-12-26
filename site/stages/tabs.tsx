import { Tabs, type Tab } from '@mikepro4/pop-ui/draft';
import { CurveIcon, SlidersIcon, SparkleIcon } from '@mikepro4/pop-ui/icons';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

type View = 'design' | 'motion' | 'effects';

const tabs: Tab<View>[] = [
  { id: 'design', label: 'Design', icon: SlidersIcon },
  { id: 'motion', label: 'Motion', icon: CurveIcon, dot: 'key' },
  {
    id: 'effects',
    label: 'Effects',
    icon: SparkleIcon,
    count: 3,
    countLabel: '3 effects',
    keys: '⌥ 3',
  },
];

export default function Views() {
  const knobs = useKnobs();
  const [view, setView] = useKnob<View>('value');
  return (
    <div style={{ width: '100%' }}>
      <Tabs<View>
        {...knobs}
        id="views"
        value={view}
        onChange={setView}
        tabs={tabs}
      />
      <Tabs.Panel of="views" id={view}>
        <p>The {view} of what is chosen.</p>
      </Tabs.Panel>
    </div>
  );
}

export const stage: StageOf = {
  start: { value: 'design', label: 'Views' },
  first: ['value', 'icons', 'label'],
  knobs: { value: { options: ['design', 'motion', 'effects'] } },
  defaults: { icons: 'auto' },
  inCode: { tabs: 'Its views.' },
  width: 280,
};
