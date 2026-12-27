// Where a selection is drawn: the box with its handles, a line round each of several, the read-out under it. From the
// frame's units and the look the picture has now to a few styles, written once a frame and only where they changed;
// nothing is measured. Upright, every edge is on a whole pixel of the screen, so the lines are sharp at any zoom.
import { isSmall, knobOf, standsAt, type GripSizes } from './canvas-grips.ts';
import type { Boxes } from './canvas-held.ts';
import { boxToPixels, cornersOf, middleOf, onPixel, type Box } from './canvas-math.ts';
import type { CanvasDrawn } from './canvas-surface.ts';

export type MarkParts = {
  /** The box: what stands on it is placed in it by the stylesheet. */
  box: HTMLElement | null;
  /** Lines round things: of each of several, in the box's own pixels; and of the locked ones among them, in the area's, with
   *  the ground that stands round those. */
  each?: SVGPathElement | null;
  still?: SVGPathElement | null;
  ground?: SVGPathElement | null;
  readout?: HTMLElement | null;
};

export type MarkDrawing = {
  /** In the frame's units; null for nothing at all. */
  box: Box | null;
  sizes: GripSizes;
  /** The things that go with the box, as they stand in `of`. */
  each?: { ids: readonly string[]; boxes: Boxes; of: Box } | null;
  still?: readonly Box[];
  /** The read-out's words; none for no read-out now. */
  words: string;
  /** The knob stands on the box. */
  knob: boolean;
};

/** The room a read-out keeps from the area's edges (px). */
const EDGE = 4;
/** Hundredths of a pixel, and never minus nothing. */
const short = (n: number): number => Math.round(n * 100) / 100 + 0;

/** A line round a box as it is drawn, half as far out of it as it is wide: it lies wholly outside. */
export function lineRound(box: Box, wide = 1): string {
  const corners = cornersOf({ ...box, x: box.x - wide / 2, y: box.y - wide / 2, w: box.w + wide, h: box.h + wide });
  return `M${corners.map(({ x, y }) => `${short(x)} ${short(y)}`).join('L')}Z`;
}

/** A box as it is drawn in the area, its edges on whole pixels of the screen. A turned one has none to be on: half of its
 *  line lies over the thing's own edge, or the picture would shine through between two edges that are both soft. */
export function drawnBox(box: Box, { place: look, area }: CanvasDrawn, density: number): Box {
  const px = boxToPixels(box, look);
  if (px.turn) {
    const [across, down] = [Math.min(0.5, px.w / 2), Math.min(0.5, px.h / 2)];
    return { ...px, x: px.x + across, y: px.y + down, w: px.w - 2 * across, h: px.h - 2 * down };
  }
  const [from, to] = [onPixel(px, area, density), onPixel({ x: px.x + px.w, y: px.y + px.h }, area, density)];
  return { ...px, ...from, w: to.x - from.x, h: to.y - from.y };
}

/** The lowest place of what stands on a box in the area: its own edge, the squares round a small one, a knob that hangs
 *  under one turned over. With its left, its right and its top. */
export function reachOf(px: Box, sizes: GripSizes, knob: boolean): { left: number; top: number; right: number; bottom: number } {
  const [middle, stands] = [middleOf(px), standsAt(px, sizes)];
  const corners = cornersOf({ ...px, x: middle.x - stands.x, y: middle.y - stands.y, w: 2 * stands.x, h: 2 * stands.y });
  const [across, down] = [corners.map((at) => at.x), corners.map((at) => at.y)];
  return { left: Math.min(...across), top: Math.min(...down), right: Math.max(...across), bottom: Math.max(...down, knob ? knobOf(px, sizes).y + sizes.mark / 2 : -Infinity) };
}

/** Writes what is drawn to the parts, and nothing that is there already. */
export function createMarks(parts: () => MarkParts): (now: CanvasDrawn, drawing: MarkDrawing) => void {
  const written = new Map<string, { part: Element; value: string }>();
  const write = <E extends Element>(part: E | null | undefined, name: string, value: string, set: (part: E, value: string) => void): void => {
    const before = written.get(name);
    if (!part || (before?.part === part && before.value === value)) return;
    written.set(name, { part, value });
    set(part, value);
  };
  const line = (path: SVGPathElement, d: string): void => path.setAttribute('d', d);
  /** The lines of several as they were last worked out: a move and a turn take them along and change none. */
  let lines: { boxes: Boxes; of: Box; scale: number; d: string } | null = null;

  return (now, { box, sizes, each, still = [], words, knob }) => {
    const { box: el, each: eachPath, still: stillPath, ground, readout } = parts();
    const density = el?.ownerDocument.defaultView?.devicePixelRatio || 1;
    const px = box && drawnBox(box, now, density);
    if (box && px) {
      write(el, 'place', `translate(${short(px.x)}px, ${short(px.y)}px)${px.turn ? ` rotate(${short(px.turn)}deg)` : ''}`, (part, value) => (part.style.transform = value));
      write(el, 'width', `${short(px.w)}px`, (part, value) => (part.style.width = value));
      write(el, 'height', `${short(px.h)}px`, (part, value) => (part.style.height = value));
      // By its true size, as a press asks: not by the whole pixels it is drawn on.
      write(el, 'small', isSmall(boxToPixels(box, now.place), sizes) ? 'small' : '', (part, value) => part.toggleAttribute('data-small', value !== ''));
    }
    if (each && !(lines && lines.boxes === each.boxes && lines.of === each.of && lines.scale === now.place.scale)) {
      const corner = drawnBox({ ...each.of, turn: 0 }, now, density);
      const d = each.ids.map((id) => drawnBox(each.boxes[id]!, now, density)).map((one) => lineRound({ ...one, x: one.x - corner.x, y: one.y - corner.y }));
      lines = { ...each, scale: now.place.scale, d: d.join('') };
    }
    write(eachPath, 'each', (each && lines?.d) || '', line);
    const locked = still.map((one) => drawnBox(one, now, density));
    write(stillPath, 'still', locked.map((one) => lineRound(one)).join(''), line);
    write(ground, 'ground', locked.map((one) => lineRound(one, 2)).join(''), line);

    const reach = px && reachOf(px, sizes, knob);
    const isSeen = words !== '' && reach !== null && reach.right > 0 && reach.left < now.area.width && reach.bottom > 0 && reach.top < now.area.height;
    write(readout, 'seen', isSeen ? 'seen' : '', (part, value) => (part.hidden = value === ''));
    if (!isSeen) return;
    write(readout, 'words', words, (part, value) => (part.textContent = value));
    // In the middle under it, and inside the area whatever stands at its edge: by its own size, which nobody measures.
    const across = `clamp(${EDGE}px, calc(${short(middleOf(px!).x)}px - 50%), calc(${short(now.area.width)}px - 100% - ${EDGE}px))`;
    const down = `min(calc(${short(reach.bottom)}px + var(--pu-selection-readout-gap)), calc(${short(now.area.height)}px - 100% - ${EDGE}px))`;
    write(readout, 'under', `translate(${across}, ${down})`, (part, value) => (part.style.transform = value));
  };
}
