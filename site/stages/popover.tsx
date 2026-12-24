import { useState } from 'react';
import { ValueRow } from '@mikepro4/pop-ui/draft';
import { Button, Popover } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function KeyPopover() {
  const knobs = useKnobs();
  const [level, setLevel] = useState(60);
  const [time, setTime] = useState(1.5);
  return (
    <Popover
      {...knobs}
      trigger={<Button>1.5 s</Button>}
    >
      <div style={{ minWidth: 240 }}>
        <ValueRow
          label="Level"
          unit="%"
          value={level}
          min={0}
          max={100}
          step={1}
          resetValue={0}
          onCommit={(commit) => setLevel(commit.value)}
        />
        <ValueRow
          label="Time"
          unit="s"
          value={time}
          min={0}
          max={3}
          step={0.1}
          resetValue={0}
          onCommit={(commit) => setTime(commit.value)}
        />
      </div>
    </Popover>
  );
}

export const stage: StageOf = {
  start: { label: 'The key at 1.5 s', title: 'Key' },
  first: ['label', 'title', 'side', 'align', 'offset', 'width', 'modal', 'stays'],
  defaults: { side: undefined, align: undefined, width: undefined },
  knobs: { width: { options: ['content', 320, 420] }, offset: { min: 0, max: 40, unit: 'px' } },
  inCode: { trigger: 'What opens it.', anchor: 'A place to open at.', open: 'Left out, its trigger opens it.', defaultOpen: 'Open as it first appears.', initialFocus: 'Where the keyboard goes as it opens.', sheet: 'What it is under a finger: a sheet, or false.', children: 'Its rows.' },
};
