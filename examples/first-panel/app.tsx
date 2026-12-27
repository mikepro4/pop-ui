import '@mikepro4/pop-ui/styles.css';
import { useState, type CSSProperties } from 'react';
import { Panel, useHistory, ValueRow, type Commit } from '@mikepro4/pop-ui/react';

// A first panel: two values that move a picture, and one undo for both.
export default function App() {
  const [moon, setMoon] = useState({ size: 120, glow: 60 });
  // One history for a whole editor. A drag is one step in it, and ⌘ Z takes it back.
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
      <Moon {...moon} />
      <div style={BESIDE}>
        {/* On a phone a panel is a sheet at the foot of the window. This one stays here. */}
        <Panel id="moon" title="Moon" sheet={false}>
          <ValueRow label="Size" {...row('size')} min={24} max={220} resetValue={120} />
          <ValueRow label="Glow" {...row('glow')} min={0} max={160} resetValue={60} />
        </Panel>
      </div>
    </div>
  );
}

// Every size is a token, set where it applies. No value here has keys: no room is kept for them.
const BESIDE = { flex: '1 1 240px', '--pu-row-key': '0px' } as CSSProperties;

// The picture is yours. This one is two gradients: the moon in its glow, and the night.
function Moon({ size, glow }: { size: number; glow: number }) {
  const at = (px: number) => `${size / 2 + px}px`;
  const halo = `#fdf3e455 ${at(1)}, #fdf3e41c ${at(glow / 2)}, #fdf3e400 ${at(glow)}`;
  const moon = `radial-gradient(circle, #fdf3e4 ${at(0)}, ${halo})`;
  const sky = `${moon}, linear-gradient(#0b1026, #37477f)`;
  return <div style={{ flex: '3 1 280px', height: 260, borderRadius: 12, background: sky }} />;
}
