import { useRef, useState, type RefObject } from 'react';
import { useLeaving } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { type StageOf } from '../src/knob.ts';

function Note({ part }: { part: RefObject<HTMLElement | null> }) {
  const note = useRef<HTMLParagraphElement>(null);
  useLeaving(note, { part });
  return (
    <p
      ref={note}
      style={{
        position: 'absolute',
        insetBlockStart: 40,
        insetInline: 0,
        margin: 0,
        padding: 12,
        borderRadius: 'var(--pu-radius-asset)',
        background: 'var(--pu-ground-raised)',
        boxShadow: 'var(--pu-shadow-float)',
      }}
    >
      Every scene is saved.
    </p>
  );
}

export default function Saved() {
  const around = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(true);
  return (
    <div ref={around} style={{ position: 'relative', width: 200, height: 88 }}>
      <Button onClick={() => setOpen(!open)}>{open ? 'Close it' : 'Open it'}</Button>
      {open ? <Note part={around} /> : null}
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: [],
  of: 'LeavingOptions',
  inCode: {
    part: 'What stays the same from one opening to the next.',
    goes: 'The parts of it that fade; left out, all of it.',
  },
};
