'use client';
// A part on its page, live at its real size, with a control for each of its props beside it and its code under it. What the
// part changes of its props moves their controls. The code is the part as the controls set it, with the values it starts with:
// what a reader changes of the rest (a slider in a Section, a layer moved) is the part's own and is not written into it. Start
// over puts both back, the part by mounting it anew. A part that throws is put away by itself, and the page stays (caught.ts).
//
// The controls are POP UI's own rows. All of it is written into the page as it is built, so it reads before it runs; it runs
// once a reader comes near it (first-script.ts).
import { createElement as h, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent, type ReactElement, type ReactNode, type WheelEvent } from 'react';
import { Button } from '../../src/react/button.ts';
import { Pair } from '../../src/react/pair.ts';
import { Section } from '../../src/react/section.ts';
import { Segmented } from '../../src/react/segmented.ts';
import { Select } from '../../src/react/select.ts';
import { TextField } from '../../src/react/text-field.ts';
import { Switch } from '../../src/react/toggle.ts';
import { ValueRow } from '../../src/react/value-row.ts';
import { Caught } from './caught.ts';
import { drawCode } from './code.ts';
import { ICONS, isIcon, isNamed, Knobs, type Value, type Values } from './knob.ts';
import type { Knob } from './panel-of.ts';
import { heldBy, printed, type Density } from './print.ts';

export type StageProps = {
  name: string;
  /** The stage's file, up to where it speaks of its panel. */
  code: string;
  knobs: readonly Knob[];
  /** How many of them stand open. */
  first: number;
  start: Values;
  /** What it begins with under a finger, over the start. */
  touch?: Values;
  width?: number;
  height?: number;
  /** Its controls stand under it, not beside it. */
  wide?: true;
};

const same = (a: Value, b: Value): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** A word of a choice, as the code writes it. */
const wordOf = (value: unknown): string => (value === null ? 'null' : String(value));

function Control(props: { knob: Knob; values: Values; start: Values; set(name: string, value: Value): void }): ReactElement {
  const { knob, values, start, set } = props;
  const { name, kind } = knob;
  const given = values[name];
  const value = given === undefined ? knob.fallback : given;
  // A prop set to what it is without it is left out.
  const put = (next: Value): void => set(name, knob.optional && (next === '' || same(next, knob.fallback)) ? undefined : next);
  const number = (key: 'min' | 'max' | 'step'): number | undefined => {
    if (knob[key] !== undefined) return knob[key];
    // What the part takes, its control takes too: the value's own ends and step.
    const own = ['value', 'resetValue', 'defaultValue'].includes(name) ? values[key] : undefined;
    return typeof own === 'number' ? own : undefined;
  };
  if (kind === 'number') {
    const [min, max] = [number('min'), number('max')];
    const began = start[name] ?? knob.fallback;
    return h(ValueRow, {
      label: name,
      about: knob.says,
      value: typeof value === 'number' ? value : 0,
      step: number('step') ?? 1,
      resetValue: typeof began === 'number' ? began : 0,
      look: min !== undefined && max !== undefined ? 'track' : 'field',
      ...(min === undefined ? {} : { min }),
      ...(max === undefined ? {} : { max }),
      ...(knob.unit ? { unit: knob.unit } : {}),
      onInput: put,
      onCancel: put,
      onCommit: (commit) => put(commit.value),
    });
  }
  const control = (): ReactNode => {
    if (kind === 'two') {
      const [from, to] = knob.names ?? ['From', 'To'];
      const side = (label: string) => ({ label, step: number('step') ?? 1, resetValue: 0 });
      return h(Pair, { label: name, sides: [side(from), side(to)], value: value as readonly [number, number], onInput: put, onCancel: put, onCommit: (commit) => put(commit.value) });
    }
    if (kind === 'text') return h(TextField, { label: name, value: typeof value === 'string' ? value : '', placeholder: knob.optional ? 'None' : '', onInput: put, onCancel: put, onCommit: (commit) => put(commit.value) });
    if (kind === 'switch') return h(Switch, { label: name, showLabel: false, value: value === true, onCommit: (commit) => put(commit.value) });
    if (kind === 'reason') {
      const now = typeof value === 'string' ? 'Why' : value ? 'Yes' : 'No';
      return h(Segmented, { label: name, options: ['No', 'Yes', 'Why'], value: now, onCommit: (commit) => put(commit.value === 'No' ? undefined : commit.value === 'Yes' ? true : 'The layer is locked') });
    }
    if (kind === 'icon') {
      const now = isIcon(value) ? value.icon : 'none';
      const options = [...(knob.optional ? [{ value: 'none', label: 'None' }] : []), ...Object.entries(ICONS).map(([one, icon]) => ({ value: one, label: one.replace(/Icon$/, ''), icon }))];
      return h(Select, { label: name, options, value: now, onCommit: (commit) => put(commit.value === 'none' || commit.value === null ? undefined : { icon: commit.value }) });
    }
    if (kind === 'named')
      return h(Segmented, { label: name, options: ['None', ...(knob.named ?? [])], value: isNamed(value) ? value.named : 'None', onCommit: (commit) => put(commit.value === 'None' || commit.value === null ? undefined : { named: commit.value }) });
    const options = knob.options ?? [];
    const choose = (word: string | null): void => put(options.find((one) => wordOf(one) === word));
    const words = [...(knob.auto ? ['auto'] : []), ...options.map(wordOf)];
    const now = value === undefined ? 'auto' : wordOf(value);
    // A few short words stand side by side; more are a list.
    return words.length < 4 && words.join('').length < 15
      ? h(Segmented, { label: name, options: words, value: now, onCommit: (commit) => choose(commit.value) })
      : h(Select, { label: name, options: words.map((word) => ({ value: word, label: word })), value: now, onCommit: (commit) => choose(commit.value) });
  };
  return h(ValueRow.Custom, { label: name, about: knob.says, changed: !same(given, start[name]), onReset: () => set(name, start[name]), children: control() });
}

/** The scope the part stands in: none of its own, as it comes, or one of the three. */
const DENSITIES: readonly { value: string; label: string; hint: string; scope?: Density }[] = [
  { value: 'auto', label: 'As it comes', hint: 'By the pointer' },
  { value: 'compact', label: 'Compact', hint: 'An editor', scope: 'compact' },
  { value: 'comfortable', label: 'Comfortable', hint: 'A form', scope: 'comfortable' },
  { value: 'touch', label: 'Touch', hint: 'A finger', scope: 'touch' },
];

/** Marks a part taller than half the window: that one goes by with the page, or its props would never come out from under it. */
function watchTall(part: HTMLElement | null): (() => void) | undefined {
  if (!part) return;
  const watch = new ResizeObserver(() => void part.toggleAttribute('data-tall', part.offsetHeight > window.innerHeight / 2));
  watch.observe(part);
  return () => watch.disconnect();
}

/** Keys that change nothing by themselves: going by with Tab touches nothing. */
const PASSING = ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Escape'];

export function Stage(props: StageProps & { part: ComponentType }): ReactElement {
  return h(Caught, { children: h(Standing, props) });
}

function Standing({ name, code, knobs, first, start: given, touch, width, height, wide, part }: StageProps & { part: ComponentType }): ReactElement {
  // The page is drawn before anyone holds it: whether by a finger is known only here.
  const [byTouch, setByTouch] = useState(false);
  const start = useMemo(() => (byTouch ? { ...given, ...touch } : given), [given, touch, byTouch]);
  const [values, setValues] = useState<Values>(given);
  useLayoutEffect(() => {
    if (!touch || !matchMedia('(pointer: coarse)').matches) return;
    setByTouch(true);
    setValues((now) => ({ ...now, ...touch }));
  }, [touch]);
  const [density, setDensity] = useState('auto');
  const scope = DENSITIES.find((one) => one.value === density)?.scope;
  const turn = (next: string | null): void => setDensity(next ?? 'auto');
  const [copied, setCopied] = useState(0);
  const shown = useRef<HTMLDivElement>(null);
  const taken = useMemo(() => heldBy(code), [code]);
  const set = useMemo(() => (key: string, value: Value) => setValues((now) => ({ ...now, [key]: value })), []);
  const held = useMemo(() => ({ values, taken, set }), [values, taken, set]);
  const order = knobs.map((one) => one.name);
  const text = printed(code, order, values, scope);
  // The part follows the hand at once; its code may come a frame later.
  const said = useDeferredValue(text);
  // What a part holds by itself is known to it alone: once it has been touched it may stand otherwise than it began.
  const [touched, setTouched] = useState(false);
  const [mounted, setMounted] = useState(0);
  const wasTouched = (): void => setTouched(true);
  const hands = {
    onPointerDownCapture: wasTouched,
    onClickCapture: wasTouched,
    onInputCapture: wasTouched,
    onDropCapture: wasTouched,
    onPasteCapture: wasTouched,
    onKeyDownCapture: (event: KeyboardEvent) => void (PASSING.includes(event.key) || wasTouched()),
    // A page scrolled past a part touches nothing; a wheel the part took does.
    onWheel: (event: WheelEvent) => void (event.defaultPrevented && wasTouched()),
  };
  const startOver = (): void => {
    setValues(start);
    setDensity('auto');
    setTouched(false);
    setMounted((n) => n + 1);
  };
  const changed = touched || density !== 'auto' || order.some((one) => !same(values[one], start[one]));

  const copy = (): void => {
    const done = (): void => {
      setCopied((n) => n + 1);
      setTimeout(() => setCopied((n) => n - 1), 1600);
    };
    // A browser that keeps its clipboard to itself: the code is chosen instead, and the reader's own copy takes it.
    const choose = (): void => void (shown.current && document.getSelection()?.selectAllChildren(shown.current));
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, choose);
    else choose();
  };
  const row = (knob: Knob): ReactElement => h(Control, { key: knob.name, knob, values, start, set });

  return h('section', { className: 'doc-stage', 'data-wide': wide || !knobs.length || undefined, 'aria-label': `${name}, live` },
    h('div', { className: 'doc-stage__live' },
      h('div', { ref: watchTall, className: 'doc-stage__part', ...hands },
        h(Caught, { key: mounted, onAgain: startOver, children: h(Knobs, { value: held }, h('div', { className: 'doc-stage__held', 'data-density': scope, style: { width, height } }, h(part))) })),
      knobs.length ? h('div', { className: 'doc-stage__panel', role: 'group', 'aria-label': 'Its props' },
        h('div', { className: 'doc-stage__rows' }, knobs.slice(0, first).map(row)),
        knobs.length > first ? h(Section, { title: 'More props', hint: String(knobs.length - first), children: knobs.slice(first).map(row), defaultOpen: false }) : null) : null),
    h('div', { className: 'doc-stage__code' },
      h('div', { className: 'doc-stage__bar' },
        h(Select, { label: 'Density', options: DENSITIES.map(({ value, label, hint }) => ({ value, label, hint })), value: density, onInput: turn, onCancel: turn, onCommit: (commit) => turn(commit.value) }),
        h(Button, { tone: 'quiet', disabled: !changed, onClick: startOver, children: 'Start over' }),
        h(Button, { onClick: copy, 'aria-live': 'polite', children: copied ? 'Copied' : 'Copy' })),
      h('p', { className: 'doc-stage__says' }, 'The code as the controls set it, with the values the part starts with.'),
      h('div', { ref: shown }, drawCode(said))));
}
