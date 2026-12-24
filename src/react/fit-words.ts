'use client';
// Words drawn at their own size where there is room, and scaled down as a whole where there is not: never cut, never larger.

/** Draws what stands first in each room as large as it is, or as much smaller as the room asks. All are read before any is
 *  written. A room is marked `data-fitted` once it has been laid out. */
export function fitWords(rooms: readonly HTMLElement[]): void {
  const scales = rooms.map((room) => {
    const words = room.firstElementChild as HTMLElement;
    return Math.min(1, room.clientWidth / (words.offsetWidth || 1), room.clientHeight / (words.offsetHeight || 1));
  });
  rooms.forEach((room, i) => {
    const words = room.firstElementChild as HTMLElement;
    // (Not laid out yet, or not at all: it is measured as it is.)
    if (room.clientWidth) words.style.scale = scales[i]! < 1 ? String(Math.floor(scales[i]! * 1000) / 1000) : '';
    room.toggleAttribute('data-fitted', room.clientWidth > 0);
  });
}
