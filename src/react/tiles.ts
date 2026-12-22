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
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useTouchScope } from './density.ts';
import { isRtl } from './float.ts';
import { nextGesture } from './gesture.ts';
import { watchNear } from './live-limit.ts';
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
    /** Tiles still coming: drawn as that many skeleton tiles. */
    loading?: number;
    ref?: Ref<HTMLDivElement>;
  };

/** A preview in hand: its gesture, the value before it, and the tile shown now. */
type Showing = { gesture: string; from: string; shown: string };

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
  const { items, label, columns, ratio, preview = false, loading, ref } = props;
  const id = useId();
  const [own, setOwn] = useState(props.defaultValue ?? '');
  const value = props.value ?? own;
  const root = useRef<HTMLDivElement | null>(null);
  const grid = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const [resting, setResting] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const showing = useRef<Showing | null>(null);
  // While a key moves the choice, the focus it gives is not a rest.
  const moving = useRef(false);
  const pointerIn = useRef(false);
  const lastPointer = useRef<string>('mouse');
  const latest = useRef({ props, value });
  latest.current = { props, value };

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
      const started = { gesture: nextGesture('rest'), from: v, shown: tileId };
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
    latest.current.props.onCancel?.(now.from, now.gesture);
  };
  const choose = (tileId: string, kind: 'set' | 'key'): void => {
    const { props: p, value: v } = latest.current;
    const now = showing.current;
    const from = now ? now.from : v;
    if (now) say(null);
    if (tileId === from) {
      if (now) p.onCancel?.(now.from, now.gesture);
      return;
    }
    if (p.value === undefined) setOwn(tileId);
    p.onCommit({ value: tileId, from, gesture: now ? now.gesture : nextGesture(kind), label: p.label });
  };

  // A preview still showing as the part goes away is taken back.
  useEffect(() => () => leave(), []);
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
  const tileOf = (tileId: string): HTMLElement | null =>
    (Array.from(grid.current?.querySelectorAll<HTMLElement>('[data-tile]') ?? []).find((el) => el.getAttribute('data-tile') === tileId) ?? null);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      if (!showing.current) return;
      event.preventDefault();
      event.stopPropagation();
      leave();
      return;
    }
    const at = (event.target as Element).closest?.('[data-tile]')?.getAttribute('data-tile');
    const index = items.findIndex((item) => item.id === at);
    if (index < 0 || !grid.current) return;
    const rtl = isRtl(grid.current);
    const cols = columns ?? columnsOf(grid.current, items.length);
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let target: number | undefined;
    const usableAt = (i: number): boolean => i >= 0 && i < items.length && !isOff(items[i]!);
    if (event.key === forward || event.key === back) {
      const by = event.key === forward ? 1 : -1;
      for (let step = 1; step <= items.length; step += 1) {
        const i = (index + by * step + items.length * step) % items.length;
        if (usableAt(i)) {
          target = i;
          break;
        }
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const by = event.key === 'ArrowDown' ? cols : -cols;
      for (let i = index + by; i >= 0 && i < items.length; i += by) {
        if (usableAt(i)) {
          target = i;
          break;
        }
      }
      // The row below is shorter than this column: the last tile, so every tile can be reached by ↓.
      if (target === undefined && by > 0 && Math.floor(index / cols) < Math.floor((items.length - 1) / cols)) {
        for (let i = items.length - 1; i > index; i -= 1) {
          if (usableAt(i)) {
            target = i;
            break;
          }
        }
      }
    } else if (event.key === 'Home' || event.key === 'End') {
      const list = event.key === 'Home' ? items.map((_, i) => i) : items.map((_, i) => items.length - 1 - i);
      target = list.find(usableAt);
    } else return;
    event.preventDefault();
    if (target === undefined || target === index) return;
    const next = items[target]!.id;
    choose(next, 'key');
    moving.current = true;
    tileOf(next)?.focus();
    moving.current = false;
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
              if (event.pointerType === 'touch') return;
              setResting(item.id);
              rest(item.id);
            },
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
        return createElement(Tooltip, { key: item.id, label: item.name, ...(reason || item.about ? { more: reason ?? item.about } : {}), kind: 'label', children: tile });
      });

  return createElement(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, ref),
      className: 'pu-tiles',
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
        onBlur: (event: { relatedTarget: EventTarget | null }) => {
          const to = event.relatedTarget as Node | null;
          if (!pointerIn.current && !(to && grid.current?.contains(to)) && lastPointer.current !== 'touch') leave();
        },
      },
      tiles,
    ),
  );
}
