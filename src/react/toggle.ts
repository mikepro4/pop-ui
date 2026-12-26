'use client';
// Switch and Checkbox: on or off. A Switch takes effect at once (a setting); a Checkbox ticks one of several in a list
// or a form, and can say "some" for a group partly ticked. Both are the browser's own checkbox underneath, drawn over,
// so a form, a keyboard and a reader know them before any script runs.
//
// The value contract: a press anywhere on the control or its label is one commit, and so is Space on it. While several
// things differ (`mixed`, `some`) a press turns them all on. Nothing of the line moves between on and off.
import {
  createElement as h,
  useId,
  useRef,
  type ChangeEvent,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { keepPressKeys } from './button.ts';
import { caption, neverTheBrowsers, useChoice, useStanding, whyTip } from './choice.ts';
import { nextGesture } from './gesture.ts';
import { Glyph } from './glyphs.ts';
import { useMessages } from './messages-provider.ts';
import { cx, joinRefs, useBrowserLayoutEffect } from './parts.ts';
import type { Commit } from './types.ts';
import type { Controlled } from './value.ts';

export type ToggleBaseProps = Controlled<boolean> & {
  /** The accessible name and the commit's label. */
  label: string;
  /** Draw the label beside the control. Default true; false inside a ValueRow.Custom, whose name says it. */
  showLabel?: boolean;
  /** A quiet line under the label. */
  hint?: ReactNode;
  /** The label first and the control at the line's far end: a line of a settings list. */
  labelFirst?: boolean;
  onCommit(commit: Commit<boolean>): void;
  /** true, or the reason as words (then it stays focusable, the reason shown on rest). */
  disabled?: boolean | string;
  /** What is wrong, in words (a box that must be ticked): the danger ring, and the words under it. */
  error?: string;
  /** A still well of its size; the label stays. */
  loading?: boolean;
  /** Its name in a form. */
  name?: string;
  id?: string;
  ref?: Ref<HTMLInputElement>;
};

export type SwitchProps = ToggleBaseProps & {
  /** Several chosen, some of them on: the thumb in the middle; a press turns all on. */
  mixed?: boolean;
};

export type CheckboxProps = ToggleBaseProps & {
  /** Some of what it stands for is ticked: the dash. A press ticks all. */
  some?: boolean;
};

/** Both, by what is drawn over the native checkbox. */
function useToggle(props: ToggleBaseProps, partly: boolean, kind: 'switch' | 'checkbox', drawn: ReactElement): JSX.Element {
  const { label, hint, labelFirst = false, error, loading = false } = props;
  const messages = useMessages();
  const own = useId();
  const id = props.id ?? own;
  const input = useRef<HTMLInputElement | null>(null);
  const { value, commit } = useChoice<boolean>(props, input);
  const { row, off, reason, native, named, describedBy, keyed } = useStanding(label, props.disabled, input);
  const showLabel = props.showLabel ?? row === null;
  const on = value && !partly;
  const locked = off || loading;
  // Whether the press in hand is Space: its commit is a key's.
  const byKey = useRef(false);

  // "Some" is a property the browser drops at every press, and has no attribute: written after every drawing.
  useBrowserLayoutEffect(() => {
    if (input.current) input.current.indeterminate = partly && kind === 'checkbox';
  });

  const control = h(
    'span',
    { className: 'pu-toggle__target' },
    h('input', {
      ref: joinRefs<HTMLInputElement | null>(input, props.ref),
      id,
      type: 'checkbox',
      tabIndex: 0,
      role: kind === 'switch' ? 'switch' : undefined,
      className: 'pu-toggle__input',
      name: props.name,
      checked: on,
      disabled: native || loading,
      'data-pu-focus': on || (partly && kind === 'checkbox') ? 'on-accent' : undefined,
      ...(showLabel ? { 'aria-labelledby': `${own}-label` } : named),
      'aria-describedby': describedBy(
        hint !== undefined && `${own}-hint`,
        kind === 'switch' && partly && `${own}-mixed`,
        (error || reason) && `${own}-why`,
      ),
      'aria-disabled': (off && !native) || undefined,
      'aria-invalid': error ? true : undefined,
      'aria-busy': loading || undefined,
      onKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => {
        if (event.key !== ' ') return;
        byKey.current = true;
        // The key is the control's: an application's Play on Space does not also run.
        keepPressKeys(event);
      },
      onKeyUp: (event: ReactKeyboardEvent<HTMLInputElement>) => {
        if (event.key === ' ') keepPressKeys(event);
      },
      onBlur: () => {
        byKey.current = false;
      },
      // Off with its reason it is still focused and heard; the browser's own change is refused.
      onClick: (event: ReactMouseEvent<HTMLInputElement>) => {
        if (locked) event.preventDefault();
      },
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const kindOf = byKey.current ? 'key' : 'set';
        byKey.current = false;
        if (locked) return;
        if (partly) commit(true, false, nextGesture(kindOf));
        else if (event.currentTarget.checked !== value) commit(event.currentTarget.checked, value, nextGesture(kindOf));
      },
    }),
    drawn,
  );
  const why = error ?? reason;
  // An error has a line of its own under the control, but not in a row: there, as a reason, it is the tooltip's.
  const tip = error && !row ? undefined : why;
  const text = showLabel
    ? h(
        'span',
        { className: 'pu-toggle__text' },
        h('span', { id: `${own}-label`, className: 'pu-toggle__label' }, label),
        hint === undefined ? null : h('span', { id: `${own}-hint`, className: 'pu-field__hint' }, hint),
      )
    : null;
  const line = h('label', { className: 'pu-toggle__line', htmlFor: id, onContextMenu: neverTheBrowsers }, labelFirst ? [text ? h('span', { key: 't', className: 'pu-toggle__lead' }, text) : null, h('span', { key: 'c', className: 'pu-toggle__end' }, control)] : [h('span', { key: 'c', className: 'pu-toggle__end' }, control), text ? h('span', { key: 't', className: 'pu-toggle__lead' }, text) : null]);
  return h(
    'div',
    {
      className: cx('pu-field', kind === 'switch' ? 'pu-switch' : 'pu-checkbox'),
      'data-state': loading ? 'loading' : partly ? (kind === 'switch' ? 'mixed' : 'some') : on ? 'on' : 'off',
      'data-disabled': off || undefined,
      'data-wrong': error ? true : undefined,
      'data-keyed': keyed,
      'data-label-first': labelFirst || undefined,
    },
    whyTip(tip, line),
    !showLabel && hint !== undefined ? h('span', { id: `${own}-hint`, hidden: true }, hint) : null,
    kind === 'switch' && partly ? h('span', { id: `${own}-mixed`, hidden: true }, messages.mixed) : null,
    // What is wrong is written under it wherever there is room for a line of its own; in a row, under a finger.
    error && !row ? h('span', { id: `${own}-why`, className: 'pu-field__hint', 'data-wrong': true }, error) : caption(why, `${own}-why`, !!error),
  );
}

/** A setting that takes effect at once: on by the accent and the thumb's place together. */
export function Switch(props: SwitchProps): JSX.Element {
  return useToggle(props, !!props.mixed, 'switch', h('span', { className: 'pu-switch__track', 'aria-hidden': true }, h('span', { className: 'pu-switch__thumb' })));
}

function CheckboxBase(props: CheckboxProps): JSX.Element {
  const some = !!props.some;
  return useToggle(
    props,
    some,
    'checkbox',
    h('span', { className: 'pu-checkbox__box', 'aria-hidden': true }, h('span', { className: 'pu-checkbox__tick' }, h(Glyph, { name: 'check' })), h('span', { className: 'pu-checkbox__dash' })),
  );
}

/** Several checkboxes of one list, named together. */
function CheckboxGroup(props: { label: string; children: ReactNode }): JSX.Element {
  return h('div', { role: 'group', className: 'pu-checkbox-group', 'aria-label': props.label }, props.children);
}

/** One of several in a list, or an item of a form that is sent later. */
export const Checkbox: ((props: CheckboxProps) => JSX.Element) & {
  Group: (props: { label: string; children: ReactNode }) => JSX.Element;
} = Object.assign(CheckboxBase, { Group: CheckboxGroup });
