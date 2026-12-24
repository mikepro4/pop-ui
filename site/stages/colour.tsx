import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Roles() {
  const knobs = useKnobs();
  return (
    <div
      style={{
        padding: 24,
        borderRadius: 'var(--pu-radius-md)',
        background: knobs.background,
        boxShadow: knobs.boxShadow,
        color: knobs.color,
      }}
    >
      Two layers chosen
    </div>
  );
}

export const stage: StageOf = {
  start: { background: 'var(--pu-ground-raised)', color: 'var(--pu-ink-1)', boxShadow: 'inset 0 0 0 1px var(--pu-line)' },
  first: ['background', 'color', 'boxShadow'],
  own: {
    background: { says: 'What it stands on: a ground, or a fill over one.', options: ['var(--pu-ground)', 'var(--pu-ground-sunken)', 'var(--pu-ground-panel)', 'var(--pu-ground-raised)', 'var(--pu-fill-1)', 'var(--pu-fill-chosen)', 'var(--pu-accent-soft)'] },
    color: { says: 'What its words are for: read, explained, a hint, chosen or keyed.', options: ['var(--pu-ink-1)', 'var(--pu-ink-2)', 'var(--pu-ink-3)', 'var(--pu-accent)', 'var(--pu-key)'] },
    boxShadow: { says: 'The line round it.', options: ['none', 'inset 0 0 0 1px var(--pu-line)', 'inset 0 0 0 1px var(--pu-line-strong)', 'var(--pu-focus-ring)', 'var(--pu-shadow-float)'] },
  },
  of: null,
  width: 240,
};
