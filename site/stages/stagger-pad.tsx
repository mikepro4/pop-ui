import { useState } from 'react';
import { StaggerPad, type Stagger } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const house = [
  { name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' },
  { name: 'Lift', ease: 'spring(0.7, 0.4)' },
];

const calm = (ease: string) => !/^(spring|steps)/.test(ease);

export default function Letters() {
  const knobs = useKnobs({ house, calm });
  const [stagger, setStagger] = useState<Stagger>({ gap: 0.04, order: 'forward', pace: 'linear' });
  return (
    <StaggerPad
      {...knobs}
      value={stagger}
      onInput={setStagger}
      onCommit={(commit) => setStagger(commit.value)}
      onCancel={setStagger}
    />
  );
}

export const stage: StageOf = {
  start: { count: 9 },
  first: ['count', 'each', 'own', 'house', 'houseName', 'ownInAll', 'tapKeeps', 'allows', 'label', 'mixed', 'disabled'],
  defaults: { each: 0.6 },
  knobs: { own: { named: ['house'] }, house: { named: ['house'] }, allows: { named: ['calm'] }, count: { min: 1, max: 40, step: 1 }, each: { min: 0.1, max: 2, step: 0.1, unit: 's' } },
  inCode: { value: 'The gap, the order and the pace.' },
  width: 280,
};
