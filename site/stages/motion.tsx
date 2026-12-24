import { useState } from 'react';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Move() {
  const knobs = useKnobs();
  const [there, setThere] = useState(false);
  return (
    <div style={{ display: 'grid', justifyItems: 'start', gap: 24 }}>
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 'var(--pu-radius-md)',
          background: 'var(--pu-accent-fill)',
          transform: there ? 'translateX(192px)' : 'none',
          transitionProperty: 'transform',
          transitionDuration: knobs.duration,
          transitionTimingFunction: knobs.ease,
        }}
      />
      <Button onClick={() => setThere(!there)}>Move</Button>
    </div>
  );
}

export const stage: StageOf = {
  start: { duration: 'var(--pu-duration-sheet)', ease: 'var(--pu-ease-out)' },
  first: ['duration', 'ease'],
  own: {
    duration: { says: 'What moves says how long it takes. With less motion asked for each of them is 0.', options: ['var(--pu-duration-press)', 'var(--pu-duration-fast)', 'var(--pu-duration-close)', 'var(--pu-duration-open)', 'var(--pu-duration-page)', 'var(--pu-duration-sheet)'] },
    ease: { says: 'One curve for what moves, one for what changes colour.', options: ['var(--pu-ease-out)', 'var(--pu-ease-colour)'] },
  },
  of: null,
  width: 240,
};
