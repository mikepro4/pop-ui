'use client';
// The faces a list of fonts draws its names in. POP UI ships no font and fetches none: the application's `loadFace` is
// asked for a family once its name has stood near the view for a moment, and let go (`cancel`) when the name leaves
// before the face has come. A face that came is kept for the page, so a name seen again is drawn in it at once; one that
// could not be had is asked for again the next time its name is drawn. Two names of one family ask once.
import { createElement as h, useEffect, useReducer, useRef, type JSX } from 'react';

/** A face asked for: resolves to a CSS family name, or null where it cannot be had; `cancel` when nobody waits for it. */
export type FaceLoad = { done: Promise<string | null>; cancel(): void };

/** How long a name stands near the view before its face is asked for (ms), unless `--pu-fontpicker-settle` says otherwise. */
export const SETTLE_MS = 90;

/** By family: the CSS name of a face that came. For the page's life. */
const came = new Map<string, string>();
type Asked = { load: FaceLoad; heard: Set<() => void> };
const asked = new Map<string, Asked>();

/** Asks for a face, or joins one already asked for; `heard` once it came. Returns the way to stop waiting. */
export function askFace(family: string, loadFace: (family: string) => FaceLoad, heard: () => void): () => void {
  let one = asked.get(family);
  if (!one) {
    const made: Asked = { load: loadFace(family), heard: new Set() };
    one = made;
    asked.set(family, made);
    const over = (name: string | null): void => {
      if (asked.get(family) === made) asked.delete(family);
      if (!name) return;
      came.set(family, name);
      for (const tell of [...made.heard]) tell();
    };
    // A face that failed is a face that could not be had: the name stays in the interface's.
    made.load.done.then(over, () => over(null));
  }
  const waited = one;
  waited.heard.add(heard);
  return () => {
    waited.heard.delete(heard);
    if (waited.heard.size || asked.get(family) !== waited) return;
    asked.delete(family);
    waited.load.cancel();
  };
}

/** A CSS family name as a value: quoted, whatever is in it. */
const quoted = (name: string): string => `"${name.replace(/["\\\n]/g, '\\$&')}"`;

/** A family's name, in its own face once it has come. Never blank: until then it is in the interface's face. */
export function FaceName(props: { family: string; name: string; near: boolean; loadFace: ((family: string) => FaceLoad) | undefined; settle?: number; className: string; id?: string }): JSX.Element {
  const { family, name, near, loadFace, settle = SETTLE_MS } = props;
  const [, drawAgain] = useReducer((n: number) => n + 1, 0);
  const face = came.get(family);
  const load = useRef(loadFace);
  load.current = loadFace;
  const wants = near && face === undefined && loadFace !== undefined;
  useEffect(() => {
    if (!wants) return;
    let stop = (): void => {};
    const timer = setTimeout(() => {
      if (load.current) stop = askFace(family, load.current, drawAgain);
    }, settle);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [family, wants, settle]);
  // By its own direction: a Latin name in a right-to-left page is cut at its end, and begins with its number if it does.
  return h('span', { id: props.id, className: props.className, dir: 'auto', 'data-face': face === undefined ? undefined : '', style: face === undefined ? undefined : { fontFamily: `${quoted(face)}, var(--pu-font-sans)` } }, name);
}
