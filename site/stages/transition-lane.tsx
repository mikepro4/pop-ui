import { useState } from 'react';
import { ScenesView, TransitionLane, type CutMove, type Join } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const kinds = [
  { id: 'dissolve', name: 'Dissolve' },
  { id: 'push', name: 'Push' },
  { id: 'wipe', name: 'Wipe' },
];

const house = [
  { name: 'Gentle stop', ease: 'cubic-bezier(0.2, 0.9, 0.1, 1)' },
  { name: 'Lift', ease: 'spring(0.7, 0.4)' },
];

const calm = (ease: string) => !/^(spring|steps)/.test(ease);

export default function Film() {
  const knobs = useKnobs({ house, calm });
  const [open, setOpen] = useState('interview');
  const [selected, setSelected] = useKnob<string | null>('selected');
  const [scenes, setScenes] = useState([
    { id: 'interview', name: 'Interview', seconds: 3 },
    { id: 'reception', name: 'Reception', seconds: 2.5 },
    { id: 'group', name: 'Group shot', seconds: 4 },
    { id: 'credits', name: 'Credits', seconds: 2.5 },
  ]);
  const [joins, setJoins] = useState<readonly Join[]>([
    { scene: 'interview', kind: 'dissolve', frames: 18, ease: 'in-out' },
    { scene: 'group', kind: 'push', frames: 12, ease: 'out' },
  ]);
  const joined = scenes.map((scene) => {
    const frames = joins.find((join) => join.scene === scene.id)?.frames ?? 0;
    return { ...scene, join: frames / 24 };
  });
  const moveCut = ({ scene, seconds, next, nextSeconds }: CutMove) =>
    setScenes((now) =>
      now.map((one) => {
        if (one.id === scene) return { ...one, seconds };
        return one.id === next ? { ...one, seconds: nextSeconds } : one;
      }),
    );
  return (
    <ScenesView
      scenes={joined}
      open={open}
      onOpen={setOpen}
      fps={24}
      overlap={knobs.overlap}
    >
      <TransitionLane
        {...knobs}
        joins={joins}
        kinds={kinds}
        selected={selected}
        onSelect={setSelected}
        onJoinsInput={setJoins}
        onJoinsCommit={(commit) => setJoins(commit.value)}
        onJoinsCancel={setJoins}
        onCutInput={moveCut}
        onCutCommit={(commit) => moveCut(commit.value)}
        onCutCancel={moveCut}
      />
    </ScenesView>
  );
}

export const stage: StageOf = {
  start: { selected: 'interview', overlap: true },
  also: { overlap: 'ScenesView' },
  first: ['selected', 'overlap', 'own', 'house', 'houseName', 'ownInAll', 'tapKeeps', 'allows'],
  knobs: { own: { named: ['house'] }, house: { named: ['house'] }, allows: { named: ['calm'] }, selected: { options: ['interview', 'reception', 'group', null] } },
  inCode: { joins: 'The transitions, each by the scene it comes after.', kinds: 'The kinds you offer.' },
  wide: true,
};
