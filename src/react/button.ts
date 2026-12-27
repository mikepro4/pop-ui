'use client';
// A press with a word. Plain for most actions, chosen (the accent fill under white words) for the one thing to do
// next, quiet where many sit together, danger for what cannot be taken back. Its height comes from the scope and
// the place (--pu-button-h), never a size prop; its word stands in the middle; loading holds its width.
import {
  createElement,
  Fragment,
  useId,
  type ButtonHTMLAttributes,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { ariaKeys, useKeyPlatform } from './key-hint.ts';
import { useMessages } from './messages-provider.ts';
import { cx, drawIcon, goesNoFurther, renderPart, type IconLike, type RenderProp } from './parts.ts';
import { Spinner } from './spinner.ts';
import { Tooltip } from './tooltip.ts';

export type ButtonTone = 'plain' | 'chosen' | 'quiet' | 'danger';

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'disabled'> & {
  /** The word: one or two words, sentence case. */
  children: ReactNode;
  /** Default plain. One chosen button on a surface at most. */
  tone?: ButtonTone;
  icon?: IconLike;
  /** After the word: a chevron on a button that opens a menu. */
  iconEnd?: IconLike;
  /** Its key and one sentence, shown in its tooltip after 350 ms. */
  keys?: string;
  /** Their spelling off a Mac, where it is not the one the rule gives: "Ctrl C" for a key of both ⌃ and ⌘. */
  otherKeys?: string;
  more?: string;
  /** A toggle: aria-pressed, the chosen fill while on. */
  pressed?: boolean;
  /** Keeps its width, takes no press, stays focusable, says it is busy. */
  loading?: boolean;
  /** true, or the reason as words (then focusable, aria-disabled, the reason in its tooltip). */
  disabled?: boolean | string;
  /** As wide as its container. */
  wide?: boolean;
  /** Another element drawn as the button: render={<a href="/projects" />}. */
  render?: RenderProp<{ tone: ButtonTone; loading: boolean; disabled: boolean }>;
  ref?: Ref<HTMLButtonElement>;
};


/** Keys that press a focused button are the button's: ↵ and Space do not also reach an application's shortcut. With ⌘ or ⌃ held they
 *  are a command's before they are a button's, and go on to it; ⌘ ↵ on a link is the link's, which opens beside the page. */
export function keepPressKeys(event: ReactKeyboardEvent<HTMLElement>): void {
  const enter = event.key === 'Enter';
  if (!enter && event.key !== ' ') return;
  if ((event.metaKey || event.ctrlKey) && !(enter && (event.target as Element).closest('a[href]'))) return;
  goesNoFurther(event);
}

/** The same for a button that a part draws by itself and that hears no other key: spread into its props.
 *
 *  Its place among the stops of ⇥ is said, though every button has one: Safari gives a pressed button the keyboard, and stops at it,
 *  only where it is. Unsaid, a press there leaves the keyboard on nothing: what is left for the button does not hear for what,
 *  and what the button opens finds nobody to give the keyboard back to. So it is said on every button and box of the kit. */
export const pressKeys = { tabIndex: 0, onKeyDown: keepPressKeys, onKeyUp: keepPressKeys };

/** The sentence and the reason a part's tooltip shows, also given as its accessible description. */
export function describe(id: string, more: string | undefined, reason: string | undefined): { describedBy?: string; node: ReactNode } {
  const words = [reason, more].filter(Boolean).join('. ');
  if (!words) return { node: null };
  return { describedBy: id, node: createElement('span', { id, hidden: true }, words) };
}

export function Button(props: ButtonProps): JSX.Element {
  const { children, tone = 'plain', icon, iconEnd, keys, otherKeys, more, pressed, loading = false, disabled = false, wide = false, render, className, onClick, onKeyDown, onKeyUp, ref, type, ...rest } = props;
  const messages = useMessages();
  const platform = useKeyPlatform();
  const id = useId();
  const reason = typeof disabled === 'string' ? disabled : undefined;
  const off = disabled !== false;
  const native = disabled === true && !render;
  const about = describe(`${id}-about`, more, reason);
  const own: Record<string, unknown> = {
    ...rest,
    // Said, for Safari (pressKeys). Another element in its place has its own.
    tabIndex: rest.tabIndex ?? (render ? undefined : 0),
    ref,
    className: cx('pu-button', className),
    'data-tone': tone,
    'data-loading': loading || undefined,
    'data-pressed': pressed || undefined,
    'data-wide': wide || undefined,
    'data-disabled': off || undefined,
    'aria-pressed': pressed === undefined ? undefined : pressed,
    'aria-busy': loading || undefined,
    'aria-disabled': off && !native ? true : undefined,
    'aria-describedby': [rest['aria-describedby'], about.describedBy].filter(Boolean).join(' ') || undefined,
    'aria-keyshortcuts': keys ? ariaKeys(keys, platform, otherKeys) : rest['aria-keyshortcuts'],
    disabled: native || undefined,
    type: render ? undefined : (type ?? 'button'),
    onClick: (event: ReactMouseEvent<HTMLButtonElement>) => {
      if (loading || off) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    },
    onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      onKeyDown?.(event);
      keepPressKeys(event);
    },
    onKeyUp: (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      onKeyUp?.(event);
      keepPressKeys(event);
    },
    children: [
      icon ? createElement('span', { key: 'i', className: 'pu-button__icon', 'aria-hidden': true }, drawIcon(icon)) : null,
      createElement('span', { key: 'w', className: 'pu-button__word' }, children),
      iconEnd ? createElement('span', { key: 'e', className: 'pu-button__icon pu-button__icon--end', 'aria-hidden': true }, drawIcon(iconEnd)) : null,
      loading ? createElement(Spinner, { key: 's', size: 'sm' }) : null,
      loading ? createElement('span', { key: 'b', className: 'pu-button__busy' }, messages.loading) : null,
    ],
  };
  const element = renderPart(render, 'button', own, { tone, loading, disabled: off });
  const word = typeof children === 'string' ? children : '';
  // Its tooltip is there whether it has something to say or not (whyTip in choice.ts says why).
  const quiet = !(keys || more || reason);
  const tip = createElement(Tooltip, { label: reason ?? word, ...(keys && !reason ? { keys, ...(otherKeys ? { otherKeys } : {}) } : {}), ...(more && !reason ? { more } : {}), kind: 'label', ...(quiet ? { open: false } : {}), children: element });
  return createElement(Fragment, null, tip, about.node);
}
