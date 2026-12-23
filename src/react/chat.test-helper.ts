// For the chat's window's tests only (named *.test-helper.ts, so a published build leaves it out): what a browser does
// for it and this DOM does not. The holder has a size, the window's root and frame stand where the variables written on
// the root put them, and a glide is an animation that goes on only when the test says so.
import { dom } from './dom.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';

export type Box = { x: number; y: number; w: number; h: number };

/** One run of `element.animate`: `at` (0 to 1) is how far it has come. */
export type Run = { at: number; frames: Record<string, string>[]; duration: number; easing: string; finish(): void };

export type ChatStand = {
  /** What the window stands in: put the window's elements into it. (Or draw one of the class "holder" and none is made.) */
  readonly holder: HTMLElement;
  /** Gives it another size, and tells whoever watches it. */
  size(w: number, h: number): void;
  /** The glide that is on, if there is one. */
  glide(): Run | undefined;
  /** Where the window's frame is seen, from the holder's top left and in its own pixels. */
  seen(): Box;
  /** How many glides there have been, and how many of them have neither come to their end nor been ended. */
  glides(): number;
  running(): number;
  /** How many watch the size of something. */
  watching(): number;
  /** Whoever watches the size of anything is told of it, as a browser does before the next frame. */
  look(): void;
  undo(): void;
};

/** Where the holder is in the page: away from its corner, so that no test can take the one for the other. */
const LEFT = 100;
const TOP = 50;

/**
 * A page with a holder of `w` by `h` in it, drawn at `scale`. The heights inside the window: a head of 40, a foot of 80,
 * and folded a line of 28 (where there is one), 6 and a field of 40, or a round button of 40.
 */
export function standIn({ w = 1200, h = 800, scale = 1, move = '360ms', drawn = false }: { w?: number; h?: number; scale?: number; move?: string; drawn?: boolean } = {}): ChatStand {
  const resize = fakeResize();
  const holder = (): HTMLElement => dom.document.querySelector<HTMLElement>('.holder')!;
  if (!drawn) {
    const made = dom.document.createElement('div');
    made.className = 'holder';
    made.style.position = 'relative';
    dom.document.body.append(made);
  }
  const number = (said: string): number => Number.parseFloat(said) || 0;
  /** The field: as many lines of 20 as its text has, and as tall as it was made, up to half of the window. */
  const fieldHeight = (el: HTMLTextAreaElement): number => {
    const least = number(el.closest<HTMLElement>('.pu-composer')!.style.getPropertyValue('--pu-composer-least'));
    return Math.max(20 * Math.min(6, el.value.split('\n').length), Math.min(least, el.closest<HTMLElement>('.pu-chat__frame')!.offsetHeight / 2));
  };
  // This DOM hands no variable down from the page's stylesheet: the two that a glide reads are answered for here.
  const tokens: Record<string, string> = { '--pu-chat-move': move, '--pu-ease-out': 'cubic-bezier(0.2, 0, 0, 1)' };
  const computed = dom.getComputedStyle;
  dom.getComputedStyle = ((el: Element, pseudo?: string) => {
    const style = computed.call(dom, el, pseudo);
    return new Proxy(style, {
      get: (on, name) => {
        if (name === 'getPropertyValue') return (asked: string) => tokens[asked] ?? on.getPropertyValue(asked);
        if (name === 'lineHeight') return '20px';
        if (name === 'height' && el.classList.contains('pu-composer__input')) return `${fieldHeight(el as HTMLTextAreaElement)}px`;
        const value = Reflect.get(on, name, on) as unknown;
        return typeof value === 'function' ? value.bind(on) : value;
      },
    });
  }) as typeof dom.getComputedStyle;
  let room = { w, h };
  const runs = new Map<Element, Run>();
  const running = new Set<object>();
  let count = 0;

  const rootBox = (root: HTMLElement): Box => {
    const { housing } = root.dataset;
    const round = root.dataset['fold'] === 'button';
    const size = (name: string, instead: number): number => number(root.style.getPropertyValue(name)) || instead;
    const width = round ? 40 : size('--pu-chat-w', housing === 'docked' ? 340 : 380);
    if (housing === 'docked') return { x: root.dataset['side'] === 'start' ? 0 : room.w - width, y: 0, w: width, h: room.h };
    const line = root.querySelector('.pu-chat__line') ? 34 : 0;
    const height = round ? 40 : housing === 'folded' ? number(root.style.height) || 40 + line : size('--pu-chat-h', 560);
    const [top, right, bottom, left] = (root.style.getPropertyValue('--pu-chat-inset') || 'auto 8px 8px auto').split(' ') as [string, string, string, string];
    return { x: left === 'auto' ? room.w - number(right) - width : number(left), y: top === 'auto' ? room.h - number(bottom) - height : number(top), w: width, h: height };
  };
  const frameBox = (frame: HTMLElement): Box => {
    const root = frame.closest<HTMLElement>('.pu-chat')!;
    const box = rootBox(root);
    const run = runs.get(frame);
    if (run) {
      const [from, to] = run.frames as [Record<string, string>, Record<string, string>];
      const between = (name: string): number => number(from[name]!) + (number(to[name]!) - number(from[name]!)) * run.at;
      return { x: box.x + between('left'), y: box.y + between('top'), w: between('width'), h: between('height') };
    }
    // Folded, the frame is only the field, at the foot of the root; under way it is the whole of it, and in a button too.
    return root.dataset.housing === 'folded' && root.dataset['fold'] !== 'button' && !root.hasAttribute('data-moving') ? { ...box, y: box.y + box.h - 40, h: 40 } : box;
  };
  const boxOf = (el: Element): Box | null => {
    const at = el.classList;
    const html = el as HTMLElement;
    if (at.contains('holder')) return { x: 0, y: 0, ...room };
    if (at.contains('pu-chat')) return rootBox(html);
    if (at.contains('pu-chat__frame')) return frameBox(html);
    const frame = html.closest<HTMLElement>('.pu-chat__frame');
    if (!frame) return null;
    const box = frameBox(frame);
    if (at.contains('pu-chat__room') && html.style.width) return { x: box.x, y: box.y + 40, w: number(html.style.width), h: number(html.style.height) };
    if (at.contains('pu-chat__body') || at.contains('pu-chat__room')) return { x: box.x, y: box.y + 40, w: box.w, h: Math.max(0, box.h - 120) };
    if (at.contains('pu-chat__head')) return { ...box, h: 40 };
    return null;
  };

  const html = dom.HTMLElement.prototype;
  const kept: [object, string, PropertyDescriptor | undefined][] = [];
  const own = (name: string, value: PropertyDescriptor): void => {
    let on: object | null = html;
    while (on && !Object.getOwnPropertyDescriptor(on, name)) on = Object.getPrototypeOf(on);
    const had = on ? Object.getOwnPropertyDescriptor(on, name) : undefined;
    kept.push([html, name, Object.getOwnPropertyDescriptor(html, name)]);
    const before = had;
    Object.defineProperty(html, name, { configurable: true, ...value, ...(value.get ? { get(this: HTMLElement) { return (value.get as (this: HTMLElement) => unknown).call(this) ?? before?.get?.call(this) ?? 0; } } : {}) });
  };
  for (const [name, side] of [['offsetWidth', 'w'], ['offsetHeight', 'h'], ['clientWidth', 'w'], ['clientHeight', 'h']] as const) {
    own(name, { get(this: HTMLElement) { return boxOf(this)?.[side]; } });
  }
  const rectBefore = html.getBoundingClientRect;
  own('getBoundingClientRect', {
    writable: true,
    value(this: HTMLElement) {
      const box = boxOf(this);
      if (!box) return rectBefore.call(this);
      const [left, top, width, height] = [LEFT + box.x * scale, TOP + box.y * scale, box.w * scale, box.h * scale];
      return { left, top, x: left, y: top, width, height, right: left + width, bottom: top + height, toJSON() {} } as DOMRect;
    },
  });
  own('animate', {
    writable: true,
    value(this: HTMLElement, frames: Record<string, string>[], options: { duration: number; easing: string }) {
      const animation = {
        onfinish: null as (() => void) | null,
        cancel: () => {
          runs.delete(this);
          running.delete(animation);
        },
      };
      running.add(animation);
      count += 1;
      runs.set(this, { at: 0, frames, ...options, finish: () => animation.onfinish?.() });
      return animation;
    },
  });
  return {
    get holder() {
      return holder();
    },
    size: (width, height) => {
      room = { w: width, h: height };
      resize.fire(holder());
    },
    glide: () => [...runs.values()][0],
    seen: () => frameBox(holder().querySelector<HTMLElement>('.pu-chat__frame')!),
    glides: () => count,
    running: () => running.size,
    watching: resize.watching,
    look: () => resize.fire(),
    undo: () => {
      for (const [on, name, had] of kept) if (had) Object.defineProperty(on, name, had); else delete (on as Record<string, unknown>)[name];
      dom.getComputedStyle = computed;
      if (!drawn) holder().remove();
      resize.undo();
    },
  };
}

/** Where a point of the holder is in the page. */
export const inPage = (x: number, y: number, scale = 1): { x: number; y: number } => ({ x: LEFT + x * scale, y: TOP + y * scale });
