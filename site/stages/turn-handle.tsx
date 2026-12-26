import { useState } from 'react';
import { CanvasView } from '@mikepro4/pop-ui/react';
import { TurnHandle } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };

const box = { x: 440, y: 260, w: 400, h: 240 };

export default function Turning() {
  const knobs = useKnobs();
  const [turn, setTurn] = useState(-8);
  return (
    <div style={{ height: 360, width: '100%' }}>
      <CanvasView label="Picture" frame={frame}>
        <div style={{ width: '100%', height: '100%', background: '#1b2a6b' }} />
        <div
          style={{
            display: 'grid',
            placeItems: 'center',
            position: 'absolute',
            left: box.x,
            top: box.y,
            width: box.w,
            height: box.h,
            rotate: `${turn}deg`,
            fontSize: 36,
            color: '#1b2a6b',
            background: '#f0b48a',
          }}
        >
          Turn me
        </div>
        <TurnHandle
          {...knobs}
          box={{ ...box, turn }}
          onInput={setTurn}
          onCommit={(commit) => setTurn(commit.value)}
          onCancel={(gesture, back) => setTurn(back)}
        />
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Turn' },
  first: ['step', 'disabled', 'label'],
  knobs: { step: { min: 1, max: 90, step: 1, unit: '°' } },
  inCode: { loupe: 'Paints what a finger covers: see useLoupe.', box: 'What it turns.', pivot: 'What that turns about. Left out, its middle.' },
  wide: true,
};
