'use client';
// EaseRow: an easing in a row, wherever one is held: its name, its picture (the control), the easing's own name and
// its numbers. A press opens the library (the consumer's, docked, or the row's own popover with the pad over the
// library; a sheet of tiles under a finger). A drag on the picture bends the curve by its feel: up stronger, down
// softer, right arrives, left leaves; many inputs, one commit, Esc takes it back. The keys bend it a step a press.
// During a drag the picture, the name and the numbers are drawn by ref; React draws its start and its end.
import {
  createElement as h,
  Fragment,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type Ref,
} from 'react';
import { PRESETS } from '../time/presets.ts';
import type { Ease } from '../time/types.ts';
import { announce } from './announce.ts';
import { BezierPad } from './bezier-pad.ts';
import { keepPressKeys } from './button.ts';
import { bendStart, bent, stepped, type BendStart } from './ease-bend.ts';
import { useCommitHold } from './commit-hold.ts';
import { readerOf } from './ease-draw.ts';
import { EaseGlyph, paintGlyph } from './ease-glyph.ts';
import { EaseLibrary, type EaseChoices, type EaseLibraryProps } from './ease-library.ts';
import { EASE_KEYS, copyText, easeLines, isKeys, isPlain, pasteEase } from './ease-menu.ts';
import { easeTitle, easeFigures } from './ease-words.ts';
import { nextGesture } from './gesture.ts';
import { keySteps } from './key-steps.ts';
import type { MenuEntry } from './menu.ts';
import { useEaseWords } from './use-ease-words.ts';
import { useMessages } from './messages-provider.ts';
import { joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { Popover } from './popover.ts';
import { densityAt, useTouchScope } from './density.ts';
import { guardLift, type LiftGuard } from './lift-guard.ts';
import { Sheet } from './sheet.ts';
import { Tooltip, type TooltipLine } from './tooltip.ts';
import type { Commit } from './types.ts';
import { keepTyped } from './typing.ts';
import { useLongPress } from './use-long-press.ts';
import { useLatest, usePointerDrag, type DragEngineOptions } from './use-pointer-drag.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, placeOf, useMenuPlace } from './value.ts';

export type EaseRowProps = EaseChoices & {
  /** The easings a team keeps, on a shelf of their own in the row's library, and what that shelf is called: as EaseLibrary's. */
  house?: EaseLibraryProps['house'];
  houseName?: string;
  /** Draft, and may still change. Of the library it opens, as EaseLibrary's: whether All holds those and the person's own too,
   *  and whether one press on a tile takes it. */
  ownInAll?: boolean;
  tapKeeps?: boolean;
  /** The row's name. Default the easing words' easing ("Easing"). */
  label?: string;
  ease: Ease;
  onInput?(ease: Ease, gesture: string): void;
  /** One gesture's end; see `ValueEvents.onCommit` (return `false` when you do not apply it). */
  onCommit(c: Commit<Ease>): void;
  onCancel?(from: Ease, gesture: string): void;
  /** A press opens the library here (the consumer docks it); left out, the row opens its own popover. */
  onOpenLibrary?(): void;
  /** The library it opened is open (aria-expanded). */
  open?: boolean;
  mixed?: boolean;
  disabled?: boolean | string;
  /** Its right-click menu: lines of yours in the place of its own; a function of its own lines, to add to them or leave some
   *  out; or none. */
  menu?: readonly MenuEntry[] | false | ((lines: readonly MenuEntry[]) => readonly MenuEntry[]);
  ref?: Ref<HTMLDivElement>;
};

export type EaseRowState = 'rest' | 'hover' | 'dragging' | 'focus' | 'mixed' | 'disabled';

/** Keeps a text node React drew in step with `text`: written by ref during a gesture, put right after every render. */
function useText(text: string) {
  const el = useRef<HTMLSpanElement | null>(null);
  useBrowserLayoutEffect(() => {
    const node = el.current;
    if (node && node.textContent !== text) node.textContent = text;
  });
  return el;
}

export function EaseRow(props: EaseRowProps): JSX.Element {
  const { mixed = false, disabled = false } = props;
  // Drawn, and begun from: the easing given, or a commit of the row's the application has not applied yet.
  const kept = useCommitHold<Ease>(() => root.current?.ownerDocument.defaultView);
  const ease = kept.read(props.ease);
  const messages = useMessages();
  const words = useEaseWords();
  const label = props.label ?? words.easing;
  const latest = useLatest(props);
  const nameId = useId();
  const off = Boolean(disabled);
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const titleOf = (one: Ease): string => easeTitle(one, words, PRESETS, [...(props.own ?? []), ...(props.house ?? [])]);
  const easeName = mixed ? messages.mixed : titleOf(ease);
  const numbers = mixed ? '' : easeFigures(ease, words);
  const read = useMemo(() => readerOf(), []);

  const root = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const button = useRef<HTMLButtonElement | null>(null);
  const glyph = useRef<HTMLSpanElement | null>(null);
  const nameText = useText(easeName);
  const numbersText = useText(numbers);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [, setSettled] = useState(0);
  const [ownOpen, setOwnOpen] = useState<'popover' | 'sheet' | null>(null);
  const menu = useMenuPlace();
  // With none, or none with a line in it, a hold, a right click and the menu keys are for what is round the row.
  const doc = (): Document | undefined => root.current?.ownerDocument;
  const ownLines = (): readonly MenuEntry[] => easeLines({ ease, words, doc, disabled: off, mixed, openLibrary: () => openLibrary(), set: (e) => commitSet(e), allows: props.allows });
  const lines: readonly MenuEntry[] = typeof props.menu === 'function' ? props.menu(ownLines()) : props.menu === false ? [] : (props.menu ?? ownLines());
  const noMenu = lines.length === 0;

  /** Draws an easing into the picture, the name and the numbers by ref; null draws the props again. */
  const paint = (next: Ease | null): void => {
    paintGlyph(glyph.current, next);
    const n = next === null ? easeName : titleOf(next);
    const nums = next === null ? numbers : easeFigures(next, words);
    if (nameText.current) nameText.current.textContent = n;
    if (numbersText.current) numbersText.current.textContent = nums;
  };
  const painter = useRef(paint);
  painter.current = paint;
  const say = (value: Ease): void => announce(words.easeSaid(titleOf(value), easeFigures(value, words)), doc());

  // -------------------------------------------------------------------------------------------- the bend
  const bend = useRef<{ from: Ease; back: () => Ease; start: BendStart; now: Ease } | null>(null);
  const travelled = useRef(false);
  /** The guard of a finger's lift that opened the sheet (its compatibility mouse events are kept from the page). */
  const lift = useRef<LiftGuard | null>(null);
  useEffect(() => () => lift.current?.off(), []);
  const bending: DragEngineOptions = {
    disabled: off || mixed,
    // A hold that was answered, by its own menu or by what is round it, bends nothing and opens no sheet as it lifts.
    onLapse: () => {},
    onStart: () => {
      const from = kept.read(latest.current.ease);
      bend.current = { from, back: kept.start(from), start: bendStart(read, from), now: from };
      setDragging(true);
    },
    onMove: (at) => {
      const b = bend.current;
      if (!b) return;
      b.now = bent(b.start, at.dx, at.dy);
      paint(b.now);
      latest.current.onInput?.(b.now, at.gesture);
    },
    onEnd: (at, moved) => {
      const b = bend.current;
      bend.current = null;
      // A finger that lifts within its slop tapped: the sheet opens now, whether or not the browser sends a click after
      // it (a click that does come finds it open and changes nothing).
      if (!moved && at.pointerType === 'touch') {
        keepTyped(button.current);
        const view = root.current?.ownerDocument.defaultView;
        lift.current?.off();
        if (view) lift.current = guardLift(view, { inside: () => root.current?.ownerDocument.querySelector(`[data-pu-row-sheet="${nameId}"]`)?.closest('.pu-sheet') ?? null });
        openLibrary(true);
        return;
      }
      if (!moved || !b) return;
      travelled.current = true;
      setDragging(false);
      setSettled((n) => n + 1);
      // A bend that came back where it began is told as a cancel: one commit or one cancel a gesture.
      if (b.now === b.from) latest.current.onCancel?.(b.back(), at.gesture);
      else {
        kept.keep({ value: b.now, from: b.from });
        kept.answer(latest.current.onCommit({ value: b.now, from: b.from, gesture: at.gesture, label: latest.current.label ?? words.easing }));
        say(b.now);
      }
    },
    onCancel: (gesture) => {
      const b = bend.current;
      bend.current = null;
      setDragging(false);
      paint(null);
      setSettled((n) => n + 1);
      if (b) latest.current.onCancel?.(b.back(), gesture);
    },
  };
  const drag = usePointerDrag<HTMLButtonElement>(bending);
  const buttonRef = useCallback(
    (el: HTMLButtonElement | null) => {
      button.current = el;
      return drag.ref(el);
    },
    [drag.ref],
  );

  // -------------------------------------------------------------------------------------------- the keys
  const steps = useMemo(
    () =>
      keySteps<Ease>(() => ({
        input: (value, gesture) => {
          painter.current(value);
          latest.current.onInput?.(value, gesture);
        },
        commit: (c) => {
          setSettled((n) => n + 1);
          const result = latest.current.onCommit(c);
          say(c.value);
          return result;
        },
        cancel: (from, gesture) => {
          painter.current(null);
          setSettled((n) => n + 1);
          latest.current.onCancel?.(from, gesture);
        },
        label: () => latest.current.label ?? words.easing,
        hold: kept,
      })),
    [],
  );
  const commitSet = (value: Ease, kind: 'menu' | 'set' = 'menu'): void => {
    const p = latest.current;
    const from = kept.read(p.ease);
    if (p.disabled || value === from) return;
    kept.keep({ value, from });
    kept.answer(p.onCommit({ value, from, gesture: nextGesture(kind), label: p.label ?? words.easing }));
    say(value);
  };

  // -------------------------------------------------------------------------------------------- the library
  /** A preset worn while resting in the library: one 'rest' gesture, put back on leaving, committed on a press. */
  const rest = useRef<{ from: Ease; back: () => Ease; gesture: string } | null>(null);
  const [worn, setWorn] = useState<Ease | null>(null);
  const preview = (next: Ease | null): void => {
    const p = latest.current;
    if (next !== null) {
      if (!rest.current) {
        const from = kept.read(p.ease);
        rest.current = { from, back: kept.start(from), gesture: nextGesture('rest') };
      }
      setWorn(next);
      paint(next);
      p.onInput?.(next, rest.current.gesture);
      return;
    }
    const r = rest.current;
    rest.current = null;
    setWorn(null);
    paint(null);
    if (r) p.onCancel?.(r.back(), r.gesture);
  };
  const pick = (next: Ease): void => {
    const p = latest.current;
    const r = rest.current;
    rest.current = null;
    setWorn(null);
    const from = r?.from ?? kept.read(p.ease);
    if (next !== from) {
      kept.keep({ value: next, from });
      kept.answer(p.onCommit({ value: next, from, gesture: r?.gesture ?? nextGesture('set'), label: p.label ?? words.easing }));
      say(next);
    } else if (r) p.onCancel?.(r.back(), r.gesture);
  };
  const openLibrary = (byTouch = false): void => {
    const p = latest.current;
    if (p.disabled) return;
    if (p.onOpenLibrary) {
      p.onOpenLibrary();
      return;
    }
    const asSheet = byTouch || densityAt(root.current) === 'touch';
    // What opened the sheet takes focus first (a finger's tap focuses nothing), so the sheet gives it back there.
    if (asSheet) button.current?.focus({ preventScroll: true });
    setOwnOpen(asSheet ? 'sheet' : 'popover');
  };
  const closeLibrary = (): void => {
    if (rest.current) preview(null);
    setOwnOpen(null);
  };
  const lastPointer = useRef<string>('mouse');

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    steps.heed(event);
    keepPressKeys(event);
    if (isMenuKey(event)) {
      if (noMenu) return;
      event.preventDefault();
      menu.open(placeAt(event.currentTarget));
      return;
    }
    if (event.key === 'Escape') {
      if (steps.cancel()) event.preventDefault();
      return;
    }
    if (off) return;
    if (isKeys(event, EASE_KEYS.library, doc())) {
      event.preventDefault();
      openLibrary();
      return;
    }
    if (isKeys(event, EASE_KEYS.copy, doc())) {
      event.preventDefault();
      if (!mixed) copyText(ease, doc(), words.copied);
      return;
    }
    if (isKeys(event, EASE_KEYS.paste, doc())) {
      event.preventDefault();
      pasteEase(doc(), words, (e) => commitSet(e), props.allows);
      return;
    }
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') && isPlain(event) && !mixed) {
      event.preventDefault();
      const key = event.key;
      steps.step(key, ease, (now) => stepped(read, now, key), event.repeat);
    }
  };

  // -------------------------------------------------------------------------------------------- the menu
  const { handlers: hold } = useLongPress((at) => {
    if (at.pointerType !== 'mouse') drag.cancel();
    menu.open(placeOf(at));
  });

  // -------------------------------------------------------------------------------------------- drawing
  const state: EaseRowState = off ? 'disabled' : dragging ? 'dragging' : mixed ? 'mixed' : focus ? 'focus' : hover ? 'hover' : 'rest';
  const expanded = props.open ?? ownOpen !== null;
  const tipMore: TooltipLine[] = [words.bendHow];
  if (reason) tipMore.push(reason);
  const control = h(
    Tooltip,
    { label: mixed ? messages.mixed : words.easingIs(easeName), keys: EASE_KEYS.library, more: tipMore, kind: 'label', disabled: dragging, children: h(
      'button',
      {
        ref: buttonRef,
        type: 'button',
        tabIndex: 0,
        className: 'pu-easerow__glyph',
        'aria-label': mixed ? `${label}: ${messages.mixed}` : words.easingIs(easeName),
        'aria-haspopup': 'dialog',
        'aria-expanded': expanded,
        'aria-keyshortcuts': 'E',
        'aria-disabled': off || undefined,
        'aria-description': reason,
        disabled: disabled === true,
        'data-pu-cursor': off ? undefined : 'arrow',
        onPointerDown: (event: { pointerType: string }) => {
          lastPointer.current = event.pointerType;
        },
        onPointerEnter: (event: { pointerType: string }) => event.pointerType !== 'touch' && setHover(true),
        onPointerLeave: () => setHover(false),
        onFocus: () => setFocus(true),
        onBlur: () => {
          setFocus(false);
          steps.leave();
        },
        onKeyDown,
        onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
          steps.heed(event);
          steps.release(event.key);
          keepPressKeys(event);
        },
        onClick: () => {
          // A drag's release is not a press, and a finger's tap has opened the sheet already.
          if (travelled.current) {
            travelled.current = false;
            return;
          }
          if (ownOpen !== null) return;
          openLibrary(lastPointer.current === 'touch');
        },
      },
      mixed ? null : h(EaseGlyph, { ref: glyph, ease, run: (hover || dragging) && !off }),
    ) },
  );

  // A kept tile closes the sheet; in the popover the library stays, beside the pad.
  const library = (layout: 'dock' | 'sheet') =>
    h(EaseLibrary, {
      ...(props.own ? { own: props.own } : {}),
      ...(props.house ? { house: props.house } : {}),
      ...(props.houseName !== undefined ? { houseName: props.houseName } : {}),
      ...(props.ownInAll ? { ownInAll: true } : {}),
      ...(props.tapKeeps ? { tapKeeps: true } : {}),
      ...(props.allows ? { allows: props.allows } : {}),
      layout,
      value: rest.current?.from ?? ease,
      onPreview: preview,
      onPick: (next: Ease) => {
        pick(next);
        if (layout === 'sheet') setOwnOpen(null);
      },
      label: words.easings,
    });
  const own =
    ownOpen === 'popover'
      ? h(Popover, {
          label: words.everyEasing,
          open: true,
          anchor: root,
          side: 'bottom',
          align: 'start',
          onOpenChange: (open: boolean) => !open && closeLibrary(),
          initialFocus: { get current() { return doc()?.querySelector<HTMLElement>(`[data-pu-row-library="${nameId}"] .pu-easelibrary__find`) ?? null; } },
          children: h(
            'div',
            { className: 'pu-easerow__popover', 'data-pu-row-library': nameId },
            h(BezierPad, {
              ease: worn ?? ease,
              label: words.curve,
              ...(props.allows ? { allows: props.allows } : {}),
              onCommit: (c: Commit<Ease>) => {
                kept.keep(c);
                const result = latest.current.onCommit(c);
                kept.answer(result);
                return result;
              },
              onInput: (e: Ease, g: string) => latest.current.onInput?.(e, g),
              onCancel: (e: Ease, g: string) => latest.current.onCancel?.(e, g),
            }),
            library('dock'),
          ),
        })
      : null;
  // Under a finger the library is a sheet of tiles: kept drawn under the touch scope, so it can close as it slides (and
  // drawn whenever a finger's tap asks for it, in any scope).
  const sheet = touch || ownOpen === 'sheet'
    ? h(Sheet, {
        modal: true,
        closable: true,
        detents: ['full'],
        detent: ownOpen === 'sheet' ? 'full' : 'closed',
        onDetent: (d) => {
          if (d === 'closed') closeLibrary();
        },
        title: label,
        label: words.everyEasing,
        children: h('div', { 'data-pu-row-sheet': nameId }, library('sheet')),
      })
    : null;

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: joinRefs(root, props.ref),
        className: 'pu-easerow',
        role: 'group',
        'aria-labelledby': nameId,
        'data-state': state,
        // Only its own: a press, a right click or a key inside what it opened (drawn elsewhere) is not the row's.
        ...(noMenu ? {} : ownEvents(hold)),
      } as Record<string, unknown>,
      h('span', { id: nameId, className: 'pu-easerow__label' }, label),
      control,
      h('span', { ref: nameText, className: 'pu-easerow__name' }, easeName),
      h('span', { ref: numbersText, className: 'pu-easerow__numbers' }, numbers),
    ),
    own,
    sheet,
    menu.place ? partMenu(lines, menu.place, menuNamed(messages, label), button.current, menu.close) : null,
  );
}
