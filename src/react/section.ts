'use client';
// A titled group of rows in a panel whose head folds it, and which says its values when folded ("0.64 s · 12 px"), so
// a folded panel stays useful. The whole head but its actions is the toggle (the disclosure pattern: a heading
// holding a button); ⌥ with a press folds or opens every section of its group to match. The chevron stands before
// the title, always shown, and turns a quarter as it opens. Folding animates only after a person pressed a head.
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
import { Glyph } from './glyphs.ts';
import { Menu, type MenuEntry } from './menu.ts';
import { SkeletonRows } from './panel.ts';
import { renderPart, type RenderProp } from './parts.ts';
import { usePressHold } from './press-hold.ts';
import { Tooltip } from './tooltip.ts';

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

type Member = { open(): boolean; set(open: boolean): void };
type Group = { join(member: Member): () => void; all(open: boolean): void };
const GroupContext = createContext<Group | null>(null);

const STORE_PREFIX = 'pop-ui:section:';

/** This device's storage, where there is a window. */
function storage(): Storage | undefined {
  return typeof window === 'undefined' ? undefined : window.localStorage;
}

function readStored(key: string): boolean | null {
  try {
    const v = storage()?.getItem(STORE_PREFIX + key);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, open: boolean): void {
  try {
    storage()?.setItem(STORE_PREFIX + key, open ? '1' : '0');
  } catch {
    // Storage refused (a private window): the choice lasts this visit only.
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
  const { title, count, hint, actions, open: given, defaultOpen = true, onOpenChange, storageKey, level = 3, disabled = false, loading = false, menu, className, children, render } = props;
  const group = useContext(GroupContext);
  const bodyId = useId();
  const [own, setOwn] = useState(defaultOpen);
  const open = given ?? own;
  const [animate, setAnimate] = useState(false);
  const [cut, setCut] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const hintEl = useRef<HTMLSpanElement | null>(null);
  const latest = useRef({ open, given, onOpenChange, storageKey, disabled });
  latest.current = { open, given, onOpenChange, storageKey, disabled };

  const set = useCallback((next: boolean) => {
    const l = latest.current;
    if (l.disabled || next === l.open) return;
    if (l.given === undefined) setOwn(next);
    if (l.storageKey) writeStored(l.storageKey, next);
    l.onOpenChange?.(next);
  }, []);

  // The remembered choice, applied after the first paint (the server's markup and the first render agree), without
  // animation.
  useEffect(() => {
    if (!storageKey || given !== undefined) return;
    const stored = readStored(storageKey);
    if (stored !== null) setOwn(stored);
  }, [storageKey, given]);

  useEffect(() => {
    if (!group) return;
    return group.join({ open: () => latest.current.open, set });
  }, [group, set]);

  const toggle = (event: ReactMouseEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    setAnimate(true);
    if (event.altKey && group) group.all(!open);
    else set(!open);
  };

  const lines = menu ? menu : null;
  const hold = usePressHold(lines ? (at) => setMenuAt(at) : undefined);
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>): void => {
    if (event.defaultPrevented || !lines) return;
    event.preventDefault();
    setMenuAt({ x: event.clientX, y: event.clientY });
  };
  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (lines && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
      event.preventDefault();
      const r = event.currentTarget.getBoundingClientRect();
      setMenuAt({ x: r.left + 16, y: r.bottom });
    }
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
      type: 'button',
      className: 'pu-section__toggle',
      'aria-expanded': open,
      'aria-controls': bodyId,
      'aria-disabled': disabled || undefined,
      onClick: toggle,
      onKeyDown,
    },
    createElement('span', { className: 'pu-section__chevron' }, createElement(Glyph, { name: 'chevron-right' })),
    createElement('span', { className: 'pu-section__title' }, title),
    count !== undefined ? createElement('span', { className: 'pu-section__count' }, count) : null,
    hint$,
  );

  const element = renderPart(
    render,
    'section',
    {
      ref: props.ref,
      className: className ? `pu-section ${className}` : 'pu-section',
      'data-open': open,
      'data-animate': animate || undefined,
      'data-disabled': disabled || undefined,
      'aria-busy': loading || undefined,
      onContextMenu,
      ...(hold ?? {}),
      children: [
        createElement(
          'div',
          { key: 'h', className: 'pu-section__head' },
          createElement(`h${level}`, { className: 'pu-section__heading' }, toggleButton),
          actions ? createElement('div', { className: 'pu-section__actions' }, actions) : null,
        ),
        createElement(
          'div',
          { key: 'b', id: bodyId, className: 'pu-section__body', inert: !open || undefined, hidden: !open || undefined },
          loading ? createElement(SkeletonRows, { count: 2 }) : children,
        ),
      ],
    },
    { open },
  );
  return createElement(
    Fragment,
    null,
    element,
    lines && menuAt ? createElement(Menu, { items: lines, anchor: menuAt, label: title, open: true, onOpenChange: (o: boolean) => !o && setMenuAt(null) }) : null,
  );
}

export const Section: ((props: SectionProps) => JSX.Element) & { Group: (props: { children: ReactNode }) => JSX.Element } = Object.assign(SectionBase, { Group: SectionGroup });
