import { useState } from 'react';
import { CanvasView, type Guide } from '@mikepro4/pop-ui/draft';
import type { View } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1920, height: 1080 };

const picture = {
  width: '100%',
  height: '100%',
  background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
};

export default function Picture() {
  const knobs = useKnobs();
  const [view, setView] = useState<View>({ zoom: 1, x: 0.5, y: 0.5 });
  const [guides, setGuides] = useState<readonly Guide[]>([{ id: 'middle', axis: 'x', at: 960 }]);
  return (
    <div style={{ height: 320, width: '100%' }}>
      <CanvasView
        {...knobs}
        frame={frame}
        view={view}
        onView={setView}
        guides={guides}
        onGuidesInput={setGuides}
        onGuidesCommit={(c) => setGuides(c.value)}
        onGuidesCancel={setGuides}
      >
        <div style={picture} />
        <CanvasView.Zoom />
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Picture', rulers: true },
  first: ['rulers', 'label', 'minScale', 'maxScale', 'keys', 'loading'],
  defaults: { minScale: 0.1, maxScale: 8, keys: 'within' },
  knobs: { minScale: { min: 0.05, max: 1, step: 0.05 }, maxScale: { min: 1, max: 64, step: 1 } },
  inCode: { frame: 'The picture’s own size in its units.', view: 'Where it is looked at from.', defaultView: 'Where at first.', guides: 'The lines things line up with: pull one out of a ruler, drop it back to take it away.', onGuidesInput: 'Where they are while one is in the hand.', onGuidesCommit: 'Given, a guide can be pulled, moved, typed and taken away.', onGuidesCancel: 'Where they were, after Esc.', selection: 'The box ⇧ 2 zooms to.', children: 'The picture, and the parts that stand on it.' },
  wide: true,
};
