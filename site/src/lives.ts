'use client';
// The live examples of the contracts: small, with sample words, and built as an application would build them. The page is
// written with them as they stand at first (pages.mjs); lives-client.ts takes them over when a reader comes near.
import { createElement as h, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { TextField, useKeys, ValueRow } from '../../src/draft/index.ts';
import { Button, useHistory } from '../../src/react/index.ts';

const facts = (rows: readonly (readonly [string, ReactNode])[]): ReactElement => h('dl', { className: 'doc-live__facts' }, rows.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value))));

function Acts({ history }: { history: ReturnType<typeof useHistory> }): ReactElement {
  return h('div', { className: 'doc-live__acts' },
    h(Button, { disabled: !history.canUndo, onClick: () => void history.undo(), children: 'Undo' }),
    h(Button, { disabled: !history.canRedo, onClick: () => void history.redo(), children: 'Redo' }));
}

/** A drag counted: its inputs, its one commit, its one step. */
function Steps(): ReactElement {
  const box = useRef<HTMLDivElement>(null);
  const history = useHistory({ keys: box });
  const [size, setSize] = useState(48);
  const [told, setTold] = useState({ inputs: 0, commits: 0 });
  return h('div', { ref: box, className: 'doc-live__box' },
    h(ValueRow, {
      label: 'Size', value: size, min: 0, max: 100, step: 1, resetValue: 48, unit: 'px', look: 'track',
      onInput: (value: number) => {
        setSize(value);
        setTold((was) => ({ ...was, inputs: was.inputs + 1 }));
      },
      onCommit: (commit) => {
        setSize(commit.value);
        history.record(commit, setSize);
        setTold((was) => ({ ...was, commits: was.commits + 1 }));
      },
      onCancel: setSize,
    }),
    facts([['Inputs', told.inputs], ['Commits', told.commits], ['Steps to undo', history.index]]),
    h(Acts, { history }));
}

/** A name typed for one layer, and another chosen with no ↵ between. */
function Typing(): ReactElement {
  const box = useRef<HTMLDivElement>(null);
  const history = useHistory({ keys: box });
  const [names, setNames] = useState(['Headline', 'Caption']);
  const [chosen, choose] = useState(0);
  const rename = (at: number) => (name: string): void => setNames((was) => was.map((one, i) => (i === at ? name : one)));
  const last = history.steps[history.index - 1];
  return h('div', { ref: box, className: 'doc-live__box' },
    h('div', { className: 'doc-live__choice', role: 'group', 'aria-label': 'Layers' }, names.map((name, i) => h(Button, { key: i, pressed: i === chosen, onClick: () => choose(i), children: name || 'Untitled' }))),
    h(TextField, {
      label: 'Name', showLabel: true, value: names[chosen] ?? '',
      // `chosen` is the layer this field was drawn for, whatever is chosen by now.
      onCommit: (commit) => {
        const keep = rename(chosen);
        keep(commit.value);
        history.push({ label: `${commit.from} is ${commit.value}`, gesture: commit.gesture, undo: () => keep(commit.from), redo: () => keep(commit.value) });
      },
    }),
    facts([['Steps to undo', history.index], ['The last', last?.label ?? 'None']]),
    h(Acts, { history }));
}

/** One key, three who might take it. */
function Keys(): ReactElement {
  const panel = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [last, setLast] = useState('Nobody yet');
  const [copies, setCopies] = useState(0);
  useKeys([{ keys: 'D', name: 'Duplicate', run: () => { setCopies((was) => was + 1); setLast('The panel'); } }], { place: panel });
  useKeys([{ keys: 'D', name: 'Say who heard', run: () => setLast('The page') }]);
  return h('div', { className: 'doc-live__box' },
    h('div', { ref: panel, className: 'doc-live__panel', role: 'group', 'aria-label': 'Panel', tabIndex: 0 },
      h('span', null, 'A panel. Press here, then D: it duplicates.'),
      h(TextField, { label: 'A field in it', showLabel: true, value: text, onInput: (value: string) => { setText(value); setLast('The field'); }, onCommit: (commit) => setText(commit.value) })),
    h('div', { role: 'status' }, facts([['Who took the last key', last], ['Copies made', copies]])));
}

export const LIVES = { steps: Steps, typing: Typing, keys: Keys } as const;
