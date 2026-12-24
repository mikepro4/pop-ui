import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const rows: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.2, to: 2.1 },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 1, to: 3 },
];

export default function Scrubbed() {
  const knobs = useKnobs();
  const [time, setTime] = useState(1.2);
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead
        {...knobs}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['flag', 'peek'],
  wide: true,
};
