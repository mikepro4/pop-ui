'use client';
// The value Lights is drawing now, outside React. During a gesture the control writes each step here once a frame;
// its handles and outlines, its numbers and a PlainLights inside its picture read it from here, so a drag is drawn
// without the control (or its consumer) rendering it. At rest it holds the value the control was given.
import { createContext } from 'react';
import type { LightsValue } from '../lights/field.ts';

export type LiveLights = {
  read(): { value: LightsValue; rough: boolean };
  subscribe(heard: () => void): () => void;
};

export type LiveStore = LiveLights & {
  /** Writes a value; those who listen hear it at once (they draw on their own next frame). */
  write(value: LightsValue, rough: boolean): void;
};

export function createLive(value: LightsValue): LiveStore {
  let now = { value, rough: false };
  const listeners = new Set<() => void>();
  return {
    read: () => now,
    subscribe(heard) {
      listeners.add(heard);
      return () => void listeners.delete(heard);
    },
    write(next, rough) {
      if (next === now.value && rough === now.rough) return;
      now = { value: next, rough };
      for (const heard of [...listeners]) heard();
    },
  };
}

/** Inside Lights' picture: the value being drawn now. A PlainLights there draws from it. */
export const LiveLightsContext = createContext<LiveLights | null>(null);
