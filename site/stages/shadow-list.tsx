import { useState } from 'react';
import { Select, ShadowList, ValueRow } from '@mikepro4/pop-ui/draft';
import type { ListedShadow, LookColourRow, ShadowRow } from '@mikepro4/pop-ui/draft';
import { ChainIcon } from '@mikepro4/pop-ui/icons';
import { IconButton } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const shadows: ListedShadow[] = [
  { kind: 'inner', x: 0, y: 0.1, blur: 0.1, spread: 0, colour: '#ffffff', opacity: 0.35 },
  { kind: 'drop', x: 0, y: 0.2, blur: 0.4, spread: 0, colour: '#1f3a5f', opacity: 0.3 },
  { kind: 'drop', x: 0, y: 1, blur: 2, spread: -0.4, colour: '#1f3a5f', opacity: 0.4 },
];

// It holds three of a look's values: added, it has the rows of those three.
const fewer: ListedShadow = { y: 0.1, blur: 0.2, colour: '#1f3a5f' };

const blends = [{ value: 'normal', label: 'Normal' }, { value: 'multiply', label: 'Multiply' }];

const paints = [
  { value: '#1f3a5f', label: 'Sea' },
  { value: '#5f2f1f', label: 'Clay' },
  { value: '#ffffff', label: 'Paper' },
];

const said = (row: ShadowRow) => {
  if (row === 'blur') return { after: <IconButton icon={ChainIcon} label="Follow the words" /> };
  if (row === 'spread') return { mixed: true };
  return row === 'kind' ? { disabled: 'The theme keeps this one' } : undefined;
};

const keepsFirst = (from: number, to: number) =>
  (from !== 0 && to !== 0) || 'The first shadow stays on top';

const paint = ({ label, value, disabled, onInput, onCommit, onCancel }: LookColourRow) => (
  <Select
    label={label}
    options={paints}
    value={value}
    disabled={disabled}
    onInput={(next, gesture) => onInput(next ?? value, gesture)}
    onCancel={(from, gesture) => onCancel(from ?? value, gesture)}
    onCommit={(c) => onCommit({ ...c, value: c.value ?? value, from: value })}
  />
);

export default function Shadows() {
  const [blend, setBlend] = useState<string | null>('normal');
  const blending = () => (
    <ValueRow.Custom label="Blend">
      <Select
        label="Blend"
        options={blends}
        value={blend}
        onCommit={(commit) => setBlend(commit.value)}
      />
    </ValueRow.Custom>
  );
  const knobs = useKnobs({ said, keepsFirst, paint, blending, fewer });
  const [chosen, setChosen] = useKnob<number | null>('chosen');
  const [value, setValue] = useState<readonly ListedShadow[]>(shadows);
  return (
    <ShadowList
      {...knobs}
      chosen={chosen}
      onChosen={setChosen}
      value={value}
      onInput={setValue}
      onCancel={setValue}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { em: 16, chosen: 0 },
  first: ['chosen', 'em', 'row', 'rowsAfter', 'colour', 'mayMove', 'fresh', 'eye', 'disabled'],
  knobs: { em: { min: 8, max: 64, step: 1, unit: 'px' }, most: { min: 1, max: 8, step: 1 }, chosen: { options: [null, 0, 1, 2] }, row: { named: ['said'] }, rowsAfter: { named: ['blending'] }, colour: { named: ['paint'] }, mayMove: { named: ['keepsFirst'] }, fresh: { named: ['fewer'] } },
  inCode: { value: 'The shadows, the top one first: the part changes them.' },
  width: 300,
};
