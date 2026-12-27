'use client';
// Composer: where the message of a chat is written. Its field is one line tall, and taller as the text needs it, up to a
// few. What is sent along stands over the field. Under it are Add, the application's own tools, who answers, and Send,
// whose place is Stop's while an answer is being made and nothing is typed.
//
// It sends nothing itself and keeps no history: it gives the application one message, once (composer-text.ts), and never
// loses what is written: a draft for each chat, what the field holds when a message is taken back, what is typed while
// another message leaves.
//
// - Send and Stop. A press counts for what the button was as it went down; and for half a second after something else than
//   typing has made the one the other (a message sent, an answer that ended), for what it was before. So a press aimed at
//   Stop never sends, and the second press of a double one, or ↵ and a press together, never stops what was just asked.
// - Under a finger ↵ makes a line and Send sends: there is no ⇧ at hand. ⌘ ↵ sends in every scope.
// - Files let go anywhere on it, or pasted, are given to the application all together (carried-files.ts).
import {
  createElement as h,
  Fragment,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type FocusEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { flushSync } from 'react-dom';
import { ArrowUpIcon, ClockIcon, CloseIcon, ExpandIcon, PlusIcon, StopIcon } from '../icons/icons.ts';
import { useAboveKeyboard } from './above-keyboard.ts';
import { announce } from './announce.ts';
import { Button, pressKeys } from './button.ts';
import { pastedFiles, useCarried } from './carried-files.ts';
import { useChatMessages } from './chat-messages.ts';
import { neverTheBrowsers } from './choice.ts';
import { isComposed } from './composed.ts';
import { ComposerHousingContext } from './composer-housing.ts';
import { useSlash } from './composer-slash.ts';
import { useMessageText, type ComposerSend } from './composer-text.ts';
import { useTouchScope } from './density.ts';
import { fieldLines } from './field-commands.ts';
import { watchSize } from './float.ts';
import { rememberOpener, returnFocus, type Opener } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { growField, growsItself } from './grow-field.ts';
import { IconButton } from './icon-button.ts';
import { useInPlace } from './in-place.ts';
import { ariaKeys, keyTiles, useKeyPlatform } from './key-hint.ts';
import { keyboardOf, matchKeys } from './match-keys.ts';
import { MayBeCut } from './may-be-cut.ts';
import { controlAt, typedFieldAt, useHostedMenu } from './menu-host.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { useMessages } from './messages-provider.ts';
import { useOpeningRow } from './opening-row.ts';
import { isMenuKey, menuNamed, partMenu, placeAt, type MenuPlace } from './part-menu.ts';
import { goesNoFurther, joinRefs, ownEvents, useBrowserLayoutEffect } from './parts.ts';
import { guardHeldKey, guardSecondPress, pressOnce, SECOND_MS } from './second-press.ts';
import { keysOf, type Attachment } from './talk-model.ts';
import { keepsKey } from './text-keys.ts';
import { Tooltip } from './tooltip.ts';
import type { Controlled } from './value.ts';

export type { ComposerSend } from './composer-text.ts';

export type ComposerProps = (Controlled<string> | { value?: undefined; defaultValue?: undefined }) & {
  /**
   * Told as often as the text changes: for a letter, a paste, a draft that has come back, a line of the list under "/"
   * that took the slash away. With `value` the application gives it back; what the person types is drawn at once whether
   * it does or not, and a value that it was not told in the last five seconds takes the field's place. (So a text that the
   * application changes, to capitals say, is given back at once: later it would take what has been typed meanwhile.)
   */
  onChange?(text: string): void;
  /**
   * A message, by ↵ or by Send: its text and its attachments, once. Never while `held`, nor with nothing to send.
   *
   * With `value`, the application empties the field by giving "", once for each message, as it takes it or within five
   * seconds of its answer. Until then the message may stand there, but it is not sent again, and it leaves as the next one
   * begins: what is typed after it is a message of its own. Without `value` the field empties itself.
   *
   * So from the sending until five seconds after the answer an empty `value` is about that message, and what has been typed
   * since stays. A Clear button of your own takes the words out as the hand does, whatever is on its way, by the field's
   * `ref`: `field.focus(); field.select(); document.execCommand('delete')`.
   *
   * A message that was not taken is in the field again, over what was typed since: answer `false`, or give a promise of
   * `false`. (A promise that fails does the same, and the browser reports what it failed with.) What went along with it is
   * the application's to give back.
   */
  onSend(message: ComposerSend): void;
  /** What is sent along with the text: a chip for each thing, first in the box. What is shown is what is sent: take off what
   *  has gone along as the message is taken, or it goes with the next one too. */
  attachments?: readonly Attachment[];
  /** The × of a chip. Left out, the chips have none. */
  onRemoveAttachment?(id: string): void;
  /** The files let go anywhere on the composer, or pasted into it: all of them in one call. Left out, it takes none. */
  onFiles?(files: readonly File[]): void;
  /** The lines that Add (+) opens: whatever a message can take along. Without any there is no Add. Where a line has
   *  `items`, the list under "/" shows those next, in its own place. */
  addMenu?: readonly MenuEntry[];
  /** A "/" typed at the start of the field brings up the same lines, to be chosen with the keys. Default true. */
  slash?: boolean;
  /** Icon buttons after Add. */
  tools?: ReactNode;
  /** Before Send: who answers (AnswererChip). */
  end?: ReactNode;
  /** An answer is being made. Send is Stop then, as long as nothing is typed; with a text, it says that the message waits
   *  until the answer has ended. */
  working?: boolean;
  /** Stop, or Esc. Left out, there is no Stop. */
  onStop?(): void;
  /** Sending is held, and why: said over the field, which goes on taking words. */
  held?: string;
  /** What can be done about that, as a button beside it: Connect, Update. */
  heldAction?: { label: string; onPress(): void };
  /** Messages sent meanwhile, which wait for the answer to end. */
  waiting?: readonly { id: string; text: string }[];
  /** `edit`: its text is in the field again, after what is typed there; `remove`: it is not to go. Either way, take it out
   *  of `waiting`. */
  onWaiting?(id: string, what: 'edit' | 'remove'): void;
  /** Asked as ↑ is pressed with nothing typed: the message sent last, to be written anew; or null. */
  onEditLast?(): string | null;
  placeholder?: string;
  /** The most lines the field is tall: a longer text scrolls in it. Default 6. */
  lines?: number;
  /** Keeps what is typed for the session under this name, so that a reload finds it. A page that shows more than one chat
   *  needs a name for each: another name is another text, and a message that fails goes back to the chat of its name. What
   *  you give in the second after you have opened a chat is taken as that chat's text, and what is typed there meanwhile
   *  stays.
   *
   *  A new chat may go without, until it has a name of its own. Its words are there again when it is shown again (the field
   *  keeps them: not after a reload, nor in a Composer made anew), and they go along under the name it gets. But a name that
   *  has a draft already, or that comes with a `value` of yours, is an old chat's, and each keeps its own. An empty `value`
   *  says that too, until something has been sent in the new chat: from then on an old one with nothing in it cannot be told
   *  from the name that the new one gets, and takes the words along. Where that matters, and where each chat has a Composer
   *  made anew, give a new chat a name from the start, one that it keeps. Give an old one's with its first drawing: what is
   *  typed before that is the new chat's.
   *
   *  (A message that was on its way as the page was loaded again is no draft: whether it was taken is the application's to
   *  ask.) */
  draftKey?: string;
  /** The field's name. Default: "Message". */
  label?: string;
  /** The field. */
  ref?: Ref<HTMLTextAreaElement>;
};

const NOTHING: readonly never[] = [];

/** Words on one line; whole in a tooltip where they are cut. */
const oneLine = (label: string, attributes: { id?: string; className: string }): ReactElement => h(MayBeCut, { label, children: h('span', { ...attributes, dir: 'auto' }, label) });

export function Composer(props: ComposerProps): JSX.Element {
  const { attachments = NOTHING, onRemoveAttachment, onFiles, addMenu = NOTHING, slash = true, working = false, onStop, heldAction, waiting = NOTHING, onWaiting } = props;
  const held = props.held || undefined;
  const words = useChatMessages();
  const messages = useMessages();
  const fieldWords = useFrameMessages();
  const platform = useKeyPlatform();
  const housing = useContext(ComposerHousingContext);
  const folded = housing?.folded ?? false;
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const label = props.label ?? words.message;
  const touch = useTouchScope(() => root.current);
  const message = useMessageText(props, field);
  const list = useSlash({ entries: slash ? addMenu : NOTHING, message, field, box, label: words.add });
  const { text } = message;
  // Made in the place of another field of the same window: it goes on with what was typed there, if nobody else holds it.
  useBrowserLayoutEffect(() => {
    const was = housing?.typed?.current;
    if (was?.text && was.form !== housing!.form && was.name === props.draftKey && props.value === undefined) message.put(was.text);
  }, []);
  useBrowserLayoutEffect(() => {
    if (housing?.typed) housing.typed.current = { form: housing.form, name: props.draftKey, text: message.next };
  });

  // ------------------------------------------------------------------------------------------- Send and Stop
  const is = working && onStop !== undefined && !message.next.trim() ? 'stop' : 'send';
  const off = is === 'send' && (held !== undefined || !message.ready);
  const drawn = useRef<{ is: typeof is; before: typeof is; since: number }>({ is, before: is, since: Number.NEGATIVE_INFINITY });
  const typing = useRef(false);
  useBrowserLayoutEffect(() => {
    if (drawn.current.is !== is) drawn.current = { is, before: drawn.current.is, since: typing.current ? Number.NEGATIVE_INFINITY : performance.now() };
    typing.current = false;
  });
  /** What a press that begins now is aimed at. */
  const meant = (): typeof is => (performance.now() - drawn.current.since < SECOND_MS ? drawn.current.before : drawn.current.is);
  const down = useRef<typeof is | 'nothing' | null>(null);
  const ending = useRef(false);
  /** When there was last something to stop. */
  const ended = useRef(Number.NEGATIVE_INFINITY);
  const stops = working && onStop !== undefined;
  useBrowserLayoutEffect(() => {
    if (!stops) return;
    return () => {
      ended.current = performance.now();
    };
  }, [stops]);

  const send = (): void => {
    if (held) {
      if (message.ready) announce(held, field.current?.ownerDocument);
      return;
    }
    // At a word of an input method's, Send ends the word first, as leaving the field does: else the word would still be
    // the method's to put into a field that has been emptied. (What the application makes of the word is drawn then, and is
    // what is sent.)
    const el = field.current;
    if (el && message.isComposing()) {
      ending.current = true;
      flushSync(() => el.blur());
      ending.current = false;
      el.focus({ preventScroll: true });
    }
    message.send();
  };
  const onPress = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    const aim = down.current ?? meant();
    down.current = null;
    if (aim !== is) return;
    guardSecondPress(event.nativeEvent);
    if (is === 'stop') onStop!();
    else send();
  };

  // ------------------------------------------------------------------------------------------------ the field
  const os = (): ReturnType<typeof keyboardOf> => keyboardOf(field.current?.ownerDocument);
  const [menu, setMenu] = useState<{ at: MenuPlace; lines: readonly MenuEntry[] } | null>(null);
  const host = useHostedMenu(field, addMenu, 'message', label, { fields: true });
  const openMenu = (at: MenuPlace, element: HTMLTextAreaElement): void => {
    const own = fieldLines(element, fieldWords, () => fieldWords.pasteByKeys(keyTiles('⌘ V', platform).join(' ')));
    setMenu({ at, lines: addMenu.length ? [...own, { type: 'separator' }, ...addMenu] : own });
  };

  /** What had the keyboard before the field. */
  const before = useRef<Opener | null>(null);
  /** The window has lost the keyboard, and not the field; or the field has, for the moment a word takes to end. */
  const away = useRef(false);
  /** 'leaving': something beside it has the focus, and the phone's keyboard is still up. */
  const [inHand, setInHand] = useState<boolean | 'leaving'>(false);
  const leave = (element: HTMLTextAreaElement): void => {
    if (before.current) returnFocus(element.ownerDocument, before.current);
    else housing?.talk?.()?.focus({ preventScroll: true });
    if (element.ownerDocument.activeElement === element) element.blur();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>): void => {
    const { key, currentTarget: element, nativeEvent: press } = event;
    if (isComposed(press)) {
      goesNoFurther(event);
      return;
    }
    if (isMenuKey(event)) {
      if (host) return;
      event.preventDefault();
      goesNoFurther(event);
      openMenu(placeAt(element), element);
      return;
    }
    if (list.key(event)) return;
    const bare = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
    const chord = matchKeys(press, '⌘ ↵', os());
    if (chord || (bare && !touch && matchKeys(press, '↵', os()))) {
      // With nothing to send, a chord is the application's.
      if (chord && !message.ready) return;
      event.preventDefault();
      goesNoFurther(event);
      if (event.repeat) return;
      guardHeldKey(press);
      send();
      return;
    }
    if (key === 'Escape') {
      // Never the chat's: one Esc does one thing, and held it does it once.
      event.preventDefault();
      goesNoFurther(event);
      if (event.repeat) return;
      if (working && onStop) onStop();
      // (Aimed at Stop as the answer ended, it does nothing: the keyboard would go, and with it what is typed next.)
      else if (performance.now() - ended.current >= SECOND_MS) leave(element);
      return;
    }
    if (key === 'ArrowUp' && bare && !message.next) {
      const last = props.onEditLast?.();
      if (typeof last === 'string' && last) {
        event.preventDefault();
        guardHeldKey(press);
        message.put(last);
      }
    }
    const redo = matchKeys(press, '⇧ ⌘ Z', os()) || (os() !== 'mac' && matchKeys(press, '⌘ Y', os()));
    if (redo || matchKeys(press, '⌘ Z', os())) {
      if (message.undoes(redo)) goesNoFurther(event);
      return;
    }
    if (keepsKey(press, os())) goesNoFurther(event);
  };

  // As tall as its text, up to its lines: by the browser where it sizes a field by its text, else measured.
  useBrowserLayoutEffect(() => {
    const el = field.current;
    if (!el || growsItself(el)) return;
    const grow = (): void => {
      // (A placeholder is one line, however narrow the field.)
      if (el.value) growField(el);
      else el.style.height = '';
    };
    grow();
    return watchSize([box.current], grow);
  }, [text, props.lines, folded, touch]);

  // --------------------------------------------------------------------------------------- what stands over it
  const chips = useRef<HTMLUListElement | null>(null);
  const chipKeys = keysOf(attachments);
  const toField = (): HTMLElement | null => field.current;
  const chipsPlace = useInPlace(chips, chipKeys, toField);
  useOpeningRow(chips, field, chipKeys.length ? `${chipKeys.length} ${chipKeys.join('\n\n')}` : '', folded);
  const lines = useRef<HTMLUListElement | null>(null);
  const lineKeys = keysOf(waiting);
  const linesPlace = useInPlace(lines, lineKeys, toField);
  const heldPlace = useInPlace(root, held ? ['held'] : NOTHING, toField);

  // A message put among those that wait is said, once; not those that were there when the chat came.
  const said = useRef<readonly string[] | null>(null);
  useEffect(() => {
    const known = said.current;
    said.current = lineKeys;
    if (!known) return;
    const news = waiting.filter((_, i) => !known.includes(lineKeys[i]!)).map((line) => (line.text ? words.waitingText(line.text) : words.waiting));
    if (!news.length) return;
    announce(news.join('. '), root.current?.ownerDocument);
    // And seen, where there are more than are shown at once.
    if (lines.current) lines.current.scrollTop = lines.current.scrollHeight;
  }, [lineKeys.join('\n\n')]);

  // Folded, or opened again, with the keyboard on something that no longer shows: the field, which does, takes it. (Not as
  // it is opened under a finger: that is to read, and would bring a phone's keyboard up over what is read.)
  useBrowserLayoutEffect(() => {
    const at = root.current?.ownerDocument.activeElement;
    if (!at || !root.current!.contains(at)) return;
    if (!at.closest(folded ? '.pu-composer__waiting, .pu-composer__held, .pu-composer__chips, .pu-composer__side, .pu-composer__end' : '.pu-composer__open')) return;
    (!folded && touch ? housing?.talk?.() : field.current)?.focus({ preventScroll: true });
  }, [folded]);

  // ---------------------------------------------------------------------------------------- carried and pasted
  const carried = useCarried(root, {
    takes: () => onFiles !== undefined,
    onFiles: (files) => {
      if (files.length) onFiles?.(files);
    },
    onWords: (more) => message.add(more, ' '),
  });
  // Let go anywhere in the window it is in, files are its own.
  useBrowserLayoutEffect(() => {
    const files = housing?.files;
    if (!files) return;
    files.current = onFiles ?? null;
    return () => {
      files.current = null;
    };
  }, [housing?.files, onFiles]);
  const seen = useAboveKeyboard(root, box, touch && inHand !== false);
  // A press beside the field takes the focus from it as it goes down: the box stays where it is until the keyboard has
  // gone, or what was pressed would not be under the finger any more as it lifts.
  useBrowserLayoutEffect(() => {
    if (inHand === 'leaving' && !seen) setInHand(false);
  }, [inHand, seen]);
  // Over a keyboard the field may be lower than it was: its last line stays in view while the caret is there.
  useBrowserLayoutEffect(() => {
    const el = field.current;
    if (seen && el && el.selectionEnd === el.value.length) el.scrollTop = el.scrollHeight;
  }, [seen]);

  // A press that acts beside the field leaves the keyboard in it, and a phone's keyboard up.
  const keepField = (event: ReactMouseEvent): void => {
    if (field.current && field.current.ownerDocument.activeElement === field.current) event.preventDefault();
  };
  const handlers = ownEvents({
    ...carried.handlers,
    onFocus: heldPlace.onFocus,
    onBlur: heldPlace.onBlur,
    onPaste: (event: ReactClipboardEvent<HTMLElement>) => {
      const files = onFiles ? pastedFiles(event.clipboardData) : [];
      if (!files.length) return;
      event.preventDefault();
      onFiles!(files);
    },
    // Esc stops from anywhere on it, as Stop's own tooltip says. (The field has answered its own.)
    onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !working || !onStop) return;
      event.preventDefault();
      goesNoFurther(event);
      if (!event.repeat) onStop();
    },
    onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
      if (event.defaultPrevented) return;
      if (event.target !== field.current) {
        neverTheBrowsers(event);
        return;
      }
      // A finger's hold in a text is the system's: its loupe, its handles and its own bar.
      const kind = (event.nativeEvent as MouseEvent & { pointerType?: string }).pointerType;
      if (host || kind === 'touch' || kind === 'pen') return;
      event.preventDefault();
      openMenu({ x: event.clientX, y: event.clientY, how: 'pointer' }, field.current!);
    },
  });
  const boxHandlers = ownEvents({
    // Its ground is the field's.
    onMouseDown: (event: ReactMouseEvent<HTMLElement>) => {
      const control = controlAt(event.target as Element);
      if (event.button !== 0 || (control && box.current?.contains(control))) return;
      event.preventDefault();
      field.current?.focus();
    },
  });

  const waitingLine = (line: { id: string; text: string }, i: number): ReactElement => {
    const lineId = `${id}-waiting-${i}`;
    const act = (what: 'edit' | 'remove') => (event: ReactMouseEvent<HTMLElement>) => {
      guardSecondPress(event.nativeEvent);
      if (what === 'edit') message.add(line.text, '\n');
      onWaiting!(line.id, what);
    };
    const own = (what: 'edit' | 'remove') => ({ 'aria-describedby': lineId, onKeyDownCapture: pressOnce, onMouseDown: keepField, onClick: act(what) });
    return h(
      'li',
      { key: lineKeys[i], 'data-key': lineKeys[i], className: 'pu-composer__line' },
      h('span', { className: 'pu-composer__mark', 'aria-hidden': true }, h(ClockIcon)),
      oneLine(line.text ? words.waitingText(line.text) : words.waiting, { id: lineId, className: 'pu-composer__words' }),
      onWaiting ? h(Fragment, null, h(Button, { ...own('edit'), tone: 'quiet', children: words.edit }), h(IconButton, { ...own('remove'), icon: CloseIcon, label: words.removeWaiting })) : null,
    );
  };
  const chip = (thing: Attachment, i: number): ReactElement =>
    h(
      'li',
      { key: chipKeys[i], 'data-key': chipKeys[i], className: 'pu-composer__chip' },
      thing.thumb !== undefined || thing.icon !== undefined ? h('span', { className: 'pu-composer__thumb', 'data-icon': thing.thumb === undefined || undefined, 'aria-hidden': true }, thing.thumb ?? thing.icon) : null,
      oneLine(thing.label, { className: 'pu-composer__name' }),
      onRemoveAttachment
        ? h(IconButton, {
            icon: CloseIcon,
            label: words.leaveOut(thing.label),
            onKeyDownCapture: pressOnce,
            onMouseDown: keepField,
            onClick: (event: ReactMouseEvent<HTMLElement>) => {
              guardSecondPress(event.nativeEvent);
              onRemoveAttachment(thing.id);
            },
          })
        : null,
    );

  const heldId = held ? `${id}-held` : undefined;
  const sendKeys = is === 'stop' ? 'Esc' : touch ? undefined : '↵';
  const sendName = is === 'stop' ? words.stop : working ? words.sendAfter : words.send;
  const sendButton = h(
    Tooltip,
    { label: held && is === 'send' ? held : sendName, ...(sendKeys && !(held && is === 'send') ? { keys: sendKeys } : {}), kind: 'label', children: h(
      'button',
      {
        type: 'button',
        className: 'pu-composer__send',
        ...pressKeys,
        'aria-label': sendName,
        'aria-disabled': off || undefined,
        'aria-describedby': is === 'send' ? heldId : undefined,
        'aria-keyshortcuts': sendKeys && ariaKeys(sendKeys, platform),
        'data-stop': is === 'stop' || undefined,
        'data-off': off || undefined,
        // (Its ground is the ink's: a ring inside it would not be seen.)
        'data-pu-focus': 'outside',
        onMouseDown: keepField,
        onPointerDown: (event: ReactPointerEvent) => {
          down.current = list.closedBy(event.nativeEvent) ? 'nothing' : meant();
        },
        // Let go somewhere else, or taken by a scroll: that was no press. (A finger's leaves as it lifts, before its click.)
        onPointerLeave: (event: ReactPointerEvent) => {
          if (event.pointerType === 'mouse') down.current = null;
        },
        onPointerCancel: () => {
          down.current = null;
        },
        onKeyDownCapture: (event: ReactKeyboardEvent) => {
          pressOnce(event);
          if (!event.repeat) down.current = meant();
        },
        onClick: onPress,
      },
      h(is === 'stop' ? StopIcon : ArrowUpIcon, { className: 'pu-composer__sign' }),
    ) },
  );

  const fieldRef = useMemo(() => joinRefs<HTMLTextAreaElement | null>(field, props.ref), [props.ref]);
  const area = h('textarea', {
    ...message.bind,
    ...list.aria,
    ref: fieldRef,
    rows: 1,
    className: 'pu-composer__input',
    // A text says which way it reads, from its first letter on; until there is one, it reads as its page does.
    dir: /\p{L}/u.test(text) ? 'auto' : undefined,
    'aria-label': label,
    'aria-describedby': heldId,
    placeholder: props.placeholder,
    autoComplete: 'off',
    enterKeyHint: touch ? 'enter' : 'send',
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
      typing.current = true;
      message.bind.onChange(event);
      list.typed(event.nativeEvent as InputEvent);
    },
    onKeyDown,
    onFocus: (event: FocusEvent<HTMLTextAreaElement>) => {
      setInHand(true);
      const from = event.relatedTarget as HTMLElement | null;
      if (from ? !root.current?.contains(from) : !away.current) before.current = from && rememberOpener(from);
      away.current = false;
    },
    onBlur: ({ currentTarget: el, relatedTarget: to }: FocusEvent<HTMLTextAreaElement>) => {
      message.left();
      away.current = ending.current || el.ownerDocument.activeElement === el;
      if (away.current) return;
      // (Another field keeps the keyboard up, for itself.)
      setInHand(!typedFieldAt(to as Element | null) && 'leaving');
      list.close();
    },
  });

  return h(
    'div',
    {
      ...handlers,
      ref: root,
      role: 'form',
      'aria-label': label,
      className: 'pu-composer',
      'data-working': working || undefined,
      'data-held': held !== undefined || undefined,
      'data-housing': folded ? 'folded' : undefined,
      'data-over': carried.over || housing?.over || undefined,
      style: props.lines === undefined ? undefined : ({ '--pu-composer-lines': props.lines } as CSSProperties),
    },
    waiting.length ? h('ul', { ...linesPlace, ref: lines, role: 'list', className: 'pu-composer__waiting', 'aria-label': words.waiting }, waiting.map(waitingLine)) : null,
    held
      ? h(
          'div',
          { 'data-key': 'held', className: 'pu-composer__line pu-composer__held' },
          h('span', { id: heldId, className: 'pu-composer__words', dir: 'auto' }, held),
          heldAction
            ? h(Button, {
                onKeyDownCapture: pressOnce,
                onClick: (event: ReactMouseEvent<HTMLElement>) => {
                  guardSecondPress(event.nativeEvent);
                  heldAction.onPress();
                },
                children: heldAction.label,
              })
            : null,
        )
      : null,
    h(
      'div',
      { ...boxHandlers, ref: box, className: 'pu-composer__box' },
      housing?.edge,
      attachments.length ? h('ul', { ...chipsPlace, ref: chips, role: 'list', className: 'pu-composer__chips', 'aria-label': words.attached }, attachments.map(chip)) : null,
      area,
      attachments.length ? h('span', { className: 'pu-composer__count' }, words.attachedCount(attachments.length)) : null,
      h(
        'div',
        { className: 'pu-composer__row' },
        addMenu.length || props.tools !== undefined
          ? h(
              'div',
              { className: 'pu-composer__side' },
              addMenu.length
                ? h(Menu, { items: addMenu, label: words.add, anchor: box, side: 'top', align: 'start', minWidth: 272, openedBy: 'keyboard', trigger: h(IconButton, { icon: PlusIcon, label: words.add }) })
                : null,
              props.tools,
            )
          : null,
        props.end === undefined ? null : h('div', { className: 'pu-composer__end' }, props.end),
        sendButton,
        housing ? h(IconButton, { className: 'pu-composer__open', icon: ExpandIcon, label: words.open, onClick: () => housing.onOpen() }) : null,
      ),
    ),
    menu ? partMenu(menu.lines, menu.at, menuNamed(messages, fieldWords.text), field.current, () => setMenu(null)) : null,
    list.list,
  );
}
