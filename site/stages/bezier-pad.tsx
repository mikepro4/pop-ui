import { BezierPad } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const calm = (ease: string) => !/^(spring|steps)/.test(ease);

export default function Curve() {
  const knobs = useKnobs({ calm });
  const [ease, setEase] = useKnob<string>('ease');
  return (
    <BezierPad
      {...knobs}
      ease={ease}
      onInput={setEase}
      onCommit={(commit) => setEase(commit.value)}
      onCancel={setEase}
    />
  );
}

export const stage: StageOf = {
  start: { ease: 'cubic-bezier(0.65, 0, 0.35, 1)' },
  first: ['ease', 'snap', 'numbers', 'allows', 'mixed', 'disabled', 'label'],
  knobs: { allows: { named: ['calm'] }, ease: { kind: 'text' } },
  width: 240,
};
