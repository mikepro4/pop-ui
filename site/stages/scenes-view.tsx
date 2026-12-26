import { useState } from 'react';
import { ScenesView, type Scene, type SceneLength } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: Scene[] = [
  { id: 'interview', name: 'Interview', seconds: 3, join: 0.5 },
  { id: 'reception', name: 'Reception', seconds: 1.5 },
  { id: 'group', name: 'Group shot', seconds: 4, join: 0.4 },
  { id: 'demo', name: 'Demo', seconds: 1 },
  { id: 'credits', name: 'Credits', seconds: 2.5 },
];

const acts = [
  { id: 'one', name: 'Part one', first: 'interview', last: 'reception' },
  { id: 'two', name: 'Part two', first: 'group', last: 'credits' },
];

const grounds: Record<string, string> = {
  interview: 'linear-gradient(#101a3c, #3c4a8c)',
  reception: 'linear-gradient(#5b2a3c, #e0567a)',
  group: 'linear-gradient(#e0a15a, #7a3c1e)',
  demo: 'linear-gradient(#2a4a4c, #6ab0a4)',
  credits: 'linear-gradient(#23232b, #5a5a6a)',
};

const still = (scene: Scene) => (
  <div style={{ height: '100%', background: grounds[scene.id] }} />
);

const arriving = {
  interview: { state: 'loading', share: 0.4 },
  group: 'loading',
  demo: 'waiting',
  credits: { state: 'failed', reason: 'The font did not come' },
} as const;

export default function Film() {
  const knobs = useKnobs({ still, arriving });
  const [open, setOpen] = useKnob<string>('open');
  const [time, setTime] = useKnob<number>('time');
  const [scenes, setScenes] = useState(start);
  const setLength = ({ scene, seconds }: SceneLength) =>
    setScenes((now) => now.map((one) => (one.id === scene ? { ...one, seconds } : one)));
  const setOrder = (ids: readonly string[]) =>
    setScenes((now) => ids.flatMap((id) => now.filter((one) => one.id === id)));
  return (
    <ScenesView
      {...knobs}
      scenes={scenes}
      acts={acts}
      open={open}
      onOpen={setOpen}
      time={time}
      onTime={setTime}
      onLengthInput={setLength}
      onLengthCommit={(commit) => setLength(commit.value)}
      onLengthCancel={setLength}
      onOrderCommit={(commit) => setOrder(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { open: 'interview', time: 1, picture: { named: 'still' } },
  first: ['open', 'time', 'picture', 'ready', 'names', 'overlap', 'find', 'least', 'fps', 'label'],
  defaults: { names: 'over', fps: 30, find: 'auto' },
  knobs: { picture: { named: ['still'] }, ready: { named: ['arriving'] }, open: { options: ['interview', 'reception', 'group', 'demo', 'credits'] }, time: { min: 0, max: 12, step: 0.1, unit: 's' }, least: { min: 0, max: 120, step: 1, unit: 'px' }, fps: { options: [24, 25, 30, 60] } },
  inCode: { onPeek: 'Where a resting mouse is, to show that moment.', scenes: 'Each scene: its name and its seconds.', acts: 'Runs of scenes with a name.', selected: 'The scenes chosen together; left out, the part keeps them.', defaultSelected: 'Those chosen at first.', snap: 'What a cut or the playhead is drawn to.', tempo: 'The film’s beat.', clock: 'A player’s moment.', children: 'A TransitionLane, or a Minimap.' },
  wide: true,
};
