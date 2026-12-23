'use client';
// The curve editor in the Timeline's lanes: what CurvesView hands it. Without it the editor is a panel of its own,
// with a scale, a head and a playhead of its own; with it, it draws by the lanes' scale and leaves those to the
// Timeline.
import { createContext, type ReactNode } from 'react';
import type { CurveTrack } from './curve-editor.ts';
import type { Frame, Seen } from './curve-layout.ts';
import type { TimelineShared } from './timeline-context.ts';

/** The docked library's width (--pu-easelibrary-dock) until it is drawn. */
export const LIBRARY_WIDE = 236;

export type CurveStage = {
  /** The Timeline round it: its lanes, its moment, its switch for snapping. */
  tl: TimelineShared;
  /** Too low for its list, its foot and its library: the line that says so stands where the list would. */
  folded: ReactNode;
  /** Whether the lanes have the room for a library docked beside them. */
  docks: boolean;
  /** Said in the graph when the value in hand has no keys. */
  empty: ReactNode | undefined;
  /** The lines of the time that are in view, as paths: the fine ones, the whole seconds. */
  lines(frame: Frame, fps: number, seen: Seen): readonly [string, string];
  /** A value where the playhead is. */
  value(track: CurveTrack): ReactNode;
};

export const CurveStageContext = createContext<CurveStage | null>(null);
