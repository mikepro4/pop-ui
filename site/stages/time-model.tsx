import { valueAt, type Track } from '@mikepro4/pop-ui/time';
import { useKnobs, type StageOf } from '../src/knob.ts';

const steps = Array.from({ length: 61 }, (_, i) => i / 60);

export default function Slide() {
  const knobs = useKnobs();
  const track: Track = {
    id: 'x',
    keys: [
      { id: 'k1', t: 0, v: 0, ease: 'linear' },
      { id: 'k2', t: 1, v: 100, ease: knobs.ease },
    ],
  };
  const line = steps.map((t) => `${t * 200},${140 - valueAt(track, t)}`).join(' ');
  const now = valueAt(track, knobs.time);
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="-8 -8 216 176" width="100%" fill="none" aria-hidden="true">
        <polyline points={line} stroke="var(--pu-key)" strokeWidth={2} />
        <circle cx={knobs.time * 200} cy={140 - now} r={5} fill="var(--pu-ink-1)" />
      </svg>
      <figcaption className="pu-type-number">x is {now.toFixed(1)}</figcaption>
    </figure>
  );
}

export const stage: StageOf = {
  start: { time: 0.4, ease: 'out' },
  first: ['time', 'ease'],
  own: {
    time: { says: 'The moment that is asked for, in seconds.', kind: 'number', min: 0, max: 1, step: 0.01, unit: 's' },
    ease: { says: 'How the value arrives at its second key, in the one spelling a key stores.', options: ['linear', 'out', 'in-out', 'hold', 'steps(4)', 'cubic-bezier(0.34, 1.4, 0.64, 1)', 'spring(1, 0.4)'] },
  },
  of: null,
  width: 280,
};
