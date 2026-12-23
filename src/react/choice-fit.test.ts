// How the pictures of a choice stand in a window of their own: every option whole with the largest pictures, one row
// where that costs little, and never narrower than asked, though the window scrolls then.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPictures, type Room } from './choice-fit.ts';

const WIDE = 16 / 9;
/** The room of a window over a page of 1440 by 900. */
const DESK: Omit<Room, 'count'> = { width: 1344, height: 768, ratio: WIDE, gap: 24, words: 40, least: 200 };
const fit = (count: number, more: Partial<Room> = {}): string => {
  const { columns, picture } = fitPictures({ ...DESK, ...more, count });
  return `${columns} of ${picture}`;
};
/** What a set takes, down and across. */
const taken = ({ width, height, ...room }: Room): { across: number; down: number; picture: number } => {
  const { columns, picture } = fitPictures({ width, height, ...room });
  const rows = Math.ceil(room.count / columns);
  return { picture, across: columns * picture + (columns - 1) * room.gap, down: rows * (picture / room.ratio + room.words) + (rows - 1) * room.gap };
};

test('five are three and two, four are two and two, and three keep to one row while that costs a third of their width at most', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map((n) => fit(n)), ['1 of 1294', '2 of 660', '3 of 432', '2 of 590', '3 of 432', '3 of 432', '3 of 355']);
  // In a window nearly square a row of three would be of small pictures over much empty room.
  assert.equal(fit(3, { width: 928, height: 636 }), '2 of 452');
  assert.equal(fit(3, { width: 604, height: 628 }), '2 of 290');
  // And in a low one a row is the largest there is.
  assert.equal(fit(3, { width: 928, height: 288 }), '3 of 293');
});

test('of two forms with pictures as large, it is the one with the fuller last row', () => {
  // Six side by side would stand as well: six and three.
  assert.equal(fit(9, { width: 2400, height: 546, words: 50 }), '5 of 375');
});

test('the taller the words, the smaller the pictures, down to what is asked of them', () => {
  assert.equal(fit(4, { words: 80 }), '2 of 519');
  assert.equal(fit(1, { width: 604, height: 200, words: 100 }), '1 of 200');
});

test('every option is whole, or its picture is no wider than it has to be for the window to scroll', () => {
  for (const ratio of [WIDE, 1, 9 / 16, 21 / 9])
    for (const width of [150, 280, 464, 604, 928, 1344, 2464])
      for (const height of [120, 288, 628, 768, 1200])
        for (let count = 1; count <= 24; count += 1) {
          const room = { ...DESK, width, height, ratio, count };
          const { across, down, picture } = taken(room);
          const says = JSON.stringify(room);
          assert.ok(across <= width, `across: ${says}`);
          assert.ok(picture >= Math.min(200, width) - 1, `least: ${says}`);
          if (down > height) {
            // No form of them stands whole with pictures that wide.
            for (let columns = 1; columns <= count; columns += 1) {
              const rows = Math.ceil(count / columns);
              const most = Math.min((width - (columns - 1) * 24) / columns, ((height - (rows - 1) * 24) / rows - 40) * ratio);
              assert.ok(most < Math.min(200, width), `it could be whole: ${says}`);
            }
          }
        }
});

test('too many for the window, they fill its width; tall ones stay so narrow that a row can be seen at once', () => {
  assert.equal(fit(30), '6 of 204');
  assert.equal(fit(12, { width: 604, height: 628 }), '2 of 290');
  assert.equal(fit(3, { ratio: 9 / 16, width: 928, height: 288 }), '3 of 200');
  assert.equal(fit(3, { width: 150, height: 90 }), '1 of 150');
});
