import { useState } from 'react';
import { Inspector, ValueRow } from '@mikepro4/pop-ui/draft';
import { TextIcon } from '@mikepro4/pop-ui/icons';
import { Section } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const tabs = [
  { id: 'design', label: 'Design' },
  { id: 'motion', label: 'Motion' },
] as const;

export default function Inspecting() {
  const knobs = useKnobs();
  const [tab, setTab] = useKnob<'design' | 'motion'>('tab');
  const [opacity, setOpacity] = useState(80);
  const [delay, setDelay] = useState(0.2);
  return (
    <Inspector
      {...knobs}
      subject={{ kind: 'one', name: 'Headline', what: 'Text', icon: TextIcon, hue: 2 }}
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      sheet={false}
    >
      {tab === 'design' ? (
        <Section title="Layer">
          <ValueRow
            label="Opacity"
            look="track"
            unit="%"
            value={opacity}
            min={0}
            max={100}
            step={1}
            resetValue={100}
            onInput={setOpacity}
            onCommit={(commit) => setOpacity(commit.value)}
          />
        </Section>
      ) : (
        <Section title="Arrives">
          <ValueRow
            label="Delay"
            unit="s"
            value={delay}
            min={0}
            max={5}
            step={0.1}
            resetValue={0}
            onInput={setDelay}
            onCommit={(commit) => setDelay(commit.value)}
          />
        </Section>
      )}
    </Inspector>
  );
}

export const stage: StageOf = {
  start: { tab: 'design' },
  first: ['tab', 'label'],
  knobs: { tab: { options: ['design', 'motion'] } },
  inCode: { subject: 'What is inspected: one thing, several, or none.', tabs: 'Its views, one set whatever the subject.', search: 'The field that finds a value.', status: 'A line while the subject loads, or after it failed.', arrange: 'The align bar of several things.', actions: 'More buttons in its head.', children: 'The sections of rows.', panelMenu: 'The menu of its own ground.' },
  width: 300,
};
