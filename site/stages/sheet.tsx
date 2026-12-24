import { useState } from 'react';
import { Button, Dial, Sheet, type Detent } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function GlowSheet() {
  const knobs = useKnobs();
  const [detent, setDetent] = useState<Detent | 'closed'>('closed');
  const [glow, setGlow] = useState(20);
  return (
    <>
      <Button onClick={() => setDetent('half')}>Glow</Button>
      <Sheet
        {...knobs}
        detent={detent}
        onDetent={setDetent}
      >
        <Dial
          label="Glow"
          unit="px"
          value={glow}
          min={0}
          max={100}
          step={1}
          resetValue={20}
          onInput={setGlow}
          onCommit={(commit) => setGlow(commit.value)}
        />
      </Sheet>
    </>
  );
}

export const stage: StageOf = {
  start: { title: 'Glow', closable: true },
  first: ['title', 'closable', 'modal', 'scrim', 'side', 'bottom', 'done'],
  defaults: { side: 'auto', bottom: 0 },
  knobs: { bottom: { min: 0, max: 200, unit: 'px' }, done: { kind: 'text' } },
  inCode: { detent: 'How far it is up: the code holds it.', defaultDetent: 'Where it begins, when it keeps that itself.', detents: 'The heights it stops at.', heights: 'How tall each of them is.', drive: 'What is moved as it rises.', children: 'What it holds.' },
};
