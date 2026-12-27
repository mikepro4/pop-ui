'use client';
// How much of something has come, as a whole ring: a circle of even thickness inside its box at every share, its track
// under it and what has come filling clockwise from the top. The Spinner's twin, drawn as it is, for work whose share is
// known; work of which nothing is known is the Spinner's. It takes the colour of the text round it.
import { createElement as h, type CSSProperties, type JSX } from 'react';
import type { IconSize } from '../icons/icon.ts';
import { usePageTheme } from './page-theme.ts';

export type ProgressRingProps = {
  /** 0 to 1. What is not a number is nothing yet. */
  value: number;
  /** The icon's size in the scope. Default md. */
  size?: IconSize;
  /** What it is a share of, for a reader, when no words beside it say so. Left out, it is decoration. */
  label?: string;
};

export function ProgressRing(props: ProgressRingProps): JSX.Element {
  const { value, size = 'md', label } = props;
  usePageTheme();
  const share = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  return h('span', {
    className: 'pu-ring',
    'data-size': size,
    'data-pu-round': '',
    style: { '--pu-ready-share': share } as CSSProperties,
    // Read out whole only once it is: what is nearly here is not yet all here.
    ...(label ? { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.floor(share * 100) } : { 'aria-hidden': true }),
  });
}
