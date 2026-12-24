import { useState } from 'react';
import { ColourValue, type LinkedColour } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const brand = [
  { id: 'text', name: 'Text', value: '#101418' },
  { id: 'turquoise', name: 'Turquoise', value: '#3cb4c8' },
  { id: 'brand', name: 'Brand red', value: '#ff6a4d' },
];

export default function Fill() {
  const knobs = useKnobs();
  const [fill, setFill] = useState<LinkedColour>({ value: '#ff6a4d', link: 'brand' });
  return (
    <ColourValue
      {...knobs}
      palette={brand}
      value={fill}
      resetValue={{ value: '#ffffff' }}
      onInput={setFill}
      onCommit={(commit) => setFill(commit.value)}
      onCancel={setFill}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Fill' },
  first: ['label', 'about', 'alpha', 'keyed', 'mixed', 'disabled', 'error', 'loading', 'bare'],
  defaults: { keyed: 'none' },
  inCode: { value: 'The colour, and the named colour it follows.', resetValue: 'What a double press of its name puts back.', palette: 'The named colours it offers.', used: 'The colours the document uses.', recent: 'The colours chosen last.', pickFromScreen: 'Your own way to pick from the screen, or false.' },
  width: 300,
};
