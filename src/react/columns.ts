// Blocks laid one under another in columns, in their order, none broken in two and each column as wide as its widest block (the
// groups of the sheet of keys). Pure.

export type Block = { readonly width: number; readonly height: number };
export type Columns = {
  /** How tall the columns are. */
  readonly tall: number;
  /** How wide each of them is at least. */
  readonly wide: number;
};

/** The columns that blocks fill at a height, by their widths; and by how little a block missed the end of one, which is the
 *  next height that changes anything. */
function columnsAt(blocks: readonly Block[], tall: number): { widths: number[]; missed: number } {
  const widths = [0];
  let missed = Infinity;
  let filled = 0;
  for (const { width, height } of blocks) {
    const over = filled + height - tall;
    if (over > 0) {
      missed = Math.min(missed, over);
      widths.push(0);
      filled = 0;
    }
    widths.push(Math.max(widths.pop()!, width));
    filled += height;
  }
  return { widths, missed };
}

/** How blocks stand in columns in `room`, `gap` apart: as short as lets all of them in, from `tall` up; in one column where not
 *  even two fit beside each other.
 *
 *  The columns fill the room: the narrow ones are widened first, and one that is wider than its share keeps its width. But none
 *  is widened past what each would have if as many as the room holds were there, so that two short lists do not stretch across
 *  a wide window. */
export function standInColumns(blocks: readonly Block[], room: number, gap: number, tall = 0): Columns {
  let height = Math.max(tall, ...blocks.map((block) => block.height));
  let at = columnsAt(blocks, height);
  while (at.widths.length > 1 && at.widths.reduce((sum, width) => sum + gap + width) > room) at = columnsAt(blocks, (height += at.missed));

  const share = (columns: number): number => (room - (columns - 1) * gap) / columns;
  const widths = at.widths.sort((a, b) => b - a);
  const holds = Math.max(1, Math.floor((room + gap) / (widths[0]! + gap)));
  let wide = 0;
  let left = room - (widths.length - 1) * gap;
  for (const [i, width] of widths.entries()) {
    wide = left / (widths.length - i);
    if (width <= wide) break;
    left -= width;
  }
  return { tall: height, wide: Math.floor(Math.min(wide, share(holds))) };
}
