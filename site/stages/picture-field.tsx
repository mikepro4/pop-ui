import { useState } from 'react';
import { PictureField, type PictureInfo } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

const start: PictureInfo = { name: 'office.jpg', about: 'JPG · 1920 × 1280 · 412 KB' };

const still = (
  <div
    style={{
      width: '100%',
      height: '100%',
      background: 'linear-gradient(#f0b48a, #7a4b8c 55%, #1b2a6b)',
    }}
  />
);

export default function Photo() {
  const knobs = useKnobs();
  const [picture, setPicture] = useState<PictureInfo | null>(start);
  return (
    <PictureField
      {...knobs}
      value={picture}
      {...(picture === start && { picture: still })}
      onChoose={(file) => setPicture({ name: file.name, src: URL.createObjectURL(file) })}
      onRemove={() => setPicture(null)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Picture' },
  first: ['label', 'layout', 'loading', 'error', 'disabled', 'accept'],
  knobs: { loading: { kind: 'switch' } },
  inCode: { value: 'The picture it holds, or none.', picture: 'Your own still of it.' },
  width: 300,
};
