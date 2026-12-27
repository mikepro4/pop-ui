import { useMemo, useState } from 'react';
import { CanvasView, PresenceSelections, SelectionBox } from '@mikepro4/pop-ui/draft';
import { createBoxHitTest, type BoxThing, type Transform } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };

const people = [
  { id: 'ana', name: 'Ana Reyes' },
  { id: 'ben', name: 'Ben Okafor' },
  { id: 'chiyo', name: 'Chiyo Tanaka' },
];

const start: BoxThing[] = [
  { id: 'chair', name: 'Chair', box: { x: 180, y: 190, w: 260, h: 360 } },
  { id: 'desk', name: 'Desk', box: { x: 560, y: 300, w: 320, h: 200, turn: -8 } },
  { id: 'lamp', name: 'Lamp', box: { x: 980, y: 150, w: 160, h: 260 } },
];

const colours: Record<string, string> = { chair: '#e0567a', desk: '#f0b48a', lamp: '#8fb7ff' };

export default function TheirChoice() {
  const knobs = useKnobs();
  const [things, setThings] = useState(start);
  const [selected, setSelected] = useState<string[]>(['chair']);
  const hit = useMemo(() => createBoxHitTest(things), [things]);
  const place = ({ boxes }: Transform) =>
    setThings((now) => now.map((one) => ({ ...one, box: boxes?.[one.id] ?? one.box })));
  return (
    <div style={{ height: 320, width: '100%' }}>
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
        <PresenceSelections
          {...knobs}
          people={people}
          you="ana"
          chosen={{ ana: selected, ben: ['chair'], chiyo: ['chair', 'lamp'] }}
          boxOf={hit.boxOf}
        />
        <SelectionBox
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
  start: { names: true },
  first: ['names'],
  defaults: { names: true },
  inCode: {
    people: 'Who is here, as your own connection tells it.',
    you: 'Which of them looks at this page.',
    chosen: 'What each has chosen, by their id.',
    boxOf: 'Where a thing is: the same answer the SelectionBox has.',
  },
  wide: true,
};
