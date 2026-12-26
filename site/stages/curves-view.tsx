import { useState } from 'react';
import { CurvesView, Timeline } from '@mikepro4/pop-ui/draft';
import type { CurveTrack } from '@mikepro4/pop-ui/react';
import { applyMoves, type KeyMove } from '@mikepro4/pop-ui/time';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: CurveTrack[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    keys: [
      { id: 'o1', t: 0.2, v: 0, ease: 'linear' },
      { id: 'o2', t: 0.9, v: 100, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { id: 'o3', t: 2, v: 100, ease: 'linear' },
    ],
  },
  {
    id: 'climb',
    name: 'Climb up',
    unit: 'px',
    keys: [
      { id: 'r1', t: 0.2, v: 40, ease: 'linear' },
      { id: 'r2', t: 1.2, v: 0, ease: 'spring(0.9, 0.35)' },
    ],
  },
];

const house = [
  { name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' },
  { name: 'Lift', ease: 'spring(0.7, 0.4)' },
];

export default function Curves() {
  const knobs = useKnobs({ house });
  const [active, setActive] = useKnob<string>('active');
  const [mode, setMode] = useKnob<'value' | 'speed'>('mode');
  const [tracks, setTracks] = useState(start);
  const [time, setTime] = useState(0.5);
  const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
  return (
    <Timeline
      length={2.4}
      fps={24}
      time={time}
      onTime={setTime}
      rows={tracks.map((track) => ({ kind: 'track', ...track }))}
      onKeysInput={apply}
      onKeysCommit={(commit) => apply(commit.value)}
      onKeysCancel={apply}
      resizable
      defaultHeight={360}
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
      <CurvesView
        {...knobs}
        tracks={tracks}
        active={active}
        onActive={setActive}
        mode={mode}
        onMode={setMode}
        onInput={apply}
        onCommit={(commit) => apply(commit.value)}
        onCancel={apply}
      />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: { active: 'opacity', mode: 'value' },
  first: ['active', 'mode', 'box', 'library', 'own', 'house', 'houseName', 'ownInAll', 'tapKeeps', 'foldBelow', 'loading', 'label'],
  defaults: { library: true, box: true },
  knobs: { own: { named: ['house'] }, house: { named: ['house'] }, active: { options: ['opacity', 'climb'] }, foldBelow: { min: 100, max: 400, step: 4, unit: 'px' } },
  inCode: { tracks: 'The values, each with its keys.', defaultMode: 'The graph it begins with.', selected: 'The chosen keys; left out, the part keeps them.', defaultSelected: 'The keys chosen at first.', model: 'Another engine’s mathematics.', empty: 'What stands there for a value without keys.' },
  wide: true,
};
