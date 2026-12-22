'use client';
// The screen's safe edges and the visual viewport. The insets are the device's own (env(safe-area-inset-*)), read by
// measuring one hidden element padded by them; the keyboard and the visual viewport's height are written on <html>
// as --pu-keyboard and --pu-viewport-h, one write per visualViewport event, outside React, while any part listens.
// A part's state changes only when a value changes by a whole pixel. A server and the first render use zeros.
//
// The probe is padded by the --pu-safe-* tokens, which are env() unless a page sets them (a frame drawing a phone):
// what the hook measures and what the stylesheets pad by are then always the same. The probe (one hidden element at
// the end of the body) and its four listeners (the window's and the visual viewport's resize and scroll) are made
// when the first part listens and taken off when the last one stops: while any part listens they stay, once, and are
// not made again for each sheet that opens (a hidden element in the body after many holds is this one).
//
// Needs <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">.
import { useSyncExternalStore, type JSX, type ReactNode, type Ref } from 'react';
import { cx, renderPart, type RenderProp } from './parts.ts';

export type Edge = 'top' | 'right' | 'bottom' | 'left';

/** In CSS pixels. keyboard: how much of the layout viewport the keyboard covers; height: the visual viewport's. */
export type Insets = { top: number; right: number; bottom: number; left: number; keyboard: number; height: number };

const ZERO: Insets = { top: 0, right: 0, bottom: 0, left: 0, keyboard: 0, height: 0 };

type Store = { now: Insets; listeners: Set<() => void>; stop: (() => void) | null };
const store: Store = { now: ZERO, listeners: new Set(), stop: null };

function measure(probe: HTMLElement, view: Window): Insets {
  const style = view.getComputedStyle(probe);
  const px = (v: string): number => Math.round(parseFloat(v) || 0);
  const vv = view.visualViewport;
  const height = Math.round(vv?.height ?? view.innerHeight);
  const keyboard = Math.max(0, Math.round(view.innerHeight - (vv?.height ?? view.innerHeight) - (vv?.offsetTop ?? 0)));
  return { top: px(style.paddingTop), right: px(style.paddingRight), bottom: px(style.paddingBottom), left: px(style.paddingLeft), keyboard, height };
}

const same = (a: Insets, b: Insets): boolean =>
  a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left && a.keyboard === b.keyboard && a.height === b.height;

function start(doc: Document): () => void {
  const view = doc.defaultView;
  if (!view || !doc.body) return () => {};
  const probe = doc.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.setAttribute('data-pu-safe-probe', '');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding:var(--pu-safe-top,env(safe-area-inset-top,0px)) var(--pu-safe-right,env(safe-area-inset-right,0px)) ' +
    'var(--pu-safe-bottom,env(safe-area-inset-bottom,0px)) var(--pu-safe-left,env(safe-area-inset-left,0px))';
  doc.body.append(probe);
  const root = doc.documentElement;
  const update = (): void => {
    const next = measure(probe, view);
    root.style.setProperty('--pu-keyboard', `${next.keyboard}px`);
    root.style.setProperty('--pu-viewport-h', `${next.height}px`);
    if (same(next, store.now)) return;
    store.now = next;
    for (const listener of store.listeners) listener();
  };
  update();
  const vv = view.visualViewport;
  vv?.addEventListener('resize', update);
  vv?.addEventListener('scroll', update);
  view.addEventListener('resize', update);
  view.addEventListener('orientationchange', update);
  return () => {
    vv?.removeEventListener('resize', update);
    vv?.removeEventListener('scroll', update);
    view.removeEventListener('resize', update);
    view.removeEventListener('orientationchange', update);
    probe.remove();
    root.style.removeProperty('--pu-keyboard');
    root.style.removeProperty('--pu-viewport-h');
    store.now = ZERO;
  };
}

function subscribe(listener: () => void): () => void {
  store.listeners.add(listener);
  if (!store.stop && typeof document !== 'undefined') store.stop = start(document);
  return () => {
    store.listeners.delete(listener);
    if (store.listeners.size === 0 && store.stop) {
      const stop = store.stop;
      store.stop = null;
      stop();
    }
  };
}

const idle = (): (() => void) => () => {};
const now = (): Insets => store.now;
const none = (): Insets => ZERO;

/**
 * The measures while `active` (a closed sheet listens to nothing): zeros otherwise, on a server and in the first
 * render.
 */
export function useInsets(active: boolean): Insets {
  const insets = useSyncExternalStore(active ? subscribe : idle, active ? now : none, none);
  return active ? insets : ZERO;
}

/** The screen's insets, the keyboard and the visual viewport's height; zeros on a server and in the first render. */
export function useSafeArea(): Insets {
  return useInsets(true);
}

export type SafeAreaProps = {
  /** The edges it pads by their insets. Default all four. */
  edges?: readonly Edge[];
  /** Also pad the foot by the keyboard. */
  keyboard?: boolean;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  render?: RenderProp<Insets>;
};

/** A box padded by the insets of the edges asked for (and the keyboard at its foot when asked). */
export function SafeArea(props: SafeAreaProps): JSX.Element {
  const { edges = ['top', 'right', 'bottom', 'left'], keyboard = false, className, children, ref, render } = props;
  const insets = useSafeArea();
  return renderPart(
    render,
    'div',
    {
      ref,
      className: cx('pu-safe-area', className),
      'data-pu-safe': edges.join(' '),
      'data-keyboard': keyboard || undefined,
      children,
    },
    insets,
  );
}
