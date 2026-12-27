'use client';
// TextInPlace: words typed on the picture where they stand, in their own type. The application draws a picture's words; while
// they are typed it leaves them out, and this part draws them in their place: at the same size at every zoom, turned with
// their box, broken where the picture breaks them. So nothing moves as typing begins, nor as it ends.
//
// One typing is one commit (text-session.ts), and no way out of it loses a word: Esc, ⌘ ↵ (↵, where it is one line), ⇥, a
// press elsewhere and the keyboard gone elsewhere all keep them. Undo is the way back.
//
// The words are laid out once, unseen, as the page lays them; the field lies over them and is as large as they are. So it
// grows with what is typed in every browser, and nothing is measured but for the application, where it asks (`onSize`).
import { createElement as h, Fragment, useContext, useMemo, useRef, type CSSProperties, type JSX } from 'react';
import { CanvasContext, OverPicture, type CanvasKit } from './canvas-context.ts';
import { boxToPixels, type Box, type Size } from './canvas-math.ts';
import type { CanvasDrawn } from './canvas-surface.ts';
import { joinRefs, useBrowserLayoutEffect, warnOnce } from './parts.ts';
import type { ValueEvents } from './types.ts';
import { useWriting } from './writing.ts';

export type TextInPlaceProps = ValueEvents<string> & {
  /** The box the words stand in, in the frame's units, with its turn: they begin at its top, and a line breaks at its width. */
  box: Box;
  /** The words. */
  value: string;
  /** How you set them on the picture: the font, the lines, the colour, the alignment. A length is in the frame's units. */
  style?: CSSProperties;
  /** Typing is over, however it was left, and the words are kept: take this away, and draw them yourself again. */
  onClose(): void;
  /** What the words are, for who hears it; and what the commit is called. */
  label: string;
  /** One line that is never broken, and ↵ ends it. Without it ↵ begins a new line, and ⌘ ↵ ends. */
  oneLine?: boolean;
  /** How large the words are, in the frame's units: as it opens, and whenever that changes. For a box that grows with them. */
  onSize?(size: Size): void;
  /** Stands there while there are no words. */
  placeholder?: string;
  maxLength?: number;
  spellCheck?: boolean;
};

/** To which side a line grows, by how it is set. */
const GROWS: Readonly<Record<string, string>> = { center: 'middle', right: 'end', end: 'end' };
/** Thousandths of a pixel, and never a number CSS cannot read. */
const px = (n: number): string => `${Math.round(n * 1000) / 1000}px`;
/** How large it is laid out, whole and never less: in a box a fraction narrower than its line, the line would break. */
const sizeOf = (el: HTMLElement): Size => {
  const { width, height } = getComputedStyle(el);
  return { width: Math.ceil(Number.parseFloat(width) || el.offsetWidth), height: Math.ceil(Number.parseFloat(height) || el.offsetHeight) };
};
/** What makes a line that has nothing on it. */
const NOTHING = '\u200b';

function Words(props: TextInPlaceProps & { kit: CanvasKit }): JSX.Element {
  const { surface } = props.kit;
  const { box, style, label, oneLine = false, placeholder = '', maxLength, spellCheck } = props;
  const root = useRef<HTMLDivElement | null>(null);
  const words = useRef<HTMLDivElement | null>(null);
  const room = useRef<HTMLSpanElement | null>(null);
  const field = useRef<HTMLTextAreaElement | null>(null);
  /** It has been pressed itself: what comes before that is the end of the tap that opened it. */
  const isPressed = useRef(false);

  /** The keyboard goes back to the picture: with that the words are left, and kept. */
  const end = (): true => {
    if (surface.element) surface.element.focus({ preventScroll: true });
    else field.current?.blur();
    return true;
  };
  const { session, bind, menu, onContextMenu } = useWriting(props, {
    field,
    row: null,
    off: false,
    onEnter(event) {
      if (!oneLine && !event.metaKey && !event.ctrlKey) return false;
      event.preventDefault();
      return end();
    },
    onEsc: end,
    read: (element) => (oneLine ? element.value.replace(/[\r\n]+/g, ' ') : element.value),
    stays: (to) => to !== null && to === field.current,
    onLeft: () => props.onClose(),
  });
  const { text } = session;

  /** Puts the words where the picture has their box. */
  const place = useRef((_: CanvasDrawn | null): void => {});
  const isOpen = useRef(false);
  useBrowserLayoutEffect(() => {
    place.current = (now) => {
      const el = root.current;
      if (!el || !now) return;
      const at = boxToPixels(box, now.place);
      el.style.transform = `translate(${px(at.x)}, ${px(at.y)})${at.turn ? ` rotate(${Math.round(at.turn * 1000) / 1000}deg)` : ''}`;
      el.style.width = px(at.w);
      el.style.height = px(at.h);
      const scale = String(Math.round(now.place.scale * 1e6) / 1e6);
      el.style.setProperty('--pu-textinplace-scale', scale);
      words.current!.style.transform = `scale(${scale})`;
      if (isOpen.current) return;
      // It opens, once there is a place for it, with the keyboard in it and every word chosen: what is typed first takes theirs.
      isOpen.current = true;
      field.current?.focus({ preventScroll: true });
      field.current?.select();
    };
    place.current(surface.drawn());
  });
  useBrowserLayoutEffect(() => surface.follow((now) => place.current(now)), [surface]);

  const told = useRef('');
  useBrowserLayoutEffect(() => {
    if (!props.onSize || !room.current) return;
    const size = sizeOf(room.current);
    if (told.current === `${size.width} ${size.height}`) return;
    told.current = `${size.width} ${size.height}`;
    props.onSize(size);
  });

  const ref = useMemo(() => joinRefs<HTMLTextAreaElement | null>(field, session.register), []);
  return h(
    Fragment,
    null,
    h(
      'div',
      { ref: root, className: 'pu-textinplace', 'data-grows': GROWS[style?.textAlign ?? ''], 'data-line': oneLine || undefined, onContextMenu },
      h(
        'div',
        { ref: words, className: 'pu-textinplace__words', style: { ...style, '--pu-textinplace-width': px(box.w) } as CSSProperties },
        h('span', { ref: room, className: 'pu-textinplace__room', 'aria-hidden': true }, `${text || placeholder}${/^$|\n$/.test(text || placeholder) ? NOTHING : ''}`),
        h('textarea', {
          ...bind,
          ref,
          className: 'pu-textinplace__input',
          rows: 1,
          enterKeyHint: oneLine ? 'done' : undefined,
          'aria-label': label,
          placeholder: placeholder || undefined,
          maxLength,
          spellCheck,
          onPointerDown: () => void (isPressed.current = true),
          // The tap that opened it is clicked here, where the field lies under the finger by then, and a browser may put the
          // caret there: every word is chosen all the same.
          onClick: (event) => {
            if (!isPressed.current) event.currentTarget.select();
            isPressed.current = true;
          },
        }),
      ),
    ),
    menu,
  );
}

/** Words typed on a picture where they stand, inside its `CanvasView`: draw it while they are typed, in place of your own. */
export function TextInPlace(props: TextInPlaceProps): JSX.Element {
  const kit = useContext(CanvasContext);
  try {
    if (process.env.NODE_ENV !== 'production' && !kit) warnOnce('TextInPlace stands on a picture: draw it inside a CanvasView.');
  } catch {
    // A page with no bundler has no process: nobody is developing there.
  }
  return h(Fragment, null, kit ? h(OverPicture, null, h(Words, { ...props, kit })) : null);
}
