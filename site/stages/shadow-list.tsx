import { useState } from 'react';
import { ShadowList, type LookShadow } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const shadows: LookShadow[] = [
  { kind: 'inner', x: 0, y: 0.1, blur: 0.1, spread: 0, colour: '#ffffff', opacity: 0.35 },
  { kind: 'drop', x: 0, y: 0.2, blur: 0.4, spread: 0, colour: '#1f3a5f', opacity: 0.3 },
  { kind: 'drop', x: 0, y: 1, blur: 2, spread: -0.4, colour: '#1f3a5f', opacity: 0.4 },
];

export default function Shadows() {
  const knobs = useKnobs();
  const [value, setValue] = useState<readonly LookShadow[]>(shadows);
  return (
    <ShadowList
      {...knobs}
      value={value}
      onInput={setValue}
      onCancel={setValue}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { em: 16 },
  first: ['em', 'most', 'disabled'],
  knobs: { em: { min: 8, max: 64, step: 1, unit: 'px' }, most: { min: 1, max: 8, step: 1 } },
  inCode: { value: 'The shadows, the top one first: the part changes them.' },
  width: 300,
};
