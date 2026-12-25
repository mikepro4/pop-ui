import { useState } from 'react';
import { Segmented, ShadowList, ValueRow } from '@mikepro4/pop-ui/draft';
import type { ListedShadow, LookColourRow, LookShadow, ShadowRow } from '@mikepro4/pop-ui/draft';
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

const noGlow: LookShadow['kind'][] = ['drop', 'inner'];

const blends = [{ value: 'normal', label: 'Normal' }, { value: 'multiply', label: 'Multiply' }];

const paints = [
  { value: '#1f3a5f', label: 'Sea' },
  { value: '#5f2f1f', label: 'Clay' },
  { value: '#ffffff', label: 'Paper' },
];

const said = (row: ShadowRow) => {
  if (row === 'blur') return { after: <IconButton icon={ChainIcon} label="Follow the words" /> };
  if (row === 'spread') return { mixed: true };
  if (row === 'offset') return { about: 'How far it falls from the words.' };
  return row === 'kind' ? { disabled: 'The theme keeps this one' } : undefined;
};

const moves = (shadow: ListedShadow) => (shadow.kind === 'inner' ? 'some' : 'none');

const keepsFirst = (from: number, to: number) =>
  (from !== 0 && to !== 0) || 'The first shadow stays on top';

const paint = ({ row, alpha, ...colour }: LookColourRow) => (
  <Segmented {...colour} options={paints} />
);

export default function Shadows() {
  const [blend, setBlend] = useState('normal');
  const blending = () => (
    <ValueRow.Custom label="Blend">
      <Segmented
        label="Blend"
        options={blends}
        value={blend}
        onCommit={(commit) => setBlend(commit.value)}
      />
    </ValueRow.Custom>
  );
  const knobs = useKnobs({ said, keepsFirst, paint, blending, fewer, noGlow, moves });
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
  knobs: { em: { min: 8, max: 64, step: 1, unit: 'px' }, most: { min: 1, max: 8, step: 1 }, opacityMost: { min: 100, max: 400, step: 50, unit: '%' }, chosen: { options: [null, 0, 1, 2] }, row: { named: ['said'] }, rowsAfter: { named: ['blending'] }, colour: { named: ['paint'] }, mayMove: { named: ['keepsFirst'] }, fresh: { named: ['fewer'] }, kinds: { named: ['noGlow'] }, keyed: { named: ['moves'] } },
  inCode: { value: 'The shadows, the top one first: the part changes them.' },
  width: 300,
};
