import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Grip() {
  const knobs = useKnobs();
  return (
    <div
      data-pu-cursor={knobs.cursor}
      style={{
        padding: '40px 24px',
        borderRadius: 'var(--pu-radius-md)',
        background: 'var(--pu-fill-2)',
        textAlign: 'center',
      }}
    >
      Rest a mouse here
    </div>
  );
}

export const stage: StageOf = {
  start: { cursor: 'resize-ew' },
  first: ['cursor'],
  own: { cursor: { says: 'What can be done where the pointer rests. A finger has no pointer, and sees none of them.', options: ['arrow', 'resize-ew', 'resize-ns', 'resize-nwse', 'resize-nesw', 'edge-col', 'edge-row', 'grab', 'text', 'aim', 'wait', 'turn-n', 'turn-ne', 'turn-e', 'turn-se', 'turn-s', 'turn-sw', 'turn-w', 'turn-nw'] } },
  of: null,
  width: 240,
};
