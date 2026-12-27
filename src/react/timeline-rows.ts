'use client';
// The parts a timeline's rows are drawn with: a key (its shape from how its value arrives), a track's lane (its keys
// and a faint line of how the value runs), a bar (a span of time in its kind's hue, with two ends), and the row
// itself with its name cell. They draw only: every press, drag and key is the Timeline's, which listens once on its
// lanes and reads what was hit from these elements' data attributes.
import { createElement as h, Fragment, memo, useContext, useEffect, useId, useMemo, useRef, type CSSProperties, type JSX, type ReactNode } from 'react';
import { kindOf } from '../time/ease.ts';
import { keysNear } from '../time/track.ts';
import type { EaseKind, Key } from '../time/types.ts';
import { sameData } from './commit-hold.ts';
import { cutName } from './cut-name.ts';
import { Figures, writeFigures } from './figures.ts';
import { timeGlyph } from './time-glyphs.ts';
import { Keyframe } from './keyframe.ts';
import type { MenuEntry } from './menu.ts';
import { namedRow, type TimelineWords } from './timeline-messages.ts';
import { renderPart, type RenderProp } from './parts.ts';
import { keepSame, sameFields, sameIcon } from './same.ts';
import type { Gathered, TimelineGroup } from './timeline-groups.ts';
import { canFollow, inFigures, runsOf, seconds, shapeOf, sortedKeys, valuePath, type KeyShape } from './timeline-math.ts';
import { LaneContext, type BarRow, type GroupRow, type TimelineLane, type TimelinePicks, type TimelineRow, type TrackRow } from './timeline-context.ts';
import type { Keyed } from './value.ts';

export type TrackProps = { row: TrackRow };
export type BarProps = { row: BarRow };
export type KeyProps = {
  row: string;
  k: Key;
  selected?: boolean;
  render?: RenderProp<{ selected: boolean; kind: EaseKind; shape: KeyShape }>;
};

/** Where a moment stands in a lane, in CSS: it follows the zoom without React. */
export const at = (t: number): string => `calc(var(--pu-timeline-inset) + var(--pu-timeline-pps) * ${t + 0})`;

/** A value as its row writes it: its own format, or the number and its unit. */
export function valueWords(row: Pick<TrackRow, 'unit' | 'format'> | undefined, v: number, locale?: string): string {
  if (!Number.isFinite(v)) return '–';
  if (row?.format) return `${row.format(v)}`;
  const n = inFigures(v, 0, 2, locale);
  return row?.unit ? `${n}${row.unit}` : n;
}

/** A key's accessible name: its row, its moment, its value and how it arrives. */
export function keyName(row: TrackRow | undefined, k: Key, words: TimelineWords, locale?: string): string {
  const kind = kindOf(k.ease);
  return words.keyAt(row ? namedRow(row, words) : '', seconds(k.t, locale), valueWords(row, k.v, locale), words.kinds[kind]);
}

const hueOf = (row: { hue?: TrackRow['hue'] }): string => (row.hue === undefined ? 'group' : String(row.hue));

/** Timeline.Key: one key, drawn in its shape. */
export function KeyPart(props: KeyProps): JSX.Element {
  const tl = useContext(LaneContext);
  const { row, k, render } = props;
  const selected = props.selected ?? tl?.chosen.has(k.id) ?? false;
  const kind = kindOf(k.ease);
  const shape = shapeOf(kind);
  const cannot = !canFollow(k.ease);
  const track = tl?.rowOf(row);
  const name = tl ? keyName(track?.kind === 'track' ? track : undefined, k, tl.words) : k.id;
  const attributes = {
    className: 'pu-timeline__key',
    role: 'gridcell',
    tabIndex: tl?.focusId === `key:${k.id}` ? 0 : -1,
    'aria-roledescription': tl?.words.keyframe ?? 'keyframe',
    'aria-selected': selected,
    'aria-label': cannot && tl ? `${name}. ${tl.words.cannotFollow}` : name,
    'aria-keyshortcuts': 'Enter',
    'data-pu-key': k.id,
    'data-row': row,
    'data-t': k.t,
    'data-shape': shape,
    'data-kind': kind,
    'data-chosen': selected || undefined,
    'data-cannot': cannot || undefined,
    'data-held': tl?.held === k.id || undefined,
    style: { left: at(k.t) } as CSSProperties,
  };
  const mark = h('span', { className: 'pu-timeline__mark', 'aria-hidden': true });
  const tag = tl?.held === k.id ? h('span', { className: 'pu-timeline__tag', 'data-pu-tag': '', 'aria-hidden': true }, `${seconds(k.t)} ${tl.words.secondsShort}`) : null;
  if (render) return renderPart(render, 'div', { ...attributes, children: [h(Fragment, { key: 'm' }, mark), tag] }, { selected, kind, shape });
  return h('div', attributes, mark, tag);
}

/** Keys too close to tell apart at this zoom: one target from the first to the last, which chooses them all. */
function RunPart(props: { row: TrackRow; keys: readonly Key[]; tl: TimelineLane & TimelinePicks }): JSX.Element {
  const { row, keys, tl } = props;
  const first = keys[0]!;
  const last = keys[keys.length - 1]!;
  const selected = keys.every((k) => tl.chosen.has(k.id));
  const some = !selected && keys.some((k) => tl.chosen.has(k.id));
  const ids = keys.map((k) => k.id).join(' ');
  return h('div', {
    className: 'pu-timeline__run',
    role: 'gridcell',
    tabIndex: keys.some((k) => tl.focusId === `key:${k.id}`) ? 0 : -1,
    'aria-roledescription': tl.words.keyframe,
    'aria-selected': selected,
    'aria-label': tl.words.runOf(namedRow(row, tl.words), keys.length, seconds(first.t), seconds(last.t)),
    'data-pu-run': ids,
    'data-pu-key': first.id,
    'data-row': row.id,
    'data-t': first.t,
    'data-chosen': selected || undefined,
    'data-some': some || undefined,
    'data-count': keys.length,
    style: { left: at(first.t), width: `calc(var(--pu-timeline-pps) * ${last.t - first.t})` } as CSSProperties,
  });
}

/** Timeline.Track: a track's lane, its keys and the faint line of its value. */
export function TrackPart(props: TrackProps): JSX.Element {
  const tl = useContext(LaneContext);
  const { row } = props;
  const sorted = useMemo(() => sortedKeys(row.keys), [row.keys]);
  const pps = tl?.pps ?? 100;
  const length = tl?.length ?? 1;
  const look = tl?.look ?? 'bars';
  const path = useMemo(() => (tl && look !== 'dope' ? valuePath(row, length, pps, tl.model) : ''), [row, length, pps, look, tl?.model]);
  const runs = useMemo(() => runsOf(sorted, pps), [sorted, pps]);
  const line = path
    ? h(
        'svg',
        { className: 'pu-timeline__line', viewBox: `0 -0.15 ${Math.max(length, 1e-6)} 1.3`, preserveAspectRatio: 'none', 'aria-hidden': true, focusable: 'false' },
        h('path', { d: path }),
      )
    : null;
  const marks = tl
    ? runs.map((run) =>
        run.length === 1 || run.some((k) => tl.held === k.id || tl.apart.has(k.id))
          ? run.map((k) => h(KeyPart, { key: k.id, row: row.id, k }))
          : h(RunPart, { key: `run:${run[0]!.id}`, row, keys: run, tl }),
      )
    : null;
  return h(Fragment, null, line, marks);
}

/** Timeline.Bar: a span of time in its kind's hue, with two ends that trim it. */
export function BarPart(props: BarProps): JSX.Element {
  const tl = useContext(LaneContext);
  const { row } = props;
  const about = useId();
  const chosen = tl?.chosen.has(row.id) ?? false;
  const words = tl ? tl.words.span(seconds(row.from), seconds(row.to)) : '';
  const still = row.locked || !tl?.barsEditable;
  const name = tl ? namedRow(row, tl.words) : row.name;
  return h(
    'div',
    {
      className: 'pu-timeline__bar',
      role: 'gridcell',
      tabIndex: tl?.focusId === `bar:${row.id}` ? 0 : -1,
      'aria-roledescription': tl?.words.bar ?? 'bar',
      'aria-selected': chosen,
      'aria-label': name,
      'aria-describedby': about,
      'data-pu-bar': row.id,
      'data-row': row.id,
      'data-chosen': chosen || undefined,
      'data-locked': row.locked || undefined,
      'data-hidden': row.hidden || undefined,
      'data-still': still || undefined,
      'data-kind-hue': hueOf(row),
      'data-pu-kind-hue': hueOf(row),
      'data-held': tl?.held === `bar:${row.id}` || undefined,
      style: { left: at(row.from), width: `max(4px, calc(var(--pu-timeline-pps) * ${Math.max(0, row.to - row.from)}))` } as CSSProperties,
    },
    h('span', { className: 'pu-timeline__label' }, name),
    h('span', { id: about, hidden: true }, words),
    still ? null : h('span', { className: 'pu-timeline__grab', 'data-edge': 'start', 'aria-hidden': true }),
    still ? null : h('span', { className: 'pu-timeline__grab', 'data-edge': 'end', 'aria-hidden': true }),
    tl?.held === `bar:${row.id}` ? h('span', { className: 'pu-timeline__tag', 'data-pu-tag': '', 'aria-hidden': true }, '') : null,
  );
}

/** A group's bar: the span of what it holds, neutral, taking no drag. */
function GroupBar(props: { from: number; to: number }): JSX.Element {
  return h('div', {
    className: 'pu-timeline__group',
    'aria-hidden': true,
    style: { left: at(props.from), width: `max(4px, calc(var(--pu-timeline-pps) * ${Math.max(0, props.to - props.from)}))` } as CSSProperties,
  });
}

/** A group's row by moment: one bar from the first of its layers to the last, taken as one. Its keys, while it is folded,
 *  are drawn in it, so they go where it goes. */
function GatheredBar(props: { gathered: Gathered; open: boolean; tl: TimelineLane & TimelinePicks }): JSX.Element {
  const { gathered, open, tl } = props;
  const { group, from, to, count, bars, spanning, times, moving } = gathered;
  const about = useId();
  const chosen = bars.length > 0 && bars.every((bar) => tl.chosen.has(bar.id));
  const still = !tl.groupsEditable || !(moving.bars.length || moving.tracks.some((track) => track.keys.length));
  const held = tl.held === `group:${group.id}`;
  const name = namedRow(group, tl.words);
  return h(
    'div',
    {
      className: 'pu-timeline__bar',
      role: 'gridcell',
      tabIndex: tl.focusId === `group:${group.id}` ? 0 : -1,
      'aria-roledescription': tl.words.bar,
      'aria-selected': chosen,
      'aria-label': name,
      'aria-describedby': about,
      'data-pu-group': group.id,
      'data-row': group.id,
      'data-chosen': chosen || undefined,
      'data-still': still || undefined,
      'data-kind-hue': 'group',
      'data-pu-kind-hue': 'group',
      'data-held': held || undefined,
      style: { left: at(from), width: `max(4px, calc(var(--pu-timeline-pps) * ${Math.max(0, to - from)}))` } as CSSProperties,
    },
    h('span', { className: 'pu-timeline__label' }, name),
    h('span', { id: about, hidden: true }, `${tl.words.layersIn(count)}, ${tl.words.span(seconds(from), seconds(to))}`),
    // Folded, a tick where each of its layers comes, at its head; its keys at its foot.
    open || !bars.length
      ? null
      : h(
          'span',
          { className: 'pu-timeline__members', 'aria-hidden': true },
          [...new Set(spanning.map((bar) => bar.from))].map((t) => h('span', { key: t, className: 'pu-timeline__member', style: { left: `calc(var(--pu-timeline-pps) * ${t - from})` } as CSSProperties })),
        ),
    open || !times.length
      ? null
      : h(
          'span',
          { className: 'pu-timeline__summary', 'aria-hidden': true },
          times.map((t) => h('span', { key: t, className: 'pu-timeline__dot', style: { left: `calc(var(--pu-timeline-pps) * ${t - from})` } as CSSProperties })),
        ),
    held ? h('span', { className: 'pu-timeline__tag', 'data-pu-tag': '', 'aria-hidden': true }, '') : null,
  );
}

/** A folded row's keys, a mark for each moment that has any, small at its foot and not pressable: a folded row still says where its keys are. To a reader the row's name says how many. */
function Summary(props: { times: readonly number[] }): JSX.Element | null {
  if (!props.times.length) return null;
  return h(
    'div',
    { className: 'pu-timeline__summary', 'aria-hidden': true },
    props.times.map((t) => h('span', { key: t, className: 'pu-timeline__dot', style: { left: at(t) } as CSSProperties })),
  );
}

/** What a row holds beneath it while it is folded: the moments its tracks have keys at, each once, and its bars' spans. */
export type Below = { times: readonly number[]; from: number; to: number };

/** Whether a track has a key at a moment, elsewhere or nowhere: what its diamond says. */
export function keyedAt(row: TimelineRow, t: number): Keyed | undefined {
  if (row.kind !== 'track') return undefined;
  return keysNear(row, t).here ? 'here' : row.keys.length ? 'some' : 'none';
}

/** The name cell: the twist, the icon in its well, the name, and for a track its value at the playhead and its diamond.
 *  `marks`: how many keys are drawn small in its lane while it is folded. */
function NameCell(props: { row: TimelineRow; tl: TimelineLane & TimelinePicks; keyed: Keyed | undefined; open: boolean; hasBelow: boolean; count: number | undefined; marks: number; titleId: string }): JSX.Element {
  const { row, tl, keyed, open, hasBelow, count, marks, titleId } = props;
  const marksId = useId();
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const track = row.kind === 'track' ? row : null;
  const name = namedRow(row, tl.words);
  // The value at the playhead, written as the moment moves, outside React.
  useEffect(() => {
    if (!track) return;
    const write = (t: number): void => writeFigures(valueRef.current, valueWords(track, tl.model.valueAt(track, t)), t === tl.timeAtRest());
    write(tl.bus.now());
    return tl.bus.listen(write);
  }, [track, tl.bus, tl.model, tl.timeAtRest]);
  const twist =
    row.kind !== 'track' && (hasBelow || row.kind === 'group')
      ? h(
          'span',
          {
            className: 'pu-timeline__twist',
            'data-pu-twist': row.id,
            'data-open': open || undefined,
            role: 'button',
            tabIndex: -1,
            'aria-expanded': open,
            'aria-label': `${open ? tl.words.close : tl.words.open}: ${name}`,
          },
          timeGlyph('twist'),
        )
      : h('span', { className: 'pu-timeline__twist', 'data-empty': '', 'aria-hidden': true });
  const icon = row.kind !== 'track' && row.icon ? h('span', { className: 'pu-timeline__icon', 'data-pu-kind-hue': row.kind === 'bar' ? hueOf(row) : 'group', 'aria-hidden': true }, row.icon) : null;
  // Which keys lie before and after is asked as the menu is drawn, and as a line is pressed: no row is drawn again for a
  // step that only takes the playhead past one of its keys.
  const toKey = (found: { key: Key } | null): void => void (found && tl.goTo(found.key.t, 'key'));
  const diamondMenu: MenuEntry[] | undefined = track
    ? [
        { id: 'key', label: keyed === 'here' ? tl.messages.deleteKeyframe : tl.messages.addKeyframe, keys: 'K', disabled: !tl.editable, onSelect: () => tl.toggleKeyHere(track.id) },
        { type: 'separator' },
        {
          id: 'before',
          label: tl.words.previousKey,
          keys: ',',
          get disabled() {
            return tl.keyBefore(track.id) ? false : tl.words.noKeyBefore;
          },
          onSelect: () => toKey(tl.keyBefore(track.id)),
        },
        {
          id: 'after',
          label: tl.words.nextKey,
          keys: '.',
          get disabled() {
            return tl.keyAfter(track.id) ? false : tl.words.noKeyAfter;
          },
          onSelect: () => toKey(tl.keyAfter(track.id)),
        },
        ...(keyed === 'here'
          ? [
              {
                id: 'easing',
                label: `${tl.words.easing}…`,
                onSelect: () => {
                  const { here } = keysNear(track, tl.timeAtRest());
                  if (here) tl.openPopover(track.id, [here.id]);
                },
              },
            ]
          : []),
      ]
    : undefined;
  return h(
    'div',
    {
      className: 'pu-timeline__name',
      role: 'rowheader',
      // Named by its name alone: the twist and the diamond inside it carry names of their own.
      'aria-labelledby': titleId,
      'aria-describedby': marks ? marksId : undefined,
      tabIndex: tl.focusId === `name:${row.id}` ? 0 : -1,
      'data-pu-name': row.id,
      'data-keyed': keyed,
      style: { paddingInlineStart: `calc(var(--pu-timeline-indent) * ${row.depth ?? 0} + 4px)` } as CSSProperties,
    },
    twist,
    icon,
    // (Named outright: a reader may say a word parted in two halves as two. Beside a count there is no room for two halves under a finger.)
    h('span', { className: 'pu-timeline__title', id: titleId, 'aria-label': count === undefined ? name : `${name}, ${tl.words.layersIn(count)}`, dir: 'auto', 'data-kind': row.kind }, count === undefined ? cutName(row.name) : h('span', { className: 'pu-cut__head' }, row.name)),
    row.ordinal === undefined ? null : h('span', { className: 'pu-timeline__ordinal', 'aria-hidden': true }, tl.words.ordinal(row.ordinal)),
    track ? h(Figures, { className: 'pu-timeline__value', ref: valueRef, 'aria-hidden': true }) : null,
    count === undefined ? null : h('span', { className: 'pu-timeline__many', 'aria-hidden': true }, count),
    marks ? h('span', { id: marksId, hidden: true }, tl.words.keyframes(marks)) : null,
    row.kind === 'bar' && row.actions ? h('span', { className: 'pu-timeline__actions' }, row.actions) : null,
    track
      ? h(
          'span',
          { className: 'pu-timeline__diamond' },
          h(Keyframe, { state: keyed ?? 'none', label: name, disabled: !tl.editable, onToggle: () => tl.toggleKeyHere(track.id), ...(diamondMenu ? { menu: diamondMenu } : {}) }),
        )
      : null,
  );
}

type RowProps = {
  row: TimelineRow;
  index: number;
  /** Where it stands and how tall it is, as the stylesheet writes it. */
  top: string;
  height: string;
  begins: boolean;
  open: boolean;
  below: Below | null;
  /** The kind hue its lane is tinted in (a track takes its bar's). */
  hue: string | undefined;
  /** Of a group, by moment: what it holds. */
  gathered: Gathered | undefined;
  custom: ReactNode | null;
  /** What it is drawn from with every other row; what is picked in it; and, of a track, what its diamond says. */
  lane: TimelineLane;
  picks: TimelinePicks;
  keyed: Keyed | undefined;
};

const NOTHING: ReadonlySet<string> = new Set();

/** Each row's own part of what is picked: one object for a row while neither the picks nor the rows change. A bar is chosen
 *  by its row's id, and a group with the last of its layers' bars. */
export function picksOf(all: TimelinePicks, rowOfKey: (key: string) => string | undefined): (row: TimelineRow, gathered: Gathered | undefined) => TimelinePicks {
  const byRow = (ids: ReadonlySet<string>): Map<string, Set<string>> => {
    const rows = new Map<string, Set<string>>();
    for (const id of ids) {
      const row = rowOfKey(id) ?? id;
      rows.set(row, (rows.get(row) ?? new Set()).add(id));
    }
    return rows;
  };
  const [chosen, apart] = [byRow(all.chosen), byRow(all.apart)];
  const { held, focusId } = all;
  const heldKey = held === null ? undefined : rowOfKey(held);
  const stopKey = focusId?.startsWith('key:') ? rowOfKey(focusId.slice(4)) : undefined;
  /** An item is a row's when it is a key of it, or its bar, its group or its name. */
  const own = (item: string | null, keyRow: string | undefined, row: string): string | null => (keyRow === row || ['bar', 'group', 'name'].some((kind) => item === `${kind}:${row}`) ? item : null);
  const made = new Map<string, TimelinePicks>();
  return (row, gathered) => {
    const was = made.get(row.id);
    if (was) return was;
    const picks: TimelinePicks = {
      chosen: gathered ? new Set(gathered.bars.map((bar) => bar.id).filter((id) => all.chosen.has(id))) : (chosen.get(row.id) ?? NOTHING),
      held: own(held, heldKey, row.id),
      apart: apart.get(row.id) ?? NOTHING,
      focusId: own(focusId, stopKey, row.id),
    };
    made.set(row.id, picks);
    return picks;
  };
}

const sameRow = (a: TimelineRow, b: TimelineRow): boolean => sameFields(a, b, { keys: sameData, icon: sameIcon });
const sameRows = (a: readonly TimelineRow[], b: readonly TimelineRow[]): boolean => a.length === b.length && a.every((row, i) => sameRow(row, b[i]!));
const sameGroup = (a: TimelineGroup, b: TimelineGroup): boolean => sameFields(a, b, { ids: sameData, icon: sameIcon });
const sameMoving = (a: Gathered['moving'], b: Gathered['moving']): boolean => sameRows(a.bars, b.bars) && sameRows(a.tracks, b.tracks);
const sameGathered = (a: Gathered | undefined, b: Gathered | undefined): boolean =>
  a === b || (a !== undefined && b !== undefined && sameFields(a, b, { group: sameGroup, times: sameData, bars: sameRows, spanning: sameRows, moving: sameMoving }));
const sameIds = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean => a.size === b.size && [...a].every((id) => b.has(id));
const samePicks = (a: TimelinePicks, b: TimelinePicks): boolean => sameFields(a, b, { chosen: sameIds, apart: sameIds });
const sameProps = (was: RowProps, now: RowProps): boolean => sameFields(was, now, { row: sameRow, below: sameData, gathered: sameGathered, picks: samePicks });

/** What was given before, while what is given now says the same: what was worked out from it stands. */
function useSame<T>(given: T, same: (a: T, b: T) => boolean): T {
  const kept = useRef(given);
  if (kept.current !== given && !same(kept.current, given)) kept.current = given;
  return kept.current;
}

type Kept = { rows: readonly TimelineRow[]; groups: readonly TimelineGroup[] };

/** What a timeline is given, each row and each group the object it was while it says what it said: a page may make them all
 *  anew at each drawing, and the rows are worked out again only when one of them is another. The lists are the timeline's
 *  own from the first on: into a page's own it may write what comes next, and what was would say that already. */
export function useKept(rows: readonly TimelineRow[], groups: readonly TimelineGroup[] = []): Kept {
  const kept = useRef<Kept>({ rows: [], groups: [] });
  kept.current = { rows: keepSame(kept.current.rows, rows, sameRow), groups: keepSame(kept.current.groups, groups, sameGroup) };
  return kept.current;
}

/** One row: its name cell over the column and its lane. Drawn again only when something of its own changes: not as the
 *  timeline plays, nor at a step or a press that is another row's. */
export const RowView = /* @__PURE__ */ memo(function RowView(props: RowProps): JSX.Element {
  const titleId = useId();
  const { index, top, height, begins, open, hue, custom, lane: from, keyed } = props;
  const row = useSame(props.row, sameRow);
  const below = useSame(props.below, sameData);
  const gathered = useSame(props.gathered, sameGathered);
  const picks = useSame(props.picks, samePicks);
  const tl = useMemo(() => ({ ...from, ...picks }), [from, picks]);
  const hidden = row.kind === 'bar' && row.hidden;
  // (Kept for when its diamond alone changes: at a step onto one of its keys, or off it.)
  const drawn = useMemo(() => {
    // A row of the page's own draws the keys of any row in it, from all that is picked.
    if (custom !== null) return custom;
    let lane: ReactNode;
    if (gathered) lane = h(GatheredBar, { gathered, open, tl });
    else if (row.kind === 'track') lane = h(TrackPart, { row });
    else if (row.kind === 'bar') lane = h(Fragment, null, h(BarPart, { row }), !open && below ? h(Summary, { times: below.times }) : null);
    else lane = h(Fragment, null, below && below.to > below.from ? h(GroupBar, { from: below.from, to: below.to }) : null, !open && below ? h(Summary, { times: below.times }) : null);
    return h(LaneContext.Provider, { value: tl }, lane);
  }, [custom, gathered, open, row, below, tl]);
  return h(
    'div',
    {
      className: 'pu-timeline__row',
      role: 'row',
      'aria-labelledby': titleId,
      'aria-rowindex': index + 1,
      'aria-level': (row.depth ?? 0) + 1,
      'aria-expanded': below ? open : undefined,
      'data-row': row.id,
      'data-kind': row.kind,
      'data-begins': begins || undefined,
      'data-dim': hidden || undefined,
      style: { top, height } as CSSProperties,
    },
    h(NameCell, { row, tl, keyed, open, hasBelow: below !== null, count: gathered?.count, marks: open || custom !== null ? 0 : (gathered ?? below)?.times.length ?? 0, titleId }),
    h('div', { className: 'pu-timeline__lane', role: 'presentation', 'data-pu-lane': row.id, 'data-pu-kind-hue': hue }, drawn),
  );
}, sameProps);

export type { GroupRow };
