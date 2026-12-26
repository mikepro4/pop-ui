'use client';
// Pair: two numbers of one thing on one line (a width and a height), each a Value field scrubbed by its letter, and a
// link that keeps their proportion. The two are one value: a linked change moves both and is one commit, with both
// numbers as they were in `from`. Under a finger, two rows, each opening the Dial of its number.
import { createElement as h, Fragment, useId, useRef, type JSX, type ReactElement, type ReactNode, type Ref } from 'react';
import { ChainIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { defined, useDialSheet, type DialSheet } from './dial-sheet.ts';
import { DialBase } from './dial.ts';
import { IconButton } from './icon-button.ts';
import { useMessages } from './messages-provider.ts';
import { useNumbersMessages } from './numbers-messages.ts';
import { joinRefs } from './parts.ts';
import { useInRow, useRow } from './row-context.ts';
import { precisionOf, roundTo, settleValue } from './sums.ts';
import { Tooltip } from './tooltip.ts';
import { useTwo, type Joined, type Two } from './two-numbers.ts';
import type { ValueEvents } from './types.ts';
import { drawValue, useValueControl, useValueMenu, type Controlled, type Keyed, type ValueControl, type ValueMenu, type ValueProps, type ValueState } from './value.ts';

export type PairSide = {
  /** The number's own name, said and shown in its tooltip: "Width". */
  label: string;
  /** The letter inside its field: "W". It scrubs the number. */
  prefix?: ReactNode;
  step: number;
  resetValue: number;
  min?: number;
  max?: number;
  unit?: string;
  precision?: number;
};

export type PairProps = Controlled<readonly [number, number]> &
  ValueEvents<readonly [number, number]> & {
    /** The thing both numbers belong to: "Size". The commit's label. */
    label: string;
    sides: readonly [PairSide, PairSide];
    /** Keep the proportion: a change of one moves the other by the same factor. */
    linked?: boolean;
    onLink?(linked: boolean): void;
    /** One side mixed in a selection of several. */
    mixed?: readonly [boolean, boolean];
    keyed?: Keyed;
    /** true, or the reason as words (then focusable, aria-disabled, the reason shown on rest). */
    disabled?: boolean | string;
    /** Rings the number outside its own limits, or both when neither is. */
    error?: string;
    loading?: boolean;
    ref?: Ref<HTMLDivElement>;
  };

type Which = 0 | 1;
const other = (which: Which): Which => (which === 0 ? 1 : 0);
const precisionFor = (side: PairSide): number => side.precision ?? precisionOf(side.step);

/** A number at 0 carries no factor to the other, nor does one that is missing. */
const carries = (from: Two, which: Which): boolean => Number.isFinite(from[0]) && Number.isFinite(from[1]) && from[which] !== 0;

/** Both numbers when `which` stands at `at`: linked, the other moved by the factor this one has moved since `from`. */
export function pairAt(which: Which, at: number, from: Two, sides: readonly [PairSide, PairSide], linked: boolean): Two {
  const j = other(which);
  let that = from[j];
  if (linked && at !== from[which] && carries(from, which)) that = settleValue(from[j] * (at / from[which]), { min: sides[j].min, max: sides[j].max, precision: precisionFor(sides[j]) });
  return which === 0 ? [at, that] : [that, at];
}

/**
 * The limits of one number of a pair: its own; linked, also where the other reaches one of its own, so that both stop
 * together and the proportion holds. The place it began from is always within them.
 */
export function pairLimits(which: Which, from: Two, sides: readonly [PairSide, PairSide], linked: boolean): { min?: number; max?: number } {
  const side = sides[which];
  const that = sides[other(which)];
  const [a, b] = [from[which], from[other(which)]];
  let low = side.min ?? -Infinity;
  let high = side.max ?? Infinity;
  if (linked && carries(from, which) && b !== 0) {
    const ends = [(that.min ?? -Infinity) / b, (that.max ?? Infinity) / b, 1];
    const places = [a * Math.min(...ends), a * Math.max(...ends)].map((at) => roundTo(at, precisionFor(side)));
    low = Math.max(low, Math.min(...places));
    high = Math.min(high, Math.max(...places));
  }
  return defined<{ min?: number; max?: number }>({ min: low === -Infinity ? undefined : low, max: high === Infinity ? undefined : high });
}

type Side = { props: ValueProps; control: ValueControl; menu: ValueMenu; sheet: DialSheet };

/** One number of the pair: a Value of its own whose gestures are the pair's. */
function usePairSide(which: Which, props: PairProps, two: Joined, inRow: boolean): Side {
  const messages = useMessages();
  const { sides, linked = false } = props;
  const side = sides[which];
  const one = two.one(String(which), {
    label: side.label,
    pick: (at) => at[which],
    spread: (at, from) => pairAt(which, at, from, sides, linked),
    resetLabel: messages.reset(side.label),
  });
  const outside = (s: PairSide, at: number): boolean => at < (s.min ?? -Infinity) || at > (s.max ?? Infinity);
  const wrong = outside(side, two.value[which]) || !outside(sides[other(which)], two.value[other(which)]);
  const own: ValueProps = {
    ...defined<Pick<ValueProps, 'unit' | 'precision' | 'keyed' | 'disabled' | 'loading' | 'error'>>({
      unit: side.unit,
      precision: side.precision,
      keyed: props.keyed,
      disabled: props.disabled,
      loading: props.loading,
      error: wrong ? props.error : undefined,
    }),
    ...pairLimits(which, two.base, sides, linked),
    label: side.label,
    step: side.step,
    resetValue: side.resetValue,
    value: two.value[which],
    mixed: props.mixed?.[which] ?? false,
    onInput: one.onInput,
    onCommit: one.onCommit,
    onCancel: one.onCancel,
  };
  const control = useValueControl(own, one.core);
  one.join(control.v);
  const menu = useValueMenu(own, control, undefined, inRow);
  const sheet = useDialSheet(two.ends.finish);
  return { props: own, control, menu, sheet };
}

export function Pair(props: PairProps): JSX.Element {
  const { label, sides, linked = false, onLink, error, loading } = props;
  const messages = useMessages();
  const words = useNumbersMessages();
  const aboutId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const row = useRow(root);
  const inRow = row !== null;
  // Its own, else its row's.
  const disabled = props.disabled || row?.disabled || false;
  const keyed = props.keyed ?? row?.keyed ?? 'none';
  const touch = useTouchScope(() => root.current);
  const parts = useRef<readonly [Side, Side] | null>(null);

  const two = useTwo({
    label,
    value: props.value,
    first: props.defaultValue ?? [sides[0].resetValue, sides[1].resetValue],
    view: () => root.current?.ownerDocument.defaultView,
    onCommit: props.onCommit,
    ...(props.onInput ? { onInput: props.onInput } : {}),
    ...(props.onCancel ? { onCancel: props.onCancel } : {}),
    // The other number follows at once, outside React; a mixed one goes on saying Mixed.
    draw: (at) => {
      for (const which of [0, 1] as const) if (!props.mixed?.[which]) parts.current?.[which].control.v.show(at[which]);
    },
    told: (at, from, who) => {
      // A linked change moved the number the person is not on: said once.
      const that: Which = who === '0' ? 1 : 0;
      if (at[that] !== from[that]) announce(words.followed(sides[that].label, parts.current?.[that].control.v.say(at[that]) ?? ''), root.current?.ownerDocument);
    },
  });
  const stands: PairProps = { ...props, disabled, keyed };
  const first = usePairSide(0, stands, two, inRow);
  const second = usePairSide(1, stands, two, inRow);
  const both = [first, second] as const;
  parts.current = both;
  useInRow(row, undefined, { release: () => both.forEach((side) => side.control.v.cancel()), keep: () => both.forEach((side) => side.control.v.settle()) });

  const states = both.map((side) => (side.control.v.scrubbing ? 'scrubbing' : null));
  const state: ValueState = loading
    ? 'loading'
    : disabled
      ? 'disabled'
      : error
        ? 'error'
        : states.includes('scrubbing')
          ? 'scrubbing'
          : props.mixed?.some(Boolean)
            ? 'mixed'
            : keyed === 'here'
              ? 'keyed'
              : keyed === 'some'
                ? 'between'
                : linked
                  ? 'linked'
                  : 'rest';
  const why = error ?? (typeof disabled === 'string' ? disabled : undefined);
  // A reason of the row's is in what the row says already.
  const ownWhy = error ?? (typeof props.disabled === 'string' ? props.disabled : undefined);
  const describedBy = [aboutId, row?.saidId].filter(Boolean).join(' ');

  // Two numbers with no proportion to keep (a place) have no link.
  const link = !onLink && props.linked === undefined ? null : h(IconButton, {
    icon: ChainIcon,
    // What the tooltip says changes with the link; its name does not (aria-pressed says it is on).
    label: linked ? words.keepProportionOn : words.keepProportion,
    render: (own) => h('button', { type: 'button', ...own, tabIndex: 0, 'aria-label': words.keepProportion } as Record<string, unknown>),
    pressed: linked,
    disabled: disabled ? (typeof disabled === 'string' ? disabled : true) : loading || !onLink,
    className: 'pu-pair__link',
    onClick: () => onLink?.(!linked),
  });

  const field = (side: Side, which: Which): ReactElement => {
    const { prefix } = sides[which];
    const letter =
      prefix === undefined
        ? undefined
        : h(Tooltip, { label: sides[which].label, kind: 'label', disabled: side.control.v.scrubbing, children: h('span', { className: 'pu-pair__letter' }, prefix) });
    return h(
      Fragment,
      { key: which },
      drawValue(letter === undefined ? side.props : { ...side.props, prefix: letter }, side.control, { inRow, describedBy, onMenuKey: side.menu.onMenuKey, root: side.menu.root }, { reason: `${aboutId}-${which}` }),
      side.menu.menu,
    );
  };

  // Under a finger: a row for each number, the whole row but the link the target whose tap opens its Dial.
  const line = (side: Side, which: Which): ReactElement => {
    const { v } = side.control;
    const spec = sides[which];
    const off = !!disabled;
    const mixed = !!side.props.mixed;
    return h(
      Fragment,
      { key: which },
      h(
        'div',
        { className: 'pu-pair__side', 'data-state': side.props.error ? 'error' : undefined, 'data-mixed': mixed ? '' : undefined, ...side.menu.root },
        loading ? h('div', { className: 'pu-pair__row', role: 'status', 'aria-label': spec.label, 'aria-busy': true, 'aria-description': messages.loading }) : h(
          'button',
          {
            ref: (element: HTMLButtonElement | null) => {
              side.sheet.button.current = element;
              side.control.well.current = element;
            },
            type: 'button',
            className: 'pu-pair__row',
            ...pressKeys,
            'aria-label': `${spec.label}: ${v.said}`,
            'aria-describedby': describedBy,
            'aria-haspopup': 'dialog',
            'aria-expanded': side.sheet.open,
            'aria-disabled': off || undefined,
            onClick: () => {
              if (!off) side.sheet.show();
            },
          },
          h('span', { className: 'pu-pair__name', 'aria-hidden': true }, spec.prefix ?? spec.label),
          h('span', { className: 'pu-value-row__figure' }, mixed ? messages.mixed : v.shown || '–'),
          spec.unit && !mixed ? h('span', { className: 'pu-value-row__unit', 'aria-hidden': true }, spec.unit) : null,
        ),
      ),
      side.menu.menu,
    );
  };
  const dialOf = (side: Side, which: Which): ReactElement => {
    const { min, max, unit, precision, mixed } = side.props;
    return h(
      Fragment,
      { key: `d${which}` },
      side.sheet.draw(
        sides[which].label,
        h(DialBase, {
          // Its steps are its own, not counted from where a linked number leaves it.
          from: sides[which].min ?? 0,
          ...defined<Pick<ValueProps, 'min' | 'max' | 'unit' | 'precision' | 'mixed'>>({ min, max, unit, precision, mixed }),
          label: sides[which].label,
          step: side.props.step,
          resetValue: side.props.resetValue,
          value: two.value[which],
          onInput: side.props.onInput!,
          onCommit: side.props.onCommit,
          onCancel: side.props.onCancel!,
        }),
      ),
    );
  };

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        className: 'pu-pair',
        role: 'group',
        'aria-label': label,
        'aria-busy': loading || undefined,
        'data-state': state,
        'data-linked': linked ? '' : undefined,
        'data-keyed': keyed !== 'none' ? keyed : undefined,
        'data-form': touch ? 'rows' : undefined,
      },
      touch ? both.map((side, i) => line(side, i as Which)) : both.map((side, i) => field(side, i as Which)),
      link,
      touch && why ? h('span', { className: 'pu-numbers__caption', 'aria-hidden': true }, why) : null,
      // A field alone at a desk is described by its own reason; anywhere else the pair says it with its name.
      h('span', { id: aboutId, hidden: true }, ownWhy && (inRow || touch) ? `${label}. ${ownWhy}` : label),
    ),
    touch ? both.map((side, i) => dialOf(side, i as Which)) : null,
  );
}
