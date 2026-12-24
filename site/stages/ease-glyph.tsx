import { EaseGlyph } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Shape() {
  const knobs = useKnobs();
  return (
    <EaseGlyph
      {...knobs}
    />
  );
}

export const stage: StageOf = {
  start: { ease: 'spring(0.5, 0.3)', run: true },
  first: ['ease', 'run', 'label'],
  knobs: { ease: { kind: 'text' } },
  inCode: { model: 'Another engine’s mathematics.' },
};
