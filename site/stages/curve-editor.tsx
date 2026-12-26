import { useState } from 'react';
import { CurveEditor, type CurveTrack } from '@mikepro4/pop-ui/react';
import { applyMoves, type KeyMove } from '@mikepro4/pop-ui/time';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: CurveTrack[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    clip: [0, 100],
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
  const [zoom, setZoom] = useKnob<number>('zoom');
  const [tracks, setTracks] = useState(start);
  const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
  return (
    <CurveEditor
      {...knobs}
      defaultSelected={['o1', 'o2', 'o3']}
      tracks={tracks}
      active={active}
      onActive={setActive}
      mode={mode}
      onMode={setMode}
      zoom={zoom}
      onZoom={setZoom}
      onInput={apply}
      onCommit={(commit) => apply(commit.value)}
      onCancel={apply}
    />
  );
}

export const stage: StageOf = {
  start: { length: 2.4, fps: 24, active: 'opacity', mode: 'value', zoom: 1 },
  first: ['active', 'mode', 'box', 'library', 'own', 'house', 'houseName', 'ownInAll', 'tapKeeps', 'length', 'fps', 'time', 'zoom', 'loading', 'label'],
  defaults: { time: 0, library: true, box: true },
  knobs: { own: { named: ['house'] }, house: { named: ['house'] }, active: { options: ['opacity', 'climb'] }, length: { min: 0.5, max: 10, step: 0.1, unit: 's' }, fps: { options: [24, 25, 30, 60] }, time: { min: 0, max: 2.4, step: 0.01, unit: 's' }, zoom: { min: 1, max: 12, step: 0.1 } },
  inCode: { tracks: 'The values, each with its keys.', defaultMode: 'The graph it begins with.', clock: 'A player’s moment.', snap: 'What a dragged key lands on.', selected: 'The chosen keys; left out, the part keeps them.', defaultSelected: 'The keys chosen at first.', model: 'Another engine’s mathematics.' },
  wide: true,
};
