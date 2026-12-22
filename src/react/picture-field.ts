'use client';
// PictureField: one picture as a value. What it is (its still, its name, its facts) and a button that opens the
// device's chooser; a file dropped on it, or pasted with the keyboard in it, is taken the same way. The field reads,
// stores and sends nothing: a file it is given goes to `onChoose` once, and whoever holds the picture answers with a
// new `value` or an `error`. There is no commit here: the one that takes the new picture makes it a step of history.
//
// What a drop is: a file from the device. A piece of a page (a picture, a link, words) carried over the field is not
// one: nothing shows, and let go on it nothing happens. A file of another kind is refused in words and changes nothing.
//
// Nothing that is let go on the field is opened by the browser, nor a file that has been over it and is let go beside
// it, whatever it lands on (a number, a switch, a text), but on a file input, which takes it, or a text edited in
// place, whose editor may. Every other drop is the page's own. For all of this the field is the last to hear a drop:
// what a zone of the application's own takes, on its way or over the whole page, is left to it. What the field itself
// takes is prevented and not stopped: such a zone hears it after the field, and looks at `defaultPrevented`.
import {
  createElement as h,
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { ImageIcon, MoreIcon } from '../icons/icons.ts';
import { announce } from './announce.ts';
import { Button } from './button.ts';
import { useStanding } from './choice.ts';
import { IconButton } from './icon-button.ts';
import { drawPicture, type PictureSlot } from './live-limit.ts';
import type { MenuEntry } from './menu-lines.ts';
import { useMessages } from './messages-provider.ts';
import { isMenuKey, placeAt, useOwnMenu } from './part-menu.ts';
import { joinRefs, ownEvents } from './parts.ts';
import { usePicturesMessages } from './pictures-messages.ts';
import { Tooltip } from './tooltip.ts';

/** What the field needs to know of a picture. */
export type PictureInfo = {
  name: string;
  /** Where its still is: drawn as an image. Left out (and with no `picture`), the icon stands in the tile. */
  src?: string;
  /** Its facts, as one line: "JPG · 1920 × 1280 · 412 KB". Left out, its size in pixels when both are given. */
  about?: string;
  width?: number;
  height?: number;
};

export type PictureFieldProps = {
  label: string;
  /** The picture it holds, or null. */
  value: PictureInfo | null;
  /** A file chosen, dropped or pasted, once. Read and store it, and answer with a new `value` or an `error`; while a
   *  promise given back is pending the field shows it is reading and takes no other file. The drop and the paste it
   *  takes are prevented, not stopped: a zone of your own over the whole page hears them too, and leaves alone what is
   *  `defaultPrevented`, or it takes the same file again. */
  onChoose(file: File): void | Promise<void>;
  /** Remove, in its menu and by ⌫; left out, no Remove. */
  onRemove?(): void;
  /** The kinds of file taken, as a file input writes them: "image/png,image/jpeg". Default any picture. */
  accept?: string;
  /** Your own still in place of an image of `src`. A function is told it is near and not live: the field asks for a still. */
  picture?: PictureSlot;
  /** Being read or uploaded: true, or the share done from 0 to 1. */
  loading?: boolean | number;
  /** Why the last file was not taken, or what is wrong with the one it holds. */
  error?: string;
  onRetry?(): void;
  /** row (default) or large: the panel's width in the picture's own shape. */
  layout?: 'row' | 'large';
  /** Lines of your own after the field's in its menu; false for no menu of its own. */
  menu?: readonly MenuEntry[] | false;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  ref?: Ref<HTMLDivElement>;
};

// ---------------------------------------------------------------------------------------------------- kinds of file

/** The endings of the common pictures: for a file the system gives no type to. */
const PICTURE_END = /\.(a?png|avif|bmp|gif|hei[cf]|ico|jfif|jpe?g|jxl|svg|tiff?|webp)$/i;
/** Types whose files end in something other than the type's own word. */
const ENDS: Readonly<Record<string, RegExp>> = { jpeg: /\.(jpe?g|jfif)$/i, tiff: /\.tiff?$/i, 'svg+xml': /\.svg$/i };

const asked = (accept: string | undefined): string[] => {
  const words = (accept ?? '').toLowerCase().split(',').map((word) => word.trim()).filter(Boolean);
  return words.length ? words : ['image/*'];
};

/** Whether a file is of the kinds asked for: by its type, or, when the system gives none, by how its name ends. */
export function isTaken(file: { name: string; type: string }, accept?: string): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return asked(accept).some((word) => {
    if (word.startsWith('.')) return name.endsWith(word);
    const [family = '', kind = ''] = word.split('/');
    if (family === '*') return true;
    if (type) return kind === '*' ? type.startsWith(`${family}/`) : type === word;
    return kind === '*' ? family === 'image' && PICTURE_END.test(name) : (ENDS[kind]?.test(name) ?? name.endsWith(`.${kind}`));
  });
}

/** The kinds asked for, as words ("PNG, JPEG"); none when any picture is. */
export function kindsAsked(accept?: string): string {
  const words = asked(accept);
  if (words.some((word) => word === 'image/*' || word.startsWith('*'))) return '';
  const names = words.map((word) => (word.startsWith('.') ? word.slice(1) : word.endsWith('/*') ? word.slice(0, -2) : (word.split('/')[1] ?? word).split('+')[0]!));
  return [...new Set(names.map((name) => name.toUpperCase()))].join(', ');
}

/** What is carried is a file of the device's: a picture dragged out of a page names files too, but comes with markup. */
function carriesFile(data: DataTransfer | null): boolean {
  const types = Array.from(data?.types ?? []);
  return types.includes('Files') && !types.includes('text/html');
}

/** Whether a file let go at `at` may be taken there: by a file input, or by the editor of a text edited in place, which
 *  hears of no drop where the drag over it is refused. */
function takesFiles(at: Node | null): boolean {
  const el = at && 'closest' in at ? (at as Element) : at?.parentElement;
  const near = el?.closest('input[type="file"], [contenteditable]');
  return Boolean(near && near.getAttribute('contenteditable') !== 'false');
}

/** The files of a drop or a paste, folders left out. */
function filesOf(data: DataTransfer | null): File[] {
  const files = Array.from(data?.files ?? []);
  const folders = new Set(
    Array.from(data?.items ?? [])
      .filter((item) => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory)
      .map((item) => item.getAsFile()?.name),
  );
  return files.filter((file) => !folders.has(file.name));
}

// ----------------------------------------------------------------------------------------------------- the field

/** The least and the most the large form's shape may be, width over height. */
const SHAPE: readonly [number, number] = [0.5, 2];

/** How much is done, on a ring that is whole at every share. */
function ShareRing(props: { share: number }): JSX.Element {
  const share = Math.min(1, Math.max(0, props.share));
  const round = 'M8 2a6 6 0 1 1 0 12a6 6 0 1 1 0-12';
  return h(
    'svg',
    { className: 'pu-picturefield__ring', viewBox: '0 0 16 16', 'aria-hidden': true },
    h('path', { d: round, className: 'pu-picturefield__whole' }),
    share > 0 ? h('path', { d: round, pathLength: 1, strokeDasharray: share < 1 ? `${share} 1` : undefined, className: 'pu-picturefield__part' }) : null,
  );
}

export function PictureField(props: PictureFieldProps): JSX.Element {
  const { label, value, accept, picture, layout = 'row', error, onRetry, onRemove, menu } = props;
  const words = usePicturesMessages();
  const messages = useMessages();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const { row, off, reason, named, describedBy } = useStanding(label, props.disabled, root);
  const large = layout === 'large';

  // -------------------------------------------------------------------------------------- a file, handed on once
  /** A promise of onChoose's still pending. */
  const pending = useRef(false);
  const [reading, setReading] = useState(false);
  const shared = props.loading === undefined || props.loading === false ? undefined : props.loading;
  const busy = shared !== undefined || reading;
  const key = value ? `${value.name}\n${value.src ?? ''}` : '';
  // A refusal of the field's own, until another file is taken or the picture changes.
  const [refusal, setRefusal] = useState<{ why: string; key: string } | null>(null);
  const why = busy ? undefined : (error || (refusal?.key === key ? refusal.why : undefined));
  const latest = useRef({ props, off, busy, key });
  latest.current = { props, off, busy, key };
  const doc = (): Document | undefined => root.current?.ownerDocument;
  /** A file was handed on: its answer is said. */
  const awaited = useRef(false);

  const closed = (): boolean => latest.current.off || latest.current.busy || pending.current;
  const take = (files: readonly File[]): void => {
    if (closed()) return;
    const p = latest.current.props;
    const file = files.find((one) => isTaken(one, p.accept));
    if (!file) {
      const said = words.notTaken(words.wrongKind(kindsAsked(p.accept)));
      setRefusal({ why: said, key: latest.current.key });
      announce(said, doc());
      return;
    }
    setRefusal(null);
    awaited.current = true;
    const answer = p.onChoose(file);
    if (!answer || typeof answer.then !== 'function') return;
    pending.current = true;
    setReading(true);
    // Settled either way, it reads no more. A failure stays the application's: it is passed on, not swallowed.
    void Promise.resolve(answer).finally(() => {
      pending.current = false;
      setReading(false);
    });
  };
  const choose = (): void => {
    if (!closed()) input.current?.click();
  };
  const remove = (): void => {
    if (!closed() && latest.current.props.value) latest.current.props.onRemove?.();
  };

  // Said in the page's quiet region: that it reads, then the picture it became or why it did not.
  const told = useRef<{ busy: boolean; why: string | undefined; key: string }>(undefined);
  useEffect(() => {
    const was = told.current;
    told.current = { busy, why: error, key };
    if (!was) return;
    if (busy) {
      if (!was.busy) announce(words.reading, doc());
      return;
    }
    const answered = was.busy || (awaited.current && key !== was.key);
    if (error && (error !== was.why || answered)) announce(error, doc());
    else if (answered && value) announce(value.name, doc());
    if (answered) awaited.current = false;
  });

  // ------------------------------------------------------------------------------------------------ a file held over
  const [over, setOver] = useState(false);
  /** While something that has been carried over the field is still about: takes the listeners off. */
  const watching = useRef<(() => void) | null>(null);
  /** It is a file, which the field has asked for: let go beside the field, it is not opened either. */
  const invited = useRef(false);
  const watch = (): void => {
    const view = doc()?.defaultView;
    if (!view || watching.current) return;
    const inside = (event: DragEvent): boolean => Boolean(root.current?.contains(event.target as Node | null));
    // Heard last, at the window: what anything on the way has taken is prevented by then, and is left to it. The
    // browser would open the rest, a file, a picture or a link of another page, in place of this one or in a tab.
    // Many a zone of an application's begins to listen only once a drag is in the page, which may be after this: so
    // these two are put last again as each event goes in.
    const last = (): void => {
      view.removeEventListener('dragover', untaken);
      view.addEventListener('dragover', untaken);
      view.removeEventListener('drop', drop);
      view.addEventListener('drop', drop);
    };
    const along = (event: DragEvent): void => {
      last();
      if (!inside(event)) setOver(false);
    };
    const untaken = (event: DragEvent): void => {
      const data = event.dataTransfer;
      if (event.defaultPrevented || !data) return;
      if (!inside(event) && !(invited.current && !takesFiles(event.target as Node | null))) return;
      event.preventDefault();
      data.dropEffect = 'none';
    };
    const drop = (event: DragEvent): void => {
      untaken(event);
      done();
    };
    // Nothing is told when it is let go outside the window or by Esc; the pointer moves again only after it.
    const done = (): void => {
      setOver(false);
      invited.current = false;
      watching.current?.();
      watching.current = null;
    };
    view.addEventListener('dragover', along, true);
    view.addEventListener('drop', last, true);
    view.addEventListener('pointermove', done, true);
    last();
    watching.current = () => {
      view.removeEventListener('dragover', along, true);
      view.removeEventListener('drop', last, true);
      view.removeEventListener('pointermove', done, true);
      view.removeEventListener('dragover', untaken);
      view.removeEventListener('drop', drop);
    };
  };
  useEffect(() => () => watching.current?.(), []);

  const carried = (event: ReactDragEvent<HTMLElement>): void => {
    watch();
    if (!carriesFile(event.dataTransfer)) return;
    invited.current = true;
    // Prevented when it takes none, too: the browser would open the file in place of the page.
    event.preventDefault();
    event.dataTransfer.dropEffect = closed() ? 'none' : 'copy';
    setOver(!closed());
  };
  const handlers = ownEvents({
    onDragEnter: carried,
    onDragOver: carried,
    onDragLeave: (event: ReactDragEvent<HTMLElement>) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false);
    },
    onDrop: (event: ReactDragEvent<HTMLElement>) => {
      if (!carriesFile(event.dataTransfer)) return;
      event.preventDefault();
      setOver(false);
      take(filesOf(event.dataTransfer));
    },
    onPaste: (event: ReactClipboardEvent<HTMLElement>) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      // Words on the clipboard are not the field's.
      if (!files.length || closed()) return;
      event.preventDefault();
      take(files);
    },
  });

  // ---------------------------------------------------------------------------------------------------- its menu
  const failed = Boolean(why);
  const shut = reason ?? (busy ? words.reading : off);
  const own: MenuEntry[] = [
    { id: 'choose', label: value ? words.replaceLine : words.chooseLine, disabled: shut, onSelect: choose },
    ...(onRemove ? [{ id: 'remove', label: words.remove, keys: '⌫', disabled: shut || !value, onSelect: remove }] : []),
    ...(error && !busy && onRetry ? [{ id: 'retry', label: words.tryAgain, disabled: shut, onSelect: onRetry }] : []),
  ];
  const more = [...(menu || []), ...(row?.lines() ?? [])];
  const lines: MenuEntry[] | false = menu === false ? false : more.length ? [...own, { type: 'separator' }, ...more] : own;
  const owned = useOwnMenu(root, lines, 'picture', { name: label, from: () => button.current });

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented) return;
    if (isMenuKey(event)) {
      if (lines === false && !owned.joined) return;
      event.preventDefault();
      owned.show(placeAt(event.target as Element), event.target as Element);
    } else if ((event.key === 'Backspace' || event.key === 'Delete') && onRemove && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      if (!event.repeat) remove();
    }
  };

  // ------------------------------------------------------------------------------------------------------ drawing
  const [broken, setBroken] = useState<string | null>(null);
  const still = ((): ReactNode => {
    if (!value) return null;
    if (picture !== undefined) return drawPicture(picture, { live: false, near: true });
    if (value.src === undefined || broken === value.src) return null;
    return h('img', { src: value.src, alt: '', draggable: false, onError: () => setBroken(value.src!) });
  })();
  const inside = busy
    ? shared === undefined || shared === true
      ? null
      : h(ShareRing, { share: shared })
    : (still ?? h('span', { className: 'pu-picturefield__icon' }, h(ImageIcon, null)));
  // Decoration: the name says what it is.
  const seen = h('span', { className: 'pu-picturefield__still', 'aria-hidden': true }, inside, failed ? h('span', { className: 'pu-picturefield__dot', 'data-pu-round': '' }) : null);
  const facts = value?.about ?? (value?.width && value.height ? `${value.width} × ${value.height}` : undefined);
  const name = busy ? words.reading : (value?.name ?? words.noPicture);
  // What the button says of itself besides its name: the picture held, its facts, why it is off or what went wrong.
  const nameId = `${id}-name`;
  const factsId = `${id}-facts`;
  const second = why ?? (busy ? undefined : facts);
  const [cut, setCut] = useState(false);
  const nameEl = h('span', { id: nameId, className: 'pu-picturefield__name', dir: 'auto' }, name);
  const words$ = h(
    'div',
    {
      className: 'pu-picturefield__words',
      onPointerEnter: (event: { currentTarget: HTMLElement }) => {
        const el = event.currentTarget.querySelector<HTMLElement>('.pu-picturefield__name');
        setCut(Boolean(el && el.scrollWidth > el.clientWidth));
      },
    },
    h(Tooltip, { label: name, kind: 'label', ...(cut ? {} : { open: false }), children: nameEl }),
    second ? h('span', { id: factsId, className: why ? 'pu-picturefield__why' : 'pu-picturefield__facts', dir: 'auto' }, second) : null,
  );
  const does = value ? words.replacePicture : words.choosePicture;
  // It goes as the field reads again: the focus goes to the button that stays, before it can be lost.
  const retry = (): void => {
    button.current?.focus({ preventScroll: true });
    onRetry?.();
  };
  const again = error && !busy && onRetry ? h(Button, { tone: 'quiet', disabled: off ? (reason ?? true) : false, onClick: retry, children: words.tryAgain }) : null;
  const press = h(Button, {
    ref: button,
    tone: 'quiet',
    className: 'pu-picturefield__press',
    disabled: busy ? words.reading : off ? (reason ?? true) : false,
    // Always there, so that the button is one element as its reason comes and goes, and keeps the focus.
    more: words.dropOrPaste,
    ...(row ? { 'aria-labelledby': `${row.nameId} ${id}-does` } : { 'aria-label': words.doesFor(label, does) }),
    'aria-describedby': describedBy(nameId, second && factsId),
    onClick: choose,
    children: value ? words.replace : words.choose,
  });
  const more$ =
    large && lines !== false
      ? h(IconButton, {
          icon: MoreIcon,
          label: messages.menuOf(label),
          // The field is one stop for the keyboard, whose way to the menu is ⇧ F10.
          tabIndex: -1,
          'aria-haspopup': 'menu',
          onClick: (event: { currentTarget: Element }) => owned.show({ ...placeAt(event.currentTarget), how: 'pointer' }, event.currentTarget),
        })
      : null;
  const acts = h('div', { className: 'pu-picturefield__acts' }, again, press, more$);
  const veil = over ? h('div', { className: 'pu-picturefield__drop', 'aria-hidden': true }, value ? words.dropHere : words.dropFirst) : null;
  const shape = value?.width && value.height ? Math.min(SHAPE[1], Math.max(SHAPE[0], value.width / value.height)) : 16 / 9;

  return h(
    Fragment,
    null,
    h(
      'div',
      {
        ref: joinRefs<HTMLDivElement | null>(root, props.ref),
        role: 'group',
        ...named,
        className: 'pu-picturefield',
        'aria-busy': busy || undefined,
        'data-layout': layout,
        'data-state': busy ? 'loading' : failed ? 'failed' : value ? 'filled' : 'empty',
        'data-over': over || undefined,
        'data-disabled': off || undefined,
        ...owned.attributes,
        ...ownEvents(owned.handlers),
        ...handlers,
        ...ownEvents({ onKeyDown }),
      },
      large
        ? h(Fragment, null, h('div', { className: 'pu-picturefield__stage', style: { aspectRatio: String(shape) }, 'data-coming': busy || undefined }, seen, acts), words$)
        : h(Fragment, null, h('div', { className: 'pu-picturefield__tile', 'data-coming': busy || undefined }, seen), h('div', { className: 'pu-picturefield__side' }, words$, acts)),
      veil,
      row ? h('span', { id: `${id}-does`, hidden: true }, does) : null,
      h('input', {
        ref: input,
        type: 'file',
        hidden: true,
        tabIndex: -1,
        'aria-hidden': true,
        accept: accept ?? 'image/*',
        // Its click is the field's own doing, not a press of what the field stands in.
        onClick: (event: { stopPropagation(): void }) => event.stopPropagation(),
        onChange: (event: { currentTarget: HTMLInputElement }) => {
          const files = Array.from(event.currentTarget.files ?? []);
          // Emptied, so the same file chosen again is heard again.
          event.currentTarget.value = '';
          if (files.length) take(files);
        },
      }),
    ),
    owned.menu,
  );
}
