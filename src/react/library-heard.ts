'use client';
// What is heard of the library browser's things (library-browser.ts). The browser makes no sound and holds none: it asks
// the application to play one thing, or to stop, and asks once for quiet as what may be heard goes out of a person's reach:
// the browser closes, another kind, group, filter or search is shown, the thing itself is gone, or one was added.
import { useRef } from 'react';
import { useBrowserLayoutEffect } from './parts.ts';

export type Heard<T> = {
  /** The one that is heard, by its id: the application's word. */
  playing: string | null;
  onPlay: ((item: T | null) => void) | undefined;
  items: readonly T[];
  /** What is shown: another one is another place. */
  scope: string;
};

/**
 * A press on a thing plays it, and stops it when it is the one heard, or asked for and not heard yet. `now` is what is heard or was asked for (null for
 * nothing), and `quiet` stops it, not what was asked for since.
 */
export function useHeard<T extends { id: string }>(heard: Heard<T>): { press(item: T): void; now(): { id: string } | null; quiet(what?: object | null): void } {
  const { playing, items, scope } = heard;
  const latest = useRef(heard);
  latest.current = heard;
  /** What is heard, or was asked for and may be heard yet, with no quiet asked for since: another for each ask. And whether it
   *  is among what is shown. */
  const on = useRef<{ id: string; here: boolean } | null>(null);
  const ask = (item: T | null): void => {
    on.current = item && { id: item.id, here: true };
    latest.current.onPlay?.(item);
  };
  const quiet = (what: object | null = on.current): void => {
    if (what && what === on.current) ask(null);
  };
  const was = useRef<{ scope: string; playing: string | null }>({ scope, playing: null });
  useBrowserLayoutEffect(() => {
    const before = was.current;
    was.current = { scope, playing };
    const told = playing !== before.playing;
    // One falls silent as another is asked for, which may take a while to be heard: that one is still to come.
    if (told && playing === null && on.current?.id === before.playing) on.current = null;
    if (told && playing !== null && on.current?.id !== playing) on.current = { id: playing, here: false };
    const sound = on.current;
    if (!sound) return;
    const here = items.some((item) => item.id === sound.id);
    const gone = sound.here && !here;
    sound.here = here;
    // The application's own word comes first: what it plays with another kind is for that kind.
    if (gone || (scope !== before.scope && !(told && sound.id === playing))) quiet();
  }, [scope, items, playing]);
  useBrowserLayoutEffect(() => () => quiet(), []);
  return { press: (item) => ask(item.id === playing || item.id === on.current?.id ? null : item), now: () => on.current, quiet };
}
