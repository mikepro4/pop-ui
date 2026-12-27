import { useRef, useState } from 'react';
import { useTouchView } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const FIT = { zoom: 1, x: 0, y: 0 };

export default function Pinched() {
  const knobs = useKnobs();
  const area = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(FIT);
  useTouchView(
    area,
    {
      zoom: (factor, at) =>
        setView((now) => ({
          zoom: now.zoom * factor,
          x: at.x - (at.x - now.x) * factor,
          y: at.y - (at.y - now.y) * factor,
        })),
      pan: (dx, dy) => setView((now) => ({ ...now, x: now.x + dx, y: now.y + dy })),
      doubleTap: () => setView(FIT),
    },
    {
      ...knobs,
    },
  );
  return (
    <div
      ref={area}
      style={{
        width: '100%',
        maxWidth: 320,
        height: 240,
        overflow: 'hidden',
        touchAction: 'none',
      }}
    >
      <div
        style={{
          display: 'grid',
          placeItems: 'center',
          height: '100%',
          color: 'white',
          background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
          transformOrigin: '0 0',
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
        }}
      >
        Two fingers on a touch screen
      </div>
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['edge', 'disabled'],
  of: 'TouchViewOptions',
  knobs: { edge: { min: 0, max: 40, step: 1, unit: 'px' } },
  inCode: { touchAction: 'What the browser may still do with a finger there.' },
};
