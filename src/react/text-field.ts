'use client';
// TextField and Textarea: words. A TextField is one line; a Textarea grows with its text from a few lines to twelve. In
// a row, a text longer than its field opens beside the panel in a larger one, so the panel never grows.
//
// The value contract: typing is one gesture (text-session.ts): inputs as the text changes, one commit at ↵ (⌘ ↵ in a
// Textarea), ⇥, leaving or a press elsewhere, and Esc puts the text back. The larger field is the same session, so its
// commit comes once.
//
// Its keys, its menu and the ways it is left are every text's (writing.ts).
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { CloseIcon, ExpandIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { useChoiceMessages } from './choice-messages.ts';
import { caption, useStanding, whyTip } from './choice.ts';
import { useTouchScope } from './density.ts';
import { growField, growsItself } from './grow-field.ts';
import { IconButton } from './icon-button.ts';
import { useMessages } from './messages-provider.ts';
import { drawIcon, joinRefs, useBrowserLayoutEffect, type IconLike } from './parts.ts';
import { Popover } from './popover.ts';
import type { ValueEvents } from './types.ts';
import type { Controlled } from './value.ts';
import { useWriting } from './writing.ts';

export type FieldBaseProps = Controlled<string> &
  ValueEvents<string> & {
    /** The accessible name and the commit's label. Shown above the field when `showLabel`. */
    label: string;
    /** Default false: in a row the row's name is the label; a form sets it. */
    showLabel?: boolean;
    placeholder?: string;
    hint?: ReactNode;
    /** What is wrong, in words: the danger ring, and the words under the field. */
    error?: string;
    maxLength?: number;
    /** true, or the reason as words (then it stays focusable and can be read, the reason shown on rest). */
    disabled?: boolean | string;
    loading?: boolean;
    /** Several chosen with different words: "Mixed" as the placeholder until typed. */
    mixed?: boolean;
    name?: string;
    id?: string;
    autoComplete?: string;
    spellCheck?: boolean;
  };

export type TextFieldProps = FieldBaseProps & {
  type?: 'text' | 'search' | 'email' | 'url' | 'password';
  icon?: IconLike;
  /** At the end: a unit, a count. */
  trailing?: ReactNode;
  /** A clear button at the end while there is text. */
  clearable?: boolean;
  /**
   * A long text opens beside the panel in a larger field (its button, or ⇧ ↵). There ⌘ ↵, ⇥, a press outside and the
   * sheet's Done keep the text, and Esc closes it with the typing still open; under a finger Esc keeps the text too.
   * Default true inside a ValueRow.Custom, false elsewhere. Never for a password, whatever is given.
   */
  expand?: boolean;
  /**
   * ↵ pressed in the field, with its text: after the commit, where there is one, and never for the ↵ that ends a word an
   * input method is composing. Not in the larger field, nor again for a key held down; ⌘ ↵ (Ctrl ↵) goes on to your own keys.
   */
  onEnter?(value: string): void;
  ref?: Ref<HTMLInputElement>;
};

export type TextareaProps = FieldBaseProps & {
  /** Lines shown at first. Default 3. */
  rows?: number;
  /** Grows with its text up to this many lines. Default 12; 0 keeps `rows`, with a grip to resize it. */
  grow?: number;
  /** Shows how many characters are left when `maxLength` is set. Default true. */
  count?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

/** Lines a Textarea shows at first, and the most it grows to. */
const ROWS = 3;
const LINES = 12;
/** Characters left from which they are said, and the pause in the typing after which they are. */
const NEARLY = 20;
const PAUSE_MS = 700;

// ------------------------------------------------------------------------------------------------- what they share

/** The label above, and what is under: the error in place of the hint; in a row neither, but for a finger. */
function useSurround(props: FieldBaseProps, id: string, home: { current: Element | null }) {
  const { label, showLabel = false, hint, error } = props;
  const standing = useStanding(label, props.disabled, home);
  const { row, reason, named, describedBy, keyed, off } = standing;
  // Said once, as it appears; after that it is the field's description.
  const said = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (error && error !== said.current) announce(error, home.current?.ownerDocument);
    said.current = error;
  }, [error]);
  const why = error ?? reason;
  const under = why
    ? row || !error
      ? caption(why, `${id}-why`, !!error)
      : h('span', { id: `${id}-why`, className: 'pu-field__hint', 'data-wrong': true }, error)
    : null;
  return {
    ...standing,
    /** The words of a tooltip over the field: an error has its own line in a form, but not in a row at a desk. */
    tip: error && !row ? undefined : why,
    above: showLabel ? h('label', { id: `${id}-label`, htmlFor: id, className: 'pu-field__label' }, label) : null,
    under: h(Fragment, null, under, hint !== undefined ? h('span', { id: `${id}-hint`, className: 'pu-field__hint', hidden: (!!error && !row) || row !== null || undefined }, hint) : null),
    aria: {
      ...(showLabel ? { 'aria-labelledby': `${id}-label` } : named),
      'aria-describedby': describedBy(why && `${id}-why`, hint !== undefined && `${id}-hint`),
      'aria-invalid': error ? true : undefined,
      'aria-disabled': reason ? true : undefined,
    },
    state: props.loading ? 'loading' : off ? 'disabled' : error ? 'error' : props.mixed ? 'mixed' : keyed ? 'keyed' : 'rest',
  };
}

const still = (className: string, named: object, words: string): ReactElement => h('div', { className, role: 'status', 'aria-busy': true, ...named, 'aria-description': words });

// ------------------------------------------------------------------------------------------------- the area that grows

type AreaProps = Record<string, unknown> & { rows: number; grow: number; areaRef: Ref<HTMLTextAreaElement>; value: string };

/**
 * A textarea as tall as its text, between its rows and its most lines (both the stylesheet's, from here): by the browser
 * where it sizes a field by its text, else measured after each change (grow-field.ts).
 */
function Area(props: AreaProps): JSX.Element {
  const { rows, grow, areaRef, ...rest } = props;
  const own = useRef<HTMLTextAreaElement | null>(null);
  const ref = useMemo(() => joinRefs<HTMLTextAreaElement | null>(own, areaRef), [areaRef]);
  useBrowserLayoutEffect(() => {
    const el = own.current;
    if (el && grow !== 0 && !growsItself(el)) growField(el);
  }, [props.value, rows, grow]);
  return h('textarea', {
    ...rest,
    ref,
    rows,
    className: 'pu-textarea__input',
    'data-grow': grow > 0 || undefined,
    style: { '--pu-textarea-rows': rows, '--pu-field-lines': Math.max(rows, grow) } as Record<string, number>,
  });
}

// ------------------------------------------------------------------------------------------------- one line

/** A text on one line: each break a space, so that a place in the one is the same place in the other. */
const oneLine = (text: string): string => text.replace(/[\r\n]/g, ' ');

/** What became of `text` when its one line, `shown`, was edited into `next`: its breaks are kept wherever the edit did
 *  not reach. */
export function editedLine(text: string, shown: string, next: string): string {
  const most = Math.min(shown.length, next.length);
  let start = 0;
  while (start < most && shown[start] === next[start]) start += 1;
  let end = 0;
  while (end < most - start && shown[shown.length - 1 - end] === next[next.length - 1 - end]) end += 1;
  return text.slice(0, start) + next.slice(start, next.length - end) + text.slice(text.length - end);
}

export function TextField(props: TextFieldProps): JSX.Element {
  const { label, type = 'text', icon, trailing, clearable = false, loading = false, mixed = false, placeholder } = props;
  const words = useChoiceMessages();
  const messages = useMessages();
  const own = useId();
  const id = props.id ?? own;
  const input = useRef<HTMLInputElement | null>(null);
  const large = useRef<HTMLTextAreaElement | null>(null);
  const around = useSurround(props, id, input);
  const { row, off, native } = around;
  // The larger field shows its text plainly: a password never has one.
  const expands = type !== 'password' && (props.expand ?? row !== null);
  const touch = useTouchScope(() => input.current);
  // The larger field: where it stands, while it is open.
  const [beside, setBeside] = useState<{ x: number; y: number; side: 'left' | 'right'; from: Element; caret: [number, number] } | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const isOpen = useRef(false);
  isOpen.current = beside !== null;
  const [cut, setCut] = useState(false);

  const openLarge = (): void => {
    const field = input.current;
    const view = field?.ownerDocument.defaultView;
    if (!field || !view || off) return;
    // On the picture's side of the panel the field stands in: the side with more of the window.
    const at = field.getBoundingClientRect();
    const panel = (field.closest('[data-pu-panel]') ?? field).getBoundingClientRect();
    const side = panel.left > view.innerWidth - panel.right ? 'left' : 'right';
    let caret: [number, number] = [field.value.length, field.value.length];
    try {
      caret = [field.selectionStart ?? caret[0], field.selectionEnd ?? caret[1]];
    } catch {
      // An address field has no selection to read.
    }
    // Focus goes back to where it is as it opens: the field; under a finger its button, which raises no keyboard. Said
    // first: the field left for the button is this session's own, not the end of it.
    isOpen.current = true;
    (touch && button.current ? button.current : field).focus({ preventScroll: true });
    setBeside({ x: panel[side], y: at.top, side, from: field, caret });
  };
  /** Closes the larger field, the keyboard going back to the row's. */
  const closeLarge = (): void => setBeside(null);
  /** Closes it and ends the session with it. */
  const keepLarge = (): void => {
    isOpen.current = false;
    writing.session.keep();
    closeLarge();
  };
  // Its button, pressed while it is open, is outside it: the press has closed it by the time the button hears it, and
  // the click that follows is that same press, not another.
  const closedAt = useRef(Number.NEGATIVE_INFINITY);
  const closedIt = useRef(false);
  useBrowserLayoutEffect(() => {
    if (beside) large.current?.setSelectionRange(...beside.caret);
  }, [beside]);

  const writing = useWriting(props, {
    field: input,
    row,
    off: off || loading,
    onEnter: (event) => {
      const inLarge = event.currentTarget === large.current;
      if (inLarge) {
        // A new line, but with ⌘ (or Ctrl): kept, and closed.
        if (!event.metaKey && !event.ctrlKey) return false;
        event.preventDefault();
        writing.session.keep();
        closeLarge();
        return true;
      }
      const chord = event.metaKey || event.ctrlKey;
      if (event.shiftKey && expands && !chord) {
        event.preventDefault();
        openLarge();
        return true;
      }
      const field = event.currentTarget;
      const typed = writing.session.text;
      writing.session.keep();
      queueMicrotask(() => field.select());
      // With ⌘ (or Ctrl) it is the application's key as well: the text is kept, and the key goes on.
      if (chord) return false;
      if (!event.repeat) props.onEnter?.(typed);
      // In a form ↵ also sends it, as in any field; elsewhere it goes no further.
      if (!field.form) event.preventDefault();
      return true;
    },
    // One Esc does one thing: in the larger field it closes that first, keeping what was typed in the session.
    onEsc: () => {
      if (!isOpen.current) return false;
      // Under a finger the keyboard does not go back to the field, whose leaving would keep the text: kept now.
      if (touch) writing.session.keep();
      closeLarge();
      return true;
    },
    // A text with breaks, edited on one line, keeps them where the edit did not reach.
    read: (element) => (element === input.current ? editedLine(text, shown, element.value) : element.value),
    stays: (to) => isOpen.current || (to !== null && (to === input.current || to === large.current)),
    larger: () => large.current?.closest('.pu-popover, .pu-sheet-layer'),
  });
  const { session, bind } = writing;
  const text = session.text;
  const shown = oneLine(text);
  const inputRef = useMemo(() => joinRefs<HTMLInputElement | null>(input, session.register, props.ref), [props.ref]);
  const largeRef = useMemo(() => joinRefs<HTMLTextAreaElement | null>(large, session.register), []);

  // Turned off, or into a password, while it is open: it goes.
  const mayStay = expands && !off && !loading;
  useBrowserLayoutEffect(() => {
    if (!beside || mayStay) return;
    if (off || loading) session.putBack();
    keepLarge();
  }, [mayStay]);

  // Whether the text is longer than its field: read when the text changes, and as the pointer or the keyboard comes.
  const measure = (): void => {
    const field = input.current;
    if (field && expands) setCut(field.scrollWidth > field.clientWidth + 1);
  };
  useBrowserLayoutEffect(measure, [shown, expands, loading]);

  const clear = (): void => {
    const field = input.current;
    if (!field) return;
    field.focus();
    field.select();
    // As if typed away, so the browser's own undo brings it back; where it cannot, the text is set empty.
    if (!field.ownerDocument.execCommand?.('delete')) session.edit('');
  };
  const pressLarge = {
    onPointerDown: (event: { timeStamp: number }) => {
      closedIt.current = event.timeStamp <= closedAt.current;
    },
    onClick: (event: { detail: number }) => {
      const closed = closedIt.current && event.detail !== 0;
      closedIt.current = false;
      if (closed) input.current?.focus({ preventScroll: true });
      else if (beside) keepLarge();
      else openLarge();
    },
  };
  const keepFocus = (event: ReactMouseEvent): void => event.preventDefault();

  const field = h(
    'div',
    { className: 'pu-textfield__well', onContextMenu: writing.onContextMenu, onPointerEnter: measure },
    icon === undefined ? null : h('span', { className: 'pu-textfield__icon', 'aria-hidden': true }, drawIcon(icon)),
    h('input', {
      ...bind,
      ref: inputRef,
      id,
      type,
      className: 'pu-textfield__input',
      ...around.aria,
      value: shown,
      placeholder: mixed ? messages.mixed : placeholder,
      name: props.name,
      maxLength: props.maxLength,
      autoComplete: props.autoComplete,
      spellCheck: props.spellCheck,
      disabled: native,
      readOnly: off || undefined,
      'aria-keyshortcuts': expands ? 'Shift+Enter' : undefined,
      onFocus: measure,
    }),
    trailing === undefined ? null : h('span', { className: 'pu-textfield__trailing' }, trailing),
    clearable && text && !off ? h('span', { className: 'pu-textfield__end', onMouseDown: keepFocus }, h(IconButton, { icon: CloseIcon, label: words.clear, onClick: clear })) : null,
    expands && cut && !off
      ? h('span', { className: 'pu-textfield__end pu-textfield__end--expand', onMouseDown: keepFocus }, h(IconButton, { ref: button, icon: ExpandIcon, label: words.expand, keys: '⇧ ↵', 'aria-haspopup': 'dialog', 'aria-expanded': beside !== null, ...pressLarge }))
      : null,
  );
  return h(
    Fragment,
    null,
    h(
      'div',
      {
        className: 'pu-field pu-textfield',
        'data-state': around.state,
        'data-keyed': around.keyed,
        'data-expanded': beside !== null || undefined,
      },
      around.above,
      loading ? still('pu-textfield__well', around.named, messages.loading) : whyTip(around.tip, field),
      around.under,
    ),
    expands
      ? h(Popover, {
          label,
          open: beside !== null,
          // Closed by a press outside, ⇥ or its Done: the session ends with it.
          onOpenChange: (open: boolean) => {
            if (open) return;
            closedAt.current = performance.now();
            keepLarge();
          },
          ...(beside ? { anchor: beside, side: beside.side } : {}),
          offset: 8,
          modal: touch,
          initialFocus: large,
          sheet: { detents: ['full'], defaultDetent: 'full' },
          children: h(
            'div',
            { className: 'pu-textfield__large', onContextMenu: writing.onContextMenu },
            h(Area, {
              ...bind,
              areaRef: largeRef,
              rows: ROWS,
              grow: LINES,
              'aria-label': label,
              placeholder: mixed ? messages.mixed : placeholder,
              maxLength: props.maxLength,
              spellCheck: props.spellCheck,
            }),
          ),
        })
      : null,
    writing.menu,
  );
}

// ------------------------------------------------------------------------------------------------- many lines

export function Textarea(props: TextareaProps): JSX.Element {
  const { rows = ROWS, grow = LINES, count = true, maxLength, loading = false, mixed = false, placeholder } = props;
  const words = useChoiceMessages();
  const messages = useMessages();
  const own = useId();
  const id = props.id ?? own;
  const field = useRef<HTMLTextAreaElement | null>(null);
  const around = useSurround(props, id, field);
  const { row, off, native } = around;
  const writing = useWriting(props, {
    field,
    row,
    off: off || loading,
    onEnter: (event) => {
      if (!event.metaKey && !event.ctrlKey) return false;
      event.preventDefault();
      writing.session.keep();
      return true;
    },
    stays: (to) => to !== null && to === field.current,
  });
  const { session, bind } = writing;
  const left = maxLength === undefined ? undefined : Math.max(0, maxLength - session.text.length);

  // Near the end of its room, how much is left is said, once the typing pauses.
  const before = useRef(left);
  useEffect(() => {
    if (left === before.current) return;
    before.current = left;
    if (left === undefined || left > NEARLY) return;
    const timer = setTimeout(() => announce(words.charactersLeft(left), field.current?.ownerDocument), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [left]);

  const well = h(
    'div',
    { className: 'pu-textarea__well', onContextMenu: writing.onContextMenu },
    h(Area, {
      ...bind,
      areaRef: useMemo(() => joinRefs<HTMLTextAreaElement | null>(field, session.register, props.ref), [props.ref]),
      rows,
      grow,
      id,
      ...around.aria,
      placeholder: mixed ? messages.mixed : placeholder,
      name: props.name,
      maxLength,
      autoComplete: props.autoComplete,
      spellCheck: props.spellCheck,
      disabled: native,
      readOnly: off || undefined,
    }),
    count && left !== undefined ? h('span', { className: 'pu-textarea__count', 'aria-hidden': true }, left) : null,
  );
  return h(
    Fragment,
    null,
    h(
      'div',
      { className: 'pu-field pu-textarea', 'data-state': around.state, 'data-keyed': around.keyed, style: { '--pu-textarea-rows': rows } as Record<string, number> },
      around.above,
      loading ? still('pu-textarea__well', around.named, messages.loading) : whyTip(around.tip, well),
      around.under,
    ),
    writing.menu,
  );
}
