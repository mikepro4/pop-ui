'use client';
// A line that says itself whole in a tooltip where its words are cut. That is found out as the pointer or the keyboard
// comes to it: nothing is measured for a line that nobody asks about.
import { cloneElement, createElement as h, useState, type JSX, type ReactElement, type SyntheticEvent } from 'react';
import { Tooltip } from './tooltip.ts';

/** What it asks of the line; what the line did of its own at these is done still. */
type Asked = { onPointerEnter?(event: SyntheticEvent<HTMLElement>): void; onFocus?(event: SyntheticEvent<HTMLElement>): void };

export type MayBeCutProps = {
  /** All of its words. */
  label: string;
  /** The words in the line, which are cut where there is no room for them. Left out, the line is the words. */
  at?: string;
  /** The line. */
  children: ReactElement;
};

export function MayBeCut({ label, at, children }: MayBeCutProps): JSX.Element {
  const [cut, setCut] = useState(false);
  const look = (event: SyntheticEvent<HTMLElement>): void => {
    const words = at === undefined ? event.currentTarget : event.currentTarget.querySelector(at);
    setCut(Boolean(words && words.scrollWidth > words.clientWidth));
  };
  const own = children.props as Asked;
  const line = cloneElement(children as ReactElement<Asked>, {
    onPointerEnter: (event) => {
      own.onPointerEnter?.(event);
      look(event);
    },
    onFocus: (event) => {
      own.onFocus?.(event);
      look(event);
    },
  });
  return h(Tooltip, { label, kind: 'label', ...(cut ? {} : { open: false }), children: line });
}
