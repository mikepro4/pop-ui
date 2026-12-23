'use client';
// The one colour picker, never the browser's own: the consumer's named colours first, then the colours in use and the
// recent, the field of strength and light with its hue strip, opacity, the code typed in any common spelling, the
// eyedropper, and the exact numbers in OKLCH. A popover beside its control at a desk; under a finger a sheet with the
// same field and three Dials whose scales are drawn in the colours they lead to; or in place, for a panel of its own.
//
// The sheet is not modal and stays while the picture is touched: its colour is seen there as it changes. The grabber,
// Done, Back and Esc close it, and so does another picker opened.
//
// A named colour pressed is one commit that keeps its id; any other change is a colour with no link, so a value follows
// a named colour only while it is exactly that one. What stands in it, and its gestures, are colour-panel.ts's.
import { createElement as h, useEffect, useRef, type JSX } from 'react';
import { useChoice, type Choice } from './choice.ts';
import { ColourPanel } from './colour-panel.ts';
import { useColourMessages } from './colour-messages.ts';
import { useTouchScope } from './density.ts';
import { usePalette, type LinkedColour, type PaletteColour } from './palette-context.ts';
import { anchorElement, useBrowserLayoutEffect, type Align, type Anchor, type Side } from './parts.ts';
import { Popover } from './popover.ts';
import type { PickFromScreen } from './screen-pick.ts';
import type { Commit } from './types.ts';

/** What a picker offers, wherever it is opened from. */
export type ColourOffers = {
  /** The consumer's named colours; default the PaletteProvider's. */
  palette?: readonly PaletteColour[] | undefined;
  /** Colours already in use near it: the consumer's. */
  used?: readonly string[] | undefined;
  /** The last colours kept, newest first; left out, those kept through every picker of the page since it was opened. */
  recent?: readonly string[] | undefined;
  /** Opacity shown and kept. Default false. */
  alpha?: boolean | undefined;
  /** Several things chosen, with different colours: a pick sets them all. */
  mixed?: boolean | undefined;
  /** Pick from the screen: default the browser's EyeDropper where there is one; the consumer's own (from its picture,
   *  given a signal aborted when the pick is given up), or false. */
  pickFromScreen?: PickFromScreen | undefined;
};

export type ColourPickerProps = ColourOffers & {
  value: LinkedColour;
  onInput?(value: LinkedColour, gesture: string): void;
  onCommit(c: Commit<LinkedColour>): void;
  onCancel?(from: LinkedColour, gesture: string): void;
  open: boolean;
  onOpenChange(open: boolean): void;
  anchor?: Anchor;
  side?: Side;
  align?: Align;
  /** Drawn in place, not in a popover: for a panel of its own. */
  inline?: boolean;
  /** Its accessible name, and what its commits are called. Default messages.colour.colour. */
  label?: string;
};

/** How many colours Recent holds. */
export const RECENT_MOST = 8;
const NONE: readonly string[] = [];

/** The colours kept through the pickers of each page, newest first. */
const session = new WeakMap<Document, readonly string[]>();
export const recentColours = {
  of: (doc: Document | undefined): readonly string[] => (doc && session.get(doc)) || NONE,
  add(doc: Document, hex: string): void {
    session.set(doc, [hex, ...recentColours.of(doc).filter((one) => one !== hex)].slice(0, RECENT_MOST));
  },
  clear: (doc: Document): void => void session.delete(doc),
};

/** Under a finger a picker stays open while the picture is touched; one at a time in a page: another opened closes it. */
const staying = new WeakMap<Document, () => void>();

type ViewProps = ColourOffers &
  Pick<ColourPickerProps, 'onInput' | 'onCancel' | 'open' | 'onOpenChange' | 'side' | 'align' | 'inline'> & {
    choice: Choice<LinkedColour>;
    label: string;
    anchor?: Anchor | undefined;
    /** What the colour is of, where the same field is given one thing's and then another's (a gradient's stops): what
     *  stands in the picker, the colour before with it, begins anew with each. */
    subject?: string | undefined;
    /** Told the sheet it has become under a finger, once as it opens; what it answers is called as that closes. */
    onSheet?: ((sheet: HTMLElement) => () => void) | undefined;
    /** How far it stands from its anchor (px); left out, as every popover. */
    offset?: number | undefined;
  };

/** The picker over a value whose commits someone else holds (ColourPicker, ColourValue). */
export function PickerView(props: ViewProps): JSX.Element | null {
  const { choice, label, open, anchor, inline = false } = props;
  const around = usePalette();
  const root = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current ?? anchorElement(anchor) ?? (anchor && 'x' in anchor ? (anchor.from ?? null) : null));
  const page = (): Document | undefined => root.current?.ownerDocument ?? anchorElement(anchor)?.ownerDocument ?? (typeof document === 'undefined' ? undefined : document);
  const close = useRef(props.onOpenChange);
  close.current = props.onOpenChange;
  const stays = open && !inline && touch;
  useEffect(() => {
    const doc = page();
    if (!stays || !doc) return;
    const own = (): void => close.current(false);
    staying.get(doc)?.();
    staying.set(doc, own);
    const sheet = root.current?.closest<HTMLElement>('.pu-sheet');
    const over = sheet ? props.onSheet?.(sheet) : undefined;
    return () => {
      over?.();
      if (staying.get(doc) === own) staying.delete(doc);
    };
  }, [stays]);

  if (inline && !open) return null;
  const panel = h(ColourPanel, {
    key: props.subject,
    choice,
    onInput: props.onInput,
    onCancel: props.onCancel,
    palette: props.palette ?? around,
    used: props.used ?? NONE,
    recent: (props.recent ?? recentColours.of(page())).slice(0, RECENT_MOST),
    alpha: props.alpha ?? false,
    mixed: props.mixed ?? false,
    touch,
    pickFromScreen: props.pickFromScreen,
    named: inline ? label : undefined,
    onKept: (hex) => {
      const doc = page();
      if (doc) recentColours.add(doc, hex);
    },
    field,
    root,
  });
  if (inline) return panel;
  return h(Popover, {
    label,
    open,
    onOpenChange: (next: boolean) => {
      // A code or a number being typed is left as it closes, and leaving a field keeps what was typed in it.
      const at = next ? null : root.current?.ownerDocument.activeElement;
      if (at && at.localName === 'input' && root.current?.contains(at)) (at as HTMLElement).blur();
      props.onOpenChange(next);
    },
    ...(anchor ? { anchor } : {}),
    ...(props.side ? { side: props.side } : {}),
    ...(props.align ? { align: props.align } : {}),
    ...(props.offset === undefined ? {} : { offset: props.offset }),
    initialFocus: field,
    stays: 'sheet',
    children: panel,
  });
}

export function ColourPicker(props: ColourPickerProps): JSX.Element | null {
  const words = useColourMessages();
  const { value, onCommit, label = words.colour, ...rest } = props;
  const home = useRef<Element | null>(null);
  const choice = useChoice<LinkedColour>({ value, onCommit, label }, home);
  // What it stands beside says whether it is open, for the look of a control of the consumer's.
  const { anchor, open, inline } = props;
  useBrowserLayoutEffect(() => {
    const el = inline ? null : anchorElement(anchor);
    el?.setAttribute('data-state', open ? 'open' : 'closed');
    return () => el?.removeAttribute('data-state');
  }, [anchor, open, inline]);
  return h(PickerView, { ...rest, choice, label });
}
