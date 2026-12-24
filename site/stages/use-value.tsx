import { useState } from 'react';
import { useValue } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function SizeKnob() {
  const knobs = useKnobs();
  const [size, setSize] = useKnob<number>('value');
  const written = useValue({
    ...knobs,
    label: 'Size',
    value: size,
    onInput: setSize,
    onCommit: (commit) => setSize(commit.value),
    onCancel: setSize,
  });
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Size"
      aria-valuenow={size}
      aria-valuetext={written.said}
      {...written.trackProps}
      style={{ padding: 24, fontSize: 28, cursor: 'ew-resize', touchAction: 'none' }}
    >
      {written.shown}
    </div>
  );
}

export const stage: StageOf = {
  start: { value: 24, min: 0, max: 100, step: 1, resetValue: 50, unit: 'px' },
  first: ['value', 'min', 'max', 'step', 'resetValue', 'unit', 'pixelsPerStep', 'mixed', 'disabled'],
  of: 'UseValueOptions',
  inCode: { label: 'What it is called in a history.', precision: 'The decimals kept. Left out, the step’s and one more.' },
  knobs: { value: { min: 0, max: 100, step: 1 }, min: { min: -100, max: 0, step: 1 }, max: { min: 1, max: 1000, step: 1 }, step: { min: 0.01, max: 10, step: 0.01 }, resetValue: { min: 0, max: 100, step: 1 }, pixelsPerStep: { min: 1, max: 20, step: 1, unit: 'px' } },
};
