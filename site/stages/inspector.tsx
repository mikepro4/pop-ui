import { useState } from 'react';
import { Inspector, InspectorFound, ValueRow } from '@mikepro4/pop-ui/draft';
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
  const [query, setQuery] = useState('');
  const [opacity, setOpacity] = useState(80);
  const [corner, setCorner] = useState(12);
  const [delay, setDelay] = useState(0.2);
  const rows = [
    {
      where: 'Design · Layer',
      name: 'Opacity',
      row: (
        <ValueRow
          key="opacity"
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
      ),
    },
    {
      where: 'Design · Layer',
      name: 'Corner radius',
      row: (
        <ValueRow
          key="corner"
          label="Corner radius"
          unit="px"
          value={corner}
          min={0}
          max={80}
          step={1}
          resetValue={0}
          onInput={setCorner}
          onCommit={(commit) => setCorner(commit.value)}
        />
      ),
    },
    {
      where: 'Motion · Arrives',
      name: 'Delay',
      row: (
        <ValueRow
          key="delay"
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
      ),
    },
  ];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const holds = (name: string) => words.every((word) => name.toLowerCase().includes(word));
  const hits = rows.filter((one) => holds(one.name));
  const places = [...new Set(hits.map((one) => one.where))];
  return (
    <Inspector
      {...knobs}
      subject={{ kind: 'one', name: 'Headline', what: 'Text', icon: TextIcon, hue: 2 }}
      tabs={tabs}
      tab={tab}
      onTab={setTab}
      search={{ query, onQuery: setQuery, found: hits.length, total: rows.length }}
      sheet={false}
    >
      {words.length ? (
        places.map((where) => (
          <InspectorFound key={where} where={where} found={words}>
            {hits.filter((one) => one.where === where).map((one) => one.row)}
          </InspectorFound>
        ))
      ) : tab === 'design' ? (
        <Section title="Layer">
          {rows[0]!.row}
          {rows[1]!.row}
        </Section>
      ) : (
        <Section title="Arrives">{rows[2]!.row}</Section>
      )}
    </Inspector>
  );
}

export const stage: StageOf = {
  start: { tab: 'design' },
  first: ['tab', 'label'],
  knobs: { tab: { options: ['design', 'motion'] } },
  inCode: { subject: 'What is inspected: one thing, several, or none.', tabs: 'Its views, one set whatever the subject.', search: 'The field that finds a value: try “rad”.', status: 'A line while the subject loads, or after it failed.', arrange: 'The align bar of several things.', actions: 'More buttons in its head.', children: 'The sections of rows.', panelMenu: 'The menu of its own ground.' },
  width: 300,
};
