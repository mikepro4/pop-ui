import { useRef, useState } from 'react';
import { useTrackpad } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const beats = Array.from({ length: 24 }, (_, i) => i + 1);

export default function Lanes() {
  const knobs = useKnobs();
  const area = useRef<HTMLDivElement>(null);
  const lanes = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(2);
  useTrackpad(
    area,
    lanes,
    (factor) => setZoom((now) => Math.min(12, Math.max(1, now * factor))),
    [],
    {
      ...knobs,
    },
  );
  return (
    <div ref={area} style={{ width: 'min(420px, 80vw)' }}>
      <p style={{ margin: '0 0 12px' }}>Pinch, or swipe sideways: {zoom.toFixed(1)}×</p>
      <div ref={lanes} style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', width: `${zoom * 100}%`, height: 64 }}>
          {beats.map((beat) => (
            <span
              key={beat}
              style={{ flex: '1 0 0', borderInlineStart: '1px solid var(--pu-ink-off)' }}
            >
              {beat}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['swallowBack', 'endAfter'],
  of: 'TrackpadOptions',
  knobs: { endAfter: { min: 60, max: 600, step: 10, unit: 'ms' } },
};
