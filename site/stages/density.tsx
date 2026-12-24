import { useState } from 'react';
import { Segmented, ValueRow } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Panel() {
  const knobs = useKnobs();
  const [size, setSize] = useState(48);
  const [fit, setFit] = useState('Fit');
  return (
    <div data-density={knobs.scope} style={{ display: 'grid', gap: 'var(--pu-gap)' }}>
      <ValueRow
        label="Size"
        look="track"
        value={size}
        min={0}
        max={100}
        step={1}
        resetValue={48}
        onInput={setSize}
        onCommit={(commit) => setSize(commit.value)}
        onCancel={setSize}
      />
      <Segmented
        label="Fit"
        options={['Fill', 'Fit', 'Stretch']}
        value={fit}
        onCommit={(commit) => setFit(commit.value)}
      />
      <Button>Save</Button>
    </div>
  );
}

export const stage: StageOf = {
  start: { scope: 'comfortable' },
  first: ['scope'],
  own: { scope: { says: 'The sizes of everything inside. No part has a size of its own to set.', options: ['compact', 'comfortable', 'touch'] } },
  of: null,
  width: 300,
};
