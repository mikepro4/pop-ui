import { useRef } from 'react';
import { ContextMenuProvider, defineMenus } from '@mikepro4/pop-ui/draft';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnobs, type StageOf } from '../src/knob.ts';

const registry = defineMenus({
  commands: {
    duplicate: { label: 'Duplicate', keys: '⌘ D', run: () => console.log('duplicate') },
    delete: { label: 'Delete', keys: '⌫', danger: true, run: () => console.log('delete') },
  },
  menus: { layer: ['duplicate', '-', 'delete'], window: ['duplicate'] },
  rules: [{ match: '[data-layer]', menu: 'layer', name: '@data-layer' }],
  window: 'window',
});

export default function Layers() {
  const knobs = useKnobs();
  const area = useRef<HTMLDivElement>(null);
  return (
    <ContextMenuProvider
      {...knobs}
      registry={registry}
      scope={area}
    >
      <div ref={area} style={{ display: 'grid', gap: 8 }}>
        <Button data-layer="Headline">Headline: right-click it, or hold it</Button>
        <Button data-layer="Picture">Picture: so is this</Button>
      </div>
    </ContextMenuProvider>
  );
}

export const stage: StageOf = {
  start: {},
  first: ['label'],
  inCode: { registry: 'Every command once, and which menu stands on what.', scope: 'The part of the page it answers in.', children: 'The editor.' },
};
