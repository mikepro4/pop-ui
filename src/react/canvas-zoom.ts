'use client';
// The zoom of a picture, read out and set: the true percentage, and a menu of the zooms with their keys. Inside a
// CanvasView it stands over the picture's bottom corner; outside it, in a CanvasViewProvider round both, where it is put.
import { createElement as h, useContext, useRef, useState, type JSX } from 'react';
import { ChevronDownIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { CanvasContext, OverPicture, ProvidedContext, useCanvasView } from './canvas-context.ts';
import { percentOf } from './canvas-math.ts';
import { useCanvasMessages } from './canvas-messages.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useBrowserLayoutEffect } from './parts.ts';

export type CanvasViewZoomProps = {
  /** What it is called, before its number. Default "Zoom". */
  label?: string;
};

export function CanvasViewZoom(props: CanvasViewZoomProps): JSX.Element {
  const words = useCanvasMessages();
  const surface = useContext(CanvasContext)?.surface;
  // The provider's own store is given to what stands outside the view, and to nothing inside it.
  const outside = useContext(ProvidedContext) !== null || !surface;
  const { scale } = useCanvasView();
  const number = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const name = props.label ?? words.zoom;

  // The number follows the picture, frame by frame. Drawn anew by React as a zoom begins to ease, it would show where the
  // zoom goes before the picture is there: it is written again before that is seen.
  const write = (now: number): void => {
    const text = words.zoomOf(percentOf(now));
    if (number.current && number.current.textContent !== text) number.current.textContent = text;
  };
  useBrowserLayoutEffect(() => surface?.follow(({ place: look }) => write(look.scale)), [surface, words]);
  useBrowserLayoutEffect(() => {
    const now = surface?.drawn();
    if (now) write(now.place.scale);
  });

  const lines: readonly MenuEntry[] = [
    { id: 'in', label: words.zoomIn, keys: '⌘ +', onSelect: () => surface?.step(true) },
    { id: 'out', label: words.zoomOut, keys: '⌘ −', onSelect: () => surface?.step(false) },
    { type: 'separator' },
    { id: 'fit', label: words.fit, keys: '⇧ 1', onSelect: () => surface?.fit() },
    { id: 'actual', label: words.actualSize, keys: '⇧ 0', onSelect: () => surface?.zoomTo(1) },
    { id: 'selection', label: words.toSelection, keys: '⇧ 2', disabled: !surface?.selected(), onSelect: () => surface?.zoomToSelection() },
  ];
  const button = h(Menu, {
    items: lines,
    label: name,
    side: outside ? 'bottom' : 'top',
    align: 'end',
    open,
    onOpenChange: setOpen,
    trigger: h(Button, {
      tone: 'quiet',
      className: 'pu-zoom',
      iconEnd: ChevronDownIcon,
      children: [h('span', { key: 'name', className: 'pu-zoom__name' }, `${name}, `), h('span', { key: 'number', ref: number, className: 'pu-zoom__number' }, words.zoomOf(percentOf(scale)))],
    }),
  });
  return outside ? button : h(OverPicture, null, h('div', { className: 'pu-canvas__corner' }, button));
}
