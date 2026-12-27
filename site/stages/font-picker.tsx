import { FontPicker, type FontFamily } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const families: FontFamily[] = [
  { family: 'system-ui', label: 'System', category: 'sans-serif', variable: true },
  { family: 'Georgia', category: 'serif', italic: true },
  { family: 'Helvetica', category: 'sans-serif', italic: true },
  { family: 'Verdana', category: 'sans-serif', italic: true },
  { family: 'Courier New', category: 'monospace', italic: true },
  { family: 'Times New Roman', category: 'serif', italic: true },
];

const loadFace = (family: string) => ({ done: Promise.resolve(family), cancel: () => {} });

const pinned = [{ title: 'Recent', families: ['Georgia'] }];

export default function Typeface() {
  const knobs = useKnobs();
  const [font, setFont] = useKnob<string | null>('value');
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <p style={{ margin: 0, fontFamily: font ?? 'inherit', fontSize: 28 }}>An office tour</p>
      <FontPicker
        {...knobs}
        value={font}
        families={families}
        pinned={pinned}
        loadFace={loadFace}
        onInput={setFont}
        onCommit={(commit) => setFont(commit.value)}
        onCancel={setFont}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Font', value: 'Georgia' },
  first: ['label', 'value', 'preview', 'side', 'align', 'mixed', 'error', 'disabled'],
  defaults: { side: undefined, align: undefined },
  knobs: { value: { options: ['system-ui', 'Georgia', 'Helvetica', 'Verdana', 'Courier New', 'Times New Roman'] } },
  inCode: { families: 'Every family, the most used first.', pinned: 'Those listed first.', kinds: 'The kinds offered as chips.' },
  width: 260,
};
