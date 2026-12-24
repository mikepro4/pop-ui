import { Tiles } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const ground = (from: string, to: string) => (
  <div style={{ width: '100%', height: '100%', background: `linear-gradient(${from}, ${to})` }} />
);

const grounds = [
  { id: 'pink', name: 'Pink', picture: ground('#e0567a', '#1b2a6b') },
  { id: 'turquoise', name: 'Turquoise', picture: ground('#6ad0c8', '#1c5a8a') },
  { id: 'beige', name: 'Beige', picture: ground('#f6e7c8', '#d9a066') },
  { id: 'black', name: 'Nearly black', picture: ground('#2a2f4a', '#0b0d1a') },
  { id: 'grass', name: 'Grass', picture: ground('#cfe58a', '#3f7a3c') },
  { id: 'purple', name: 'Purple', picture: ground('#c79ad6', '#4a2a63') },
];

export default function Ground() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string>('value');
  return (
    <Tiles
      {...knobs}
      items={grounds}
      value={value}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Ground', value: 'pink' },
  first: ['value', 'label', 'ratio', 'hint', 'preview'],
  defaults: { hint: true },
  knobs: { value: { options: ['pink', 'turquoise', 'beige', 'black', 'grass', 'purple'] }, ratio: { min: 0.5, max: 2, step: 0.01 } },
  inCode: { items: 'Each tile: its name and your picture.', columns: 'A fixed number of columns; left out, as many as there is room for.', loading: 'How many tiles are still coming.' },
  width: 320,
};
