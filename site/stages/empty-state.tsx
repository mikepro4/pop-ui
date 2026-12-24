import { EmptyState } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function NoKeys() {
  const knobs = useKnobs();
  return (
    <EmptyState
      {...knobs}
      action={<Button onClick={() => console.log('add a motion')}>Add a motion</Button>}
    />
  );
}

export const stage: StageOf = {
  start: { title: 'No keys yet', text: 'Press the diamond beside a value, or add a motion.' },
  first: ['title', 'text', 'icon', 'place', 'level'],
  defaults: { level: undefined },
  inCode: { picture: 'A window’s picture of what will come.', action: 'The one thing to do.', secondary: 'At most a second, quiet one.' },
  width: 280,
};
