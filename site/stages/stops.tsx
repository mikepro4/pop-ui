import { useState } from 'react';
import { Stops, type ColourStop } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Gradient() {
  const knobs = useKnobs();
  const [stops, setStops] = useState<readonly ColourStop[]>([
    [0, '#1b2a6b'],
    [0.55, '#e0567a'],
    [1, '#ffd08a'],
  ]);
  return (
    <Stops
      {...knobs}
      value={stops}
      onInput={setStops}
      onCommit={(commit) => setStops(commit.value)}
      onCancel={setStops}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Gradient' },
  first: ['label', 'closes', 'alpha', 'max', 'mixed', 'disabled', 'loading'],
  knobs: { max: { min: 2, max: 128, step: 1 } },
  inCode: { value: 'Each stop: its place from 0 to 1, and its colour.', palette: 'The named colours a stop can follow.', ticks: 'Marks of other things over the bar.', selected: 'The chosen stop; left out, the part keeps it.' },
  width: 320,
};
