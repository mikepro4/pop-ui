import { type CSSProperties } from 'react';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const card: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  height: 144,
  borderRadius: 'var(--pu-radius-xl)',
  cornerShape: 'var(--pu-corner-shape)',
  background: 'var(--pu-fill-2)',
};

export default function Brand() {
  const knobs = useKnobs();
  const brand = {
    '--pu-corner-shape': knobs.shape,
    '--pu-radius-base': knobs.base,
  } as CSSProperties;
  return (
    <div data-density="comfortable" style={brand}>
      <div style={card}>
        <Button>Save</Button>
      </div>
    </div>
  );
}

export const stage: StageOf = {
  start: { shape: 'superellipse(1.6)', base: '20px' },
  first: ['shape', 'base'],
  own: {
    shape: { says: 'The shape of every corner: a superellipse, or part of a circle. A browser that draws no superellipse draws the circle, a little smaller.', options: ['superellipse(1.6)', 'round'] },
    base: { says: 'The one radius the others are made from, in the comfortable scope.', options: ['4px', '8px', '20px', '32px'] },
  },
  of: null,
  width: 240,
};
