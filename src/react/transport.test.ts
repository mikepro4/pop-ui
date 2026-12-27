// The Transport and the FoldStrip over a small DOM: Play in its five states in one box, the clock typed, stepped
// and scrubbed, the keyframe buttons, loop and speed; the strip's press, scrub, Esc, keys and a second finger.
import { dom, drawAt, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mountTree } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h } from 'react';
import { loadSheets, selectors } from '../../scripts/styles/css.ts';
import { FoldStrip } from './fold-strip.ts';
import { seconds } from './timeline-math.ts';
import { playState, playStep, Transport, type PlayEvent, type PlayState, type TransportProps } from './transport.ts';

afterEach(cleanup);

function transport(extra: Partial<TransportProps> = {}) {
  const log = { plays: [] as boolean[], times: [] as [number, string][], loops: [] as boolean[], rates: [] as number[] };
  const props: TransportProps = {
    playing: false,
    onPlay: (on) => void log.plays.push(on),
    loop: false,
    onLoop: (on) => void log.loops.push(on),
    rate: 1,
    onRate: (r) => void log.rates.push(r),
    time: 1,
    length: 4,
    fps: 24,
    onTime: (t, how) => void log.times.push([t, how]),
    ...extra,
  };
  const t = mountTree(h(Transport, props));
  return { t, log, render: (more: Partial<TransportProps>) => t.render(h(Transport, { ...props, ...more })) };
}

test('Play’s five states: ready, getting ready, plays when ready, playing and waiting', () => {
  assert.equal(playState(false, false, undefined), 'ready');
  assert.equal(playState(false, false, { soonReady: false, share: 0.3, left: 2 }), 'getting');
  assert.equal(playState(false, true, { soonReady: false, share: 0.3, left: 2 }), 'when-ready');
  assert.equal(playState(true, false, undefined), 'playing');
  assert.equal(playState(true, false, { soonReady: false, share: 0.5, left: null }), 'waiting');
});

test('Play’s machine, as a table: each state and event gives whether it stays armed and what the consumer is told', () => {
  const states: PlayState[] = ['ready', 'getting', 'when-ready', 'playing', 'waiting'];
  const events: PlayEvent[] = ['press', 'ready', 'ended', 'stop'];
  const want: Record<PlayState, Record<PlayEvent, string>> = {
    ready: { press: 'play', ready: '-', ended: '-', stop: '-' },
    getting: { press: 'arm', ready: '-', ended: '-', stop: '-' },
    'when-ready': { press: '-', ready: 'play', ended: '-', stop: '-' },
    playing: { press: 'pause', ready: '-', ended: '-', stop: '-' },
    waiting: { press: 'pause', ready: '-', ended: '-', stop: '-' },
  };
  for (const state of states)
    for (const event of events) {
      const step = playStep(state, event);
      const said = step.play === true ? 'play' : step.play === false ? 'pause' : step.armed ? 'arm' : '-';
      assert.equal(said, want[state][event], `${state} + ${event}`);
    }
});

test('a toolbar named Transport; Play calls onPlay(true) and becomes Pause in the same element', async () => {
  const { t, log, render } = transport();
  assert.equal(t.q('[role="toolbar"]').getAttribute('aria-label'), 'Transport');
  const play = t.q<HTMLButtonElement>('[data-pu-play="desk"]');
  assert.equal(play.getAttribute('aria-label'), 'Play');
  assert.equal(play.getAttribute('data-play'), 'ready');
  await act(async () => play.click());
  assert.deepEqual(log.plays, [true]);
  render({ playing: true });
  const again = t.q<HTMLButtonElement>('[data-pu-play="desk"]');
  assert.ok(again === play, 'the same element: nothing moves');
  assert.equal(again.getAttribute('aria-label'), 'Pause');
  assert.equal(again.getAttribute('data-play'), 'playing');
});

test('getting ready: the whole ring; a press arms it and calls nothing; ready calls onPlay(true) once; a second press gives it up', async () => {
  const ready = { soonReady: false, share: 0.4, left: 3 };
  const { t, log, render } = transport({ ready });
  const play = () => t.q<HTMLButtonElement>('[data-pu-play="desk"]');
  assert.equal(play().getAttribute('data-play'), 'getting');
  assert.ok(play().querySelector('.pu-transport__ring'), 'the whole ring');
  await act(async () => play().click());
  assert.equal(play().getAttribute('data-play'), 'when-ready');
  assert.equal(play().getAttribute('aria-label'), 'Play when ready');
  assert.deepEqual(log.plays, []);
  await act(async () => play().click());
  assert.equal(play().getAttribute('data-play'), 'getting', 'given up');
  await act(async () => play().click());
  await act(async () => render({ ready: { soonReady: true, share: 1, left: 0 } }));
  assert.deepEqual(log.plays, [true]);
});

test('the clock: “1.5” then ↵ jumps; “+12f” at 24 adds half a second; ↑ a frame; Esc puts it back', async () => {
  const { t, log } = transport();
  const input = t.q<HTMLInputElement>('.pu-transport__time');
  assert.equal(input.getAttribute('role'), 'spinbutton');
  assert.equal(input.value, '1.00');
  await act(async () => input.focus());
  input.value = '1.5';
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.deepEqual(log.times.at(-1), [1.5, 'jump']);
  input.value = '+12f';
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.deepEqual(log.times.at(-1), [1.5, 'jump'], '+12f is half a second at 24 from the time given (1)');
  await act(async () => key(input, 'keydown', 'ArrowUp'));
  assert.deepEqual(log.times.at(-1), [Math.round((1 + 1 / 24) * 24) / 24, 'step']);
  input.value = 'nonsense';
  await act(async () => key(input, 'keydown', 'Escape'));
  assert.equal(input.value, '1.00');
});

test('the clock scrubbed: 40 px at 24 is 10 frames, and onTime once', async () => {
  const { t, log } = transport();
  const input = t.q<HTMLInputElement>('.pu-transport__time');
  drawAt(input, 1, 40, 20);
  await act(async () => pointer(input, 'pointerdown', 10));
  for (const x of [20, 30, 40, 50]) {
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => pointer(dom, 'pointerup', 50));
  assert.equal(log.times.length, 1);
  assert.deepEqual(log.times[0], [1 + 10 / 24, 'scrub']);
});

test('the clock has room for the last moment there is, by the length alone: none more or less as it plays, and never less than its token', () => {
  const heard = new Set<(t: number) => void>();
  const tell = (t: number): void => heard.forEach((write) => write(t));
  const clock = { now: () => 0, listen: (write: (t: number) => void) => (heard.add(write), () => void heard.delete(write)) };
  const { t, render } = transport({ time: 0, clock });
  const room = (): string | null => t.q('.pu-transport__field').getAttribute('data-room');
  for (const [length, wants] of [[4, '0.00'], [60, '00.00'], [100, '000.00'], [3725.5, seconds(3725.5).replace(/\d/g, '0')]] as const) {
    render({ time: 0, clock, length });
    assert.equal(room(), wants, `${length}`);
    act(() => tell(length));
    assert.deepEqual([t.q<HTMLInputElement>('.pu-transport__time').value, room()], [seconds(length), wants]);
    act(() => tell(1.25));
    assert.equal(room(), wants);
  }
  const rules = loadSheets().flatMap((sheet) => sheet.blocks).filter((b) => selectors(b.path.at(-1) ?? b.prelude).includes('.pu-transport__clock'));
  assert.deepEqual(rules.flatMap((b) => b.decls).filter((d) => /width/.test(d.prop)).map((d) => `${d.prop}: ${d.value}`), ['min-width: var(--pu-transport-clock)']);
});

test('to the start, loop and speed; the keyframe buttons off with nothing that way', async () => {
  const { t, log } = transport();
  const buttons = Array.from(t.host.querySelectorAll<HTMLButtonElement>('.pu-transport .pu-iconbutton'));
  const by = (name: string) => buttons.find((b) => b.getAttribute('aria-label') === name)!;
  await act(async () => by('To the start').click());
  assert.deepEqual(log.times.at(-1), [0, 'jump']);
  await act(async () => by('Loops: off').click());
  assert.deepEqual(log.loops, [true]);
  const off = by('Keyframe before');
  assert.ok(off.disabled || off.getAttribute('aria-disabled') === 'true', 'off with no keyframe that way');
  const speed = t.q<HTMLButtonElement>('[data-pu-speed]');
  assert.equal(speed.textContent, '1×');
  await act(async () => speed.click());
  const lines = Array.from(dom.document.querySelectorAll('[role^="menuitem"]')).map((x) => x.textContent ?? '');
  assert.deepEqual(lines.map((l) => l.replace(/[^\d.×]/g, '')), ['0.25×', '0.5×', '1×', '2×']);
});

test('the FoldStrip: a slider of the whole length; a press at a quarter jumps there on a frame, at scale 1 and 0.5', async () => {
  for (const scale of [1, 0.5]) {
    const times: [number, string][] = [];
    const t = mountTree(h(FoldStrip, { length: 12, time: 0, fps: 24, onTime: (at, how) => void times.push([at, how]) }));
    const strip = t.q<HTMLElement>('[role="slider"]');
    assert.equal(strip.getAttribute('aria-label'), 'Where in time: press to jump, drag to scrub');
    drawAt(strip, scale, 400, 20);
    await act(async () => pointer(strip, 'pointerdown', 100 * scale));
    await act(async () => pointer(dom, 'pointerup', 100 * scale));
    assert.deepEqual(times, [[3, 'jump']]);
    t.unmount();
  }
});

test('the FoldStrip scrubbed: onTimeInput each frame, onTime once; Esc returns; a release in another span opens it first', async () => {
  const told: string[] = [];
  const inputs: number[] = [];
  const spans = [
    { id: 's1', name: 'One', from: 0, to: 6 },
    { id: 's2', name: 'Two', from: 6, to: 12 },
  ];
  const t = mountTree(h(FoldStrip, { length: 12, time: 0, fps: 24, spans, open: 's1', onOpenSpan: (id) => void told.push(`open ${id}`), onTimeInput: (at) => void inputs.push(at), onTime: (at, how) => void told.push(`${how} ${at}`) }));
  const strip = t.q<HTMLElement>('[role="slider"]');
  drawAt(strip, 1, 400, 20);
  await act(async () => pointer(strip, 'pointerdown', 50));
  for (const x of [80, 200, 300]) {
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => pointer(dom, 'pointerup', 300));
  assert.ok(inputs.length >= 3);
  assert.deepEqual(told, ['open s2', 'scrub 9']);
  assert.equal(strip.style.getPropertyValue('--pu-foldstrip-at'), '75%');
  told.length = 0;
  await act(async () => pointer(strip, 'pointerdown', 50));
  await act(async () => {
    pointer(dom, 'pointermove', 200);
    await frame();
  });
  await act(async () => key(strip, 'keydown', 'Escape'));
  assert.deepEqual(told, []);
  assert.equal(inputs.at(-1), 0, 'back to where it was');
  await act(async () => key(strip, 'keydown', 'ArrowRight', { shiftKey: true }));
  assert.deepEqual(told, [`step ${10 / 24}`]);
});

test('the FoldStrip’s parts stand 2 px apart, and 4 px where one group ends and the next begins', () => {
  const span = (id: string, from: number, to: number, group?: string) => ({ id, name: id, from, to, ...(group ? { group } : {}) });
  const t = mountTree(h(FoldStrip, { length: 10, time: 0, spans: [span('a', 0, 2, 'one'), span('b', 2, 5, 'one'), span('c', 5, 10, 'two')] }));
  const drawn = () => [...dom.document.querySelectorAll<HTMLElement>('.pu-foldstrip__span')].map((el) => [el.style.left, el.style.width]);
  assert.deepEqual(drawn(), [['calc(0% + 1px)', 'calc(20% - 2px)'], ['calc(20% + 1px)', 'calc(30% - 3px)'], ['calc(50% + 2px)', 'calc(50% - 3px)']]);
  t.render(h(FoldStrip, { length: 10, time: 0, spans: [span('a', 0, 2), span('b', 2, 10)] }));
  assert.deepEqual(drawn(), [['calc(0% + 1px)', 'calc(20% - 2px)'], ['calc(20% + 1px)', 'calc(80% - 2px)']], 'with no groups, as before');
});

test('the FoldStrip under a finger: a second finger held makes the moves ten times finer, and lifting it does not jump', async () => {
  const inputs: number[] = [];
  const t = mountTree(h(FoldStrip, { length: 10, time: 0, fps: 1000, onTimeInput: (at) => void inputs.push(at), onTime() {} }));
  const strip = t.q<HTMLElement>('[role="slider"]');
  drawAt(strip, 1, 1000, 44);
  const touch = { pointerType: 'touch' };
  await act(async () => pointer(strip, 'pointerdown', 100, touch));
  await act(async () => {
    pointer(dom, 'pointermove', 200, touch);
    await frame();
  });
  assert.equal(inputs.at(-1), 2);
  await act(async () => pointer(strip, 'pointerdown', 600, { pointerType: 'touch', pointerId: 2 }));
  await act(async () => {
    pointer(dom, 'pointermove', 300, touch);
    await frame();
  });
  assert.ok(Math.abs(inputs.at(-1)! - 2.1) < 1e-9, `fine: ${inputs.at(-1)}`);
  await act(async () => pointer(dom, 'pointerup', 600, { pointerType: 'touch', pointerId: 2 }));
  await act(async () => {
    pointer(dom, 'pointermove', 310, touch);
    await frame();
  });
  assert.ok(Math.abs(inputs.at(-1)! - 2.2) < 1e-9, `carries on from where it was: ${inputs.at(-1)}`);
});

test('the ring shows the share loaded as its dash offset', () => {
  const t = mountTree(h(Transport, { playing: false, onPlay() {}, time: 0, length: 4, fps: 24, onTime() {}, ready: { soonReady: false, share: 0.3, left: 2 } }));
  const share = t.q('.pu-transport__ring-share');
  assert.equal(share.getAttribute('stroke-dashoffset'), '0.7');
  assert.equal(share.getAttribute('pathLength') ?? share.getAttribute('pathlength'), '1');
});

test('settled after its first layout: one form drawn, the desk at a desk', () => {
  const { t } = transport();
  assert.equal(t.q('[data-pu-transport]').getAttribute('data-form'), 'desk');
  assert.ok(t.q('.pu-transport__desk') !== null, 'the desk');
  assert.ok(t.q('.pu-transport__strip') === null, 'and not the strip');
});
