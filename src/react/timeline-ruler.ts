'use client';
// The Ruler (time written along the top of the lanes, at the piece's own rate) and the Playhead (the moment: a line
// through the lanes with its flag on the ruler, and the peek line under the pointer). Both are drawn inside a
// Timeline only. The playhead is placed by a CSS variable the Timeline writes on its root, so it moves at the rate of
// the screen without React; the flag's text is written the same way.
import { createElement as h, Fragment, useContext, useEffect, useRef, useState, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { INSET, nominal, rulerLabel, rulerSteps, seconds, timecode } from './timeline-math.ts';
import { at } from './timeline-rows.ts';
import { PlaceContext, useTimeline } from './timeline-context.ts';

export type RulerProps = {
  /** Beats from the Timeline's tempo. Default true when a tempo is given. */
  beats?: boolean;
  /** Seconds and frames (default) or timecode, mm:ss:ff. */
  format?: 'seconds' | 'timecode';
  onFormat?(format: 'seconds' | 'timecode'): void;
};

export type PlayheadProps = {
  /** The flag with its time on the ruler. Default true. */
  flag?: boolean;
  /** The peek line where the pointer rests. Default true (never under touch). */
  peek?: boolean;
};

/** The moment as the flag and the slider say it. */
export function momentWords(t: number, fps: number, format: 'seconds' | 'timecode'): string {
  return format === 'timecode' ? timecode(t, fps) : seconds(t);
}

/** Timeline.Ruler: seconds and frames along the top of the lanes; a press scrubs (the Timeline's). */
export function Ruler(props: RulerProps): JSX.Element | null {
  const tl = useTimeline();
  const [livePps, setLivePps] = useState<number | null>(null);
  // While a pinch goes on, the ruler alone is drawn again, at most once a frame; the rows follow by CSS.
  useEffect(() => {
    if (!tl) return;
    let frame = 0;
    let want = 0;
    const view = tl.root()?.ownerDocument.defaultView;
    const stop = tl.bus.listenScale((pps) => {
      want = pps;
      if (frame || !view) return;
      frame = view.requestAnimationFrame(() => {
        frame = 0;
        setLivePps(want);
      });
    });
    return () => {
      stop();
      if (frame && view) view.cancelAnimationFrame(frame);
    };
  }, [tl?.bus]);
  useEffect(() => setLivePps(null), [tl?.pps]);
  if (!tl) return null;
  const format = props.format ?? tl.rulerFormat;
  const { fps, length, words } = tl;
  const pps = livePps ?? tl.pps;
  const steps = rulerSteps(pps, fps);
  const frame = pps / fps;
  const total = Math.round(length * fps);
  const rate = nominal(fps);
  const labels = [];
  for (let f = 0; f <= total; f += steps.major) {
    // Frames between whole and half seconds are quieter; the last number stands before its mark, inside the lanes.
    const quiet = f % rate !== 0 && (f * 2) % rate !== 0;
    const last = f + steps.major > total && f > 0;
    labels.push(
      h('span', { key: f, className: 'pu-timeline__count', 'data-frames': quiet || undefined, 'data-last': last || undefined, style: { left: at(f / fps) } as CSSProperties }, rulerLabel(f, fps, format, { s: words.secondsShort, f: words.framesShort })),
    );
  }
  const minorPx = steps.minor * frame;
  const beatsOn = (props.beats ?? true) && tl.tempo !== undefined && tl.tempo > 0;
  const beat = beatsOn ? (60 / tl.tempo!) * pps : 0;
  const bars = [];
  if (beatsOn && beat * 4 >= 72) {
    for (let n = 0; n * 4 * (60 / tl.tempo!) <= length; n += 1)
      bars.push(h('span', { key: n, className: 'pu-timeline__measure', style: { left: at(n * 4 * (60 / tl.tempo!)) } as CSSProperties }, words.beatBar(n + 1)));
  }
  const style: CSSProperties = {
    backgroundImage: [
      `repeating-linear-gradient(to right, var(--pu-ink-off) 0 1px, transparent 1px ${minorPx}px)`,
      ...(beatsOn && beat >= 4 ? [`repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${beat}px)`, `repeating-linear-gradient(to right, var(--pu-timeline-beat) 0 1px, transparent 1px ${beat * 4}px)`] : []),
    ].join(', '),
    backgroundSize: [`calc(var(--pu-timeline-pps) * ${length} + 1px) 4px`, ...(beatsOn && beat >= 4 ? [`calc(var(--pu-timeline-pps) * ${length} + 1px) 6px`, `calc(var(--pu-timeline-pps) * ${length} + 1px) 10px`] : [])].join(', '),
    backgroundPosition: `${INSET}px 100%`,
    backgroundRepeat: 'no-repeat',
  };
  const said = words.atFrame(seconds(tl.time), Math.round(tl.time * fps));
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const step = event.shiftKey ? 10 / fps : 1 / fps;
    const now = tl.bus.now();
    const go: Record<string, () => void> = {
      ArrowLeft: () => tl.goTo(now - step, 'step'),
      ArrowRight: () => tl.goTo(now + step, 'step'),
      PageUp: () => tl.goTo(now - 1, 'step'),
      PageDown: () => tl.goTo(now + 1, 'step'),
      Home: () => tl.goTo(0, 'jump'),
      End: () => tl.goTo(length, 'jump'),
    };
    const fn = go[event.key];
    if (!fn || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    fn();
  };
  return h(
    'div',
    {
      className: 'pu-timeline__ruler',
      role: 'slider',
      tabIndex: 0,
      'aria-label': words.timeAtPlayhead,
      'aria-valuemin': 0,
      'aria-valuemax': length,
      'aria-valuenow': Math.round(tl.time * 1000) / 1000,
      'aria-valuetext': said,
      'aria-orientation': 'horizontal',
      'data-pu-ruler': '',
      'data-format': format,
      'data-beats': beatsOn || undefined,
      onKeyDown,
      style,
    },
    h('span', { className: 'pu-timeline__counts', 'aria-hidden': true }, labels, bars),
    h('span', { className: 'pu-timeline__length-mark', 'aria-hidden': true, style: { left: at(length) } as CSSProperties }),
  );
}

/** Timeline.Playhead: the moment's line and flag, and the peek line. */
export function Playhead(props: PlayheadProps): JSX.Element | null {
  const tl = useTimeline();
  const place = useContext(PlaceContext);
  const flagText = useRef<HTMLSpanElement | null>(null);
  const flag = props.flag ?? true;
  const peek = props.peek ?? true;
  useEffect(() => {
    if (!tl || place !== 'ruler' || !flag) return;
    const write = (t: number): void => {
      if (flagText.current) flagText.current.textContent = momentWords(t, tl.fps, tl.rulerFormat);
    };
    write(tl.bus.now());
    return tl.bus.listen(write);
  }, [tl?.bus, tl?.fps, tl?.rulerFormat, place, flag]);
  if (!tl || !place) return null;
  if (place === 'ruler')
    return h(
      Fragment,
      null,
      peek ? h('span', { className: 'pu-timeline__pointer-time', 'data-pu-peek-text': '', 'aria-hidden': true }) : null,
      flag ? h('span', { className: 'pu-timeline__flag', 'data-pu-flag': '', 'data-pu-ruler': '', ref: flagText, 'aria-hidden': true }, momentWords(tl.time, tl.fps, tl.rulerFormat)) : null,
    );
  return h(
    Fragment,
    null,
    peek ? h('span', { className: 'pu-timeline__peek', 'aria-hidden': true }) : null,
    h('span', { className: 'pu-timeline__playhead', 'aria-hidden': true }),
  );
}
