import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { applyMoves, type KeyMove } from '@mikepro4/pop-ui/time';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: TimelineRow[] = [
  {
    kind: 'track',
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    keys: [
      { id: 'a', t: 0.4, v: 0, ease: 'linear' },
      { id: 'b', t: 1.6, v: 100, ease: 'out' },
      { id: 'c', t: 2.6, v: 40, ease: 'in-out' },
    ],
  },
];

export default function OneKey() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [time, setTime] = useState(1);
  const [rows, setRows] = useState(start);
  const moveKeys = (moves: readonly KeyMove[]) => setRows((now) => applyMoves(now, moves));
  return (
    <Timeline
      length={3}
      fps={24}
      time={time}
      onTime={setTime}
      rows={rows}
      onKeysInput={moveKeys}
      onKeysCommit={(commit) => moveKeys(commit.value)}
      onKeysCancel={moveKeys}
      head={{ start: <Button onClick={() => setOpen(!open)}>The second key</Button> }}
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Timeline.KeyPopover
        {...knobs}
        row="opacity"
        keys={['b']}
        open={open}
        onOpenChange={setOpen}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: { open: false },
  first: ['open'],
  inCode: { row: 'The track it is about.', keys: 'The keys it sets.', anchor: 'What it stands at. Left out, the key.' },
  wide: true,
};
