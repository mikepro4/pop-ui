import { useMemo, useState } from 'react';
import { CanvasView, SelectionBox, createBoxHitTest } from '@mikepro4/pop-ui/draft';
import type { BoxThing, Transform } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };

const start: BoxThing[] = [
  { id: 'chair', name: 'Chair', box: { x: 240, y: 160, w: 260, h: 380 } },
  { id: 'desk', name: 'Desk', box: { x: 700, y: 220, w: 300, h: 200, turn: -8 } },
];

const colours: Record<string, string> = { chair: '#e0567a', desk: '#f0b48a' };

export default function Chosen() {
  const knobs = useKnobs();
  const [things, setThings] = useState(start);
  const [selected, setSelected] = useState<string[]>(['desk']);
  const hit = useMemo(() => createBoxHitTest(things), [things]);
  const place = ({ boxes }: Transform) =>
    setThings((now) => now.map((one) => ({ ...one, box: boxes?.[one.id] ?? one.box })));
  return (
    <div style={{ height: 360, width: '100%' }}>
      <CanvasView label="Picture" frame={frame}>
        <div style={{ width: '100%', height: '100%', background: '#1b2a6b' }} />
        {things.map(({ id, box }) => (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              height: box.h,
              rotate: `${box.turn ?? 0}deg`,
              background: colours[id],
            }}
          />
        ))}
        <SelectionBox
          {...knobs}
          hit={hit}
          selected={selected}
          onSelect={setSelected}
          onInput={place}
          onCommit={(commit) => place(commit.value)}
          onCancel={(gesture, back) => place(back)}
        />
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { turn: true, label: 'Selection' },
  first: ['turn', 'minSize', 'label'],
  knobs: { turn: { kind: 'switch' }, minSize: { min: 1, max: 200, step: 1, unit: 'px' } },
  inCode: { loupe: 'Paints what a finger covers: see useLoupe.', hit: 'What is where: see createBoxHitTest.', selected: 'What is chosen.', handles: 'Which of the eight handles it has.', readout: 'The words under the box.', snap: 'Not read by this part.', marquee: 'Not read by this part.', hover: 'Not read by this part.', children: 'What is drawn on the box.' },
  wide: true,
};
