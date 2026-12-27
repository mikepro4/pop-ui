'use client';
// The shape of what is coming, drawn where it will stand and at its size, so nothing moves when it arrives: a line of
// text, a control's well, a picture's box, a face, or a part's own rows (Skeleton.Rows). It is decoration, hidden from
// assistive technology: the region that loads says aria-busy and names what it waits for.
//
// It breathes slowly, and every skeleton of a page in step: each one's animation is set to have begun at the page's own
// start, whenever it was mounted. Under less motion it stands still (the breath's length is 0).
import { createElement as h, useCallback, type CSSProperties, type JSX } from 'react';
import { usePageTheme } from './page-theme.ts';

export type SkeletonProps = {
  /** line (default): text; control: a control's well; block: a picture's box; round: a face. */
  shape?: 'line' | 'control' | 'block' | 'round';
  /** Any CSS width: "60%", "12ch", "120px". */
  width?: string;
  /** Any CSS height, for a block or a round. */
  height?: string;
  /** For a block standing in for a picture: "16 / 9". */
  ratio?: string;
  /** Several lines: the last at 60% of the width. Default 1. */
  lines?: number;
};

export type SkeletonRowsProps = {
  count: number;
  /** Whose rows: a value row, a layer's row, a menu's line, a line of text. */
  row: 'value' | 'layer' | 'menu' | 'line';
};

/** Sets the breath of an element to have begun with the page, so that it is in step with every other. */
function inStep(el: Element): void {
  for (const breath of el.getAnimations?.() ?? []) breath.startTime = 0;
}

/** On what breathes: in step as it is drawn, and again whenever its animation begins anew (shown after being hidden). */
function useBreath(): { ref(el: Element | null): void; onAnimationStart(event: { currentTarget: Element }): void } {
  usePageTheme();
  const ref = useCallback((el: Element | null) => {
    if (el) inStep(el);
  }, []);
  return { ref, onAnimationStart: (event) => inStep(event.currentTarget) };
}

function SkeletonShape(props: SkeletonProps): JSX.Element {
  const { shape = 'line', width, height, ratio, lines = 1 } = props;
  const breath = useBreath();
  const count = shape === 'line' ? Math.max(1, Math.floor(lines)) : 1;
  // A true circle, whichever of its two sizes is given.
  const across = shape === 'round' ? (width ?? height) : width;
  const tall = shape === 'round' ? undefined : shape === 'block' ? height : undefined;
  const style: CSSProperties = { ...(across !== undefined ? { width: across } : {}), ...(tall !== undefined ? { height: tall } : {}), ...(ratio !== undefined && shape === 'block' ? { aspectRatio: ratio } : {}) };
  return h(
    'span',
    { ...breath, className: 'pu-skeleton-shape', 'data-shape': shape, 'data-pu-round': shape === 'round' ? '' : undefined, 'aria-hidden': true, style },
    shape === 'line' ? Array.from({ length: count }, (_, i) => h('span', { key: i, className: 'pu-skeleton-line' })) : null,
  );
}

/** Rows of a part's own height and look, standing for the rows that are coming. */
export function SkeletonRows(props: SkeletonRowsProps): JSX.Element {
  const { count, row } = props;
  const breath = useBreath();
  return h(
    'span',
    { ...breath, className: 'pu-skeleton-rows', 'data-row': row, 'aria-hidden': true },
    Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) =>
      h(
        'span',
        { key: i, className: 'pu-skeleton-row' },
        row === 'layer' ? h('span', { className: 'pu-skeleton-kind' }) : null,
        h('span', { className: 'pu-skeleton-bar' }),
        row === 'value' ? h('span', { className: 'pu-skeleton-well' }) : null,
      ),
    ),
  );
}

/** One shape, and Skeleton.Rows (also the named export SkeletonRows: a server component reaches a client component's
 *  parts only by their own names). */
export const Skeleton: ((props: SkeletonProps) => JSX.Element) & { Rows: (props: SkeletonRowsProps) => JSX.Element } = Object.assign(SkeletonShape, { Rows: SkeletonRows });
