'use client';
// PlainLights: Lights' own small renderer. Soft elliptical lights summed into one field and read through a colour
// sequence, or as paint, drawn into a 2D canvas at a low resolution (160 cells across its longer side by default) that
// the browser smooths as it scales it up. No engine, no shader, no noise: the same value draws the same pixels on
// every device. It draws after mount (the server's markup holds the empty canvas), at most once a frame, outside
// React: inside Lights' picture it follows the control's drag without a render.
import { createElement as h, useContext, useEffect, useRef, type JSX, type Ref } from 'react';
import { drawLights, type LightsValue } from '../lights/field.ts';
import { sameValue } from './lights-edit.ts';
import { LiveLightsContext } from './lights-live.ts';
import { useMessages } from './messages-provider.ts';
import { drawnWords } from './picture-messages.ts';
import { joinRefs } from './parts.ts';
import { useLatest } from './use-pointer-drag.ts';


export type PlainLightsProps = {
  value: LightsValue;
  /** Cells across the longer side. Default 160. */
  cells?: number;
  /** The frame's width over its height. Default the box's. */
  ratio?: number;
  /** Fewer cells while a gesture goes on. */
  rough?: boolean;
  /** Its accessible name. Default what it draws: "Combined gradient of 3 lights, through a sequence". */
  label?: string;
  ref?: Ref<HTMLCanvasElement>;
};

export function PlainLights(props: PlainLightsProps): JSX.Element {
  const drawn = useMessages().picture?.drawn ?? drawnWords;
  const live = useContext(LiveLightsContext);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const latest = useLatest({ props, live });
  const frame = useRef(0);

  // One draw a frame at most, of whatever is newest when the frame comes. The full picture after a rough one waits
  // a frame more, so it never shares a frame with the commit that ended the gesture.
  const wasRough = useRef(false);
  const lastDrawn = useRef<{ value: LightsValue; box: string } | null>(null);
  const schedule = useRef(() => {});
  schedule.current = () => {
    const el = canvas.current;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win || frame.current) return;
    const draw = (): void => {
      frame.current = 0;
      const c = canvas.current;
      if (!c) return;
      const { props: p, live: l } = latest.current;
      const now = l?.read();
      const rough = Boolean(p.rough || now?.rough);
      if (!rough && wasRough.current) {
        wasRough.current = false;
        frame.current = win.requestAnimationFrame(draw);
        return;
      }
      wasRough.current = rough;
      const cells = Math.max(2, (p.cells ?? 160) * (rough ? 0.5 : 1));
      const value = now?.value ?? p.value;
      // The same picture as the last one drawn (an echo of the value just drawn, a copy of it): nothing to draw.
      const box = `${cells} ${p.ratio ?? ''} ${c.clientWidth}x${c.clientHeight}`;
      const last = lastDrawn.current;
      if (last && last.box === box && sameValue(last.value, value)) return;
      lastDrawn.current = { value, box };
      drawLights(c, value, p.ratio === undefined ? { cells } : { cells, ratio: p.ratio });
    };
    frame.current = win.requestAnimationFrame(draw);
  };

  useEffect(() => {
    schedule.current();
  }, [props.value, props.cells, props.ratio, props.rough]);

  useEffect(() => (live ? live.subscribe(() => schedule.current()) : undefined), [live]);

  // Drawn again when its box changes size: a box's ratio is the frame's when none is given.
  useEffect(() => {
    const el = canvas.current;
    const Observer = el?.ownerDocument.defaultView?.ResizeObserver;
    if (!el || !Observer) return;
    let seen = '';
    const watch = new Observer(() => {
      const size = `${el.clientWidth}x${el.clientHeight}`;
      if (size === seen) return;
      seen = size;
      schedule.current();
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Unmounted: no frame left waiting, and the canvas gives its pixels back.
  // (The element is taken at mount: by the time this runs at unmount, React has let go of the ref.)
  useEffect(() => {
    const el = canvas.current;
    return () => {
      if (frame.current) el?.ownerDocument.defaultView?.cancelAnimationFrame(frame.current);
      frame.current = 0;
      if (el) {
        el.width = 0;
        el.height = 0;
      }
      lastDrawn.current = null;
    };
  }, []);

  return h('canvas', {
    ref: joinRefs<HTMLCanvasElement | null>(canvas, props.ref),
    className: 'pu-plain-lights',
    role: 'img',
    'aria-label': props.label ?? drawn(Array.isArray(props.value.lights) ? props.value.lights.filter((l) => l && l.on !== false).length : 0, props.value.reading === 'paint' ? 'paint' : 'sequence'),
    width: 0,
    height: 0,
  });
}
