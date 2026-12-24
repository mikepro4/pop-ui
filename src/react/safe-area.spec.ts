import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'Safe areas',
  family: 'shell',
  release: '0.1',
  entry: '/react',
  exports: [
    'SafeArea',
    'Edge',
    'Insets',
    'useSafeArea',
    'SafeAreaProps',
  ],
  purpose: 'Keeps what you draw clear of a phone’s status strip, home strip and rounded corners, and follows the visual viewport, so that a bar at the foot can stand above the keyboard. A hook for the measures and a box that pads by them.',
  anatomy: [
    { part: 'Insets', measure: 'env(safe-area-inset-top, right, bottom, left), as --pu-safe-top … --pu-safe-left', note: 'Needs <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' },
    { part: 'Keyboard', measure: 'innerHeight − visualViewport.height − visualViewport.offsetTop, never below 0, written as --pu-keyboard' },
    { part: 'Height', measure: 'visualViewport.height, written as --pu-viewport-h' },
    { part: 'SafeArea', measure: 'A box padded by the insets of the edges asked for (all four by default), and by the keyboard at its foot with `keyboard`' },
  ],
  api: `import type { JSX, ReactNode, Ref } from 'react';
// RenderProp: see Value.

/** A box padded by the insets of the edges asked for (and the keyboard at its foot when asked). */
export function SafeArea(props: SafeAreaProps): JSX.Element;

export type Edge = 'top' | 'right' | 'bottom' | 'left';

/** In CSS pixels. keyboard: how much of the layout viewport the keyboard covers; height: the visual viewport's. */
export type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
  keyboard: number;
  height: number;
};

/** The screen's insets, the keyboard and the visual viewport's height; zeros on a server and in the first render. */
export function useSafeArea(): Insets;

export type SafeAreaProps = {
  /** The edges it pads by their insets. Default all four. */
  edges?: readonly Edge[];
  /** Also pad the foot by the keyboard. */
  keyboard?: boolean;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  render?: RenderProp<Insets>;
};`,
  example: `function Bars() {
  return (
    <>
      <SafeArea edges={['top', 'left', 'right']}>
        <TextField label="Name" defaultValue="Untitled" onCommit={(c) => console.log(c.value)} />
      </SafeArea>
      <SafeArea edges={['bottom']} keyboard>
        <Button onClick={() => console.log('kept')}>Keep</Button>
      </SafeArea>
    </>
  );
}`,
  contract: [
    'The insets are the device’s (env()); the hook reads them by measuring a hidden element padded by them, as it mounts and again on each resize, turn, and scroll of the visual viewport.',
    'The keyboard and the visual viewport’s height are written on <html> outside React, while some part listens, and taken off after the last; the hook’s state changes only when a value changes by a whole pixel.',
    'Server rendering: the first render uses zeros and CSS env(), so markup agrees; measures apply after mount.',
    'Never: the VirtualKeyboard API (Chromium only); a fixed height of 100vh for an app’s root (100dvh instead).',
  ],
  states: [],
  keys: [
    { keys: '—', does: 'None.' },
  ],
  pointer: [
    'None.',
  ],
  touch: [
    'It is the phone form.',
    'Turned, the side insets are the island’s or camera’s side; the home strip stays at the foot.',
  ],
  a11y: {
    role: 'None.',
    name: 'None.',
    says: 'Nothing.',
    notes: [
      'It pads and no more: a field the keyboard would cover is in view only if what holds it has room to give or scrolls.',
    ],
  },
  tokens: [
    '--pu-safe-top',
    '--pu-safe-right',
    '--pu-safe-bottom',
    '--pu-safe-left',
    '--pu-keyboard',
    '--pu-viewport-h',
  ],
  doDont: [
    { do: 'Pad bars by the insets and keep their targets outside the home strip.', dont: 'Put a button in the home strip or under the status bar.' },
    { do: 'Follow the visual viewport for anything near the keyboard.', dont: 'Size a sheet by 100vh: the keyboard and the browser’s bars change it.' },
  ],
  size: 1473,
};
