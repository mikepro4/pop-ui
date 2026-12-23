'use client';
// A titled group of rows in a panel whose head folds it, and which says its values when folded ("0.64 s · 12 px"), so
// a folded panel stays useful. The whole head but its actions is the toggle (the disclosure pattern: a heading
// holding a button); ⌥ with a press folds or opens every section of its group to match. The chevron stands before
// the title, always shown, and turns a quarter as it opens. Folding moves only after a person pressed a head, never
// while a page restores what it remembered; folded, the body is inert.
import {
  createContext,
  createElement,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { keepPressKeys } from './button.ts';
import { Glyph } from './glyphs.ts';
import type { MenuEntry } from './menu.ts';
import { SkeletonRows } from './skeleton.ts';
import { cx, ownEvents, renderPart, type RenderProp } from './parts.ts';
import { Tooltip } from './tooltip.ts';
import { useLongPress, type LongPressAt } from './use-long-press.ts';
import { isMenuKey, placeAt, placeOf, useOwnMenu } from './part-menu.ts';
import { typedFieldAt } from './menu-host.ts';

export type SectionProps = {
  /** Sentence case: "Colour balance". */
  title: string;
  count?: ReactNode;
  /** What it says folded: its values in short. */
  hint?: string;
  actions?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?(open: boolean): void;
  /** Remembers on this device whether it was left open, under this name. */
  storageKey?: string;
  /** The heading level. Default 3. */
  level?: 2 | 3 | 4;
  /** It does not fold; its title in the disabled ink. */
  disabled?: boolean;
  /** Rows still coming: the head stays, the rows are quiet bars. */
  loading?: boolean;
  menu?: readonly MenuEntry[] | false;
  className?: string;
  children: ReactNode;
  ref?: Ref<HTMLElement>;
  render?: RenderProp<{ open: boolean }>;
};

type Member = { set(open: boolean): void };
type Group = { join(member: Member): () => void; all(open: boolean): void };
const GroupContext = createContext<Group | null>(null);

/** Where a section's choice is kept on this device: under this prefix and its storageKey. */
export const STORE_PREFIX = 'pop-ui:section:';

/** What this device remembers of a section: open or folded; anything else is no memory at all. */
const KEPT = { open: 'open', folded: 'folded' } as const;

function readStored(key: string): boolean | null {
  try {
    const kept = typeof window === 'undefined' ? null : window.localStorage.getItem(STORE_PREFIX + key);
    if (kept === KEPT.open) return true;
    if (kept === KEPT.folded) return false;
    return null;
  } catch {
    return null;
  }
}

function writeStored(key: string, open: boolean): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(STORE_PREFIX + key, open ? KEPT.open : KEPT.folded);
  } catch {
    // Storage refused (a private window, a full disk): the choice lasts this visit only.
  }
}

/** Sections inside fold and open together on ⌥ with a press. */
function SectionGroup(props: { children: ReactNode }): JSX.Element {
  const members = useRef(new Set<Member>());
  const group = useMemo<Group>(
    () => ({
      join: (member) => {
        members.current.add(member);
        return () => members.current.delete(member);
      },
      all: (open) => {
        for (const member of members.current) member.set(open);
      },
    }),
    [],
  );
  return createElement(GroupContext.Provider, { value: group }, props.children);
}

function SectionBase(props: SectionProps): JSX.Element {
  const { title, count, hint, actions, open: given, defaultOpen = true, storageKey, level = 3, disabled = false, loading = false, menu, className, children, render } = props;
  const group = useContext(GroupContext);
  const bodyId = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const [animate, setAnimate] = useState(false);
  const [cut, setCut] = useState(false);
  const hintEl = useRef<HTMLSpanElement | null>(null);
  const toggleEl = useRef<HTMLButtonElement | null>(null);
  const headEl = useRef<HTMLDivElement | null>(null);
  const latest = useRef({ open, given, onOpenChange: props.onOpenChange, storageKey, disabled });
  latest.current = { open, given, onOpenChange: props.onOpenChange, storageKey, disabled };

  const set = useCallback((next: boolean) => {
    const l = latest.current;
    if (l.disabled || next === l.open) return;
    if (l.given === undefined) setOwn(next);
    if (l.storageKey) writeStored(l.storageKey, next);
    l.onOpenChange?.(next);
  }, []);

  // The remembered choice, applied after the first paint (the server's markup and the first render agree), with no
  // movement: data-animate comes only with a press.
  useEffect(() => {
    if (!storageKey || given !== undefined) return;
    const stored = readStored(storageKey);
    if (stored !== null) setOwn(stored);
  }, [storageKey, given]);

  useEffect(() => {
    if (!group) return;
    return group.join({ set: (next) => {
      setAnimate(true);
      set(next);
    } });
  }, [group, set]);

  const toggle = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    setAnimate(true);
    if (event.altKey && group) group.all(!open);
    else set(!open);
  };

  const lines = Array.isArray(menu) ? menu : null;
  // Its menu, given to a context-menu provider when there is one (its lines, then the registry's for a section; with
  // menu={false}, the registry's section menu). Left out, its surface answers.
  // Its head's ground is the head but its actions: a finger's hold on a control there is never the section's (as a
  // panel's hold is its own only on its ground); a right click anywhere on the head that nothing deeper answers is.
  const onHead = (target: Element, how: string): boolean => how !== 'touch' || !target.closest?.('.pu-section__actions');
  const owned = useOwnMenu(headEl, menu === false ? false : (lines ?? []), 'section', { name: title, from: () => toggleEl.current, accepts: onHead });
  const hasMenu = lines !== null || (owned.joined && menu === false);
  // For a hold, a menu with no lines is none.
  const opens = hasMenu && (owned.joined || lines?.length !== 0);
  // A right click on the head, or a finger or a pen held still on it: its menu. A hold a part inside answered first
  // is that part's alone. A hold that is not the head's is left unanswered, inside a provider or not: no tick, no
  // swallowed click, and a provider may answer it.
  const { handlers: hold } = useLongPress(
    (at) => {
      if (hasMenu && onHead(at.target, at.pointerType === 'mouse' ? 'pointer' : 'touch')) owned.show(placeOf(at), at.target);
    },
    { yieldInside: true, accept: (at: LongPressAt) => opens && onHead(at.target, 'touch') },
  );
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (event.defaultPrevented || !hasMenu || typedFieldAt(event.target as Element)) return;
    hold.onContextMenu(event);
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    keepPressKeys(event);
    if (!hasMenu || !isMenuKey(event)) return;
    event.preventDefault();
    owned.show(placeAt(event.currentTarget), event.currentTarget);
  };

  const hint$ =
    !open && hint
      ? createElement(Tooltip, {
          label: hint,
          kind: 'label',
          disabled: !cut,
          children: createElement(
            'span',
            {
              ref: hintEl,
              className: 'pu-section__hint',
              // Cut at its end in its own direction: an English hint in a right-to-left panel keeps its start.
              dir: 'auto',
              onPointerEnter: () => {
                const el = hintEl.current;
                setCut(Boolean(el && el.scrollWidth > el.clientWidth + 1));
              },
            },
            hint,
          ),
        })
      : null;

  const toggleButton = createElement(
    'button',
    {
      ref: toggleEl,
      type: 'button',
      className: 'pu-section__toggle',
      'aria-expanded': open,
      'aria-controls': bodyId,
      'aria-disabled': disabled || undefined,
      ...ownEvents({ onClick: toggle, onKeyDown, onKeyUp: keepPressKeys }),
    },
    createElement('span', { className: 'pu-section__chevron' }, createElement(Glyph, { name: 'chevron-right' })),
    createElement('span', { className: 'pu-section__title', dir: 'auto' }, title),
    count !== undefined ? createElement('span', { className: 'pu-section__count' }, count) : null,
    hint$,
  );

  const element = renderPart(
    render,
    'section',
    {
      ref: props.ref,
      className: cx('pu-section', className),
      'data-open': open,
      'data-animate': animate || undefined,
      'data-disabled': disabled || undefined,
      'aria-busy': loading || undefined,
      children: [
        createElement(
          'div',
          {
            key: 'h',
            ref: headEl,
            className: 'pu-section__head',
            ...owned.attributes,
            ...ownEvents({
              onPointerDown: hold.onPointerDown,
              onPointerMove: hold.onPointerMove,
              onPointerUp: hold.onPointerUp,
              onPointerCancel: hold.onPointerCancel,
              onPointerLeave: hold.onPointerLeave,
              onContextMenu,
            }),
          },
          createElement(`h${level}`, { className: 'pu-section__heading' }, toggleButton),
          actions ? createElement('div', { className: 'pu-section__actions' }, actions) : null,
        ),
        createElement(
          'div',
          { key: 'b', id: bodyId, className: 'pu-section__body', inert: !open || undefined },
          createElement('div', { className: 'pu-section__rows' }, loading ? createElement(SkeletonRows, { count: 2, row: 'value' }) : children),
        ),
      ],
    },
    { open },
  );
  return createElement(Fragment, null, element, owned.menu);
}

export const Section: ((props: SectionProps) => JSX.Element) & { Group: (props: { children: ReactNode }) => JSX.Element } = Object.assign(SectionBase, { Group: SectionGroup });
