'use client';
// One tooltip for the whole strip: what a scene or an act has no room to write, said whole after a rest of the pointer
// on it. One, and not one for each: a film has hundreds of them. What stands over the strip has another, of its own.
import { createElement as h, useEffect, useRef, useState, type CSSProperties, type JSX, type RefObject } from 'react';
import { Tooltip } from './tooltip.ts';
import { useLatest } from './use-pointer-drag.ts';

/** Its name, and what stands under it, a line each. */
export type TipWords = { label: string; more: readonly string[] };

export type SceneTipProps = {
  area: RefObject<HTMLElement | null>;
  /** What it is of: a selector. */
  of: string;
  /** What to say of an element, or null when all of it is written on it. */
  read(element: Element): TipWords | null;
  /** Something is open over the strip: nothing shows. */
  quiet: boolean;
  /** A hand holds the strip. */
  held(): boolean;
};

const REST_MS = 350;

export function SceneTip(props: SceneTipProps): JSX.Element | null {
  const { area, quiet } = props;
  const latest = useLatest(props);
  const [tip, setTip] = useState<(TipWords & { box: { left: number; top: number; width: number; height: number } }) | null>(null);
  const on = useRef<Element | null>(null);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const rest = (next: Element | null): void => {
      if (next === on.current) return;
      on.current = next;
      clearTimeout(timer);
      setTip(null);
      if (!next) return;
      timer = setTimeout(() => {
        const { held, read } = latest.current;
        const said = next.isConnected && !held() ? read(next) : null;
        if (!said) return;
        const { left, top, width, height } = next.getBoundingClientRect();
        const view = el.getBoundingClientRect();
        // Over the part of it that is in view.
        const from = Math.max(left, view.left);
        setTip({ ...said, box: { left: from, top, width: Math.min(left + width, view.right) - from, height } });
      }, REST_MS);
    };
    const over = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse') rest(event.buttons ? null : (event.target as Element).closest(latest.current.of));
    };
    // Pressed, scrolled or left: what it was over is no longer rested on.
    const off = (): void => rest(null);
    el.addEventListener('pointerover', over);
    el.addEventListener('pointerdown', off, true);
    el.addEventListener('pointerleave', off);
    el.addEventListener('scroll', off, { passive: true });
    return () => {
      rest(null);
      el.removeEventListener('pointerover', over);
      el.removeEventListener('pointerdown', off, true);
      el.removeEventListener('pointerleave', off);
      el.removeEventListener('scroll', off);
    };
  }, [area, latest]);
  if (!tip || quiet) return null;
  const { left, top, width, height } = tip.box;
  return h(Tooltip, {
    key: tip.label,
    label: tip.label,
    more: tip.more,
    open: true,
    children: h('span', { className: 'pu-scenes__tip', 'aria-hidden': true, style: { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` } as CSSProperties }),
  });
}
