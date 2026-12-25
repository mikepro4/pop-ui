// The picture of the first page's small editor: a sky, and over it three layers that the page draws itself, with CSS and SVG.
// Every length is in the frame's own units (1,280 by 720).
import { createElement as h, type CSSProperties, type ReactElement } from 'react';
import { FRAME, valueOf, type Doc, type Layer } from './home-store.ts';

type Ridge = readonly [base: number, rise: number, at: number, fine: number];
/** How far down a ridge stands at a share of its width: two slow waves, one inside the other, on a picture 400 high. */
const heightAt = ([base, rise, at, fine]: Ridge, x: number): number => base - rise * (0.62 * Math.sin(at + x * 5.1) + 0.3 * Math.sin(at * 2.3 + x * 11.7) + fine * Math.sin(at * 3.1 + x * 29));

/** A ridge from one side to the other, drawn as a smooth line. */
function drawRidge(ridge: Ridge): string {
  const points = Array.from({ length: 33 }, (_, i) => [(i / 32) * 1000, heightAt(ridge, i / 32)] as const);
  const n = (v: number): string => v.toFixed(1);
  const line = points.map(([x, y], i) => {
    const before = points[i - 1];
    if (!before) return `M0 ${n(y)}`;
    const half = (before[0] + x) / 2;
    return `C${n(half)} ${n(before[1])} ${n(half)} ${n(y)} ${n(x)} ${n(y)}`;
  });
  return `${line.join('')}V400H0Z`;
}
const FAR: Ridge = [120, 74, 0.5, 0.04];
const RIDGES = ([FAR, [196, 62, 2.6, 0.06], [290, 58, 4.4, 0.05]] as const).map(drawRidge);
/** Whether a point of the hills' box, in shares of it, is on the hills or in the sky over them. */
export const onHills = (x: number, y: number): boolean => y * 400 >= heightAt(FAR, x);
const TINTS = [['#b5688a', '#8a4a78'], ['#6d3f74', '#4a2c62'], ['#2c1d48', '#140e29']] as const;

/** `id` keeps the gradients of two pictures on one page apart. */
const Hills = ({ id }: { id: string }): ReactElement =>
  h('svg', { viewBox: '0 0 1000 400', preserveAspectRatio: 'none', width: '100%', height: '100%', style: { display: 'block' }, 'aria-hidden': true },
    h('defs', null, TINTS.map(([top, foot], i) => h('linearGradient', { key: i, id: `${id}-ridge-${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, h('stop', { offset: 0, stopColor: top }), h('stop', { offset: 0.8, stopColor: foot })))),
    RIDGES.map((d, i) => h('path', { key: i, d, fill: `url(#${id}-ridge-${i})` })));

const looks = (layer: Layer): CSSProperties => (layer.kind === 'text' ? { fontSize: Math.min(layer.h * 0.94, layer.w * 0.215) } : {});

/** The layers as they stand at `time`, the last of them on top. */
export function Picture({ doc, time, id }: { doc: Doc; time: number; id: string }): ReactElement {
  return h('div', { className: 'home-picture', style: { width: FRAME.width, height: FRAME.height } },
    doc.layers.toReversed().map((layer) =>
      layer.hidden || time < layer.from - 1e-6 || time > layer.to + 1e-6 ? null
        : h('div', { key: layer.id, className: `home-picture__${layer.kind}`, style: { left: layer.x, top: valueOf(layer.y, time), width: layer.w, height: layer.h, opacity: valueOf(layer.opacity, time) / 100, ...looks(layer) } },
            layer.kind === 'text' ? layer.name : layer.kind === 'image' ? h(Hills, { id }) : null)));
}
