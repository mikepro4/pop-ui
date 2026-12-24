import { Steps, type WorkStep } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const steps: WorkStep[] = [
  { id: 'read', label: 'Read the scene', state: 'done' },
  { id: 'ease', label: 'Easing its entrance', state: 'now' },
  { id: 'play', label: 'Play it through', state: 'next' },
];

export default function Doing() {
  const knobs = useKnobs();
  const [open, setOpen] = useKnob<boolean>('open');
  return (
    <Steps
      {...knobs}
      steps={steps}
      open={open}
      onOpenChange={setOpen}
      onStop={() => console.log('stop')}
    />
  );
}

export const stage: StageOf = {
  start: { open: true, title: 'Making the opening calmer' },
  first: ['open', 'title', 'over', 'took', 'label'],
  defaults: { over: undefined },
  inCode: { steps: 'Each step and its state.', startedAt: 'When it began: the seconds are counted from it.' },
  width: 320,
};
