import { IconButton } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Lock() {
  const knobs = useKnobs();
  const [pressed, setPressed] = useKnob<boolean>('pressed');
  return (
    <IconButton
      {...knobs}
      pressed={pressed}
      onClick={() => setPressed(!pressed)}
    />
  );
}

export const stage: StageOf = {
  start: { icon: { icon: 'LockIcon' }, label: 'Lock', keys: '⇧ ⌘ L', pressed: false },
  first: ['icon', 'label', 'keys', 'more', 'tone', 'pressed', 'disabled'],
};
