import { useMemo, useState } from 'react';
import { Timeline } from '@mikepro4/pop-ui/react';
import type { BarSpan, GroupMove, TimelineGroup, TimelineRow } from '@mikepro4/pop-ui/react';
import { applyMoves, createClock, type KeyMove } from '@mikepro4/pop-ui/time';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.2, to: 2.4, open: true },
  {
    kind: 'track',
    id: 'opacity',
    name: 'Opacity',
    depth: 1,
    unit: '%',
    keys: [
      { id: 'o1', t: 0.2, v: 0, ease: 'linear' },
      { id: 'o2', t: 0.7, v: 100, ease: 'out' },
      { id: 'o3', t: 2.1, v: 100, ease: 'linear' },
      { id: 'o4', t: 2.4, v: 0, ease: 'in' },
    ],
  },
  {
    kind: 'track',
    id: 'climb',
    name: 'Climb up',
    depth: 1,
    unit: 'px',
    keys: [
      { id: 'r1', t: 0.2, v: 40, ease: 'linear' },
      { id: 'r2', t: 1, v: 0, ease: 'spring(0.8, 0.3)' },
    ],
  },
  { kind: 'bar', id: 'picture', name: 'Picture', from: 1, to: 3, height: 52 },
];

/** What comes together, for the rows by moment. */
const groups: TimelineGroup[] = [
  { id: 'opens', name: 'Opens', t: 0.2, ids: ['title'] },
  { id: 'shows', name: 'Shows the picture', t: 1, ids: ['picture'] },
];

export default function Motion() {
  const knobs = useKnobs();
  const [time, setTime] = useKnob<number>('time');
  const [zoom, setZoom] = useKnob<number>('zoom');
  const [snapping, setSnapping] = useKnob<boolean>('snapping');
  const [folded, setFolded] = useKnob<boolean>('folded');
  const [rows, setRows] = useState(start);
  const [playing, setPlaying] = useState(false);
  const clock = useMemo(() => createClock({ length: 3, fps: 24, loop: true }), []);
  const moveKeys = (moves: readonly KeyMove[]) => setRows((now) => applyMoves(now, moves));
  const moveBar = ({ row, from, to }: BarSpan) =>
    setRows((now) => now.map((one) => (one.id === row ? { ...one, from, to } : one)));
  const moveGroup = ({ bars, keys }: GroupMove) => {
    for (const bar of bars) moveBar(bar);
    moveKeys(keys);
  };
  const play = (on: boolean) => {
    setPlaying(on);
    if (on) clock.play();
    else clock.pause();
  };
  return (
    <Timeline
      {...knobs}
      length={3}
      fps={24}
      clock={clock}
      time={time}
      onTime={setTime}
      zoom={zoom}
      onZoom={setZoom}
      snapping={snapping}
      onSnapping={setSnapping}
      folded={folded}
      onFold={setFolded}
      rows={rows}
      onKeysInput={moveKeys}
      onKeysCommit={(commit) => moveKeys(commit.value)}
      onKeysCancel={moveKeys}
      onBarInput={moveBar}
      onBarCommit={(commit) => moveBar(commit.value)}
      onBarCancel={moveBar}
      groups={groups}
      onGroupInput={moveGroup}
      onGroupCommit={(commit) => moveGroup(commit.value)}
      onGroupCancel={moveGroup}
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Timeline.Transport playing={playing} onPlay={play} />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: { time: 0.5, zoom: 1, snapping: true, folded: false },
  first: ['time', 'zoom', 'look', 'rowsBy', 'snapping', 'folded', 'flush', 'resizable', 'loading', 'label'],
  defaults: { look: 'bars', rowsBy: 'layer', cornerLength: true, foldButton: true },
  knobs: { time: { min: 0, max: 3, step: 0.01, unit: 's' }, zoom: { min: 1, max: 16, step: 0.1 } },
  inCode: { onPeek: 'Where a resting mouse is, to show that moment.', length: 'The seconds it shows; the clock has the same.', fps: 'Its frames a second; the clock has the same.', tempo: 'Beats a minute, faint on the ruler.', clock: 'A player’s moment.', defaultZoom: 'The zoom it begins with.', defaultSnapping: 'Whether it holds at first.', rows: 'The bars, the tracks and the groups.', groups: 'What comes together, a row for each by moment.', selected: 'The chosen keys and bars; left out, the part keeps them.', defaultSelected: 'Those chosen at first.', newKeyEase: 'The easing a new key arrives with.', namesWidth: 'How wide the names stand.', model: 'Another engine’s mathematics.', head: 'What stands at the two ends of its head.', strip: 'What the folded head shows.', foot: 'A line of your own under the rows.', height: 'How tall it is, where it is resizable.', defaultHeight: 'How tall it is at first.', children: 'The ruler, the playhead, the transport.' },
  wide: true,
};
