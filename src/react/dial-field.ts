'use client';
// A number of the easing parts (the pad's four, the curve editor's handles and speeds): at a desk a Value field; under
// the touch scope a readout whose tap opens the Dial in a sheet, as a value row's does. One commit per gesture either
// way: the Dial's turns are inputs and its rest the commit.
import { createElement as h, useRef, useState, type JSX } from 'react';
import { useTouchScope } from './density.ts';
import { Dial } from './dial.ts';
import { Sheet } from './sheet.ts';
import { Value, type ValueProps } from './value.ts';

const written = (value: number, precision: number | undefined): string => (Number.isFinite(value) ? String(Number(value.toFixed(precision ?? 2))) : '–');

export function DialField(props: ValueProps): JSX.Element {
  const place = useRef<HTMLSpanElement | null>(null);
  const readout = useRef<HTMLButtonElement | null>(null);
  const touch = useTouchScope(() => place.current);
  const [open, setOpen] = useState(false);
  if (!touch) return h('span', { ref: place, className: 'pu-dialfield' }, h(Value, props));
  const value = props.value ?? props.defaultValue ?? props.resetValue;
  const figure = written(value, props.precision);
  return h(
    'span',
    { ref: place, className: 'pu-dialfield' },
    h(
      'button',
      {
        ref: readout,
        type: 'button',
        className: 'pu-dialfield__readout',
        'aria-label': `${props.label}: ${figure}${props.unit ? ` ${props.unit}` : ''}`,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-disabled': props.disabled ? true : undefined,
        onClick: () => {
          if (props.disabled) return;
          // What opened the Dial takes focus first, so the sheet gives it back there.
          readout.current?.focus({ preventScroll: true });
          setOpen(true);
        },
      },
      props.prefix !== undefined ? h('span', { className: 'pu-dialfield__prefix', 'aria-hidden': true }, props.prefix) : null,
      h('span', { className: 'pu-dialfield__figure' }, figure),
      props.unit ? h('span', { className: 'pu-dialfield__unit', 'aria-hidden': true }, props.unit) : null,
    ),
    h(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: open ? 'fit' : 'closed',
      onDetent: (d) => {
        if (d === 'closed') setOpen(false);
      },
      title: props.label,
      children: h(Dial, {
        label: props.label,
        value,
        step: props.step,
        resetValue: props.resetValue,
        ...(props.min !== undefined ? { min: props.min } : {}),
        ...(props.max !== undefined ? { max: props.max } : {}),
        ...(props.unit !== undefined ? { unit: props.unit } : {}),
        ...(props.precision !== undefined ? { precision: props.precision } : {}),
        ...(props.disabled ? { disabled: props.disabled } : {}),
        ...(props.onInput ? { onInput: props.onInput } : {}),
        onCommit: props.onCommit,
        ...(props.onCancel ? { onCancel: props.onCancel } : {}),
      }),
    }),
  );
}
