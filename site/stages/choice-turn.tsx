import { ChoiceTurn } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const ground = (from: string, to: string) => (
  <div style={{ width: '100%', height: '100%', background: `linear-gradient(${from}, ${to})` }} />
);

const options = [
  { id: 'pink', name: 'Pink', why: 'Warmest.', picture: ground('#e0567a', '#1b2a6b') },
  { id: 'turquoise', name: 'Turquoise', why: 'Quietest.', picture: ground('#6ad0c8', '#1c5a8a') },
  { id: 'beige', name: 'Beige', why: 'Words read best.', picture: ground('#f6e7c8', '#d9a066') },
];

export default function Grounds() {
  const knobs = useKnobs();
  const [kept, setKept] = useKnob<string | null>('kept');
  return (
    <ChoiceTurn
      {...knobs}
      options={options}
      kept={kept}
      onKeep={(option) => setKept(option.id)}
      onUnkeep={() => setKept(null)}
    />
  );
}

export const stage: StageOf = {
  start: { text: 'Three grounds in your colours. Press one to keep it.', kept: null, note: '8 made, 3 shown' },
  first: ['text', 'kept', 'note', 'ratio', 'label'],
  defaults: { ratio: 1.78 },
  knobs: { kept: { options: ['pink', 'turquoise', 'beige', null] }, ratio: { min: 0.5, max: 2.4, step: 0.01 } },
  inCode: { options: 'What there is to choose from.', actions: 'Your buttons under them.', keptExtra: 'What stands beside the one that is kept.', full: 'Whether they are looked at large; left out, the part keeps it.', defaultFull: 'Whether they are at first.', loading: 'How many are still being made.' },
  width: 360,
};
