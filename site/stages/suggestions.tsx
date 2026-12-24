import { useState } from 'react';
import { Suggestions } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const start = [
  { id: 'ending', text: 'Ease the ending the same way', why: 'It still cuts in at once.' },
  { id: 'glow', text: 'Make the glow warmer' },
  { id: 'square', text: 'Make a square cut' },
];

export default function Next() {
  const knobs = useKnobs();
  const [items, setItems] = useState(start);
  const drop = (id: string) => setItems((now) => now.filter((one) => one.id !== id));
  return (
    <Suggestions
      {...knobs}
      items={items}
      onPick={({ id }) => drop(id)}
      onDismiss={({ id }) => drop(id)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'What to ask next' },
  first: ['label'],
  inCode: { items: 'What could be said next.' },
  width: 360,
};
