import { keyClashes, type KeyTableDefinition } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Checked() {
  const knobs = useKnobs();
  const table: KeyTableDefinition = {
    places: ['Everywhere', 'Picture', 'Layers'],
    everywhere: 'Everywhere',
    groups: ['Edit'],
    rows: [
      { keys: '⌘ D', does: 'Duplicate', where: 'Picture', group: 'Edit' },
      { keys: knobs.keys, does: 'Send to back', where: knobs.where, group: 'Edit' },
    ],
  };
  const clashes = keyClashes(table);
  return (
    <div className="pu-type-label pu-type-wraps">
      {table.rows.map((row) => (
        <p key={row.does}>
          <kbd style={{ font: 'inherit' }}>{row.keys}</kbd> {row.does}, {row.where}
        </p>
      ))}
      <p role="status" style={{ color: 'var(--pu-ink-2)' }}>
        {clashes.length ? clashes.map((one) => `${one.keys}: ${one.why}`).join(', ') : 'No clash'}
      </p>
    </div>
  );
}

export const stage: StageOf = {
  start: { keys: '⌘ D', where: 'Picture' },
  first: ['keys', 'where'],
  own: {
    keys: { says: 'The keys of the second row, as the table writes them.', options: ['⌘ D', '⌘ [', '⇧ 1', '⌘ W'] },
    where: { says: 'Where the second row answers: two places may share a press.', options: ['Picture', 'Layers', 'Everywhere'] },
  },
  of: null,
  width: 260,
};
