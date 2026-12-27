'use client';
// The Ruler (time written along the top of the lanes, at the piece's own rate) and the Playhead (the moment: a line
// through the lanes with its flag on the ruler, and the peek line under the pointer). Both are drawn inside a
// Timeline only. The playhead is placed by a CSS variable the Timeline writes on the line and on the flag, so it moves
// at the rate of the screen without React; the flag's text is written the same way.
import { createElement as h, Fragment, memo, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { beatLines, nominal, phaseOf, rulerLabel, rulerSteps, seconds, timecode } from './timeline-math.ts';
import { Figures, writeFigures } from './figures.ts';
import { joinRefs } from './parts.ts';
import { at } from './timeline-rows.ts';
import { PlaceContext, useMoment, useTimeline } from './timeline-context.ts';
import type { TimelineWords } from './timeline-messages.ts';

export type RulerProps = {
  /** Beats from the Timeline's tempo, or from a Beats in it. Default true when there is one. */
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

/** The room a bar's number needs before its tick, in pixels: nearer the lanes' start it stands after it. */
const MEASURE_ROOM = 36;

/** Outside a Timeline there is nothing to hear. */
const alone = () => () => undefined;

/** The moment as the flag and the slider say it. */
export function momentWords(t: number, fps: number, format: 'seconds' | 'timecode'): string {
  return format === 'timecode' ? timecode(t, fps) : seconds(t);
}

/** The steps of the numbers and the ticks. (Timecode is too wide to stand any nearer for a short piece.) */
const stepsOf = (pps: number, fps: number, length: number, format: 'seconds' | 'timecode') => rulerSteps(pps, fps, format === 'seconds' ? length : undefined);

/** The seconds, the frames and the bars (every `bar` seconds from `first`; 0: none), each at its moment: drawn again as the
 *  scale changes, not as the playhead goes to another moment. */
const Numbers = /* @__PURE__ */ memo(function Numbers(props: { pps: number; fps: number; length: number; format: 'seconds' | 'timecode'; words: TimelineWords; bar: number; first: number; music: boolean }): JSX.Element {
  const { pps, fps, length, format, words, bar, first, music } = props;
  const steps = stepsOf(pps, fps, length, format);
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
  const measures = [];
  if (bar > 0) {
    // Bars keep the music's numbers: those before its first are not counted.
    for (let n = Math.max(0, Math.ceil(-first / bar - 1e-9)); first + n * bar <= length + 1e-6; n += 1) {
      const t = first + n * bar;
      // Before its tick, clear of the second's number after its own; the first in the lanes has no room there.
      const before = music && t * pps >= MEASURE_ROOM;
      measures.push(h('span', { key: n, className: 'pu-timeline__measure', 'data-before': before || undefined, style: { left: at(t) } as CSSProperties }, words.beatBar(n + 1)));
    }
  }
  return h('span', { className: 'pu-timeline__counts', 'aria-hidden': true }, labels, measures);
});

/** Timeline.Ruler: seconds and frames along the top of the lanes; a press scrubs (the Timeline's). */
export function Ruler(props: RulerProps): JSX.Element | null {
  const tl = useTimeline();
  const time = useMoment();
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
  // What stands at the moment is in its value, as it is now: the parts that say it are drawn after the ruler.
  const here = useSyncExternalStore(tl?.listenResaid ?? alone, () => tl?.says(time).join(', ') ?? '', () => '');
  // Nobody has measured the lanes of a server's page: how near they are drawn is not known there.
  const live = useSyncExternalStore(alone, () => true, () => false);
  if (!tl) return null;
  const format = props.format ?? tl.rulerFormat;
  const { fps, length, words } = tl;
  const pps = livePps ?? tl.pps;
  const minorPx = (stepsOf(pps, fps, length, format).minor * pps) / fps;
  // The beats: a Beats part's, with its first beat, its bars and its measures, else the tempo's own from 0.
  const set = tl.beats;
  const beatsOn = (props.beats ?? true) && (set !== null || (tl.tempo !== undefined && tl.tempo > 0));
  const beat = beatsOn ? (60 / (set?.bpm ?? tl.tempo!)) * pps : 0;
  const bar = beat * (set?.perBar ?? 4);
  const measured = beatsOn && bar >= 72 ? ((set?.perBar ?? 4) * 60) / (set?.bpm ?? tl.tempo!) : 0;
  /** So far along the lanes, and `more`: in pixels, and on a server's page as the stylesheet scales the lanes. */
  const along = (px: number, more = 0): string => (live ? `${px + more}px` : `calc(var(--pu-timeline-pps) * ${px / pps} + ${more}px)`);
  /** The ticks of each kind: a colour, a tick every `px`, how tall, and where the first of them is. */
  const ticks: [colour: string, px: number, tall: number, from?: number][] = [['--pu-ink-off', minorPx, 4]];
  if (set && beatsOn) {
    const lines = beatLines(beat, set.perBar);
    if (lines.beats) ticks.push(['--pu-beats-tick', beat, 5, phaseOf(set.first * pps, beat)]);
    ticks.push(['--pu-beats-tick-bar', bar * lines.bars, 9, phaseOf(set.first * pps, bar * lines.bars)]);
  } else if (beatsOn && beat >= 4) ticks.push(['--pu-timeline-beat', beat, 6], ['--pu-timeline-beat', bar, 10]);
  const said = words.atFrame(seconds(time), Math.round(time * fps));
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
      'aria-valuenow': Math.round(time * 1000) / 1000,
      'aria-valuetext': here ? `${said}, ${here}` : said,
      'aria-orientation': 'horizontal',
      'data-pu-ruler': '',
      'data-format': format,
      'data-beats': beatsOn || undefined,
      onKeyDown,
    },
    // Each kind is a dashed line along the foot of the lanes, its dashes a pixel long, the first kind over the rest. (Of a repeating
    // gradient as long as they are Safari leaves strokes out, and a tile of one it makes whole pixels wide, which strays from the numbers.)
    h(
      'svg',
      { className: 'pu-timeline__ticks', 'aria-hidden': true, style: { width: `calc(var(--pu-timeline-pps) * ${length} + 1px)` } },
      ticks
        .map(([colour, px, tall, from], i) =>
          h('line', { key: i, x2: '100%', y1: '100%', y2: '100%', style: { stroke: `var(${colour})`, strokeWidth: `${tall * 2}px`, strokeDasharray: `1px ${along(px, -1)}`, strokeDashoffset: from ? along(-from) : undefined } }),
        )
        .reverse(),
    ),
    h(Numbers, { pps, fps, length, format, words, bar: measured, first: set?.first ?? 0, music: set !== null }),
    h('span', { className: 'pu-timeline__length-mark', 'aria-hidden': true, style: { left: at(length) } as CSSProperties }),
  );
}

/** Timeline.Playhead: the moment's line and flag, and the peek line. */
export function Playhead(props: PlayheadProps): JSX.Element | null {
  const tl = useTimeline();
  const place = useContext(PlaceContext);
  const flagText = useRef<HTMLSpanElement | null>(null);
  const flagRef = useMemo(() => joinRefs<HTMLSpanElement | null>(flagText, tl?.playheadAt), [tl?.playheadAt]);
  const flag = props.flag ?? true;
  const peek = props.peek ?? true;
  useEffect(() => {
    if (!tl || place !== 'ruler' || !flag) return;
    const write = (t: number): void => writeFigures(flagText.current, momentWords(t, tl.fps, tl.rulerFormat), t === tl.timeAtRest());
    write(tl.bus.now());
    return tl.bus.listen(write);
  }, [tl?.bus, tl?.fps, tl?.rulerFormat, tl?.timeAtRest, place, flag]);
  if (!tl || !place) return null;
  if (place === 'ruler')
    return h(
      Fragment,
      null,
      peek ? h('span', { ref: tl.peekAt, className: 'pu-timeline__pointer-time', 'data-pu-peek-text': '', 'aria-hidden': true }) : null,
      flag ? h(Figures, { className: 'pu-timeline__flag', 'data-pu-flag': '', 'data-pu-ruler': '', ref: flagRef, 'aria-hidden': true, text: momentWords(tl.bus.now(), tl.fps, tl.rulerFormat) }) : null,
    );
  return h(
    Fragment,
    null,
    peek ? h('span', { ref: tl.peekAt, className: 'pu-timeline__peek', 'aria-hidden': true }) : null,
    h('span', { ref: tl.playheadAt, className: 'pu-timeline__playhead', 'aria-hidden': true }),
  );
}
