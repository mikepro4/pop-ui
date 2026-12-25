import { useState } from 'react';
import { Label, LookEditor, Segmented, ValueRow } from '@mikepro4/pop-ui/draft';
import type { LabelLook, LookState, LookStates } from '@mikepro4/pop-ui/draft';
import type { LookColourRow, LookEditorProps, LookGroup, LookRow } from '@mikepro4/pop-ui/draft';
import { ResetIcon } from '@mikepro4/pop-ui/icons';
import { IconButton } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const button: LookStates = {
  rest: {
    v: 1,
    shape: { corners: 0.6, smooth: true, padX: 1.2, padY: 0.65 },
    fills: [{ paint: { kind: 'solid', colour: '#1f3a5f' }, opacity: 1 }],
    border: null,
    ring: null,
    shadows: [
      { kind: 'drop', x: 0, y: 0.2, blur: 0.6, spread: 0, colour: '#1f3a5f', opacity: 0.35 },
    ],
    glass: null,
    light: { top: 0, edge: 0.12 },
    words: { size: 16, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#ffffff' },
    icon: null,
    ground: 'both',
  },
  hover: { fills: [{ paint: { kind: 'solid', colour: '#2c5282' }, opacity: 1 }] },
  press: { shadows: [] },
};

const paints = [
  { value: '#1f3a5f', label: 'Sea' },
  { value: '#ffffff', label: 'Paper' },
];

const plain: NonNullable<LookEditorProps['fillKinds']> = ['none', 'solid', 'linear'];

const said = (row: LookRow) => {
  if (row === 'fill.opacity') return { after: <IconButton icon={ResetIcon} label="As in the theme" /> };
  if (row === 'corners.radius') return { mixed: true };
  if (row === 'fill.kind') return { about: 'What the button is painted with.' };
  return row === 'words.weight' ? { disabled: 'The theme keeps this one' } : undefined;
};

const paint = ({ row, alpha, ...colour }: LookColourRow) => (
  <Segmented {...colour} options={paints} />
);

const card = (look: LabelLook, state: LookState, sample: string) => (
  <span style={{ display: 'grid', gap: 10, padding: 14, background: '#fff', color: '#000' }}>
    {state === 'off' ? 'No seats left' : 'Two seats left'}
    <Label look={look}>{sample}</Label>
  </span>
);

const texture = (group: LookGroup) =>
  group === 'fill' ? (
    <ValueRow label="Grain" defaultValue={0} resetValue={0} step={1} onCommit={() => {}} />
  ) : null;

export default function ButtonLook() {
  const knobs = useKnobs({ said, paint, card, texture, plain });
  const [value, setValue] = useState(button);
  return (
    <LookEditor
      {...knobs}
      value={value}
      onInput={setValue}
      onCancel={setValue}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { sample: 'Save' },
  first: ['sample', 'picture', 'row', 'rowsAfter', 'colour', 'preview', 'disabled'],
  knobs: { picture: { named: ['card'] }, row: { named: ['said'] }, rowsAfter: { named: ['texture'] }, colour: { named: ['paint'] }, fillKinds: { named: ['plain'] } },
  inCode: { shadows: 'For its ShadowList.', value: 'The part changes it.', ground: 'The colour it sits on.', iconFor: 'Draws the icon a look names.', state: 'The state that is shown.' },
  width: 300,
};
