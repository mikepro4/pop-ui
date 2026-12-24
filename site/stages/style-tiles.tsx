import { StyleTiles } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const styles = [
  { id: 'plain', name: 'Plain', css: { fontWeight: 400 } },
  { id: 'loud', name: 'Loud', css: { fontWeight: 800, letterSpacing: '-0.03em' } },
  { id: 'letter', name: 'Letter', css: { fontFamily: 'Georgia, serif', fontStyle: 'italic' } },
  { id: 'code', name: 'Code', css: { fontFamily: 'ui-monospace, monospace' } },
  { id: 'brand', name: 'Brand red', css: { fontWeight: 700, color: '#ff8a5c' } },
  { id: 'letterspaced', name: 'Letterspaced', css: { letterSpacing: '0.2em' } },
];

export default function TextStyle() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string | null>('value');
  return (
    <StyleTiles<(typeof styles)[number]>
      {...knobs}
      items={styles}
      render={(style, sample) => <span style={style.css}>{sample}</span>}
      value={value}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Text style', value: 'loud', sample: 'Moving' },
  first: ['value', 'sample', 'label', 'search', 'preview', 'hint', 'loading'],
  knobs: { value: { options: ['plain', 'loud', 'letter', 'code', 'brand', 'letterspaced', null] } },
  inCode: { items: 'The styles: ids and names, and what your render reads.', groups: 'Chips that narrow the tiles to one group.', more: 'The way to the whole library.' },
  width: 320,
};
