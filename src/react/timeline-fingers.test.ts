// Fingers on the timeline that are no drag of a thing: one held until its menu opens, and a second one landing; and a
// mouse's other button. What the first had begun is over then, with nothing told of it and nothing left of it.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount, rightClick, wait } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { Beats } from './beats.ts';
import type { TimelineRow } from './timeline-context.ts';
import { Timeline, type TimelineProps } from './timeline.ts';

afterEach(cleanup);

const LENGTH = 4;
const PPS = (760 - 24) / LENGTH;
const xAt = (t: number): number => 200 + 12 + t * PPS;
const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5 },
  { kind: 'track', id: 'opacity', name: 'Opacity', depth: 1, keys: [{ id: 'a', t: 1, v: 0, ease: 'linear' }, { id: 'b', t: 2, v: 0, ease: 'linear' }] },
];
const touch = { pointerType: 'touch' };

function editor(selected: string[], extra: Partial<TimelineProps> = {}, beside: ReactNode = null) {
  const told: string[] = [];
  const Editor = () => {
    const [chosen, setChosen] = useState(selected);
    const [time, setTime] = useState(0.5);
    return h(
      Timeline,
      {
        length: LENGTH,
        fps: 24,
        time,
        onTime: (t, how) => {
          told.push(`time ${t} ${how}`);
          setTime(t);
        },
        rows: ROWS,
        selected: chosen,
        onSelect: setChosen,
        onKeysInput: () => void told.push('keys input'),
        onKeysCommit: () => void told.push('keys'),
        onBarInput: () => void told.push('bar input'),
        onBarCommit: () => void told.push('bar'),
        ...extra,
      },
      h(Timeline.Ruler),
      h(Timeline.Playhead),
      beside,
      h('button', { type: 'button', 'data-away': '', onClick: () => setTime(3) }, 'to 3'),
    );
  };
  return { m: mount(h(Editor)), told };
}
const sheets = (): number => dom.document.querySelectorAll('[data-pu-keypopover]').length;
const lines = (): number => dom.document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]').length;
const flag = (m: ReturnType<typeof mount>): string | null => m.find('[data-pu-flag]')!.textContent;
const move = (x: number): Promise<void> =>
  act(async () => {
    pointer(dom, 'pointermove', x, touch);
    await frame();
  });

test('a finger held on what is chosen opens its menu and nothing else: not its sheet as it lifts, nor a drag beneath the menu', async () => {
  for (const [what, x] of [['[data-pu-key="a"]', xAt(1)], ['[data-pu-bar="title"]', xAt(0.75)]] as const) {
    for (const travel of [0, 40]) {
      const { m, told } = editor(['a', 'title']);
      await act(async () => pointer(m.find(what)!, 'pointerdown', x, touch));
      await wait(480);
      assert.ok(lines() > 0, `${what}: its menu`);
      if (travel)
        for (const by of [12, travel])
          await act(async () => {
            pointer(dom, 'pointermove', x + by, touch);
            await frame();
          });
      await act(async () => pointer(dom, 'pointerup', x + travel, touch));
      assert.equal(sheets(), 0, `${what}: no sheet over the menu`);
      assert.deepEqual(told, [], `${what}: nothing told`);
      assert.ok(lines() > 0, 'the menu stays');
      m.unmount();
    }
  }
});

test('a finger held on the ruler opens its menu as a right click does: the playhead is where it was', async () => {
  const { m, told } = editor([]);
  const ruler = m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(2), touch));
  assert.equal(flag(m), '2.00', 'the press scrubs');
  await wait(480);
  assert.ok(lines() > 0);
  assert.equal(flag(m), '0.50');
  await act(async () => pointer(dom, 'pointerup', xAt(2), touch));
  assert.deepEqual(told, []);
  assert.equal(m.find('.pu-timeline')!.hasAttribute('data-scrub'), false);
});

test('a finger held on the ruler wavers by a pixel or two and still opens its menu; past four it is a scrub; a mouse’s begins with its first', async (t) => {
  // The hold is timed by the test, not by how late the machine is.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const held = (): Promise<void> => act(async () => t.mock.timers.tick(480));
  const inputs: number[] = [];
  const { m, told } = editor([], { onTimeInput: (t) => void inputs.push(Math.round(t * 1000) / 1000) });
  const ruler = m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(2), touch));
  await move(xAt(2) + 1);
  await move(xAt(2) + 3);
  assert.deepEqual(inputs, [2], 'under the finger from the press on, and still there');
  await held();
  assert.ok(lines() > 0);
  assert.equal(flag(m), '0.50');
  await move(xAt(2) + 40);
  await act(async () => pointer(dom, 'pointerup', xAt(2) + 40, touch));
  assert.deepEqual(told, []);
  assert.equal(flag(m), '0.50');
  await act(async () => key(dom.document.activeElement!, 'keydown', 'Escape'));

  inputs.length = 0;
  await act(async () => pointer(ruler, 'pointerdown', xAt(1), touch));
  await move(xAt(1) + 4);
  await held();
  await move(xAt(1.5));
  await act(async () => pointer(dom, 'pointerup', xAt(1.5), touch));
  assert.deepEqual(inputs.slice(0, 2), [1, Math.round((1 + 4 / PPS) * 1000) / 1000]);
  assert.equal(told.at(-1), 'time 1.5 scrub');

  inputs.length = 0;
  await act(async () => pointer(ruler, 'pointerdown', xAt(1)));
  await act(async () => {
    pointer(dom, 'pointermove', xAt(1) + 1);
    await frame();
  });
  assert.equal(inputs.length, 2);
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 1));
});

test('a mouse’s other button in the middle of a drag opens the menu, and the drag is taken back by its own cancel', async () => {
  const heard: string[] = [];
  const { m, told } = editor(['a'], { onKeysInput: (_moves, gesture) => void heard.push(`input ${gesture}`), onKeysCancel: (_from, gesture) => void heard.push(`cancel ${gesture}`) });
  const a = m.find('[data-pu-key="a"]')!;
  const to = (x: number): Promise<void> =>
    act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  await act(async () => pointer(a, 'pointerdown', xAt(1)));
  await to(xAt(1) + 20);
  await to(xAt(1) + 40);
  const name = heard.at(-1)!.replace('input ', '');
  assert.match(name, /^drag:/);
  rightClick(a, xAt(1) + 40);
  assert.ok(lines() > 0);
  await to(xAt(1) + 60);
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 60));
  assert.deepEqual(heard.slice(-2), [`input ${name}`, `cancel ${name}`]);
  assert.equal(m.all('[data-dragging]').length, 0);
  assert.deepEqual(told, []);
});

test('a second finger landing on a scrub that has not moved ends it, and the playhead follows the time given again', async () => {
  const { m, told } = editor([]);
  const ruler = m.find('.pu-timeline__ruler')!;
  await act(async () => pointer(ruler, 'pointerdown', xAt(2), touch));
  await act(async () => pointer(ruler, 'pointerdown', xAt(3), { ...touch, pointerId: 2 }));
  assert.equal(m.find('.pu-timeline')!.hasAttribute('data-scrub'), false);
  await act(async () => pointer(dom, 'pointerup', xAt(3), { ...touch, pointerId: 2 }));
  await act(async () => pointer(dom, 'pointerup', xAt(2), touch));
  assert.deepEqual(told, []);
  assert.equal(flag(m), '0.50');
  act(() => m.find('[data-away]')!.click());
  assert.equal(flag(m), '3.00');
});

test('a press on the ruler that comes to nothing leaves nothing of itself: neither the playhead, nor the line it held to, nor a deaf ear', async () => {
  const mouse = {};
  const ways: [string, object, () => void][] = [
    ['the pointer taken back', touch, () => pointer(dom, 'pointercancel', xAt(2), touch)],
    ['a finger elsewhere on the page', touch, () => pointer(dom.document.body, 'pointerdown', 20, { ...touch, pointerId: 2 })],
    ['the window left', mouse, () => void dom.dispatchEvent(new dom.Event('blur'))],
  ];
  for (const [what, how, goes] of ways) {
    const { m, told } = editor([], {}, h(Beats, { tempo: { bpm: 60 } }));
    const root = m.find('.pu-timeline')!;
    const held = (): string => m.find('.pu-timeline__guide')!.style.getPropertyValue('--pu-timeline-guide-on');
    await act(async () => pointer(m.find('.pu-timeline__ruler')!, 'pointerdown', xAt(2) + 2, how));
    assert.deepEqual([flag(m), held()], ['2.00', '1'], 'the press scrubs, and holds to the beat');
    await act(async () => goes());
    assert.deepEqual([flag(m), held(), root.hasAttribute('data-scrub')], ['0.50', '0', false], what);
    await act(async () => pointer(dom, 'pointerup', xAt(2) + 2, how));
    await act(async () => pointer(dom, 'pointerup', 20, { ...touch, pointerId: 2 }));
    assert.deepEqual(told, []);
    act(() => m.find('[data-away]')!.click());
    assert.equal(flag(m), '3.00', 'it follows the time given again');
    m.unmount();
  }
});

test('a drag that something refuses is over with its press: the peek line comes back to the mouse', async () => {
  const locked: TimelineRow[] = [{ kind: 'bar', id: 'title', name: 'Title', from: 0.5, to: 1.5, locked: true }, ROWS[1]!];
  const { m, told } = editor([], { rows: locked });
  const root = m.find('.pu-timeline')!;
  const over = async (x: number, buttons: number): Promise<void> =>
    act(async () => {
      pointer(m.find('[data-pu-lane="opacity"]')!, 'pointermove', x, { buttons });
      await frame();
    });
  await over(xAt(2), 0);
  assert.ok(root.hasAttribute('data-peek'));
  await act(async () => pointer(m.find('[data-pu-bar="title"]')!, 'pointerdown', xAt(1)));
  await over(xAt(1) + 20, 1);
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 20));
  await act(async () => pointer(root, 'pointerleave', 0));
  await over(xAt(2), 0);
  assert.ok(root.hasAttribute('data-peek'));
  assert.deepEqual(told, []);
});

test('a second finger landing on a drag that goes on takes it back by that gesture’s own cancel, once', async () => {
  const gestures: string[] = [];
  const { m, told } = editor(['a'], { onKeysInput: (_moves, gesture) => void gestures.push(`input ${gesture}`), onKeysCancel: (_from, gesture) => void gestures.push(`cancel ${gesture}`) });
  await act(async () => pointer(m.find('[data-pu-key="a"]')!, 'pointerdown', xAt(1), touch));
  await move(xAt(1) + 20);
  await move(xAt(1) + 40);
  const name = gestures.at(-1)!.replace('input ', '');
  assert.match(name, /^drag:/);
  await act(async () => pointer(m.find('[data-pu-lane="opacity"]')!, 'pointerdown', xAt(3), { ...touch, pointerId: 2 }));
  assert.equal(gestures.at(-1), `cancel ${name}`);
  await move(xAt(1) + 60);
  await act(async () => pointer(dom, 'pointerup', xAt(3), { ...touch, pointerId: 2 }));
  await act(async () => pointer(dom, 'pointerup', xAt(1) + 60, touch));
  assert.equal(gestures.filter((g) => g.startsWith('cancel')).length, 1);
  assert.equal(gestures.at(-1), `cancel ${name}`, 'and nothing is heard of it after');
  assert.deepEqual(told, []);
});

test('a hold on what is not chosen chooses it as its menu opens, told once; on what is chosen, and where there is no line to offer, nothing is told', async () => {
  for (const [what, id, x] of [['[data-pu-key="a"]', 'a', xAt(1)], ['[data-pu-bar="title"]', 'title', xAt(0.75)]] as const)
    for (const [already, menu] of [[[]], [[id]], [[], () => []]] as [string[], (() => [])?][]) {
      // The application has not taken the first word of it when the menu opens.
      const chosen: string[][] = [];
      const { m } = editor(already, { onSelect: (ids) => void chosen.push([...ids]), ...(menu && { menu }) });
      await act(async () => pointer(m.find(what)!, 'pointerdown', x, touch));
      await wait(480);
      assert.equal(lines() > 0, !menu, what);
      assert.deepEqual(chosen, menu || already.length ? [] : [[id]], what);
      await act(async () => pointer(dom, 'pointerup', x, touch));
      m.unmount();
    }
});

test('a hold where there is no line to offer opens nothing and ends nothing: the finger’s drag goes on', async () => {
  const { m, told } = editor(['a'], { menu: () => [] });
  await act(async () => pointer(m.find('[data-pu-key="a"]')!, 'pointerdown', xAt(1), touch));
  await wait(480);
  assert.equal(lines(), 0);
  assert.equal(dom.document.querySelectorAll('.pu-sheet').length, 0);
  await move(xAt(1) + 20);
  await move(xAt(1.5));
  await act(async () => pointer(dom, 'pointerup', xAt(1.5), touch));
  assert.equal(told.at(-1), 'keys');
});
