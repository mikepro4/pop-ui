import { Skeleton } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Coming() {
  const knobs = useKnobs();
  return (
    <div role="status" aria-busy="true" aria-label="Loading" style={{ width: '100%' }}>
      <Skeleton
        {...knobs}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { shape: 'block', ratio: '16 / 9' },
  first: ['shape', 'width', 'height', 'ratio', 'lines'],
  knobs: { lines: { min: 1, max: 8, step: 1 } },
  width: 280,
};
