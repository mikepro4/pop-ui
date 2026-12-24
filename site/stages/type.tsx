import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Words() {
  const knobs = useKnobs();
  return (
    <p className={knobs.className} style={{ margin: 0 }}>
      {knobs.words}
    </p>
  );
}

export const stage: StageOf = {
  start: { className: 'pu-type-title', words: 'Title, 48 px, 0:02.4' },
  first: ['className', 'words'],
  own: {
    className: { says: 'What the words do. Their size comes of the density they stand in.', options: ['pu-type-title', 'pu-type-label', 'pu-type-number', 'pu-type-field', 'pu-type-caption', 'pu-type-big', 'pu-type-code'] },
    words: { says: 'The words themselves.', kind: 'text' },
  },
  of: null,
};
