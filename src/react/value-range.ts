'use client';
// ValueRange: a from and a to on one track. Either end is dragged by how far the hand moves (nothing jumps to the
// press) and stops at the other; the span between them drags both, their distance kept. The two are one value, so every
// input and every commit carries both numbers. Each end is a Value track under the hood (useValue): its steps, rounding,
// limits, ⇧ and ⌥, keys and commits are Value's. Under a finger in a row, a sheet with the track whole and two Dials.
import { createElement as h, Fragment, useId, useLayoutEffect, useMemo, useRef, type JSX, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactElement, type Ref } from 'react';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { defined, useDialSheet } from './dial-sheet.ts';
import { DialBase } from './dial.ts';
import { askKeys } from './match-keys.ts';
import { useMessages } from './messages-provider.ts';
import type { MenuEntry } from './menu.ts';
import { useNumbersMessages } from './numbers-messages.ts';
import { joinRefs } from './parts.ts';
import { placeAt, useOwnMenu } from './part-menu.ts';
import { useInRow, useRow } from './row-context.ts';
import { precisionOf, tidy } from './sums.ts';
import { Tooltip } from './tooltip.ts';
import { useTwo, type Joined, type Two } from './two-numbers.ts';
import type { ValueEvents, ValueSpec } from './types.ts';
import { useValueInside, type ValueInside } from './use-value.ts';
import { isMenuKey, type Controlled, type Keyed, type ValueProps, type ValueState } from './value.ts';

export type ValueRangeProps = Omit<ValueSpec, 'value' | 'resetValue' | 'min' | 'max'> &
  Controlled<readonly [number, number]> &
  ValueEvents<readonly [number, number]> & {
    min: number;
    max: number;
    /** What a double-click on the track and the menu return both ends to. NaN: there is nothing to go back to, and Reset is off. */
    resetValue: readonly [number, number];
    /** The least distance between the ends. Default 0. */
    gap?: number;
    /** The span between the ends drags both. Default true. */
    moveSpan?: boolean;
    /** A CSS paint along the whole track: the range is cut from it. */
    track?: string;
    /** The ends' names. Default from the messages: "From", "To". */
    names?: readonly [string, string];
    keyed?: Keyed;
    mixed?: boolean;
    /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
    disabled?: boolean | string;
    error?: string;
    loading?: boolean;
    /** Adds two hidden inputs of this name to a form, from then to. */
    name?: string;
    ref?: Ref<HTMLDivElement>;
  };

const share = (at: number, min: number, max: number): number => (max > min && Number.isFinite(at) ? Math.min(1, Math.max(0, (at - min) / (max - min))) : 0);

/**
 * Where the room of the two ends is parted, as a share of the track: the middle between them, so a press lands on the
 * end whose side of it it is on. Two ends in one place at a limit: only one of them can move, and it has all the room.
 */
export function partAt(from: number, to: number): number {
  if (from === to && to >= 1) return 2;
  if (from === to && from <= 0) return -1;
  return (from + to) / 2;
}

type Part = 'from' | 'to' | 'span';

/** One of the three values under a range: an end, or the span that carries both. */
function useRangePart(part: Part, props: ValueRangeProps, two: Joined, name: string, lane: { current: HTMLElement | null }): { v: ValueInside; min: number; max: number; events: ReturnType<Joined['one']> } {
  const { min, max, step, gap = 0, label } = props;
  // Where the other number leaves this one, exactly: rounded to the step's decimals, a limit off the step (a `max` of
  // 12.3456, an end given there) could pass the other end or the range's own.
  const messages = useMessages();
  const precision = props.precision ?? precisionOf(step);
  const [from, to] = two.base;
  const width = to - from;
  const [low, high] = part === 'from' ? [min, Math.max(min, tidy(to - gap))] : part === 'to' ? [Math.min(max, tidy(from + gap)), max] : [min, Math.max(min, tidy(max - width))];
  const events = two.one(part, {
    label: name,
    pick: (at) => at[part === 'to' ? 1 : 0],
    spread: (at, began) => (part === 'from' ? [at, began[1]] : part === 'to' ? [began[0], at] : at === began[0] ? began : [at, Math.min(max, tidy(at + (began[1] - began[0])))]),
    resetLabel: messages.reset(label),
  });
  const v = useValueInside(
    {
      ...defined<Pick<ValueSpec, 'unit' | 'units' | 'format'>>({ unit: props.unit, units: props.units, format: props.format }),
      label: name,
      value: two.value[part === 'to' ? 1 : 0],
      step,
      precision,
      min: low,
      max: high,
      resetValue: props.resetValue[part === 'to' ? 1 : 0],
      disabled: !!props.disabled || !!props.loading,
      mixed: props.mixed ?? false,
      onInput: events.onInput,
      onCommit: events.onCommit,
      onCancel: events.onCancel,
      draw: events.core.draw,
    },
    { ...events.core, lane: { from: min, length: max - min }, laneElement: () => lane.current },
  );
  events.join(v);
  return { v, min: low, max: high, events };
}

export function ValueRange(props: ValueRangeProps): JSX.Element {
  const { label, min, max, step, resetValue, moveSpan = true, track, mixed = false, error, loading = false } = props;
  const messages = useMessages();
  const words = useNumbersMessages();
  const aboutId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const lane = useRef<HTMLDivElement | null>(null);
  const ends = useRef<[HTMLElement | null, HTMLElement | null]>([null, null]);
  const tag = useRef<HTMLSpanElement | null>(null);
  const row = useRow(root);
  const inRow = row !== null;
  // Its own, else its row's.
  const disabled = props.disabled || row?.disabled || false;
  const keyed = props.keyed ?? row?.keyed ?? 'none';
  const touch = useTouchScope(() => root.current);
  const names = (props.names ?? [words.from, words.to]).map((end) => words.endOf(label, end)) as [string, string];

  const two = useTwo({
    label,
    value: props.value,
    first: props.defaultValue ?? resetValue,
    view: () => root.current?.ownerDocument.defaultView,
    onCommit: props.onCommit,
    ...(props.onInput ? { onInput: props.onInput } : {}),
    ...(props.onCancel ? { onCancel: props.onCancel } : {}),
    draw: (at) => draw(at),
  });
  const stands = { ...props, disabled };
  const from = useRangePart('from', stands, two, names[0], lane);
  const to = useRangePart('to', stands, two, names[1], lane);
  // The span is the range itself: its commits are named by the range alone.
  const span = useRangePart('span', stands, two, label, lane);
  const both = [from, to] as const;
  const moving: Part | null = from.v.dragging ? 'from' : to.v.dragging ? 'to' : span.v.dragging ? 'span' : null;

  const places = (at: Two): Record<string, string> => {
    const [a, b] = [share(at[0], min, max), share(at[1], min, max)];
    return { '--pu-range-from': String(a), '--pu-range-to': String(b), '--pu-range-part': String(partAt(a, b)) };
  };
  const written = (at: Two): string => {
    const [a, b] = [from.v.write(at[0]), to.v.write(at[1])];
    return moving === 'from' ? a : moving === 'to' ? b : words.span(a, b);
  };
  /** Both ends, the span, the tag and what a reader hears of each end, written outside React. */
  function draw(at: Two): void {
    for (const [name, place] of Object.entries(places(at))) lane.current?.style.setProperty(name, place);
    if (tag.current) tag.current.textContent = written(at);
    ends.current.forEach((end, i) => {
      if (!end) return;
      end.setAttribute('aria-valuenow', String(Number.isFinite(at[i]) ? at[i] : min));
      end.setAttribute('aria-valuetext', both[i as 0 | 1].v.say(at[i] as number));
    });
  }
  const sheet = useDialSheet(two.ends.finish);
  const dialForm = inRow && touch;
  // After every render but during a drag, what was written by ref is drawn again from what is given.
  useLayoutEffect(() => {
    if (lane.current?.hasAttribute('data-dragging')) return;
    draw(two.value);
    if (mixed) for (const end of ends.current) end?.setAttribute('aria-valuetext', messages.mixed);
  });

  const off = !!disabled || loading;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const why = error ?? reason;
  // A reason of the row's is in what the row says already.
  const ownWhy = error ?? (typeof props.disabled === 'string' ? props.disabled : undefined);
  // NaN at either end, as for every number: there is nothing to go back to.
  const resets = resetValue.every(Number.isFinite);
  const resetBoth = (): void => {
    if (!off && resets) two.set(resetValue, messages.reset(label), mixed);
  };
  const cancel = (): void => [from, to, span].forEach((part) => part.v.cancel());
  const lines: MenuEntry[] = [{ id: 'reset', label: messages.resetToDefault, disabled: off || !resets || (!mixed && two.value[0] === resetValue[0] && two.value[1] === resetValue[1]), onSelect: resetBoth }];
  const own = useOwnMenu(root, inRow ? [] : lines, 'value', {
    name: label,
    accepts: () => !loading,
    before: (how) => {
      if (how === 'touch') cancel();
    },
    from: () => ends.current[0],
  });
  useInRow(row, dialForm ? sheet.show : undefined, { release: cancel, keep: () => {} });

  const state: ValueState = loading ? 'loading' : disabled ? 'disabled' : error ? 'error' : moving ? 'dragging' : mixed ? 'mixed' : keyed === 'here' ? 'keyed' : keyed === 'some' ? 'between' : 'rest';
  const describedBy = [row?.saidId, ownWhy ? aboutId : undefined].filter(Boolean).join(' ') || undefined;
  // The span and the bare track take no focus: a press there leaves it where it is.
  const lost = useMemo(
    () => (event: ReactPointerEvent<HTMLElement>) => {
      for (const part of latest.current) part.v.trackProps.onLostPointerCapture(event);
    },
    [],
  );
  const latest = useRef([from, to, span] as const);
  latest.current = [from, to, span];

  const end = (i: 0 | 1): ReactElement => {
    const { v, min: low, max: high } = both[i];
    const at = two.value[i];
    return h('div', {
      key: i,
      ref: (element: HTMLDivElement | null) => {
        ends.current[i] = element;
      },
      className: 'pu-range__end',
      'data-end': i === 0 ? 'from' : 'to',
      role: 'slider',
      tabIndex: disabled === true ? -1 : 0,
      'aria-label': names[i],
      'aria-describedby': describedBy,
      'aria-valuemin': low,
      'aria-valuemax': high,
      'aria-valuenow': Number.isFinite(at) ? at : min,
      'aria-valuetext': v.said,
      'aria-disabled': disabled ? true : undefined,
      'aria-invalid': error ? true : undefined,
      ...(off ? {} : v.trackProps),
      onLostPointerCapture: undefined,
      onDoubleClick: off
        ? undefined
        : (event: { stopPropagation(): void }) => {
            event.stopPropagation();
            v.reset();
          },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (isMenuKey(event)) {
          if (inRow) return;
          event.preventDefault();
          own.show(placeAt(event.currentTarget), event.currentTarget);
          return;
        }
        // In a row K is the row's to hear; in this part's own sheet, drawn elsewhere, it is passed on.
        if (dialForm && !off && !event.repeat && askKeys(event.nativeEvent, event.currentTarget.ownerDocument)('K')) {
          event.preventDefault();
          row?.onKey();
          return;
        }
        if (!off) v.trackProps.onKeyDown(event);
      },
      children: h('span', { className: 'pu-range__dot' }),
    });
  };

  const control = loading
    ? h('div', { className: 'pu-range__box', role: 'status', 'aria-label': label, 'aria-busy': true, 'aria-description': messages.loading })
    : h(
        'div',
        { className: 'pu-range__box', role: 'group', 'aria-label': label, 'aria-describedby': describedBy, onDoubleClick: off ? undefined : resetBoth },
        h('span', { className: 'pu-range__groove', style: track ? { background: track } : undefined }),
        h(
          'div',
          { ref: lane, className: 'pu-range__lane', style: places(two.value), onLostPointerCapture: lost },
          h('span', { className: 'pu-range__span', ...(moveSpan && !off ? pointerOnly(span.v) : {}) }, h('span', { className: 'pu-range__bar' })),
          moving ? h('span', { ref: tag, className: 'pu-range__tag', 'data-of': moving, 'aria-hidden': true }, written(two.value)) : null,
          end(0),
          end(1),
        ),
        mixed && !moving ? h('span', { className: 'pu-range__mixed', 'aria-hidden': true }, messages.mixed) : null,
      );

  const shell = {
    className: 'pu-range',
    'data-state': state,
    'data-keyed': keyed !== 'none' ? keyed : undefined,
    'data-paint': track ? '' : undefined,
    'data-dragging': moving ?? undefined,
  };
  const fields = props.name ? two.value.map((at, i) => h('input', { key: `n${i}`, type: 'hidden', name: props.name, value: Number.isFinite(at) ? String(at) : '' })) : null;
  const caption = why ? h('span', { className: 'pu-numbers__caption', 'aria-hidden': true }, why) : null;
  const about = ownWhy ? h('span', { id: aboutId, hidden: true }, ownWhy) : null;
  const outer = {
    ref: joinRefs<HTMLDivElement | null>(root, props.ref),
    ...(inRow ? {} : { ...own.handlers, onKeyDown: undefined, ...own.attributes }),
  };

  if (dialForm) {
    const dial = (i: 0 | 1): ReactElement => {
      const { min: low, max: high, events } = both[i];
      return h(DialBase, {
        key: i,
        // Its steps are the range's, not counted from where the other end leaves it.
        from: min,
        ...defined<Pick<ValueProps, 'unit' | 'units' | 'precision' | 'format' | 'disabled'>>({ unit: props.unit, units: props.units, precision: props.precision, format: props.format, disabled }),
        label: names[i],
        min: low,
        max: high,
        step,
        mixed,
        resetValue: Math.min(high, Math.max(low, resetValue[i])),
        value: two.value[i],
        onInput: events.onInput,
        onCommit: events.onCommit,
        onCancel: events.onCancel,
      });
    };
    const said = mixed ? messages.mixed : words.span(from.v.shown || '–', to.v.shown || '–');
    return h(
      Fragment,
      null,
      h(
        'div',
        { ...shell, ...outer, 'data-form': 'dial' },
        h(
          'button',
          {
            ref: sheet.button,
            type: 'button',
            className: 'pu-value-row__readout',
            ...pressKeys,
            'aria-label': `${label}: ${mixed ? messages.mixed : words.span(from.v.said, to.v.said)}`,
            'aria-describedby': describedBy,
            'aria-haspopup': 'dialog',
            'aria-expanded': sheet.open,
            'aria-disabled': off || undefined,
          },
          h('span', { className: 'pu-value-row__figure' }, said),
          props.unit && !mixed ? h('span', { className: 'pu-value-row__unit', 'aria-hidden': true }, props.unit) : null,
        ),
        fields,
        caption,
        about,
      ),
      sheet.draw(label, h('div', { className: 'pu-range__sheet' }, h('div', { ...shell, 'data-form': 'sheet' }, control), dial(0), dial(1))),
    );
  }
  const boxed = why && !loading ? h(Tooltip, { label: why, kind: 'label', disabled: moving !== null, children: control }) : control;
  return h(Fragment, null, h('div', { ...shell, ...outer }, boxed, fields, caption, about), inRow ? null : own.menu);
}

/** The span is dragged by the pointer alone: the keys are the ends'. */
function pointerOnly(v: ValueInside): Pick<ValueInside['trackProps'], 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> {
  const { onPointerDown, onPointerMove, onPointerUp, onPointerCancel } = v.trackProps;
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
