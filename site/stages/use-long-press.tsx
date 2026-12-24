import { useState } from 'react';
import { CopyIcon, TrashIcon } from '@mikepro4/pop-ui/icons';
import { Menu, useLongPress, type MenuEntry } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const items: MenuEntry[] = [
  { id: 'duplicate', label: 'Duplicate', icon: <CopyIcon /> },
  { id: 'delete', label: 'Delete', icon: <TrashIcon />, danger: true },
];

export default function LayerName() {
  const knobs = useKnobs();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const hold = useLongPress(({ x, y }) => setAt({ x, y }), {
    ...knobs,
    pointers: ['touch', 'pen', 'mouse'],
  });
  return (
    <>
      <div
        {...hold.handlers}
        style={{ padding: 24, background: 'var(--pu-fill-2)', userSelect: 'none' }}
      >
        Hold me, or right-click
      </div>
      {at ? (
        <Menu
          label="Title"
          anchor={at}
          open
          onOpenChange={(open) => !open && setAt(null)}
          items={items}
        />
      ) : null}
    </>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['ms', 'slop', 'disabled'],
  of: 'LongPressOptions',
  knobs: { ms: { min: 200, max: 1500, step: 50, unit: 'ms' }, slop: { min: 0, max: 40, step: 1, unit: 'px' } },
  inCode: { pointers: 'Those it waits for. Here a mouse too.', yieldInside: 'A hold that a part inside answered is let go by.' },
};
