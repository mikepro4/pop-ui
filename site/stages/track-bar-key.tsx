import { useState } from 'react';
import { Timeline, type TimelineRow } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Rows() {
  const knobs = useKnobs();
  const [time, setTime] = useState(0.5);
  const rows: TimelineRow[] = [
    { kind: 'bar', id: 'title', name: 'Title', from: 0.2, to: 2.4, open: true, hue: knobs.hue },
    {
      kind: 'track',
      id: 'opacity',
      name: 'Opacity',
      depth: 1,
      keys: [
        { id: 'k1', t: 0.4, v: 0, ease: 'linear' },
        { id: 'k2', t: 1.2, v: 100, ease: knobs.ease },
        { id: 'k3', t: 2.2, v: 0, ease: 'hold' },
      ],
    },
  ];
  return (
    <Timeline
      length={3}
      fps={24}
      time={time}
      onTime={setTime}
      rows={rows}
      renderRow={(row, parts) =>
        row.kind === 'bar' ? <parts.Bar row={{ ...row, locked: knobs.locked }} /> : null
      }
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
    </Timeline>
  );
}

export const stage: StageOf = {
  start: { ease: 'out', hue: '1', locked: false },
  first: ['ease', 'hue', 'locked'],
  own: {
    ease: { says: 'How the value arrives at the second key, which is its shape: a diamond eased, a circle linear, a square held.', options: ['out', 'linear', 'hold'] },
    hue: { says: 'The hue of the bar’s kind.', options: ['1', '2', '3', '4', '5', '6', '7'] },
    locked: { says: 'The bar is chosen by a press, and does not move.', kind: 'switch' },
  },
  of: null,
  wide: true,
};
