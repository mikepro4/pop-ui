'use client';
// A marker's popover, beside its flag (a sheet under a finger): its name, its moment, how long it is and its colour, and
// the bin. Each field is a commit as it changes; closing commits nothing. ↵ in the name keeps it and is done, so a new
// marker is named without leaving the keys.
import { createElement as h, useEffect, useRef, type FocusEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { Button } from './button.ts';
import { isComposed } from './composed.ts';
import { useTouchScope } from './density.ts';
import { IconButton } from './icon-button.ts';
import { hued, longest, madeLong, momentOf, type Marker } from './markers-model.ts';
import type { MomentsMessages } from './moments-messages.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { Popover } from './popover.ts';
import { guardHeldKey } from './second-press.ts';
import { Swatch } from './swatch.ts';
import { TextField } from './text-field.ts';
import { timeGlyph } from './time-glyphs.ts';
import { seconds } from './timeline-math.ts';
import type { Commit } from './types.ts';
import { ValueRow } from './value-row.ts';

/** The field a popover opens at. */
export type MarkerField = 'name' | 'time' | 'long' | 'hue';

export type MarkerPopoverProps = {
  /** The marker it shows; null while it is closed. */
  marker: Marker | null;
  field: MarkerField;
  /** The field was asked for: under a finger too the name takes the keyboard, and the phone's comes up. */
  asked: boolean;
  fps: number;
  length: number;
  words: MomentsMessages;
  /** Its flag; and where the scope is read. */
  anchor(): HTMLElement | null;
  root(): HTMLElement | null;
  /** A move of a field's gesture, its end, and its cancel. The end is false when nothing came of it. */
  input(to: (marker: Marker) => Marker, gesture: string, label: string): void;
  commit(to: (marker: Marker) => Marker, gesture: string | undefined, label: string): boolean;
  cancel(gesture: string): void;
  /** Whether something of it is changed and neither kept nor taken back. */
  busy(): boolean;
  remove(): void;
  close(): void;
};

const HUES = [undefined, 1, 2, 3, 4, 5, 6, 7] as const;

/** What of a field takes the keyboard. */
const STOPS: Record<MarkerField, string> = {
  name: '[data-pu-field="name"] input',
  time: '[data-pu-field="time"] :is(input, button)',
  long: '[data-pu-field="long"] :is(input, button)',
  hue: '[data-pu-field="hue"] [aria-checked="true"]',
};

/** Its fields: they begin anew for each marker. */
function Fields(props: MarkerPopoverProps & { marker: Marker; touch: boolean; home: RefObject<HTMLDivElement | null> }): JSX.Element {
  const { marker, fps, length, words, touch, home } = props;
  const frame = 1 / fps;
  const named = useRef<HTMLInputElement | null>(null);
  const chosen = useRef(false);
  // The rows take their touch form once their scope is known, and what had the keyboard goes with the form they had: it
  // goes back to the field asked for, else to the first.
  useEffect(() => {
    const el = home.current;
    const view = el?.ownerDocument.defaultView;
    if (!touch || !el || !view) return;
    const wait = view.requestAnimationFrame(() => {
      const active = el.ownerDocument.activeElement;
      if (active === null || active === el.ownerDocument.body) el.querySelector<HTMLElement>(STOPS[props.field])?.focus({ preventScroll: true });
    });
    return () => view.cancelAnimationFrame(wait);
  }, [touch]);
  // Another field asked for while it is open takes the keyboard. (As it opens, the popover itself sees to that.)
  const at$ = useRef(props.field);
  useEffect(() => {
    if (at$.current === props.field) return;
    at$.current = props.field;
    home.current?.querySelector<HTMLElement>(STOPS[props.field])?.focus({ preventScroll: true });
  }, [props.field]);
  /** The marker with its moment, or its length, at a number of a field; each on a frame, inside the length shown. */
  const at = (t: number) => (m: Marker): Marker => ({ ...m, t: momentOf(t, fps, length) });
  const long = (n: number) => (m: Marker): Marker => madeLong(m, momentOf(n, fps, longest(m, length)));
  const name = (text: string) => (m: Marker): Marker => ({ ...m, name: text });
  const number = (field: 'time' | 'long', label: string, value: number, max: number, to: (n: number) => (m: Marker) => Marker, what: string) =>
    h(
      'div',
      { 'data-pu-field': field },
      h(ValueRow, {
        label,
        value,
        resetValue: field === 'long' ? 0 : value,
        changed: false,
        step: frame,
        precision: 3,
        min: 0,
        max,
        unit: 's',
        units: { f: frame },
        menu: false,
        onInput: (n: number, gesture: string) => props.input(to(n), gesture, what),
        onCancel: (_from: number, gesture: string) => props.cancel(gesture),
        onCommit: (c: Commit<number>) => props.commit(to(c.value), c.gesture, what),
      }),
    );
  return h(
    'div',
    {
      ref: home,
      className: 'pu-markerpopover',
      // Opened at its name, the name is chosen, so typing replaces it.
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (chosen.current || props.field !== 'name' || event.target !== named.current) return;
        chosen.current = true;
        named.current.select();
      },
      onKeyDownCapture: (event: ReactKeyboardEvent<HTMLElement>) => {
        // A key of an input method's is its own.
        if (event.target !== named.current || isComposed(event.nativeEvent)) return;
        if (event.key === 'Escape' && !props.busy()) {
          event.preventDefault();
          props.close();
        } else if (event.key === 'Enter' && !event.shiftKey) {
          // The field keeps what was typed as it hears the key; then it is done. No name is none to keep: the field has
          // the one it had, and stays.
          guardHeldKey(event.nativeEvent);
          if (named.current.value.trim() !== '') setTimeout(props.close, 0);
        }
      },
    },
    h(
      'div',
      { 'data-pu-field': 'name' },
      h(ValueRow.Custom, {
        label: words.markerName,
        menu: false,
        children: h(TextField, {
          ref: named,
          label: words.markerName,
          value: marker.name,
          expand: false,
          spellCheck: false,
          autoComplete: 'off',
          onInput: (text: string, gesture: string) => props.input(name(text), gesture, words.renameMarker),
          onCancel: (_from: string, gesture: string) => props.cancel(gesture),
          // A marker is told by its name, so it always has one.
          onCommit: (c: Commit<string>) => {
            const text = c.value.trim();
            if (text) return props.commit(name(text), c.gesture, words.renameMarker);
            props.cancel(c.gesture);
            return false;
          },
        }),
      }),
    ),
    number('time', words.markerTime, marker.t, length, at, words.moveMarker),
    number('long', words.markerLength, marker.long ?? 0, longest(marker, length), long, words.lengthenMarker),
    h(
      'div',
      { 'data-pu-field': 'hue' },
      h(ValueRow.Custom, {
        label: words.markerColour,
        menu: false,
        stacked: true,
        children: h(
          'div',
          { className: 'pu-markerpopover__hues', role: 'radiogroup', 'aria-label': words.markerColour },
          HUES.map((hue) =>
            h(Swatch, {
              key: hue ?? 0,
              kind: 'radio',
              shape: 'circle',
              value: hue === undefined ? 'transparent' : `var(--pu-kind-${hue})`,
              label: hue === undefined ? words.noHue : words.hues[hue],
              chosen: marker.hue === undefined ? hue === undefined : Number(marker.hue) === hue,
              onPress: () => void props.commit((m) => hued(m, hue), undefined, words.colourMarker),
            }),
          ),
        ),
      }),
    ),
    touch ? h(Button, { tone: 'danger', wide: true, icon: timeGlyph('delete'), onClick: props.remove, children: words.deleteMarker }) : null,
  );
}

export function MarkerPopover(props: MarkerPopoverProps): JSX.Element | null {
  const { marker, field, words } = props;
  const touch = useTouchScope(props.root);
  const home = useRef<HTMLDivElement | null>(null);
  // Closed, it is still seen for a moment, on its way out: with the marker it had.
  const shown = useRef<Marker | null>(null);
  const now = marker ?? shown.current;
  useBrowserLayoutEffect(() => {
    if (marker) shown.current = marker;
  });
  if (!now) return null;
  const stop: RefObject<HTMLElement | null> = {
    get current() {
      return home.current?.querySelector<HTMLElement>(STOPS[field]) ?? null;
    },
  };
  return h(Popover, {
    label: words.markerAt(now.name, seconds(now.t)),
    title: touch
      ? words.marker
      : h('span', { className: 'pu-markerpopover__head' }, h('span', { className: 'pu-markerpopover__title' }, words.marker), h(IconButton, { icon: timeGlyph('delete'), label: words.deleteMarker, tone: 'danger', onClick: props.remove })),
    open: marker !== null,
    onOpenChange: (open: boolean) => {
      if (!open) props.close();
    },
    anchor: {
      get current() {
        return props.anchor();
      },
    } as RefObject<HTMLElement | null>,
    side: 'bottom',
    align: 'start',
    initialFocus: touch && field === 'name' && !props.asked ? 'first' : stop,
    children: h(Fields, { ...props, key: now.id, marker: now, touch, home }),
  });
}
