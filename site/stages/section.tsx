import { useState } from 'react';
import { ValueRow } from '@mikepro4/pop-ui/draft';
import { Section } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Group() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [spread, setSpread] = useState(20);
  const [level, setLevel] = useState(60);
  return (
    <Section
      {...knobs}
      open={open}
      onOpenChange={setOpen}
    >
      <ValueRow
        label="Spread"
        unit="px"
        value={spread}
        min={0}
        max={100}
        step={1}
        resetValue={20}
        onInput={setSpread}
        onCommit={(commit) => setSpread(commit.value)}
      />
      <ValueRow
        label="Level"
        unit="%"
        value={level}
        min={0}
        max={100}
        step={1}
        resetValue={60}
        onInput={setLevel}
        onCommit={(commit) => setLevel(commit.value)}
      />
    </Section>
  );
}

export const stage: StageOf = {
  start: { title: 'Glow', open: true, hint: '20 px' },
  first: ['title', 'count', 'hint', 'open', 'level', 'loading', 'disabled'],
  inCode: { actions: 'Icon buttons in its head.', defaultOpen: 'Open as it first appears.', storageKey: 'Remembers what was left open on this device.', children: 'Its rows.' },
  width: 280,
};
