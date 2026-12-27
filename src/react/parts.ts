'use client';
// What the parts of the shell, the overlays and the buttons share: the render prop, the sides of a floating thing,
// an icon given as a component or an element, refs joined, and handlers chained when a part adds its own to an
// element it is handed.
import {
  cloneElement,
  createElement,
  isValidElement,
  useEffect,
  useLayoutEffect,
  type ComponentType,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback,
  type RefObject,
} from 'react';

/** Replaces the element a part draws (render={<a href="…" />}), or draws it from props and state. No asChild. */
export type RenderProp<S> =
  | ReactElement
  | ((props: HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> }, state: S) => ReactElement);

/** A side of the thing a floating part is placed beside. */
export type Side = 'top' | 'right' | 'bottom' | 'left';
/** Where along that side it lines up. */
export type Align = 'start' | 'center' | 'end';
/**
 * What a floating thing is placed beside: an element, or a point in the window (a right click). A point may name the
 * element it was taken on (`from`), whose theme, density, direction and language the floating thing then takes, and
 * without which a menu closes, once that is scrolled away; not named, it is the element at the point.
 */
export type Anchor = RefObject<HTMLElement | null> | { x: number; y: number; from?: Element | null };

/** An icon: a component (drawn with aria-hidden) or an element drawn as it is. */
export type IconLike = ReactElement | ComponentType<Record<never, never>>;

/** Draws an icon given either way; decoration only, so it is hidden from assistive technology. */
export function drawIcon(icon: IconLike | undefined): ReactNode {
  if (icon === undefined || icon === null) return null;
  if (isValidElement(icon)) return icon;
  return createElement(icon as ComponentType<{ 'aria-hidden'?: boolean }>, { 'aria-hidden': true });
}

/**
 * A heading to whoever hears the page, on a plain element. What a page says of its own `h2` outside any layer is stronger than
 * the whole layer the parts are drawn in, and would make a panel's title as large as an article's.
 */
export const headingOf = (level: number) => ({ role: 'heading', 'aria-level': level }) as const;

/** Class names joined, empty ones left out. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(' ');
}

/**
 * Sets one value on every ref given (callback or object); undefined and null are skipped. What it gives back lets go of
 * them all, each as React would: by the cleanup a callback gave back, and with null where there is none.
 */
export function setRefs<T>(value: T, ...refs: (Ref<T> | undefined)[]): () => void {
  const undo = refs.map((ref) => {
    if (!ref) return undefined;
    const own = typeof ref === 'function' ? ref(value) : void (ref.current = value);
    return typeof own === 'function' ? own : () => void (typeof ref === 'function' ? ref(null) : (ref.current = null));
  });
  return () => undo.forEach((off) => off?.());
}

const joined = new WeakMap<object, { refs: readonly unknown[]; ref: RefCallback<never> }>();
/**
 * A callback ref that writes to all the refs given. It is the same one from draw to draw for as long as they are the same:
 * React lets go of a ref that is new and takes it again, so what a page does in its own would be done at every draw.
 *
 * The refs joined before are read by no function made in here: what any of them reads, all of them keep, the ref given
 * back too, and each would hold the one before it and with it every draw there was. A function of its own for that ref does
 * not mend it, since a minifier puts it back in here; so they are compared in a loop.
 */
export function joinRefs<T>(...given: (Ref<T> | undefined)[]): RefCallback<T> {
  const refs = given.filter((ref) => !!ref);
  const had = refs[0] && joined.get(refs[0]);
  let same = had?.refs.length === refs.length;
  for (let i = 0; same && i < refs.length; i += 1) same = had!.refs[i] === refs[i];
  if (had && same) return had.ref as RefCallback<T>;
  const ref: RefCallback<T> = (value) => setRefs(value, ...refs);
  if (refs[0]) joined.set(refs[0], { refs, ref });
  return ref;
}

/**
 * Handlers that hear only what happens inside their element in the page. React passes an event from a part drawn
 * elsewhere (a sheet, a menu, a popover at the end of the body) up through the tree that holds it, so a press in a
 * dial's sheet would otherwise reach the panel the dial's row stands in.
 */
export function ownEvents<H extends Record<string, ((event: never) => void) | undefined>>(handlers: H): H {
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(handlers)) {
    out[name] = fn
      ? (event: { currentTarget: EventTarget | null; target: EventTarget | null }) => {
          const at = event.currentTarget as Node | null;
          if (at && typeof at.contains === 'function' && !at.contains(event.target as Node | null)) return;
          (fn as (e: unknown) => void)(event);
        }
      : fn;
  }
  return out as H;
}

/**
 * Ends an event at the part it is for, where the browser does the rest: ↵ on a button, a letter typed, a copy, its own menu over a
 * link. (What a part does itself it prevents, which tells the page as much.) React hears events at its root. Where that is the
 * document, the page listens there beside it, and a stop of React's alone keeps nothing from it.
 */
export function goesNoFurther(event: { stopPropagation(): void; nativeEvent: Event }): void {
  event.stopPropagation();
  event.nativeEvent.stopImmediatePropagation();
}

/** The layout effect in a browser and nothing on a server (where it would warn). */
export const useBrowserLayoutEffect: typeof useLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * True while developing: warnings are given only then. The mode is read as `process.env.NODE_ENV`, written out whole,
 * which is what a bundler (esbuild, Vite, Next.js) puts the mode in place of; a page with no bundler has no `process`,
 * the read throws, and that is not developing. `typeof process` is never asked: a bundler replaces the read, not the
 * global, so in a browser bundle `process` is undefined and asking for it silenced every warning.
 *
 * A warning with a sentence of its own writes the same read at its call
 * (`try { if (process.env.NODE_ENV !== 'production') warnOnce('…'); } catch {}`), so a production bundle, where the
 * condition is false before it is minified, leaves the sentence out.
 */
export function developing(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

const warned = new Set<string>();
/** Warns once per message, while developing. */
export function warnOnce(message: string): void {
  if (!developing() || warned.has(message)) return;
  warned.add(message);
  console.warn(`POP UI: ${message}`);
}

/**
 * The props of an element a part is handed (a trigger, a link drawn as a button) joined with the part's own: the
 * element's handler runs first, and the part's does not run if it called preventDefault; class names are joined;
 * refs are joined; the part's other props win, but for those the element sets that the part leaves undefined.
 */
export function joinProps(own: Record<string, unknown>, theirs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...theirs };
  for (const [name, value] of Object.entries(own)) {
    if (value === undefined) continue;
    const their = theirs[name];
    if (/^on[A-Z]/.test(name) && typeof value === 'function' && typeof their === 'function') {
      out[name] = (event: { defaultPrevented?: boolean }) => {
        (their as (e: unknown) => void)(event);
        if (!event?.defaultPrevented) (value as (e: unknown) => void)(event);
      };
    } else if (name === 'className' && typeof their === 'string' && their) {
      out[name] = cx(value as string, their);
    } else if (name === 'style' && their && typeof their === 'object') {
      out[name] = { ...(value as object), ...(their as object) };
    } else if (name === 'ref' && their) {
      out[name] = joinRefs(value as Ref<unknown>, their as Ref<unknown>);
    } else {
      out[name] = value;
    }
  }
  return out;
}

/** Draws `tag` with `props`, or what `render` asks for in its place. */
export function renderPart<S>(render: RenderProp<S> | undefined, tag: string, props: Record<string, unknown>, state: S): ReactElement {
  if (!render) return createElement(tag, props);
  if (typeof render === 'function') return render(props as HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> }, state);
  return cloneElement(render, joinProps(props, (render.props ?? {}) as Record<string, unknown>));
}

/** The element an anchor names, or null for a point. */
export function anchorElement(anchor: Anchor | undefined): HTMLElement | null {
  if (!anchor || !('current' in anchor)) return null;
  return anchor.current;
}
