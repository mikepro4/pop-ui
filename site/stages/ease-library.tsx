import { EaseLibrary } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const house = [
  { name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' },
  { name: 'Lift', ease: 'spring(0.7, 0.4)' },
];

const calm = (ease: string) => !/^(spring|steps)/.test(ease);

export default function Easings() {
  const knobs = useKnobs({ house, calm });
  const [value, setValue] = useKnob<string>('value');
  return (
    <div style={{ height: 360 }}>
      <EaseLibrary
        {...knobs}
        value={value}
        onPick={setValue}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { value: 'spring(0.5, 0.3)' },
  first: ['value', 'house', 'houseName', 'own', 'shelvesInAll', 'allows', 'layout', 'tapKeeps', 'loading', 'label'],
  defaults: { layout: 'dock' },
  knobs: { house: { named: ['house'] }, own: { named: ['house'] }, allows: { named: ['calm'] }, value: { kind: 'text' } },
  inCode: { starred: 'The presets with a star.', defaultStarred: 'Those that have one at first.', recent: 'The easings picked last.', first: 'What the strip leads with.', presets: 'The presets it shows.' },
};
