import { useState, type PointerEvent } from 'react';
import { createBoxHitTest, type BoxThing } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const things: BoxThing[] = [
  { id: 'Picture', box: { x: 24, y: 24, w: 168, h: 112 } },
  { id: 'Card', box: { x: 128, y: 80, w: 144, h: 96 } },
  { id: 'Title', box: { x: 144, y: 96, w: 88, h: 24 }, parent: 'Card' },
  { id: 'Line', box: { x: 24, y: 168, w: 80, h: 2 } },
];

export default function Pick() {
  const knobs = useKnobs();
  const [point, setPoint] = useState({ x: 160, y: 108 });
  const hit = createBoxHitTest(things);
  const found = hit.at(point, knobs.deep, knobs.slack);
  const ask = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPoint({ x: event.clientX - box.left, y: event.clientY - box.top });
  };
  return (
    <>
      <div
        style={{ position: 'relative', height: 200, background: 'var(--pu-ground-sunken)' }}
        onPointerDown={ask}
        onPointerMove={ask}
      >
        {things.map(({ id, box }) => (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              background: 'var(--pu-fill-3)',
              outline: found === id ? '2px solid var(--pu-accent)' : 'none',
            }}
          />
        ))}
      </div>
      <p className="pu-type-label" aria-live="polite" style={{ margin: '12px 0 0' }}>
        {found ?? 'Nothing'} is there
      </p>
    </>
  );
}

export const stage: StageOf = {
  start: { deep: false, slack: 4 },
  first: ['deep', 'slack'],
  own: {
    deep: { says: 'The thing itself, through its group. Without, the group is taken first.', kind: 'switch' },
    slack: { says: 'How near a point has to come to a thing, in the frame’s units: thin ones are hard to meet.', kind: 'number', min: 0, max: 24, step: 1 },
  },
  of: null,
  width: 296,
};
