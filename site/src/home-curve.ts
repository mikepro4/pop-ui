'use client';
// A card of the first page, and the whole of its instrument on a phone: a curve under a hand, and what it does to a movement.
// The marks stand where the disc is at equal times, so the spacing is read before anything moves; let go, and it runs once.
import { createElement as h, useEffect, useRef, useState, type ReactElement } from 'react';
import { PlayIcon } from '../../src/icons/index.ts';
import { BezierPad, IconButton } from '../../src/react/index.ts';
import { createClock, easeAt } from '../../src/time/index.ts';

const MARKS = Array.from({ length: 13 }, (_, i) => i / 12);
const SECONDS = 1.1;
/** A curve that goes past its end is seen to, as far as the lane has room. */
const place = (ease: string, p: number): string => `${(Math.min(1.08, Math.max(-0.08, easeAt(ease, p, SECONDS))) * 100).toFixed(2)}%`;

export function Curve(): ReactElement {
  const [ease, setEase] = useState('cubic-bezier(0.65, 0, 0.35, 1)');
  const disc = useRef<HTMLSpanElement>(null);
  const now = useRef(ease);
  now.current = ease;
  const [clock] = useState(() => createClock({ length: SECONDS, at: SECONDS }));
  useEffect(() => clock.listen((t) => void (disc.current && (disc.current.style.left = place(now.current, t / SECONDS)))), [clock]);
  const run = (): void => {
    clock.seek(0);
    clock.play();
  };
  return h('div', { className: 'home-curve' },
    h('div', { className: 'home-curve__lane' },
      h(IconButton, { icon: PlayIcon, label: 'Run it', onClick: run }),
      h('div', { className: 'home-curve__track', 'aria-hidden': true },
        MARKS.map((p) => h('i', { key: p, 'data-pu-round': '', style: { left: place(ease, p) } })),
        h('span', { ref: disc, 'data-pu-round': '', style: { left: '100%' } }))),
    h(BezierPad, {
      ease, onInput: setEase, onCancel: setEase,
      onCommit: (commit) => {
        setEase(commit.value);
        now.current = commit.value;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) run();
      },
    }));
}
