import { Frame, Handle } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Light() {
  const knobs = useKnobs();
  const [x, setX] = useKnob<number>('x');
  const [y, setY] = useKnob<number>('y');
  const place = (at: { x: number; y: number }) => {
    setX(at.x);
    setY(at.y);
  };
  return (
    <Frame
      title="Light"
      picture={
        <div style={{ height: '100%', background: 'linear-gradient(#e0567a, #1b2a6b)' }} />
      }
    >
      <Handle
        {...knobs}
        x={x}
        y={y}
        onInput={place}
        onCommit={(commit) => place(commit.value)}
        onCancel={place}
      />
    </Frame>
  );
}

export const stage: StageOf = {
  start: { kind: 'point', label: 'Light 1', x: 0.4, y: 0.5, colour: '#ff6a4d', tag: '1' },
  first: ['kind', 'label', 'x', 'y', 'colour', 'tag', 'tagAt', 'axis', 'selected', 'disabled'],
  defaults: { tagAt: 'top-right' },
  knobs: { x: { min: 0, max: 1, step: 0.01 }, y: { min: 0, max: 1, step: 0.01 }, step: { min: 0.001, max: 0.1, step: 0.001 } },
  inCode: { loupe: 'Paints what a finger covers: see useLoupe.', stalk: 'Where a knob’s stalk starts.', range: 'The number its value says first, and the range it moves in.' },
  width: 360,
};
