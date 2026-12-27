import { Card, type PictureState } from '@mikepro4/pop-ui/draft';
import { ExternalIcon } from '@mikepro4/pop-ui/icons';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const picture = ({ live }: PictureState) => (
  <div
    style={{
      width: '100%',
      height: '100%',
      background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
      filter: live ? 'saturate(1.4)' : 'none',
    }}
  />
);

export default function Film() {
  const knobs = useKnobs();
  const [selected, setSelected] = useKnob<boolean>('selected');
  return (
    <Card
      {...knobs}
      selected={selected}
      picture={picture}
      onOpen={() => setSelected(!selected)}
      onDetails={() => console.log('its details')}
      menu={[{ id: 'share', label: 'Share', icon: <ExternalIcon /> }]}
    />
  );
}

export const stage: StageOf = {
  start: {
    name: 'Office tour',
    facts: 'Film · 16:9 · 6 scenes',
    moreFacts: 'Edited 2 h ago',
    tag: 'Draft',
    badge: '0:12',
    selected: false,
  },
  first: ['name', 'facts', 'moreFacts', 'tag', 'tagAt', 'badge', 'ratio', 'selected', 'loading'],
  defaults: { tagAt: 'start' },
  knobs: {
    ratio: { min: 0.5, max: 2.4, step: 0.01 },
    facts: { kind: 'text' },
    moreFacts: { kind: 'text' },
  },
  inCode: { picture: 'Your picture: told whether it may play.', actions: 'What stands in the place of its ⋯.' },
  width: 280,
};
