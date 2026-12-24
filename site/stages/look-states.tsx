import { Label, lookIn, type LookStates } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const button: LookStates = {
  rest: {
    v: 1,
    shape: { corners: 'pill', smooth: false, padX: 1.2, padY: 0.65 },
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
  hover: { fills: [{ paint: { kind: 'solid', colour: '#2f6fb0' }, opacity: 1 }] },
  press: { corners: 0.6, shadows: [] },
  off: { fills: [{ paint: { kind: 'solid', colour: '#5b6470' }, opacity: 1 }], shadows: [] },
};

export default function InOneState() {
  const knobs = useKnobs();
  return <Label look={lookIn(button, knobs.state)}>{knobs.words}</Label>;
}

export const stage: StageOf = {
  start: { state: 'rest', words: 'Save' },
  first: ['state', 'words'],
  own: {
    state: { says: 'The state it is drawn in: what that has of its own, and the rest of it as at rest.', options: ['rest', 'hover', 'press', 'off'] },
    words: { says: 'The words on it.', kind: 'text' },
  },
  of: null,
};
