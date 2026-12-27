import '@mikepro4/pop-ui/styles.css';
import { useState } from 'react';
import { Panel, useHistory, ValueRow, type Commit } from '@mikepro4/pop-ui/react';

// A first panel: two values that move a picture, and one undo for both.
export default function App() {
  const [moon, setMoon] = useState({ size: 96, glow: 40 });
  // One history for the whole of an editor. A drag is one step in it, and ⌘ Z takes it back.
  const history = useHistory({ keys: true });
  const row = (name: 'size' | 'glow') => {
    const draw = (value: number) => setMoon((now) => ({ ...now, [name]: value }));
    return {
      look: 'track' as const,
      unit: 'px',
      step: 1,
      value: moon[name],
      // Every move of the hand, only to be drawn. Esc draws the value it began from.
      onInput: draw,
      onCancel: draw,
      // The hand let go: once, to be kept.
      onCommit: (commit: Commit<number>) => {
        draw(commit.value);
        history.record(commit, draw);
      },
    };
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: 16 }}>
      <div
        style={{
          display: 'grid',
          placeItems: 'center',
          flex: '3 1 280px',
          height: 260,
          overflow: 'hidden',
          borderRadius: 12,
          background: 'linear-gradient(#0b1026, #37477f)',
        }}
      >
        <div
          style={{
            width: moon.size,
            height: moon.size,
            borderRadius: '50%',
            background: '#fdf3e4',
            boxShadow: `0 0 ${moon.glow}px ${moon.glow / 4}px #fdf3e466`,
          }}
        />
      </div>
      <div style={{ flex: '1 1 240px' }}>
        {/* On a phone a panel is a sheet at the foot of the window; this one stays where it is. */}
        <Panel id="moon" title="Moon" sheet={false}>
          <ValueRow label="Size" min={24} max={200} resetValue={96} {...row('size')} />
          <ValueRow label="Glow" min={0} max={120} resetValue={40} {...row('glow')} />
        </Panel>
      </div>
    </div>
  );
}
