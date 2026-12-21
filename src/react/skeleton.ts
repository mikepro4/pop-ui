'use client';
// Quiet rows standing for what is still coming (Skeleton, exported in 0.2): a panel's body or a section's rows.
import { createElement, type JSX } from 'react';

/** Quiet rows of a row's height, for what is still coming. */
export function SkeletonRows(props: { count?: number }): JSX.Element {
  return createElement(
    'div',
    { className: 'pu-skeleton-rows', 'aria-hidden': true },
    Array.from({ length: props.count ?? 4 }, (_, i) => createElement('div', { key: i, className: 'pu-skeleton-row' }, createElement('span', { className: 'pu-skeleton' }))),
  );
}
