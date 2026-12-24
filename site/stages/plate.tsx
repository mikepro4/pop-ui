import { Plate, type LabelLook } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const look: LabelLook = {
  v: 1,
  shape: { corners: 1.2, smooth: true, padX: 1.6, padY: 1.4 },
  fills: [
    {
      paint: { kind: 'linear', angle: 160, stops: [[0, '#2a2f4a'], [1, '#0b0d1a']] },
      opacity: 1,
    },
  ],
  border: {
    width: 0.07,
    paint: { kind: 'linear', angle: 160, stops: [[0, '#8f7dff'], [1, '#2a2f4a']] },
    opacity: 1,
    style: 'solid',
  },
  ring: null,
  shadows: [],
  glass: null,
  light: { top: 0.1, edge: 0 },
  words: { size: 15, weight: 400, tracking: 0, caps: false, family: 'sans', colour: '#FFFFFF' },
  icon: null,
  ground: 'both',
};

export default function Price() {
  const knobs = useKnobs();
  return (
    <Plate
      {...knobs}
      look={look}
      render={<section />}
    >
      <h3 style={{ margin: 0 }}>Pro</h3>
      <p style={{ margin: '8px 0 0' }}>Everything in Starter, and the team.</p>
    </Plate>
  );
}

export const stage: StageOf = {
  start: { ground: '#0A0A0B' },
  first: ['ground'],
  inCode: { style: 'Laid over the look.', look: 'What it looks like, as plain data: see Look.', children: 'What stands on it.' },
};
