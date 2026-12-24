import { Swatch } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Turquoise() {
  const knobs = useKnobs();
  return (
    <Swatch
      {...knobs}
      onPress={() => console.log('pressed')}
    />
  );
}

export const stage: StageOf = {
  start: { value: '#3cb4c8', label: 'Turquoise' },
  first: ['value', 'label', 'shape', 'linked', 'chosen', 'mixed', 'kind', 'disabled'],
  defaults: { kind: 'button' },
};
