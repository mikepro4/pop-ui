// How the pictures of a choice stand where a window is all theirs: how many side by side, and how wide.
//
// As wide as they can be with every option whole, its words with it. But options are there to be compared, which the eye
// does along a line: one row of them stands as long as that costs a third of their width at the most. So three are a row
// on any laptop, four are two and two, and five are three and two.
import { watchSize } from './float.ts';

export type Room = {
  /** What there is for all of them, across and down (px). */
  width: number;
  height: number;
  count: number;
  /** Of a picture: its width over its height. */
  ratio: number;
  /** From one picture to the next beside it, and from the words of one to the picture below them. */
  gap: number;
  /** From the foot of a picture to the end of its words, as many lines as those take. */
  words: number;
  /** Narrower than this no picture is, as long as the room is as wide. */
  least: number;
};

export type Fit = { columns: number; picture: number };

/** What one row may cost. */
const ROW = 2 / 3;

export function fitPictures({ width, height, count, ratio, gap, words, least }: Room): Fit {
  const across = (columns: number): number => (width - (columns - 1) * gap) / columns;
  const down = (rows: number): number => ((height - (rows - 1) * gap) / rows - words) * ratio;
  const whole = (columns: number): number => Math.min(across(columns), down(Math.ceil(count / columns)));

  // Of two forms with pictures of one size, the one with fewer side by side: its last row is the fuller.
  let columns = 1;
  for (let more = 2; more <= count; more += 1) if (whole(more) > whole(columns)) columns = more;
  if (whole(count) >= Math.max(least, whole(columns) * ROW)) columns = count;
  const narrow = Math.min(least, width);
  if (whole(columns) >= narrow) return { columns, picture: Math.floor(whole(columns)) };

  // There are too many of them. They fill the width, and the window scrolls; one row at a time is whole where it can be.
  columns = Math.max(1, Math.min(count, Math.floor((width + gap) / (least + gap))));
  return { columns, picture: Math.floor(Math.min(across(columns), Math.max(narrow, down(1)))) };
}

/** Between two pictures (--pu-choice-full-gap), a picture's least width (--pu-choice-least), and its shape where nobody
 *  gives one. */
const GAP = 24;
const LEAST = 200;
const RATIO = 16 / 9;
/** An option's own room on every side of it, and what is between its picture and its words (rest-options.css). */
const ROUND = 2;
const UNDER = 6;

/**
 * Keeps the options of a window as fitPictures has them, as the window, their words or the letters change. It writes for
 * the stylesheet how many stand side by side, how wide a picture is, and how far from the room's start the first one
 * begins: what is said over them begins there too.
 */
export function keepFit(win: HTMLElement, count: number, ratio = RATIO): () => void {
  const room = win.querySelector<HTMLElement>('.pu-choice__room')!;
  const list = room.querySelector<HTMLElement>('.pu-restoptions__list')!;
  const view = win.ownerDocument.defaultView!;
  let of = '';
  let words = 0;
  let height = 0;
  let written = '';

  const fit = (): void => {
    // Other pictures give the words more lines, or the sentence over them, and those ask for other pictures. So that it
    // comes to rest, the most lines and the least room there have been in a window of this size are what counts.
    const size = `${win.clientWidth} ${win.clientHeight}`;
    if (of !== size) [words, height] = [0, Infinity];
    for (let pass = 0; pass < 9; pass += 1) {
      const style = view.getComputedStyle(room);
      const px = (name: string, otherwise = 0): number => parseFloat(style.getPropertyValue(name)) || otherwise;
      const width = room.clientWidth - px('padding-left') - px('padding-right');
      height = Math.min(height, room.clientHeight - px('padding-top') - px('padding-bottom') - 2 * ROUND);
      words = Math.max(words, ...Array.from(list.querySelectorAll<HTMLElement>('.pu-restoptions__text'), (text) => text.offsetHeight));
      if (width <= 0 || height <= 0) return;
      const gap = px('--pu-choice-full-gap', GAP);
      // (One more than the words say they take: a browser rounds that to a whole pixel.)
      const { columns, picture } = fitPictures({ width, height, count, ratio, gap, words: UNDER + words + 1, least: px('--pu-choice-least', LEAST) });
      const from = Math.max(0, Math.floor((width - columns * picture - (columns - 1) * gap) / 2));
      const next = `${columns} ${picture} ${from}`;
      if (next === written) return;
      written = next;
      win.style.setProperty('--pu-choice-columns', String(columns));
      win.style.setProperty('--pu-choice-picture', `${picture}px`);
      win.style.setProperty('--pu-choice-from', `${from}px`);
      // (What was measured before that was as a window of another size had it.)
      if (of !== size) [of, words, height] = [size, 0, Infinity];
    }
  };

  fit();
  return watchSize([room, list], fit);
}
