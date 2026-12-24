import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Kind() {
  const knobs = useKnobs();
  return (
    <div data-pu-kind-hue={knobs.hue} style={{ display: 'grid', gap: 12 }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="pu-kind-dot" />
        {knobs.name}
      </span>
      <span className="pu-kind-tint" style={{ padding: 12, borderRadius: 'var(--pu-radius-sm)' }}>
        {knobs.name}
      </span>
    </div>
  );
}

export const stage: StageOf = {
  start: { hue: '1', name: 'Title' },
  first: ['hue', 'name'],
  own: {
    hue: { says: 'One of the seven hues, or the group’s, which has none. Which kind is which hue is yours to say.', options: ['1', '2', '3', '4', '5', '6', '7', 'group'] },
    name: { says: 'The word beside it: a hue never says the kind alone.', kind: 'text' },
  },
  of: null,
  width: 200,
};
