import { useState } from 'react';
import { Chat, Composer, Talk, type ChatHousing, type Turn } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start: Turn[] = [
  { kind: 'said', id: 'one', text: 'Make the opening calmer.' },
  {
    kind: 'answer',
    id: 'two',
    by: 'Claude',
    state: 'done',
    text: 'The first scene now eases in over a second.',
    changes: [{ id: 'title', label: 'Slowed the title to 4 s', where: 'Scene 1' }],
    took: '19 s',
  },
];

const work = { background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)' };

export default function Assistant() {
  const knobs = useKnobs();
  const [housing, setHousing] = useKnob<ChatHousing>('housing');
  const [turns, setTurns] = useState(start);
  const [text, setText] = useState('');
  return (
    <div style={{ ...work, position: 'relative', height: 480 }}>
      <Chat
        {...knobs}
        housing={housing}
        onHousing={setHousing}
        composer={
          <Composer
            value={text}
            onChange={setText}
            onSend={(message) => {
              const id = String(turns.length);
              setTurns([...turns, { kind: 'said', id, text: message.text }]);
              setText('');
            }}
          />
        }
      >
        <Talk turns={turns} />
      </Chat>
    </div>
  );
}

export const stage: StageOf = {
  start: { title: 'A calmer opening', housing: 'floating' },
  touch: { housing: 'folded', foldTo: 'button' },
  first: ['housing', 'title', 'openTo', 'foldTo', 'last', 'top', 'label'],
  knobs: { top: { min: 0, max: 80, step: 1, unit: 'px' } },
  inCode: { list: 'What the title opens: the other chats.', listOpen: 'Whether that is open.', actions: 'Icon buttons in its head.', children: 'What was said: a Talk.', composer: 'What is typed: a Composer.', working: 'The step the work is at, while it is folded.', place: 'Where the window stands and how large it is.', defaultPlace: 'Where it stands at first.', bounds: 'How small and how large it can be made.', large: 'At its largest; left out, the chat keeps it.', dockWidth: 'How wide it is docked.', defaultDockWidth: 'How wide at first.', dock: 'Its side, and the ends of its width.', keys: 'The key that opens and folds it.', sheet: 'What it is under a finger.' },
  wide: true,
};
