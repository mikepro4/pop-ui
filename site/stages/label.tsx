import { Label, iconByName, type LabelLook } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const look: LabelLook = {
  v: 1,
  shape: { corners: 'pill', smooth: false, padX: 1.1, padY: 0.6 },
  fills: [
    {
      paint: { kind: 'linear', angle: 90, stops: [[0, '#4F46E5'], [1, '#9333EA']] },
      opacity: 1,
    },
  ],
  border: null,
  ring: null,
  shadows: [
    { kind: 'drop', x: 0, y: 0.15, blur: 0.45, spread: 0, colour: '#7C3AED', opacity: 0.45 },
  ],
  glass: null,
  light: { top: 0, edge: 0.14 },
  words: { size: 15, weight: 600, tracking: 0, caps: false, family: 'sans', colour: '#FFFFFF' },
  icon: { name: 'arrow-right', side: 'end', colour: '#FFFFFF', size: 0.95, gap: 0.35 },
  ground: 'both',
};

export default function GetStarted() {
  const knobs = useKnobs();
  return (
    <Label
      {...knobs}
      look={look}
      iconFor={iconByName}
      onClick={() => console.log('started')}
    >
      {knobs.children}
    </Label>
  );
}

export const stage: StageOf = {
  start: { children: 'Get started' },
  first: ['children', 'loading', 'disabled'],
  inCode: { look: 'What it looks like, as plain data: see Look.', ground: 'The colour it sits on.', type: 'Its kind of button in a form.', href: 'An address makes it a link.', target: 'Where that link opens.', rel: 'What that link says of itself.' },
};
