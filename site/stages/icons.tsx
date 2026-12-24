import { ICON_NAMES, ICON_PATHS, iconMarkup } from '@mikepro4/pop-ui/icons';
import { useKnob, type StageOf } from '../src/knob.ts';

const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))',
  justifyItems: 'center',
  gap: 12,
  padding: '0 12px',
};

export default function EveryIcon() {
  const [size] = useKnob<'sm' | 'md' | 'lg'>('size');
  return (
    <div style={grid}>
      {ICON_NAMES.map((name) => (
        <span
          key={name}
          title={name}
          dangerouslySetInnerHTML={{ __html: iconMarkup(ICON_PATHS[name], { size, label: name }) }}
        />
      ))}
    </div>
  );
}

export const stage: StageOf = {
  start: { size: 'lg' },
  first: ['size'],
  of: 'IconProps',
  inCode: { label: 'Its name, where nothing beside it says it.', style: 'Yours, passed through.' },
  wide: true,
};
