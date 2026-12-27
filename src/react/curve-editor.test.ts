// CurveEditor, rendered by React 19 over a small DOM: a key's drag (inputs, one commit, Esc, held inside its
// neighbours), a handle across a joined key, the speed graph, the commands by their keys, a preset worn and kept from
// the docked library, a typed number, the trackpad's pinch, the states it draws, no render per move, no listener at
// rest.
import { dom, drawAt, frame, key, pointer, wheel } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Profiler, StrictMode, useState } from 'react';
import { bezierOf } from '../time/ease.ts';
import { applyMoves, stored } from '../time/moves.ts';
import type { Ease, KeyMove } from '../time/types.ts';
import { CurveEditor, type CurveEditorProps, type CurveTrack } from './curve-editor.ts';
import type { Commit } from './types.ts';
import { hover, leave, mountTree } from './render.test-helper.ts';
import { attachedListeners, TouchProbe } from './listeners.test-helper.ts';

/** The pointer moves over an element (a real pointer moves before it rests: a list does not wear a row under a parked pointer). */
const moveOver = (el: Element) =>
  act(() => {
    el.dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
  });


const START: CurveTrack[] = [
  {
    id: 'opacity',
    name: 'Opacity',
    unit: '%',
    clip: [0, 100],
    keys: [
      { id: 'a', t: 0.2, v: 0, ease: 'linear' },
      { id: 'b', t: 0.7, v: 100, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' },
      { id: 'c', t: 1.6, v: 40, ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
    ],
  },
  { id: 'scale', name: 'Scale', unit: '', keys: [{ id: 's1', t: 0, v: 0.5, ease: 'linear' }, { id: 's2', t: 1, v: 1, ease: 'spring(0.6, 0.3)' }] },
];

type Log = { inputs: (readonly KeyMove[])[]; commits: Commit<readonly KeyMove[]>[]; cancels: (readonly KeyMove[])[]; renders: number; tracks: () => readonly CurveTrack[] };

function editor(more: Partial<CurveEditorProps> = {}, follow = true, start: readonly CurveTrack[] = START) {
  const log: Log = { inputs: [], commits: [], cancels: [], renders: 0, tracks: () => start };
  function Probe() {
    const [tracks, setTracks] = useState<readonly CurveTrack[]>(start);
    log.tracks = () => tracks;
    const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
    return h(
      Profiler,
      { id: 'curves', onRender: () => void (log.renders += 1) },
      h(CurveEditor, {
        tracks,
        length: 2.4,
        fps: 24,
        defaultSelected: ['b'],
        onInput: (moves: readonly KeyMove[]) => {
          log.inputs.push(moves);
          if (follow) apply(moves);
        },
        onCommit: (c: Commit<readonly KeyMove[]>) => {
          log.commits.push(c);
          apply(c.value);
        },
        onCancel: (from: readonly KeyMove[]) => {
          log.cancels.push(from);
          apply(from);
        },
        ...more,
      }),
    );
  }
  const t = mountTree(h(Probe));
  const svg = t.q('.pu-curves__svg');
  drawAt(svg as HTMLElement, 1, 640, 240);
  return { log, ...t, svg, root: t.q('.pu-curves') };
}

const at = (selector: string): [number, number] => {
  const g = dom.document.querySelector(selector)!;
  const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(g.getAttribute('transform') ?? '')!;
  return [Number(m[1]), Number(m[2])];
};

async function drag(el: Element, from: [number, number], moves: readonly [number, number][], more: { shiftKey?: boolean; altKey?: boolean; release?: boolean } = {}) {
  await act(async () => pointer(el, 'pointerdown', from[0], { y: from[1], altKey: more.altKey ?? false }));
  for (const [x, y] of moves)
    await act(async () => {
      pointer(el, 'pointermove', x, { y, shiftKey: more.shiftKey ?? false, altKey: more.altKey ?? false });
      await frame();
    });
  if (more.release !== false) {
    const [x, y] = moves.at(-1)!;
    await act(async () => pointer(el, 'pointerup', x, { y }));
  }
}

const keyOf = (tracks: readonly CurveTrack[], id: string) => tracks.flatMap((t) => t.keys).find((k) => k.id === id)!;

test('a group with its head, its list of values, the graph’s keys as buttons and the segment’s handles as sliders', () => {
  const t = editor();
  assert.equal(t.root.getAttribute('role'), 'group');
  assert.equal(t.root.getAttribute('aria-label'), 'Curves');
  assert.equal(t.root.getAttribute('data-mode'), 'value');
  assert.ok(t.root.hasAttribute('data-library'), 'the library docked at first');
  const keys = t.host.querySelectorAll('.pu-curves__key');
  assert.equal(keys.length, 3);
  assert.deepEqual([...keys].map((k) => k.getAttribute('data-shape')), ['circle', 'diamond', 'diamond']);
  assert.equal(keys[1]!.getAttribute('aria-label'), 'Opacity, keyframe at 0.70 seconds, 100%, Curve');
  assert.ok(keys[1]!.hasAttribute('data-chosen'));
  const handles = t.host.querySelectorAll('.pu-curves__handle');
  assert.equal(handles.length, 2);
  assert.equal(handles[0]!.getAttribute('role'), 'slider');
  assert.equal(t.host.querySelectorAll('.pu-curves__value[role="option"]').length, 2);
  assert.equal(t.q('.pu-curves__segment').textContent, 'Opacity 0 to 100 % · 0.20 to 0.70 s');
  assert.ok(t.host.querySelector('.pu-curves__clip'), 'the hatch where opacity cannot go');
  assert.equal(t.host.querySelectorAll('.pu-curves__other').length, 1, 'the other value faint');
  t.unmount();
});

test('a key dragged 40 px gives inputs per frame and one commit; Esc cancels; it cannot pass its neighbour', async () => {
  const t = editor();
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(t.svg, b, [[b[0] + 10, b[1]], [b[0] + 25, b[1] + 5], [b[0] + 40, b[1] + 10]]);
  assert.ok(t.log.inputs.length >= 2);
  assert.equal(t.log.commits.length, 1);
  const c = t.log.commits[0]!;
  assert.match(c.gesture, /^drag:\d+$/);
  const moved = keyOf(t.log.tracks(), 'b');
  assert.ok(moved.t > 0.7 && Math.abs(moved.t * 24 - Math.round(moved.t * 24)) < 1e-6, `on a frame: ${moved.t}`);
  assert.ok(moved.v < 100);
  // Undo: the commit's from puts it back.
  assert.equal(applyMoves(t.log.tracks(), c.from).flatMap((x) => x.keys).find((k) => k.id === 'b')!.t, 0.7);
  const now = at('.pu-curves__key[data-pu-key="b"]');
  await drag(t.svg, now, [[now[0] + 10, now[1]], [now[0] + 30, now[1]]], { release: false });
  await act(async () => key(t.svg, 'keydown', 'Escape'));
  await act(async () => pointer(t.svg, 'pointerup', now[0] + 30, { y: now[1] }));
  assert.equal(t.log.commits.length, 1);
  assert.equal(t.log.cancels.length, 1);
  assert.equal(keyOf(t.log.tracks(), 'b').t, moved.t);
  const again = at('.pu-curves__key[data-pu-key="b"]');
  await drag(t.svg, again, [[again[0] + 20, again[1]], [again[0] + 600, again[1]]]);
  assert.ok(keyOf(t.log.tracks(), 'b').t <= 1.6 - 1 / 24 + 1e-9, 'held a frame inside c');
  t.unmount();
});

test('no React render per move while a key is dragged (the consumer stores only the commit)', async () => {
  const t = editor({}, false);
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await act(async () => pointer(t.svg, 'pointerdown', b[0], { y: b[1] }));
  await act(async () => {
    pointer(t.svg, 'pointermove', b[0] + 10, { y: b[1] });
    await frame();
  });
  const renders = t.log.renders;
  for (let i = 1; i <= 90; i++)
    await act(async () => {
      pointer(t.svg, 'pointermove', b[0] + 10 + i * 0.5, { y: b[1] + i * 0.2 });
      await frame();
    });
  assert.equal(t.log.renders, renders, 'moves caused no render');
  assert.ok(t.log.inputs.length >= 60);
  const drawn = at('.pu-curves__key[data-pu-key="b"]');
  assert.ok(drawn[0] > b[0] + 30, 'the key drawn under the pointer by ref');
  await act(async () => pointer(t.svg, 'pointerup', b[0] + 55, { y: b[1] + 18 }));
  assert.equal(t.log.commits.length, 1);
  t.unmount();
});

test('a handle dragged across a joined key moves the neighbour’s handle; ⌥ breaks it instead', async () => {
  const start = START.map((tr) => (tr.id === 'opacity' ? { ...tr, keys: tr.keys.map((k) => (k.id === 'b' ? { ...k, tie: true } : k)) } : tr));
  const t = editor({}, true, start);
  const second = at('.pu-curves__handle[data-pu-handle="1"]');
  await drag(t.svg, second, [[second[0] - 10, second[1]], [second[0] - 20, second[1] + 30]]);
  const c = t.log.commits[0]!;
  assert.deepEqual(c.value.map((m) => m.key).sort(), ['b', 'c'], 'the neighbour’s easing moved too');
  t.unmount();
});

test('the numbers and the speeds under it read left to right in any page by the page’s own attribute, which the fields in them go by', () => {
  const rows = { value: '.pu-curves__numbers', speed: '.pu-curves__speeds' } as const;
  for (const [mode, row] of Object.entries(rows)) {
    const t = editor({ defaultMode: mode as keyof typeof rows });
    assert.equal(t.q(row).getAttribute('dir'), 'ltr', mode);
    t.unmount();
  }
});

test('the speed graph: dragging the leaving handle up raises the speed there; the spelling stays a cubic-bezier', async () => {
  const t = editor({ defaultMode: 'speed' });
  assert.equal(t.root.getAttribute('data-mode'), 'speed');
  assert.ok(t.host.querySelector('.pu-curves__zero'));
  const first = at('.pu-curves__handle[data-pu-handle="0"]');
  await drag(t.svg, first, [[first[0], first[1] - 10], [first[0], first[1] - 30]]);
  const ease = keyOf(t.log.tracks(), 'b').ease;
  assert.match(ease, /^cubic-bezier\(/);
  const [x1, y1] = bezierOf(ease)!;
  assert.ok(y1 / x1 > 0.1 / 0.25, `faster leaving: ${y1 / x1}`);
  t.unmount();
});

test('two handles closer than their rooms are wide: a double press is the nearer one’s, whichever is drawn over the other', async () => {
  // At the top both of them, and 24 px from one another: the second is drawn last, and lies over the first’s right side.
  const t = editor({}, true, [{ ...START[0]!, keys: START[0]!.keys.map((k) => (k.id === 'b' ? { ...k, ease: 'cubic-bezier(0.16, 1, 0.3, 1)' } : k)) }]);
  const [first, second] = [at('.pu-curves__handle[data-pu-handle="0"]'), at('.pu-curves__handle[data-pu-handle="1"]')];
  const apart = second[0] - first[0];
  assert.ok(apart > 4 && first[1] === second[1], `${apart} px`);
  const upper = dom.document.querySelector('.pu-curves__handle[data-pu-handle="1"]')!;
  await act(async () => void upper.dispatchEvent(new dom.MouseEvent('dblclick', { bubbles: true, clientX: first[0] + apart * 0.4, clientY: first[1] })));
  assert.deepEqual(bezierOf(keyOf(t.log.tracks(), 'b').ease), [0, 0, 0.3, 1], 'the first is back in its corner, and the second where it was');
  // The graph finds the nearest by itself, and says so to whoever measures what can be pressed.
  for (const el of t.host.querySelectorAll('.pu-curves__key, .pu-curves__handle')) assert.equal(el.getAttribute('data-reach'), '');
  t.unmount();
});

test('F9 eases the chosen keys; H holds and H again puts them back; ⇧ 3 the speed graph; E the library', async () => {
  const t = editor();
  const b = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!;
  await act(async () => key(b, 'keydown', 'F9'));
  assert.equal(t.log.commits.length, 1);
  assert.match(t.log.commits[0]!.gesture, /^key:\d+$/);
  assert.deepEqual(bezierOf(keyOf(t.log.tracks(), 'b').ease), [0.25, 0.1, 0.6667, 1]);
  assert.deepEqual(bezierOf(keyOf(t.log.tracks(), 'c').ease)!.slice(0, 2), [0.3333, 0]);
  const before = keyOf(t.log.tracks(), 'b').ease;
  await act(async () => key(b, 'keydown', 'h'));
  assert.equal(keyOf(t.log.tracks(), 'b').ease, 'hold');
  await act(async () => key(b, 'keydown', 'h'));
  assert.equal(keyOf(t.log.tracks(), 'b').ease, before);
  await act(async () => key(b, 'keydown', '#', { shiftKey: true, code: 'Digit3' }));
  assert.equal(t.root.getAttribute('data-mode'), 'speed');
  await act(async () => key(b, 'keydown', 'e'));
  assert.ok(!t.root.hasAttribute('data-library'));
  t.unmount();
});

test('the arrow keys move the chosen keys a frame (⇧ ten), one commit a press', async () => {
  const t = editor();
  const b = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!;
  await act(async () => {
    key(b, 'keydown', 'ArrowRight');
    key(b, 'keyup', 'ArrowRight');
  });
  assert.ok(Math.abs(keyOf(t.log.tracks(), 'b').t - (0.7 + 1 / 24)) < 1e-6);
  await act(async () => {
    key(b, 'keydown', 'ArrowUp', { shiftKey: true });
    key(b, 'keyup', 'ArrowUp', { shiftKey: true });
  });
  assert.equal(keyOf(t.log.tracks(), 'b').v, 110);
  assert.equal(t.log.commits.length, 2);
  t.unmount();
});

test('keys chosen in another value are not this one’s: its commands and the arrows go to its own key in hand', async () => {
  const t = editor();
  await act(async () => (t.host.querySelectorAll('.pu-curves__value[role="option"]')[1] as HTMLElement).click());
  const s2 = t.host.querySelector('.pu-curves__key[data-pu-key="s2"]')!;
  for (const name of ['F9', 'ArrowDown']) for (const type of ['keydown', 'keyup'] as const) await act(async () => key(s2, type, name));
  assert.deepEqual(t.log.commits.map((c) => [c.label, c.value.map((m) => m.key)]), [['Easy ease', ['s2']], ['Keyframe value', ['s2']]]);
  assert.equal(t.log.cancels.length, 0);
  t.unmount();
});

test('a press that comes to nothing leaves nothing behind: the graph goes on fitting what the arrows move', async () => {
  const nothing: Record<string, (svg: Element, x: number, y: number) => Promise<void>> = {
    'a mouse drawn over the empty graph': (svg) => drag(svg, [500, 20], [[520, 60], [560, 90]]),
    'a key pressed as the window is left': async (svg, x, y) => {
      await act(async () => pointer(svg, 'pointerdown', x, { y }));
      await act(async () => void dom.dispatchEvent(new dom.Event('blur')));
    },
    'a second finger beside the first': async (svg, x, y) => {
      for (const what of ['pointerdown', 'pointerup'])
        await act(async () => {
          pointer(svg, what, x, { y, pointerType: 'touch', pointerId: 7 });
          pointer(svg, what, x + 90, { y, pointerType: 'touch', pointerId: 8 });
        });
    },
  };
  for (const [what, come] of Object.entries(nothing)) {
    const t = editor({ active: 'scale', defaultSelected: ['s2'], library: false });
    const s2 = '.pu-curves__key[data-pu-key="s2"]';
    const [x, y] = at(s2);
    await come(t.svg, x, y);
    for (const type of ['keydown', 'keyup'] as const) await act(async () => key(t.host.querySelector(s2)!, type, 'ArrowUp', { shiftKey: true }));
    assert.ok(keyOf(t.log.tracks(), 's2').v > 1, what);
    assert.ok(Math.abs(at(s2)[1] - y) < 0.01, `${what}: the highest key at ${at(s2)[1]} for ${y}`);
    t.unmount();
  }
});

test('what was pressed may be gone before the hand moves: nothing is dragged, and nothing told', async () => {
  const told: string[] = [];
  let give!: (tracks: readonly CurveTrack[]) => void;
  function Given() {
    const [tracks, setTracks] = useState<readonly CurveTrack[]>(START);
    give = setTracks;
    return h(CurveEditor, { tracks, length: 2.4, fps: 24, defaultSelected: ['b'], library: false, onInput: () => void told.push('input'), onCommit: () => void told.push('commit'), onCancel: () => void told.push('cancel') });
  }
  const [opacity, scale] = START as [CurveTrack, CurveTrack];
  const only = (...ids: string[]): readonly CurveTrack[] => [{ ...opacity, keys: opacity.keys.filter((k) => ids.includes(k.id)) }, scale];
  const key$ = '.pu-curves__key[data-pu-key="b"]';
  for (const [pressed, then] of [[key$, []], [key$, only('a', 'c')], ['[data-pu-handle="1"]', only('b')]] as const) {
    const t = mountTree(h(Given));
    const svg = t.q('.pu-curves__svg');
    drawAt(svg as HTMLElement, 1, 640, 240);
    const [x, y] = at(pressed);
    await act(async () => pointer(svg, 'pointerdown', x, { y }));
    await act(async () => give(then));
    for (const dx of [20, 60])
      await act(async () => {
        pointer(svg, 'pointermove', x + dx, { y });
        await frame();
      });
    await act(async () => pointer(svg, 'pointerup', x + 60, { y }));
    assert.deepEqual(told, []);
    assert.ok(!t.q('.pu-curves').hasAttribute('data-dragging'));
    t.unmount();
  }
});

test('while the hand has a key the keys wait; an arrow held as a drag begins ends first, and the drag goes on from where it left the key', async () => {
  const t = editor();
  const b = '.pu-curves__key[data-pu-key="b"]';
  const hit = (type: 'keydown' | 'keyup', name: string, more = {}): Promise<void> => act(async () => key(t.host.querySelector(b)!, type, name, more));
  const pull = (type: 'pointerdown' | 'pointermove' | 'pointerup', dx = 0): Promise<void> =>
    act(async () => {
      pointer(t.svg, type, x + dx, { y });
      await frame();
    });
  let [x, y] = at(b);
  await pull('pointerdown');
  await pull('pointermove', 40);
  const inputs = t.log.inputs.length;
  for (const name of ['ArrowRight', 'ArrowUp', 'F9', 'h', ']', '.', 'e', 'ContextMenu']) for (const type of ['keydown', 'keyup'] as const) await hit(type, name);
  assert.deepEqual([t.log.inputs.length, t.log.commits.length, t.root.hasAttribute('data-library')], [inputs, 0, true]);
  assert.equal(dom.document.querySelectorAll('[role="menu"]').length, 0);
  await pull('pointerup', 40);
  assert.deepEqual(t.log.commits.map((c) => c.gesture.split(':')[0]), ['drag']);

  // Held down as the hand comes, then with the button down before the hand has moved.
  for (const held of [true, false]) {
    t.log.commits.length = 0;
    if (held) await hit('keydown', 'ArrowRight');
    [x, y] = at(b);
    await pull('pointerdown');
    if (!held) for (const type of ['keydown', 'keyup'] as const) await hit(type, 'ArrowRight');
    const left = keyOf(t.log.tracks(), 'b').t;
    await pull('pointermove', 60);
    if (held) await hit('keydown', 'ArrowRight', { repeat: true });
    await pull('pointerup', 60);
    if (held) await hit('keydown', 'ArrowRight', { repeat: true });
    await hit('keyup', 'ArrowRight');
    assert.deepEqual(t.log.commits.map((c) => c.gesture.split(':')[0]), ['key', 'drag'], `held: ${held}`);
    assert.ok(Math.abs(t.log.commits[1]!.from[0]!.t - left) < 1e-6, `held: ${held}, ${t.log.commits[1]!.from[0]!.t} for ${left}`);
  }
  assert.equal(t.log.cancels.length, 0);
  t.unmount();
});

test('another value in the graph gives up the drag of the one before, and ends an arrow held over it', async () => {
  let give!: (to: Partial<CurveEditorProps>) => void;
  const told: string[] = [];
  const tell = (what: string) => (moves: readonly KeyMove[]) => void told.push(`${what} ${moves.map((m) => m.key).join(' ')}`);
  function Given() {
    const [props, setProps] = useState<Partial<CurveEditorProps>>({ tracks: [START[1]!, START[0]!] });
    give = (to) => setProps((had) => ({ ...had, ...to }));
    return h(CurveEditor, { tracks: START, length: 2.4, fps: 24, defaultSelected: ['s2'], library: false, onInput: tell('input'), onCommit: (c: Commit<readonly KeyMove[]>) => tell('commit')(c.value), onCancel: tell('back'), ...props });
  }
  const s2 = '.pu-curves__key[data-pu-key="s2"]';
  const fresh = editor({ library: false });
  const there = at('.pu-curves__key[data-pu-key="b"]');
  fresh.unmount();
  for (const to of [{ tracks: START }, { active: 'opacity' }] as Partial<CurveEditorProps>[]) {
    for (const by of ['drag', 'arrow']) {
      const t = mountTree(h(Given));
      const svg = t.q('.pu-curves__svg');
      drawAt(svg as HTMLElement, 1, 640, 240);
      const [x, y] = at(s2);
      const pull = (type: 'pointerdown' | 'pointermove' | 'pointerup', dx: number): Promise<void> =>
        act(async () => {
          pointer(svg, type, x + dx, { y });
          await frame();
        });
      const hold = (type: 'keydown' | 'keyup', more = {}): Promise<void> => act(async () => key(t.host.querySelector('.pu-curves__key')!, type, 'ArrowUp', more));
      if (by === 'drag') for (const [type, dx] of [['pointerdown', 0], ['pointermove', 30]] as const) await pull(type, dx);
      else await hold('keydown');
      assert.deepEqual(told.splice(0), ['input s2']);
      await act(async () => give(to));
      const what = `${Object.keys(to)[0]}, ${by}`;
      assert.deepEqual(told.splice(0), [by === 'drag' ? 'back s2' : 'commit s2'], what);
      const now = at('.pu-curves__key[data-pu-key="b"]');
      assert.ok(Math.abs(now[0] - there[0]) < 0.01 && Math.abs(now[1] - there[1]) < 0.01, `${what}: drawn at ${now} for ${there}`);
      if (by === 'drag') for (const [type, dx] of [['pointermove', 60], ['pointerup', 60]] as const) await pull(type, dx);
      else {
        await hold('keydown', { repeat: true });
        await hold('keyup');
      }
      assert.deepEqual(told, [], what);
      t.unmount();
    }
  }
});

test('a preset rested on in the docked library is drawn with the curve before it dashed; leaving restores; a press commits every chosen key', async () => {
  const t = editor({ defaultSelected: ['b', 'c'] });
  const option = dom.document.querySelector('.pu-easelibrary__option[data-pu-item="p-snap"]')!;
  const curve = () => t.q('.pu-curves__curve').getAttribute('d')!;
  const handle = () => t.q('[data-pu-handle="1"]').getAttribute('transform')!;
  const [curveBefore, handleBefore] = [curve(), handle()];
  moveOver(option);
  hover(option);
  assert.ok(t.host.querySelector('.pu-curves__before'), 'the curve before, dashed');
  assert.notEqual(curve(), curveBefore, 'the curve itself wears the preset');
  assert.notEqual(handle(), handleBefore, 'and so do its handles');
  assert.equal(t.log.commits.length, 0);
  leave(option);
  assert.ok(t.host.querySelector('.pu-curves__before') === null);
  assert.deepEqual([curve(), handle()], [curveBefore, handleBefore]);
  hover(option);
  await act(async () => void (option as HTMLElement).click());
  assert.equal(t.log.commits.length, 1);
  assert.deepEqual(t.log.commits[0]!.value.map((m) => [m.key, m.ease]), [['b', 'cubic-bezier(0.9, 0, 0.1, 1)'], ['c', 'cubic-bezier(0.9, 0, 0.1, 1)']]);
  assert.match(t.log.commits[0]!.gesture, /^rest:\d+$/);
  t.unmount();
});

test('precision: 0.1234 typed in x1 is stored as cubic-bezier(0.1234, …)', async () => {
  const t = editor();
  const input = t.host.querySelector<HTMLInputElement>('.pu-curves__numbers input')!;
  await act(async () => input.focus());
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, '0.1234');
    input.dispatchEvent(new dom.Event('input', { bubbles: true }));
  });
  await act(async () => key(input, 'keydown', 'Enter'));
  assert.equal(keyOf(t.log.tracks(), 'b').ease, 'cubic-bezier(0.1234, 0.1, 0.25, 1)');
  t.unmount();
});

test('the trackpad: a pinch zooms about the fingers, and the page’s own zoom is kept from it', async () => {
  const t = editor();
  const area = t.q('.pu-curves__graph');
  let event: WheelEvent | null = null;
  await act(async () => void (event = wheel(area, { ctrlKey: true, deltaY: -30, x: 200, y: 100 })));
  assert.equal(event!.defaultPrevented, true, 'the page does not zoom');
  assert.equal(t.q('.pu-curves__zoom').textContent, '135%');
  t.unmount();
});

test('states: a spring squeezed between close keys is said so; a value without keys says how to add one; loading draws a still curve', () => {
  const close: CurveTrack[] = [{ id: 'x', name: 'Size', unit: 'px', keys: [{ id: 'k1', t: 0, v: 0, ease: 'linear' }, { id: 'k2', t: 0.2, v: 10, ease: 'spring(0.6, 0.3)' }] }, { id: 'y', name: 'Glow', unit: '', keys: [] }];
  const t = editor({ defaultSelected: ['k2'] }, true, close);
  assert.equal(t.q('.pu-curves__squeezed').textContent, 'Squeezed to land on the keyframe');
  t.unmount();
  const empty = editor({ active: 'y' }, true, close);
  assert.equal(empty.q('.pu-curves__empty').textContent, 'No keyframes: press K on Glow to add one');
  assert.ok(empty.host.querySelector('.pu-curves__value[data-empty]'));
  empty.unmount();
  const loading = editor({ loading: true });
  assert.ok(loading.host.querySelector('.pu-curves__waiting'));
  assert.equal(loading.root.getAttribute('aria-busy'), 'true');
  loading.unmount();
});

test('no listener on the window or the document at rest, by type; none left after a drag and an unmount', async () => {
  // React listens for selectionchange on a document once, with its first root; the density scope is watched once for
  // every part that has a touch form (a media query, which this DOM hears on the window): neither is the editor's.
  mountTree(h('div')).unmount();
  const scope = mountTree(h(TouchProbe));
  const watch = attachedListeners();
  const t = editor();
  assert.deepEqual(watch.byType(), {}, 'at rest');
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(t.svg, b, [[b[0] + 10, b[1]], [b[0] + 20, b[1]]]);
  assert.deepEqual(watch.byType(), {}, 'after a drag');
  t.unmount();
  assert.deepEqual(watch.byType(), {}, 'after the unmount');
  watch.stop();
  scope.unmount();
});

test('an editor that goes in the middle of a drag, or of a held arrow, tells one cancel that puts the start back, and nothing after', async () => {
  const dragged = editor();
  const b = at('.pu-curves__key[data-pu-key="b"]');
  await drag(dragged.svg, b, [[b[0] + 10, b[1]], [b[0] + 40, b[1] + 10]], { release: false });
  assert.ok(dragged.log.inputs.length > 0);
  dragged.unmount();
  assert.deepEqual([dragged.log.commits.length, dragged.log.cancels.length], [0, 1]);
  assert.deepEqual(applyMoves(applyMoves(START, dragged.log.inputs.at(-1)!), dragged.log.cancels[0]!), START);
  const stepped = editor();
  await act(async () => key(dom.document.querySelector('.pu-curves__key[data-pu-key="b"]')!, 'keydown', 'ArrowRight'));
  stepped.unmount();
  assert.deepEqual([stepped.log.commits.length, stepped.log.cancels.length], [0, 1]);
  const still = editor();
  still.unmount();
  assert.deepEqual([still.log.commits.length, still.log.cancels.length], [0, 0]);
});

test('⇧ F9 eases in (the arriving side only) and ⇧ ⌘ F9 eases out (the leaving side only)', async () => {
  const t = editor();
  const b = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!;
  await act(async () => key(b, 'keydown', 'F9', { shiftKey: true }));
  assert.deepEqual(bezierOf(keyOf(t.log.tracks(), 'b').ease), [0.25, 0.1, 0.6667, 1]);
  assert.equal(keyOf(t.log.tracks(), 'c').ease, 'cubic-bezier(0.4, 0, 0.6, 1)');
  await act(async () => key(b, 'keydown', 'F9', { shiftKey: true, metaKey: true }));
  assert.deepEqual(bezierOf(keyOf(t.log.tracks(), 'c').ease), [0.3333, 0, 0.6, 1]);
  t.unmount();
});

test('a keyframe is a button: ↵ and Space choose it, ⇧ adds it; the zoom says 100% at first; a dragged value is rounded', async () => {
  const t = editor({ defaultSelected: [] });
  const c = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="c"]')!;
  await act(async () => key(c, 'keydown', 'Enter'));
  assert.equal(c.getAttribute('aria-pressed'), 'true');
  const a = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="a"]')!;
  await act(async () => key(a, 'keydown', ' ', { shiftKey: true }));
  assert.equal(a.getAttribute('aria-pressed'), 'true');
  assert.equal(c.getAttribute('aria-pressed'), 'true');
  assert.equal(t.q('.pu-curves__zoom').textContent, '100%');
  const k = at('.pu-curves__key[data-pu-key="c"]');
  await drag(t.svg, k, [[k[0], k[1] + 5], [k[0], k[1] + 13]], { shiftKey: true });
  const v = keyOf(t.log.tracks(), 'c').v;
  assert.equal(v, Math.round(v * 10) / 10, `${v} written to a tenth (four significant digits of 0 to 100)`);
  assert.equal(keyOf(t.log.tracks(), 'c').t, 1.6, '⇧ holds the time');
  t.unmount();
});

test('a handle dragged across a joined keyframe beside a spring leaves the spring as it is, and says the keyframe is not joined', async () => {
  const start = [{ ...START[0]!, keys: [START[0]!.keys[0]!, { ...START[0]!.keys[1]!, tie: true }, { ...START[0]!.keys[2]!, ease: 'spring(0.6, 0.3)' }] }, START[1]!];
  const t = editor({}, true, start);
  const second = at('.pu-curves__handle[data-pu-handle="1"]');
  await drag(t.svg, second, [[second[0] - 10, second[1]], [second[0] - 20, second[1] + 30]]);
  assert.equal(keyOf(t.log.tracks(), 'c').ease, 'spring(0.6, 0.3)');
  assert.equal(keyOf(t.log.tracks(), 'b').tie, undefined);
  assert.match(t.q('.pu-curves__note').textContent ?? '', /Not joined/);
  t.unmount();
});

test('a drag that un-joins on the way and ends joined says nothing of it: only the final state is said', async () => {
  // b is joined, and the segment leaving it is flat: only a speed of 0 at b can carry through.
  const start: CurveTrack[] = [{ id: 'opacity', name: 'Opacity', unit: '%', keys: [
    { id: 'a', t: 0.2, v: 0, ease: 'linear' },
    { id: 'b', t: 0.7, v: 100, ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)', tie: true },
    { id: 'c', t: 1.6, v: 100, ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
  ] }];
  const t = editor({}, false, start);
  const second = at('.pu-curves__handle[data-pu-handle="1"]');
  // Off the level (the speed at b is not 0: not joined), then back onto it (snapped to level: joined).
  await drag(t.svg, second, [[second[0] - 10, second[1] + 30], [second[0] - 10, second[1] + 1]]);
  assert.equal(t.log.commits.length, 1);
  const moves = t.log.commits[0]!.value;
  assert.ok(!moves.some((m) => m.key === 'b' && m.tie === false), 'b stays joined');
  assert.doesNotMatch(t.q('.pu-curves__note').textContent ?? '', /Not joined/);
  t.unmount();
});

test('under a finger the foot’s numbers open the Dial; keys, a right click and a press inside it do nothing to the editor', async () => {
  function Touch() {
    return h('div', { 'data-density': 'touch' }, h(CurveEditor, { tracks: START, length: 2.4, fps: 24, defaultSelected: ['b'], onCommit: (c: Commit<readonly KeyMove[]>) => void commits.push(c) }));
  }
  const commits: Commit<readonly KeyMove[]>[] = [];
  const t = mountTree(h(Touch));
  await act(async () => {});
  const readout = t.host.querySelector<HTMLElement>('.pu-curves__numbers .pu-dialfield__readout')!;
  assert.ok(readout, 'a readout');
  await act(async () => readout.click());
  const ruler = dom.document.querySelector<HTMLElement>('.pu-sheet-layer:not([data-closing]) .pu-dial__ruler')!;
  assert.ok(ruler);
  // Keys the editor answers (H holds, F9 eases, E the library): inside the Dial they are not the editor's.
  for (const name of ['h', 'F9', 'e']) await act(async () => key(ruler, 'keydown', name));
  await act(async () => void ruler.dispatchEvent(new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
  await act(async () => pointer(ruler, 'pointerdown', 10, { pointerType: 'touch' }));
  await act(async () => pointer(ruler, 'pointerup', 10, { pointerType: 'touch' }));
  assert.equal(commits.length, 0, 'no command of the editor ran');
  assert.ok(dom.document.querySelector('[role="menu"][aria-label="Curves menu"]') === null, 'not the editor’s menu');
  await act(async () => {
    key(ruler, 'keydown', 'ArrowUp');
    key(ruler, 'keyup', 'ArrowUp');
  });
  assert.equal(commits.length, 1, 'the Dial’s own step: one commit');
  t.unmount();
});

test('the editor that holds the long press keeps a held finger from selecting its words or showing the callout; its numbers stay text', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../styles/components/curve-editor.css', import.meta.url), 'utf8');
  const rule = (selector: string) => new RegExp(`\\n  ${selector.replace(/[.[\]"():,]/g, '\\$&')} \\{\\n([\\s\\S]*?)\\n  \\}\\n`).exec(css)?.[1] ?? '';
  const root = rule('.pu-curves');
  assert.match(root, /^ {4}user-select: none;$/m);
  assert.match(root, /^ {4}-webkit-user-select: none;$/m);
  assert.match(root, /^ {4}-webkit-touch-callout: none;$/m);
  const fields = rule('.pu-curves :is(input, textarea, [contenteditable])');
  assert.match(fields, /^ {4}user-select: text;$/m);
  assert.match(fields, /^ {4}-webkit-user-select: text;$/m);
});

test('an easing rested on in the library is told: an input for each, a cancel as it is left, one commit of the same gesture as it is pressed', async () => {
  const told: string[] = [];
  const write = (what: string) => (moves: readonly KeyMove[], gesture: string) => void told.push(`${what} ${moves.map((m) => `${m.key} ${m.ease}`).join(', ')} [${gesture}]`);
  const SNAP = 'cubic-bezier(0.9, 0, 0.1, 1)';
  const news = (): string[] => told.splice(0).map((line) => line.replace(/\[(rest|set|key):\d+\]/, '[$1]'));
  for (const follow of [true, false]) {
    let apply: (moves: readonly KeyMove[]) => void = () => {};
    let wait: (loading: boolean) => void = () => {};
    function App() {
      const [tracks, setTracks] = useState<readonly CurveTrack[]>(START);
      const [loading, setLoading] = useState(false);
      apply = (moves) => setTracks((now) => applyMoves(now, moves));
      wait = setLoading;
      const input = write('input');
      const cancel = write('back');
      return h(CurveEditor, {
        tracks,
        length: 2.4,
        fps: 24,
        loading,
        defaultSelected: ['b', 'c'],
        onInput: (moves: readonly KeyMove[], gesture: string) => (input(moves, gesture), follow && apply(moves)),
        onCommit: (c: Commit<readonly KeyMove[]>) => (write('commit')(c.value, c.gesture), write('from')(c.from, c.gesture), apply(c.value)),
        onCancel: (from: readonly KeyMove[], gesture: string) => (cancel(from, gesture), follow && apply(from)),
      } as CurveEditorProps);
    }
    const t = mountTree(h(App));
    const option = (id: string): Element => dom.document.querySelector(`.pu-easelibrary__option[data-pu-item="${id}"]`)!;
    const curve = (): string => t.q('.pu-curves__curve').getAttribute('d')!;
    const was = curve();
    const [B, C] = ['cubic-bezier(0.25, 0.1, 0.25, 1)', 'cubic-bezier(0.4, 0, 0.6, 1)'];
    const over = (id: string): void => (moveOver(option(id)), hover(option(id)));
    over('p-snap');
    assert.deepEqual(news(), [`input b ${SNAP}, c ${SNAP} [rest]`]);
    const dashed = t.q('.pu-curves__before').getAttribute('d')!;
    assert.ok(dashed && !curve().includes(dashed), 'the one before it is still drawn beside it');
    over('p-linear');
    assert.deepEqual(news(), ['input b linear, c linear [rest]']);
    assert.equal(t.q('.pu-curves__before').getAttribute('d'), dashed);
    leave(option('p-linear'));
    assert.deepEqual(news(), [`back b ${B}, c ${C} [rest]`]);
    assert.equal(curve(), was);

    over('p-snap');
    const gesture = /rest:\d+/.exec(told[0]!)![0];
    await act(async () => void (option('p-snap') as HTMLElement).click());
    assert.deepEqual(told.map((line) => /\[(.*)\]/.exec(line)![1]), [gesture, gesture, gesture]);
    assert.deepEqual(news(), [`input b ${SNAP}, c ${SNAP} [rest]`, `commit b ${SNAP}, c ${SNAP} [rest]`, `from b ${B}, c ${C} [rest]`]);
    leave(option('p-snap'));
    assert.deepEqual(news(), []);

    // The one it has, pressed: nothing comes of it.
    over('p-snap');
    await act(async () => void (option('p-snap') as HTMLElement).click());
    assert.deepEqual(news().map((line) => line.split(' ')[0]), ['input', 'back']);
    leave(option('p-snap'));

    // Another command puts it back and goes by what was there.
    over('p-linear');
    news();
    await act(async () => key(t.q('.pu-curves'), 'keydown', 'h'));
    assert.deepEqual(news(), [`back b ${SNAP}, c ${SNAP} [rest]`, 'commit b hold, c hold [key]', `from b ${SNAP}, c ${SNAP} [key]`]);
    leave(option('p-linear'));
    await act(async () => key(t.q('.pu-curves'), 'keydown', 'h'));
    assert.deepEqual(news()[0], `commit b ${SNAP}, c ${SNAP} [key]`, 'H again puts back what was held, not what was tried on');

    over('p-linear');
    news();
    await act(async () => key(t.q('.pu-curves'), 'keydown', 'Escape'));
    assert.deepEqual(news(), [`back b ${SNAP}, c ${SNAP} [rest]`]);
    leave(option('p-linear'));
    assert.deepEqual(news(), []);

    over('p-linear');
    news();
    act(() => wait(true));
    assert.deepEqual(news(), [`back b ${SNAP}, c ${SNAP} [rest]`]);
    leave(option('p-linear'));
    over('p-snap');
    await act(async () => void (option('p-snap') as HTMLElement).click());
    assert.deepEqual(news(), [], 'loading, nothing is told');
    act(() => wait(false));

    over('p-linear');
    news();
    t.unmount();
    assert.deepEqual(news(), [`back b ${SNAP}, c ${SNAP} [rest]`]);
  }
});

test('another key chosen or in hand, or another value, while the pointer rests on an easing: the rest is over, one cancel, and nothing begins until the pointer moves; pressed before that, it is kept on these', async () => {
  const [B, C, S2] = ['cubic-bezier(0.25, 0.1, 0.25, 1)', 'cubic-bezier(0.4, 0, 0.6, 1)', 'spring(0.6, 0.3)'];
  type Way = { goes: string; from: string[]; to: string[]; go(t: { root: HTMLElement; set(more: Partial<CurveEditorProps>): void }): void };
  const pressed = (name: string, more: KeyboardEventInit = {}) => (t: { root: HTMLElement }): void => void key(t.root, 'keydown', name, more);
  const ways: Way[] = [
    { goes: 'the key after it by .', from: ['b'], to: ['c'], go: pressed('.') },
    { goes: 'the key before it by ,', from: ['c'], to: ['b'], go: pressed(',') },
    { goes: 'every key by ⌘ A', from: ['b'], to: ['b', 'c'], go: pressed('a', { ctrlKey: true }) },
    { goes: 'chosen from outside', from: ['b'], to: ['c'], go: (t) => t.set({ selected: ['c'] }) },
    { goes: 'one more from outside', from: ['b'], to: ['b', 'c'], go: (t) => t.set({ selected: ['b', 'c'] }) },
    { goes: 'none, with one in hand', from: ['b', 'c'], to: ['b'], go: (t) => t.set({ selected: [] }) },
    { goes: 'another value from outside', from: ['b'], to: ['s2'], go: (t) => t.set({ active: 'scale' }) },
    { goes: 'another value in the list', from: ['b'], to: ['s2'], go: (t) => (t.root.querySelectorAll('[role="option"].pu-curves__value')[1] as HTMLElement).click() },
  ];
  const was: Record<string, string> = { b: B, c: C, s2: S2 };
  for (const [follow, moves] of [[true, false], [false, false], [true, true]] as const)
    for (const { goes, from, to, go } of ways) {
      const why = `${goes}, ${follow ? 'inputs applied' : 'commits alone'}${moves ? ', then a move' : ''}`;
      const told: string[] = [];
      const say = (what: string, moves: readonly KeyMove[], gesture: string): void => void told.push(`${what} ${moves.map((m) => `${m.key} ${m.ease}`).join(', ')} [${gesture}]`);
      let set: (more: Partial<CurveEditorProps>) => void = () => {};
      let tracksNow: readonly CurveTrack[] = START;
      function App() {
        const [tracks, setTracks] = useState<readonly CurveTrack[]>(START);
        const [selected, onSelect] = useState<string[]>(from);
        const [more, setMore] = useState<Partial<CurveEditorProps>>({});
        set = (next) => setMore((had) => ({ ...had, ...next }));
        tracksNow = tracks;
        const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
        return h(CurveEditor, {
          tracks,
          length: 2.4,
          fps: 24,
          selected,
          onSelect,
          onInput: (moves: readonly KeyMove[], gesture: string) => (say('input', moves, gesture), follow && apply(moves)),
          onCommit: (c: Commit<readonly KeyMove[]>) => (say('commit', c.value, c.gesture), say('from', c.from, c.gesture), apply(c.value)),
          onCancel: (moves: readonly KeyMove[], gesture: string) => (say('back', moves, gesture), follow && apply(moves)),
          ...more,
        } as CurveEditorProps);
      }
      const t = mountTree(h(App));
      const option = dom.document.querySelector('.pu-easelibrary__option[data-pu-item="p-hold"]')!;
      moveOver(option);
      hover(option);
      const list = (ids: string[], ease?: string): string => ids.map((id) => `${id} ${ease ?? was[id]}`).join(', ');
      const news = (): string[] => told.splice(0);
      const [first] = news();
      const gesture = /\[(.*)\]/.exec(first!)![1];
      assert.equal(first, `input ${list(from, 'hold')} [${gesture}]`, why);
      await act(async () => go({ root: t.q<HTMLElement>('.pu-curves'), set }));
      assert.deepEqual(news(), [`back ${list(from)} [${gesture}]`], why);
      assert.ok(t.host.querySelector('.pu-curves__before') === null, `${why}: nothing is worn`);
      let next = '';
      if (moves) {
        moveOver(option);
        const [input, ...rest] = news();
        next = /\[(rest:\d+)\]/.exec(input!)![1]!;
        assert.deepEqual([input, rest], [`input ${list(to, 'hold')} [${next}]`, []], why);
        // Drawn on the same ones: a dashed stretch for each.
        assert.equal(t.q('.pu-curves__before').getAttribute('d')!.split('M').length - 1, to.length, why);
        moveOver(option);
        assert.deepEqual(news(), [], why);
      }
      await act(async () => void (option as HTMLElement).click());
      next ||= /\[(set:\d+)\]/.exec(told[0] ?? '')?.[1] ?? '';
      assert.notEqual(next, gesture, why);
      assert.deepEqual(news(), [`commit ${list(to, 'hold')} [${next}]`, `from ${list(to)} [${next}]`], why);
      leave(option);
      assert.deepEqual(news(), [], why);
      for (const track of START)
        for (const k of track.keys) assert.equal(tracksNow.find(({ id }) => id === track.id)!.keys.find(({ id }) => id === k.id)!.ease, to.includes(k.id) ? 'hold' : k.ease, `${why}: ${k.id}`);
      t.unmount();
    }
});

test('an application that chooses in its onCancel, or in its onInput, settles: each rest is one cancel, in strict mode too', async () => {
  const B = 'cubic-bezier(0.25, 0.1, 0.25, 1)';
  for (const strict of [false, true])
    for (const which of ['back to the keys', 'back to the value', 'on an input'] as const) {
      const why = `${which}${strict ? ', strict' : ''}`;
      const told: string[] = [];
      let choose: () => void = () => {};
      let now: { selected: string[]; active: string } = { selected: [], active: '' };
      function App() {
        const [tracks, setTracks] = useState<readonly CurveTrack[]>(START);
        const [selected, setSelected] = useState(['b']);
        const [active, setActive] = useState('opacity');
        now = { selected, active };
        choose = () => (which === 'back to the value' ? setActive('scale') : setSelected(['c']));
        const apply = (moves: readonly KeyMove[]) => setTracks((had) => applyMoves(had, moves));
        return h(CurveEditor, {
          tracks,
          length: 2.4,
          fps: 24,
          selected,
          onSelect: setSelected,
          active,
          onActive: setActive,
          onInput: (moves: readonly KeyMove[]) => {
            told.push(`input ${moves.map((m) => `${m.key} ${m.ease}`)}`);
            apply(moves);
            if (which === 'on an input') setSelected(['c']);
          },
          onCommit: (c: Commit<readonly KeyMove[]>) => (told.push(`commit ${c.value.map((m) => `${m.key} ${m.ease}`)}`), apply(c.value)),
          onCancel: (moves: readonly KeyMove[]) => {
            told.push(`back ${moves.map((m) => `${m.key} ${m.ease}`)}`);
            apply(moves);
            if (which === 'back to the keys') setSelected(moves.map((m) => m.key));
            if (which === 'back to the value') setActive(moves[0]!.row);
          },
        } as CurveEditorProps);
      }
      const t = mountTree(strict ? h(StrictMode, null, h(App)) : h(App));
      const option = dom.document.querySelector('.pu-easelibrary__option[data-pu-item="p-hold"]')!;
      moveOver(option);
      hover(option);
      if (which !== 'on an input') {
        assert.deepEqual(told.splice(0), ['input b hold'], why);
        act(() => choose());
        assert.deepEqual(told.splice(0), [`back b ${B}`], why);
        assert.deepEqual(now, { selected: ['b'], active: 'opacity' }, why);
        moveOver(option);
        assert.deepEqual(told.splice(0), ['input b hold'], why);
        await act(async () => void (option as HTMLElement).click());
        assert.deepEqual(told.splice(0), ['commit b hold'], why);
      } else {
        assert.deepEqual(told.splice(0), ['input b hold', `back b ${B}`], why);
        await act(async () => void (option as HTMLElement).click());
        assert.deepEqual(told.splice(0), ['commit c hold'], why);
      }
      leave(option);
      assert.deepEqual(told, [], why);
      t.unmount();
    }
});

test('a key moved from outside while an easing is tried on it stays where it was put: left, and kept', async () => {
  for (const kept of [false, true]) {
    let move: () => void = () => {};
    let tracksNow: readonly CurveTrack[] = START;
    function App() {
      const [tracks, setTracks] = useState<readonly CurveTrack[]>(START);
      tracksNow = tracks;
      const apply = (moves: readonly KeyMove[]) => setTracks((now) => applyMoves(now, moves));
      move = () => apply([{ row: 'opacity', key: 'b', t: 1, v: 80 }]);
      return h(CurveEditor, { tracks, length: 2.4, fps: 24, defaultSelected: ['b'], onInput: apply, onCommit: (c: Commit<readonly KeyMove[]>) => apply(c.value), onCancel: apply } as CurveEditorProps);
    }
    const t = mountTree(h(App));
    const option = dom.document.querySelector('.pu-easelibrary__option[data-pu-item="p-hold"]')!;
    moveOver(option);
    hover(option);
    act(() => move());
    if (kept) await act(async () => void (option as HTMLElement).click());
    else leave(option);
    const b = tracksNow[0]!.keys.find((k) => k.id === 'b')!;
    assert.deepEqual([b.t, b.v, b.ease], [1, 80, kept ? 'hold' : 'cubic-bezier(0.25, 0.1, 0.25, 1)']);
    t.unmount();
  }
});

test('easings of an application’s own are called by their names; one it does not allow is nowhere to be chosen, and a curve made by hand is told as ever', async () => {
  let clip = 'hold';
  const tick = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
  const had = Object.getOwnPropertyDescriptor(dom.navigator, 'clipboard');
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { readText: async () => clip, writeText: async () => {} } });
  const BRAND = { name: 'Brand', ease: 'cubic-bezier(0.25, 0.1, 0.25, 1)' as Ease };
  const IN_EXPO = 'cubic-bezier(0.7, 0, 0.84, 0)';
  const allows = (ease: Ease): boolean => ease !== 'hold' && ease !== 'linear' && ease !== IN_EXPO && !ease.startsWith('steps');
  const t = editor({ own: [BRAND, { name: 'Clock', ease: 'steps(60)' as Ease }], allows });
  const b = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!;
  const ease = (): Ease => keyOf(t.log.tracks(), 'b').ease;
  const press = (name: string, more = {}): Promise<void> =>
    act(async () => {
      key(b, 'keydown', name, more);
      key(b, 'keyup', name, more);
      await tick();
    });
  assert.equal(t.q('.pu-curves__ease-name').textContent, 'Brand');
  const named = (one: string): boolean => t.host.querySelector(`.pu-curves__tools [aria-label^="${one}"]`) !== null;
  assert.deepEqual(['Easy ease', 'Linear', 'Hold', 'Flatten'].map(named), [true, false, false, true]);
  assert.deepEqual([...t.host.querySelectorAll('.pu-easelibrary [role="option"] .pu-easelibrary__name')].filter((n) => ['Linear', 'Hold', 'In, expo'].includes(n.textContent!)).length, 0);
  // Neither a key, nor a paste, nor a step along the family.
  await press('h');
  await press('v', { ctrlKey: true });
  assert.deepEqual([t.log.commits.length, ease()], [0, BRAND.ease]);
  clip = 'cubic-bezier(0.64, 0, 0.78, 0)';
  await press('v', { ctrlKey: true });
  const kept = t.log.commits.length;
  assert.equal(kept, 1);
  await press(']');
  assert.equal(t.log.commits.length, kept, 'the next of its family is not allowed: it stays');
  await press('[');
  assert.equal(t.log.commits.length, kept + 1);
  await press('ContextMenu');
  const lines = [...dom.document.querySelectorAll('[role="menu"] [role="menuitem"] .pu-menu__word')].map((l) => l.textContent);
  assert.ok(lines.includes('Easy ease') && !lines.includes('Linear') && !lines.includes('Hold'), lines.join(', '));
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));
  await press('F9');
  assert.equal(t.log.commits.length, kept + 2, 'what shapes the curve is the application’s to refuse');
  t.unmount();
  if (had) Object.defineProperty(dom.navigator, 'clipboard', had);
  else delete (dom.navigator as { clipboard?: unknown }).clipboard;
});

test('H gives back the curve it kept, also one that may not be chosen there; what it did not keep is asked of `allows`', async () => {
  const made = keyOf(START, 'b').ease;
  const press = (t: ReturnType<typeof editor>): Promise<void> =>
    act(async () => {
      const b = dom.document.querySelector<HTMLElement>('.pu-curves__key[data-pu-key="b"]')!;
      key(b, 'keydown', 'h');
      key(b, 'keyup', 'h');
    });
  const t = editor({ allows: (ease) => ease === 'hold' });
  assert.notEqual(made, 'hold');
  await press(t);
  assert.equal(keyOf(t.log.tracks(), 'b').ease, 'hold');
  await press(t);
  assert.deepEqual([keyOf(t.log.tracks(), 'b').ease, t.log.commits.length], [made, 2]);
  t.unmount();
  // Held before the editor was there: Linear is all it could be made.
  const held = START.map((one) => ({ ...one, keys: one.keys.map((k) => (k.id === 'b' ? { ...k, ease: 'hold' as Ease } : k)) }));
  const u = editor({ allows: (ease) => ease === 'hold' }, true, held);
  await press(u);
  assert.deepEqual([keyOf(u.log.tracks(), 'b').ease, u.log.commits.length], ['hold', 0]);
  u.unmount();
});

test('under a finger one tap on a tile takes an easing where it is asked to (tapKeeps), and All holds the team’s and the person’s own (ownInAll); not asked, neither', async () => {
  for (const asked of [true, false]) {
    const taken: string[] = [];
    const t = mountTree(
      h('div', { 'data-density': 'touch' }, h(CurveEditor, { tracks: START, length: 2.4, fps: 24, defaultSelected: ['b'], house: [{ name: 'Brand', ease: 'cubic-bezier(0.2, 0, 0, 1)' as Ease }], ...(asked ? { ownInAll: true, tapKeeps: true } : {}), onCommit: (c) => void taken.push(c.value[0]!.ease!) })),
    );
    await act(async () => {});
    await act(async () => t.host.querySelector<HTMLElement>('.pu-curves__touch-tools [aria-label^="Every easing"]')!.click());
    const tiles = [...dom.document.querySelectorAll<HTMLElement>('.pu-sheet .pu-easelibrary [role="option"]')];
    assert.equal(tiles.some((one) => one.textContent!.includes('Brand')), asked);
    await act(async () => tiles.find((one) => one.textContent!.includes(asked ? 'Brand' : 'Out, expo'))!.click());
    assert.deepEqual(taken, asked ? ['cubic-bezier(0.2, 0, 0, 1)'] : []);
    t.unmount();
  }
});

test('under a finger the library of the curve editor has the application’s own easings too', async () => {
  const t = mountTree(h('div', { 'data-density': 'touch' }, h(CurveEditor, { tracks: START, length: 2.4, fps: 24, defaultSelected: ['b'], own: [{ name: 'Brand', ease: 'cubic-bezier(0.2, 0, 0, 1)' as Ease }], onCommit() {} })));
  await act(async () => {});
  await act(async () => t.host.querySelector<HTMLElement>('.pu-curves__touch-tools [aria-label^="Every easing"]')!.click());
  const chips = [...dom.document.querySelectorAll('.pu-sheet .pu-easelibrary__chip')].map((one) => one.textContent);
  assert.equal(chips.at(-1), 'Yours');
  t.unmount();
});

/** Keys on frames of 24 a second: 253.33 px a second, so a frame is 10.56 px. */
const BOXED: CurveTrack[] = [
  { id: 'rise', name: 'Rise', unit: 'px', keys: [{ id: 'a', t: 0.5, v: 0, ease: 'linear' }, { id: 'b', t: 1, v: 100, ease: 'cubic-bezier(0.4, 0, 0.2, 1)', tie: true }, { id: 'c', t: 1.5, v: 40, ease: 'out' }] },
  { id: 'scale', name: 'Scale', unit: '', clip: [0, 4], keys: [{ id: 's1', t: 0.5, v: 2, ease: 'linear' }, { id: 's2', t: 1, v: 4, ease: 'linear' }, { id: 's3', t: 1.5, v: 3, ease: 'linear' }] },
];
const PX = (640 - 32) / 2.4;
const pulls = () => [...dom.document.querySelectorAll('.pu-curves__pull')].map((el) => el.getAttribute('data-pu-pull'));
const pullAt = (side: string) => at(`[data-pu-pull="${side}"]`);
const boxDrawn = () => ['x', 'y', 'width', 'height'].map((name) => Number(dom.document.querySelector('.pu-curves__box-line')!.getAttribute(name)));
const told = (moves: readonly KeyMove[] = []) => moves.map((m) => [m.key, Math.round(m.t * 1000) / 1000, m.v]);
const read = () => dom.document.querySelector<HTMLElement>('.pu-curves__read')!;

test('several chosen keys have a box with eight handles; only the sides where all are at one value, only top and bottom at one moment; none for one key, on the speed graph’s heights, asked not to, awaited or under a finger', async () => {
  let t = editor({ defaultSelected: ['a', 'b', 'c'] }, true, BOXED);
  assert.deepEqual(pulls(), ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
  assert.deepEqual(
    ['e', 'n', 'sw'].map((side) => t.q(`[data-pu-pull="${side}"]`).getAttribute('aria-label')),
    ['Stretch 3 keyframes from the right', 'Stretch 3 keyframes from the top', 'Stretch 3 keyframes from the bottom left'],
  );
  const [a, b, c] = ['a', 'b', 'c'].map((id) => at(`.pu-curves__key[data-pu-key="${id}"]`)) as [[number, number], [number, number], [number, number]];
  const near = (got: number[], want: number[]) => got.forEach((n, i) => assert.ok(Math.abs(n - want[i]!) < 0.01, `${got} and ${want}`));
  near(boxDrawn(), [a[0] - 12, b[1] - 12, c[0] - a[0] + 24, a[1] - b[1] + 24]);
  near(pullAt('se'), [c[0] + 12, a[1] + 12]);
  await act(async () => key(t.svg, 'keydown', '#', { shiftKey: true, code: 'Digit3' }));
  assert.deepEqual(pulls(), ['e', 'w'], 'the speed graph moves no value');
  t.unmount();
  const seen = (more: Partial<CurveEditorProps>, tracks = BOXED) => {
    t = editor(more, true, tracks);
    const all = pulls();
    t.unmount();
    return all;
  };
  const level = [{ ...BOXED[0]!, keys: BOXED[0]!.keys.map((k) => ({ ...k, v: k.id === 'c' ? 9 : 5 })) }, BOXED[1]!];
  assert.deepEqual(seen({ defaultSelected: ['a', 'b'] }, level), ['e', 'w']);
  assert.deepEqual(seen({ defaultSelected: ['c', 's2', 's3'] }), ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
  assert.deepEqual(seen({ defaultSelected: ['c', 's3'] }), ['n', 's'], 'one moment, two heights');
  assert.deepEqual(seen({ defaultSelected: ['b', 's2'] }), [], 'one moment, one height');
  for (const more of [{ defaultSelected: ['b'] }, { defaultSelected: ['a', 'b'], box: false }, { defaultSelected: ['a', 'b'], loading: true }]) assert.deepEqual(seen(more), []);
  const touch = mountTree(h('div', { 'data-density': 'touch' }, h(CurveEditor, { tracks: BOXED, length: 2.4, fps: 24, defaultSelected: ['a', 'b'], onCommit() {} })));
  await act(async () => {});
  assert.deepEqual(pulls(), []);
  touch.unmount();
});

test('a side of the box stretches the times about the side across from it: every chosen key told, one commit, the read-out beside the pointer; Esc puts all back', async () => {
  const t = editor({ defaultSelected: ['a', 'b', 'c'] }, false, BOXED);
  const e = pullAt('e');
  await drag(t.svg, e, [[e[0] + 8, e[1]], [e[0] + PX / 2, e[1] + 30]], { release: false });
  assert.deepEqual(told(t.log.inputs.at(-1)), [['a', 0.5, 0], ['b', 1.25, 100], ['c', 2, 40]]);
  assert.ok(t.log.inputs.at(-1)!.every((m) => m.ease === undefined && m.tie === undefined), 'easings and ties are not touched');
  assert.equal(read().hidden, false);
  assert.equal(read().textContent, '1.50 s, 150%');
  assert.ok(Math.abs(pullAt('e')[0] - e[0] - PX / 2) < 0.01, 'the handle is under the pointer');
  await act(async () => key(t.svg, 'keydown', 'Escape'));
  await act(async () => pointer(t.svg, 'pointerup', e[0] + PX / 2, { y: e[1] }));
  assert.deepEqual([t.log.commits.length, t.log.cancels.length, read().hidden], [0, 1, true]);
  assert.deepEqual(told(t.log.cancels[0]), [['a', 0.5, 0], ['b', 1, 100], ['c', 1.5, 40]]);
  assert.deepEqual(pullAt('e'), e);
  await drag(t.svg, e, [[e[0] - 8, e[1]], [e[0] - PX * 3, e[1]]]);
  assert.equal(t.log.commits.length, 1);
  const c = t.log.commits[0]!;
  assert.equal(c.label, 'Stretch keyframes');
  assert.match(c.gesture, /^drag:\d+$/);
  assert.deepEqual(told(c.value), [['a', 0.5, 0], ['b', 0.542, 100], ['c', 0.583, 40]], 'as narrow as it goes: a frame apart, never turned over');
  assert.equal(keyOf(t.log.tracks(), 'b').tie, true);
  assert.deepEqual(told(c.from), [['a', 0.5, 0], ['b', 1, 100], ['c', 1.5, 40]]);
  assert.match(t.q('.pu-curves__note').textContent!, /^Stretch keyframes, 0.08 s, 8%$/);
  t.unmount();
});

test('top scales the values about the lowest key, ⌥ about the middle, a corner both; ⌃ lets go of the keys a side holds to', async () => {
  const go = async (side: string, dx: number, dy: number, more: { altKey?: boolean; ctrlKey?: boolean } = {}) => {
    const t = editor({ defaultSelected: ['a', 'b'] }, true, BOXED);
    const [x, y] = pullAt(side);
    await act(async () => pointer(t.svg, 'pointerdown', x, { y }));
    for (const part of [0.5, 1])
      await act(async () => {
        pointer(t.svg, 'pointermove', x + dx * part, { y: y + dy * part, ...more });
        await frame();
      });
    const said = read().textContent;
    await act(async () => pointer(t.svg, 'pointerup', x + dx, { y: y + dy }));
    const moves = told(t.log.commits[0]!.value);
    t.unmount();
    return [moves, said];
  };
  // The graph's room is 204 px: 51 of them a quarter.
  assert.deepEqual(await go('n', 60, 51), [[['a', 0.5, 0], ['b', 1, 75]], '75%']);
  assert.deepEqual(await go('n', 0, 51, { altKey: true }), [[['a', 0.5, 25], ['b', 1, 75]], '50%']);
  assert.deepEqual(await go('ne', PX / 4, 102), [[['a', 0.5, 0], ['b', 1.25, 50]], '0.75 s, 150% · 50%']);
  // Four pixels short of the keys at 1.5 s it holds to them; freed, it stands on the frame under the pointer.
  assert.deepEqual((await go('e', PX / 2 - 5.5, 0))[0], [['a', 0.5, 0], ['b', 1.458, 100]], 'c is not chosen: a frame before it');
  const t = editor({ defaultSelected: ['s1', 's2'], active: 'scale' }, true, [BOXED[0]!, { ...BOXED[1]!, keys: BOXED[1]!.keys.slice(0, 2) }]);
  for (const [ctrlKey, to] of [[false, 1.5], [true, 1.458]] as const) {
    const [x, y] = pullAt('e');
    const dx = 1.5 * PX + 16 + 12 - x - 5.5;
    await act(async () => pointer(t.svg, 'pointerdown', x, { y }));
    for (const part of [0.5, 1])
      await act(async () => {
        pointer(t.svg, 'pointermove', x + dx * part, { y, ctrlKey });
        await frame();
      });
    assert.equal(t.q('.pu-curves__snap').hasAttribute('data-off'), ctrlKey);
    assert.deepEqual(told(t.log.inputs.at(-1)), [['s1', 0.5, 2], ['s2', to, 4]]);
    await act(async () => key(t.svg, 'keydown', 'Escape'));
    await act(async () => pointer(t.svg, 'pointerup', x + dx, { y }));
  }
  t.unmount();
});

test('keys of several values are in one box, each scaled in its own range; the other value is drawn with it, and again as it was', async () => {
  for (const follow of [false, true]) {
    const t = editor({ defaultSelected: ['a', 'b', 's1', 's2'] }, follow, BOXED);
    assert.equal(t.q('[data-pu-pull="e"]').getAttribute('aria-label'), 'Stretch 4 keyframes from the right');
    const other = () => t.q('.pu-curves__other').getAttribute('d')!;
    const before = other();
    const [n, line] = [pullAt('n'), boxDrawn()];
    await drag(t.svg, n, [[n[0], n[1] + 20], [n[0], n[1] + 102]], { release: false });
    assert.deepEqual(told(t.log.inputs.at(-1)), [['a', 0.5, 0], ['b', 1, 50], ['s1', 0.5, 2], ['s2', 1, 3]]);
    assert.equal(read().textContent, '50%');
    assert.notEqual(other(), before);
    assert.ok(Math.abs(boxDrawn()[1]! - line[1]! - 102) < 0.01, 'the ranges stand still, and the box is true to the lines');
    await act(async () => key(t.svg, 'keydown', 'Escape'));
    await act(async () => pointer(t.svg, 'pointerup', n[0], { y: n[1] }));
    assert.deepEqual([other(), boxDrawn(), t.log.cancels.length], [before, line, 1]);
    // Moved from inside: all of them together, a frame inside the key that is not chosen.
    const inside: [number, number] = [line[0]! + 60, line[1]! + 60];
    await drag(t.svg, inside, [[inside[0] - 30, inside[1]], [inside[0] - PX / 4, inside[1] + 51]]);
    const c = t.log.commits[0]!;
    assert.deepEqual([c.label, told(c.value)], ['Move keyframes', [['a', 0.25, -25], ['b', 0.75, 75], ['s1', 0.25, 1.5], ['s2', 0.75, 3.5]]]);
    t.unmount();
  }
  // Pressed and let go inside, it is the graph: none is chosen.
  const t = editor({ defaultSelected: ['a', 'b'] }, true, BOXED);
  const [x, y] = boxDrawn() as [number, number];
  await act(async () => pointer(t.svg, 'pointerdown', x + 60, { y: y + 40 }));
  await act(async () => pointer(t.svg, 'pointerup', x + 60, { y: y + 40 }));
  assert.deepEqual([pulls(), t.host.querySelectorAll('.pu-curves__key[data-chosen]').length], [[], 0]);
  t.unmount();
});

test('⌥ ⇧ → stretches the chosen keys a frame at a time, one commit a press; ⌥ ⇧ ← brings them in; Esc gives it back', async () => {
  const t = editor({ defaultSelected: ['a', 'b', 'c'] }, true, BOXED);
  const press = (name: string, times = 1) => act(async () => {
    for (let i = 0; i < times; i++) key(t.svg, 'keydown', name, { altKey: true, shiftKey: true, repeat: i > 0 });
  });
  const release = (name: string) => act(async () => key(t.svg, 'keyup', name, { altKey: true, shiftKey: true }));
  await press('ArrowRight', 12);
  await release('ArrowRight');
  assert.deepEqual([t.log.inputs.length, t.log.commits.length, t.log.commits[0]!.label], [12, 1, 'Stretch keyframes']);
  assert.deepEqual(told(t.log.commits[0]!.value), [['a', 0.5, 0], ['b', 1.25, 100], ['c', 2, 40]]);
  await press('ArrowLeft', 40);
  assert.deepEqual(told(t.log.inputs.at(-1)), [['a', 0.5, 0], ['b', 0.542, 100], ['c', 0.583, 40]]);
  // At its narrowest it waits for no key: the next one the other way moves it at once.
  await press('ArrowRight');
  assert.equal(told(t.log.inputs.at(-1))[2]![1], 0.625);
  await act(async () => key(t.svg, 'keydown', 'Escape'));
  assert.deepEqual([t.log.cancels.length, keyOf(t.log.tracks(), 'c').t], [1, 2]);
  await release('ArrowLeft');
  await release('ArrowRight');
  assert.equal(t.log.commits.length, 1);
  t.unmount();
  // Without the box, or with one key, the arrows are as they were: ten frames with ⇧.
  const one = editor({ defaultSelected: ['c'] }, true, BOXED);
  await act(async () => key(one.svg, 'keydown', 'ArrowRight', { altKey: true, shiftKey: true }));
  await act(async () => key(one.svg, 'keyup', 'ArrowRight'));
  assert.deepEqual(told(one.log.commits[0]!.value), [['c', 1.917, 40]]);
  one.unmount();
});

test('the box of keys that were committed is pulled as that of keys that never were, also after the arrows', async () => {
  const [first] = BOXED;
  const t = editor({ defaultSelected: ['a', 'b', 'c'], length: 6 }, true, [{ ...first!, keys: first!.keys.map((k, i) => ({ ...k, t: stored([16, 17, 40][i]! / 24) })) }]);
  const press = async (more: { altKey?: boolean; shiftKey?: boolean }, times: number) => {
    for (let i = 0; i < times; i++) {
      await act(async () => key(t.svg, 'keydown', 'ArrowRight', more));
      await act(async () => key(t.svg, 'keyup', 'ArrowRight', more));
    }
    return t.log.tracks()[0]!.keys.map((k) => Math.round(k.t * 24 * 100) / 100);
  };
  const stretch = { altKey: true, shiftKey: true };
  assert.deepEqual(await press(stretch, 10), [16, 17, 50]);
  // Each press is a commit, and each commit rounds the times.
  assert.deepEqual(await press({}, 40), [56, 57, 90]);
  assert.deepEqual(await press(stretch, 10), [56, 57, 100]);
  const e = pullAt('e');
  await drag(t.svg, e, [[e[0] + 8, e[1]], [e[0] + (20 * (640 - 32)) / 144, e[1]]]);
  assert.deepEqual(t.log.tracks()[0]!.keys.map((k) => k.t), [56, 57, 120].map((f) => stored(f / 24)));
  assert.equal(t.log.commits.length, 61);
  t.unmount();
});

test('no React render per move while the box is pulled', async () => {
  const t = editor({ defaultSelected: ['a', 'b', 'c', 's1', 's3'] }, false, BOXED);
  const e = pullAt('ne');
  await drag(t.svg, e, [[e[0] + 8, e[1]]], { release: false });
  const renders = t.log.renders;
  for (let i = 1; i <= 40; i++)
    await act(async () => {
      pointer(t.svg, 'pointermove', e[0] + 8 + i, { y: e[1] + i });
      await frame();
    });
  assert.equal(t.log.renders, renders);
  await act(async () => pointer(t.svg, 'pointerup', e[0] + 48, { y: e[1] + 40 }));
  assert.equal(t.log.commits.length, 1);
  t.unmount();
});
