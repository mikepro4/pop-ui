import { MoreIcon } from '@mikepro4/pop-ui/icons';
import { IconButton, Menu } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function LayerMenu() {
  const knobs = useKnobs();
  return (
    <Menu
      {...knobs}
      trigger={<IconButton label="More" icon={MoreIcon} />}
      items={[
        { id: 'rename', label: 'Rename', keys: '↵', onSelect: () => console.log('rename') },
        {
          id: 'duplicate',
          label: 'Duplicate',
          keys: '⌘ D',
          onSelect: () => console.log('duplicate'),
        },
        { id: 'align', label: 'Align', items: [
          { id: 'left', label: 'Left', onSelect: () => console.log('left') },
          { id: 'middle', label: 'Middle', onSelect: () => console.log('middle') },
          { id: 'right', label: 'Right', onSelect: () => console.log('right') },
        ] },
        { type: 'separator' },
        {
          id: 'delete',
          label: 'Delete',
          keys: '⌫',
          danger: true,
          onSelect: () => console.log('delete'),
        },
      ]}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Layer' },
  first: ['label', 'side', 'align', 'minWidth', 'loading'],
  defaults: { side: undefined, align: undefined, minWidth: 0, loading: 0, openedBy: undefined },
  knobs: { minWidth: { min: 0, max: 400, unit: 'px' }, loading: { min: 0, max: 8 } },
  inCode: { items: 'The lines: what each does, its key, a separator, a menu in a menu.', trigger: 'What opens it.', anchor: 'A place to open at, for a right click.', open: 'Left out, its trigger opens it.', defaultOpen: 'Open as it first appears.' },
};
