'use client';
// Functions that stay the same ones from drawing to drawing, for what is drawn once and kept.
import { useState } from 'react';
import { useLatest } from './use-pointer-drag.ts';

/**
 * The same functions for as long as the part stands, each doing what the one of its last drawing does. What is kept with
 * them (a row of buttons) is then drawn again for what it shows, not because its presses were made anew.
 */
export function useSteady<T extends Record<string, (...given: never[]) => unknown>>(now: T): T {
  const latest = useLatest(now);
  const [steady] = useState(() => Object.fromEntries(Object.keys(now).map((name) => [name, (...given: never[]) => latest.current[name]!(...given)])) as T);
  return steady;
}
