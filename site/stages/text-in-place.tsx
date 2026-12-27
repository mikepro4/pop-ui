import { useMemo, useState, type CSSProperties } from 'react';
import { CanvasView, SelectionBox, TextInPlace, createBoxHitTest } from '@mikepro4/pop-ui/react';
import type { Transform } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const frame = { width: 1280, height: 720 };
const start = { x: 240, y: 240, w: 800, h: 240, turn: -4 };

// How the words are set: on the picture, and as they are typed.
const type: CSSProperties = {
  color: '#fdf3e4',
  font: '600 104px/120px Georgia, serif',
  letterSpacing: '-0.02em',
  textAlign: 'center',
};

export default function Title() {
  const knobs = useKnobs();
  const [words, setWords] = useState('Slow light, early tide');
  const [box, setBox] = useState(start);
  const [selected, setSelected] = useState<string[]>(['title']);
  const [typing, setTyping] = useState(false);
  const hit = useMemo(() => createBoxHitTest([{ id: 'title', name: 'Title', box }]), [box]);
  const place = ({ boxes }: Transform) => setBox((now) => ({ ...now, ...boxes?.title }));
  return (
    <div style={{ height: 360, width: '100%' }}>
      <CanvasView label="Picture" frame={frame}>
        <div style={{ width: '100%', height: '100%', background: '#29496b' }} />
        {!typing && (
          <div
            style={{
              ...type,
              position: 'absolute',
              left: box.x,
              top: box.y,
              width: box.w,
              rotate: `${box.turn}deg`,
              transformOrigin: `50% ${box.h / 2}px`,
              whiteSpace: 'pre-wrap',
            }}
          >
            {words}
          </div>
        )}
        {typing ? (
          <TextInPlace
            {...knobs}
            box={box}
            style={type}
            value={words}
            onCommit={(commit) => setWords(commit.value)}
            onClose={() => setTyping(false)}
          />
        ) : (
          <SelectionBox
            hit={hit}
            selected={selected}
            onSelect={setSelected}
            onOpen={() => setTyping(true)}
            onInput={place}
            onCommit={(commit) => place(commit.value)}
            onCancel={(gesture, back) => place(back)}
          />
        )}
      </CanvasView>
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Title', placeholder: 'A title', maxLength: 40 },
  first: ['label', 'placeholder', 'oneLine', 'maxLength'],
  knobs: { oneLine: { kind: 'switch' }, maxLength: { min: 1, max: 80, step: 1 }, spellCheck: { kind: 'switch' } },
  inCode: { box: 'Where the words stand, in the frame’s units.', style: 'How you set them on the picture.', value: 'The words.', onSize: 'Told how large they are.' },
  wide: true,
};
