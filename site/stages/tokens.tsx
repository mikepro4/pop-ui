import { useState, type CSSProperties } from 'react';
import { Switch, Value } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Themed() {
  const knobs = useKnobs();
  const [size, setSize] = useState(64);
  const [snap, setSnap] = useState(true);
  const theme = {
    '--pu-accent': knobs.accent,
    '--pu-on-accent': knobs.onAccent,
    '--pu-radius-base': knobs.radius,
  } as CSSProperties;
  return (
    <div data-density="comfortable" style={{ ...theme, display: 'grid', gap: 12 }}>
      <Value
        label="Size"
        look="track"
        value={size}
        min={0}
        max={100}
        step={1}
        resetValue={64}
        onInput={setSize}
        onCommit={(commit) => setSize(commit.value)}
        onCancel={setSize}
      />
      <Switch label="Snap to guides" value={snap} onCommit={(commit) => setSnap(commit.value)} />
      <Button tone="chosen">Save</Button>
    </div>
  );
}

export const stage: StageOf = {
  start: { accent: '#2f6fe0', onAccent: '#ffffff', radius: '20px' },
  first: ['accent', 'onAccent', 'radius'],
  own: {
    accent: { says: '--pu-accent: this is chosen. Its fills, its tint and the ring of the keyboard are made from it.', options: ['#2f6fe0', '#1f7a4d', '#b3401f', '#6b7280'] },
    onAccent: { says: '--pu-on-accent: words on a fill of the accent.', options: ['#ffffff', '#0e0f11'] },
    radius: { says: '--pu-radius-base: the one radius of the comfortable scope.', options: ['4px', '12px', '20px'] },
  },
  of: null,
  width: 280,
};
