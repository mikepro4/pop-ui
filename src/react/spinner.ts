'use client';
// Work going on with no shape to show and no share to count: a whole circle of even thickness inside its box, round which
// a brighter part travels. What turns is the light along the ring, never a gap in it. It takes the colour of the text
// round it, and under less motion it turns slower, never still: it is the one sign that work goes on.
import { createElement as h, type JSX } from 'react';
import type { IconSize } from '../icons/icon.ts';

export type SpinnerProps = {
  /** The icon's size in the scope. Default md. */
  size?: IconSize;
  /** What is loading, for a reader, when nothing beside it says so. Left out, it is decoration. */
  label?: string;
};

export function Spinner(props: SpinnerProps): JSX.Element {
  const { size = 'md', label } = props;
  return h(
    'span',
    { className: 'pu-spinner', 'data-size': size, 'data-pu-round': '', ...(label ? { role: 'status', 'aria-label': label } : { 'aria-hidden': true }) },
    label ? h('span', { className: 'pu-spinner__said' }, label) : null,
  );
}
