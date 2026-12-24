import { useState } from 'react';
import { Talk, type Turn } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const start: Turn[] = [
  { kind: 'said', id: 'one', text: 'Make the opening calmer.' },
  {
    kind: 'answer',
    id: 'two',
    by: 'Claude',
    state: 'done',
    text: 'The first scene now eases in over a second, and the title holds for four.',
    changes: [
      { id: 'title', label: 'Slowed the title to 4 s', where: 'Scene 1' },
      { id: 'glow', label: 'Softened the glow', where: 'Scene 1' },
    ],
    undoable: true,
    took: '19 s',
  },
  {
    kind: 'question',
    id: 'three',
    by: 'Claude',
    text: 'Should the ending slow down the same way?',
    replies: ['Yes, the same', 'Leave it'],
  },
];

export default function Thread() {
  const knobs = useKnobs();
  const [turns, setTurns] = useState(start);
  const undone = (id: string, on: boolean) =>
    setTurns((all) =>
      all.map((turn) =>
        turn.kind === 'answer' && turn.id === id ? { ...turn, undone: on } : turn,
      ),
    );
  const answered = (id: string, reply: string) =>
    setTurns((all) =>
      all.map((turn) =>
        turn.kind === 'question' && turn.id === id ? { ...turn, answered: reply } : turn,
      ),
    );
  return (
    <Talk
      {...knobs}
      turns={turns}
      onUndo={(id) => undone(id, true)}
      onRedo={(id) => undone(id, false)}
      onReply={answered}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'A calmer opening' },
  first: ['label', 'foldAt', 'loading'],
  knobs: { foldAt: { min: 1, max: 40, step: 1 } },
  inCode: { turns: 'What was said and answered, in its order.', empty: 'What stands there before anything is said.' },
  width: 360,
};
