import { Badge } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Unread() {
  const knobs = useKnobs();
  return (
    <Badge
      {...knobs}
    />
  );
}

export const stage: StageOf = {
  start: { count: 3, label: '3 unread' },
  first: ['children', 'count', 'max', 'tone', 'dot', 'kind', 'on', 'loading', 'label'],
  defaults: { kind: undefined },
  knobs: { count: { min: 0, max: 200, step: 1 }, max: { min: 9, max: 999, step: 1 }, kind: { options: [1, 2, 3, 4, 5, 6, 7, 'group'] } },
};
