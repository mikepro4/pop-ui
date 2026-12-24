import { useState } from 'react';
import { StepsCard, type CardStepState } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Connect() {
  const knobs = useKnobs();
  const [at, setAt] = useState(0);
  const state = (i: number): CardStepState => (i < at ? 'done' : i === at ? 'next' : 'to-come');
  return (
    <StepsCard
      {...knobs}
      onAction={() => setAt(at + 1)}
      steps={[
        {
          id: 'install',
          title: 'Install the helper',
          more: 'For Mac, 12 MB.',
          state: state(0),
          action: 'Download',
        },
        {
          id: 'approve',
          title: 'Approve this browser',
          more: 'It asks once.',
          state: state(1),
          action: 'Approve',
        },
      ]}
      done={{ title: 'Connected', lead: 'Ask for anything.' }}
    />
  );
}

export const stage: StageOf = {
  start: { title: 'Connect your account', lead: 'Two steps, about a minute, once.' },
  first: ['title', 'lead', 'foot', 'label'],
  knobs: { foot: { kind: 'text' } },
  inCode: { steps: 'Each step and its state.', picture: 'A small picture over the words.', done: 'What stands there once every step is done.' },
  width: 320,
};
