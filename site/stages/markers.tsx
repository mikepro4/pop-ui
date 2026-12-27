import { useState } from 'react';
import { Markers } from '@mikepro4/pop-ui/draft';
import type { Marker, WorkArea } from '@mikepro4/pop-ui/draft';
import { useHistory, Timeline, type TimelineRow } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const rows: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.2, to: 2.1 },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 1, to: 3 },
];

export default function Marked() {
  const knobs = useKnobs();
  const [time, setTime] = useState(1.4);
  const [markers, setMarkers] = useState<readonly Marker[]>([
    { id: 'lands', t: 0.9, name: 'Lands', hue: 4 },
    { id: 'leaves', t: 2.1, name: 'Leaves', hue: 2 },
  ]);
  const [area, setArea] = useState<WorkArea | null>({ from: 0.4, to: 2.6 });
  const history = useHistory();
  return (
    <Timeline length={3} fps={24} time={time} onTime={setTime} rows={rows}>
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Markers
        {...knobs}
        markers={markers}
        onMarkersInput={setMarkers}
        onMarkersCancel={setMarkers}
        onMarkersCommit={(commit) => {
          setMarkers(commit.value);
          history.record(commit, setMarkers);
        }}
        workArea={area}
        onWorkAreaInput={setArea}
        onWorkAreaCancel={setArea}
        onWorkAreaCommit={(commit) => {
          setArea(commit.value);
          history.record(commit, setArea);
        }}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['snap'],
  inCode: { markers: 'The moments with a name.', workArea: 'The span that loops.' },
  wide: true,
};
