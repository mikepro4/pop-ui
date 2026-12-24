import { useState } from 'react';
import { Palette, type PaletteColour } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Brand() {
  const knobs = useKnobs();
  const [colours, setColours] = useState<readonly PaletteColour[]>([
    { id: 'text', name: 'Text', value: '#101418' },
    { id: 'turquoise', name: 'Turquoise', value: '#3cb4c8' },
    { id: 'brand', name: 'Brand red', value: '#ff6a4d' },
    { id: 'beige', name: 'Beige', value: '#f1e3c6' },
  ]);
  return (
    <Palette
      {...knobs}
      value={colours}
      onInput={setColours}
      onCommit={(commit) => setColours(commit.value)}
      onCancel={setColours}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Brand', editable: true },
  first: ['label', 'editable', 'layout', 'alpha', 'followersKeep', 'loading'],
  defaults: { layout: 'list' },
  inCode: { value: 'The colours, in their order.', groups: 'The groups they stand in.' },
  width: 280,
};
