'use client';
// KeyPopover: a key's value, its moment and how it arrives, in a popover beside the key. Opened by a double-click or
// ↵ on a chosen key (the Timeline opens it by itself). Each control commits as it changes, as one step of the
// consumer's history; closing commits nothing. Several chosen keys share it: Value says Mixed when they differ.
import { createElement as h, useEffect, useMemo, useRef, type JSX, type ReactNode, type RefObject } from 'react';
import type { Ease, Key, KeyMove } from '../time/types.ts';
import { namedRow, useTimelineWords, type TimelineMessages } from './timeline-messages.ts';
import { useEaseWords } from './use-ease-words.ts';
import { EaseGlyph } from './ease-glyph.ts';
import type { Anchor } from './parts.ts';
import { pressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { Popover } from './popover.ts';
import { Sheet, type Detent } from './sheet.ts';
import { clamp, onFrame, seconds } from './timeline-math.ts';
import { useRows, useTimeline, type TrackRow } from './timeline-context.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

/** What a part that picks an easing is handed in the popover: the easing the keys arrive with (null when they differ). */
export type KeyEasingSlot = { ease: Ease | null; onPick(ease: Ease): void; onPreview(ease: Ease | null): void };

export type KeyPopoverProps = {
  /** The row and the keys it shows; several keys share it. */
  row: string;
  keys: readonly string[];
  open: boolean;
  onOpenChange(open: boolean): void;
  /** Beside the first key by default. */
  anchor?: Anchor;
  /** Inside a Timeline: its onKeysCommit. */
  onCommit?(c: Commit<readonly KeyMove[]>): void;
  /**
   * What stands under Arrives in place of the six quick picks: an EaseRow, an EaseLibrary or a control of your own.
   */
  easing?: (slot: KeyEasingSlot) => ReactNode;
};

/** The six easings a key is most often given, in their stored spellings, named by the timeline's words. */
const QUICK: readonly { id: keyof TimelineMessages['picks']; preset: string; ease: Ease }[] = [
  { id: 'linear', preset: 'linear', ease: 'linear' },
  { id: 'out', preset: 'out', ease: 'out' },
  { id: 'in', preset: 'in', ease: 'in' },
  { id: 'inOut', preset: 'in-out', ease: 'in-out' },
  { id: 'hold', preset: 'hold', ease: 'hold' },
  { id: 'spring', preset: 'spring-bouncy', ease: 'spring(0.6, 0.3)' },
];

export function KeyPopover(props: KeyPopoverProps): JSX.Element | null {
  const tl = useTimeline();
  // (Its row is asked for by its id: it is drawn again as the rows change.)
  useRows();
  const words = useTimelineWords();
  const easeWords = useEaseWords();
  const { open, onOpenChange, easing } = props;
  const row = tl?.rowOf(props.row);
  const track = row?.kind === 'track' ? (row as TrackRow) : undefined;
  const keys = useMemo<Key[]>(() => (track ? props.keys.map((id) => track.keys.find((k) => k.id === id)).filter((k): k is Key => k !== undefined).sort((a, b) => a.t - b.t) : []), [track, props.keys]);
  const own = useRef<HTMLElement | null>(null);
  // Under a finger it is a sheet fitted to its content, and its values open the dial (as every value row does there).
  const touch = useTouchScope(() => tl?.root() ?? null);
  // The sheet moves focus in as it opens; its rows then take their touch form, and the field that had focus is gone:
  // once they have, focus goes to the first control of the sheet if it is no longer in it.
  const sheetRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sheetRef.current;
    if (!touch || !open || !el) return;
    const view = el.ownerDocument.defaultView;
    const frame = view?.requestAnimationFrame(() => {
      if (el.contains(el.ownerDocument.activeElement)) return;
      el.querySelector<HTMLElement>('.pu-sheet__body button, .pu-sheet__body [tabindex="0"], .pu-sheet__body input')?.focus({ preventScroll: true });
    });
    return () => {
      if (frame !== undefined) view?.cancelAnimationFrame(frame);
    };
  }, [touch, open]);
  if (!tl || !track || !keys.length) return null;
  const first = keys[0]!;
  const fps = tl.fps;
  const length = tl.length;
  const rowName = namedRow(track, words);
  const mixed = keys.some((k) => k.v !== first.v);
  const sameEase = keys.every((k) => k.ease === first.ease) ? first.ease : null;

  // Written whole, as the Timeline writes its own; to the consumer's onCommit when one is given here. A value's or a
  // time's commit carries the gesture of its inputs, so they are one gesture and its one commit; an easing pressed
  // ends the preview of the one rested on first.
  const commit = (moves: KeyMove[], label: string, kind: 'type' | 'menu', gesture?: string): void => tl.commitKeys(moves, label, kind, props.onCommit, gesture);
  const setValue = (v: number): KeyMove[] => keys.map((k) => ({ row: track.id, key: k.id, t: k.t, v }));
  const shift = (to: number): KeyMove[] => {
    let by = onFrame(to, fps) - first.t;
    const lo = Math.min(...keys.map((k) => k.t));
    const hi = Math.max(...keys.map((k) => k.t));
    by = clamp(by, -lo, length - hi);
    return keys.map((k) => ({ row: track.id, key: k.id, t: onFrame(k.t + by, fps) }));
  };
  const easeAll = (ease: Ease): KeyMove[] => keys.map((k) => ({ row: track.id, key: k.id, t: k.t, ease }));
  // Without a commit to send to, the popover only shows: its fields are off and a rest on an easing sends nothing.
  const readOnly = !props.onCommit && !tl.editable;
  const slot: KeyEasingSlot = {
    ease: sameEase,
    onPick: (ease) => !readOnly && commit(easeAll(ease), words.easing, 'menu'),
    onPreview: (ease) => !readOnly && tl.previewKeys(ease === null ? null : easeAll(ease)),
  };

  const anchor: Anchor =
    props.anchor ??
    ({
      get current() {
        const root = tl.root();
        const found = root ? [...root.querySelectorAll<HTMLElement>('[data-pu-key]')].find((el) => el.getAttribute('data-pu-key') === first.id) : undefined;
        own.current = found ?? root;
        return own.current;
      },
    } as RefObject<HTMLElement | null>);

  const head = h(
    'span',
    { className: 'pu-keypopover__head' },
    h('span', { className: 'pu-keypopover__row' }, keys.length > 1 ? words.keyframes(keys.length) : rowName),
    h('span', { className: 'pu-keypopover__at' }, keys.length > 1 ? rowName : `${seconds(first.t)} ${words.secondsShort}`),
  );
  const picks = easing
    ? easing(slot)
    : h(
        'div',
        { className: 'pu-keypopover__picks', role: 'group', 'aria-label': words.arrives },
        QUICK.map(({ id, preset, ease }) =>
          h(
            'button',
            {
              key: id,
              type: 'button',
              className: 'pu-keypopover__pick',
              ...pressKeys,
              // A preset's name as the easing parts say it (a translation of theirs reaches here), else the timeline's.
              'aria-label': easeWords.easeNames[preset] ?? words.picks[id],
              'aria-pressed': sameEase === ease,
              disabled: readOnly,
              onPointerEnter: () => slot.onPreview(ease),
              onPointerLeave: () => slot.onPreview(null),
              onFocus: () => slot.onPreview(ease),
              onBlur: () => slot.onPreview(null),
              onClick: () => slot.onPick(ease),
            },
            // The easing parts' own glyph, as their library's quick picks draw it.
            h(EaseGlyph, { ease, run: false }),
          ),
        ),
      );

  const content = h(
      'div',
      { className: 'pu-keypopover', 'data-pu-keypopover': '' },
      h(ValueRow, {
        label: words.value,
        value: first.v,
        // A keyframe has no value of its own to go back to: of several that differ, a reset to the first one's would make
        // them all the first.
        resetValue: NaN,
        step: Math.abs(first.v) >= 10 ? 1 : 0.01,
        mixed,
        disabled: readOnly,
        ...(track.unit ? { unit: track.unit } : {}),
        ...(track.format ? { format: track.format } : {}),
        menu: false,
        onInput: (v: number, gesture: string) => tl.previewKeys(setValue(v), gesture),
        onCancel: () => tl.previewKeys(null),
        onCommit: (c: Commit<number>) => commit(setValue(c.value), words.keyValue, 'type', c.gesture),
      }),
      h(ValueRow, {
        label: words.time,
        value: first.t,
        resetValue: first.t,
        step: 1 / fps,
        precision: 3,
        min: 0,
        max: length,
        unit: 's',
        units: { f: 1 / fps },
        disabled: readOnly,
        menu: false,
        // A time scrubbed, dialled or stepped is drawn on the timeline as it changes (the keys go where it puts them).
        onInput: (t: number, gesture: string) => tl.previewKeys(shift(t), gesture),
        onCancel: () => tl.previewKeys(null),
        onCommit: (c: Commit<number>) => commit(shift(c.value), words.keyTime, 'type', c.gesture),
      }),
      h('div', { className: 'pu-keypopover__arrives' }, h('span', { className: 'pu-keypopover__label' }, words.arrives), picks),
      );
  const name = words.keyOf(rowName, keys.length, seconds(first.t));
  const close = (next: boolean): void => {
    if (!next) tl.previewKeys(null);
    onOpenChange(next);
  };
  if (touch)
    return h(Sheet, {
      modal: true,
      closable: true,
      detents: ['fit'],
      detent: open ? 'fit' : 'closed',
      onDetent: (d: Detent | 'closed') => d === 'closed' && close(false),
      title: keys.length > 1 ? `${words.keyframes(keys.length)} · ${rowName}` : `${rowName} · ${seconds(first.t)} ${words.secondsShort}`,
      label: name,
      done: false,
      ref: sheetRef,
      children: content,
    });
  return h(Popover, { label: name, title: head, open, onOpenChange: close, anchor, side: 'bottom', align: 'center', children: content });
}
