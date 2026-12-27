import { useRef, useState } from 'react';
import { KeyHint } from '@mikepro4/pop-ui/react';
import { useKeys } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function PictureKeys() {
  const knobs = useKnobs();
  const area = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(100);
  useKeys(
    [
      { keys: '+', run: () => setZoom(zoom + 10), repeat: true, name: 'Zoom in' },
      { keys: '−', run: () => setZoom(Math.max(10, zoom - 10)), repeat: true, name: 'Zoom out' },
      { keys: '⇧ 1', run: () => setZoom(100), name: 'Zoom to fit' },
    ],
    {
      ...knobs,
      place: area,
    },
  );
  return (
    <div
      ref={area}
      role="region"
      aria-label="Picture"
      tabIndex={0}
      style={{ display: 'grid', justifyItems: 'center', gap: 12, padding: 24 }}
    >
      <output style={{ fontSize: 28 }}>{zoom}%</output>
      <span>
        Press here, then <KeyHint keys="+" showOnTouch />{' '}
        <KeyHint keys="−" showOnTouch /> <KeyHint keys="⇧ 1" showOnTouch />
      </span>
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['enabled', 'capture'],
  of: 'UseKeysOptions',
  inCode: { place: 'Where they answer: here, inside the box alone.' },
};
