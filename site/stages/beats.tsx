import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/react';
import { Beats, type Tempo } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const tempo: Tempo = { bpm: 128, first: 0.12 };

const cuts = [
  { t: 0, label: 'The cut into this scene' },
  { t: 4, label: 'The cut out of it' },
];

const rows: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.6, to: 2.5 },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 1.5, to: 4 },
];

export default function OnTheBeat() {
  const knobs = useKnobs();
  const [time, setTime] = useState(1);
  return (
    <Timeline length={4} fps={24} tempo={128} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Beats
        {...knobs}
        tempo={tempo}
        cuts={cuts}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['lanes', 'snap', 'offset'],
  knobs: { offset: { min: 0, max: 8, step: 0.01, unit: 's' } },
  inCode: { tempo: 'Its beats a minute, and where the first one falls.', cuts: 'The cuts at the two ends: how far each is off the beat.' },
  wide: true,
};
