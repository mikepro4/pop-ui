import { useState, type PointerEvent } from 'react';
import type { Guide } from '@mikepro4/pop-ui/react';
import { CanvasRulers } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1920, height: 1080 };

export default function OwnPicture() {
  const knobs = useKnobs();
  const [place, setPlace] = useState({ x: 60, y: 48 });
  const [guides, setGuides] = useState<readonly Guide[]>([{ id: 'middle', axis: 'x', at: 960 }]);
  const look = { scale: 0.22, ...place };
  // The application moves its picture itself: here, by a drag on it.
  const move = (event: PointerEvent<HTMLElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      setPlace(({ x, y }) => ({ x: x + event.movementX, y: y + event.movementY }));
    }
  };
  return (
    <div style={{ position: 'relative', overflow: 'clip', height: 320, width: '100%' }}>
      <div
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={move}
        style={{
          ...frame,
          position: 'absolute',
          transform: `translate(${look.x}px, ${look.y}px) scale(${look.scale})`,
          transformOrigin: '0 0',
          touchAction: 'none',
          background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
        }}
      />
      <CanvasRulers
        {...knobs}
        frame={frame}
        place={look}
        selection={{ x: 480, y: 270, w: 640, h: 320 }}
        guides={guides}
        onGuidesInput={setGuides}
        onGuidesCommit={(c) => setGuides(c.value)}
        onGuidesCancel={setGuides}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['rulers'],
  defaults: { rulers: true },
  inCode: {
    frame: 'The picture’s own size in its units.',
    place: 'Where your picture is drawn now: drag it, and the rulers follow.',
    guides: 'The lines: pull one out of a ruler, drop it back to take it away.',
    onGuidesInput: 'Where they are while one is in the hand.',
    onGuidesCommit: 'Given, a guide can be pulled, moved, typed and taken away.',
    onGuidesCancel: 'Where they were, after Esc.',
    selection: 'The extent of what is chosen, on both rulers.',
  },
  wide: true,
};
