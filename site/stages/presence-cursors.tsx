import { useState, type PointerEvent } from 'react';
import { CanvasView, PresenceCursors, useCanvasView } from '@mikepro4/pop-ui/draft';
import { createPresencePlaces, type PresencePlaces } from '@mikepro4/pop-ui/draft';
import type { View } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };

const people = [
  { id: 'ben', name: 'Ben Okafor' },
  { id: 'chiyo', name: 'Chiyo Tanaka' },
  { id: 'dario', name: 'Dario Conti' },
];

const ground = { width: '100%', height: '100%', background: '#1b2a6b' };

/** Here a press tells where everybody is; in your application each of them does. */
function Picture({ places }: { places: PresencePlaces }) {
  const { toFrame } = useCanvasView();
  const call = (event: PointerEvent<HTMLElement>) => {
    const { x, y } = toFrame({ x: event.clientX, y: event.clientY });
    people.forEach(({ id }, i) => places.tell(id, { x: x + 130 * (i - 1), y: y + 70 * (i % 2) }));
  };
  return <div onPointerDown={call} style={ground} />;
}

export default function Others() {
  const knobs = useKnobs();
  const [view, setView] = useState<View>({ zoom: 1.5, x: 0.35, y: 0.5 });
  const [places] = useState(() => {
    const first = createPresencePlaces();
    first.tell('ben', { x: 320, y: 260 });
    first.tell('chiyo', { x: 560, y: 470 });
    first.tell('dario', { x: 1180, y: 200 });
    return first;
  });
  const goTo = (id: string) => {
    const at = places.of(id);
    if (at) setView({ ...view, x: at.x / frame.width, y: at.y / frame.height });
  };
  return (
    <div style={{ height: 320, width: '100%' }}>
      <CanvasView label="Picture" frame={frame} view={view} onView={setView}>
        <Picture places={places} />
        <PresenceCursors
          {...knobs}
          people={people}
          places={places}
          onPick={goTo}
        />
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { names: 'always', edges: true },
  first: ['names', 'edges'],
  defaults: { names: 'always', edges: true },
  inCode: {
    people: 'Who is here, as your own connection tells it.',
    you: 'Which of them looks at this page: they have a pointer already.',
    places: 'Where each pointer is: tell it as often as you hear of it.',
  },
  wide: true,
};
