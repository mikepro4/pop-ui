'use client';
// A question or a form over the page: what is under it waits. A window in the middle of a desk, a sheet from the foot
// under a finger. Whether it is open is the application's: a way out (Esc, the scrim, the close button) is told, and
// the dialog stays until the application closes it.
//
// It grows no machinery of its own. Esc, the inert page and one dialog over another are the layer stack's (layers.ts);
// under the touch scope it is a Sheet, with the sheet's drag, its Back and its keyboard; where the keyboard goes back
// to is way-back.ts's. What is here is the window, and what a question needs that a panel does not:
//
//   - What was under way as it opened does not answer it (the ↵ that opened it, held or not, the second press of a double
//     click, a finger already down as it came), and what closes it does not press what was under it.
//   - The page waits whole. It does not scroll under it, and a key pressed in it is not the application's too: ⌫ over
//     "Delete 3 layers?" does not ask to delete them again. Nor is what draws it pressed with it, a row that opens at a
//     press and asks its question in itself.
//   - Focus goes back to what opened it or, with that gone, to the nearest thing left that can take it.
//
// Closed, it is one hidden element and listens to nothing.
import {
  createElement,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  type SyntheticEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { neverTheBrowsers } from './choice.ts';
import { densityAt } from './density.ts';
import { followScope, revealIn, watchSize } from './float.ts';
import { focusIsIn, holdTab, leaveFocus } from './focus.ts';
import { Glyph } from './glyphs.ts';
import { holdScrollKey, holdWheel } from './hold-page.ts';
import { IconButton } from './icon-button.ts';
import { endKey, ESC_BEFORE_TIPS, openedFrom, pressedAway, useLayer } from './layers.ts';
import { byPointer } from './lift-guard.ts';
import { typedFieldAt, useHostedMenu } from './menu-host.ts';
import { useMessages } from './messages-provider.ts';
import { cx, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { RowContext } from './row-context.ts';
import { useInsets } from './safe-area.ts';
import { guardHeldKey, guardSecondPress, IN_FLIGHT_MS, SECOND_MS } from './second-press.ts';
import { CLOSE_MS, DIM_MS, lessMotion, scopeAt, Sheet, SheetSteerContext, type Detent, type SheetSteer } from './sheet.ts';
import { useLatest } from './use-pointer-drag.ts';
import { goBack, keepWay, take, wayBack, type WayBack } from './way-back.ts';

/** How a person left it: Esc (or the system's Back), a press on the scrim, its close button (or a pull down). */
type Why = 'esc' | 'scrim' | 'close';

export type DialogProps = {
  /** Whether it is there. The application's alone: a dialog never closes itself. */
  open: boolean;
  /** A way out was taken: Esc or the system's Back, a press begun and ended on the scrim, the close button or a pull down. */
  onClose(why: 'esc' | 'scrim' | 'close'): void;
  /** What it is about, in a few words. Its accessible name. */
  title: string;
  /** The sentence under the title. */
  description?: ReactNode;
  /** What stands between the sentence and the buttons: made anew at each opening, gone once it has closed. */
  children?: ReactNode;
  /** Its buttons: the quiet ones first, the one that does it last. */
  footer?: ReactNode;
  /** Why the last try did not work, over the buttons in the danger colour; read out once as it comes. */
  error?: ReactNode;
  /** 400, 480 or 640 px, and never more than the window less 32. Default medium. */
  width?: 'narrow' | 'medium' | 'wide';
  /** false: no Esc, no scrim, no close button; its own buttons are the way out. Default true. */
  dismissible?: boolean;
  /** alertdialog: a question that waits for its answer. Default dialog. */
  role?: 'dialog' | 'alertdialog';
  /** What has the focus as it opens. Default the dialog itself. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Attributes of yours that your stylesheet starts from ({ 'data-app': '' }). It is drawn at the end of the body, where they
   *  are not in force, and what the page round your application gives a heading would be its title's: it carries them itself.
   *  Theme and density come along by themselves. */
  scope?: Readonly<Record<`data-${string}`, string>>;
  ref?: Ref<HTMLDivElement>;
};

/** What a part made on the dialog asks of it besides (Confirm). Not part of the package's API. */
export type DialogWays = {
  /** One of its own buttons is the way out, by this word: no close button is drawn. */
  way?: string;
  /** It is tried again: what the last try said is taken down, and its room is kept. */
  again?: boolean;
  /** Closed, for another that comes in its place once it has gone. */
  next?: boolean;
  /** Hears every key pressed in it, before what has the focus does. */
  onKey?(event: ReactKeyboardEvent<HTMLElement>): void;
  /** It has closed and is drawn no more. */
  onGone?(): void;
  /** Drawn whole by the part (the command palette), which is told whether it is a sheet: no head, no foot, its title said and not
   *  shown, and under a finger a full sheet. With the classes of its window, of that window's layer and of its sheet, and
   *  what the layer of either carries besides. */
  whole?: { className: string; layer: string; sheet: string; scope?: Readonly<Record<string, string>> | undefined; draw(sheet: boolean): ReactNode };
};

const FIT: readonly Detent[] = ['fit'];
/** What a browser lights up as a finger comes down on it. */
const LIGHTS = 'a, button, input, label, select, summary, textarea';
const FULL: readonly Detent[] = ['full'];

/**
 * An event that goes no further up React's tree, which hands on what happens in the dialog, drawn at the end of the body,
 * to whatever draws it. The page's own listeners hear it as ever: a drag begun in it ends on the window, a list of the
 * application's closes at a press beside it, and Esc is the layer stack's.
 */
const endHere = (event: SyntheticEvent): void => void (event.isPropagationStopped = () => true);
/** What is pressed, turned, dragged, typed, copied or sent in it. */
const ITS_OWN = Object.fromEntries(
  (
    'PointerDown PointerUp MouseDown MouseUp TouchStart TouchEnd Click DoubleClick AuxClick Wheel DragStart DragEnter DragOver ' +
    'DragLeave Drop DragEnd KeyUp Input Change Copy Cut Paste Submit Reset'
  )
    .split(' ')
    .map((name) => [`on${name}`, endHere]),
);

/** What scrolls when it is taller than its room: the window's body, or the sheet's. */
const scroller = (surface: Element): HTMLElement | null => surface.querySelector('.pu-sheet__body, .pu-dialog__body');

/** The scrims of what is going, and of what is there. */
const GOING = '.pu-dialog-layer[data-state="closed"] > .pu-dialog__scrim, .pu-sheet-layer[data-closing] > .pu-sheet__scrim';
const THERE = '.pu-dialog-layer[data-state="open"] > .pu-dialog__scrim, .pu-sheet-layer:not([data-closing]) > .pu-sheet__scrim';
const scrimOf = (surface: Element): Element | null => surface.parentElement?.querySelector('.pu-dialog__scrim, .pu-sheet__scrim') ?? null;
/** How dim it is now, from 0 to 1. */
const dimOf = (scrim: Element | null): number => Number((scrim && scrim.ownerDocument.defaultView?.getComputedStyle(scrim).opacity) || 1);
/** Where it is still on its way, a scrim is at its end at once; and whether it was. */
function endAtOnce(scrim: Element): boolean {
  const coming = scrim.getAnimations?.() ?? [];
  for (const move of coming) move.finish();
  return coming.length > 0;
}

/** The pages a dialog has just left dim, and how dim, for another that comes at once; and for how long (ms). */
const leftDim = new WeakMap<Document, number>();
const LEFT_MS = 50;

function leaveDim(doc: Document, dim = 1): void {
  leftDim.set(doc, dim);
  setTimeout(() => leftDim.delete(doc), LEFT_MS);
}

/** How dim the page is as a dialog comes, from 0 to 1. One that goes as it comes hands that over: its own scrim is seen no
 *  more, and the new one's begins there, so the page does not blink between them. */
function takeDim(doc: Document): number {
  let dim = leftDim.get(doc) ?? 0;
  for (const scrim of doc.querySelectorAll(GOING)) {
    dim = Math.max(dim, dimOf(scrim));
    scrim.setAttribute('data-given', '');
  }
  return dim;
}

/** One that goes hands it over as well to what came a moment before (`if (await ask(…)) setOpen(true)`), whose scrim is
 *  still on its way: that one is at its end at once. */
function giveDim(el: Element): void {
  for (const scrim of el.ownerDocument.querySelectorAll(THERE)) {
    if (endAtOnce(scrim)) scrimOf(el)?.setAttribute('data-given', '');
  }
}

/** One opening. */
type Turn = {
  /** Where the keyboard goes after it, and what had it last in the dialog. */
  way: WayBack;
  at: Element | null;
  /** When it was opened, as events are timed; and the keys that went down in it. */
  since: number;
  keys: Map<string, KeyboardEvent>;
  /** The last press anywhere in the page, and whether it was one on the dialog or its scrim: not a finger's that was on
   *  its way as the dialog came; and the last click a pointer made in it. */
  press: { event: PointerEvent; here: boolean } | null;
  click: { event: MouseEvent; at: number } | null;
  /** Whether a finger's tap has answered nothing in it: the next is one of its own, as quickly as it comes, though a
   *  browser counts it as the second of two. */
  tapped: boolean;
};

/** By a finger, or a pen. */
const byFinger = (press: PointerEvent | undefined): boolean => press?.pointerType === 'touch' || press?.pointerType === 'pen';

/**
 * A question or a form over the page. While it is open the rest of the page is inert, a notice that you draw yourself with
 * it: a press on that one lands on the scrim, which closes the dialog. What a Toaster shows stays in reach, over it.
 */
export function Dialog(props: DialogProps): JSX.Element {
  return createElement(DialogBase, props);
}

export function DialogBase(props: DialogProps & DialogWays): JSX.Element {
  const { open } = props;
  const words = useMessages();
  const id = useId();
  const home = useRef<HTMLSpanElement | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  // Its form is the scope's as it opens.
  const [form, setForm] = useState<'window' | 'sheet' | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // While it closes it goes on saying what it said: an application often lets go of the question as it closes it.
  const kept = useRef(props);
  if (open) kept.current = props;
  const { title, description, children, footer, error, width = 'medium', dismissible = true, role = 'dialog', way, again = false, whole, ref } = kept.current;
  const now = useLatest(props);

  // What had the focus, read while the page is still as it was: what opens a dialog may close (a popover) or be taken
  // away with the very press that opens it.
  const drawn = useRef(false);
  const turn = useRef<Turn | null>(null);
  if (open && !drawn.current && typeof document !== 'undefined') {
    const doc = home.current?.ownerDocument ?? document;
    const had = doc.activeElement;
    turn.current = {
      way: wayBack(had instanceof HTMLElement && had !== doc.body ? had : null),
      at: null,
      since: doc.defaultView?.performance.now() ?? 0,
      keys: new Map(),
      press: null,
      click: null,
      tapped: false,
    };
  }

  const asked = useCallback((why: Why): void => {
    const { open: on, dismissible: can = true, onClose } = now.current;
    if (!on || !can) return;
    // Left by a press, a field keeps what was typed in it, before the dialog goes. (Esc the field heard first.)
    if (why !== 'esc') leaveFocus(surface.current);
    onClose(why);
    // Kept open all the same after a pull down, its sheet stands up again.
    redraw();
  }, []);

  /** Whether it is on the dialog or its scrim, and not on what was opened from it. */
  const isHere = (target: EventTarget | null): boolean => Boolean(surface.current?.parentElement?.contains(target as Node));

  /** Focus goes back, and what closed it goes no further: a key held on, or that closed it at its keydown and presses what
   *  has the focus next; a second press of a double click. */
  const leave = (el: HTMLElement): void => {
    const mine = turn.current;
    if (!mine) return;
    const doc = el.ownerDocument;
    for (const key of mine.keys.values()) guardHeldKey(key, true);
    if (mine.click && Date.now() - mine.click.at < SECOND_MS) guardSecondPress(mine.click.event);
    const at = doc.activeElement;
    if (focusIsIn(doc, el) || (at && openedFrom(el, at))) goBack(doc, mine.way);
  };

  /** The keyboard stays in it: lost with what had it (a list that closed, a step of a form that gave way to the next), it
   *  is where it last was, or on the dialog. Never back in a field that was left (a phone's Done puts its keyboard away). */
  const stay = (): void => {
    const el = surface.current;
    if (!el || !now.current.open || !focusIsIn(el.ownerDocument, null)) return;
    const at = turn.current?.at ?? null;
    if (typedFieldAt(at) || !take(at)) take(el);
  };

  // Its layer, its window or its sheet are its children, whose effects run first: as these run the page is already
  // inert, or live again.
  const last = useRef<HTMLDivElement | null>(null);
  const dim = useRef(0);
  useBrowserLayoutEffect(() => {
    drawn.current = open;
    if (!open || !home.current) return;
    const before = takeDim(home.current.ownerDocument);
    const mine = form && surface.current && scrimOf(surface.current);
    if (mine) {
      // Opened again before it had gone: its own scrim is seen again, at its end at once where it takes another's place.
      mine.removeAttribute('data-given');
      if (before) endAtOnce(mine);
    } else dim.current = before;
    setForm(densityAt(home.current) === 'touch' ? 'sheet' : 'window');
  }, [open]);
  useBrowserLayoutEffect(
    () => () => {
      if (drawn.current && last.current) leaveDim(last.current.ownerDocument);
    },
    [],
  );
  useBrowserLayoutEffect(() => {
    const el = surface.current;
    if (!form || !el) return;
    if (!open) {
      giveDim(el);
      leave(el);
      return;
    }
    last.current = el;
    if (turn.current) keepWay(el, turn.current.way);
    const doc = el.ownerDocument;
    const first = now.current.initialFocus?.current;
    if (first && el.contains(first)) first.focus({ preventScroll: true });
    // One that took the focus as it was drawn (autoFocus) keeps it.
    if (!el.contains(doc.activeElement)) el.focus({ preventScroll: true });
    const box = scroller(el);
    if (box && box !== doc.activeElement && box.contains(doc.activeElement)) revealIn(box, doc.activeElement as HTMLElement);
    // From the first frame that shows it to when the finger went down: a busy page draws late, and hears late what was
    // pressed before there was anything to see.
    const view = doc.defaultView!;
    let seen = Infinity;
    const onItsWay = (event: Event): boolean => event.timeStamp - seen < IN_FLIGHT_MS;
    // A press beside something opened from it (a list, a popover) closes that, and no more: its click is stopped below.
    // What had the keyboard went with it.
    const pressed = (event: PointerEvent): void => {
      const mine = turn.current;
      const here = isHere(event.target);
      const early = here && byFinger(event) && onItsWay(event);
      if (mine) {
        mine.press = { event, here: here && !early };
        mine.tapped ||= early;
      }
      setTimeout(stay, 0);
    };
    // Nor does one that answers nothing look taken: no button lights up under it. Anywhere else it scrolls, and pulls the
    // sheet down, as ever.
    const touched = (event: TouchEvent): void => {
      if (event.cancelable && onItsWay(event) && isHere(event.target) && (event.target as Element).closest(LIGHTS)) event.preventDefault();
    };
    const deaf = (): void => doc.removeEventListener('touchstart', touched, true);
    doc.addEventListener('pointerdown', pressed, true);
    doc.addEventListener('touchstart', touched, { capture: true, passive: false });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = view.requestAnimationFrame(() => {
      seen = view.performance.now();
      timer = setTimeout(deaf, IN_FLIGHT_MS);
    });
    const stop = holdWheel(doc);
    return () => {
      doc.removeEventListener('pointerdown', pressed, true);
      view.cancelAnimationFrame(frame);
      clearTimeout(timer);
      deaf();
      stop();
    };
  }, [open, form]);
  useEffect(
    () => () => {
      // Taken off the page while it was open, with what asked for it.
      if (drawn.current && last.current && !last.current.isConnected) leave(last.current);
    },
    [],
  );
  useEffect(() => {
    if (open && form) stay();
  });
  useEffect(() => {
    if (open || !form) return;
    const gone = (): void => {
      if (now.current.next && last.current) leaveDim(last.current.ownerDocument, dimOf(scrimOf(last.current)));
      setForm(null);
      now.current.onGone?.();
    };
    const timer = setTimeout(gone, lessMotion(home.current?.ownerDocument.defaultView) ? DIM_MS : CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, form]);

  const why = Boolean(error);
  const foot = Boolean(footer) || why;
  // Whether it scrolls, and on which side there is more; and how much of a sheet its buttons cover: a field brought into
  // view stops short of them, and where they would leave it no room (a phone on its side, its keyboard up) they scroll
  // with the rest. And the room of what says why a try failed: it comes over the buttons, which stay under the pointer as
  // a window grows up by as much (its stylesheet).
  useBrowserLayoutEffect(() => {
    const el = surface.current;
    const box = el && scroller(el);
    if (!open || !form || !box) return;
    const buttons = el.querySelector<HTMLElement>('.pu-dialog__foot');
    const measure = (): void => {
      const said = el.querySelector<HTMLElement>('.pu-dialog__error');
      // To the part of a pixel: rounded, the buttons would move by it.
      const room = said ? parseFloat(el.ownerDocument.defaultView?.getComputedStyle(said).height ?? '') || said.offsetHeight : 0;
      el.parentElement?.style.setProperty('--pu-dialog-why', `${room}px`);
      const covered = buttons?.offsetHeight ?? 0;
      const more = box.scrollHeight - box.clientHeight;
      const short = form === 'sheet' && more > 1 && box.clientHeight < covered * 2;
      el.style.setProperty('--pu-dialog-foot', `${covered}px`);
      el.toggleAttribute('data-scrolls', more > 1);
      el.toggleAttribute('data-short', short);
      el.toggleAttribute('data-above', !short && box.scrollTop > 1);
      el.toggleAttribute('data-below', !short && more - box.scrollTop > 1);
    };
    measure();
    box.addEventListener('scroll', measure, { passive: true });
    const stop = watchSize([box, box.firstElementChild, buttons], measure);
    return () => {
      box.removeEventListener('scroll', measure);
      stop();
    };
  }, [open, form, foot, why]);

  // Its own menu, where there is a provider: the way out, or that there is none now. Not the window's, whose commands
  // act on the page that waits.
  const wayOut = way ?? words.close;
  useHostedMenu(surface, form ? [{ id: 'close', label: wayOut, keys: 'Esc', onSelect: () => asked('close'), ...(dismissible ? {} : { disabled: true }) }] : [], 'dialog', title, {
    accepts: (_, how) => how !== 'touch',
  });

  /** A key that would scroll the page scrolls the dialog, or nothing. What is opened from it answers for its own. */
  const holdScroll = (event: ReactKeyboardEvent<HTMLElement>): void => {
    const el = surface.current;
    if (el?.contains(event.target as Node)) holdScrollKey(event.nativeEvent, [scroller(el), el]);
  };

  // Every key and press made in it, and in what is opened from it, on the way in and on the way out.
  const heard = {
    ...ITS_OWN,
    onFocusCapture: (event: ReactFocusEvent<HTMLElement>): void => {
      if (turn.current && surface.current?.contains(event.target)) turn.current.at = event.target;
    },
    onKeyDownCapture: (event: ReactKeyboardEvent<HTMLElement>): void => {
      const keys = turn.current?.keys;
      const code = event.nativeEvent.code || event.key;
      if (event.repeat && (event.key === 'Escape' || !keys?.has(code))) {
        // Held since before it opened: that press goes on, and answers nothing. Esc held is one Esc.
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!event.repeat) keys?.set(code, event.nativeEvent);
      now.current.onKey?.(event);
    },
    onKeyPressCapture: (event: ReactKeyboardEvent<HTMLElement>): void => {
      // Opened at a keydown (a row's ↵), the rest of that press lands in it: it types nothing there, and answers nothing.
      const mine = turn.current;
      if (!mine || mine.keys.has(event.nativeEvent.code || event.key) || event.timeStamp > mine.since) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onKeyUpCapture: (event: ReactKeyboardEvent<HTMLElement>): void => {
      turn.current?.keys.delete(event.nativeEvent.code || event.key);
    },
    onMouseDownCapture: (event: ReactMouseEvent<HTMLElement>): void => {
      // Of a finger that went down elsewhere, or too early, the browser makes one up as it lifts, on what is there by
      // then: the focus stays where it is, on the answer that changes nothing.
      if (isHere(event.target) && !turn.current?.press?.here) event.preventDefault();
    },
    onClickCapture: (event: ReactMouseEvent<HTMLElement>): void => {
      const mine = turn.current;
      if (!mine || !byPointer(event.nativeEvent)) return;
      const { press } = mine;
      const here = isHere(event.target);
      // A finger's click lands on what is there as it lifts, wherever it went down: on what stood over the dialog and
      // kept it from every press, or on the page before the dialog came. That one names its pointer and no press of it
      // was heard here; a reader's names none.
      const elsewhere = press ? !press.here : Boolean((event.nativeEvent as PointerEvent).pointerType);
      // The first press of these two opened it; or this one began elsewhere or too early, or closed what stood over it.
      if ((!mine.click && !mine.tapped && event.detail > 1) || (here && (elsewhere || (press && pressedAway(press.event))))) {
        mine.tapped ||= byFinger(press ? press.event : (event.nativeEvent as PointerEvent));
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      mine.click = { event: event.nativeEvent, at: Date.now() };
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>): void => {
      if (form === 'window' && surface.current?.contains(event.target as Node)) holdTab(event, surface.current);
      endKey(event);
      // A panel's arrows are the panel's: it scrolls by what nothing bound in it took.
      holdScroll(event);
      endHere(event);
    },
    onKeyPress: (event: ReactKeyboardEvent<HTMLElement>): void => {
      holdScroll(event);
      event.stopPropagation();
    },
    onContextMenu: (event: ReactMouseEvent<HTMLElement>): void => {
      if (!typedFieldAt(event.target as Element)) neverTheBrowsers(event);
      endHere(event);
    },
  };

  const theirRef = useMemo(() => joinRefs(surface, ref), [ref]);
  const says = {
    ...props.scope,
    role,
    'aria-label': whole ? title : undefined,
    'aria-labelledby': whole ? undefined : `${id}-title`,
    'aria-describedby': description === undefined ? undefined : `${id}-text`,
    'data-state': open ? 'open' : 'closed',
    'data-pu-dialog': '',
  };
  const inside = !form ? null : whole ? whole.draw(form === 'sheet') : [
    createElement(
      'div',
      // Its Esc is not a tooltip's first: "Close", shown from the keyboard, says the very key.
      { key: 'head', className: 'pu-dialog__head', [ESC_BEFORE_TIPS]: '' },
      createElement('h2', { id: `${id}-title`, className: 'pu-dialog__title', dir: 'auto' }, title),
      dismissible && way === undefined
        ? createElement(IconButton, { className: 'pu-dialog__close', icon: createElement(Glyph, { name: 'cross' }), label: words.close, keys: 'Esc', onClick: () => asked('close') })
        : null,
    ),
    createElement(
      'div',
      { key: 'body', className: 'pu-dialog__body' },
      createElement(
        'div',
        { className: 'pu-dialog__inner' },
        description === undefined ? null : createElement('div', { id: `${id}-text`, className: 'pu-dialog__text', dir: 'auto' }, description),
        children,
      ),
    ),
    foot
      ? createElement(
          'div',
          { key: 'foot', className: 'pu-dialog__foot' },
          // Another element for each try: the same words after it are news again to a reader.
          why ? createElement('div', { key: again ? 'room' : 'why', className: 'pu-dialog__error', dir: 'auto', ...(again ? { 'aria-hidden': true } : { role: 'alert' }) }, error) : null,
          footer ? createElement('div', { className: 'pu-dialog__actions' }, footer) : null,
        )
      : null,
  ];
  const scrim = { dim: dim.current, stays: Boolean(props.next) };
  // Under the touch scope: a sheet as tall as what it holds, up to a full one.
  const steer: SheetSteer = {
    land: () => null,
    giveBack: () => null,
    back: () => {
      asked('esc');
      return true;
    },
    scrim: () => asked('scrim'),
    says,
    firm: true,
    scope: whole?.scope,
    ...scrim,
  };
  return createElement(
    'span',
    { ref: home, hidden: true, 'data-pu-dialog-home': '', ...heard },
    form === 'sheet'
      ? createElement(
          SheetSteerContext.Provider,
          { value: steer },
          createElement(Sheet, {
            modal: true,
            detents: whole ? FULL : FIT,
            detent: open ? (whole ? 'full' : 'fit') : 'closed',
            onDetent: (to) => to === 'closed' && asked('close'),
            closable: dismissible,
            className: cx('pu-dialog-sheet', whole?.sheet),
            ref: theirRef,
            children: inside,
          }),
        )
      : form
        ? createElement(DialogWindow, { open, home, asked, scrim, layerClass: whole?.layer, scope: whole?.scope, props: { ...says, ref: theirRef, className: cx('pu-dialog', whole?.className), 'data-width': width }, children: inside })
        : null,
  );
}

type WindowProps = { open: boolean; home: RefObject<HTMLElement | null>; asked(why: Why): void; scrim: { dim: number; stays: boolean }; layerClass: string | undefined; scope: Readonly<Record<string, string>> | undefined; props: Record<string, unknown>; children: ReactNode };

/** The desk's form: a scrim, and the dialog in the middle of what is left of the window, a little above it. */
function DialogWindow({ open, home, asked, scrim, layerClass, scope, props, children }: WindowProps): JSX.Element {
  const layer = useRef<HTMLDivElement | null>(null);
  // A tablet with a mouse has a keyboard on its screen too: the dialog stands above it.
  useInsets(true);
  useLayer(open, {
    modal: true,
    // The scrim is the dialog's: a press there is its own to answer, once it has ended there too.
    holds: (node) => Boolean(layer.current?.contains(node)),
    surface: () => layer.current,
    opener: () => home.current,
    escape: () => asked('esc'),
  });
  useBrowserLayoutEffect(() => (layer.current ? followScope(() => home.current, layer.current) : undefined), []);
  const prevent = (event: ReactMouseEvent): void => event.preventDefault();
  return createPortal(
    createElement(
      'div',
      { ref: layer, className: cx('pu-dialog-layer', layerClass), 'data-state': open ? 'open' : 'closed', inert: !open || undefined, ...scope, ...scopeAt(home.current) },
      createElement('div', {
        className: 'pu-dialog__scrim',
        'aria-hidden': true,
        'data-stays': scrim.stays || undefined,
        style: { '--pu-dialog-dim': scrim.dim } as Record<string, number>,
        onMouseDown: prevent,
        onClick: () => asked('scrim'),
        onContextMenu: prevent,
      }),
      createElement(
        'div',
        // Out of reach by itself as it closes. The layer stack marks the whole layer inert under a question over it, and
        // takes that mark off as the question goes, whoever else has made it inert meanwhile.
        { inert: !open || undefined, 'aria-modal': true, tabIndex: -1, 'data-density': 'comfortable', ...props },
        // What is in it is not in the row it was opened from.
        createElement(RowContext.Provider, { value: null }, children),
      ),
    ),
    home.current?.ownerDocument.body ?? document.body,
  ) as unknown as JSX.Element;
}
