'use client';
import '@mikepro4/pop-ui/styles.css';
import { useState, type CSSProperties } from 'react';
import { UndoIcon } from '@mikepro4/pop-ui/icons';
import { IconButton, Panel, useHistory, ValueRow, type Commit } from '@mikepro4/pop-ui/react';

// A first panel: two values that move a picture, and one undo for both.
export default function App() {
  const [moon, setMoon] = useState({ size: 120, glow: 60 });
  // One history for a whole editor. A drag is one step in it, and ⌘ Z (Ctrl Z) takes it back.
  const history = useHistory({ keys: true });
  const undo = (
    <IconButton
      icon={UndoIcon}
      label="Undo"
      keys="⌘ Z"
      disabled={!history.canUndo}
      onClick={history.undo}
    />
  );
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
    <div style={NIGHT}>
      <Moon {...moon} />
      <div style={BESIDE}>
        {/* On a phone a panel is a sheet at the foot of the window. This one stays here. */}
        <Panel id="moon" title="Moon" actions={undo} sheet={false}>
          <ValueRow label="Size" {...row('size')} min={24} max={220} resetValue={120} />
          <ValueRow label="Glow" {...row('glow')} min={0} max={160} resetValue={60} />
        </Panel>
      </div>
    </div>
  );
}

// The whole window: the panel stands beside the picture, and on a phone under it.
const NIGHT: CSSProperties = {
  position: 'fixed',
  inset: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: 16,
  overflow: 'auto',
  padding: 16,
  background: 'linear-gradient(#131b3f, #4a5b99)',
};

// Every size is a token, set where it applies. A value on a timeline has a mark at the end of its
// row; these are on none, and their rows keep no room for it.
const BESIDE = { flex: '1 1 260px', '--pu-row-key': '0px' } as CSSProperties;

// The picture is yours, and has all the room there is beside the panel. This one is a gradient.
function Moon({ size, glow }: { size: number; glow: number }) {
  const at = (px: number) => `${size / 2 + px}px`;
  const halo = `#fdf3e455 ${at(1)}, #fdf3e41c ${at(glow / 2)}, #fdf3e400 ${at(glow)}`;
  const moon = `radial-gradient(circle, #fdf3e4 ${at(0)}, ${halo})`;
  return <div style={{ flex: '99 1 280px', minHeight: '60vh', background: moon }} />;
}
