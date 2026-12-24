import { Button, Tooltip } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function AddKey() {
  const knobs = useKnobs();
  return (
    <Tooltip
      {...knobs}
    >
      <Button>Add</Button>
    </Tooltip>
  );
}

export const stage: StageOf = {
  start: { label: 'Add a key', keys: 'K', more: 'It keeps this value at this moment.' },
  first: ['label', 'keys', 'more', 'side', 'align', 'delay', 'open'],
  defaults: { side: 'top', align: 'center', fallback: undefined },
  knobs: { more: { kind: 'text' }, delay: { min: 0, max: 1000, step: 50, unit: 'ms' } },
  inCode: { children: 'The one control it names.' },
};
