import { useRef, useState } from 'react';
import { ValueRow } from '@mikepro4/pop-ui/draft';
import { Button, useHistory } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Undoing() {
  const knobs = useKnobs();
  const area = useRef<HTMLDivElement>(null);
  const [glow, setGlow] = useState(20);
  const history = useHistory({
    ...knobs,
    keys: area,
  });
  return (
    <div ref={area} style={{ display: 'grid', gap: 12, width: 280 }}>
      <ValueRow
        label="Glow"
        look="track"
        unit="px"
        value={glow}
        min={0}
        max={100}
        step={1}
        resetValue={20}
        onInput={setGlow}
        onCancel={setGlow}
        onCommit={(commit) => {
          setGlow(commit.value);
          history.record(commit, setGlow);
        }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <Button disabled={!history.canUndo} onClick={() => history.undo()}>
          {history.undoLabel ? `Undo ${history.undoLabel}` : 'Undo'}
        </Button>
        <Button disabled={!history.canRedo} onClick={() => history.redo()}>
          {history.redoLabel ? `Redo ${history.redoLabel}` : 'Redo'}
        </Button>
      </div>
    </div>
  );
}

export const stage: StageOf = {
  start: { limit: 100 },
  first: ['limit'],
  of: 'HistoryOptions',
  knobs: { limit: { min: 1, max: 100, step: 1 } },
  inCode: { keys: 'Where ⌘ Z answers.' },
};
