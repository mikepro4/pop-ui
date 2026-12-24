'use client';
// What a part on a stage is given by the panel beside it. A stage's file (site/stages/<part>.tsx) is code an application could
// hold, but for two calls that stand in it: `useKnobs()`, the props the panel sets, and `useKnob('value')`, one the part itself
// changes, which is `useState` in the code a reader copies (print.ts writes them out).
import { createContext, use, type ComponentType } from 'react';
import { DiamondIcon, EyeIcon, ImageIcon, LockIcon, PlayIcon, PlusIcon, SearchIcon, StarIcon, TextIcon, TrashIcon } from '../../src/icons/index.ts';

/** An icon by its name, so that a page can carry it as plain data. */
export type IconValue = { icon: string };
/** Something the stage's own code holds under a name (a list, a function), given or left out. */
export type NamedValue = { named: string };
export type Value = string | number | boolean | null | undefined | readonly number[] | IconValue | NamedValue;
export type Values = Readonly<Record<string, Value>>;

/** What a stage's file says of its panel. */
export type StageOf = {
  /** The props it begins with: those it needs, and those that show what it is. */
  start: Values;
  /** What it begins with under a finger, where that is another thing: over what `start` says. */
  touch?: Values;
  /** The controls that stand open, in their order; the rest are under All props. */
  first: readonly string[];
  /** What a prop is when it is left out, where the words over it do not say so in a form that can be read; undefined where
   *  that is for its place to say (the scope it is in). */
  defaults?: Values;
  /** What the control of a prop needs to know that its type does not say. */
  knobs?: Readonly<Record<string, { /** The control, where the type allows more than a page can give. */ kind?: 'text' | 'number' | 'switch' | 'icon' | 'two'; /** What the file holds for it by name, and gives to `useKnobs`: the one control a list or a function can have. */ named?: readonly string[]; min?: number; max?: number; step?: number; unit?: string; options?: readonly (string | number | boolean | null)[]; /** Its control's names for the two numbers of one prop. */ names?: readonly [string, string] }>>;
  /** Props that no control on a page can give, and why: they are the code's. */
  inCode?: Readonly<Record<string, string>>;
  /** Props of another part in the code that change what this one is, each with that part's name. The file reads one as `{knobs.x}`. */
  also?: Readonly<Record<string, string>>;
  /** Controls of what is no prop: a class, a variable, a value the code writes by itself. The file reads one as `knobs.x`. */
  own?: Readonly<Record<string, { says: string; kind?: 'text' | 'number' | 'switch'; options?: readonly string[]; min?: number; max?: number; step?: number; unit?: string }>>;
  /** The export the panel is of (or the type its props are), where it is not the spec's first; null where there are no props:
   *  a hook, shown at work. */
  of?: string | null;
  /** How wide and how tall the part stands, where it is as large as what holds it. */
  width?: number;
  height?: number;
  /** It needs the page's whole width: its controls stand under it. */
  wide?: true;
};

/** The icons a panel offers. */
export const ICONS: Readonly<Record<string, ComponentType<Record<never, never>>>> = { PlusIcon, DiamondIcon, EyeIcon, ImageIcon, LockIcon, PlayIcon, SearchIcon, StarIcon, TextIcon, TrashIcon };

export const isIcon = (value: Value): value is IconValue => typeof value === 'object' && value !== null && 'icon' in value;

export const isNamed = (value: Value): value is NamedValue => typeof value === 'object' && value !== null && 'named' in value;

export type Held = { values: Values; /** Those the part's own code holds. */ taken: readonly string[]; set(name: string, value: Value): void };

export const Knobs = createContext<Held>({ values: {}, taken: [], set: () => undefined });

/** The props the panel sets, as the part is given them, with what `held` has for those given by name. They are checked where the code is written out. */
export function useKnobs(held: Readonly<Record<string, unknown>> = {}): any {
  const { values, taken } = use(Knobs);
  return Object.fromEntries(Object.entries(values).flatMap(([name, value]) => (value === undefined || taken.includes(name) ? [] : [[name, isIcon(value) ? ICONS[value.icon] : isNamed(value) ? held[value.named] : value]])));
}

/** One prop that the part changes by itself: the panel shows it change, and the code says where it stands. */
export function useKnob<T>(name: string): [T, (value: T) => void] {
  const { values, set } = use(Knobs);
  return [values[name] as T, (value) => set(name, value as Value)];
}
