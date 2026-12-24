import { SHAPE_GLYPHS, ShapeGlyph } from '@mikepro4/pop-ui/icons';
import { useKnobs, type StageOf } from '../src/knob.ts';

const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
  justifyItems: 'center',
  gap: 12,
  padding: '0 12px',
};

export default function EveryShape() {
  const knobs = useKnobs();
  return (
    <div style={grid}>
      {SHAPE_GLYPHS.map((shape) => (
        <span key={shape.id} title={shape.name}>
          <ShapeGlyph
            {...knobs}
            id={shape.id}
          />
        </span>
      ))}
    </div>
  );
}

export const stage: StageOf = {
  start: { size: 'lg' },
  first: ['size', 'label'],
  inCode: { id: 'Which shape it is.' },
  wide: true,
};
