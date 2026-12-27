'use client';
// Other people's pointers, over a picture in a CanvasView or over any box of a page. The application tells where each is, in the
// units of the picture or the pixels of the box; how it hears of that is its own affair.
//
// React draws who there is; where they are a script writes, once a frame and only what has changed, so that a pointer told of
// thirty times a second draws nothing again. The view moves them with the picture, at once; between two tellings they go on
// smoothly, and with less motion asked for they stand where they were told to be last.
//
// Who is outside the view is a disc at its edge, on the way out to them.
import { createElement as h, useContext, useState, type JSX, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { pressKeys } from './button.ts';
import { CanvasContext, OverPicture, ruledOff } from './canvas-context.ts';
import { toPixels, type FramePlace, type Point, type Size } from './canvas-math.ts';
import type { Surface } from './canvas-surface.ts';
import { useTouchScope } from './density.ts';
import { lessMotion } from './ease-draw.ts';
import { watchSize } from './float.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { personColours, type Person, type PersonPlace } from './people.ts';
import { inColour, PersonDisc } from './person-disc.ts';
import { atEdges, isInside, type EdgeSide } from './presence-edges.ts';
import { usePresenceMessages } from './presence-messages.ts';
import type { PresencePlaces } from './presence-places.ts';
import { walkFrom, walkOn, type Walk } from './presence-walk.ts';
import { Tooltip } from './tooltip.ts';

export { createPresencePlaces, type PresencePlaces } from './presence-places.ts';

export type PresenceCursorsProps = {
  people: readonly Person[];
  /** Whoever looks at this page, by their id: they have a pointer already, and none is drawn. */
  you?: string;
  /** Where each is: a `createPresencePlaces()`, told as often as you hear of it, for which nothing is drawn again; or a record by
   *  id, for what seldom moves. Inside a CanvasView in the units of the frame, elsewhere in the pixels of the box it stands in. */
  places: PresencePlaces | Readonly<Record<string, PersonPlace | null | undefined>>;
  /** Their names: always (default), while they move and for two seconds after, or never. */
  names?: 'always' | 'moving' | 'never';
  /** Whoever is outside the view is a disc at its edge, on the side where they are. Default true. */
  edges?: boolean;
  /** A press on a disc at the edge: go to where they are. For a hand alone: give the keyboard the same in a `Presence`. */
  onPick?(id: string): void;
};

/** How long a name stays after a pointer has come to rest, where names are for those that move (ms). */
const NAMED_FOR = 2000;
/** A disc at the edge: from the edge to its middle, from one to the next, and how many stand along one side. A finger that can
 *  press them has 44 px for each. */
const ALONG = { inset: 19, step: 32, most: 5 };
const FOR_FINGERS = { inset: 24, step: 48, most: 5 };
/** How long the discs still hold still for a finger that has left one, unless its press is told of before that (ms). */
const LIFTED = 300;
/** The room a name keeps from the area's edges, and where it stands from the tip of the arrow (px). */
const KEEPS = 4;
const NAME = { x: 11, y: 15, foot: 40 };
const SIDES: readonly EdgeSide[] = ['top', 'right', 'bottom', 'left'];
/** Hundredths of a pixel, and never minus nothing. */
const short = (n: number): number => Math.round(n * 100) / 100 + 0;

type Told = { ids: readonly string[]; places: PresenceCursorsProps['places']; names: PresenceCursorsProps['names']; edges: boolean; along: typeof ALONG; words: { more(count: number): string } };

const isStore = (places: PresenceCursorsProps['places']): places is PresencePlaces => typeof (places as PresencePlaces).tell === 'function';

/** Where the arrows, the names and the discs of one PresenceCursors are written. */
function createCursors() {
  let host: HTMLElement | null = null;
  let told: Told | null = null;
  let stands: { place: FramePlace; area: Size } | null = null;
  /** The disc a pointer is on, by that pointer's own events: a finger leaves as it lifts, where `:hover` stays on what it tapped. */
  let under: Element | null = null;
  let lifts: ReturnType<typeof setTimeout> | undefined;
  const walks = new Map<string, Walk & { rests?: ReturnType<typeof setTimeout> | undefined }>();
  let parts = new Map<string, HTMLElement>();
  const written = new WeakMap<Element, Map<string, string>>();

  /** Writes what is not there already: a style, or with `data-` an attribute (null: none). */
  const write = (name: string, what: string, value: string | null): void => {
    const el = parts.get(name);
    if (!el) return;
    const has = written.get(el) ?? new Map<string, string | null>();
    if (has.get(what) === value) return;
    has.set(what, value);
    written.set(el, has as Map<string, string>);
    if (!what.startsWith('data-')) el.style.setProperty(what, value);
    else if (value === null) el.removeAttribute(what);
    else el.setAttribute(what, value);
  };
  const seen = (name: string, is: boolean): void => write(name, 'data-seen', is ? '' : null);

  const paint = (): void => {
    if (!host || !told || !stands) return;
    const { place, area } = stands;
    const out: ({ id: string } & Point)[] = [];
    const clear = ruledOff(host);
    const open = { width: area.width - clear, height: area.height - clear };
    for (const id of told.ids) {
      const walk = walks.get(id);
      const px = walk && toPixels(walk.at, place);
      const isSeen = px !== undefined && isInside({ x: px.x - clear, y: px.y - clear }, open);
      seen(`at ${id}`, isSeen);
      seen(`name ${id}`, isSeen);
      if (!px) continue;
      if (!isSeen) out.push({ id, x: px.x - clear, y: px.y - clear });
      const [x, y] = [short(px.x), short(px.y)];
      write(`at ${id}`, 'transform', `translate(${x}px, ${y}px)`);
      // Under the arrow, over it near the foot; and inside the area whatever stands at its edge, by its own size, which nobody measures.
      const down = y > area.height - NAME.foot ? `calc(${y}px - 100% - ${KEEPS}px)` : `${y + NAME.y}px`;
      write(`name ${id}`, 'transform', `translate(clamp(${KEEPS}px, ${short(x + NAME.x)}px, calc(${short(area.width)}px - 100% - ${KEEPS}px)), ${down})`);
    }
    // A disc that a pointer is on stays where it is, and with it all of them. (One whose person has left is on the page no more.)
    if (told.edges && !under?.isConnected) paintEdges(out, open, clear);
  };
  const paintEdges = (out: readonly ({ id: string } & Point)[], open: Size, clear: number): void => {
    const discs = atEdges(out, open, told!.along);
    const drawn = new Set<string>();
    for (const { ids, side, x, y, turn, more } of discs) {
      const name = more ? `more ${side}` : `edge ${ids[0]!}`;
      drawn.add(name);
      write(name, 'transform', `translate(${short(x + clear)}px, ${short(y + clear)}px)`);
      write(name, '--pu-person-way', `${short(turn)}deg`);
      if (more) {
        const el = parts.get(name);
        const words = told!.words.more(ids.length);
        if (el && el.textContent !== words) el.textContent = words;
      }
      seen(name, true);
    }
    for (const name of parts.keys()) if (/^(edge|more) /.test(name) && !drawn.has(name)) seen(name, false);
  };

  // -------------------------------------------------------------------------------------------------- the frames
  let asked = 0;
  let last = 0;
  const frame = (time: number): void => {
    asked = 0;
    const seconds = last ? Math.max(0, time - last) / 1000 : 1 / 60;
    last = time;
    let going = false;
    for (const [id, walk] of walks) {
      const isOn = walkOn(walk, seconds, stands?.place.scale);
      going ||= isOn;
      if (!isOn) comesToRest(id, walk);
    }
    paint();
    if (going) ask();
    else last = 0;
  };
  const ask = (): void => {
    const view = host?.ownerDocument.defaultView;
    if (view && !asked) asked = view.requestAnimationFrame(frame);
  };
  const comesToRest = (id: string, walk: { rests?: ReturnType<typeof setTimeout> | undefined }): void => {
    if (told?.names === 'moving') walk.rests ??= setTimeout(() => write(`name ${id}`, 'data-still', ''), NAMED_FOR);
  };
  const forget = (id: string): void => {
    clearTimeout(walks.get(id)?.rests);
    walks.delete(id);
  };

  /** Somebody is told to be somewhere else, or nowhere. */
  const hear = (id: string): void => {
    if (!host || !told?.ids.includes(id)) return;
    const at = isStore(told.places) ? told.places.of(id) : (told.places[id] ?? null);
    const walk = walks.get(id);
    if (!at) {
      if (!walk) return;
      forget(id);
    } else if (!walk || lessMotion(host)) {
      forget(id);
      walks.set(id, walkFrom(at));
    } else if (walk.to.x === at.x && walk.to.y === at.y) return;
    else {
      walk.to = { x: at.x, y: at.y };
      clearTimeout(walk.rests);
      walk.rests = undefined;
    }
    write(`name ${id}`, 'data-still', null);
    ask();
  };

  return {
    /** Stands on a picture, or over a box; returns the way to leave it. */
    attach(el: HTMLElement, surface: Surface | null): () => void {
      host = el;
      const leaves = (): void => {
        clearTimeout(lifts);
        [under, lifts] = [null, undefined];
        paint();
      };
      const goes = ({ type, target, relatedTarget, pointerType }: PointerEvent): void => {
        const on = (type === 'pointerover' ? target : relatedTarget) as Element | null;
        const disc = el.contains(on) ? on!.closest('[data-edge]') : null;
        if (!disc && !under) return;
        clearTimeout(lifts);
        lifts = undefined;
        if (disc) under = disc;
        else if (pointerType === 'mouse') leaves();
        // The press of a finger is told of once it has lifted, and is for what stands there then.
        else lifts = setTimeout(leaves, LIFTED);
      };
      const pressed = (): void => (lifts === undefined ? undefined : leaves());
      el.addEventListener('pointerover', goes);
      el.addEventListener('pointerout', goes);
      el.addEventListener('click', pressed);
      const off = surface
        ? surface.follow(({ place, area }) => {
            stands = { place, area };
            paint();
          })
        : watchSize([el], () => {
            stands = { place: { scale: 1, x: 0, y: 0 }, area: { width: el.offsetWidth, height: el.offsetHeight } };
            paint();
          });
      return () => {
        off();
        el.removeEventListener('pointerover', goes);
        el.removeEventListener('pointerout', goes);
        el.removeEventListener('click', pressed);
        clearTimeout(lifts);
        el.ownerDocument.defaultView?.cancelAnimationFrame(asked);
        for (const id of [...walks.keys()]) forget(id);
        [host, stands, under, lifts, asked, last] = [null, null, null, undefined, 0, 0];
      };
    },
    /** React has drawn who there is. */
    drawn(now: Told): void {
      told = now;
      if (!host) return;
      parts = new Map([...host.querySelectorAll<HTMLElement>('[data-pu-part]')].map((el) => [el.dataset.puPart!, el]));
      for (const id of [...walks.keys()]) if (!now.ids.includes(id)) forget(id);
      for (const id of now.ids) hear(id);
      paint();
    },
    hear,
  };
}

/** The arrow, its tip where the pointer is. */
const ARROW = 'M0 0 12.6 5.2 6.9 6.9 5.2 12.6Z';

export function PresenceCursors(props: PresenceCursorsProps): JSX.Element {
  const { people, you, places, names = 'always', edges = true, onPick } = props;
  const words = usePresenceMessages();
  const surface = useContext(CanvasContext)?.surface ?? null;
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [cursors] = useState(createCursors);
  const touch = useTouchScope(() => host);
  const others = people.filter(({ id }) => id !== you);
  const colours = personColours(people);

  useBrowserLayoutEffect(() => (host ? cursors.attach(host, surface) : undefined), [host, surface, cursors]);
  useBrowserLayoutEffect(() => cursors.drawn({ ids: others.map(({ id }) => id), places, names, edges, along: touch && onPick ? FOR_FINGERS : ALONG, words }));
  useBrowserLayoutEffect(() => (isStore(places) ? places.listen(cursors.hear) : undefined), [places, cursors]);

  const edge = (person: Person): ReactNode => {
    const { id, name } = person;
    const own = { className: 'pu-people__edge', 'data-edge': '', 'data-pu-part': `edge ${id}`, style: inColour(colours.get(id)) };
    const inside = [h('span', { key: 'pin', className: 'pu-people__pin' }), h(PersonDisc, { key: 'disc', person, colour: colours.get(id) })];
    // (Unheard, and no stop of ⇥: a reader and the keyboard have the same people in the row of who is here. A press takes no
    // keyboard either: the disc goes as they come into view, and what the picture hears of the keys would go with it.)
    const control = onPick ? h('button', { type: 'button', ...pressKeys, tabIndex: -1, ...own, onMouseDown: (event: ReactMouseEvent) => event.preventDefault(), onClick: () => onPick(id) }, inside) : h('span', own, inside);
    return h(Tooltip, { key: `edge ${id}`, label: name, kind: 'label', children: control });
  };
  const drawn = h(
    'div',
    { ref: setHost, className: 'pu-people', 'data-names': names, 'aria-hidden': true },
    others.map(({ id, away }) =>
      h('span', { key: `at ${id}`, className: 'pu-people__pointer', 'data-pu-part': `at ${id}`, 'data-away': away || undefined, style: inColour(colours.get(id)) }, h('svg', { viewBox: '0 0 13 13', className: 'pu-people__arrow' }, h('path', { d: ARROW }), h('path', { d: ARROW }))),
    ),
    names === 'never' ? null : others.map(({ id, name, away }) => h('span', { key: `name ${id}`, className: 'pu-people__name', 'data-pu-part': `name ${id}`, 'data-away': away || undefined, dir: 'auto', style: inColour(colours.get(id)) }, name)),
    edges ? others.map(edge) : null,
    edges ? SIDES.map((side) => h('span', { key: side, className: 'pu-people__edge', 'data-more': '', 'data-edge': '', 'data-pu-part': `more ${side}` })) : null,
  );
  return surface ? h(OverPicture, null, drawn) : drawn;
}
