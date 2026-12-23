'use client';
// Angle: a number of degrees as a small dial beside its number. The dial turns by as much as the hand turns about its
// middle, from where it is pressed, so nothing jumps to the press; ⇧ holds the turn to steps of 15°, ⌥ turns a tenth as
// far. The number is a Value field: its keys, typed sums and units (0.25turn is 90), its commit and its Esc are Value's.
// While it is turned the needle and the number are written to the elements by ref; React hears the start and the end.
import {
  createElement as h,
  Fragment,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type Ref,
} from 'react';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { defined, useDialSheet } from './dial-sheet.ts';
import { DialBase } from './dial.ts';
import { useGestureEnds } from './gesture-ends.ts';
import { useMessages } from './messages-provider.ts';
import { useNumbersMessages } from './numbers-messages.ts';
import { joinRefs } from './parts.ts';
import { useInRow, useRow } from './row-context.ts';
import { goRound } from './sums.ts';
import { Tooltip } from './tooltip.ts';
import { turnCore } from './turn.ts';
import type { ValueEvents, ValueSpec } from './types.ts';
import { drawValue, isMenuKey, useValueControl, useValueMenu, valueState, type Controlled, type Keyed, type ValueProps } from './value.ts';

export type AngleProps = Omit<ValueSpec, 'value' | 'unit' | 'min' | 'max' | 'step'> &
  Controlled<number> &
  ValueEvents<number> & {
    /** signed: −180° to 180° (the default); full: 0° to 360°; free: any number of turns, written as they are (450°). */
    range?: 'signed' | 'full' | 'free';
    /** Default 1. */
    step?: number;
    /** The steps ⇧ holds the dial to, and ⇧ with an arrow moves by. Default 15. */
    snap?: number;
    /** Where 0° points: the right (the default, as CSS rotate) or up (as CSS gradients). */
    zero?: 'end' | 'up';
    keyed?: Keyed;
    mixed?: boolean;
    /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
    disabled?: boolean | string;
    error?: string;
    loading?: boolean;
    /** Adds a hidden input to a form. */
    name?: string;
    id?: string;
    ref?: Ref<HTMLDivElement>;
  };

const RANGES = { signed: [-180, 180], full: [0, 360], free: undefined } as const;

export function Angle(props: AngleProps): JSX.Element {
  const { label, range = 'signed', step = 1, snap = 15, zero = 'end', error, loading, resetValue } = props;
  const messages = useMessages();
  const words = useNumbersMessages();
  const reasonId = useId();
  const saidId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const dial = useRef<HTMLDivElement | null>(null);
  const needle = useRef<HTMLSpanElement | null>(null);
  const row = useRow(root);
  const touch = useTouchScope(() => root.current);
  const inRow = row !== null;
  // Its own, else its row's.
  const disabled = props.disabled || row?.disabled || false;
  const keyed = props.keyed ?? row?.keyed ?? 'none';

  // The number is held here in its uncontrolled form, so its field and its Dial share it.
  const [own, setOwn] = useState(props.defaultValue ?? resetValue);
  const given = props.value ?? own;
  const drawn = useRef(given);
  const latest = useRef(props);
  latest.current = props;
  const ends = useGestureEnds<number>({
    label,
    get value() {
      return drawn.current;
    },
    given,
    events: {
      onInput: (at, gesture) => latest.current.onInput?.(at, gesture),
      onCommit: (commit) => {
        const p = latest.current;
        if (p.value === undefined) setOwn(commit.value);
        const answer = p.onCommit(commit);
        // A number it keeps itself has moved, whatever the application answers.
        return p.value === undefined ? undefined : answer;
      },
      onCancel: (from, gesture) => latest.current.onCancel?.(from, gesture),
    },
  });

  const limits = RANGES[range];
  const spec: ValueProps = {
    ...defined<Pick<ValueProps, 'units' | 'precision' | 'format' | 'mixed' | 'disabled' | 'error' | 'loading' | 'name' | 'min' | 'max'>>({
      units: props.units,
      precision: props.precision,
      format: props.format,
      mixed: props.mixed,
      disabled,
      error,
      loading,
      name: props.name,
      min: limits?.[0],
      max: limits?.[1],
    }),
    keyed,
    label,
    unit: '°',
    step,
    resetValue,
    value: given,
    onInput: ends.input,
    onCommit: ends.commit as ValueProps['onCommit'],
    onCancel: ends.cancel,
  };

  /** The needle at a value: written to the element, never eased. */
  const turnOf = (at: number): string => `rotate(${Number.isFinite(at) ? (zero === 'up' ? at - 90 : at) : 0}deg)`;
  const bring = limits ? (at: number) => goRound(at, limits[0], limits[1]) : undefined;
  const snapNow = useRef(snap);
  snapNow.current = snap;
  const [turn] = useState(() => turnCore({ snap: () => snapNow.current, turning: (held) => void dial.current?.toggleAttribute('data-snap', held === true) }));
  const control = useValueControl(spec, {
    ...(bring ? { bring } : {}),
    ...turn,
    draw: (at) => {
      if (needle.current) needle.current.style.transform = turnOf(at);
      // A step by the keys is said at once; a turn is said once, at its end (the render after it).
      const slider = dial.current;
      if (!slider || slider.hasAttribute('data-dragging')) return;
      slider.setAttribute('aria-valuenow', String(at));
      slider.setAttribute('aria-valuetext', control.v.say(at));
    },
  });
  const { v, value } = control;
  drawn.current = value;
  // What a reader hears of the dial: held as it was while the dial is turned, whatever the application draws meanwhile.
  const heard = useRef({ now: 0, text: '' });
  if (!v.dragging) heard.current = { now: Number.isFinite(value) ? value : (limits?.[0] ?? 0), text: v.said };
  // After every render but during a turn: what a gesture wrote by ref is drawn again from what is given.
  useLayoutEffect(() => {
    const slider = dial.current;
    if (needle.current && !slider?.hasAttribute('data-dragging')) needle.current.style.transform = turnOf(value);
    slider?.setAttribute('aria-valuenow', String(heard.current.now));
    slider?.setAttribute('aria-valuetext', heard.current.text);
  });

  const menu = useValueMenu(spec, control, joinRefs<HTMLDivElement | null>(root, props.ref), inRow);
  const sheet = useDialSheet(ends.finish);
  const dialForm = inRow && touch;
  const show = sheet.show;
  useInRow(row, dialForm ? show : undefined, { release: () => v.cancel(), keep: () => void v.settle() });

  const state = valueState(spec, v);
  const off = !!disabled || !!loading;
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const why = error ?? reason;
  // A reason of the row's is in what the row says already.
  const ownWhy = error ?? (typeof props.disabled === 'string' ? props.disabled : undefined);
  // In a row, what the row says of the value and the reason are said of both the dial and the field.
  const said = [row?.saidId, inRow && ownWhy ? saidId : undefined].filter(Boolean).join(' ') || undefined;
  // Alone, the field names its own reason (drawValue); the dial names it here.
  const describedBy = !inRow && why ? reasonId : said;
  const hidden = inRow && ownWhy ? h('span', { id: saidId, hidden: true }, ownWhy) : null;
  const shell = {
    id: props.id,
    className: 'pu-angle',
    'data-state': state,
    'data-keyed': keyed !== 'none' ? keyed : undefined,
    ...menu.root,
  };

  if (dialForm)
    return h(
      Fragment,
      null,
      h(
        'div',
        { ...shell, 'data-form': 'dial' },
        h(
          'button',
          {
            ref: sheet.button,
            type: 'button',
            className: 'pu-value-row__readout',
            ...pressKeys,
            'aria-label': `${label}: ${v.said}`,
            'aria-describedby': describedBy,
            'aria-haspopup': 'dialog',
            'aria-expanded': sheet.open,
            'aria-disabled': off || undefined,
          },
          h('span', { className: 'pu-value-row__figure' }, props.mixed ? messages.mixed : v.shown || '–'),
          props.mixed ? null : h('span', { className: 'pu-value-row__unit', 'aria-hidden': true }, '°'),
        ),
        props.name ? h('input', { type: 'hidden', name: props.name, value: Number.isFinite(value) ? String(value) : '' }) : null,
        why ? h('span', { className: 'pu-numbers__caption', 'aria-hidden': true }, why) : null,
        hidden,
      ),
      sheet.draw(
        label,
        // A step every 8 px and a long tick every `snap` degrees; minus and plus move a step.
        h(DialBase, {
          by: step,
          most: 2880,
          ...(bring ? { bring } : {}),
          ...(snap > 0 ? { long: Math.max(1, Math.round(snap / step)) } : {}),
          ...defined<Pick<ValueProps, 'min' | 'max' | 'units' | 'precision' | 'format' | 'mixed' | 'disabled'>>({
            min: limits?.[0],
            max: limits?.[1],
            units: props.units,
            precision: props.precision,
            format: props.format,
            mixed: props.mixed,
            disabled,
          }),
          label,
          unit: '°',
          step,
          resetValue,
          value,
          onInput: ends.input,
          onCommit: ends.commit as ValueProps['onCommit'],
          onCancel: ends.cancel,
        }),
      ),
    );

  const face = h(
    'div',
    loading
      ? { className: 'pu-angle__dial', 'aria-hidden': true }
      : {
          ref: dial,
          className: 'pu-angle__dial',
          role: 'slider',
          tabIndex: disabled === true ? -1 : 0,
          'aria-label': words.dialOf(label),
          'aria-describedby': describedBy,
          'aria-valuemin': limits?.[0],
          'aria-valuemax': limits?.[1],
          'aria-valuenow': heard.current.now,
          'aria-valuetext': heard.current.text,
          'aria-disabled': disabled ? true : undefined,
          'aria-invalid': error ? true : undefined,
          ...(off ? {} : v.turnProps),
          onKeyUp: off ? undefined : v.trackProps.onKeyUp,
          onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
            if (isMenuKey(event)) {
              if (menu.onMenuKey(event.currentTarget)) event.preventDefault();
              return;
            }
            if (!off) v.trackProps.onKeyDown(event);
          },
        },
    loading ? null : h('span', { className: 'pu-angle__marks', 'aria-hidden': true }),
    loading ? null : h('span', { className: 'pu-angle__needle', 'aria-hidden': true, ref: needle, style: { transform: turnOf(value) } }),
  );
  return h(
    Fragment,
    null,
    h(
      'div',
      shell,
      reason && !loading ? h(Tooltip, { label: reason, kind: 'label', children: face }) : face,
      drawValue(spec, control, { inRow, onMenuKey: menu.onMenuKey, ...(said ? { describedBy: said } : {}) }, { reason: reasonId }),
      hidden,
    ),
    menu.menu,
  );
}
