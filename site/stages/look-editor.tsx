import { useState } from 'react';
import { LookEditor, iconByName, type LookStates } from '@mikepro4/pop-ui/draft';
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

export default function ButtonLook() {
  const knobs = useKnobs();
  const [value, setValue] = useState(button);
  return (
    <LookEditor
      {...knobs}
      iconFor={iconByName}
      value={value}
      onInput={setValue}
      onCancel={setValue}
      onCommit={(commit) => setValue(commit.value)}
    />
  );
}

export const stage: StageOf = {
  start: { sample: 'Save' },
  first: ['sample', 'preview', 'disabled'],
  inCode: { value: 'The look with its states: the part changes it.', ground: 'The colour it sits on.', iconFor: 'Draws the icon a look names.', state: 'The state that is shown, where yours holds it.' },
  width: 300,
};
