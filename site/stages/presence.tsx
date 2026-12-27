import { useState } from 'react';
import { Presence } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const people = [
  { id: 'ana', name: 'Ana Reyes', doing: 'In the timeline' },
  { id: 'ben', name: 'Ben Okafor', doing: 'Choosing a colour' },
  { id: 'chiyo', name: 'Chiyo Tanaka', away: true },
  { id: 'dario', name: 'Dario Conti' },
  { id: 'elif', name: 'Elif Kaya', doing: 'In the talk' },
  { id: 'femi', name: 'Femi Adeyemi' },
];

export default function Here() {
  const knobs = useKnobs();
  const [isBenHere, setBenHere] = useState(true);
  const [following, setFollowing] = useState<string | null>(null);
  const here = people.filter(({ id }) => id !== 'ben' || isBenHere);
  return (
    <div style={{ display: 'grid', justifyItems: 'center', gap: 20 }}>
      <Presence
        {...knobs}
        people={here}
        you="ana"
        following={following}
        onPick={(id) => setFollowing(id === following ? null : id)}
      />
      <Button onClick={() => setBenHere(!isBenHere)}>
        {isBenHere ? 'Ben leaves' : 'Ben is back'}
      </Button>
    </div>
  );
}

export const stage: StageOf = {
  start: { most: 5, label: 'Here now' },
  first: ['most', 'label'],
  defaults: { most: 5 },
  knobs: { most: { min: 1, max: 8, step: 1 } },
  inCode: {
    people: 'Who is here, as your own connection tells it.',
    you: 'Which of them looks at this page.',
    following: 'Whom this page follows: press one.',
  },
};
