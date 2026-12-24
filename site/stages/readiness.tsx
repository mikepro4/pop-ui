import { useEffect, useState } from 'react';
import { ProgressRing, createReadiness, useReadiness } from '@mikepro4/pop-ui/draft';
import { ReadinessBadge, ReadinessList } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const store = createReadiness();

const kinds = {
  font: { name: 'Font', plural: 'Fonts' },
  picture: { name: 'Picture', plural: 'Pictures' },
};

const needs = [
  { id: 'inter', name: 'Inter', kind: 'font', bytes: 90_000 },
  { id: 'office', name: 'office.jpg', kind: 'picture', bytes: 800_000 },
  { id: 'team', name: 'team.jpg', kind: 'picture', bytes: 1_600_000 },
];

export default function Loading() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [run, setRun] = useState(0);
  const { share } = useReadiness(store);
  useEffect(() => {
    for (const need of needs) store.set({ ...need, state: 'loading', got: 0 });
    let got = 0;
    const timer = setInterval(() => {
      got += 100_000;
      for (const { id, bytes } of needs)
        store.set({ id, got: Math.min(got, bytes), state: got < bytes ? 'loading' : 'ready' });
      if (got >= 1_600_000) clearInterval(timer);
    }, 300);
    return () => clearInterval(timer);
  }, [run]);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <Button onClick={() => setRun(run + 1)}>Load again</Button>
      <ReadinessBadge
        store={store}
        rest={<ProgressRing value={share} label="Loaded" />}
        open={open}
        onOpen={setOpen}
      />
      <ReadinessList
        {...knobs}
        store={store}
        kinds={kinds}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { open: false },
  first: ['open', 'label'],
  of: 'ReadinessList',
  inCode: { store: 'What knows how each thing goes.', kinds: 'What each kind is called.', part: 'Your part to narrow the list to.', anchor: 'What it stands under. Left out, the badge.' },
};
