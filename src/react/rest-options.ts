'use client';
// A few whole alternatives as pictures, each with one line of why: resting on one shows it on the consumer's picture at
// once, leaving the set gives it back, a press keeps it as one step of the consumer's history, and Undo this takes it
// back. The part never applies anything itself: it says what is rested on (onPreview), what is kept (onKeep) and
// what is taken back (onUnkeep).
//
// Moving from one option to the next shows the next at once, with no return to the original between them; leaving the
// whole set (the pointer, focus, Esc) says null once. Nothing moves under the pointer: the name and why are always
// drawn, the kept tick hangs over the picture's corner out of the flow, and the foot changes its words in place.
// An option that comes under a pointer that has not moved (the list it stands in scrolls, a window over it closes) is
// not rested on: nobody went to it. It is as soon as the pointer moves there.
// Under a finger, which has no rest, the first tap shows an option and a second tap on it keeps it.
import {
  createElement,
  useEffect,
  useId,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { CheckIcon, UndoIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button, keepPressKeys } from './button.ts';
import { useTouchScope } from './density.ts';
import { isRtl } from './float.ts';
import { drawPicture, useLive, type PictureSlot } from './live-limit.ts';
import { useLookingMessages } from './looking-messages.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { useEscWhileShown } from './tiles.ts';
import { joinRefs, ownEvents } from './parts.ts';
import { guardSecondPress } from './second-press.ts';
import { Tooltip } from './tooltip.ts';

export type RestOption = {
  id: string;
  name: string;
  /** One line: why it is good. Always shown, never only on hover. */
  why: string;
  picture: PictureSlot;
  /** What it passed before it was shown: its tooltip. */
  checks?: readonly string[];
  /** true, or the reason as words. */
  disabled?: boolean | string;
};

export type RestOptionsProps = {
  options: readonly RestOption[];
  label: string;
  /** The id of the one kept, if one is. */
  kept?: string | null;
  /** A press: one step of the consumer's history. */
  onKeep(option: RestOption, index: number): void;
  onUnkeep?(): void;
  /** Resting (pointer or focus) on one; null on leaving the set. */
  onPreview?(option: RestOption | null): void;
  layout?: 'row' | 'lead' | 'tray';
  /** Width over height of the pictures. Default 16 / 9. */
  ratio?: number;
  /** The foot's words while nothing is kept. Default messages.looking.restHint, and tapHint under a finger. */
  hint?: string;
  /** Beside the hint while nothing is kept: the consumer's own actions ("More like these"). */
  idle?: ReactNode;
  /** Beside Undo this once one is kept. */
  keptExtra?: ReactNode;
  /** What the foot says once one is kept. Default messages.looking.kept(name). */
  keptWord?: string;
  /** Draw the foot (a tray carries it in its own head). Default true. */
  foot?: boolean;
  /** Skeleton options while they are being made. Options that come one by one after them go under those that stand. */
  loading?: number;
  menu?(option: RestOption): readonly MenuEntry[] | false;
  ref?: Ref<HTMLDivElement>;
};

/** Whether focus on an element came from the keyboard. */
function byKeys(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    return false;
  }
}

const isOff = (option: RestOption): boolean => option.disabled !== undefined && option.disabled !== false;

type Point = { x: number; y: number };

/** Whether the pointer itself has gone somewhere since it was at `from`: Safari also tells a move of no distance, as
 *  things move under it. (A browser that does not say how far, an older one of a tablet or a phone, says where.) */
const hasMoved = ({ movementX, movementY, clientX, clientY, isTrusted }: PointerEvent, from: Point): boolean =>
  Boolean(movementX || movementY) || Math.hypot(clientX - from.x, clientY - from.y) >= 1 || !isTrusted;

let unrested = false;
/** Gives an option the focus without resting on it: focus that comes back to it as something that stood over it closes. */
export function withoutRest(give: () => void): void {
  unrested = true;
  try {
    give();
  } finally {
    unrested = false;
  }
}

type OptionProps = {
  option: RestOption;
  index: number;
  kept: boolean;
  shown: boolean;
  stop: boolean;
  menu: readonly MenuEntry[] | false;
  keepWord: string;
  checksWord: (checks: string) => string;
  touch: boolean;
  onRest(option: RestOption, pointer?: boolean): void;
  onPress(option: RestOption, index: number, touch: boolean): void;
};

/** One option: its own menu (Keep, then the consumer's), its picture told whether it may play. */
function Option(props: OptionProps): JSX.Element {
  const { option, index, kept, shown, stop, menu, keepWord, checksWord, touch, onRest, onPress } = props;
  const id = useId();
  const element = useRef<HTMLButtonElement | null>(null);
  const lastPointer = useRef('mouse');
  /** The pointer is on it, came to it at this place, and has not moved since. */
  const came = useRef<Point | null>(null);
  const off = isOff(option);
  const reason = typeof option.disabled === 'string' ? option.disabled : undefined;
  // The option at rest is live; once left it is a still again (it does not stay among the recently asked).
  const { live, near, ref: liveRef } = useLive(shown && !off, { alone: touch, keep: false });
  const lines: readonly MenuEntry[] | false = off ? false : [{ id: 'keep', label: keepWord, keys: '↵', onSelect: () => onPress(option, index, false) }, ...(menu === false ? [] : menu.length ? [{ type: 'separator' } as const, ...menu] : [])];
  const owned = useOwnMenu(element, lines, 'option', { name: option.name });
  const checks = option.checks?.length ? checksWord(option.checks.join(' · ')) : undefined;
  const button = createElement(
    'button',
    {
      ref: element,
      type: 'button',
      className: 'pu-restoptions__option',
      'data-option': option.id,
      'data-state': off ? 'disabled' : kept ? 'kept' : shown ? 'shown' : 'rest',
      'aria-pressed': kept,
      'aria-disabled': off || undefined,
      'aria-describedby': [`${id}-why`, checks ? `${id}-checks` : '', reason ? `${id}-off` : ''].filter(Boolean).join(' '),
      tabIndex: stop ? 0 : -1,
      ...owned.handlers,
      ...owned.attributes,
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        lastPointer.current = event.pointerType;
        owned.handlers.onPointerDown(event);
      },
      onPointerEnter: (event: ReactPointerEvent<HTMLButtonElement>) => {
        came.current = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
      },
      onPointerMove: (event: ReactPointerEvent<HTMLButtonElement>) => {
        owned.handlers.onPointerMove(event);
        if (!came.current || !hasMoved(event.nativeEvent, came.current)) return;
        came.current = null;
        if (!off) onRest(option, true);
      },
      onFocus: () => {
        if (!off && !unrested && lastPointer.current !== 'touch') onRest(option);
      },
      onClick: () => {
        if (!off) onPress(option, index, lastPointer.current === 'touch' || touch);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
        lastPointer.current = 'keyboard';
        if (isMenuKey(event) && !off) {
          event.preventDefault();
          event.stopPropagation();
          if (element.current) owned.show(placeAt(element.current), element.current);
        }
        keepPressKeys(event);
      },
      onKeyUp: keepPressKeys,
    },
    createElement(
      'span',
      { className: 'pu-restoptions__picture', ref: liveRef },
      createElement('span', { className: 'pu-restoptions__drawn', 'aria-hidden': true }, drawPicture(option.picture, { live, near })),
      kept ? createElement('span', { className: 'pu-restoptions__tick', 'data-pu-round': '', 'aria-hidden': true }, createElement(CheckIcon, { size: 'sm' })) : null,
    ),
    createElement(
      'span',
      { className: 'pu-restoptions__text' },
      createElement('span', { className: 'pu-restoptions__name' }, option.name),
      createElement('span', { id: `${id}-why`, className: 'pu-restoptions__why' }, option.why),
      checks ? createElement('span', { id: `${id}-checks`, hidden: true }, checks) : null,
      reason ? createElement('span', { id: `${id}-off`, hidden: true }, reason) : null,
    ),
  );
  const tip = reason ?? checks;
  return createElement(
    'div',
    { className: 'pu-restoptions__cell' },
    createElement(Tooltip, { label: option.name, ...(tip ? { more: tip } : { open: false }), kind: 'label', children: button }),
    owned.menu,
  );
}

/** Whole alternatives to rest on, each with why: rest shows, leaving gives back, a press keeps. */
export function RestOptions(props: RestOptionsProps): JSX.Element {
  const { options, label, kept = null, layout = 'row', ratio, hint, idle, keptExtra, keptWord, foot = true, loading, menu, ref } = props;
  const words = useLookingMessages();
  const messages = useMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const [shown, setShown] = useState<string | null>(null);
  const shownRef = useRef<string | null>(null);
  /** The pointer has rested on one, and has not left the set since. */
  const pointerIn = useRef(false);
  const latest = useRef(props);
  latest.current = props;

  const show = (option: RestOption | null): void => {
    const next = option ? option.id : null;
    if (shownRef.current === next) return;
    shownRef.current = next;
    setShown(next);
    latest.current.onPreview?.(option);
  };
  const onRest = (option: RestOption, pointer = false): void => {
    if (pointer) pointerIn.current = true;
    show(option);
  };
  const leave = (): void => show(null);
  const onPress = (option: RestOption, index: number, byFinger: boolean): void => {
    // A finger has no rest: its first tap shows an option, a second tap on the same one keeps it.
    if (byFinger && shownRef.current !== option.id) {
      show(option);
      return;
    }
    if (latest.current.kept === option.id) return;
    latest.current.onKeep(option, index);
  };

  const unkeep = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    // The button goes: the second press of a double press is not one on what stands there then.
    guardSecondPress(event.nativeEvent);
    latest.current.onUnkeep?.();
  };

  // Going away while an option is shown gives the picture back, once.
  useEffect(() => () => leave(), []);
  // While one is shown, Esc gives the picture back wherever focus is, unless a layer above the set answers Esc.
  useEscWhileShown(shown !== null, root, leave);

  // Under a finger a tap outside the set gives the picture back.
  useEffect(() => {
    if (shown === null || !touch) return;
    const doc = root.current?.ownerDocument;
    if (!doc) return;
    const outside = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || !root.current?.contains(event.target)) leave();
    };
    doc.addEventListener('pointerdown', outside, true);
    return () => doc.removeEventListener('pointerdown', outside, true);
  }, [shown !== null, touch]);

  // What is kept is said politely, once.
  const keptBefore = useRef(kept);
  useEffect(() => {
    if (kept && kept !== keptBefore.current) {
      const option = options.find((o) => o.id === kept);
      if (option) announce(words.kept(option.name), root.current?.ownerDocument);
    }
    keptBefore.current = kept;
  }, [kept]);

  const usable = options.filter((o) => !isOff(o));
  const stop = usable.find((o) => o.id === kept)?.id ?? usable[0]?.id;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      if (shownRef.current === null) return;
      event.preventDefault();
      event.stopPropagation();
      leave();
      return;
    }
    const rtl = isRtl(list.current);
    const across = event.key === 'ArrowRight' || event.key === 'ArrowLeft';
    const down = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    if (!across && !(down && layout === 'lead')) return;
    const all = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('.pu-restoptions__option') ?? []);
    const at = all.findIndex((el) => el === event.target);
    if (at < 0) return;
    event.preventDefault();
    const by = event.key === 'ArrowDown' || event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
    for (let step = 1; step <= all.length; step += 1) {
      const next = all[(at + by * step + all.length * step) % all.length];
      if (next && next.getAttribute('aria-disabled') !== 'true') {
        next.focus();
        return;
      }
    }
  };

  /** How they stand is decided by how many there are as the set begins, and anew once it is a shorter one or another. One
   *  that is added goes under those that stand: they keep their places, and the set grows only downwards. */
  const form = useRef<{ ids: readonly string[]; count: number }>({ ids: [], count: 0 });
  const ids = (loading ?? 0) > 0 ? [] : options.map((o) => o.id);
  form.current = { ids, count: ids.some((id) => form.current.ids.includes(id)) ? Math.min(form.current.count, ids.length) : (loading ?? 0) > 0 ? loading! : ids.length };

  const keptOne = options.find((o) => o.id === kept);
  const acts = (...children: ReactNode[]): JSX.Element => createElement('span', { key: 'a', className: 'pu-restoptions__acts' }, ...children);
  const cells =
    (loading ?? 0) > 0
      ? Array.from({ length: loading! }, (_, i) =>
          createElement(
            'div',
            { key: `s${i}`, className: 'pu-restoptions__cell pu-restoptions__cell--coming', 'aria-hidden': true },
            createElement('span', { className: 'pu-restoptions__picture pu-skeleton' }),
            createElement('span', { className: 'pu-restoptions__line pu-skeleton' }),
            createElement('span', { className: 'pu-restoptions__line pu-restoptions__line--short pu-skeleton' }),
          ),
        )
      : options.map((option, index) =>
          createElement(Option, {
            key: option.id,
            option,
            index,
            kept: option.id === kept,
            shown: option.id === shown,
            stop: option.id === stop,
            menu: menu ? menu(option) : [],
            keepWord: words.keep,
            checksWord: words.checked,
            touch,
            onRest,
            onPress,
          }),
        );

  const footer = foot
    ? createElement(
        'div',
        { className: 'pu-restoptions__foot' },
        keptOne
          ? [
              createElement(
                'span',
                { key: 'k', className: 'pu-restoptions__kept' },
                createElement(CheckIcon, { size: 'sm' }),
                createElement('span', { className: 'pu-restoptions__said' }, keptWord ?? words.kept(keptOne.name)),
              ),
              acts(
                props.onUnkeep
                  ? createElement(Button, { key: 'u', tone: 'quiet', icon: UndoIcon, keys: '⌘ Z', onClick: unkeep, children: words.undoThis })
                  : null,
                createElement('span', { key: 'x', className: 'pu-restoptions__extra' }, keptExtra),
              ),
            ]
          : touch && shown !== null
            ? [
                createElement('span', { key: 'h', className: 'pu-restoptions__hint' }, words.tapAgainToKeep),
                acts(createElement(Button, { key: 'd', tone: 'quiet', onClick: leave, children: messages.done })),
              ]
            : [
                createElement('span', { key: 'h', className: 'pu-restoptions__hint' }, hint ?? (touch ? words.tapHint : words.restHint)),
                acts(createElement('span', { key: 'x', className: 'pu-restoptions__extra' }, idle)),
              ],
      )
    : null;

  return createElement(
    'div',
    {
      ref: joinRefs<HTMLDivElement | null>(root, ref),
      className: 'pu-restoptions',
      role: 'group',
      'aria-label': label,
      'aria-busy': (loading ?? 0) > 0 || undefined,
      'data-layout': layout,
      'data-touch': touch || undefined,
      style: ratio ? ({ '--pu-restoptions-ratio': String(ratio) } as Record<string, string>) : undefined,
    },
    createElement(
      'div',
      {
        ref: list,
        className: 'pu-restoptions__list',
        'data-count': Math.min(4, form.current.count),
        // Only what happens in the list itself: an option's menu is drawn at the end of the body, inside the list in
        // React's tree, and its keys (its Esc, its arrows) are the menu's.
        ...ownEvents({
        onKeyDown,
        onPointerLeave: (event: ReactPointerEvent<HTMLDivElement>) => {
          pointerIn.current = false;
          if (event.pointerType === 'touch') return;
          const at = root.current?.ownerDocument.activeElement;
          // Focus still on an option from the keyboard keeps that one shown; otherwise the picture comes back.
          const held = at && list.current?.contains(at) && byKeys(at) ? options.find((o) => o.id === at.getAttribute('data-option')) : undefined;
          show(held ?? null);
        },
        onBlur: (event: { relatedTarget: EventTarget | null }) => {
          const to = event.relatedTarget as Node | null;
          if (!pointerIn.current && !(to && list.current?.contains(to)) && !touch) leave();
        },
        }),
      },
      cells,
    ),
    footer,
  );
}
