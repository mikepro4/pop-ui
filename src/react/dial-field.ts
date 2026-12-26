'use client';
// A number in a place of its own (the pad's four, the curve editor's handles and speeds, any of an application's): at a
// desk a Value field; under the touch scope a readout whose tap opens the Dial in a sheet, as a value row's does. One
// commit per gesture either way: the Dial's turns are inputs and its rest the commit.
//
// The value given may be a sum (a speed from the handles, a handle read from a spelling), so it may carry the float's
// noise past its last true digit (80.00000000000001): what a reader hears of it (the field's and the ruler's
// aria-valuenow, the readout's name) is cut to fourteen significant digits first, which keeps every digit a person can type
// and drops only the noise.
import { createElement as h, useRef, useState, type JSX } from 'react';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { Dial } from './dial.ts';
import { useLanguage } from './language.ts';
import { useMessages } from './messages-provider.ts';
import { Sheet } from './sheet.ts';
import { precisionOf, writeValue } from './sums.ts';
import { Value, type ValueProps } from './value.ts';

/** What `Value` takes, for a number that its application holds. Left out is what a readout has no look for: a number kept
 *  by the part itself, an error, a loading well, a form's hidden input, and what is on the field's own element. */
export type DialFieldProps = Omit<ValueProps, 'value' | 'defaultValue' | 'error' | 'loading' | 'name' | 'id' | 'ref'> & { value: number };

/** A number without the float's noise: fourteen significant digits (a value that is not finite is left as it is). */
export const plain = (value: number): number => (Number.isFinite(value) ? Number(value.toPrecision(14)) : value);

/** A number in a place of its own: a Value at a desk; under a finger, a readout whose tap opens the Dial in a sheet. */
export function DialField(props: DialFieldProps): JSX.Element {
  const given = { ...props, value: plain(props.value) };
  const messages = useMessages();
  const locale = useLanguage();
  const place = useRef<HTMLSpanElement | null>(null);
  const readout = useRef<HTMLButtonElement | null>(null);
  const touch = useTouchScope(() => place.current);
  const [open, setOpen] = useState(false);
  if (!touch) return h('span', { ref: place, className: 'pu-dialfield' }, h(Value, given));
  // Its letter, its look and the pixels of a scrub are the field's; all else is the Dial's as well.
  const { prefix, look, pixelsPerStep, ...dial } = given;
  const { label, value, precision, unit, format, mixed, keyed, disabled } = dial;
  // Written short (0.3 and not 0.30), with no fewer decimals than the field keeps.
  const figure = mixed ? messages.mixed : !Number.isFinite(value) ? '–' : format ? format(value) : writeValue(value, { locale, decimals: 0, precision: precision ?? Math.max(2, precisionOf(dial.step)) });
  return h(
    'span',
    { ref: place, className: 'pu-dialfield' },
    h(
      'button',
      {
        ref: readout,
        type: 'button',
        className: 'pu-dialfield__readout',
        ...pressKeys,
        'aria-label': `${label}: ${figure}${unit && !mixed ? ` ${messages.units[unit] ?? unit}` : ''}`,
        'aria-description': typeof disabled === 'string' ? disabled : undefined,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-disabled': disabled ? true : undefined,
        'data-keyed': keyed,
        'data-mixed': mixed || undefined,
        onClick: () => {
          if (disabled) return;
          // What opened the Dial takes focus first, so the sheet gives it back there.
          readout.current?.focus({ preventScroll: true });
          setOpen(true);
        },
      },
      prefix !== undefined ? h('span', { className: 'pu-dialfield__prefix', 'aria-hidden': true }, prefix) : null,
      h('span', { className: 'pu-dialfield__figure' }, figure),
      unit && !mixed ? h('span', { className: 'pu-dialfield__unit', 'aria-hidden': true }, unit) : null,
    ),
    h(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: open ? 'fit' : 'closed',
      onDetent: (d) => {
        if (d === 'closed') setOpen(false);
      },
      // The sheet's title names the value; the Dial's own name under it would say it again, so its sheet hides it
      // (the ruler and the figure are still named by it).
      title: label,
      className: 'pu-dialfield__sheet',
      children: h(Dial, dial),
    }),
  );
}
