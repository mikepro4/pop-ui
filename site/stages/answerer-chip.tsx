import { AnswererChip } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function WhoAnswers() {
  const knobs = useKnobs();
  return (
    <AnswererChip
      {...knobs}
      sheet={<div style={{ padding: 12 }}>Your words about who answers, and how to change it.</div>}
    />
  );
}

export const stage: StageOf = {
  start: { name: 'Claude', state: 'connected', detail: 'Opus' },
  first: ['name', 'state', 'detail', 'more', 'side'],
  inCode: { sheet: 'What a press opens.', open: 'Whether that is open; left out, the part keeps it.', defaultOpen: 'Whether it is at first.' },
};
