import { useMemo, useState, type CSSProperties } from 'react';
import { CanvasView, SelectionBox, TextInPlace, createBoxHitTest } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };
const box = { x: 240, y: 240, w: 800, h: 240, turn: -4 };
const type: CSSProperties = {
  color: '#fdf3e4',
  font: '600 104px/120px Georgia, serif',
  letterSpacing: '-0.02em',
  textAlign: 'center',
};

export default function Title() {
  const knobs = useKnobs();
  const [words, setWords] = useState('Slow light, early tide');
  const [typing, setTyping] = useState(false);
  const hit = useMemo(() => createBoxHitTest([{ id: 'title', name: 'Title', box }]), []);
  return (
    <div style={{ height: 360, width: '100%' }}>
      <CanvasView label="Picture" frame={frame}>
        <div style={{ width: '100%', height: '100%', background: '#29496b' }} />
        <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, rotate: `${box.turn}deg`, transformOrigin: `50% ${box.h / 2}px`, whiteSpace: 'pre-wrap', ...type }}>
          {typing ? null : words}
        </div>
        <SelectionBox hit={hit} selected={typing ? [] : ['title']} onSelect={() => {}} onOpen={() => setTyping(true)} onInput={() => {}} onCommit={() => {}} />
        {typing && (
          <TextInPlace
            {...knobs}
            box={box}
            style={type}
            value={words}
            onCommit={(commit) => setWords(commit.value)}
            onClose={() => setTyping(false)}
          />
        )}
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Title', placeholder: 'A title' },
  first: ['label', 'placeholder', 'oneLine', 'maxLength'],
  defaults: { maxLength: undefined },
  knobs: { oneLine: { kind: 'switch' }, maxLength: { min: 1, max: 80, step: 1 }, spellCheck: { kind: 'switch' } },
  inCode: { box: 'Where the words stand, in the frame’s units.', style: 'How you set them on the picture.', value: 'The words.', onSize: 'Told how large they are.' },
  wide: true,
};
