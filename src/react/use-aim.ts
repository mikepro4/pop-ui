'use client';
// A button whose word changes by itself: Stop, and as the work it would stop has failed, Try again. A press on it counts
// for what the button did when the person went for it. So one that began before the change does nothing after it, however
// long it is held; and for half a second neither does one that was on its way (guardPlace, second-press.ts).
import { useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { byPointer } from './lift-guard.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { guardPlace, pressOnce } from './second-press.ts';

export type Aim = {
  /** For the button. (↵ held presses it once: `pressOnce` is in it.) */
  hands: {
    ref: RefObject<HTMLButtonElement | null>;
    onPointerDown(): void;
    onBlur(): void;
    onKeyDownCapture(event: ReactKeyboardEvent<HTMLButtonElement>): void;
  };
  /** Asked once for each click: whether it was meant for what the button does now. A click that nothing began, such as a
   *  screen reader's, is. */
  meant(click: MouseEvent): boolean;
};

/** `doing` is what the button does now, in any words that are others when it does another thing. */
export function useAim(doing: string): Aim {
  const button = useRef<HTMLButtonElement | null>(null);
  /** What the button did as the press on it went down, by the pointer and by a key. */
  const aimed = useRef<{ pointer?: string; key?: string }>({});
  const did = useRef(doing);
  useBrowserLayoutEffect(() => {
    if (did.current !== doing && button.current) guardPlace(button.current, true);
    did.current = doing;
  }, [doing]);
  return {
    hands: {
      ref: button,
      onPointerDown: () => void (aimed.current.pointer = doing),
      onBlur: () => void (aimed.current = {}),
      onKeyDownCapture: (event) => {
        if (!event.repeat) aimed.current.key = doing;
        pressOnce(event);
      },
    },
    meant: (click) => {
      const at = aimed.current[byPointer(click) ? 'pointer' : 'key'];
      aimed.current = {};
      return at === undefined || at === doing;
    },
  };
}
