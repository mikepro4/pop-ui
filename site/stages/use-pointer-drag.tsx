import { useRef, useState } from 'react';
import { usePointerDrag } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Plane() {
  const knobs = useKnobs();
  const [at, setAt] = useState({ x: 0.3, y: 0.4 });
  const from = useRef(at);
  const drag = usePointerDrag<HTMLDivElement>({
    ...knobs,
    units: 'share',
    onPress: () => {
      from.current = at;
    },
    onMove: ({ x, y }) =>
      setAt({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }),
    onCancel: () => setAt(from.current),
  });
  return (
    <div
      ref={drag.ref}
      style={{
        position: 'relative',
        width: 300,
        height: 200,
        touchAction: 'none',
        background: 'var(--pu-fill-2)',
      }}
    >
      <span
        style={{
          position: 'absolute',
          left: `${at.x * 100}%`,
          top: `${at.y * 100}%`,
          width: 24,
          height: 24,
          translate: '-50% -50%',
          borderRadius: '50%',
          background: 'var(--pu-accent)',
        }}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { fromPress: true },
  first: ['fromPress', 'slop', 'axis', 'disabled'],
  of: 'PointerDragOptions',
  defaults: { slop: 3, axis: 'both', edge: 16 },
  knobs: { slop: { min: 0, max: 40, step: 1, unit: 'px' }, edge: { min: 0, max: 40, step: 1, unit: 'px' } },
  inCode: { units: 'Pixels, or shares of the element.', secondPointer: 'What a second finger does.', afterHold: 'Under a finger, only after a hold.', touchAction: 'What the browser may still do with a finger there.' },
};
