'use client';
// A choice seen better than read: a few pictures, each with its name under it, one of them chosen. Four a row from
// 252 px of its container, three under it, two under the touch scope; the columns are its container's, never the
// window's. It is a radio group (one tab stop, the arrows choose).
//
// The value contract: a press is one commit. With `preview`, resting on a tile (the pointer, or focus from the
// keyboard) shows it as input, under one gesture for as long as the person stays; a press commits under that gesture,
// and leaving the grid, Esc, or the part going away is that gesture's cancel. Under a finger, which has no rest, the
// first tap shows a tile and a second tap on it chooses it; a tap outside is the cancel.
//
// The pictures are the consumer's. Each is told whether its tile is seen and whether it is the one rested on, so a
// consumer can keep to a few live pictures at once (that rule is the consumer's).
import {
  createElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { keepPressKeys } from './button.ts';
import { useCommitHold } from './commit-hold.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { isRtl } from './float.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import { ESC_WITH_PREVIEW, PREVIEWS, topSurface } from './layers.ts';
import { watchNear } from './live-limit.ts';
import { usePageTheme } from './page-theme.ts';
import { joinRefs } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import type { ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';

/** What a tile's picture is told. */
export type TileState = {
  /** Any part of the tile is in view. */
  seen: boolean;
  /** The pointer rests on it, or it has the focus. */
  resting: boolean;
  chosen: boolean;
};

export type TileItem = {
  id: string;
  name: string;
  /** The consumer's picture: a still, a swatch, a word drawn in its style; or drawn from what the tile is told. */
  picture?: ReactNode | ((state: TileState) => ReactNode);
  about?: string;
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

/**
 * The value contract, as every value part keeps it. A store that applies a commit later than the next frame (a tick, a
 * round trip) wraps Tiles in `<HoldCommits>`: then a second press or arrow begins where the first ended. Outside it,
 * Tiles follows the value it is given, at once.
 */
export type TilesProps = Controlled<string> &
  ValueEvents<string> & {
    items: readonly TileItem[];
    label: string;
    /** Fixed columns; default by the container (4 from 252 px, 3 under, 2 under the touch scope). */
    columns?: number;
    /** Width over height of the pictures. Default 4 / 3. */
    ratio?: number;
    /** Rest previews: onInput on rest or focus, onCancel on leaving without a press. */
    preview?: boolean;
    /** The name and the sentence shown over a tile that is rested on. false where they are told elsewhere: a reader still hears
     *  the sentence. */
    hint?: boolean;
    /** Tiles still coming: drawn as that many skeleton tiles. */
    loading?: number;
    ref?: Ref<HTMLDivElement>;
  };

/** A preview in hand: its gesture, the value before it, what its cancel hands back, and the tile shown now. */
type Showing = { gesture: string; from: string; back: () => string; shown: string };

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * While `active` (a preview shows), Esc anywhere in the document calls `leave`, heard as it comes in (before any
 * part's own handler) and not stopped. It is left alone when a layer stands above the part (a menu, a popover, a
 * dialog the part is not inside): that layer's Esc comes first. A tooltip is no such layer (it only names what the
 * pointer rests on, and closes with the same Esc). Inside the top layer the Esc is the preview's alone, unless the
 * layer says that it goes with it (ESC_WITH_PREVIEW).
 */
export function useEscWhileShown(active: boolean, root: { current: Element | null }, leave: () => void): void {
  const latest = useRef(leave);
  latest.current = leave;
  useEffect(() => {
    const doc = root.current?.ownerDocument;
    if (!active || !doc) return;
    const heard = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isComposed(event)) return;
      const top = topSurface(doc);
      const el = root.current;
      // Inside the top layer (a popover, a sheet, the library browser), the preview is its innermost thing: this Esc
      // is the preview's alone, and the layer stays open.
      if (top && el && top.contains(el)) {
        if (!top.querySelector(`[${ESC_WITH_PREVIEW}]`)) event.preventDefault();
        latest.current();
        return;
      }
      if (top && top.getAttribute('role') !== 'tooltip') return;
      latest.current();
    };
    doc.addEventListener('keydown', heard, true);
    return () => doc.removeEventListener('keydown', heard, true);
  }, [active]);
}

export type Point = { x: number; y: number };

/** Whether the pointer itself has gone somewhere since it was at `from`: Safari also tells a move of no distance, as
 *  things move under it. (A browser that does not say how far, an older one of a tablet or a phone, says where.) */
export const hasMoved = ({ movementX, movementY, clientX, clientY, isTrusted }: PointerEvent, from: Point): boolean =>
  Boolean(movementX || movementY) || Math.hypot(clientX - from.x, clientY - from.y) >= 1 || !isTrusted;

const isOff = (item: TileItem): boolean => item.disabled !== undefined && item.disabled !== false;

/** How many columns a grid has as laid out: its computed tracks, else the tiles of its first row, else one row. */
export function columnsOf(grid: HTMLElement, count: number): number {
  const tracks = grid.ownerDocument.defaultView?.getComputedStyle?.(grid).gridTemplateColumns ?? '';
  const n = tracks && tracks !== 'none' ? tracks.trim().split(/\s+(?![^(]*\))/).length : 0;
  if (n > 0 && !/repeat\(/.test(tracks)) return n;
  const cells = Array.from(grid.children) as HTMLElement[];
  const top = cells[0]?.offsetTop ?? 0;
  const first = cells.filter((cell) => cell.offsetTop === top).length;
  return cells.length && cells.some((cell) => cell.offsetTop !== top) ? Math.max(1, first) : Math.max(1, count);
}

export function Tiles(props: TilesProps): JSX.Element {
  const { items, label, columns, ratio, preview = false, hint = true, loading, ref } = props;
  const id = useId();
  const [own, setOwn] = useState(props.defaultValue ?? '');
  // Drawn, and begun from: the value given, or inside <HoldCommits> a commit of ours the application has not applied
  // yet (commit-hold.ts), so a second gesture begins where the first ended however late the store applies it.
  const kept = useCommitHold<string>(() => root.current?.ownerDocument.defaultView);
  const given = props.value === undefined ? own : kept.read(props.value);
  // While arrows are held, the tile they have reached: drawn chosen, committed at their release.
  const [stepAt, setStepAt] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const value = stepAt ?? given;
  const root = useRef<HTMLDivElement | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  usePageTheme();
  const [resting, setResting] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const showing = useRef<Showing | null>(null);
  // While a key moves the choice, the focus it gives is not a rest.
  const moving = useRef(false);
  const pointerIn = useRef(false);
  const lastPointer = useRef<string>('mouse');
  /** The pointer is on a tile, came to it at this place, and has not moved since: a tile that comes under a pointer that
   *  lies still (the list scrolls, a search takes others away) is not rested on. */
  const came = useRef<Point | null>(null);
  const latest = useRef({ props, value: given });
  latest.current = { props, value: given };

  /** Sends one commit (held when the application is silent), and moves an uncontrolled choice itself. */
  const send = (tileId: string, from: string, gesture: string): unknown => {
    const p = latest.current.props;
    if (p.value === undefined) setOwn(tileId);
    kept.keep({ value: tileId, from });
    const result = p.onCommit({ value: tileId, from, gesture, label: p.label });
    kept.answer(result);
    // Inside <HoldCommits> the commit is drawn at once, before a store that applies it late answers.
    if (kept.inside) redraw((n) => n + 1);
    return result;
  };

  const say = (next: Showing | null): void => {
    showing.current = next;
    setShown(next ? next.shown : null);
  };
  const rest = (tileId: string): void => {
    const { props: p, value: v } = latest.current;
    const item = p.items.find((i) => i.id === tileId);
    if (!p.preview || !item || isOff(item)) return;
    const now = showing.current;
    if (!now) {
      if (tileId === v) return;
      steps.settle();
      const started = { gesture: nextGesture('rest'), from: v, back: kept.start(v), shown: tileId };
      say(started);
      p.onInput?.(tileId, started.gesture);
      return;
    }
    if (now.shown === tileId) return;
    say({ ...now, shown: tileId });
    p.onInput?.(tileId, now.gesture);
  };
  const leave = (): void => {
    const now = showing.current;
    if (!now) return;
    say(null);
    latest.current.props.onCancel?.(now.back(), now.gesture);
  };
  const choose = (tileId: string, kind: 'set' | 'key'): void => {
    steps.settle();
    const { props: p, value: v } = latest.current;
    const now = showing.current;
    const from = now ? now.from : v;
    if (now) say(null);
    if (tileId === from) {
      if (now) p.onCancel?.(now.back(), now.gesture);
      return;
    }
    send(tileId, from, now ? now.gesture : nextGesture(kind));
  };

  // Arrows: a press, a held arrow's repeats, or arrows held together are one gesture (key-steps.ts): each step is an
  // input (the tile reached is drawn chosen and takes focus), the commit comes at the last release, Esc takes it back.
  const steps = useMemo(
    () =>
      keySteps<string>(() => ({
        input: (tileId, gesture) => {
          setStepAt(tileId);
          focusTile(tileId);
          latest.current.props.onInput?.(tileId, gesture);
        },
        commit: (c) => {
          setStepAt(null);
          const p = latest.current.props;
          if (p.value === undefined) setOwn(c.value);
          return p.onCommit({ ...c, label: p.label });
        },
        cancel: (from, gesture) => {
          setStepAt(null);
          focusTile(from);
          latest.current.props.onCancel?.(from, gesture);
        },
        label: () => latest.current.props.label,
        hold: kept,
      })),
    [],
  );
  const focusTile = (tileId: string): void => {
    const el = Array.from(grid.current?.querySelectorAll<HTMLElement>('[data-tile]') ?? []).find((t) => t.getAttribute('data-tile') === tileId);
    if (!el || el.ownerDocument.activeElement === el) return;
    moving.current = true;
    el.focus();
    moving.current = false;
  };

  // A preview still showing as the part goes away is taken back, and so is what arrows still held have reached.
  useEffect(
    () => () => {
      leave();
      steps.cancel();
    },
    [],
  );
  // And so is one whose tile has gone (a search that no longer finds it).
  useEffect(() => {
    if (showing.current && !items.some((item) => item.id === showing.current?.shown)) leave();
  }, [items]);
  // While a preview shows, Esc takes it back wherever focus is, unless a layer above the part answers Esc.
  useEscWhileShown(shown !== null, root, leave);
  // A finger's preview ends with a tap outside the grid.
  useEffect(() => {
    if (shown === null) return;
    const doc = root.current?.ownerDocument;
    if (!doc) return;
    const outside = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !grid.current?.contains(event.target)) leave();
    };
    doc.addEventListener('pointerdown', outside, true);
    return () => doc.removeEventListener('pointerdown', outside, true);
  }, [shown !== null]);

  // Which tiles are seen: watched only when a picture asks.
  const asks = items.some((item) => typeof item.picture === 'function');
  useEffect(() => {
    const el = grid.current;
    if (!asks || !el) return;
    const stops = (Array.from(el.querySelectorAll('[data-tile]')) as HTMLElement[]).map((tile) =>
      watchNear(tile, 0, (near) => {
        const tileId = tile.getAttribute('data-tile') ?? '';
        setSeen((now) => {
          if (near === now.has(tileId)) return now;
          const next = new Set(now);
          if (near) next.add(tileId);
          else next.delete(tileId);
          return next;
        });
      }),
    );
    return () => {
      for (const stop of stops) stop();
    };
  }, [asks, items.map((item) => item.id).join('\n')]);

  const usable = items.filter((item) => !isOff(item));
  const stop = usable.find((item) => item.id === value)?.id ?? usable[0]?.id;

  /** Where `key` goes from the tile `fromId` in the grid as laid out; a held arrow (`repeat`) stops at the grid's ends
   *  rather than wrapping, so a held key comes to rest. Undefined when it goes nowhere. */
  const stepFrom = (fromId: string, key: string, repeat: boolean): string | undefined => {
    const list = latest.current.props.items;
    const index = list.findIndex((item) => item.id === fromId);
    if (index < 0 || !grid.current) return undefined;
    const rtl = isRtl(grid.current);
    const cols = latest.current.props.columns ?? columnsOf(grid.current, list.length);
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let target: number | undefined;
    const usableAt = (i: number): boolean => i >= 0 && i < list.length && !isOff(list[i]!);
    if (key === forward || key === back) {
      const by = key === forward ? 1 : -1;
      for (let step = 1; step <= list.length; step += 1) {
        const i = index + by * step;
        if (repeat && (i < 0 || i >= list.length)) break;
        const at = (i + list.length * step) % list.length;
        if (usableAt(at)) {
          target = at;
          break;
        }
      }
    } else if (key === 'ArrowDown' || key === 'ArrowUp') {
      const by = key === 'ArrowDown' ? cols : -cols;
      for (let i = index + by; i >= 0 && i < list.length; i += by) {
        if (usableAt(i)) {
          target = i;
          break;
        }
      }
      // The row below is shorter than this column: the last tile, so every tile can be reached by ↓.
      if (target === undefined && by > 0 && Math.floor(index / cols) < Math.floor((list.length - 1) / cols)) {
        for (let i = list.length - 1; i > index; i -= 1) {
          if (usableAt(i)) {
            target = i;
            break;
          }
        }
      }
    } else if (key === 'Home' || key === 'End') {
      const order = key === 'Home' ? list.map((_, i) => i) : list.map((_, i) => list.length - 1 - i);
      target = order.find(usableAt);
    }
    return target === undefined || target === index ? undefined : list[target]!.id;
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    steps.heed(event);
    keepPressKeys(event);
    if (event.key === 'Escape') {
      if (steps.cancel()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!showing.current) return;
      event.preventDefault();
      event.stopPropagation();
      leave();
      return;
    }
    const at = (event.target as Element).closest?.('[data-tile]')?.getAttribute('data-tile');
    if (!at || event.metaKey || event.ctrlKey || event.altKey) return;
    if (ARROWS.has(event.key)) {
      event.preventDefault();
      // A preview the pointer left showing gives way to the keys.
      leave();
      const key = event.key;
      const begin = latest.current.value;
      // The first press of a run steps from the tile in hand; later ones (and repeats) from where the run has got to.
      const going = steps.live();
      // A fresh press that goes nowhere (↓ from the last row) is no gesture at all.
      if (!going && stepFrom(at, key, event.repeat) === undefined) return;
      steps.step(key, begin, (now) => stepFrom(going ? now : at, key, event.repeat) ?? now, event.repeat);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      steps.settle();
      const next = stepFrom(at, event.key, false);
      if (next === undefined) return;
      choose(next, 'key');
      focusTile(next);
    }
  };

  const tiles = (loading ?? 0) > 0
    ? Array.from({ length: loading! }, (_, i) =>
        createElement('div', { key: `s${i}`, className: 'pu-tiles__tile pu-tiles__tile--coming', 'aria-hidden': true },
          createElement('span', { className: 'pu-tiles__picture pu-skeleton' }),
          createElement('span', { className: 'pu-tiles__name pu-skeleton' }),
        ),
      )
    : items.map((item) => {
        const off = isOff(item);
        const chosen = item.id === value;
        const reason = typeof item.disabled === 'string' ? item.disabled : undefined;
        const aboutId = item.about || reason ? `${id}-${item.id}-about` : undefined;
        const state: TileState = { seen: seen.has(item.id), resting: resting === item.id, chosen };
        const picture = typeof item.picture === 'function' ? item.picture(state) : item.picture;
        const comeTo = ({ nativeEvent }: ReactPointerEvent): void => {
          if (!came.current || !hasMoved(nativeEvent, came.current)) return;
          came.current = null;
          setResting(item.id);
          rest(item.id);
        };
        const tile = createElement(
          'button',
          {
            type: 'button',
            role: 'radio',
            className: 'pu-tiles__tile',
            'data-tile': item.id,
            'data-state': off ? 'disabled' : chosen ? 'chosen' : shown === item.id ? 'shown' : 'rest',
            'aria-checked': chosen,
            'aria-disabled': off || undefined,
            'aria-describedby': aboutId,
            tabIndex: item.id === stop ? 0 : -1,
            onPointerDown: (event: ReactPointerEvent) => {
              lastPointer.current = event.pointerType;
            },
            onPointerEnter: (event: ReactPointerEvent) => {
              came.current = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
              comeTo(event);
            },
            onPointerMove: comeTo,
            onPointerLeave: () => setResting((now) => (now === item.id ? null : now)),
            onFocus: (event: { currentTarget: Element }) => {
              setResting(item.id);
              if (moving.current) return;
              let byKeys = false;
              try {
                byKeys = event.currentTarget.matches(':focus-visible');
              } catch {
                byKeys = false;
              }
              if (byKeys) rest(item.id);
            },
            onBlur: () => setResting((now) => (now === item.id ? null : now)),
            onClick: () => {
              if (off) return;
              const p = latest.current.props;
              // A finger has no rest: with preview its first tap shows the tile, a second tap on it chooses it.
              if (p.preview && (lastPointer.current === 'touch' || touch) && showing.current?.shown !== item.id && item.id !== latest.current.value) {
                rest(item.id);
                return;
              }
              choose(item.id, 'set');
            },
          },
          createElement(
            'span',
            { className: 'pu-tiles__picture', 'data-empty': picture === undefined || picture === null || undefined },
            picture ?? createElement('span', { className: 'pu-tiles__word', 'aria-hidden': true }, item.name),
          ),
          createElement('span', { className: 'pu-tiles__name' }, item.name),
          aboutId ? createElement('span', { id: aboutId, hidden: true }, [reason, item.about].filter(Boolean).join('. ')) : null,
        );
        return createElement(Tooltip, { key: item.id, label: item.name, ...(reason || item.about ? { more: reason ?? item.about } : {}), kind: 'label', ...(hint ? {} : { open: false }), children: tile });
      });

  return createElement(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, ref),
      className: 'pu-tiles',
      [PREVIEWS]: preview ? '' : undefined,
      'data-touch': touch || undefined,
      style: {
        ...(columns ? { '--pu-tiles-cols': String(columns) } : {}),
        ...(ratio ? { '--pu-tiles-ratio': String(ratio) } : {}),
      } as Record<string, string>,
    },
    createElement(
      'div',
      {
        ref: grid,
        role: 'radiogroup',
        'aria-label': label,
        'aria-busy': (loading ?? 0) > 0 || undefined,
        className: 'pu-tiles__grid',
        'data-columns': columns ? 'fixed' : undefined,
        onKeyDown,
        onPointerEnter: () => {
          pointerIn.current = true;
        },
        onPointerLeave: (event: ReactPointerEvent) => {
          pointerIn.current = false;
          if (event.pointerType !== 'touch') leave();
        },
        onKeyUp: (event: ReactKeyboardEvent<HTMLDivElement>) => {
          steps.heed(event);
          steps.release(event.key);
          keepPressKeys(event);
        },
        onBlur: (event: { relatedTarget: EventTarget | null }) => {
          const to = event.relatedTarget as Node | null;
          if (!(to && grid.current?.contains(to))) steps.leave();
          if (!pointerIn.current && !(to && grid.current?.contains(to)) && lastPointer.current !== 'touch') leave();
        },
      },
      tiles,
    ),
  );
}
