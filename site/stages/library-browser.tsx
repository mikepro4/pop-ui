import { useRef, useState } from 'react';
import { LibraryBrowser, type LibraryView } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const grounds = [
  { id: 'pink', name: 'Pink', from: '#e0567a', to: '#1b2a6b' },
  { id: 'turquoise', name: 'Turquoise', from: '#6ad0c8', to: '#1c5a8a' },
  { id: 'beige', name: 'Beige', from: '#f6e7c8', to: '#d9a066' },
  { id: 'black', name: 'Nearly black', from: '#2a2f4a', to: '#0b0d1a' },
  { id: 'grass', name: 'Grass', from: '#cfe58a', to: '#3f7a3c' },
  { id: 'purple', name: 'Purple', from: '#c79ad6', to: '#4a2a63' },
].map((one) => ({ ...one, kind: 'grounds', about: `${one.from} to ${one.to}` }));

export default function Library() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  const [view, setView] = useKnob<LibraryView>('view');
  const [current, setCurrent] = useState('pink');
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Button ref={button} onClick={() => setOpen(true)}>Choose a ground</Button>
      <LibraryBrowser<(typeof grounds)[number]>
        {...knobs}
        open={open}
        onOpenChange={setOpen}
        anchor={button}
        kinds={[{ id: 'grounds', label: 'Grounds', count: grounds.length }]}
        kind="grounds"
        onKind={() => {}}
        items={grounds}
        current={current}
        view={view}
        onView={setView}
        renderPicture={({ from, to }) => (
          <div
            style={{ width: '100%', height: '100%', background: `linear-gradient(${from}, ${to})` }}
          />
        )}
        onAdd={(item, keepOpen) => {
          setCurrent(item.id);
          if (!keepOpen) setOpen(false);
        }}
      />
    </>
  );
}

export const stage: StageOf = {
  start: { open: false, view: 'large' },
  first: ['open', 'form', 'view', 'title', 'label', 'placeholder', 'opensOn', 'enterTakesFirst', 'loading', 'tap', 'detailsAlone'],
  defaults: { searchIn: 'all', tap: 'details', opensOn: undefined },
  knobs: { lowUnder: { min: 0, max: 1000, unit: 'px' } },
  inCode: { kinds: 'The kinds of things in it, down its side.', kind: 'The kind that is open.', items: 'The things: ids, names, and what your pictures read.', groups: 'Heads over runs of things.', group: 'The chosen group of the kind.', searchOrder: 'Which kinds a search puts first.', filterBy: 'What is chosen in the kind’s filters.', tools: 'A control of your own at the end of the chips.', controls: 'The kind’s own controls, over the grid.', current: 'The thing that is on now.', query: 'The words looked for; left out, the browser keeps them.', defaultQuery: 'The words it begins with.', defaultView: 'The view it begins with.', playing: 'The thing that is heard now.', bookmarks: 'The things that are kept.', foot: 'Where an added thing goes.', liveMost: 'How many pictures may move at once.', anchor: 'What the popover form stands beside.' },
};
