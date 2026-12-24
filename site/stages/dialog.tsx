import { useState } from 'react';
import { Dialog, TextField } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Rename() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [name, setName] = useState('Spring');
  return (
    <>
      <Button onClick={() => setOpen(true)}>Rename</Button>
      <Dialog
        {...knobs}
        open={open}
        onClose={() => setOpen(false)}
        footer={<Button tone="chosen" onClick={() => setOpen(false)}>Rename</Button>}
      >
        <TextField
          label="Name"
          value={name}
          onInput={setName}
          onCommit={(commit) => setName(commit.value)}
        />
      </Dialog>
    </>
  );
}

export const stage: StageOf = {
  start: { open: false, title: 'Rename the piece' },
  first: ['open', 'title', 'description', 'width', 'dismissible', 'error', 'role'],
  inCode: { footer: 'Its buttons, the one to press last.', children: 'What it asks.', scope: 'Attributes of yours that your stylesheet starts from.', initialFocus: 'Where the keyboard goes as it opens.' },
};
