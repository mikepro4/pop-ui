import { EaseRow } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const house = [
  { name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' },
  { name: 'Lift', ease: 'spring(0.7, 0.4)' },
];

const calm = (ease: string) => !/^(spring|steps)/.test(ease);

export default function Arrives() {
  const knobs = useKnobs({ house, calm });
  const [ease, setEase] = useKnob<string>('ease');
  return (
    <EaseRow
      {...knobs}
      ease={ease}
      onInput={setEase}
      onCommit={(commit) => setEase(commit.value)}
      onCancel={setEase}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Arrives', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)', own: { named: 'house' } },
  first: ['label', 'ease', 'own', 'shelvesInAll', 'tapKeeps', 'allows', 'mixed', 'disabled'],
  knobs: { own: { named: ['house'] }, allows: { named: ['calm'] }, ease: { kind: 'text' } },
  inCode: { house: 'The easings a team keeps.', houseName: 'What their shelf is called.', open: 'That the library your onOpenLibrary docked is open.' },
  width: 280,
};
