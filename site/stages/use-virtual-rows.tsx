import { useRef } from 'react';
import { useVirtualRows } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function LongList() {
  const knobs = useKnobs();
  const scroller = useRef<HTMLDivElement>(null);
  const rows = useVirtualRows({
    ...knobs,
    scroller,
  });
  return (
    <div style={{ width: 280 }}>
      <p style={{ margin: '0 0 8px' }}>{rows.indices.length} rows drawn</p>
      <div ref={scroller} tabIndex={0} style={{ overflowY: 'auto', height: 240 }}>
        <div role="list" aria-label="Names" {...rows.listProps}>
          {rows.indices.map((i) => {
            const { style, ...row } = rows.rowProps(i);
            return (
              <div key={i} role="listitem" {...row} style={{ ...style, height: 28 }}>
                Name {i + 1}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export const stage: StageOf = {
  start: { count: 10000, rowHeight: 28 },
  first: ['count', 'overscan', 'threshold', 'gap', 'pad', 'rowHeight'],
  of: 'VirtualRowsOptions',
  knobs: { count: { min: 0, max: 100000, step: 1 }, overscan: { min: 0, max: 40, step: 1 }, threshold: { min: 0, max: 1000, step: 1 }, gap: { min: 0, max: 24, step: 1, unit: 'px' }, pad: { min: 0, max: 48, step: 1, unit: 'px' }, rowHeight: { min: 28, max: 64, step: 1, unit: 'px' } },
  inCode: { scroller: 'The element that scrolls.', list: 'The list inside it, where it begins lower.', pinned: 'Rows that are always drawn.', above: 'What stands over it, where that changes.' },
};
