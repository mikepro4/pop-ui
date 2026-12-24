import { useState } from 'react';
import { Focus, type FocusValue } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const boxes = [1, 9 / 16];

const picture = (
  <div
    style={{
      width: '100%',
      height: '100%',
      background: `radial-gradient(circle at 62% 38%, #ffe2a8 0 6%, transparent 7%),
        linear-gradient(#e08a5a, #7a4b8c 60%, #1b2a6b)`,
    }}
  />
);

export default function Kept() {
  const knobs = useKnobs();
  const [focus, setFocus] = useState<FocusValue>({ x: 0.62, y: 0.38, crop: null });
  return (
    <Focus
      {...knobs}
      picture={picture}
      value={focus}
      boxes={boxes}
      onInput={setFocus}
      onCommit={(commit) => setFocus(commit.value)}
      onCancel={setFocus}
    />
  );
}

export const stage: StageOf = {
  start: { title: 'Focus and crop', ratio: 1.5 },
  first: ['title', 'crop', 'least', 'ratio', 'loading', 'disabled', 'label'],
  defaults: { least: 0.1 },
  knobs: { least: { min: 0.01, max: 0.9, step: 0.01 }, ratio: { min: 0.7, max: 2.4, step: 0.01 } },
  inCode: { value: 'The point, and the crop or none.', picture: 'Your still.', boxes: 'Shapes of boxes whose kept part is drawn.', actions: 'Icon buttons in its head.' },
  width: 320,
};
