'use client';
// CurvesView: the curve editor in a Timeline, in place of its rows and in their lanes. A moment stands where the rows
// put it, one zoom and one scroll serve both, and the head, the ruler and the playhead stay. The values are listed in
// the names' column, each with what it is at the playhead; the library is docked at the start of the lanes; the
// segment's numbers stand under the graph. Where the timeline is too low for all of that, it folds and says so.
//
// The drawing, the gestures and the keys are CurveEditor's. This says which lanes it draws in, and how much room it has.
import { createElement as h, useContext, useMemo, useRef, useState, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CurveEditor, type CurveEditorProps, type CurveTrack } from './curve-editor.ts';
import { CurveStageContext, LIBRARY_WIDE, type CurveStage } from './curve-lanes.ts';
import { lanePaths } from './curve-layout.ts';
import { watchBox } from './ease-draw.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { PlaceContext, useTimeline, type TimelinePlace, type TimelineShared } from './timeline-context.ts';
import { valueWords } from './timeline-rows.ts';
import { useEaseWords } from './use-ease-words.ts';

/** What a dragged key holds to is the Timeline's to say, by its one rule and its one switch (`snapping`). */
export type CurvesViewProps = Omit<CurveEditorProps, 'length' | 'fps' | 'time' | 'clock' | 'zoom' | 'onZoom' | 'snap' | 'ref'> & {
  /** Below this height, in pixels, the list, the foot and the docked library fold. Default 196 (--pu-curvesview-fold). */
  foldBelow?: number;
  /** What the graph says when the value in hand has no keys. Default: that it has none, and how to add one. */
  empty?: ReactNode;
};

const FOLD_BELOW = 196;
/** The library is docked while it leaves the graph this much of the lanes. */
const GRAPH_LEAST = 280;
/** What a value is at the playhead: written as the moment moves, outside React. */
function ValueHere({ tl, track }: { tl: TimelineShared; track: CurveTrack }): JSX.Element {
  const text = useRef<HTMLSpanElement | null>(null);
  const at = (t: number): string => (track.keys.length ? valueWords(track, tl.model.valueAt(track, t)) : '');
  useBrowserLayoutEffect(() => {
    const write = (t: number): void => {
      if (text.current) text.current.textContent = at(t);
    };
    write(tl.bus.now());
    return tl.bus.listen(write);
  }, [track, tl.bus, tl.model]);
  return h('span', { ref: text, className: 'pu-curves__value-now' }, at(tl.bus.now()));
}

function InLanes({ tl, foldBelow, empty, ...editor }: CurvesViewProps & { tl: TimelineShared }): JSX.Element {
  const words = useEaseWords();
  const root = useRef<HTMLDivElement | null>(null);
  const [low, setLow] = useState(false);
  const [narrow, setNarrow] = useState(false);
  useBrowserLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fold = foldBelow ?? (parseFloat(el.ownerDocument.defaultView?.getComputedStyle(el).getPropertyValue('--pu-curvesview-fold') ?? '') || FOLD_BELOW);
    const unwatch = watchBox(el, (_, high) => setLow(high > 0 && high < fold));
    // The room with nothing docked, against the library's width as it is once it has been drawn.
    let wide = LIBRARY_WIDE;
    const look = (): void => {
      const library = el.querySelector<HTMLElement>('.pu-curves__library');
      if (library) wide = library.offsetWidth || wide;
      setNarrow(tl.lanes.room() + (library ? wide : 0) < wide + GRAPH_LEAST);
    };
    look();
    const deaf = tl.lanes.listen(look);
    return () => {
      unwatch();
      deaf();
    };
  }, [foldBelow, tl.lanes]);
  const stage: CurveStage = useMemo(
    () => ({
      tl,
      folded: low ? words.foldedCurves(tl.resizable) : null,
      docks: !narrow,
      empty,
      lines: lanePaths,
      value: (track) => h(ValueHere, { tl, track }),
    }),
    [tl, low, narrow, empty, words],
  );
  return h(CurveStageContext.Provider, { value: stage }, h(CurveEditor, { model: tl.model, ...editor, length: tl.length, fps: tl.fps, ref: root }));
}

function CurvesViewBase(props: CurvesViewProps): JSX.Element | null {
  const tl = useTimeline();
  const placed = useContext(PlaceContext) === 'rows';
  // Inside a part of the consumer's, the Timeline cannot tell what it holds: once mounted it asks for the rows' place.
  const [given, setGiven] = useState<HTMLElement | null>(null);
  const take = placed ? undefined : tl?.takeRows;
  useBrowserLayoutEffect(() => take?.(setGiven), [take]);
  if (!tl) return null;
  const view = h(InLanes, { ...props, tl });
  return placed ? view : given ? createPortal(view, given) : null;
}

/** The curves of a Timeline's values, in place of its rows. Inside a Timeline only; under a finger it draws nothing. */
export const CurvesView: ((props: CurvesViewProps) => JSX.Element | null) & { timelinePlace: TimelinePlace } = Object.assign(CurvesViewBase, { timelinePlace: 'rows' as const });
