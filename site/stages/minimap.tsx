import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/react';
import { Minimap } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const rows: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 3 },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 2, to: 8 },
  { kind: 'bar', id: 'sound', name: 'Sound', from: 0, to: 12 },
];

export default function Zoomed() {
  const knobs = useKnobs();
  const [time, setTime] = useState(1.5);
  const [zoom, setZoom] = useState(3);
  return (
    <Timeline
      length={12}
      fps={24}
      time={time}
      onTime={setTime}
      rows={rows}
      zoom={zoom}
      onZoom={setZoom}
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Minimap
        {...knobs}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['show', 'open', 'label'],
  defaults: { show: undefined, open: undefined },
  knobs: { open: { options: ['title', 'picture', 'sound'] } },
  inCode: { spans: 'What it draws: here the Timeline’s bars.', length: 'Outside a Timeline: how long the whole is.', view: 'There too: the part in view.', time: 'There too: the moment.', clock: 'There too: a player’s clock.', dim: 'What Find leaves out, drawn faint.' },
  wide: true,
};
