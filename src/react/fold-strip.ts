'use client';
// FoldStrip: the whole length as a strip, its spans by length and the playhead on them. A press jumps, a drag scrubs,
// at the rate of the screen and outside React; under a finger it is the play strip's scrub, where a second finger
// held makes the moves ten times finer. A folded Timeline draws one where its snapping and zoom were.
import { createElement as h, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { TimeClock } from '../time/types.ts';
import { useTimelineWords } from './timeline-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { clamp, onFrame, seconds } from './timeline-math.ts';
import { useMoment, useTimeline } from './timeline-context.ts';
import { keepTyped } from './typing.ts';
import { createPointerDrag, useLatest, type DragAt } from './use-pointer-drag.ts';

/** A part of the length. Parts of one `group` (the scenes of an act) stand 2 px apart, two groups 4 px. */
export type StripSpan = { id: string; name: string; from: number; to: number; group?: string | number };

export type FoldStripProps = {
  /** Read from the Timeline inside one; required outside. */
  length?: number;
  time?: number;
  fps?: number;
  onTime?(t: number, how: 'scrub' | 'jump' | 'step' | 'key'): void;
  onTimeInput?(t: number): void;
  clock?: TimeClock;
  /** The parts of the length (scenes, sections); left out, one span. */
  spans?: readonly StripSpan[];
  /** The span that is open (ringed). */
  open?: string;
  /** A scrub that ends in another span. */
  onOpenSpan?(id: string): void;
  label?: string;
};

/** How much finer a scrub goes while a second finger is held. */
const FINE = 0.1;

export function FoldStrip(props: FoldStripProps): JSX.Element {
  const tl = useTimeline();
  const moment = useMoment();
  const words = useTimelineWords();
  const finite = (n: number | undefined, or: number): number => (n !== undefined && Number.isFinite(n) && n > 0 ? n : or);
  const length = finite(props.length, tl?.length ?? 1);
  const fps = finite(props.fps, tl?.fps ?? 30);
  const time = Number.isFinite(props.time ?? NaN) ? props.time! : tl ? moment : 0;
  const { clock } = props;
  const spans = props.spans?.length ? props.spans : [{ id: 'all', name: '', from: 0, to: length }];
  const strip = useRef<HTMLDivElement | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const latest = useLatest({ props, tl, length, fps, time, spans });

  /** Draws the moment on the strip: a share of its width, by a CSS variable, and the time beside it. */
  const draw = (t: number): void => {
    const el = strip.current;
    const { length: total } = latest.current;
    if (el) el.style.setProperty('--pu-foldstrip-at', `${(clamp(t, 0, total) / Math.max(total, 1e-6)) * 100}%`);
  };
  const live = (t: number): void => {
    const { tl: timeline, props: p } = latest.current;
    if (timeline) timeline.show(t);
    else draw(t);
    p.onTimeInput?.(t);
  };
  const tell = (t: number, how: 'scrub' | 'jump' | 'step'): void => {
    const { tl: timeline, props: p, length: total, fps: rate } = latest.current;
    const at = clamp(onFrame(t, rate), 0, total);
    if (p.onTime) p.onTime(at, how);
    else timeline?.goTo(at, how);
  };
  const spanAt = (t: number): StripSpan | undefined => latest.current.spans.find((s, i, all) => t < s.to || i === all.length - 1);

  useBrowserLayoutEffect(() => draw(time), [time, length]);
  // Inside a Timeline the moment comes on its bus; outside, from a clock of its own.
  useEffect(() => {
    if (tl) return tl.bus.listen(draw);
    return clock?.listen(draw);
  }, [tl?.bus, clock]);

  // The gesture: one engine for the strip's life, measured in shares of the strip's own width.
  const gesture = useRef<{ from: number; t: number; x: number; anchorT: number; anchorX: number; factor: number; release: (() => void) | null } | null>(null);
  const [drag] = useState(() =>
    createPointerDrag(() => ({
      units: 'share',
      axis: 'x',
      onPress(at: DragAt) {
        const { length: total, time: now } = latest.current;
        const t = clamp(at.x * total, 0, total);
        gesture.current = { from: latest.current.tl?.bus.now() ?? now, t, x: at.x, anchorT: t, anchorX: at.x, factor: 1, release: null };
      },
      onStart() {
        setScrubbing(true);
      },
      onMove(at: DragAt) {
        const g = gesture.current;
        if (!g) return;
        const { length: total } = latest.current;
        g.x = at.x;
        g.t = clamp(g.anchorT + (at.x - g.anchorX) * total * g.factor, 0, total);
        live(g.t);
      },
      onEnd(at: DragAt, moved: boolean) {
        const g = gesture.current;
        gesture.current = null;
        g?.release?.();
        setScrubbing(false);
        if (!g) return;
        if (!moved) {
          // A tap acts as it lifts: what is typed is kept first.
          keepTyped(strip.current);
          live(g.t);
          tell(g.t, 'jump');
          return;
        }
        const ended = spanAt(g.t);
        const { props: p } = latest.current;
        if (ended && p.open !== undefined && ended.id !== p.open) p.onOpenSpan?.(ended.id);
        tell(g.t, 'scrub');
      },
      onCancel() {
        const g = gesture.current;
        gesture.current = null;
        g?.release?.();
        setScrubbing(false);
        if (g) live(g.from);
      },
      onLapse() {
        gesture.current = null;
      },
      // A second finger held: the first one's moves count ten times less; lifted, the scrub carries on from where it is.
      secondPointer(at: DragAt) {
        const g = gesture.current;
        const view = strip.current?.ownerDocument.defaultView;
        if (!g || !view || g.release) return;
        g.anchorT = g.t;
        g.anchorX = g.x;
        g.factor = FINE;
        void at;
        const lifted = (): void => {
          g.release?.();
          g.anchorT = g.t;
          g.anchorX = g.x;
          g.factor = 1;
        };
        const up = (event: PointerEvent): void => {
          if (event.pointerType === 'touch' && event.isPrimary === false) lifted();
        };
        view.addEventListener('pointerup', up, true);
        view.addEventListener('pointercancel', up, true);
        g.release = () => {
          view.removeEventListener('pointerup', up, true);
          view.removeEventListener('pointercancel', up, true);
          g.release = null;
        };
      },
    })),
  );
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const down = (event: PointerEvent): void => drag.press(event, el);
    const lost = (event: PointerEvent): void => drag.lost(event);
    el.addEventListener('pointerdown', down);
    el.addEventListener('lostpointercapture', lost);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('lostpointercapture', lost);
      gesture.current?.release?.();
      drag.dispose();
    };
  }, [drag]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const now = tl?.bus.now() ?? time;
    const step = (event.shiftKey ? 10 : 1) / fps;
    const go: Record<string, () => void> = {
      ArrowLeft: () => tell(now - step, 'step'),
      ArrowRight: () => tell(now + step, 'step'),
      PageUp: () => tell(now - 1, 'step'),
      PageDown: () => tell(now + 1, 'step'),
      Home: () => tell(0, 'jump'),
      End: () => tell(length, 'jump'),
    };
    const fn = go[event.key];
    if (!fn) return;
    event.preventDefault();
    event.stopPropagation();
    fn();
  };

  const index = Math.max(0, spans.findIndex((s, i, all) => time < s.to || i === all.length - 1));
  const said = words.ofSpans(seconds(time), seconds(length), index + 1, spans.length) + (spans[index]?.name ? `, ${spans[index]!.name}` : '');
  const drawn = spans.map((s, i) => {
    // As wide as it is long, 1 px in at each side (2 px apart); 2 px in at a side where another group begins.
    const inset = (beside: StripSpan | undefined): number => (beside && beside.group !== s.group ? 2 : 1);
    const before = inset(spans[i - 1]);
    const after = inset(spans[i + 1]);
    const share = (t: number): number => (clamp(t, 0, length) / Math.max(length, 1e-6)) * 100;
    const style = { left: `calc(${share(s.from)}% + ${before}px)`, width: `calc(${share(s.to) - share(s.from)}% - ${before + after}px)` } as CSSProperties;
    return h('span', { key: s.id, className: 'pu-foldstrip__span', 'data-name': s.name || undefined, 'data-open': props.open === s.id || undefined, 'data-narrow': (s.to - s.from) / Math.max(length, 1e-6) < 0.004 || undefined, style });
  });
  // A span rested on says its name over the strip after 350 ms: one small label of the strip's own.
  const [named, setNamed] = useState<{ name: string; left: string } | null>(null);
  const nameTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(nameTimer.current), []);
  const onOver = (event: { target: EventTarget | null; pointerType?: string }): void => {
    clearTimeout(nameTimer.current);
    const span = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-name]') : null;
    if (!span || event.pointerType === 'touch' || gesture.current) return setNamed(null);
    nameTimer.current = setTimeout(() => setNamed({ name: span.dataset.name ?? '', left: `calc(${span.style.left} + ${span.style.width} / 2)` }), 350);
  };
  const onLeave = (): void => {
    clearTimeout(nameTimer.current);
    setNamed(null);
  };
  return h(
    'div',
    {
      ref: strip,
      className: 'pu-foldstrip',
      role: 'slider',
      tabIndex: 0,
      'aria-label': props.label ?? words.whereInTime,
      'aria-valuemin': 0,
      'aria-valuemax': length,
      'aria-valuenow': Math.round(time * 1000) / 1000,
      'aria-valuetext': said,
      'data-scrub': scrubbing || undefined,
      'data-pu-strip': '',
      onKeyDown,
      onPointerOver: onOver,
      onPointerLeave: onLeave,
    },
    h('span', { className: 'pu-foldstrip__track', 'aria-hidden': true }, drawn),
    h('span', { className: 'pu-foldstrip__head', 'aria-hidden': true }, h('span', { className: 'pu-foldstrip__knob' })),
    named ? h('span', { className: 'pu-foldstrip__name', 'aria-hidden': true, style: { left: named.left } as CSSProperties }, named.name) : null,
  );
}
