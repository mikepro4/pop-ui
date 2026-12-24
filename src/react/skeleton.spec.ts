import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Skeleton',
  family: 'feedback',
  release: '0.2',
  entry: '/draft',
  exports: [
    'Skeleton',
    'SkeletonProps',
    'SkeletonRowsProps',
    'SkeletonRows',
  ],
  purpose: 'The shape of what is coming, drawn where it will be and at its size, so nothing jumps when it arrives: a line of text, a control’s well, a picture’s box, rows of a list. It breathes slowly; under reduced motion it stands still. Never a spinner where the shape is known.',
  anatomy: [
    { part: 'Line', measure: 'A bar 0.7 em tall at the text’s own line, radius --pu-radius-xs; the fill 3; full width, or a given width; of several lines the last at 60%' },
    { part: 'Control', measure: 'A well as tall as a value’s field (--pu-value-height: 24, 32 or 44 px by scope), radius --pu-radius-control' },
    { part: 'Block', measure: 'A box of the given width and height or ratio, at least a line tall, radius --pu-radius-asset: a picture’s place, flat (no shadow)' },
    { part: 'Round', measure: 'A true circle (corner-shape round) of the given size, else 28 px (comfortable 36, touch 44): a face' },
    { part: 'Rows', measure: 'Skeleton.Rows: count rows of a part’s own height and look: value (a 24 px row, the name’s bar 76 px wide and the control’s well), layer (28 px, the kind’s tile before the bar, the hairline between rows), menu (26 px lines, the bar at 40 to 80% of the line), line' },
    { part: 'Breath', measure: 'Opacity 1 to 0.45 and back, --pu-duration-pulse (1,600 ms) each way, ease; every skeleton on a page in step (one animation start), still under reduced motion' },
  ],
  api: `import type { JSX } from 'react';

/** One shape, and Skeleton.Rows (also the named export SkeletonRows: a server component reaches a client component's
 *  parts only by their own names). */
export const Skeleton: ((props: SkeletonProps) => JSX.Element) & {
  Rows: (props: SkeletonRowsProps) => JSX.Element;
};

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

/** Rows of a part's own height and look, standing for the rows that are coming. */
export function SkeletonRows(props: SkeletonRowsProps): JSX.Element;`,
  example: `function LoadingPanel() {
  return (
    <Panel id="inspector" title="Light">
      <div role="status" aria-busy="true" aria-label="Loading the light's values">
        <Skeleton.Rows count={4} row="value" />
        <Skeleton shape="block" ratio="16 / 9" />
      </div>
    </Panel>
  );
}`,
  contract: [
    'A skeleton stands where the content will stand, at its size: when the content arrives nothing moves (a list, a menu’s width, a panel’s rows keep their heights).',
    'It is decoration: aria-hidden; the region that loads carries aria-busy and names what is loading.',
    'Every skeleton breathes in step with the others on the page (the animation’s start time shared), 1,600 ms each way; under reduced motion it is still (the pulse duration is 0).',
    'Rows draw the part’s own row: a skeleton of layer rows has the straight hairline between them that the real rows have; a skeleton of menu lines keeps the menu’s least width.',
    'Never: a spinner where the shape of what is coming is known; a shimmer that sweeps across (a moving light draws the eye to what is not there); a shadow under a block.',
  ],
  states: [
    { state: 'loading', shows: 'Its only state: the shape at the fill 3, breathing to 45% and back, 1.6 s each way, or still under reduced motion.' },
  ],
  keys: [
    { keys: '—', does: 'None: a skeleton is not interactive and takes no focus.' },
  ],
  pointer: [
    'None: a press goes through it to what it stands in; the real control takes them once it arrives.',
  ],
  touch: [
    'The same component: its sizes come from the touch scope (a control’s well 44 px, a value row 52).',
  ],
  a11y: {
    role: 'None (aria-hidden).',
    name: 'None: the loading region is named by the consumer or the part.',
    says: 'Nothing; the region’s aria-busy and its name say that it loads, and its content is read when it arrives.',
    notes: [
      'Reduced motion: still.',
      'Where a system’s contrast theme takes the fills away, each shape keeps a 1 px outline.',
    ],
  },
  tokens: [
    '--pu-fill-3',
    '--pu-radius-xs',
    '--pu-radius-control',
    '--pu-radius-asset',
    '--pu-radius-round',
    '--pu-control-sm',
    '--pu-row-name',
    '--pu-menu-row',
    '--pu-menu-min',
    '--pu-line',
    '--pu-hairline',
    '--pu-duration-pulse',
    '--pu-ease-colour',
    '--pu-skeleton-dim',
    '--pu-skeleton-last',
  ],
  doDont: [
    { do: 'Draw the shape at its real size where the content will be.', dont: 'Draw a spinner in the middle of a panel whose rows are known.' },
    { do: 'Mark the loading region aria-busy and name it.', dont: 'Leave a reader in a silent region of grey bars.' },
  ],
  size: 578,
};
