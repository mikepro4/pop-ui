import { useState } from 'react';
import { CommandPalette } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const commands = [
  { id: 'export', label: 'Export', run: () => console.log('export') },
  { id: 'new-layer', label: 'New layer', run: () => console.log('new layer') },
  { id: 'play', label: 'Play', run: () => console.log('play') },
];

export default function FindAnything() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [recent, setRecent] = useState<readonly string[]>([]);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Find anything</Button>
      <CommandPalette
        {...knobs}
        open={open}
        onOpenChange={setOpen}
        recent={recent}
        onRun={(item) => setRecent([item.id])}
        sources={[{ id: 'commands', title: 'Commands', find: () => commands }]}
      />
    </>
  );
}

export const stage: StageOf = {
  start: { open: false },
  first: ['open', 'placeholder', 'label'],
  inCode: { registry: 'The commands of the application’s menus.', where: 'Where each of those stands, in words.', sources: 'What else is found.', recent: 'What stands before anything is typed.', keys: 'The keys that open it; false for none.', scope: 'The density and theme it opens in.' },
};
