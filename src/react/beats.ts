'use client';
// Beats: a tempo on the timeline. The ruler draws its ticks and numbers its bars (the Timeline reads them from here),
// two dashed lines carry them faintly through every lane, whatever is dragged holds to them, and each cut given is
// marked on the ruler as on the beat or off it. The mathematics is in time/beats.ts, apart from React and the page;
// finding a tempo in a sound is the application's.
import { createElement as h, Fragment, memo, useContext, useRef, type CSSProperties, type JSX } from 'react';
import { nearestBeat, offBeat, readTempo, type Tempo } from '../time/beats.ts';
import { useMomentsWords } from './moments-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { SnapTarget } from './snap.ts';
import { PlaceContext, useTimeline, type TimelineBeats, type TimelineShared } from './timeline-context.ts';
import { beatLines, phaseOf } from './timeline-math.ts';
import { at } from './timeline-rows.ts';
import { Tooltip } from './tooltip.ts';
import { useLatest } from './use-pointer-drag.ts';

export type BeatsProps = {
  /** Beats a minute, where beat 1 falls (seconds of the film) and beats to a bar. Left out, the Timeline's `tempo`. */
  tempo?: Tempo;
  /** Where this timeline's 0 falls in the film, in seconds (a scene's start), so beats keep the film's numbers. Default 0. */
  offset?: number;
  /** The faint grid through the lanes. Default true. */
  lanes?: boolean;
  /** What is dragged, the scrubbed playhead too, holds within 6 px to the cuts and to the beats, `bars` to the first beat
   *  of each bar only: to those of them that have room to be drawn. Default true. */
  snap?: boolean | 'bars';
  /** Moments of this timeline set against the beat on the ruler: a scene's cut in and its cut out. */
  cuts?: readonly { t: number; label: string }[];
};

/** The beats in this timeline's own seconds: the film's, read from where this timeline's 0 falls in it. */
function timelineBeats({ tempo, offset = 0 }: BeatsProps, bpm: number | undefined): TimelineBeats | null {
  const read = readTempo(tempo ?? { bpm: bpm ?? NaN });
  return read && Number.isFinite(offset) ? { ...read, first: read.first - offset } : null;
}

/** The lines there is room for at a scale: each beat, or the bars alone, thinned as music counts; and how many beats lie
 *  from one of those to the next. Only what is drawn holds: a beat nobody sees would take what is dragged from a marker
 *  that everybody does. */
function linesAt(pps: number, { bpm, perBar }: TimelineBeats): { beats: boolean; bars: number } {
  const { beats, bars } = beatLines((60 / bpm) * pps, perBar);
  return { beats, bars: perBar * bars };
}

/** A moment of the length shown: what is outside it is neither drawn nor held to. */
const inside = (t: number, tl: TimelineShared): boolean => t >= 0 && t <= tl.length + 1e-6;

/** The grid under the rows, and what the beats bring to a drag. */
function Lanes({ lanes = true, snap = true, cuts }: BeatsProps): JSX.Element | null {
  const tl = useTimeline()!;
  const words = useMomentsWords();
  const { beats } = tl;
  const grid = useRef<SVGSVGElement | null>(null);
  const latest = useLatest({ tl, words, snap, cuts });
  useBrowserLayoutEffect(
    () =>
      tl.add({
        // The nearest beat is reckoned from the moment itself: no list of beats is made, however long the film.
        targets(t) {
          const { tl, snap, cuts = [] } = latest.current;
          if (!snap) return [];
          const near: SnapTarget[] = cuts.map((cut) => ({ kind: 'cut', t: cut.t }));
          if (tl.beats) {
            const { beats, bars } = linesAt(tl.pps, tl.beats);
            near.push({ kind: 'beat', t: nearestBeat(t, { bpm: tl.beats.bpm / (beats && snap !== 'bars' ? 1 : bars), first: tl.beats.first }) });
          }
          return near.filter((target) => inside(target.t, tl));
        },
        says(t) {
          const { tl, words } = latest.current;
          return tl.beats && offBeat(t, tl.beats, tl.fps) === 0 ? words.onTheBeat : null;
        },
      }),
    [tl.add],
  );
  /** What the grid is drawn with at a scale. */
  const drawn = (pps: number, of: TimelineBeats): { thin: boolean; bars: number; phase: number } => {
    const { beats, bars } = linesAt(pps, of);
    return { thin: !beats, bars, phase: phaseOf(of.first, (60 / of.bpm) * bars) };
  };
  // A pinch draws the lanes at each step without React: which lines there is room for is told the same way.
  useBrowserLayoutEffect(
    () =>
      tl.bus.listenScale((pps) => {
        const el = grid.current;
        const { beats } = latest.current.tl;
        if (!el || !beats) return;
        const { thin, bars, phase } = drawn(pps, beats);
        el.toggleAttribute('data-thin', thin);
        el.style.setProperty('--pu-beats-bars', String(bars));
        el.style.setProperty('--pu-beats-phase', String(phase));
      }),
    [tl.bus],
  );
  if (!lanes || !beats) return null;
  const { thin, bars, phase } = drawn(tl.pps, beats);
  return h(
    'svg',
    { ref: grid, className: 'pu-beats__grid', 'aria-hidden': true, 'data-thin': thin ? '' : undefined, style: { '--pu-beats-bars': bars, '--pu-beats-phase': phase } as CSSProperties },
    h('line', { className: 'pu-beats__line', x2: '100%' }),
    h('line', { className: 'pu-beats__bar', x2: '100%' }),
  );
}

/** The cuts on the ruler, each on the beat or off it: by its colour, by its dot (filled or hollow), and in words. */
function Cuts({ cuts = [] }: BeatsProps): JSX.Element | null {
  const tl = useTimeline()!;
  const words = useMomentsWords();
  const { beats } = tl;
  if (!beats) return null;
  return h(
    Fragment,
    null,
    cuts.map((cut, i) => {
      if (!inside(cut.t, tl)) return null;
      const off = offBeat(cut.t, beats, tl.fps);
      const label = words.cutAt(cut.label, off === 0 ? words.onTheBeat : words.offTheBeat(off));
      // A press on it is the ruler's own: it scrubs from there.
      return h(
        Tooltip,
        { key: i, label, kind: 'label', children: h('span', { className: 'pu-beats__cut', role: 'img', 'aria-label': label, 'data-pu-ruler': '', 'data-on': off === 0 ? '' : undefined, style: { left: at(cut.t) } as CSSProperties }) },
      );
    }),
  );
}

// Drawn again for what each is given and for what the Timeline has for it, not with the Timeline.
const LanesOf = /* @__PURE__ */ memo(Lanes);
const CutsOf = /* @__PURE__ */ memo(Cuts);

/** Inside a Timeline only. */
export const Beats: (props: BeatsProps) => JSX.Element | null = Object.assign(
  function Beats(props: BeatsProps): JSX.Element | null {
    const place = useContext(PlaceContext);
    if (!useTimeline()) return null;
    return place === 'under' ? h(LanesOf, props) : place === 'ruler' ? h(CutsOf, props) : null;
  },
  { timelinePlace: 'moments' as const, timelineBeats },
);
