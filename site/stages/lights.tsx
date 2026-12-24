import { useState } from 'react';
import { Lights, type LightsValue } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const start: LightsValue = {
  lights: [
    { id: 'one', x: 0.4, y: 0.35, rx: 0.5, ry: 0.4, angle: 20, strength: 1, colour: '#ff6a4d' },
    { id: 'two', x: 1.3, y: 0.7, rx: 0.6, ry: 0.4, angle: -30, strength: 1, colour: '#3c6cff' },
  ],
  zoom: 1,
  x: 0,
  y: 0,
  turn: 0,
  edge: 2,
  aspect: 16 / 9,
  reading: 'paint',
  sequence: [],
  ground: '#0b0d1a',
};

export default function Ground() {
  const knobs = useKnobs();
  const [value, setValue] = useState(start);
  return (
    <Lights
      {...knobs}
      value={value}
      onInput={setValue}
      onCommit={(commit) => setValue(commit.value)}
      onCancel={setValue}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'The ground' },
  first: ['label', 'ratio', 'max', 'loading'],
  knobs: { ratio: { min: 1, max: 2.4, step: 0.1 }, max: { min: 1, max: 16, step: 1 } },
  inCode: { value: 'The lights and the whole arrangement.', locked: 'The lights the picture does not move.', selected: 'The chosen lights; left out, the part keeps them.', defaultSelected: 'The lights chosen as it first appears.', actions: 'Your own buttons at the end of its tools.', extra: 'Your own rows under its numbers.' },
  width: 360,
};
