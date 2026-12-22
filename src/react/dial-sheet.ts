'use client';
// Under a finger, a number in another shape (Angle, Pair, ValueRange) is turned on the Dial: a sheet fitted to its
// content, opened by a tap on what is written, with focus back there when it closes. What minus and plus still have in
// hand as the sheet closes is committed then (`onClose` ends it), not lost with it.
import { createElement as h, useCallback, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Sheet } from './sheet.ts';

export type DialSheet = {
  open: boolean;
  /** Goes on the button that says the value: focus comes back to it. */
  button: RefObject<HTMLButtonElement | null>;
  show(): void;
  draw(title: string, children: ReactNode): ReactElement;
};

export function useDialSheet(onClose: () => void): DialSheet {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const show = useCallback(() => {
    // What opened the sheet takes focus first, so the sheet gives it back there.
    button.current?.focus({ preventScroll: true });
    setOpen(true);
  }, []);
  return {
    open,
    button,
    show,
    draw: (title, children) =>
      h(Sheet, {
        modal: true,
        closable: true,
        detents: ['fit'],
        detent: open ? 'fit' : 'closed',
        onDetent: (d) => {
          if (d !== 'closed') return;
          onClose();
          setOpen(false);
        },
        title,
        children,
      }),
  };
}

/** Leaves out what is undefined, so an optional prop is absent rather than given as undefined. */
export function defined<T extends object>(props: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as T;
}
