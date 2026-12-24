import { SpringPad } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Bounce() {
  const knobs = useKnobs();
  const [ease, setEase] = useKnob<string>('ease');
  return (
    <SpringPad
      {...knobs}
      ease={ease}
      onInput={setEase}
      onCommit={(commit) => setEase(commit.value)}
      onCancel={setEase}
    />
  );
}

export const stage: StageOf = {
  start: { ease: 'spring(0.6, 0.3)', span: 0.6 },
  first: ['ease', 'span', 'disabled', 'label'],
  knobs: { ease: { kind: 'text' }, span: { min: 0.1, max: 4, step: 0.1, unit: 's' } },
  width: 240,
};
