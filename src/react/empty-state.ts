'use client';
// What a place shows once it is known to hold nothing: what is missing in a few words, one sentence that names the next
// step, and the one thing to do. While the place is still loading it shows skeletons of its own shapes instead (Skeleton),
// and a load that failed says so where it failed: neither is an empty place.
//
// The words are the application's. In development it is told when there are too many of them: a title of a few words, one
// sentence and at most two things to press are read at a glance, more than that is a page.
import { createElement as h, isValidElement, useEffect, useId, useRef, type JSX, type ReactElement, type ReactNode, type Ref } from 'react';
import type { IconComponent } from '../icons/icon.ts';
import { usePageTheme } from './page-theme.ts';
import { drawIcon, headingOf, joinRefs, warnOnce } from './parts.ts';

export type EmptyStateProps = {
  /** What is missing, at most five words: "No keys yet". */
  title: string;
  /** One sentence, at most sixteen words, naming the next step. */
  text?: ReactNode;
  /** Above the title: decoration. */
  icon?: IconComponent | ReactElement;
  /** A window-sized place's picture made of the product (outlines of what will come). Decoration, unless it has a name of
   *  its own (alt, aria-label). */
  picture?: ReactNode;
  /** The one thing to do: a Button, chosen in a window and plain in a panel. It does the next step itself. */
  action?: ReactNode;
  /** At most a second, quiet one. */
  secondary?: ReactNode;
  /** panel (default): a panel, a list, a menu's body. window: a whole page's place. A place, not a density. */
  place?: 'panel' | 'window';
  /** The title's heading level, to fit the page's outline. Default 3 in a panel, 2 in a window. */
  level?: 2 | 3 | 4;
  ref?: Ref<HTMLDivElement>;
};

const TITLE_WORDS = 5;
const TEXT_WORDS = 16;

/** How many words: what was looked for, in quotation marks, is one, however long. */
const words = (said: string): number => said.replace(/“[^”]*”|„[^“”]*[“”]|«[^»]*»|"[^"]*"/g, 'x').split(/\s+/).filter(Boolean).length;

/** Something to draw: not what a condition leaves behind. */
const some = (node: ReactNode): boolean => node !== undefined && node !== null && typeof node !== 'boolean' && node !== '';

/** A picture the application has named is not decoration. */
function named(picture: ReactNode): boolean {
  if (!isValidElement(picture)) return false;
  const own = picture.props as Record<string, unknown>;
  return Boolean(own.alt || own['aria-label'] || own['aria-labelledby']);
}

export function EmptyState(props: EmptyStateProps): JSX.Element {
  const { title, text, icon, picture, action, secondary, place = 'panel', level = place === 'window' ? 2 : 3, ref } = props;
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  usePageTheme();

  useEffect(() => {
    try {
      if (process.env.NODE_ENV !== 'production') {
        const says = root.current?.querySelector('.pu-empty__text')?.textContent ?? '';
        const presses = root.current?.querySelectorAll('.pu-empty__actions :is(button, a[href], [role="button"])').length ?? 0;
        if (words(title) > TITLE_WORDS) warnOnce(`EmptyState: a title of at most ${TITLE_WORDS} words is read at a glance: "${title}" has ${words(title)}`);
        if (words(says) > TEXT_WORDS) warnOnce(`EmptyState "${title}": one sentence of at most ${TEXT_WORDS} words, not ${words(says)}`);
        if (presses > 2) warnOnce(`EmptyState "${title}": the one thing to do and at most a second, not ${presses}`);
      }
    } catch {
      // No bundler and no process: not developing.
    }
  });

  return h(
    'div',
    { ref: joinRefs<HTMLDivElement | null>(root, ref), role: 'group', 'aria-labelledby': id, className: 'pu-empty', 'data-place': place },
    some(picture) ? h('div', { className: 'pu-empty__picture', 'aria-hidden': named(picture) ? undefined : true }, picture) : null,
    icon ? h('span', { className: 'pu-empty__icon', 'aria-hidden': true }, drawIcon(icon)) : null,
    h('div', { ...headingOf(level), id, className: 'pu-empty__title', dir: 'auto' }, title),
    some(text) ? h('p', { className: 'pu-empty__text', dir: 'auto' }, text) : null,
    some(action) || some(secondary) ? h('div', { className: 'pu-empty__actions' }, action, secondary) : null,
  );
}
