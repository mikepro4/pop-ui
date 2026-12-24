import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const rows: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 5 },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 3, to: 12 },
];

export default function Film() {
  const knobs = useKnobs();
  const [format, setFormat] = useKnob<'seconds' | 'timecode'>('format');
  const [time, setTime] = useState(2);
  return (
    <Timeline length={12} fps={25} tempo={120} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler
        {...knobs}
        format={format}
        onFormat={setFormat}
      />
      <Timeline.Playhead />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: { format: 'seconds' },
  first: ['format', 'beats'],
  wide: true,
};
