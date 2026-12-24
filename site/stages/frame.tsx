import { useState } from 'react';
import { ValueRow } from '@mikepro4/pop-ui/draft';
import { Frame, Handle } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Spot() {
  const knobs = useKnobs();
  const [at, setAt] = useState({ x: 0.5, y: 0.5 });
  return (
    <Frame
      {...knobs}
      picture={
        <div style={{ height: '100%', background: 'linear-gradient(#e0567a, #1b2a6b)' }} />
      }
      foot={
        <ValueRow
          label="Across"
          value={at.x}
          min={0}
          max={1}
          step={0.01}
          resetValue={0.5}
          onInput={(x) => setAt({ ...at, x })}
          onCommit={(commit) => setAt({ ...at, x: commit.value })}
        />
      }
    >
      <Handle
        kind="point"
        label="Spot"
        x={at.x}
        y={at.y}
        onInput={setAt}
        onCommit={(commit) => setAt(commit.value)}
        onCancel={setAt}
      />
    </Frame>
  );
}

export const stage: StageOf = {
  start: { title: 'Spot', ratio: 1.78 },
  first: ['title', 'head', 'ratio', 'disabled', 'loading', 'label'],
  defaults: { head: true },
  knobs: { ratio: { min: 1, max: 2.4, step: 0.01 } },
  inCode: { actions: 'Icon buttons in its head.', picture: 'Your picture: a still, a canvas, a map.', view: 'Where the picture is looked at from.', defaultView: 'Where it is looked at from at first.', foot: 'The exact numbers the handles move.', children: 'The handles.' },
  width: 360,
};
