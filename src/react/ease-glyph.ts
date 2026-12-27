'use client';
// EaseGlyph: the small picture of any easing, drawn from the model at every 1.5 px of its own width, between two
// dashed lines at its start and end values, with room for what goes past. Its size comes from its place (the tokens
// --pu-easeglyph-w and -h), measured as laid out, and the path is laid out in those pixels, so the stroke never
// thickens when it is drawn larger. With `run`, a dot runs along it by the Web Animations API, never by React; under
// reduced motion it stays still.
import { createElement as h, useLayoutEffect, useMemo, useRef, useState, type JSX, type Ref } from 'react';
import { kindOf } from '../time/ease.ts';
import type { Ease, TimeModel } from '../time/types.ts';
import { glyphLayout, lessMotion, readerOf, runFrames, watchBox, type GlyphLayout } from './ease-draw.ts';
import { usePageTheme } from './page-theme.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';

export type EaseGlyphProps = {
  ease: Ease;
  /** The dot runs along the curve (while the pointer rests on what holds it). */
  run?: boolean;
  /** Given: role img with this name. Left out: aria-hidden (what holds it names it). */
  label?: string;
  model?: TimeModel;
  ref?: Ref<HTMLSpanElement>;
};

/** The size a glyph is drawn at before it has been measured (a server's render): the default tokens. */
const FIRST = { w: 36, h: 22 } as const;
const DOT = 5;
const RUN_MS = 1100;

type Painter = (ease: Ease | null) => void;
/** Each glyph's painter, by its root: a part that holds one draws a drag into it without a render. */
const painters = new WeakMap<Element, Painter>();

/**
 * Draws `ease` into the glyph whose root is `root` now, outside React (a drag's every frame); null draws what its
 * props say again. The next render draws from the props as well.
 */
export function paintGlyph(root: Element | null | undefined, ease: Ease | null): void {
  if (root) painters.get(root)?.(ease);
}

export function EaseGlyph(props: EaseGlyphProps): JSX.Element {
  const { ease, run = false, label, model } = props;
  const root = useRef<HTMLSpanElement | null>(null);
  const path = useRef<SVGPathElement | null>(null);
  const zero = useRef<SVGLineElement | null>(null);
  const one = useRef<SVGLineElement | null>(null);
  const dot = useRef<HTMLSpanElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>(FIRST);
  usePageTheme();
  const read = useMemo(() => readerOf(model), [model]);
  const drawn = useMemo(() => glyphLayout(read, ease, box.w, box.h), [read, ease, box.w, box.h]);
  // What the elements show now: the props' drawing, or a drag's.
  const shown = useRef<GlyphLayout>(drawn);

  const write = (layout: GlyphLayout): void => {
    shown.current = layout;
    path.current?.setAttribute('d', layout.d);
    for (const [line, y] of [[zero.current, layout.zero], [one.current, layout.one]] as const) {
      line?.setAttribute('y1', String(y));
      line?.setAttribute('y2', String(y));
    }
  };

  // Measured as laid out, and again whenever its place changes its size.
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    return watchBox(el, (w, hh) => {
      if (w > 0 && hh > 0) setBox((now) => (now.w === w && now.h === hh ? now : { w, h: hh }));
    });
  }, []);

  // After every render the elements show the props (a drag drawn into them is put right).
  useBrowserLayoutEffect(() => {
    if (shown.current !== drawn || path.current?.getAttribute('d') !== drawn.d) write(drawn);
  });

  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const painter: Painter = (next) => write(next === null ? drawn : glyphLayout(read, next, box.w, box.h));
    painters.set(el, painter);
    return () => {
      if (painters.get(el) === painter) painters.delete(el);
    };
  }, [drawn, read, box.w, box.h]);

  // The dot: one animation while run holds, none under reduced motion.
  useLayoutEffect(() => {
    const el = dot.current;
    if (!run || !el || typeof el.animate !== 'function' || lessMotion(el)) return;
    const animation = el.animate(runFrames(drawn.points, DOT / 2), { duration: RUN_MS, iterations: Infinity, easing: 'linear' });
    // A cancelled animation's finished promise is rejected: nobody waits for it.
    animation.finished?.catch(() => undefined);
    return () => animation.cancel();
  }, [run, drawn]);

  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return h(
    'span',
    {
      ref: joinRefs(root, props.ref),
      className: 'pu-easeglyph',
      'data-kind': kindOf(ease),
      'data-run': run ? '' : undefined,
      ...named,
    },
    h(
      'svg',
      { className: 'pu-easeglyph__svg', viewBox: `0 0 ${box.w} ${box.h}`, 'aria-hidden': true, focusable: 'false' },
      h('line', { ref: zero, className: 'pu-easeglyph__end', x1: 0, x2: box.w, y1: drawn.zero, y2: drawn.zero }),
      h('line', { ref: one, className: 'pu-easeglyph__end', x1: 0, x2: box.w, y1: drawn.one, y2: drawn.one }),
      h('path', { ref: path, className: 'pu-easeglyph__curve', d: drawn.d }),
    ),
    run ? h('span', { ref: dot, className: 'pu-easeglyph__dot', 'aria-hidden': true }) : null,
  );
}
