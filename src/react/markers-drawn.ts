'use client';
// What Markers draws, and nothing it does: a flag on the ruler with its name against its line, the band and the grips of
// the span that loops, and, over all the lanes, each marker's line and the shade outside the span. Every place is a
// moment, in seconds, for CSS to draw at any zoom; what is in hand is written to the same elements by the same names, so
// React and a drag never draw a thing two ways.
//
// The one on the ruler is the owner (markers.ts). The lines and the shades stand elsewhere in the Timeline's page and
// hear from it, once a render of its own, what it draws and what is chosen.
import { createElement as h, Fragment, memo, useId, useMemo, useSyncExternalStore, type CSSProperties, type JSX } from 'react';
import { areaIn, markersIn, type Marker, type Tab, type WorkArea } from './markers-model.ts';
import type { MomentsMessages } from './moments-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { useTimeline, type TimeBus } from './timeline-context.ts';
import { seconds } from './timeline-math.ts';
import { at } from './timeline-rows.ts';

/** What on the ruler can be taken hold of: a marker's flag, the end of a long one, the span's two ends, the span whole. */
export type Piece = 'flag' | 'end' | 'from' | 'to' | 'area';
/** One of them; `id` is its marker's, null for the span's. */
export type Spot = { piece: Piece; id: string | null };

/** The piece an element is, or is in. */
export function spotOf(el: Element | null | undefined): Spot | null {
  const piece = el?.closest('[data-pu-moment]')?.getAttribute('data-pu-moment') as Piece | null | undefined;
  return piece ? { piece, id: el!.closest('[data-pu-marker]')?.getAttribute('data-pu-marker') ?? null } : null;
}

// ------------------------------------------------------------------------------------- where each thing is drawn

type Box = Readonly<Record<string, string>>;

/** A marker's place, in the ruler and in the lanes: its moment, and how long it is, for CSS to draw at any zoom. */
export const flagBox = (marker: { t: number; long?: number }): Box => ({ left: at(marker.t), '--pu-markers-long': String(marker.long ?? 0) });

/** The span's place on the ruler, and those of the two shades over the lanes outside it. */
export const LOOP = {
  span: (area: WorkArea): Box => ({ left: at(area.from), width: `calc(var(--pu-timeline-pps) * ${area.to - area.from})` }),
  before: (area: WorkArea): Box => ({ width: at(area.from) }),
  after: (area: WorkArea): Box => ({ left: at(area.to) }),
};
export type LoopPart = keyof typeof LOOP;

const styleOf = (box: Box, more: Record<string, number> = {}): CSSProperties => ({ ...box, ...more }) as CSSProperties;
export const place = (el: HTMLElement, box: Box): void => {
  for (const [name, value] of Object.entries(box)) el.style.setProperty(name, value);
};
/** How a flag's tab stands: React draws it once a render, and a pinch or a drag writes the same to its element. */
export const placeTab = (el: HTMLElement, tab: Tab): void => {
  place(el, { '--pu-markers-room': String(tab.room), '--pu-markers-step': String(tab.step) });
  el.toggleAttribute('data-nub', tab.nub);
  el.toggleAttribute('data-before', tab.before);
};

// ----------------------------------------------------------------------------------- what the owner tells the lanes

/** What the owner draws: the lanes follow it (a commit still held, what is chosen), and until it has spoken they draw
 *  what they were given themselves. `again` draws what is in hand once more, over what the lanes have just drawn. */
type Told = { markers: readonly Marker[]; area: WorkArea | null; chosen: string | null; again(): void };
type Stage = { now(): Told | null; hear(draw: () => void): () => void; tell(told: Told): void };

const stages = new WeakMap<TimeBus, Stage>();

/** One for each Timeline, by its bus, which lives as long as it does. */
export function stageOf(bus: TimeBus): Stage {
  const known = stages.get(bus);
  if (known) return known;
  let told: Told | null = null;
  const hears = new Set<() => void>();
  const stage: Stage = {
    now: () => told,
    hear(draw) {
      hears.add(draw);
      return () => void hears.delete(draw);
    },
    tell(next) {
      if (told?.markers === next.markers && told.area === next.area && told.chosen === next.chosen) return;
      told = next;
      for (const draw of [...hears]) draw();
    },
  };
  stages.set(bus, stage);
  return stage;
}
const nothing = (): null => null;
/** What the owner has told, in a place of the lanes; they draw after it has drawn, so what is in hand is drawn again. */
function useTold(): Told | null {
  const stage = stageOf(useTimeline()!.bus);
  const told = useSyncExternalStore(stage.hear, stage.now, nothing);
  useBrowserLayoutEffect(() => told?.again());
  return told;
}

/** Each marker's line, through every lane, under the keys and the bars. */
export function Lines(props: { markers: readonly Marker[] }): JSX.Element {
  const { length } = useTimeline()!;
  const told = useTold();
  const markers = told?.markers ?? props.markers;
  const shown = useMemo(() => markersIn(markers, length), [markers, length]);
  return h(
    Fragment,
    null,
    shown.map((m) => h('span', { key: m.id, className: 'pu-markers__lane', 'data-pu-marker': m.id, 'data-pu-kind-hue': m.hue, 'data-chosen': told?.chosen === m.id ? '' : undefined, style: styleOf(flagBox(m)) })),
  );
}

/** The lanes outside the span that loops, shaded. */
export function Shades(props: { workArea?: WorkArea | null }): JSX.Element | null {
  const { length } = useTimeline()!;
  const told = useTold();
  const area = areaIn(told ? told.area : props.workArea, length);
  if (!area) return null;
  return h(
    Fragment,
    null,
    (['before', 'after'] as const).map((side) => h('span', { key: side, className: 'pu-workarea__shade', 'data-pu-loop': side, style: styleOf(LOOP[side](area)) })),
  );
}

// --------------------------------------------------------------------------------------------- a flag, and the span

type FlagProps = Tab & {
  id: string;
  t: number;
  long: number;
  name: string;
  hue: string | undefined;
  chosen: boolean;
  held: boolean;
  editable: boolean;
  /** It holds the flags' one tab stop. */
  stop: boolean;
  /** The most its end may be brought to. */
  most: number;
  words: MomentsMessages;
  said(seconds: string, frame: number): string;
  fps: number;
};

/** One marker on the ruler: its line, the tab with its name against it, and, of a long one, its band and the grip at
 *  its end. Drawn again only when something of its own changes. */
export const Flag = memo(function Flag(p: FlagProps): JSX.Element {
  const id = useId();
  const { words, editable } = p;
  const time = seconds(p.t);
  const long = p.long > 0 ? seconds(p.long) : null;
  return h(
    'span',
    {
      className: 'pu-markers__flag',
      'data-pu-marker': p.id,
      'data-pu-kind-hue': p.hue,
      'data-hue': p.hue,
      'data-long': long === null ? undefined : '',
      'data-chosen': p.chosen ? '' : undefined,
      'data-held': p.held ? '' : undefined,
      'data-nub': p.nub ? '' : undefined,
      'data-before': p.before ? '' : undefined,
      style: styleOf(flagBox(p), { '--pu-markers-room': p.room, '--pu-markers-step': p.step }),
    },
    h('span', { className: 'pu-markers__span', 'aria-hidden': true }),
    h('span', { className: 'pu-markers__line', 'aria-hidden': true }),
    h(
      'button',
      {
        type: 'button',
        className: 'pu-markers__tab',
        id: `${id}-tab`,
        tabIndex: p.stop ? 0 : -1,
        'data-pu-moment': 'flag',
        // Which of them a press means is worked out (markers.ts): the nearest, as far as the scope asks of a target.
        'data-reach': '',
        // Where it cannot be changed, its menu is the ruler's.
        'data-pu-ruler': editable ? undefined : '',
        'data-pu-tip': [p.name, words.tipAt(time), ...(long === null ? [] : [words.tipLong(long)])].join('\n'),
        'aria-label': words.markerAt(p.name, time),
        'aria-describedby': `${id}-about`,
        'aria-haspopup': editable ? 'dialog' : undefined,
        'aria-current': p.chosen || undefined,
      },
      h('span', { className: 'pu-markers__name' }, p.name),
    ),
    long !== null && editable
      ? h('span', {
          className: 'pu-markers__end',
          role: 'slider',
          tabIndex: p.stop ? 0 : -1,
          'data-pu-moment': 'end',
          'data-reach': '',
          'aria-label': words.markerEnd(p.name),
          'aria-valuemin': p.t,
          'aria-valuemax': p.most,
          'aria-valuenow': p.t + p.long,
          'aria-valuetext': words.markerLong(long),
        })
      : null,
    h('span', { id: `${id}-about`, hidden: true }, [p.said(time, Math.round(p.t * p.fps)), ...(long === null ? [] : [words.markerLong(long)])].join(', ')),
  );
});

/** The span that loops: a band with a straight foot between two grips. The foot takes the whole span; a press on the
 *  rest of the band is the ruler's, so the playhead is scrubbed inside the loop as outside it. */
export const Loop = memo(function Loop(p: { from: number; to: number; chosen: boolean; editable: boolean; words: MomentsMessages; said(seconds: string, frame: number): string; fps: number; length: number }): JSX.Element {
  const { words, editable, length } = p;
  const span = words.loops(seconds(p.from), seconds(p.to));
  const slider = (piece: 'from' | 'to' | 'area', label: string, now: number, text: string) =>
    editable && {
      role: 'slider',
      tabIndex: 0,
      'data-pu-moment': piece,
      'data-pu-ruler': '',
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': length,
      'aria-valuenow': now,
      'aria-valuetext': text,
    };
  const grip = (piece: 'from' | 'to', label: string) => {
    const time = seconds(p[piece]);
    return h('span', {
      className: 'pu-workarea__grip',
      'data-end': piece,
      ...slider(piece, label, p[piece], p.said(time, Math.round(p[piece] * p.fps))),
      ...(editable && { 'data-reach': '', 'data-pu-tip': `${label}\n${words.tipAt(time)}` }),
    });
  };
  return h(
    'span',
    {
      className: 'pu-workarea',
      'data-pu-loop': 'span',
      'data-chosen': p.chosen ? '' : undefined,
      role: editable ? 'group' : 'img',
      'aria-label': editable ? words.loopRange : span,
      style: styleOf(LOOP.span(p)),
    },
    grip('from', words.loopFrom),
    grip('to', words.loopTo),
    h('span', { className: 'pu-workarea__foot', ...slider('area', words.moveLoop, p.from, span), ...(editable && { 'data-reach': '' }) }),
  );
});
