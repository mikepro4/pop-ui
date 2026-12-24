import { useState } from 'react';
import { ValueRow } from '@mikepro4/pop-ui/draft';
import { ResetIcon } from '@mikepro4/pop-ui/icons';
import { IconButton, Panel, Section } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Light() {
  const knobs = useKnobs();
  const [glow, setGlow] = useState(0.6);
  return (
    <Panel
      {...knobs}
      id="light"
      actions={<IconButton icon={ResetIcon} label="Reset all" onClick={() => setGlow(0)} />}
      sheet={false}
    >
      <Section title="Glow">
        <ValueRow
          label="Glow"
          value={glow}
          min={0}
          max={2}
          step={0.01}
          resetValue={0}
          onInput={setGlow}
          onCommit={(commit) => setGlow(commit.value)}
        />
      </Section>
    </Panel>
  );
}

export const stage: StageOf = {
  start: { title: 'Light' },
  first: ['title', 'under', 'foot', 'flush', 'level', 'loading', 'label'],
  inCode: { head: 'In the title’s place: tabs.', actions: 'Icon buttons in its head.', sheet: 'What it is under a finger: a sheet. Here it stays a panel.', dock: 'Its place in a PanelGroup.', children: 'Its sections.' },
  width: 280,
};
