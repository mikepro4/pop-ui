'use client';
// A phone's places at the foot of its screen: up to five, each an icon over its word, all as wide as one another. Where one
// is in the application, or which of an editor's sheets is open. What can be done with the thing in hand is the tool
// rail's (tool-rail.ts), and the two never share a look.
//
// A place with an address is a link (nav-place.ts); one that opens a sheet is a button that says whether it is open. The
// one that is current, or open, has a pill of fill behind its icon: never a line at its edge.
import { createElement as h, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import { Badge } from './badge.ts';
import { neverTheBrowsers } from './choice.ts';
import { useFootRow } from './foot-row.ts';
import { goesHere, useLinksKeepMenu, useRegistered, type PlaceState } from './nav-place.ts';
import { isMenuKey } from './part-menu.ts';
import { cx, drawIcon, joinRefs, renderPart, warnOnce, type IconLike, type RenderProp } from './parts.ts';
import { usePlacesMessages } from './places-messages.ts';
import { Tooltip } from './tooltip.ts';

export type TabBarItem = {
  id: string;
  /** One word: it is cut where it has no room, never on two lines. */
  label: string;
  icon: IconLike;
  /** Its address. The place is then a link and opens as every link does. */
  href?: string;
  /** The id of the sheet it opens. It is then a button that says whether that is open. */
  controls?: string;
  /** What is new in it: how many, or a dot. */
  badge?: number | 'dot';
  /** Its badge in the key colour: what is in hand has keys there. */
  tone?: 'key';
  /** true, or the reason it cannot be gone to, shown over it as it is pressed. */
  disabled?: boolean | string;
};

export type TabBarProps = {
  /** Up to five. A sixth is not drawn: it belongs in a sheet of your own behind the fifth. */
  items: readonly TabBarItem[];
  /** The place one is at, or the item in hand. */
  value: string | null;
  /** The item whose sheet is open now. */
  open?: string | null;
  /**
   * An item was pressed: go there, open its sheet, or lower it when it is the open one. A link is followed by the browser
   * (or by a router's own link, given as `render`) all the same, unless this prevents the event's default.
   */
  onSelect(id: string, event: ReactMouseEvent<HTMLElement>): void;
  /** Names the bar. Default: "Places". Not shown. */
  label?: string;
  /** Draws a link in the place of <a>: render={<Link href="" />}, or a function of its props. */
  render?: RenderProp<PlaceState>;
  className?: string;
  ref?: Ref<HTMLElement>;
};

const MOST = 5;
/** How far a finger may go and still be a press (px): past it the browser makes no click. */
const SLOP = 10;

export function TabBar(props: TabBarProps): JSX.Element {
  const { value, open = null, onSelect } = props;
  const words = usePlacesMessages();
  const root = useRef<HTMLElement | null>(null);
  try {
    if (process.env.NODE_ENV !== 'production' && props.items.length > MOST) warnOnce(`TabBar has ${props.items.length} items and draws ${MOST}: put the others in a sheet of your own behind the fifth.`);
  } catch {
    // A page with no bundler has no `process`: not developing.
  }
  const items = props.items.slice(0, MOST);

  const linksKeep = useLinksKeepMenu();
  const registered = useRegistered();
  // A link held by a finger is the system's, which shows where it goes; one with a menu in the page's registry is that's.
  const row = useFootRow(root, 'data-place', (item) => !item.matches('a[href]') && !registered(item, item));
  /** Where a finger came down on an item. Its fill shows at once: the browser's own :active may wait, to see a swipe. */
  const came = useRef({ x: 0, y: 0 });
  const touched = (event: ReactPointerEvent<HTMLElement>): void => {
    const { currentTarget: item, type, clientX: x, clientY: y } = event;
    if (event.pointerType === 'mouse') return;
    if (type === 'pointerdown') came.current = { x, y };
    const still = item.hasAttribute('data-down') && Math.hypot(x - came.current.x, y - came.current.y) < SLOP;
    item.toggleAttribute('data-down', type === 'pointerdown' || (type === 'pointermove' && still));
  };
  /** The item whose word is cut: its tooltip says it whole. */
  const [cut, setCut] = useState<string | null>(null);
  const reached = (item: TabBarItem): boolean => item.disabled !== true;
  const stop = [row.inHand, value].map((id) => items.find((item) => item.id === id)).find((item) => item && reached(item)) ?? items.find(reached);

  const drawn = items.map((item) => {
    const { id, label, href, controls, badge } = item;
    const reason = typeof item.disabled === 'string' ? item.disabled : undefined;
    const off = item.disabled === true || reason !== undefined;
    const chosen = id === value;
    const news = badge === 'dot' ? words.news : badge ? words.newCount(badge) : '';
    const look = (event: { currentTarget: HTMLElement }): void => {
      const word = event.currentTarget.querySelector('.pu-tabbar__word')!;
      setCut(word.scrollWidth > word.clientWidth ? id : null);
    };
    const own: Record<string, unknown> = {
      className: 'pu-tabbar__item',
      ...(href === undefined ? { type: 'button', disabled: item.disabled === true || undefined } : off ? { role: 'link' } : { href }),
      'aria-label': news ? `${label}, ${news}` : undefined,
      // Where one is; an item with a sheet says instead whether that is open.
      'aria-current': chosen && controls === undefined ? 'page' : undefined,
      'aria-expanded': controls === undefined ? undefined : open === id,
      'aria-controls': controls,
      'aria-disabled': (off && (href !== undefined || reason !== undefined)) || undefined,
      'aria-description': reason,
      'data-place': id,
      'data-chosen': chosen || undefined,
      'data-open': open === id || undefined,
      tabIndex: item === stop ? 0 : reached(item) ? -1 : undefined,
      onPointerEnter: look,
      onFocus: look,
      onPointerDown: touched,
      onPointerMove: touched,
      onPointerUp: touched,
      onPointerCancel: touched,
      onClick: (event: ReactMouseEvent<HTMLElement>) => {
        if (off) {
          event.preventDefault();
          if (reason !== undefined) row.name(id);
        } else if (href === undefined || goesHere(event)) onSelect(id, event);
      },
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        // Space presses a link here too: in a bar it is one of the row, whatever it is made of.
        if (event.key !== ' ' || event.metaKey || event.ctrlKey || href === undefined) return;
        event.preventDefault();
        if (!event.repeat) event.currentTarget.click();
      },
      children: [
        h(
          'span',
          { key: 'icon', className: 'pu-tabbar__icon', 'aria-hidden': true },
          drawIcon(item.icon),
          typeof badge === 'number' && badge > 0 ? h(Badge, { count: badge, hung: true, ...(item.tone ? { tone: item.tone } : {}) }) : null,
          badge === 'dot' ? h('span', { className: 'pu-tabbar__dot', 'data-tone': item.tone, 'data-pu-round': '' }) : null,
        ),
        h('span', { key: 'word', className: 'pu-tabbar__word', dir: 'auto' }, label),
      ],
    };
    return h(Tooltip, {
      key: id,
      label,
      ...(reason ? { more: reason } : {}),
      side: 'top',
      kind: 'label',
      ...(row.named === id ? { open: true } : cut === id || reason ? {} : { open: false }),
      children: href !== undefined && !off ? renderPart(props.render, 'a', own, { id, href, current: chosen }) : h(href === undefined ? 'button' : 'a', own),
    });
  });

  // Places are navigation; with an item that opens a sheet it is a bar of controls.
  const controls = items.some((item) => item.controls !== undefined);
  return h(
    controls ? 'div' : 'nav',
    {
      ref: joinRefs<HTMLElement | null>(root, props.ref),
      role: controls ? 'toolbar' : undefined,
      className: cx('pu-tabbar', props.className),
      'aria-label': props.label ?? words.places,
      ...row.handlers,
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
        if (!isMenuKey(event) || !linksKeep(event)) row.handlers.onKeyDown(event);
      },
      onContextMenu: (event: ReactMouseEvent<HTMLElement>) => {
        if (!linksKeep(event)) neverTheBrowsers(event);
      },
    },
    drawn,
  );
}
