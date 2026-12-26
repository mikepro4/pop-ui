import { EditorShell, TopBar } from '@mikepro4/pop-ui/draft';
import { Panel } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const picture = {
  height: '100%',
  background: 'linear-gradient(160deg, #f0b48a, #7a4b8c 55%, #1b2a6b)',
};

export default function Editor() {
  const knobs = useKnobs();
  const [bare, setBare] = useKnob<boolean>('bare');
  return (
    <div style={{ height: 480, width: '100%' }}>
      <EditorShell
        {...knobs}
        bare={bare}
        onBare={setBare}
        keys={false}
        bar={<TopBar title="Office tour" menu={[{ id: 'all', label: 'All projects' }]} />}
        start={
          <Panel
            id="shell-layers"
            title="Layers"
            dock={{ side: 'start', min: 160, max: 320, rest: 200 }}
          >
            The layers.
          </Panel>
        }
        end={
          <Panel
            id="shell-values"
            title="Values"
            dock={{ side: 'end', min: 160, max: 320, rest: 220 }}
          >
            The values.
          </Panel>
        }
        bottom={
          <Panel
            id="shell-time"
            title="Time"
            dock={{ side: 'end', min: 96, max: 240, rest: 120 }}
          >
            The timeline.
          </Panel>
        }
      >
        <div style={picture} />
      </EditorShell>
    </div>
  );
}

export const stage: StageOf = {
  start: { bare: false, label: 'Editor' },
  first: ['bare', 'autoFold', 'label'],
  inCode: { bar: 'The bar across the top.', start: 'A panel at the start side.', end: 'A panel at the end side.', bottom: 'A panel at the foot.', over: 'What is laid over everything.', phone: 'What a phone has in each strip.', layout: 'Each panel’s size and fold.', defaultLayout: 'How they stand at first.', storageKey: 'Remembers them on this device.', keys: 'Its keys. Here none: they would be the page’s.', children: 'The picture.' },
  wide: true,
};
