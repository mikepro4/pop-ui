// Reads the drawing of an SVG (a whole file or the inside of one) into shapes the raster can lay down: paths,
// rectangles, circles, ellipses, lines, polylines and polygons; fills and lines with their widths; transforms and the
// attributes a group passes down. What is not drawn directly (defs, masks, clip paths, gradients, symbols, text) is
// left out. It reads icon sets as they ship; it is not a renderer.

import type { Point } from './path.ts';
import { shapesOf, type Shape } from './raster.ts';

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
}

function readTransform(text: string): Matrix {
  let m: Matrix = IDENTITY;
  for (const [, fn, args] of text.matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const a = (args ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
    let n: Matrix = IDENTITY;
    if (fn === 'matrix' && a.length === 6) n = a as Matrix;
    else if (fn === 'translate') n = [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0];
    else if (fn === 'scale') n = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0];
    else if (fn === 'rotate') {
      const r = ((a[0] ?? 0) * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      const [cx = 0, cy = 0] = a.slice(1);
      n = multiply(multiply([1, 0, 0, 1, cx, cy], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else if (fn === 'skewX') n = [1, 0, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === 'skewY') n = [1, Math.tan(((a[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    m = multiply(m, n);
  }
  return m;
}

const SKIP = new Set(['defs', 'mask', 'clipPath', 'linearGradient', 'radialGradient', 'pattern', 'symbol', 'title', 'desc', 'style', 'metadata', 'text', 'filter', 'marker', 'foreignObject']);
const DRAWN = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);

type Paint = { fill: string; stroke: string; width: number; evenOdd: boolean; m: Matrix; hidden: boolean };

function attributes(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, k, , v1, v2] of text.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[k ?? ''] = v1 ?? v2 ?? '';
  // An inline style wins over the attributes it names.
  for (const part of (out.style ?? '').split(';')) {
    const [k, v] = part.split(':').map((s) => s.trim());
    if (k && v) out[k] = v;
  }
  return out;
}

const num = (v: string | undefined, fallback = 0) => {
  const n = Number.parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};

function pathOf(tag: string, a: Record<string, string>): string | null {
  switch (tag) {
    case 'path':
      return a.d ?? null;
    case 'rect': {
      const x = num(a.x);
      const y = num(a.y);
      const w = num(a.width);
      const h = num(a.height);
      if (w <= 0 || h <= 0) return null;
      let rx = num(a.rx, NaN);
      let ry = num(a.ry, NaN);
      if (Number.isNaN(rx)) rx = Number.isNaN(ry) ? 0 : ry;
      if (Number.isNaN(ry)) ry = rx;
      rx = Math.min(rx, w / 2);
      ry = Math.min(ry, h / 2);
      if (!rx || !ry) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`;
    }
    case 'circle':
    case 'ellipse': {
      const cx = num(a.cx);
      const cy = num(a.cy);
      const rx = tag === 'circle' ? num(a.r) : num(a.rx);
      const ry = tag === 'circle' ? num(a.r) : num(a.ry);
      if (rx <= 0 || ry <= 0) return null;
      return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
    }
    case 'line':
      return `M${num(a.x1)} ${num(a.y1)}L${num(a.x2)} ${num(a.y2)}`;
    case 'polyline':
    case 'polygon': {
      const n = (a.points ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (n.length < 4) return null;
      let d = `M${n[0]} ${n[1]}`;
      for (let i = 2; i + 1 < n.length; i += 2) d += `L${n[i]} ${n[i + 1]}`;
      return tag === 'polygon' ? `${d}Z` : d;
    }
  }
  return null;
}

const none = (v: string) => v === 'none' || v === 'transparent';

/** The shapes of an SVG's drawing, in the coordinates of its viewBox. */
export function readSvg(markup: string): Shape[] {
  const out: Shape[] = [];
  const stack: Paint[] = [{ fill: 'black', stroke: 'none', width: 1, evenOdd: false, m: IDENTITY, hidden: false }];
  let skipping = 0;
  for (const [, close, tag = '', attrText = '', self] of markup.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
    if (close) {
      if (skipping) skipping--;
      else if (stack.length > 1 && !DRAWN.has(tag)) stack.pop();
      continue;
    }
    if (skipping || SKIP.has(tag)) {
      if (!self) skipping++;
      continue;
    }
    const a = attributes(attrText);
    const up = stack[stack.length - 1] as Paint;
    const paint: Paint = {
      fill: a.fill ?? up.fill,
      stroke: a.stroke ?? up.stroke,
      width: a['stroke-width'] !== undefined ? num(a['stroke-width'], 1) : up.width,
      evenOdd: a['fill-rule'] !== undefined ? a['fill-rule'] === 'evenodd' : up.evenOdd,
      m: a.transform ? multiply(up.m, readTransform(a.transform)) : up.m,
      hidden: up.hidden || a.display === 'none' || a.visibility === 'hidden' || a.opacity === '0',
    };
    if (DRAWN.has(tag)) {
      if (paint.hidden) continue;
      const d = pathOf(tag, a);
      if (!d) continue;
      const scale = Math.sqrt(Math.abs(paint.m[0] * paint.m[3] - paint.m[1] * paint.m[2]));
      const fill = !none(paint.fill) && a['fill-opacity'] !== '0';
      const line = !none(paint.stroke) && paint.width > 0 && a['stroke-opacity'] !== '0' ? paint.width * scale : 0;
      let shapes: Shape[];
      try {
        shapes = shapesOf(d, { fill, evenOdd: paint.evenOdd, line });
      } catch {
        continue;
      }
      const [ma, mb, mc, md, me, mf] = paint.m;
      const t = (p: Point): Point => ({ x: ma * p.x + mc * p.y + me, y: mb * p.x + md * p.y + mf });
      for (const s of shapes)
        out.push(s.kind === 'fill' ? { ...s, rings: s.rings.map((r) => r.map(t)) } : { ...s, runs: s.runs.map((r) => ({ points: r.points.map(t), closed: r.closed })) });
      // A drawn element written with an opening and a closing tag pushes nothing.
      continue;
    }
    if (!self) stack.push(paint);
  }
  return out;
}
