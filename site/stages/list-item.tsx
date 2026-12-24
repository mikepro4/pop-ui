import { useState } from 'react';
import { ListItem } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Lights() {
  const knobs = useKnobs();
  const [order, setOrder] = useState<readonly string[]>(['key', 'fill', 'rim']);
  const [selected, setSelected] = useState<readonly string[]>(['key']);
  const names: Record<string, string> = { fill: 'Fill light', rim: 'Rim light' };
  return (
    <ListItem.List
      label="Lights"
      order={order}
      onMove={(commit) => setOrder(commit.value)}
      selected={selected}
      onSelect={setSelected}
    >
      {order.map((id) => id === 'key' ? (
        <ListItem
          key={id}
          id={id}
          {...knobs}
        />
      ) : <ListItem key={id} id={id} label={names[id] ?? id} />)}
    </ListItem.List>
  );
}

export const stage: StageOf = {
  start: { label: 'Key light', keyed: 'some' },
  first: ['label', 'keyed', 'off', 'disabled'],
  defaults: { keyed: 'none' },
  inCode: { selected: 'The list says which are chosen.', lead: 'A mark before the name: a swatch, a kind.', children: 'One control in the line.', actions: 'Icon buttons at its end.' },
  width: 280,
};
