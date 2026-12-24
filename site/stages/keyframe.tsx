import { Keyframe } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function OpacityKey() {
  const knobs = useKnobs();
  const [state, setState] = useKnob<'none' | 'some' | 'here'>('state');
  return (
    <Keyframe
      {...knobs}
      state={state}
      onToggle={() => setState(state === 'here' ? 'none' : 'here')}
    />
  );
}

export const stage: StageOf = {
  start: { state: 'some', label: 'Opacity' },
  first: ['state', 'label', 'disabled'],
};
