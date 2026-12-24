import { SideNav } from '@mikepro4/pop-ui/draft';
import { ClockIcon, FilmIcon, GridIcon } from '@mikepro4/pop-ui/icons';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const say = (what: string) => () => console.log(what);

export default function Studio() {
  const knobs = useKnobs();
  const [current, setCurrent] = useKnob<string>('current');
  const [folded, setFolded] = useKnob<boolean>('folded');
  return (
    <div style={{ height: 360, width: folded ? 56 : 240 }}>
      <SideNav
        {...knobs}
        current={current}
        onNavigate={setCurrent}
        folded={folded}
        onFold={setFolded}
        find={{ label: 'Find', onFind: say('find') }}
        groups={[
          {
            id: 'places',
            items: [
              { id: 'recent', label: 'Recent', icon: ClockIcon },
              { id: 'templates', label: 'Templates', icon: GridIcon },
            ],
          },
          {
            id: 'projects',
            label: 'Projects',
            grow: true,
            add: { label: 'New project', onAdd: say('a new project') },
            items: [
              { id: 'acme', label: 'Acme', icon: FilmIcon, count: 42 },
              { id: 'northwind', label: 'Northwind', icon: FilmIcon, badge: 'dot' },
            ],
          },
        ]}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Studio', current: 'recent', folded: false },
  first: ['current', 'folded', 'foldKeys', 'label'],
  knobs: { current: { options: ['recent', 'templates', 'acme', 'northwind'] } },
  inCode: { head: 'A workspace’s switcher.', find: 'What opens your own find.', groups: 'The places, in groups.', foot: 'What stands at its foot.' },
};
