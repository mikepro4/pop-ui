// The first page in the browser. The picture of its small editor comes with the page; the layers, the values and the timeline
// round it at the first sign of a hand: a move of the pointer, a finger, a key, a scroll. Each card comes as it is
// near. A phone, which has the curve in the editor's place, never asks for the editor.
import type { ComponentType } from 'react';
import type { Island } from './home-page.ts';
import { wakeNear } from './islands.ts';

const PIECES: Record<Island, () => Promise<ComponentType<any>>> = {
  picture: () => import('./home-editor.ts').then((one) => one.EditorPicture),
  layers: () => import('./home-layers.ts').then((one) => one.EditorLayers),
  values: () => import('./home-values.ts').then((one) => one.EditorValues),
  time: () => import('./home-timeline.ts').then((one) => one.EditorTime),
  scrub: () => import('./home-scrub.ts').then((one) => one.Scrub),
  curve: () => import('./home-curve.ts').then((one) => one.Curve),
  key: () => import('./home-key.ts').then((one) => one.KeyIt),
};

const hand = new Promise<void>((come) => {
  for (const sign of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'scroll']) addEventListener(sign, () => come(), { once: true, passive: true });
});

wakeNear(document.querySelectorAll<HTMLElement>('[data-island]'), (element) => `${element.dataset.island}-`, async (element) => {
  const name = element.dataset.island as Island;
  if (['layers', 'values', 'time'].includes(name)) await hand;
  const part = await PIECES[name]();
  return { part, props: name === 'picture' ? { root: { current: element.closest('.home-editor') } } : {} };
});
