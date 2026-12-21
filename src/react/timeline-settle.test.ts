// A key's time committed from its popover, by the file's own clock: the key stays drawn where it went until rows that
// carry the commit are drawn, however late a store applies it (within 400 ms), goes back once at 400 ms when the
// consumer never applies it, and at once when the rows move it some other way (an undo) or another gesture begins.
import { dom, key, pointer } from './dom.test-helper.ts';
import { FRAME_MS, frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { applyMoves } from '../time/moves.ts';
import type { KeyMove } from '../time/types.ts';
import { Timeline, type TimelineRow } from './timeline.ts';
import type { Commit } from './types.ts';

useTestClock();
afterEach(cleanup);

const LENGTH = 4;
const FPS = 24;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;
const ROWS: TimelineRow[] = [{ kind: 'track', id: 'opacity', name: 'Opacity', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'out' }, { id: 'c', t: 2, v: 50, ease: 'hold' }] }];

/** A consumer that applies commits only, when the test says. */
function page() {
  const out = { commits: [] as Commit<readonly KeyMove[]>[], rows: ROWS as readonly TimelineRow[], setRows: (_r: readonly TimelineRow[]) => undefined as void };
  function Page() {
    const [rows, setRows] = useState<readonly TimelineRow[]>(ROWS);
    const [selected, setSelected] = useState<string[]>([]);
    Object.assign(out, { rows, setRows });
    return h(Timeline, { length: LENGTH, fps: FPS, time: 0, onTime() {}, rows, selected, onSelect: setSelected, onKeysCommit: (c) => void out.commits.push(c) });
  }
  const m = mount(h(Page));
  return { m, out, apply: () => out.setRows(applyMoves(out.rows, out.commits.at(-1)!.value)) };
}

const keyOf = (m: ReturnType<typeof mount>, id: string): HTMLElement => m.all<HTMLElement>('[data-pu-key]').find((el) => el.getAttribute('data-pu-key') === id)!;
/** Where a key is drawn, in seconds: its place in the rows and the translate on top. */
const drawnAt = (m: ReturnType<typeof mount>, id: string): number => {
  const el = keyOf(m, id);
  return Math.round((Number(el.getAttribute('data-t')) + parseFloat(el.style.getPropertyValue('translate') || '0') / PPS) * 1e4) / 1e4;
};

/** b's time stepped up two frames in its popover and committed by ↵. */
async function commitTime(m: ReturnType<typeof mount>): Promise<void> {
  await act(async () => pointer(keyOf(m, 'b'), 'pointerdown', xAt(1)));
  await act(async () => pointer(dom, 'pointerup', xAt(1)));
  await act(async () => key(keyOf(m, 'b'), 'keydown', 'Enter'));
  const time = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!;
  await act(async () => time.focus());
  await act(async () => key(time, 'keydown', 'ArrowUp'));
  await act(async () => key(time, 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(time, 'keydown', 'Enter'));
}

const TO = Math.round((1 + 2 / FPS) * 1e4) / 1e4;

test('applied 300 ms late: drawn where it went on every frame until then, and never seen going back', async () => {
  const { m, out, apply } = page();
  await commitTime(m);
  assert.equal(out.commits.length, 1);
  const seen: number[] = [];
  for (let ms = 0; ms < 300; ms += FRAME_MS) {
    await frame();
    seen.push(drawnAt(m, 'b'));
  }
  await act(async () => apply());
  seen.push(drawnAt(m, 'b'));
  for (let i = 0; i < 40; i += 1) {
    await frame();
    seen.push(drawnAt(m, 'b'));
  }
  assert.ok(seen.every((t) => t === TO), `every frame at ${TO}: ${[...new Set(seen)].join(', ')}`);
  assert.equal(keyOf(m, 'b').style.getPropertyValue('translate'), '', 'the rows carry it');
});

test('never applied: drawn where it went until 400 ms, then back where the rows put it, once', async () => {
  const { m, out } = page();
  await commitTime(m);
  assert.equal(out.commits.length, 1);
  const seen: [number, number][] = [];
  for (let ms = FRAME_MS; ms <= 800; ms += FRAME_MS) {
    await frame();
    seen.push([ms, drawnAt(m, 'b')]);
  }
  const went = seen.find(([, t]) => t !== TO);
  assert.ok(went && went[0] >= 400 && went[0] <= 400 + FRAME_MS, `back at ${went?.[0]} ms`);
  assert.ok(seen.filter(([ms]) => ms < went![0]).every(([, t]) => t === TO), 'held until then');
  assert.ok(seen.filter(([ms]) => ms >= went![0]).every(([, t]) => t === 1), 'back once, and it stays there');
});

test('rows that move the key some other way meanwhile (an undo), or another gesture, end the hold at once', async () => {
  {
    const { m, out } = page();
    await commitTime(m);
    await frame();
    assert.equal(drawnAt(m, 'b'), TO);
    await act(async () => out.setRows(applyMoves(out.rows, [{ row: 'opacity', key: 'b', t: 0.75 }])));
    assert.equal(drawnAt(m, 'b'), 0.75, 'drawn where the rows now put it');
    m.unmount();
  }
  {
    const { m } = page();
    await commitTime(m);
    await frame();
    const time = dom.document.querySelectorAll<HTMLInputElement>('[role="dialog"] input')[1]!;
    await act(async () => key(time, 'keydown', 'ArrowDown'));
    // The field goes on from what it committed: a frame back is drawn, not the committed place.
    assert.equal(drawnAt(m, 'b'), Math.round((1 + 1 / FPS) * 1e4) / 1e4, 'the new gesture’s input');
    for (let i = 0; i < 40; i += 1) await frame();
    assert.equal(drawnAt(m, 'b'), Math.round((1 + 1 / FPS) * 1e4) / 1e4, 'and the old hold does not end it');
    m.unmount();
  }
});
