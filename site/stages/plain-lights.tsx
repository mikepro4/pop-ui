import { PlainLights, type LightsValue } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const lights: LightsValue = {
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

export default function Lights() {
  const knobs = useKnobs();
  return (
    <div style={{ aspectRatio: '16 / 9' }}>
      <PlainLights
        {...knobs}
        value={lights}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'A warm light and a cold one', ratio: 1.78 },
  first: ['label', 'cells', 'ratio', 'rough'],
  knobs: { cells: { min: 8, max: 320, step: 8 }, ratio: { min: 1, max: 2.4, step: 0.01 } },
  inCode: { value: 'The lights and the whole arrangement.' },
  width: 360,
};
