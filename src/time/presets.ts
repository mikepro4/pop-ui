// The standard easing library: 58 curves in 8 groups, gentlest first within each group. Their own module, so a page
// that needs none carries none. The names are English; a translation replaces them by id through the messages of
// whatever shows them, never by editing this list.

import type { EaseGroup, EasePreset } from './types.ts';

/** The eight groups, in their order. */
export const EASE_GROUPS: readonly { id: EaseGroup; name: string }[] = [
  { id: 'basic', name: 'Basic' },
  { id: 'arrive', name: 'Arrive' },
  { id: 'leave', name: 'Leave' },
  { id: 'through', name: 'Through' },
  { id: 'past', name: 'Past and back' },
  { id: 'spring', name: 'Springs' },
  { id: 'bounce', name: 'Bounces and cuts' },
  { id: 'steps', name: 'Steps' },
];

// Each group as rows of [id, name, spelling].
type Row = readonly [string, string, string];

const LIBRARY: Readonly<Record<EaseGroup, readonly Row[]>> = {
  basic: [
    ['linear', 'Linear', 'linear'],
    ['hold', 'Hold', 'hold'],
    ['in', 'Ease in', 'in'],
    ['out', 'Ease out', 'out'],
    ['in-out', 'Ease in and out', 'in-out'],
  ],
  arrive: [
    ['out-sine', 'Out, sine', 'cubic-bezier(0.61, 1, 0.88, 1)'],
    ['out-soft', 'Out, soft', 'cubic-bezier(0.25, 0.1, 0.25, 1)'],
    ['out-quad', 'Out, quad', 'cubic-bezier(0.5, 1, 0.89, 1)'],
    ['out-cubic', 'Out, cubic', 'cubic-bezier(0.33, 1, 0.68, 1)'],
    ['out-quart', 'Out, quart', 'cubic-bezier(0.25, 1, 0.5, 1)'],
    ['out-quint', 'Out, quint', 'cubic-bezier(0.22, 1, 0.36, 1)'],
    ['out-fold', 'Out, fold', 'cubic-bezier(0.19, 1, 0.22, 1)'],
    ['out-expo', 'Out, expo', 'cubic-bezier(0.16, 1, 0.3, 1)'],
    ['out-circ', 'Out, circ', 'cubic-bezier(0, 0.55, 0.45, 1)'],
    ['emphasized', 'Emphasized', 'cubic-bezier(0.2, 0, 0, 1)'],
  ],
  leave: [
    ['in-sine', 'In, sine', 'cubic-bezier(0.12, 0, 0.39, 0)'],
    ['in-quad', 'In, quad', 'cubic-bezier(0.11, 0, 0.5, 0)'],
    ['in-cubic', 'In, cubic', 'cubic-bezier(0.32, 0, 0.67, 0)'],
    ['in-quick', 'In, quick', 'cubic-bezier(0.4, 0, 1, 1)'],
    ['in-quart', 'In, quart', 'cubic-bezier(0.5, 0, 0.75, 0)'],
    ['in-quint', 'In, quint', 'cubic-bezier(0.64, 0, 0.78, 0)'],
    ['in-expo', 'In, expo', 'cubic-bezier(0.7, 0, 0.84, 0)'],
    ['in-circ', 'In, circ', 'cubic-bezier(0.55, 0, 1, 0.45)'],
  ],
  through: [
    ['in-out-sine', 'In and out, sine', 'cubic-bezier(0.37, 0, 0.63, 1)'],
    ['drift', 'Drift', 'cubic-bezier(0.3, 0, 0.7, 1)'],
    ['in-out-quad', 'In and out, quad', 'cubic-bezier(0.45, 0, 0.55, 1)'],
    ['in-out-cubic', 'In and out, cubic', 'cubic-bezier(0.65, 0, 0.35, 1)'],
    ['in-out-quart', 'In and out, quart', 'cubic-bezier(0.76, 0, 0.24, 1)'],
    ['in-out-quint', 'In and out, quint', 'cubic-bezier(0.83, 0, 0.17, 1)'],
    ['in-out-expo', 'In and out, expo', 'cubic-bezier(0.87, 0, 0.13, 1)'],
    ['in-out-circ', 'In and out, circ', 'cubic-bezier(0.85, 0, 0.15, 1)'],
    ['morph', 'Morph', 'cubic-bezier(0.65, 0, 0.1, 1)'],
    ['snap', 'Snap', 'cubic-bezier(0.9, 0, 0.1, 1)'],
  ],
  past: [
    ['out-touch', 'Out, a touch past', 'cubic-bezier(0.34, 1.35, 0.64, 1)'],
    ['out-pop', 'Out, pop', 'cubic-bezier(0.34, 1.4, 0.64, 1)'],
    ['out-back', 'Out, back', 'cubic-bezier(0.34, 1.5, 0.64, 1)'],
    ['out-well-past', 'Out, well past', 'cubic-bezier(0.34, 1.96, 0.64, 1)'],
    ['in-back', 'In, back', 'cubic-bezier(0.36, 0, 0.66, -0.5)'],
    ['in-out-back', 'In and out, back', 'cubic-bezier(0.66, -0.5, 0.34, 1.5)'],
    ['wind-up', 'Wind-up', 'cubic-bezier(0.6, -0.28, 0.2, 1.16)'],
  ],
  spring: [
    ['spring-calm', 'Spring, calm', 'spring(0.3, 0)'],
    ['spring-smooth', 'Spring, smooth', 'spring(0.5, 0)'],
    ['spring-snappy', 'Spring, snappy', 'spring(0.35, 0.15)'],
    ['spring-settle', 'Spring, settling', 'spring(0.4, 0.2)'],
    ['spring-slow', 'Spring, slow settle', 'spring(1, 0.22)'],
    ['spring-gentle', 'Spring, gentle', 'spring(0.8, 0.1)'],
    ['spring-bouncy', 'Spring, bouncy', 'spring(0.6, 0.3)'],
    ['spring-lively', 'Spring, lively', 'spring(0.7, 0.45)'],
    ['spring-wobbly', 'Spring, wobbly', 'spring(1.2, 0.6)'],
  ],
  bounce: [
    [
      'bounce',
      'Bounce',
      'curve(0.1424, 0, 0.2849, 0.3333, 0.4273, 1, 0.5469, 0.7648, 0.6666, 0.7648, 0.7862, 1, 0.8364, 0.9585, 0.8867, 0.9585, 0.9369, 1, 0.9579, 0.9927, 0.979, 0.9927)',
    ],
    [
      'bounce-in',
      'Bounce in',
      'curve(0.021, 0.0073, 0.0421, 0.0073, 0.0631, 0, 0.1133, 0.0415, 0.1636, 0.0415, 0.2138, 0, 0.3334, 0.2352, 0.4531, 0.2352, 0.5727, 0, 0.7151, 0.6667, 0.8576, 1)',
    ],
    ['snap-in', 'Snap in', 'cubic-bezier(0.9, 0, 0.95, 0.5)'],
    ['snap-out', 'Snap out', 'cubic-bezier(0.05, 0.5, 0.1, 1)'],
    ['cut-through', 'Cut through', 'curve(0.3, 0, 0.42, 0.12, 0.5, 0.3, 0.5, 0.3, 0.5, 0.7, 0.5, 0.7, 0.58, 0.88, 0.7, 1)'],
  ],
  steps: [
    ['steps-2', 'Two steps', 'steps(2)'],
    ['steps-4', 'Four steps', 'steps(4)'],
    ['steps-8', 'Eight steps', 'steps(8)'],
    ['steps-12', 'Twelve steps', 'steps(12)'],
  ],
};

/** The 58 standard presets, group by group in EASE_GROUPS' order, gentlest first within each group. */
// Marked pure, so a bundle that never reads PRESETS leaves the list out.
export const PRESETS: readonly EasePreset[] = /* @__PURE__ */ EASE_GROUPS.flatMap(({ id: group }) => LIBRARY[group].map(([id, name, ease]) => ({ id, name, group, ease })));
