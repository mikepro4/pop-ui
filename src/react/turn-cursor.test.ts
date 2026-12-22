// The turning arrow as a cursor: eight drawings made in the page, one time, where the stylesheet still says the system's.
import { dom } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { drawTurnCursors } from './turn-cursor.ts';

const page = dom.document as unknown as Document;
const root = page.documentElement;
const EIGHT = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
const real = { of: dom.getComputedStyle, make: dom.URL.createObjectURL };
afterEach(() => {
  dom.getComputedStyle = real.of;
  dom.URL.createObjectURL = real.make;
  root.removeAttribute('style');
});

test('each way has a drawing of its own, with the system\'s cursor behind it; one a page has set is left alone; drawn once', async () => {
  const says: Record<string, string> = Object.fromEntries(EIGHT.map((at) => [`--pu-cursor-turn-${at}`, at === 'w' ? 'url("own.cur"), alias' : ' alias']));
  dom.getComputedStyle = (() => ({ getPropertyValue: (token: string) => says[token] ?? '' })) as never;
  const made: Blob[] = [];
  dom.URL.createObjectURL = ((blob: Blob) => (made.push(blob), `blob:turn-${made.length}`)) as never;
  drawTurnCursors(page);
  assert.equal(made.length, 7);
  assert.equal(root.style.getPropertyValue('--pu-cursor-turn-n'), 'url("blob:turn-1") 12 12, alias');
  assert.equal(root.style.getPropertyValue('--pu-cursor-turn-w'), '');
  assert.equal(root.style.getPropertyValue('--pu-cursor-turn-nw'), 'url("blob:turn-7") 12 12, alias');
  const drawings = await Promise.all(made.map((blob) => blob.text()));
  assert.equal(new Set(drawings).size, 7);
  for (const [i, turn] of [0, 45, 90, 135, 180, 225, 315].entries()) assert.ok(drawings[i]!.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">') && drawings[i]!.includes(`rotate(${turn} 12 12)`), `the ${i}th`);
  drawTurnCursors(page);
  assert.equal(made.length, 7, 'one time for a page');
});
