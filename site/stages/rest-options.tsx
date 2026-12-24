import { RestOptions, type RestOption } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const ground = (background: string) => (
  <div style={{ width: '100%', height: '100%', background }} />
);

const options: RestOption[] = [
  {
    id: 'pink',
    name: 'Pink',
    why: 'Warm at the top, so the title reads.',
    picture: ground('linear-gradient(#f0b48a, #1b2a6b)'),
  },
  {
    id: 'turquoise',
    name: 'Turquoise',
    why: 'Quiet: the picture leads.',
    picture: ground('linear-gradient(#6ad0c8, #1c5a8a)'),
  },
  {
    id: 'purple',
    name: 'Purple',
    why: 'Closest to your brand.',
    picture: ground('linear-gradient(#c79ad6, #4a2a63)'),
  },
];

export default function Others() {
  const knobs = useKnobs();
  const [kept, setKept] = useKnob<string | null>('kept');
  return (
    <div style={{ padding: '0 12px' }}>
      <RestOptions
        {...knobs}
        options={options}
        kept={kept}
        onKeep={(option) => setKept(option.id)}
        onUnkeep={() => setKept(null)}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Other grounds', kept: null },
  first: ['kept', 'layout', 'ratio', 'hint', 'foot', 'loading', 'label'],
  defaults: { layout: undefined, loading: 0 },
  knobs: { kept: { options: [null, 'pink', 'turquoise', 'purple'] }, ratio: { min: 0.7, max: 2.4, step: 0.01 }, loading: { min: 0, max: 4, step: 1 } },
  inCode: { options: 'Whole alternatives, each with why.', idle: 'Your own actions beside the hint.', keptExtra: 'What stands beside Undo this.' },
  wide: true,
};
