'use client';
// The knob a finger turns a box by, on its stalk above the box's top middle: a finger cannot find a zone that is not seen.
// Drawn inside an element that is placed as the box is, so it goes round with it; its presses are heard by the picture's
// area as every press on it is. A slider for a keyboard and a reader, where they reach it.
import { createElement as h, Fragment, type JSX } from 'react';
import type { CanvasMessages } from './canvas-messages.ts';
import { ownEvents } from './parts.ts';
import type { Turning } from './turning.ts';

/** Whether the knob on this has the keyboard: a reader says a slider's number by itself, and it is not said again. */
export const onKnob = (root: Element | null): boolean => Boolean(root?.contains(root.ownerDocument.activeElement) && root.ownerDocument.activeElement!.matches('.pu-turn__knob'));

export function TurnKnob({ turn, label, words, turning }: { turn: number; label: string; words: CanvasMessages; turning: Turning }): JSX.Element {
  return h(
    Fragment,
    null,
    h('span', { className: 'pu-turn__stalk', 'aria-hidden': true }),
    h('span', {
      className: 'pu-turn__knob',
      role: 'slider',
      tabIndex: 0,
      'aria-label': label,
      'aria-valuenow': turn,
      // It has no ends: as far each way as half a turn, or as far as it has gone.
      'aria-valuemin': Math.min(-180, turn),
      'aria-valuemax': Math.max(180, turn),
      'aria-valuetext': words.angle(turn),
      ...ownEvents({
        onKeyDown: (event: { nativeEvent: KeyboardEvent; key: string; preventDefault(): void; stopPropagation(): void }) => {
          if (event.key === 'Escape' ? !turning.cancel() : !turning.key(event.nativeEvent, true)) return;
          event.preventDefault();
          event.stopPropagation();
        },
        onKeyUp: (event: { nativeEvent: KeyboardEvent }) => turning.released(event.nativeEvent),
      }),
    }),
  );
}
