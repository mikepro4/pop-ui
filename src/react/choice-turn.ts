'use client';
// An answer that leaves the choice to the person: a sentence, a few options as pictures, and a window over the page
// with the same options in it, larger. In both places they are a RestOptions, with all that it promises: resting on one
// lets the consumer show it, moving off them takes that back, a press keeps one, and nothing is applied here.
//
// With Full screen open there are two sets of the same options, and one of them speaks: the one over the window. So the
// consumer hears a preview once, and hears it taken back once whatever ends it (leaving, Esc, closing, the turn being
// taken away); focus that comes back to an option as the window closes is not a rest on it.
import {
  createElement as h,
  Fragment,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { ExpandIcon } from '../icons/icons.ts';
import { Button } from './button.ts';
import { useChatMessages } from './chat-messages.ts';
import { keepFit } from './choice-fit.ts';
import { useTouchScope } from './density.ts';
import { followScope, watchSize } from './float.ts';
import { focusables, focusIsIn, rememberOpener, returnFocus, type Opener } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { IconButton } from './icon-button.ts';
import { useKeyboardPlace } from './keyboard-place.ts';
import { ESC_BEFORE_TIPS, pressedAway, useLayer } from './layers.ts';
import { byPointer } from './lift-guard.ts';
import { matchKeys, platformOf } from './match-keys.ts';
import { typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { RestOptions, withoutRest, type RestOption } from './rest-options.ts';
import { guardSecondPress, pressOnce } from './second-press.ts';
import { Sheet, SheetSteerContext } from './sheet.ts';
import { showWhole } from './side-scroll.ts';
import { ESC_WITH_PREVIEW } from './tiles.ts';

export type ChoiceTurnProps = {
  text: string;
  options: readonly RestOption[];
  /** Which of the options stands now, by its id. */
  kept?: string | null;
  /** Called with an option to show for the moment, and with null when there is none to show any more. */
  onPreview?(option: RestOption | null): void;
  /** Called as an option is chosen. What the consumer does then should be one step to undo. */
  onKeep(option: RestOption): void;
  onUnkeep?(): void;
  /** Called from an option's menu when the person wants to write about it: attach it to what they write next. */
  onRefer?(option: RestOption): void;
  /** A quieter line after the sentence, such as how many others were tried. */
  note?: string;
  /** The shape of the pictures, as RestOptions takes it. */
  ratio?: number;
  /** Buttons of the consumer's at the end of the foot: to ask for others, for instance. */
  actions?: ReactNode;
  /** One more button of the consumer's, next to Undo this and only there with it. */
  keptExtra?: ReactNode;
  full?: boolean;
  defaultFull?: boolean;
  onFull?(full: boolean): void;
  label?: string;
  /** Options still being made: drawn as that many still ones, in place of `options`. Best kept until all are here: one
   *  that comes later goes under those that stand, and moves none of them. */
  loading?: number;
};

/** As wide as this (px, --pu-choice-wide), the options stand in one row; under it, two a row. */
const WIDE = 560;

const never = (): (() => void) => () => undefined;

/** Whether an element shows that it has the focus: a keyboard gave it. */
function seenFocused(el: Element | null | undefined): boolean {
  try {
    return Boolean(el?.matches(':focus-visible'));
  } catch {
    return false;
  }
}

const optionIn = (root: Element | null | undefined, id: string | null | undefined): HTMLElement | undefined =>
  Array.from(root?.querySelectorAll<HTMLElement>('.pu-restoptions__option:not([aria-disabled])') ?? []).find((el) => el.getAttribute('data-option') === id);

export function ChoiceTurn(props: ChoiceTurnProps): JSX.Element {
  const { text, note, ratio, actions, keptExtra, loading = 0, defaultFull = false } = props;
  const options = props.options ?? [];
  const words = useChatMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const touch = useTouchScope(() => root.current);
  const inPage = useSyncExternalStore(never, () => true, () => false);
  const now = useRef(props);
  now.current = props;
  const name = props.label || text;
  const some = options.length > 0 && !loading;
  const kept = options.find((option) => option.id === props.kept)?.id ?? null;

  // ------------------------------------------------------------------------------------------ in what form
  const [wide, setWide] = useState(false);
  useBrowserLayoutEffect(() => {
    const el = root.current!;
    const measure = (): void => {
      // Folded away it has no width, and keeps the form it had.
      if (el.clientWidth) setWide(el.clientWidth >= (parseFloat(el.ownerDocument.defaultView!.getComputedStyle(el).getPropertyValue('--pu-choice-wide')) || WIDE));
    };
    measure();
    return watchSize([el], measure);
  }, []);

  // ------------------------------------------------------------------------------------------- Full screen
  const [own, setOwn] = useState(defaultFull);
  const full = (props.full ?? own) && some && inPage;
  const isFull = useRef(full);
  isFull.current = full;
  /** What had the focus as it opened, read while the page is still as it was; and whether the keyboard opened it. */
  const drawnFull = useRef(false);
  const opener = useRef<Opener>({ element: null, around: [] });
  const byKeys = useRef(false);
  if (full && !drawnFull.current) {
    const had = (root.current?.ownerDocument ?? document).activeElement;
    opener.current = rememberOpener(had && had !== had.ownerDocument.body ? (had as HTMLElement) : null);
    byKeys.current ||= seenFocused(had);
  }
  /** The option kept there, which has the focus after it. */
  const chosen = useRef<string | null>(null);
  /** It has been asked to close since it was opened. */
  const left = useRef(false);

  const turn = (next: boolean): void => {
    if (next) chosen.current = null;
    left.current = !next;
    if (now.current.full === undefined) setOwn(next);
    now.current.onFull?.(next);
  };
  const open = (keys: boolean): void => {
    byKeys.current = keys;
    turn(true);
  };
  /** The focus goes back to the option just kept, else to what opened it or what stands in its place now. */
  const goBack = (doc: Document): void => {
    const to = optionIn(root.current, chosen.current);
    withoutRest(() => returnFocus(doc, to ? rememberOpener(to) : opener.current));
  };

  // -------------------------------------------------------------------------------------------- the preview
  const told = useRef<string | null>(null);
  const tell = (option: RestOption | null): void => {
    const id = option?.id ?? null;
    if (id === told.current) return;
    told.current = id;
    now.current.onPreview?.(option);
  };
  /** Whether the set over the window shows one. */
  const over = useRef(false);
  useBrowserLayoutEffect(() => {
    const was = drawnFull.current;
    drawnFull.current = full;
    if (!full) byKeys.current = false;
    // Opened, nothing is shown but what is rested on there; closed, nothing is.
    if (!full || !over.current) tell(null);
    if (!full) over.current = false;
    // Its options have gone from it (others are being made): it does not open by itself as those come.
    if (was && !full && (now.current.full ?? own)) turn(false);
  }, [full]);

  // ------------------------------------------------------------------------------- what is said and pressed
  const keep = (option: RestOption): void => {
    chosen.current = option.id;
    now.current.onKeep(option);
  };
  const lines = (option: RestOption, there: boolean): MenuEntry[] => [
    ...(props.onRefer
      ? [
          {
            id: 'refer',
            label: words.referTo,
            onSelect: () => {
              now.current.onRefer?.(option);
              // What the person writes about it is written in the page, which lies under this window.
              if (there) turn(false);
            },
          },
        ]
      : []),
    ...(there ? [] : [{ id: 'full', label: words.fullScreen, keys: 'F', onSelect: () => open(seenFocused(root.current?.ownerDocument.activeElement)) }]),
  ];
  const shared = { options, label: name, kept, ...(ratio ? { ratio } : {}) };

  // The same button whether one is kept or not, so the keyboard stays on it.
  const acts = (extra: ReactNode): ReactNode => [
    extra ? h(Fragment, { key: 'extra' }, extra) : null,
    h(Button, {
      key: 'full',
      tone: 'quiet',
      icon: ExpandIcon,
      keys: 'F',
      className: 'pu-choice__fullscreen',
      disabled: !some,
      onKeyDownCapture: pressOnce,
      onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
        // An option comes under the pointer at once: a double press is one press.
        guardSecondPress(event.nativeEvent);
        open(!byPointer(event.nativeEvent));
      },
      children: words.fullScreen,
    }),
    actions ? h(Fragment, { key: 'actions' }, actions) : null,
  ];

  // What had the keyboard is gone (Undo this, as nothing is kept any more; an option, as others are made in its place):
  // the options have it, and rest on none. While none of them is here yet it is on their group, which says that; and
  // with none to come, on the sentence. (In a talk that is not here, and the turn has it.)
  const place = useKeyboardPlace(root, ['turn'], (part) => {
    const option = part.querySelector<HTMLElement>('.pu-restoptions__option[tabindex="0"]');
    const to = option ?? part.querySelector<HTMLElement>('.pu-restoptions') ?? part.querySelector<HTMLElement>('.pu-choice__text');
    if (to && to !== option) to.tabIndex = -1;
    withoutRest(() => to?.focus({ preventScroll: true }));
    return to;
  });

  const there = full
    ? h(RestOptions, {
        ...shared,
        foot: touch,
        onPreview: (option) => {
          over.current = option !== null;
          tell(option);
        },
        onKeep: (option) => {
          keep(option);
          turn(false);
        },
        menu: (option) => lines(option, true),
      })
    : null;
  // The one that is kept, pressed there, is kept already: so a person says that they have seen it. (By a finger's second
  // tap, as for any other: its first one shows it.)
  const shownBefore = useRef<string | null>(null);
  const pressed = {
    onClickCapture: () => void (shownBefore.current = told.current),
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      const again = kept !== null && (!touch || shownBefore.current === kept);
      if (again && optionIn(event.currentTarget, kept)?.contains(event.target as Node)) turn(false);
      // It goes, and the page comes under the pointer: a double press is one press.
      if (left.current) guardSecondPress(event.nativeEvent);
    },
  };
  /** The option in hand as it opens: the one shown, the one whose menu opened it, or the one that is kept. */
  const inHand = (surface: HTMLElement): HTMLElement | undefined =>
    optionIn(surface, told.current) ?? optionIn(surface, opener.current.element?.getAttribute('data-option')) ?? optionIn(surface, kept);
  /** The focus goes to it. Brought there by the keyboard it rests on it, as anywhere. */
  const land = (surface: HTMLElement): void => {
    const to = inHand(surface) ?? surface.querySelector<HTMLElement>('.pu-restoptions__option[tabindex="0"]') ?? surface;
    const give = (): void => to.focus({ preventScroll: true });
    if (byKeys.current) give();
    else withoutRest(give);
  };
  /** What the sheet holds while it goes down: what it held. */
  const lastThere = useRef<ReactNode>(null);
  lastThere.current = there ?? lastThere.current;
  /** The sheet opens on its name (an option with the focus would be shown, and a first tap on it would keep it), with the
   *  option in hand in view. */
  const page = useRef<Document | null>(null);
  const landSheet = (sheet: HTMLElement): HTMLElement => {
    page.current = sheet.ownerDocument;
    const option = inHand(sheet);
    const strip = option?.closest<HTMLElement>('.pu-restoptions__list');
    if (option && strip) showWhole(strip, option, '--pu-edge');
    return sheet.querySelector<HTMLElement>('.pu-sheet__title') ?? sheet;
  };

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: root,
        className: 'pu-choice',
        'data-full': full || undefined,
        'data-kept': kept !== null || undefined,
        ...place,
        ...ownEvents({
          onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => {
            const { nativeEvent: press } = event;
            if (!some || event.defaultPrevented || event.repeat || press.isComposing || typedFieldAt(event.target as Element)) return;
            if (!matchKeys(press, 'F', platformOf(event.currentTarget.ownerDocument))) return;
            event.preventDefault();
            event.stopPropagation();
            open(true);
          },
        }),
      },
      h(
        'div',
        { className: 'pu-choice__set' },
        text ? h('p', { className: 'pu-choice__text', dir: 'auto' }, text) : null,
        note ? h('p', { className: 'pu-choice__note', dir: 'auto' }, note) : null,
        some || loading
          ? h(RestOptions, {
              ...shared,
              layout: wide ? 'row' : 'lead',
              loading,
              onPreview: (option) => {
                if (!isFull.current) tell(option);
              },
              onKeep: keep,
              ...(props.onUnkeep ? { onUnkeep: () => now.current.onUnkeep?.() } : {}),
              idle: acts(null),
              keptExtra: acts(keptExtra),
              menu: (option) => lines(option, false),
            })
          : null,
      ),
    ),
    touch
      ? h(
          SheetSteerContext.Provider,
          { value: { land: landSheet, giveBack: () => (goBack(page.current!), null) } },
          h(Sheet, {
            detent: full ? 'full' : 'closed',
            detents: ['full'],
            onDetent: (to) => {
              if (to === 'closed') turn(false);
            },
            closable: true,
            modal: true,
            title: h(Head, { name: name || words.fullScreen, note }),
            label: name || words.fullScreen,
            className: 'pu-choice__sheet',
            children: h('div', { className: 'pu-choice__room', [ESC_WITH_PREVIEW]: '', ...pressed }, lastThere.current),
          }),
        )
      : full
        ? h(Full, {
            home: root,
            name: name || words.fullScreen,
            note,
            count: options.length,
            ratio: ratio || undefined,
            close: () => turn(false),
            goBack,
            land,
            children: h('div', { className: 'pu-choice__room', ...pressed }, there),
          })
        : null,
  );
}

/** What stands over the pictures there: the sentence, whole, and the note after it. */
const Head = ({ name, note }: { name: string; note: string | undefined }): JSX.Element =>
  h(Fragment, null, h('span', { className: 'pu-choice__name', dir: 'auto' }, name), note ? h('span', { className: 'pu-choice__note', dir: 'auto' }, note) : null);

type FullProps = {
  home: RefObject<HTMLElement | null>;
  name: string;
  note: string | undefined;
  count: number;
  ratio: number | undefined;
  close(): void;
  goBack(doc: Document): void;
  land(surface: HTMLElement): void;
  children: ReactNode;
};

/** The window over the page: the page waits under it, ⇥ goes round inside it, and Esc, its Close and a press on the dim
 *  round it close it. That press has begun there and ended there as it does, so that nothing of it is the page's. */
function Full({ home, name, note, count, ratio, close, goBack, land, children }: FullProps): JSX.Element {
  const messages = useMessages();
  const layer = useRef<HTMLDivElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  useLayer(true, {
    modal: true,
    holds: (node) => Boolean(layer.current?.contains(node)),
    surface: () => surface.current,
    stack: () => layer.current,
    opener: () => home.current,
    escape: close,
  });
  useBrowserLayoutEffect(() => followScope(() => home.current, layer.current!), []);
  useBrowserLayoutEffect(() => keepFit(surface.current!, count, ratio), [count, ratio]);
  useBrowserLayoutEffect(() => land(surface.current!), []);
  useEffect(() => {
    const el = surface.current!;
    const doc = el.ownerDocument;
    return () => {
      if (focusIsIn(doc, el)) goBack(doc);
    };
  }, []);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const el = surface.current!;
    // What is pressed here is not the page's too, which waits. (Esc goes on to the stack of layers.)
    if (event.key !== 'Escape') event.stopPropagation();
    const at = el.ownerDocument.activeElement;
    if (event.key !== 'Tab' || !at) return;
    const stops = focusables(el);
    const { DOCUMENT_POSITION_PRECEDING: before, DOCUMENT_POSITION_FOLLOWING: after } = at;
    // While there is a stop on that side of what has the focus (an option reached by the arrows is none itself), ⇥ is
    // the browser's own.
    if (stops.some((stop) => at.compareDocumentPosition(stop) & (event.shiftKey ? before : after))) return;
    event.preventDefault();
    stops.at(event.shiftKey ? -1 : 0)?.focus();
  };

  /** A press that is the dim's: what stood over the window (an option's menu) is closed by one, and no more. */
  const onDim = useRef(false);
  const beside = (event: { target: EventTarget }): boolean => !surface.current!.contains(event.target as Node);
  const shut = (event: ReactMouseEvent<HTMLElement>): void => {
    // What lies in the page comes under the pointer: a double press is one press.
    guardSecondPress(event.nativeEvent);
    close();
  };
  const dim = ownEvents({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void (onDim.current = beside(event) && !pressedAway(event.nativeEvent)),
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void (onDim.current &&= beside(event)),
    // The focus stays where it is, and goes back from there.
    onMouseDown: (event: ReactMouseEvent<HTMLElement>) => {
      if (beside(event)) event.preventDefault();
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      if (onDim.current && beside(event)) shut(event);
    },
  });

  return createPortal(
    h(
      'div',
      { ref: layer, className: 'pu-choice__layer', ...dim, onContextMenu: (event: ReactMouseEvent<HTMLElement>) => event.preventDefault() },
      h('div', { className: 'pu-choice__scrim', 'aria-hidden': true }),
      h(
        'div',
        { ref: surface, className: 'pu-choice__window', role: 'dialog', 'aria-modal': true, 'aria-label': name, tabIndex: -1, ...ownEvents({ onKeyDown, onKeyDownCapture: pressOnce }) },
        h(
          'div',
          { className: 'pu-choice__head', [ESC_BEFORE_TIPS]: '', [ESC_WITH_PREVIEW]: '' },
          h('div', { className: 'pu-choice__title' }, h(Head, { name, note })),
          h(IconButton, { className: 'pu-choice__close', icon: h(Glyph, { name: 'cross' }), label: messages.close, keys: 'Esc', side: 'bottom', onClick: shut }),
        ),
        children,
      ),
    ),
    (home.current?.ownerDocument ?? document).body,
  );
}
