// The turning arrow, which no system has as a cursor: an arc with a head at each end, black with a white edge as a Mac's
// resize arrows are, in eight directions of one drawing. It is drawn the first time a place that turns is pointed at, and
// handed to the stylesheet through its tokens (`--pu-cursor-turn-n` … `-nw`), which say the system's nearest (`alias`)
// until then: where a page's policy lets no picture through, or no drawn cursor is shown, that one stays. A token that
// says something else is somebody's own cursor, and is left alone.
import { HANDLES } from './canvas-transform.ts';

const SIDE = 24;
/** Facing up: an arc of 8 px, a hundred degrees of it, about the middle of the drawing. */
const ARC = 'M5.9 13.4A8 8 0 0 1 18.1 13.4';
const HEADS = 'M20.3 16l-4.6-1.3 4.1-3.5zM3.7 16l4.6-1.3-4.1-3.5z';

function drawing(turn: number): string {
  const coat = (colour: string, line: number, edge: number): string =>
    `<path d="${ARC}" fill="none" stroke="${colour}" stroke-width="${line}"/><path d="${HEADS}" fill="${colour}" stroke="${colour}" stroke-width="${edge}" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}"><g transform="rotate(${turn} 12 12)">${coat('#fff', 4, 2.6)}${coat('#000', 1.5, 0.2)}</g></svg>`;
}

const drawn = new WeakSet<Document>();

/** Draws them once for a page. */
export function drawTurnCursors(page: Document): void {
  const view = page.defaultView as (Window & typeof globalThis) | null;
  if (!view || drawn.has(page)) return;
  drawn.add(page);
  const root = page.documentElement;
  const said = view.getComputedStyle(root);
  for (const [i, at] of HANDLES.entries()) {
    const token = `--pu-cursor-turn-${at}`;
    if (said.getPropertyValue(token).trim() !== 'alias') continue;
    const address = view.URL.createObjectURL(new view.Blob([drawing(i * 45)], { type: 'image/svg+xml' }));
    root.style.setProperty(token, `url("${address}") ${SIDE / 2} ${SIDE / 2}, alias`);
  }
}
