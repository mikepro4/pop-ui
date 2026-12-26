'use client';
// Find or go to a scene: one field, where a number is the scene of that number and words keep the scenes whose names
// hold them. Beside the strip at a desk; under a finger two buttons, one that opens the numbers as keys, one that opens
// the field with what it keeps as rows. What is typed is the field's: no key of it reaches a page's own.
import { createElement as h, useId, useRef, type FocusEvent as ReactFocusEvent, type JSX, type KeyboardEvent as ReactKeyboardEvent, type Ref } from 'react';
import { HashIcon, SearchIcon } from '../icons/icons.ts';
import { Button, pressKeys } from './button.ts';
import { isComposed } from './composed.ts';
import { lengthWords } from './film-words.ts';
import { focusIsIn, inItsPlace } from './focus.ts';
import { keyboardOf } from './match-keys.ts';
import { goesNoFurther, useBrowserLayoutEffect } from './parts.ts';
import { Popover } from './popover.ts';
import type { ActRun, Scene } from './scene-places.ts';
import type { ScenesMessages } from './scenes-messages.ts';
import { keepsKey } from './text-keys.ts';

export type FindFieldProps = {
  query: string;
  onQuery(query: string): void;
  /** ↵: to the one the keys are on, else to the first kept. */
  onGo(): void;
  /** ↑ and ↓ among those kept. */
  onWalk(by: -1 | 1): void;
  /** Esc: the field is emptied and left. */
  onLeave(): void;
  /** The keyboard has come to it, or has left it. */
  onKeyboard(here: boolean): void;
  /** The list the field filters, by its element's id, and the one in it the keys are on. */
  list: string;
  active: string | undefined;
  /** "2 of 45", while something is typed. */
  count: string;
  words: ScenesMessages;
  ref?: Ref<HTMLInputElement>;
};

/** Tells of the keyboard on an element. A window that is left keeps it there: it is back with the window. */
const keyboardOn = (tell: (here: boolean) => void) => ({
  onFocus: () => tell(true),
  onBlur: (event: ReactFocusEvent<HTMLElement>) => tell(event.currentTarget.ownerDocument.activeElement === event.currentTarget),
});

export function FindField(props: FindFieldProps): JSX.Element {
  const { query, words } = props;
  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    const native = event.nativeEvent;
    // Letters still being composed are the keyboard's own, its ↵ and Esc with them.
    if (isComposed(native)) return goesNoFurther(event);
    const plain = !event.metaKey && !event.ctrlKey && !event.altKey;
    const act = plain ? { Enter: props.onGo, Escape: props.onLeave, ArrowUp: () => props.onWalk(-1), ArrowDown: () => props.onWalk(1) }[event.key] : undefined;
    if (act) {
      event.preventDefault();
      event.stopPropagation();
      act();
    } else if (keepsKey(native, keyboardOf(event.currentTarget.ownerDocument))) goesNoFurther(event);
  };
  return h(
    'div',
    { className: 'pu-scenes__find' },
    h(SearchIcon, { size: 'sm' }),
    h('input', {
      ref: props.ref,
      className: 'pu-scenes__field',
      type: 'search',
      role: 'combobox',
      autoComplete: 'off',
      spellCheck: false,
      'aria-label': words.findScene,
      'aria-expanded': true,
      'aria-controls': props.list,
      'aria-autocomplete': 'list',
      'aria-activedescendant': props.active,
      placeholder: words.numberOrName,
      value: query,
      onChange: (event: { currentTarget: HTMLInputElement }) => props.onQuery(event.currentTarget.value),
      onKeyDown,
      ...keyboardOn(props.onKeyboard),
    }),
    query ? h('span', { className: 'pu-scenes__found', 'aria-hidden': true }, props.count) : null,
  );
}

/** As many of what Find keeps as a phone shows above its keyboard. */
const ROWS = 6;

export type SceneSheetsProps = {
  scenes: readonly Scene[];
  open: string;
  acts: readonly ActRun[];
  /** The places of the scenes Find keeps, in order. */
  kept: readonly number[];
  field: Omit<FindFieldProps, 'words' | 'list' | 'active' | 'ref'>;
  /** The one ↵ goes to. */
  at: number | undefined;
  finds: boolean;
  sheet: 'numbers' | 'find' | null;
  onSheet(sheet: 'numbers' | 'find' | null): void;
  onGo(i: number): void;
  words: ScenesMessages;
  second: string;
  language: string;
};

/** The scenes by their numbers, as keys. One that leaves with the keyboard on it gives it to the key of its number now, or to the last. */
function Numbers(props: Pick<SceneSheetsProps, 'scenes' | 'open' | 'acts' | 'onGo' | 'words'> & { said(i: number): string }): JSX.Element {
  const { scenes, said } = props;
  const keys = useRef<HTMLDivElement | null>(null);
  /** The place of the key that had the keyboard last. */
  const on = useRef<number | null>(null);
  useBrowserLayoutEffect(() => {
    const el = keys.current;
    if (!el || on.current === null || !focusIsIn(el.ownerDocument, null)) return;
    const there = el.querySelectorAll<HTMLElement>('.pu-scenes__key');
    (there[Math.min(on.current, there.length - 1)] ?? el.querySelector<HTMLElement>('.pu-scenes__none'))?.focus({ preventScroll: true });
  });
  // The keys stand under their acts: each act's scenes begin a row of their own, under a line.
  const groups: { name?: string; from: number; to: number }[] = [];
  let next = 0;
  for (const { act, from, to } of props.acts) {
    if (from > next) groups.push({ from: next, to: from - 1 });
    groups.push({ name: act.name, from, to });
    next = to + 1;
  }
  if (next < scenes.length) groups.push({ from: next, to: scenes.length - 1 });
  return h(
    'div',
    { ref: keys, className: 'pu-scenes__numbers' },
    groups.map(({ name, from, to }) =>
      h(
        'div',
        { key: from, className: 'pu-scenes__group', role: 'group', 'aria-label': name },
        Array.from({ length: to - from + 1 }, (_, k) => {
          const i = from + k;
          return h(
            'button',
            {
              key: i,
              type: 'button',
              className: 'pu-scenes__key',
              ...pressKeys,
              'aria-label': said(i),
              'aria-current': scenes[i]!.id === props.open || undefined,
              onFocus: () => {
                on.current = i;
              },
              onClick: () => props.onGo(i),
            },
            i + 1,
          );
        }),
      ),
    ),
    scenes.length ? null : h('p', { className: 'pu-scenes__none', tabIndex: -1 }, props.words.noScenes),
  );
}

/** The two buttons a finger has for it, and what each opens. */
export function SceneSheets(props: SceneSheetsProps): JSX.Element {
  const { scenes, words, sheet, onSheet, kept, field } = props;
  const goes = useRef<HTMLDivElement | null>(null);
  const numbers = useRef<HTMLButtonElement | null>(null);
  const find = useRef<HTMLButtonElement | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const list = useId();
  const said = (i: number): string => words.sceneAt(i + 1, scenes[i]!.name, scenes[i]!.seconds);
  const close = (): void => onSheet(null);
  // Asked by the finder's sheet as it closes and finds its button gone.
  useBrowserLayoutEffect(() => void inItsPlace.set(goes.current!, () => numbers.current), []);
  return h(
    'div',
    { ref: goes, className: 'pu-scenes__goes' },
    h(Button, { ref: numbers, tone: 'quiet', icon: HashIcon, className: 'pu-scenes__tool', 'aria-haspopup': 'dialog', 'aria-label': words.goToScene, onClick: () => onSheet('numbers'), children: words.goTo }),
    props.finds ? h(Button, { ref: find, tone: 'quiet', icon: SearchIcon, className: 'pu-scenes__tool', 'aria-haspopup': 'dialog', 'aria-label': words.findScene, onClick: () => onSheet('find'), ...keyboardOn(field.onKeyboard), children: words.findShort }) : null,
    sheet === 'numbers'
      ? h(Popover, {
          label: words.goToScene,
          title: words.goToScene,
          open: true,
          modal: true,
          anchor: numbers,
          onOpenChange: (open: boolean) => !open && close(),
          children: h(Numbers, { scenes, open: props.open, acts: props.acts, onGo: props.onGo, words, said }),
        })
      : null,
    sheet === 'find'
      ? h(Popover, {
          label: words.findScene,
          title: words.findScene,
          open: true,
          modal: true,
          anchor: find,
          initialFocus: input,
          onOpenChange: (open: boolean) => !open && field.onLeave(),
          children: h(
            'div',
            { className: 'pu-scenes__finder' },
            h(FindField, { ...field, words, list, active: props.at === undefined ? undefined : `${list}-${props.at}`, ref: input }),
            h(
              'div',
              { className: 'pu-scenes__rows', role: 'listbox', id: list, 'aria-label': words.scenes },
              kept.slice(0, ROWS).map((i) =>
                h(
                  'div',
                  { key: scenes[i]!.id, className: 'pu-scenes__row', role: 'option', id: `${list}-${i}`, 'aria-selected': i === props.at, 'aria-label': said(i), onClick: () => props.onGo(i) },
                  h('span', { className: 'pu-scenes__row-number' }, i + 1),
                  h('span', { className: 'pu-scenes__row-name', dir: 'auto' }, scenes[i]!.name),
                  h('span', { className: 'pu-scenes__row-length' }, lengthWords(scenes[i]!.seconds, props.second, props.language)),
                ),
              ),
            ),
            kept.length ? null : h('p', { className: 'pu-scenes__none' }, scenes.length ? words.noScene(field.query.trim()) : words.noScenes),
          ),
        })
      : null,
  );
}
