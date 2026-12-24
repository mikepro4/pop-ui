import { KeysSheet, defineKeys } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const table = defineKeys({
  places: ['Everywhere', 'Picture', 'Layers'],
  everywhere: 'Everywhere',
  groups: ['Edit', 'View'],
  rows: [
    { keys: '⌘ Z', does: 'Undo', where: 'Everywhere', group: 'Edit' },
    { keys: '⇧ ⌘ Z', does: 'Redo', where: 'Everywhere', group: 'Edit' },
    { keys: '⌘ D', does: 'Duplicate', where: 'Everywhere', group: 'Edit' },
    { keys: '⇧ 1', does: 'Zoom to fit', where: 'Picture', group: 'View' },
    { keys: '⇧ 2', does: 'Zoom to what is chosen', where: 'Picture', group: 'View' },
    { keys: '⌘ G', does: 'Group', where: 'Layers', group: 'Edit' },
  ],
});

export default function KeysHelp() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  return (
    <>
      <Button onClick={() => setOpen(true)}>Keys</Button>
      <KeysSheet
        {...knobs}
        table={table}
        keys={false}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

export const stage: StageOf = {
  start: { open: false, showOnTouch: true },
  first: ['open', 'place', 'keyboard', 'showOnTouch', 'label'],
  defaults: { place: undefined, keyboard: undefined },
  knobs: { keyboard: { options: [true, false] }, place: { options: ['Everywhere', 'Picture', 'Layers'] } },
  inCode: { table: 'The table it shows: see defineKeys.', places: 'The places offered as chips.', keys: 'Its own keys. Here none: one page has one such sheet.' },
};
