// An easing written as CSS writes one, to copy into a stylesheet.

import { bezierOf, curveFor, kindOf, stepsOf } from './ease.ts';
import { cutsOf, stretchesOf } from './points.ts';
import { springOf } from './spring.ts';
import type { Ease } from './types.ts';

const MOST = 64;
const WITHIN = 0.002;
/** How finely a curve is read to place the points of linear(). */
const READS = 2000;

const num = (n: number): string => String(Math.round(n * 10000) / 10000 + 0);
const pct = (p: number): string => `${Math.round(p * 100000) / 1000 + 0}%`;

type Point = { p: number; v: number };

/**
 * The fewest points, read left to right, whose straight lines stay within `within` of f on [from, to]: each line is
 * made as long as it can be while every read between its ends stays close (found by halving).
 */
function fit(f: (p: number) => number, from: number, to: number, within: number): Point[] {
  const n = Math.max(2, Math.ceil((to - from) * READS));
  const at = (i: number): number => (i === n ? to : from + ((to - from) * i) / n);
  const reads = Array.from({ length: n + 1 }, (_, i) => ({ p: at(i), v: f(at(i)) }));
  // Rounded as it will be written, so the check reads what CSS will read.
  const rounded = (i: number): Point => ({ p: Number(pct(reads[i]!.p).slice(0, -1)) / 100, v: Number(num(reads[i]!.v)) });
  const close = (i: number, j: number): boolean => {
    const a = rounded(i);
    const b = rounded(j);
    for (let k = i + 1; k < j; k++) {
      const r = reads[k]!;
      const line = b.p === a.p ? b.v : a.v + ((b.v - a.v) * (r.p - a.p)) / (b.p - a.p);
      if (Math.abs(line - r.v) > within) return false;
    }
    return Math.abs(a.v - reads[i]!.v) <= within && Math.abs(b.v - reads[j]!.v) <= within;
  };
  const out: Point[] = [rounded(0)];
  let i = 0;
  while (i < n) {
    let lo = i + 1;
    let hi = n;
    // The farthest j that still fits; a line to the next read always does.
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (close(i, mid)) lo = mid;
      else hi = mid - 1;
    }
    out.push(rounded(lo));
    i = lo;
  }
  return out;
}

/** linear(…) for a curve read over `seconds`, with the fewest points (at most 64) that stay within 0.002 of it. */
function linearOf(ease: Ease, seconds: number | undefined): string {
  const curve = curveFor(ease);
  const f = (p: number): number => curve(p, seconds);
  const stretches = typeof ease === 'string' ? stretchesOf(ease) : null;
  // A cut is two points at one place: each side is fitted alone. Where 0.002 would need more than 64 points (a curve
  // far wilder than any preset), the closeness is loosened until 64 are enough.
  const edges = [0, ...(stretches ? cutsOf(stretches) : []), 1];
  let within = WITHIN * 0.8;
  let points: Point[] = [];
  for (let attempt = 0; attempt < 40; attempt++) {
    points = [];
    for (let e = 0; e < edges.length - 1; e++) {
      const from = edges[e]!;
      const to = edges[e + 1]!;
      // At a cut the curve already reads the side after it, so a side's last point is read a hair before its end.
      const last = e === edges.length - 2;
      const side = (p: number): number => (p >= to && !last ? f(to - 1e-9) : f(p));
      points.push(...fit(side, from, to, within));
    }
    if (points.length <= MOST) break;
    within *= 1.25;
  }
  const out = points.map((pt, i) => (i === 0 || i === points.length - 1 ? num(pt.v) : `${num(pt.v)} ${pct(pt.p)}`));
  return `linear(${out.join(', ')})`;
}

/**
 * Copy as CSS: a word or cubic-bezier as CSS writes it (in, out and in-out as ease-in, ease-out and ease-in-out; hold
 * as steps(1, end)), steps(n) as steps(n, end), and a spring or a curve through points as linear() with the fewest
 * points that stay within 0.002 of it, read over `seconds` (a spring's own duration when not given). The point count
 * is capped at 64; a curve that would need more (a spring near the top bounce of 0.9, at any duration, or a curve
 * with dozens of hops) is fitted more loosely until 64 suffice, and may then be off by more than 0.002: up to about
 * 0.008 on springs of bounce 0.9, and more on a curve with dozens of hops, which 64 straight lines cannot follow.
 * `smooth` and anything that cannot be followed are linear.
 */
export function toCSS(ease: Ease, seconds?: number): string {
  const kind = kindOf(ease);
  if (kind === 'linear' || kind === 'smooth') return 'linear';
  if (kind === 'hold') return 'steps(1, end)';
  if (kind === 'steps') return `steps(${stepsOf(ease)}, end)`;
  if (ease === 'in') return 'ease-in';
  if (ease === 'out') return 'ease-out';
  if (ease === 'in-out') return 'ease-in-out';
  if (kind === 'curve') {
    const b = bezierOf(ease)!;
    return `cubic-bezier(${b.map(num).join(', ')})`;
  }
  const spring = springOf(ease);
  return linearOf(ease, seconds ?? spring?.duration);
}
