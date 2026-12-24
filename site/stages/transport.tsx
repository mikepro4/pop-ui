import { useMemo, useState } from 'react';
import { Transport } from '@mikepro4/pop-ui/draft';
import { createClock } from '@mikepro4/pop-ui/time';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Player() {
  const knobs = useKnobs();
  const [playing, setPlaying] = useKnob<boolean>('playing');
  const [loop, setLoop] = useKnob<boolean>('loop');
  const [time, setTime] = useState(0);
  const clock = useMemo(() => createClock({ length: 12, fps: 24, loop: true }), []);
  return (
    <Transport
      {...knobs}
      length={12}
      fps={24}
      clock={clock}
      time={time}
      onTime={(t) => {
        setTime(t);
        clock.seek(t);
      }}
      playing={playing}
      onPlay={(on) => {
        setPlaying(on);
        if (on) clock.play();
        else clock.pause();
      }}
      loop={loop}
      onLoop={(on) => {
        setLoop(on);
        clock.setLoop(on);
      }}
    />
  );
}

export const stage: StageOf = {
  start: { playing: false, loop: true },
  first: ['playing', 'loop', 'rate'],
  defaults: { rate: undefined },
  knobs: { rate: { options: [0.25, 0.5, 1, 2] } },
  inCode: { time: 'The moment.', length: 'The seconds it plays.', fps: 'Its frames a second.', clock: 'The player.', start: 'What stands before its buttons.', ready: 'What it waits for: see Readiness.' },
};
