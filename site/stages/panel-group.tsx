import { useState } from 'react';
import { PanelGroup, type PanelLayout } from '@mikepro4/pop-ui/draft';
import { Panel } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const picture = {
  height: '100%',
  background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
};

export default function Workspace() {
  const knobs = useKnobs();
  const [layout, setLayout] = useState<PanelLayout>({});
  return (
    <div style={{ height: 320, width: '100%' }}>
      <PanelGroup
        {...knobs}
        layout={layout}
        onLayout={setLayout}
      >
        <Panel
          id="group-layers"
          title="Layers"
          sheet={false}
          dock={{ side: 'start', min: 160, max: 320, rest: 200 }}
        >
          Drag my edge, or fold me.
        </Panel>
        <PanelGroup.Fill label="Picture">
          <div style={picture} />
        </PanelGroup.Fill>
        <Panel
          id="group-values"
          title="Values"
          sheet={false}
          dock={{ side: 'end', min: 160, max: 320, rest: 200 }}
        >
          So can I be.
        </Panel>
      </PanelGroup>
    </div>
  );
}

export const stage: StageOf = {
  start: { label: 'Workspace', minFill: 240 },
  first: ['minFill', 'autoFold', 'label'],
  knobs: { minFill: { min: 120, max: 800, step: 10, unit: 'px' } },
  inCode: { direction: 'Side by side, or one over the other.', layout: 'Each panel’s size and fold.', defaultLayout: 'How they stand at first.', foldOrder: 'Which folds first when room runs out.', storageKey: 'Remembers the sizes on this device.', children: 'The panels, and the part that takes the rest.' },
  wide: true,
};
