import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useLoupe } from '@mikepro4/pop-ui/react';
import { type StageOf } from '../src/knob.ts';

const size = { width: 320, height: 240 };

const paint = (to: CanvasRenderingContext2D) => {
  const sky = to.createLinearGradient(0, 0, 0, size.height);
  sky.addColorStop(0, '#f0b48a');
  sky.addColorStop(1, '#1b2a6b');
  to.fillStyle = sky;
  to.fillRect(0, 0, size.width, size.height);
  to.fillStyle = '#e0567a';
  for (let x = 20; x < size.width; x += 40) {
    for (let y = 20; y < size.height; y += 40) to.fillRect(x - 3, y - 3, 6, 6);
  }
};

const held = (value: number, most: number) => Math.min(most, Math.max(0, value));

export default function Point() {
  const picture = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState({ x: 140, y: 100 });
  const loupe = useLoupe(picture, paint);
  useEffect(() => paint(picture.current!.getContext('2d')!), []);
  const move = (event: PointerEvent<HTMLElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const scale = box.width / size.width;
    const place = {
      x: held((event.clientX - box.left) / scale, size.width),
      y: held((event.clientY - box.top) / scale, size.height),
    };
    setAt(place);
    if (event.pointerType !== 'touch') return;
    loupe.show({ x: event.clientX, y: event.clientY }, place, scale);
  };
  return (
    <div
      style={{ position: 'relative', width: '100%', maxWidth: size.width, touchAction: 'none' }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={move}
      onLostPointerCapture={loupe.hide}
    >
      <canvas ref={picture} {...size} style={{ display: 'block', width: '100%' }} />
      <div
        style={{
          position: 'absolute',
          left: `${(at.x / size.width) * 100}%`,
          top: `${(at.y / size.height) * 100}%`,
          width: 12,
          height: 12,
          margin: -6,
          borderRadius: '50%',
          background: 'white',
          boxShadow: '0 0 0 1.5px #1b2a6b',
        }}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: {},
  first: [],
  of: null,
};
