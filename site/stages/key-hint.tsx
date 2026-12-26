import { KeyHint } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Hint() {
  const knobs = useKnobs();
  return (
    <p style={{ margin: 0 }}>
      Fold the layers with{' '}
      <KeyHint
        {...knobs}
      />
    </p>
  );
}

export const stage: StageOf = {
  start: { keys: '⌥ ⌘ 1', showOnTouch: true },
  first: ['keys', 'look', 'platform', 'otherKeys', 'showOnTouch'],
  defaults: { platform: undefined },
};
