'use client';
// A part as it stands in its tile: the stage its own page has (site/stages), with the values it begins with and no panel.
import { createElement as h, useLayoutEffect, useMemo, useState, type ComponentType, type ReactElement } from 'react';
import { Caught } from './caught.ts';
import { Knobs, type Value, type Values } from './knob.ts';

/** The page is written on a server, where there is no layout to come before. */
const useBeforePaint = typeof document === 'undefined' ? () => undefined : useLayoutEffect;

/** What a tile's part begins with, which the page carries (`data-with`). */
export type With = { start: Values; touch?: Values; /** The values its own code holds. */ taken: readonly string[] };

export function Standing({ part, start, touch, taken }: With & { part: ComponentType }): ReactElement {
  const [values, setValues] = useState<Values>(start);
  useBeforePaint(() => {
    if (touch && matchMedia('(pointer: coarse)').matches) setValues((now) => ({ ...now, ...touch }));
  }, [touch]);
  const held = useMemo(() => ({ values, taken, set: (name: string, value: Value) => setValues((now) => ({ ...now, [name]: value })) }), [values, taken]);
  return h(Caught, null, h(Knobs, { value: held }, h(part)));
}
