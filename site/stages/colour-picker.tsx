import { useRef, useState } from 'react';
import { ColourPicker, Swatch, type LinkedColour } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const brand = [
  { id: 'text', name: 'Text', value: '#101418' },
  { id: 'turquoise', name: 'Turquoise', value: '#3cb4c8' },
  { id: 'brand', name: 'Brand red', value: '#ff6a4d' },
];

export default function Fill() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [fill, setFill] = useState<LinkedColour>({ value: '#3cb4c8' });
  const field = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
      <Button ref={field} onClick={() => setOpen(!open)}>
        <Swatch value={fill.value} label={fill.value} /> Fill
      </Button>
      <ColourPicker
        {...knobs}
        open={open}
        onOpenChange={setOpen}
        anchor={field}
        palette={brand}
        value={fill}
        onInput={setFill}
        onCommit={(commit) => setFill(commit.value)}
        onCancel={setFill}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { open: true, inline: true },
  first: ['open', 'inline', 'alpha', 'mixed', 'label', 'side', 'align'],
  defaults: { side: undefined, align: undefined },
  inCode: { value: 'The colour, and the named colour it follows.', palette: 'The named colours it offers.', used: 'The colours the document uses.', recent: 'The colours chosen last.', pickFromScreen: 'Your own way to pick from the screen, or false.', anchor: 'What it opens at.' },
};
