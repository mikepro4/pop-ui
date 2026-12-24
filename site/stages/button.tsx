import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function ExportButton() {
  const knobs = useKnobs();
  return (
    <Button
      {...knobs}
      onClick={() => console.log('pressed')}
    >
      {knobs.children}
    </Button>
  );
}

export const stage: StageOf = {
  start: { children: 'Export', tone: 'chosen' },
  first: ['children', 'tone', 'icon', 'iconEnd', 'loading', 'disabled'],
};
