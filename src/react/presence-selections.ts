'use client';
// What other people have chosen on a picture: a line round each thing in their colour, and their name at the first of them. It
// stands on the picture as a SelectionBox does, at one size at every zoom, and takes no press. Lines of several round one thing
// stand one round the other, and round your own.
import { createElement as h, useContext, useRef, useState, type JSX } from 'react';
import { CanvasContext, OverPicture, ruledOff } from './canvas-context.ts';
import { cornersOf, type Box } from './canvas-math.ts';
import type { CanvasDrawn } from './canvas-surface.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import { personColours, type Person } from './people.ts';
import { inColour } from './person-disc.ts';
import { drawnBox, lineRound } from './selection-marks.ts';
import { useLatest } from './use-pointer-drag.ts';

export type PresenceSelectionsProps = {
  people: readonly Person[];
  /** Whoever looks at this page, by their id: what they have chosen has its own box already, and nobody's line lies on that. */
  you?: string;
  /** What each has chosen: by the person's id, the ids of the things. */
  chosen: Readonly<Record<string, readonly string[] | undefined>>;
  /** Where a thing is, in the frame's units; null for one that is not there. The `boxOf` of a SelectionBox's `hit` is it. */
  boxOf(id: string): Box | null;
  /** Their names, each at the first thing they have chosen. Default true. */
  names?: boolean;
};

/** A line, the room between two of them, and what your own box takes (px). */
const LINE = 1.5;
const APART = 1;
const OWN = 1.5;
/** The room a name keeps from the area's edges (px). */
const KEEPS = 4;
const short = (n: number): number => Math.round(n * 100) / 100 + 0;

const wider = (box: Box, by: number): Box => ({ ...box, x: box.x - by, y: box.y - by, w: box.w + 2 * by, h: box.h + 2 * by });

export function PresenceSelections(props: PresenceSelectionsProps): JSX.Element {
  const { people, you, chosen, names = true } = props;
  const surface = useContext(CanvasContext)?.surface;
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const colours = personColours(people);
  const others = people.filter(({ id }) => id !== you && chosen[id]?.length);
  /** Whose names stand at a thing, by its id: at the first that each has chosen and that is there. */
  const at = new Map<string, Person[]>();
  if (names) {
    for (const person of others) {
      const first = chosen[person.id]!.find((id) => props.boxOf(id));
      if (first !== undefined) at.set(first, [...(at.get(first) ?? []), person]);
    }
  }
  const latest = useLatest({ props, others, root });

  const written = useRef(new WeakMap<Element, string>());
  const paint = (now: CanvasDrawn): void => {
    const { props: given, others: who, root: el } = latest.current;
    if (!el) return;
    const write = (part: Element, value: string, set: (value: string) => void): void => {
      if (written.current.get(part) === value) return;
      written.current.set(part, value);
      set(value);
    };
    const density = el.ownerDocument.defaultView?.devicePixelRatio || 1;
    const boxes = new Map<string, Box | null>();
    const boxAt = (id: string): Box | null => {
      if (!boxes.has(id)) {
        const box = given.boxOf(id);
        boxes.set(id, box && drawnBox(box, now, density));
      }
      return boxes.get(id)!;
    };
    const own = new Set(given.you === undefined ? [] : given.chosen[given.you]);
    /** How far out of a thing the next line round it begins. */
    const out = new Map<string, number>([...own].map((id) => [id, OWN]));
    for (const path of el.querySelectorAll<SVGPathElement>('path[data-id]')) {
      const person = who.find(({ id }) => id === path.dataset.id);
      const lines = (person ? given.chosen[person.id]! : []).flatMap((id) => {
        const box = boxAt(id);
        if (!box) return [];
        const from = out.get(id) ?? 0;
        out.set(id, from + LINE + APART);
        return lineRound(wider(box, from), LINE);
      });
      write(path, lines.join(''), (d) => path.setAttribute('d', d));
    }
    const least = ruledOff(el) + KEEPS;
    for (const name of el.querySelectorAll<HTMLElement>('[data-at]')) {
      const thing = name.dataset.at!;
      const box = boxAt(thing);
      if (!box) continue;
      const far = (out.get(thing) ?? 0) - APART;
      const corners = cornersOf(wider(box, far));
      const [left, top, right, bottom] = [Math.min(...corners.map((c) => c.x)), Math.min(...corners.map((c) => c.y)), Math.max(...corners.map((c) => c.x)), Math.max(...corners.map((c) => c.y))];
      const { width, height } = now.area;
      const isSeen = right > least - KEEPS && bottom > least - KEEPS && left < width && top < height;
      // On the thing's top line, at its start, past the square your own box has there; inside the area while any of the thing is.
      const start = own.has(thing) ? `calc(${short(left)}px + var(--pu-selection-handle) / 2 + 2px)` : `${short(left)}px`;
      const across = `clamp(${least}px, ${start}, calc(${short(width)}px - 100% - ${KEEPS}px))`;
      const down = `clamp(${least}px, calc(${short(top)}px - 100%), calc(${short(height)}px - 100% - ${KEEPS}px))`;
      write(name, isSeen ? `translate(${across}, ${down})` : '', (transform) => {
        name.hidden = !transform;
        name.style.transform = transform;
      });
    }
  };
  useBrowserLayoutEffect(() => surface?.follow(paint), [surface]);
  useBrowserLayoutEffect(() => {
    const now = surface?.drawn();
    if (now) paint(now);
  });

  return h(
    OverPicture,
    null,
    h(
      'div',
      { ref: setRoot, className: 'pu-people', 'data-chosen': '', 'aria-hidden': true },
      h('svg', { className: 'pu-people__lines' }, others.map(({ id }) => h('path', { key: id, 'data-id': id, style: inColour(colours.get(id)) }))),
      [...at].map(([thing, who]) => h('div', { key: thing, className: 'pu-people__names', 'data-at': thing }, who.map(({ id, name }) => h('span', { key: id, className: 'pu-people__name', dir: 'auto', style: inColour(colours.get(id)) }, name)))),
    ),
  );
}
