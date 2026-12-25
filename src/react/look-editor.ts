'use client';
// LookEditor: one look made by hand, in its four states. The words stand on it at the top in the state that is chosen, and
// under them are the values of that state: its fill, border, corners, words and shadows. A state other than rest holds only
// what was changed in it; all else follows rest, and each group says which it is.
//
// The value is the look with its states, whole: whichever control a gesture is made in, it is many inputs and one commit of
// all of it (whole-value.ts). While a gesture goes on the picture alone is drawn again.
//
// What a look has that is not edited here (a ring, glass, light, an icon, the fills under the top one) is kept as it is.
//
// An application puts its own in: what it says of a row (look-rows.ts), rows after a group, the control of a colour, and
// the picture.
import { createElement as h, Fragment, useId, useRef, useState, type CSSProperties, type JSX, type ReactNode, type Ref } from 'react';
import { parseColour, toHex } from '../colour/colour.ts';
import type { ColourStop } from '../colour/stops.ts';
import { lookIn, withChange, type LookChange, type LookState, type LookStates } from '../looks/look-states.ts';
import { LOOK_MOST, LOOK_RANGES, type Look, type Look as LabelLook, type LookColour, type LookFill, type LookLine, type LookPaint, type LookShadow } from '../looks/look.ts';
import { ResetIcon } from '../icons/icons.ts';
import { sameData } from './commit-hold.ts';
import { fitWords } from './fit-words.ts';
import { watchSize } from './float.ts';
import { focusables } from './focus.ts';
import { nextGesture } from './gesture.ts';
import { IconButton } from './icon-button.ts';
import { Label } from './label.ts';
import { aboutOf, colourRow, isThere, offered, useKeyboardStays, useRowsHeard, withSlots, type LookColourRow, type LookRowSays } from './look-rows.ts';
import { useLooksMessages, type LooksMessages } from './looks-messages.ts';
import { useMessages } from './messages-provider.ts';
import { Pair } from './pair.ts';
import { joinRefs, useBrowserLayoutEffect } from './parts.ts';
import { Segmented } from './segmented.ts';
import { lengths, lockOf, ShadowList, type ShadowListProps } from './shadow-list.ts';
import { Stops } from './stops.ts';
import { Switch } from './toggle.ts';
import { Tooltip } from './tooltip.ts';
import type { ValueEvents, ValueSpec } from './types.ts';
import type { Controlled } from './value.ts';
import { ValueRow } from './value-row.ts';
import { eventsOf } from './whole-parts.ts';
import { useWhole } from './whole-value.ts';

/** The groups, in their order. */
export type LookGroup = 'fill' | 'border' | 'corners' | 'words' | 'shadows';
/** A row by its group and its own name. The shadows' rows are ShadowList's (`shadows.row`). */
export type LookRow =
  | `fill.${'kind' | 'colour' | 'gradient' | 'angle' | 'centre' | 'stops' | 'opacity'}`
  | `border.${'kind' | 'width' | 'paint' | 'colour' | 'gradient' | 'angle' | 'centre' | 'stops' | 'opacity'}`
  | `corners.${'kind' | 'radius' | 'smooth'}`
  | `words.${'colour' | 'size' | 'weight' | 'tracking' | 'caps' | 'room'}`;

export type LookEditorProps = Controlled<LookStates> &
  ValueEvents<LookStates> & {
    /** Its name, and the label of a commit that has no better one. Default "Look". */
    label?: string;
    /** The words drawn on it: a person's own. Default "Button". */
    sample?: string;
    /** The colour it sits on. Default the ground the look was made for, else the theme's. */
    ground?: LookColour;
    /** Draws the icon the look names; without one it is left out. */
    iconFor?: (name: string) => ReactNode;
    /** The state that is shown and changed. Left out, the part keeps it, at rest to begin with. */
    state?: LookState;
    onStateChange?(state: LookState): void;
    /** The words on the look, over the values and held in sight as they scroll. false where your own picture shows it. Default true. */
    preview?: boolean;
    /** Your own picture of the look, drawn again as a gesture goes on, in the middle of the whole frame; nothing in it is
     *  pressed. Where it answers nothing, the words on the look. */
    picture?(look: LabelLook, state: LookState, sample: string): ReactNode;
    /** The fills you have, of 'none', 'solid' and the shapes of a gradient, 'linear', 'radial' and 'conic': the others are not
     *  offered. A fill of another kind is shown as it is, and kept until it is given one of yours. Default all of them. */
    fillKinds?: readonly ('none' | LookPaint['kind'])[];
    /** What you say of a row: its sentence, what stands after its value or under it, that it is mixed, or not to be changed.
     *  The sentence of a group's first choice (`fill.kind`) is on the group's name, that of a gradient's colours under them. */
    row?(row: LookRow, state: LookState): LookRowSays | undefined;
    /** Rows of your own between the groups: after the one named. */
    rowsAfter?(group: LookGroup, state: LookState): ReactNode;
    /** Your own control for a colour, but for a gradient's; where it answers nothing, the picker's field. */
    colour?(row: LookColourRow<LookRow | 'shadows.colour'>): ReactNode;
    /** Which row a gesture is made in, once, before anything else is told of it. */
    onRow?(row: LookRow, gesture: string, state: LookState): void;
    /** What the list of the shadows is given besides: its choice, its rows, the kinds you have, how strong one may be, whether
     *  one moves in time, whether it may go to another place. */
    shadows?: Pick<ShadowListProps, 'kinds' | 'most' | 'opacityMost' | 'chosen' | 'onChosen' | 'fresh' | 'keyed' | 'mayMove' | 'row' | 'rowsAfter' | 'onRow'>;
    /** true, or the reason as words. */
    disabled?: boolean | string;
    ref?: Ref<HTMLDivElement>;
  };

const FIELD = { fill: 'fills', border: 'border', corners: 'corners', words: 'ink', shadows: 'shadows' } as const satisfies Record<LookGroup, keyof LookChange>;
/** What is done to a shadow is called by its own words, not after its group. */
const ACTS = ['addShadow', 'removeShadow', 'duplicateShadow', 'hideShadow', 'showShadow'] as const;
const STATES = ['rest', 'hover', 'press', 'off'] as const;
/** The kinds of fill, and those of them that are a gradient. */
const FILLS = ['none', 'solid', 'linear', 'radial', 'conic'] as const;
const GRADIENTS = ['linear', 'radial', 'conic'] as const;
const GROUNDS = { dark: '#0c0c0e', light: '#ffffff', both: undefined } as const;
/** A fill where there was none, and corners that were neither. */
const PLAIN = '#4a4a52';
const ROUND = 0.6;
/** Where a row of two numbers goes back to: the middle, in shares, and the room round the words, across and down, in ems. */
const MIDDLE = [0.5, 0.5] as const;
const ROOM = [1.1, 0.6] as const;

const groupOf = (row: LookRow): LookGroup => row.split('.')[0] as LookGroup;

/** One field of a state set: rest is the look itself. */
function put<K extends keyof LookChange>(from: LookStates, state: LookState, field: K, to: Exclude<LookChange[K], undefined>): LookStates {
  if (state !== 'rest') return { ...from, [state]: { ...from[state], [field]: to } };
  const { rest } = from;
  // At rest a circle can be made something else, which a state cannot.
  return { ...from, rest: field === 'corners' ? { ...rest, shape: { ...rest.shape, corners: to as Look['shape']['corners'] } } : withChange(rest, { [field]: to }) };
}

/** What a state had of its own in one field, given back to rest; a state with nothing left is not kept. */
function follow(from: LookStates, state: Exclude<LookState, 'rest'>, field: keyof LookChange): LookStates {
  const { [state]: was, ...others } = from;
  const { [field]: _, ...left } = was ?? {};
  return Object.keys(left).length ? { ...others, [state]: left } : others;
}

const firstColour = (paint: LookPaint | undefined): LookColour => (paint?.kind === 'solid' ? paint.colour : (paint?.stops[0]?.[1] ?? PLAIN));
/** A colour's own shade, for the far end of a gradient. */
function shade(colour: LookColour): LookColour {
  const read = parseColour(colour);
  return read ? toHex({ r: read.r * 0.6, g: read.g * 0.6, b: read.b * 0.6, a: read.a }) : colour;
}
/** The same paint as one colour, or as a gradient that begins with it. */
function painted(paint: LookPaint | undefined, kind: LookPaint['kind']): LookPaint {
  if (paint?.kind === kind) return paint;
  if (kind === 'solid') return { kind, colour: firstColour(paint) };
  const from = firstColour(paint);
  const stops: readonly ColourStop[] = paint && paint.kind !== 'solid' ? paint.stops : [[0, from], [1, shade(from)]];
  const angle = paint && 'angle' in paint ? paint.angle : 180;
  const [x, y] = paint && 'x' in paint ? [paint.x, paint.y] : [0.5, 0.5];
  return kind === 'linear' ? { kind, angle, stops } : kind === 'radial' ? { kind, x, y, stops } : { kind, angle: 'angle' in (paint ?? {}) ? angle : 0, x, y, stops };
}

/** The values of the rows that another row's choice may take away; undefined of a row that is not there. */
function valuesOf({ fills: [top], border, shape }: Look): [row: string, value: unknown][] {
  const of = (at: string, it: Partial<LookLine> | undefined): [string, unknown][] => {
    const { kind, colour, stops, angle, x, y } = (it?.paint ?? {}) as Partial<Record<'kind' | 'colour' | 'stops' | 'angle' | 'x' | 'y', unknown>>;
    const values = { colour, stops, angle, gradient: stops && kind, centre: x === undefined ? x : [x, y], width: it?.width, opacity: it?.opacity };
    return Object.entries(values).map(([name, value]) => [`${at}.${name}`, value]);
  };
  return [...of('fill', top), ...of('border', border ?? undefined), ['border.paint', border?.paint.kind === 'solid' || undefined], ['corners.radius', typeof shape.corners === 'number' ? shape.corners : undefined]];
}

const share = (n: number): number => Number((n * 100).toFixed(1));
const PERCENT = { step: 1, unit: '%' } as const;

export function LookEditor(props: LookEditorProps): JSX.Element {
  const words = useLooksMessages();
  const messages = useMessages();
  const { label = words.look, sample, ground, iconFor, preview = true, disabled = false } = props;
  const off = Boolean(disabled);
  const root = useRef<HTMLDivElement | null>(null);
  const [kept, setKept] = useState<LookStates | undefined>(props.defaultValue);
  const [ownState, setOwnState] = useState<LookState>('rest');
  const state = props.state ?? ownState;
  const picture = useRef<(next: LookStates | null) => void>(() => {});

  const { heard, mixed } = useRowsHeard<LookRow>((row, gesture) => props.onRow?.(row, gesture, state));
  const { run, value } = useWhole<LookStates>({
    value: (props.value ?? kept)!,
    events: {
      ...(props.onInput ? { onInput: props.onInput } : {}),
      ...(props.onCancel ? { onCancel: props.onCancel } : {}),
      onCommit: (c) => {
        const answer = props.onCommit(c) as unknown;
        if (props.value === undefined && answer !== false) setKept(c.value);
        return answer as void;
      },
    },
    label: () => label,
    off,
    get mixed() {
      return mixed.current;
    },
    paint: (next) => picture.current(next),
    say: () => {},
    view: () => root.current?.ownerDocument.defaultView,
  });
  // What a gesture reached is no longer drawn once it has ended, however it did.
  useBrowserLayoutEffect(() => {
    if (run.begun() === undefined) picture.current(null);
  });

  // The button that gives a group back goes as it is pressed: the keyboard goes on to the first control of the group.
  const left = useRef<Element | null>(null);
  useBrowserLayoutEffect(() => {
    const from = left.current;
    left.current = null;
    if (from && !from.querySelector('.pu-lookeditor__head button')) focusables(from)[0]?.focus();
  });

  const stays = useKeyboardStays(props.fillKinds !== undefined, root, '[data-group="fill"]');

  const look = lookIn(value, state);
  const own = state === 'rest' ? null : (value[state] ?? {});
  const said = state === 'rest' ? null : words.states[state];
  const { unit, step, out, back } = lengths(look.words.size);
  const lengthOf = (range: readonly [number, number], reset: number) => ({ unit, step, min: out(range[0]), max: out(range[1]), resetValue: out(reset) });

  /** The events of a control of one group, whose value goes into one field of the state that is shown. */
  const events = <K extends keyof LookChange, V>(group: LookGroup, field: K, make: (look: Look, to: V) => Exclude<LookChange[K], undefined>) =>
    eventsOf<LookStates, V>(run, (from, to) => put(from, state, field, make(lookIn(from, state), to)), (what) => words.changed(words.groups[group], what, said));
  /** Those of one that is the same in every state. */
  const always = <V,>(group: LookGroup, make: (rest: Look, to: V) => Look) => eventsOf<LookStates, V>(run, (from, to) => ({ ...from, rest: make(from.rest, to) }), (what) => words.changed(words.groups[group], what, null));

  /** The groups with a row that is not to be changed, and why: nor is the group then given back as a whole. */
  const locked: Partial<Record<LookGroup, boolean | string>> = {};
  /** A row that is not drawn is asked of all the same: its value is there, and may not be one's to give back. */
  const unseen = (name: LookRow): null => {
    const why = props.row?.(name, state)?.disabled;
    if (why) locked[groupOf(name)] ??= why;
    return null;
  };
  /** The sentence of a group's first choice, which the group's name says. */
  const abouts: Partial<Record<LookGroup, string>> = {};
  const aboutId = useId();
  type Said = { says: LookRowSays | undefined; mixed: boolean; disabled: boolean | string };
  /** One row, with what is said of it. `nameless`: it shows no name, and its sentence is written under it. */
  const row = (name: LookRow, draw: (said: Said) => JSX.Element, nameless = false): JSX.Element => {
    const says = props.row?.(name, state);
    if (says?.disabled) locked[groupOf(name)] ??= says.disabled;
    return withSlots(props.row !== undefined, says, name, draw({ says, mixed: says?.mixed === true, disabled: disabled || says?.disabled || false }), nameless ? says?.about : undefined);
  };

  const group = (name: LookGroup, ...rows: ReactNode[]): JSX.Element => {
    const has = own !== null && own[FIELD[name]] !== undefined;
    const says = own === null ? null : has ? words.itsOwn : words.asAtRest;
    const about = abouts[name];
    const called = h('span', { className: 'pu-lookeditor__name' }, words.groups[name]);
    return h(
      'div',
      { key: name, className: 'pu-lookeditor__group', role: 'group', 'aria-label': [words.groups[name], ...(says === null ? [] : [says])].join(', '), 'aria-describedby': about ? `${aboutId}-${name}` : undefined, 'data-group': name, 'data-follows': own !== null && !has ? '' : undefined },
      h(
        'div',
        { className: 'pu-lookeditor__head' },
        about ? h(Tooltip, { label: words.groups[name], more: about, kind: 'label', side: 'start', fallback: 'bottom', align: 'start', children: called }) : called,
        says === null ? null : h('span', { className: 'pu-lookeditor__says' }, says),
        has && state !== 'rest'
          ? h(IconButton, {
              icon: ResetIcon,
              label: words.followRest(words.groups[name]),
              disabled: off || locked[name] || false,
              onClick: ({ currentTarget: button }) => {
                if (button.ownerDocument.activeElement === button) left.current = button.closest('.pu-lookeditor__group');
                run.commit(follow(run.now(), state, FIELD[name]), nextGesture('set'), words.followRest(words.groups[name]));
              },
            })
          : null,
      ),
      about ? h('p', { key: 'about', id: `${aboutId}-${name}`, className: 'pu-lookeditor__about' }, about) : null,
      ...rows,
    );
  };
  type Make<K extends keyof LookChange, V> = (look: Look, to: V) => Exclude<LookChange[K], undefined>;
  /** What can be chosen in a row. A choice that would take away a value that is not to be changed is off, for its reason. */
  const kinds = <K extends keyof LookChange, V extends string>(options: readonly (readonly [V, string])[], field: K, make: Make<K, V>) =>
    options.map(([one, word]) => {
      const next = props.row && valuesOf(lookIn(put(value, state, field, make(look, one)), state));
      const lost = next && valuesOf(look).map(([at, now], i) => now !== undefined && !sameData(now, next[i]![1]) && props.row!(at as LookRow, state)?.disabled);
      return { value: one, label: word, disabled: lost?.find(Boolean) ?? false };
    });
  /** The reset of a row round a control that is no number: one commit, as the value is kept and not as it is shown. None where
   *  it is there already. */
  const resets = <V,>(at: LookRow, name: string, { says, mixed }: Said, home: V, now: V, told: Required<ValueEvents<V>>): { onReset?: () => void } =>
    mixed || !sameData(home, now) ? { onReset: () => heard(at, says, told).onCommit({ value: home, from: now, gesture: nextGesture('reset'), label: messages.reset(name) }) } : {};
  /** `home`: the one its reset goes back to, where it is offered and takes away nothing that is not to be changed. */
  const choice = <K extends keyof LookChange, V extends string>(at: LookRow, name: string, options: readonly (readonly [V, string])[], now: V, field: K, make: Make<K, V>, home: V | undefined): JSX.Element =>
    row(at, (said) => {
      const { says, mixed, disabled } = said;
      const told = events(groupOf(at), field, make);
      const offers = kinds(options, field, make);
      const back = offers.find((one) => one.value === home && !one.disabled)?.value;
      return h(ValueRow.Custom, {
        key: name,
        label: name,
        ...aboutOf(says?.about),
        disabled,
        ...(back === undefined ? {} : resets(at, name, said, back, now, told)),
        children: h(Segmented<V>, { label: name, options: offers, value: now, mixed, ...heard(at, says, told) }),
      });
    });
  /** The first choice of a group, which the group's own name says: across its whole width. */
  const first = <K extends keyof LookChange, V extends string>(at: LookRow, name: string, options: readonly (readonly [V, string])[], now: V, field: K, make: Make<K, V>): JSX.Element =>
    row(at, ({ says, mixed, disabled }) => {
      if (says?.about) abouts[groupOf(at)] = says.about;
      return h(
        'div',
        { key: 'first', className: 'pu-lookeditor__first' },
        h(Segmented<V>, { label: name, fill: true, options: kinds(options, field, make), value: now, mixed, disabled, ...heard(at, says, events(groupOf(at), field, make)) }),
      );
    });
  const number = (at: LookRow, name: string, spec: Omit<ValueSpec, 'label'>, told: Required<ValueEvents<number>>): JSX.Element =>
    row(at, ({ says, mixed, disabled }) => h(ValueRow, { key: name, label: name, ...aboutOf(says?.about), mixed, disabled, ...spec, ...heard(at, says, told) }));
  const colour = (at: LookRow, of: LookColour, told: Required<ValueEvents<string>>): JSX.Element =>
    row(at, ({ says, mixed, disabled }) => colourRow<LookRow>(props.colour, { row: at, label: words.colour, value: of, alpha: true, mixed, disabled, ...heard(at, says, told) }, says?.about));
  type Two = readonly [number, number];
  /** Two numbers. `kept`: where its reset goes, and where it is, as the look keeps them. */
  const pair = (at: LookRow, name: string, spec: (way: 0 | 1) => Omit<ValueSpec, 'label' | 'value'>, now: Two, told: Required<ValueEvents<Two>>, kept: readonly [home: Two, now: Two, told: Required<ValueEvents<Two>>]): JSX.Element =>
    row(at, (said) => {
      const { says, mixed, disabled } = said;
      return h(ValueRow.Custom, {
        key: name,
        label: name,
        ...aboutOf(says?.about),
        disabled,
        ...resets(at, name, said, ...kept),
        children: h(Pair, {
          label: name,
          sides: (['across', 'down'] as const).map((way, i) => ({ label: `${name}, ${words.letters[way]}`, prefix: words.letters[way], ...spec(i as 0 | 1) })) as never,
          value: now,
          mixed: [mixed, mixed],
          ...heard(at, says, told),
        }),
      });
    });
  const turn = (at: LookRow, name: string, now: boolean, home: boolean, told: Required<ValueEvents<boolean>>): JSX.Element =>
    row(at, (said) => {
      const { says, mixed, disabled } = said;
      return h(ValueRow.Custom, { key: name, label: name, ...aboutOf(says?.about), disabled, ...resets(at, name, said, home, now, told), children: h(Switch, { label: name, showLabel: false, value: now, mixed, onCommit: heard(at, says, told).onCommit }) });
    });

  const top = look.fills[0];
  const fillKinds = offered(FILLS, props.fillKinds, top ? top.paint.kind : 'none');
  /** The shape a gradient of the fill begins as, of those the application has. */
  const firstShape = GRADIENTS.find((kind) => props.fillKinds?.includes(kind) ?? true);
  /** One paint: a colour, or a gradient with its shape, its angle, its middle and its colours. */
  const paintRows = <K extends 'fills' | 'border'>(name: 'fill' | 'border', field: K, paint: LookPaint, made: (look: Look, change: (was: LookPaint) => LookPaint) => Exclude<LookChange[K], undefined>): ReactNode[] => {
    const told = <V,>(change: (was: LookPaint, to: V) => LookPaint) => events<K, V>(name, field, (from, to) => made(from, (was) => change(was, to)));
    const centred = told<Two>((was, [x, y]) => ('x' in was ? { ...was, x, y } : was));
    const shapes = name === 'fill' ? GRADIENTS.filter((kind) => fillKinds.includes(kind)) : GRADIENTS;
    if (paint.kind === 'solid') return [colour(`${name}.colour`, paint.colour, told<string>((_, to) => ({ kind: 'solid', colour: to })))];
    return [
      ...(shapes.length < 2 ? [unseen(`${name}.gradient`)] : [choice(`${name}.gradient`, words.gradient, shapes.map((kind) => [kind, words.gradients[kind]] as const), paint.kind, field, (from, kind) => made(from, (was) => painted(was, kind)), name === 'fill' ? firstShape : GRADIENTS[0])]),
      ...('angle' in paint ? [number(`${name}.angle`, words.angle, { value: paint.angle, min: 0, max: 360, step: 1, unit: '°', resetValue: paint.kind === 'linear' ? 180 : 0 }, told((was, angle) => ('angle' in was ? { ...was, angle } : was)))] : []),
      ...('x' in paint
        ? [
            pair(
              `${name}.centre`,
              words.centre,
              (way) => ({ min: 0, max: 100, resetValue: share(MIDDLE[way]), ...PERCENT }),
              [share(paint.x), share(paint.y)],
              told<Two>((was, [x, y]) => ('x' in was ? { ...was, x: x / 100, y: y / 100 } : was)),
              [MIDDLE, [paint.x, paint.y], centred],
            ),
          ]
        : []),
      row(`${name}.stops`, ({ says, mixed, disabled }) =>
        h(Stops, {
          key: 'stops',
          label: words.paints.gradient,
          max: LOOK_MOST.stops,
          value: paint.stops,
          mixed,
          disabled,
          ...heard(`${name}.stops`, says, told<readonly ColourStop[]>((was, stops) => (was.kind === 'solid' ? was : { ...was, stops: stops.map(([at, colour]) => [at, colour]) }))),
        }),
        true,
      ),
    ];
  };

  // ------------------------------------------------------------------------------------------------------- the groups
  const fillTop = (from: Look, change: (was: LookFill) => LookFill): readonly LookFill[] => from.fills.map((one, i) => (i ? one : change(one)));
  /** Its first choice: every gradient is one there. With no more than one to choose there is none, here and among the shapes. */
  const fillChoices = (['none', 'solid', 'gradient'] as const).filter((one) => (one === 'gradient' ? GRADIENTS : [one]).some((kind) => fillKinds.includes(kind)));
  const fill = group(
    'fill',
    fillChoices.length < 2 ? unseen('fill.kind') : first(
      'fill.kind',
      words.paint,
      fillChoices.map((one) => [one, one === 'none' ? words.none : words.paints[one]] as const),
      top ? (top.paint.kind === 'solid' ? 'solid' : 'gradient') : 'none',
      'fills',
      (from, kind) => {
        if (kind === 'none') return from.fills.slice(1);
        const paint = from.fills[0]?.paint;
        const next = kind === 'solid' ? painted(paint, 'solid') : paint && paint.kind !== 'solid' ? paint : painted(paint, GRADIENTS.find((one) => fillKinds.includes(one))!);
        return from.fills.length ? fillTop(from, (was) => ({ ...was, paint: next })) : [{ paint: next, opacity: 1 }];
      },
    ),
    ...(top
      ? [
          ...paintRows('fill', 'fills', top.paint, (from, change) => fillTop(from, (was) => ({ ...was, paint: change(was.paint) }))),
          number('fill.opacity', words.opacity, { value: share(top.opacity), min: 0, max: 100, resetValue: 100, ...PERCENT }, events('fill', 'fills', (from, to: number) => fillTop(from, (was) => ({ ...was, opacity: to / 100 })))),
        ]
      : []),
    look.fills.length > 1 ? h('p', { key: 'under', className: 'pu-lookeditor__note' }, words.under(look.fills.length - 1)) : null,
  );

  const line = look.border;
  const lined = (from: Look): LookLine => from.border ?? { width: 0.08, paint: { kind: 'solid', colour: from.words.colour }, opacity: 0.3, style: 'solid' };
  const border = group(
    'border',
    first(
      'border.kind',
      words.line,
      [['none', words.none], ['solid', words.lines.solid], ['dashed', words.lines.dashed]],
      line?.style ?? 'none',
      'border',
      (from, style) => {
        if (style === 'none') return null;
        const was = lined(from);
        // A dashed line takes one colour.
        return { ...was, style, paint: style === 'dashed' ? painted(was.paint, 'solid') : was.paint };
      },
    ),
    ...(line
      ? [
          number('border.width', words.width, { value: out(line.width), ...lengthOf(LOOK_RANGES.width, 0.08), step: 0.5 }, events('border', 'border', (from, to: number) => ({ ...lined(from), width: back(to) }))),
          ...(line.style === 'dashed'
            ? [unseen('border.paint')]
            : [
                choice(
                  'border.paint',
                  words.paint,
                  [['solid', words.paints.solid], ['gradient', words.paints.gradient]],
                  line.paint.kind === 'solid' ? 'solid' : 'gradient',
                  'border',
                  (from, kind) => {
                    const was = lined(from);
                    return { ...was, paint: kind === 'solid' || was.paint.kind === 'solid' ? painted(was.paint, kind === 'solid' ? kind : 'linear') : was.paint };
                  },
                  'solid',
                ),
              ]),
          ...paintRows('border', 'border', line.paint, (from, change) => {
            const was = lined(from);
            return { ...was, paint: change(was.paint) };
          }),
          number('border.opacity', words.opacity, { value: share(line.opacity), min: 0, max: 100, resetValue: 100, ...PERCENT }, events('border', 'border', (from, to: number) => ({ ...lined(from), opacity: to / 100 }))),
        ]
      : []),
  );

  const { shape } = look;
  const isRound = typeof shape.corners === 'number';
  type Corner = 'pill' | 'round' | 'circle';
  const corners = group(
    'corners',
    ...(state !== 'rest' && shape.corners === 'circle'
      ? [h('p', { key: 'circle', className: 'pu-lookeditor__note' }, words.staysCircle)]
      : [
          first<'corners', Corner>(
            'corners.kind',
            words.cornerKind,
            (state === 'rest' ? (['pill', 'round', 'circle'] as const) : (['pill', 'round'] as const)).map((kind) => [kind, words.corners[kind]]),
            typeof shape.corners === 'number' ? 'round' : shape.corners,
            'corners',
            (from, kind) => (kind !== 'round' ? (kind as 'pill') : typeof from.shape.corners === 'number' ? from.shape.corners : ROUND),
          ),
          ...(isRound ? [number('corners.radius', words.radius, { value: out(shape.corners as number), ...lengthOf(LOOK_RANGES.corners, ROUND) }, events('corners', 'corners', (_, to: number) => back(to)))] : []),
          ...(isRound && state === 'rest'
            ? [turn('corners.smooth', words.smooth, shape.smooth, true, always<boolean>('corners', (rest, smooth) => ({ ...rest, shape: { ...rest.shape, smooth } })))]
            : []),
        ]),
  );

  const ofWords = (name: string, which: 'size' | 'weight' | 'tracking', spec: Omit<ValueSpec, 'label'>, by = 1): JSX.Element =>
    number(`words.${which}`, name, spec, always('words', (rest, to: number) => ({ ...rest, words: { ...rest.words, [which]: Number((to / by).toFixed(4)) } })));
  const wordsGroup = group(
    'words',
    colour('words.colour', look.words.colour, events<'ink', string>('words', 'ink', (_, to) => to)),
    ...(state === 'rest'
      ? [
          ofWords(words.size, 'size', { value: look.words.size, min: LOOK_RANGES.size[0], max: LOOK_RANGES.size[1], step: 1, unit: 'px', resetValue: 15 }),
          ofWords(words.weight, 'weight', { value: look.words.weight, min: LOOK_RANGES.weight[0], max: LOOK_RANGES.weight[1], step: 10, resetValue: 550 }),
          ofWords(words.tracking, 'tracking', { value: share(look.words.tracking), min: share(LOOK_RANGES.tracking[0]), max: share(LOOK_RANGES.tracking[1]), step: 0.5, unit: '%', resetValue: 0 }, 100),
          turn('words.caps', words.caps, look.words.caps, false, always<boolean>('words', (rest, caps) => ({ ...rest, words: { ...rest.words, caps } }))),
          pair(
            'words.room',
            words.room,
            (way) => lengthOf(LOOK_RANGES.pad, ROOM[way]),
            [out(shape.padX), out(shape.padY)],
            always<Two>('words', (rest, [x, y]) => ({ ...rest, shape: { ...rest.shape, padX: back(x), padY: back(y) } })),
            [ROOM, [shape.padX, shape.padY], always<Two>('words', (rest, [padX, padY]) => ({ ...rest, shape: { ...rest.shape, padX, padY } }))],
          ),
        ]
      : [h('p', { key: 'same', className: 'pu-lookeditor__note' }, words.sameWords)]),
  );

  const told = eventsOf<LookStates, readonly LookShadow[]>(
    run,
    (from, to) => put(from, state, 'shadows', to),
    (what) => (ACTS.some((one) => words[one] === what) ? (said === null ? what : words.doneIn(what, said)) : words.changed(words.groups.shadows, what, said)),
  );
  if (own?.shadows) look.shadows.forEach((one, i) => (locked.shadows ||= lockOf(props.shadows?.row, one, i)));
  const shadows = group(
    'shadows',
    h(ShadowList, {
      ...props.shadows,
      key: 'list',
      label: words.groups.shadows,
      em: look.words.size,
      value: look.shadows,
      disabled,
      ...(props.colour ? { colour: (given: LookColourRow<'colour'>) => props.colour!({ ...given, row: 'shadows.colour' }) } : {}),
      ...told,
      // The list lets through what changes nothing only where its own row is mixed: so does this.
      onCommit: (commit) => {
        mixed.current = true;
        const answer = told.onCommit(commit);
        mixed.current = false;
        return answer;
      },
    }),
  );

  return h(
    'div',
    { ref: joinRefs<HTMLDivElement | null>(root, props.ref), className: 'pu-lookeditor', role: 'group', 'aria-label': label, 'data-disabled': off || undefined, ...stays },
    // Held at the top of what scrolls: a value far down is still set in sight of what it does.
    preview ? h('div', { className: 'pu-lookeditor__held' }, h(Picture, { hears: picture, value, state, draw: props.picture, words, label, sample: sample?.trim() ? sample : words.sample, ground, iconFor })) : null,
    h(
      'div',
      { className: 'pu-lookeditor__states' },
      h(Segmented<LookState>, {
        label: words.state,
        fill: true,
        options: STATES.map((one) => ({ value: one, label: words.states[one] })),
        value: state,
        onCommit: ({ value: next }) => {
          run.settle();
          if (props.state === undefined) setOwnState(next);
          props.onStateChange?.(next);
        },
      }),
      // Its line is kept at every state, so that nothing under it moves.
      h('p', { className: 'pu-lookeditor__note' }, state !== 'rest' && own?.fills === undefined ? words.byItself[state] : null),
    ),
    // Another state's values are other values: nothing half typed goes over to them.
    h(
      'div',
      { key: state, className: 'pu-lookeditor__groups' },
      [fill, border, corners, wordsGroup, shadows].map((one) => (props.rowsAfter ? between(one, props.rowsAfter(one.key as LookGroup, state)) : one)),
    ),
    typeof disabled === 'string' ? h('p', { className: 'pu-lookeditor__note' }, disabled) : null,
  );
}

/** A group with the application's rows after it, parted from it as the next group is. */
const between = (group: JSX.Element, rows: ReactNode): JSX.Element =>
  h(Fragment, { key: group.key }, group, isThere(rows) ? h('div', { className: 'pu-lookeditor__between' }, rows) : null);

type PictureProps = {
  hears: { current: (next: LookStates | null) => void };
  value: LookStates;
  state: LookState;
  draw: LookEditorProps['picture'];
  words: LooksMessages;
  label: string;
  sample: string;
  ground: LookColour | undefined;
  iconFor: ((name: string) => ReactNode) | undefined;
};

/** What the plate does by itself in a state that has no fill of its own, held. */
const HELD: Readonly<Record<LookState, CSSProperties>> = {
  rest: {},
  hover: { '--pu-plate-step': 'var(--pu-plate-hover)' } as CSSProperties,
  press: { '--pu-plate-step': 'var(--pu-plate-down)' } as CSSProperties,
  off: { opacity: 0.4 },
};

/** The words on the look in one state: drawn again by itself while a gesture goes on. */
function Picture({ hears, value, state, draw, words, label, sample, ground, iconFor }: PictureProps): JSX.Element {
  const [reached, setReached] = useState<LookStates | null>(null);
  const room = useRef<HTMLDivElement | null>(null);
  useBrowserLayoutEffect(() => {
    hears.current = setReached;
    return () => void (hears.current = () => {});
  }, [hears]);
  const states = reached ?? value;
  const look = lookIn(states, state);
  const under = ground ?? GROUNDS[look.ground];
  const own = draw?.(look, state, sample);
  const isOwn = own !== undefined;
  useBrowserLayoutEffect(() => (room.current ? fitWords([room.current]) : undefined));
  useBrowserLayoutEffect(() => (room.current ? watchSize([room.current, room.current.firstElementChild], () => fitWords([room.current!])) : undefined), [isOwn]);
  const isByItself = state !== 'rest' && states[state]?.fills === undefined;
  return h(
    'div',
    { className: 'pu-lookeditor__picture', role: 'img', 'aria-label': words.shown(label, words.states[state]), 'data-state': state, style: under ? { background: under } : undefined },
    isOwn
      ? h('div', { key: 'own', className: 'pu-lookeditor__own', 'aria-hidden': true, inert: true }, own)
      : h(
          'div',
          { key: 'room', ref: room, className: 'pu-lookeditor__room', 'aria-hidden': true },
          h(
            'span',
            { className: 'pu-lookeditor__sample' },
            h(Label, { look: iconFor || look.icon?.name === 'dot' ? look : { ...look, icon: null }, ...(under ? { ground: under } : {}), ...(iconFor ? { iconFor } : {}), ...(isByItself ? { style: HELD[state] } : {}), children: sample }),
          ),
        ),
  );
}
