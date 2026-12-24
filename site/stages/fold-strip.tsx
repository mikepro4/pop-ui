import { useState } from 'react';
import { FoldStrip, type StripSpan } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const scenes: StripSpan[] = [
  { id: 'interview', name: 'Interview', from: 0, to: 3, group: 'Part one' },
  { id: 'reception', name: 'Reception', from: 3, to: 4.5, group: 'Part one' },
  { id: 'group', name: 'Group shot', from: 4.5, to: 9, group: 'Part two' },
  { id: 'credits', name: 'Credits', from: 9, to: 12, group: 'Part two' },
];

export default function Folded() {
  const knobs = useKnobs();
  const [time, setTime] = useKnob<number>('time');
  const [open, setOpen] = useKnob<string>('open');
  return (
    <FoldStrip
      {...knobs}
      length={12}
      fps={24}
      time={time}
      onTime={setTime}
      open={open}
      onOpenSpan={setOpen}
      spans={scenes}
    />
  );
}

export const stage: StageOf = {
  start: { time: 2, open: 'interview' },
  first: ['time', 'open', 'label'],
  knobs: { time: { min: 0, max: 12, step: 0.1, unit: 's' }, open: { options: ['interview', 'reception', 'group', 'credits'] } },
  inCode: { length: 'The seconds it stands for.', fps: 'Its frames a second.', clock: 'A player’s moment.', spans: 'The parts of the length.' },
  wide: true,
};
