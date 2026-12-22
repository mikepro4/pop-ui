// For LibraryBrowser's tests only (named *.test-helper.ts, so a published build leaves it out): a page with the browser
// open on it, what this small DOM does not lay out of it, and the words the tests ask by.
import { dom } from './dom.test-helper.ts';
import { fire } from './render.test-helper.ts';
import { act, createElement as h, useRef, useState, type ReactNode } from 'react';
import { LibraryBrowser, type LibraryBrowserProps, type LibraryItem, type LibraryKind } from './library-browser.ts';

// What this DOM does not lay out: the grid's room, and the height of each row (a head with a line of about is taller).
export const room = { width: 1132, height: 600 };
export const heights = { head: 40, about: 57, large: 250, small: 250, dense: 150, list: 90, compact: 70, details: 900, empty: 200 };
// Nor does it hold a scroll to what there is to scroll: taken shorter, a browser scrolls the grid back by itself.
const scrolled = new WeakMap<Element, number>();
const contentOf = (el: Element): number => {
  const grid = el.querySelector<HTMLElement>('.pu-librarybrowser__grid');
  return (grid && !grid.hidden ? parseFloat(grid.style.height) || 0 : 0) + (el.querySelector('.pu-librarybrowser__details') ? heights.details : 0) + (el.querySelector('.pu-librarybrowser__empty') ? heights.empty : 0);
};
const held = (el: Element, top: number): number => {
  const at = Math.max(0, Math.min(top, contentOf(el) - room.height));
  scrolled.set(el, at);
  return at;
};
{
  const proto = dom.Element.prototype;
  const had = Object.getOwnPropertyDescriptor(proto, 'scrollTop')!;
  const isGrid = (el: Element) => el.classList.contains('pu-librarybrowser__scroll');
  Object.defineProperty(proto, 'scrollTop', {
    configurable: true,
    get(this: Element) {
      return isGrid(this) ? held(this, scrolled.get(this) ?? 0) : had.get!.call(this);
    },
    set(this: Element, top: number) {
      if (isGrid(this)) held(this, top);
      else had.set!.call(this, top);
    },
  });
  const tall = Object.getOwnPropertyDescriptor(proto, 'scrollHeight')!;
  Object.defineProperty(proto, 'scrollHeight', {
    configurable: true,
    get(this: Element) {
      return isGrid(this) ? Math.max(room.height, contentOf(this)) : tall.get!.call(this);
    },
  });
}
for (const [name, read] of [
  ['clientWidth', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.width : undefined)],
  ['clientHeight', (el: HTMLElement) => (el.classList.contains('pu-librarybrowser__scroll') ? room.height : undefined)],
  ['offsetHeight', (el: HTMLElement) => (el.dataset?.row === 'head' ? (el.querySelector('.pu-librarybrowser__groupabout') ? heights.about : heights.head) : el.dataset?.row === 'items' ? heights[(el.dataset.shape ?? 'large') as 'large'] : undefined)],
] as const) {
  let owner: object | null = dom.HTMLElement.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
  const had = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  Object.defineProperty(dom.HTMLElement.prototype, name, {
    configurable: true,
    get(this: HTMLElement) {
      return read(this) ?? (had?.get ? had.get.call(this) : 0);
    },
  });
}

export const item = (i: number, group?: string, kind = 'boxes'): LibraryItem => ({ id: `${kind}-${i}`, kind, name: `Item ${i}`, about: `Box ${i}`, ...(group ? { group } : {}) });
export const BOXES = Array.from({ length: 200 }, (_, i) => item(i + 1, i < 100 ? 'soft' : 'hard'));
export const RINGS = Array.from({ length: 40 }, (_, i) => item(i + 1, undefined, 'rings'));
export const KINDS: LibraryKind[] = [
  { id: 'boxes', label: 'Boxes', groups: [{ id: 'all', label: 'All', count: 200 }, { id: 'soft', label: 'Soft', count: 100 }, { id: 'hard', label: 'Hard', count: 100 }] },
  { id: 'rings', label: 'Rings' },
];
export type Props = Partial<LibraryBrowserProps<LibraryItem>>;
export type Got = { added: [string, boolean][]; groups: string[]; kinds: string[]; opens: boolean[]; pressed: number };
export const got = (): Got => ({ added: [], groups: [], kinds: [], opens: [], pressed: 0 });

export function Page(props: { got: Got; more?: Props; touch?: boolean; startOpen?: boolean; startGroup?: string; startKind?: string; answer?: (item: LibraryItem) => unknown; stays?: boolean }): ReactNode {
  const g = props.got;
  const [open, setOpen] = useState(props.startOpen ?? true);
  const [kind, setKind] = useState(props.startKind ?? 'boxes');
  const [group, setGroup] = useState(props.startGroup ?? 'all');
  const opener = useRef<HTMLButtonElement | null>(null);
  const items = kind === 'rings' ? RINGS : group === 'all' ? BOXES : BOXES.filter((x) => x.group === group);
  return h(
    'div',
    props.touch ? { 'data-density': 'touch' } : null,
    h('button', { id: 'opener', ref: opener, type: 'button', onClick: () => { g.pressed += 1; setOpen(true); } }, 'Add'),
    h(LibraryBrowser<LibraryItem>, {
      open,
      onOpenChange: (next) => { g.opens.push(next); setOpen(next); },
      kinds: KINDS,
      kind,
      onKind: (k) => { g.kinds.push(k); setKind(k); setGroup('all'); },
      group,
      onGroup: (x) => { g.groups.push(x); setGroup(x); },
      items,
      renderPicture: () => h('i'),
      onAdd: (it, keep) => {
        g.added.push([it.id, keep]);
        if (!keep && !props.stays) setOpen(false);
        return props.answer?.(it) as void;
      },
      ...(props.more?.form === 'popover' ? { anchor: opener } : {}),
      ...props.more,
    }),
  );
}

export const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector);
export const all = (selector: string) => [...dom.document.querySelectorAll<HTMLElement>(selector)];
export const tile = (id: string) => q(`[data-item="${id}"]`)!;
export const field = () => q<HTMLInputElement>('.pu-librarybrowser__field')!;
export const scroller = () => q('.pu-librarybrowser__scroll')!;
export const chips = () => all('.pu-librarybrowser__bar [role="radio"].pu-chips__chip');
export const chosen = () => chips().find((c) => c.getAttribute('aria-checked') === 'true')?.querySelector('.pu-chips__word')?.textContent;
export const active = () => dom.document.activeElement;
export const said = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
export const quiet = () => dom.document.querySelector('[data-pop-ui-announcer]')?.replaceChildren();
export const key = (target: Element, name: string, more: KeyboardEventInit & { keyCode?: number } = {}) => {
  const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, ...more });
  if (more.keyCode) Object.defineProperty(event, 'keyCode', { value: more.keyCode });
  fire(target, event);
  return event;
};
/** What a person's typing leaves in a field. */
export const type = (input: HTMLInputElement, value: string): void => act(() => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value);
  input.dispatchEvent(new dom.Event('input', { bubbles: true }));
});
/** A ResizeObserver of the test's own: `changed` tells every size watched. */
export function watchedSizes(): { changed(): void; stop(): void } {
  const made = new Set<() => void>();
  const view = dom as unknown as { ResizeObserver?: unknown };
  const had = view.ResizeObserver;
  view.ResizeObserver = class {
    told: () => void;
    constructor(told: () => void) {
      this.told = told;
    }
    observe() {
      made.add(this.told);
    }
    disconnect() {
      made.delete(this.told);
    }
  };
  return { changed: () => act(() => [...made].forEach((told) => told())), stop: () => void (view.ResizeObserver = had) };
}
export const scrollTo = (top: number) =>
  act(() => {
    scroller().scrollTop = top;
    scroller().dispatchEvent(new dom.Event('scroll'));
  });
export const inView = (id: string): boolean => {
  const row = tile(id)?.closest<HTMLElement>('.pu-librarybrowser__row');
  const top = parseFloat(row?.style.top ?? 'NaN');
  return top >= scroller().scrollTop && top + row!.offsetHeight <= scroller().scrollTop + room.height;
};
