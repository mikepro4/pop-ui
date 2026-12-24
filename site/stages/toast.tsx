import { useRef } from 'react';
import { Toaster, useToast } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

function DeleteLayer() {
  const toast = useToast();
  const layers = useRef(3);
  return (
    <Button
      tone="danger"
      onClick={() => {
        layers.current -= 1;
        toast.show({
          title: 'Layer deleted',
          text: 'Undo brings it back',
          undo: () => { layers.current += 1; },
        });
      }}
    >
      Delete a layer
    </Button>
  );
}

export default function Editor() {
  const knobs = useKnobs();
  return (
    <Toaster
      {...knobs}
    >
      <DeleteLayer />
    </Toaster>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['bottom', 'end', 'lines', 'label'],
  defaults: { bottom: 0, end: 0, lines: 1 },
  knobs: { bottom: { min: 0, max: 200, unit: 'px' }, end: { min: 0, max: 400, unit: 'px' } },
  inCode: { children: 'The editor.' },
};
