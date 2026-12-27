'use client';
// Figures written as time goes by, outside React: the value at the playhead, the playhead's own time. What is written
// stands in a box of its own, laid out and painted alone, and the room for it is an unseen copy with each digit a 0
// (tabular figures are all as wide). At rest the room is the figures' own; as the moment moves it only grows, so what
// stands beside them is not laid out again for each frame, and does not go to and fro.
import { createElement as h, type HTMLAttributes, type JSX, type Ref } from 'react';
import { cx } from './parts.ts';

export const roomOf = (text: string): string => text.replace(/\d/g, '0');

/** Whether a text stands in the room of another: its signs are among the other's, in their order. */
function fits(text: string, room: string): boolean {
  let found = 0;
  for (let i = 0; i < room.length && found < text.length; i++) if (room[i] === text[found]) found += 1;
  return found === text.length;
}

type FiguresProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  /** What stands there as it is drawn; from then on `writeFigures` writes it. */
  text?: string;
  ref?: Ref<HTMLSpanElement>;
  [mark: `data-${string}`]: string | undefined;
};

export function Figures({ text = '', className, ...rest }: FiguresProps): JSX.Element {
  return h('span', { ...rest, className: cx('pu-figures', className), 'data-room': roomOf(text) }, h('span', { className: 'pu-figures__now' }, text));
}

/** Writes them, where they are other than they were. `still`: the moment has come to rest there. */
export function writeFigures(box: HTMLElement | null, text: string, still: boolean): void {
  const now = box?.firstElementChild;
  if (!box || !now) return;
  if (now.textContent !== text) {
    if (now.firstChild) now.firstChild.nodeValue = text;
    else now.textContent = text;
  }
  const [room, was] = [roomOf(text), box.getAttribute('data-room') ?? ''];
  if (still ? room !== was : !fits(room, was)) box.setAttribute('data-room', room);
}
