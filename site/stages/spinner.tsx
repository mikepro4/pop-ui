import { Spinner } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Exporting() {
  const knobs = useKnobs();
  return (
    <p style={{ margin: 0 }}>
      <Spinner
        {...knobs}
      />{' '}
      Exporting
    </p>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['size', 'label'],
};
