// A value kept whole and changed from several places: one gesture at a time, one end each, and what others change in it
// meanwhile left as they made it.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState } from 'react';
import { HoldCommits } from './commit-hold.ts';
import type { Commit } from './types.ts';
import { useKept, type Doing, type Kept } from './use-kept.ts';

afterEach(cleanup);

type Row = { id: string; n: number };
type Rows = readonly Row[];
const ROWS: Rows = [{ id: 'a', n: 1 }, { id: 'b', n: 2 }];
const set = (id: string, n: number) => (now: Rows): Rows => now.map((r) => (r.id === id ? { ...r, n } : r));
const doing = (gesture: string, of: string, label = 'Move'): Doing => ({ gesture, label, of });

/** A list with one consumer: it applies commits (`inputs`: each input as well), or answers as `answer` says; `hears` is
 *  what else it does as it hears an input, `undoes` as it hears a cancel. */
function kept({ inputs = false, answer = () => undefined as unknown, hears, undoes }: { inputs?: boolean; answer?: (c: Commit<Rows>) => unknown; hears?: (kept: Kept<Rows>) => void; undoes?: () => void } = {}) {
  const told: string[] = [];
  const commits: Commit<Rows>[] = [];
  const at: { kept: Kept<Rows>; give: (rows: Rows | ((now: Rows) => Rows)) => void } = {} as never;
  const words = (rows: Rows): string => rows.map((r) => `${r.id}${r.n}`).join(' ');
  const Part = () => {
    const [rows, give] = useState(ROWS);
    at.give = give;
    at.kept = useKept<Rows>({
      given: rows,
      onInput(value, gesture) {
        told.push(`input ${gesture}: ${words(value)}`);
        if (inputs) give(value);
        hears?.(at.kept);
      },
      onCommit(c, of) {
        told.push(`commit ${c.gesture} ${c.label} ${of}: ${words(c.from)} > ${words(c.value)}`);
        commits.push(c);
        const said = answer(c);
        if (said !== false && said !== 'late') give(c.value);
        return said;
      },
      onCancel(from, gesture) {
        told.push(`cancel ${gesture}: ${words(from)}`);
        undoes?.();
        if (inputs) give(from);
      },
      same: (a, b, of) => a.find((r) => r.id === of)?.n === b.find((r) => r.id === of)?.n,
      has: (value, of) => value.some((r) => r.id === of),
      back(now, before, of) {
        const was = before.find((r) => r.id === of)!;
        return now.some((r) => r.id === of) ? now.map((r) => (r.id === of ? was : r)) : [...now, was];
      },
      ended: (of, gesture) => told.push(`ended ${gesture} ${of}`),
      view: () => window,
    });
    return h('p', null, words(at.kept.drawn));
  };
  return { Part, told, commits, at, words };
}

test('a gesture is its inputs and one commit, from where it began; past its end it is not heard', () => {
  for (const inputs of [false, true]) {
    const { Part, told, at } = kept({ inputs });
    const m = mount(h(Part));
    act(() => assert.ok(at.kept.input(set('a', 5), doing('drag:1', 'a'))));
    act(() => assert.ok(at.kept.input(set('a', 6), doing('drag:1', 'a'))));
    assert.deepEqual(at.kept.hand()?.value, [{ id: 'a', n: 6 }, { id: 'b', n: 2 }]);
    act(() => assert.ok(at.kept.commit(set('a', 7), doing('drag:1', 'a'))));
    assert.ok(at.kept.hand() === null);
    assert.equal(m.host.textContent, 'a7 b2');
    assert.deepEqual(told, ['input drag:1: a5 b2', 'input drag:1: a6 b2', 'commit drag:1 Move a: a1 b2 > a7 b2', 'ended drag:1 a'], String(inputs));
    act(() => {
      assert.ok(!at.kept.input(set('a', 8), doing('drag:1', 'a')));
      assert.ok(!at.kept.commit(set('a', 8), doing('drag:1', 'a')));
      at.kept.cancel('drag:1');
      at.kept.finish();
    });
    assert.equal(told.length, 4, 'nothing after its end');
    cleanup();
  }
});

test('another gesture ends the one in hand with its commit, but a late word of one that is over ends nothing', () => {
  const { Part, told, at } = kept();
  mount(h(Part));
  act(() => void at.kept.input(set('a', 5), doing('drag:1', 'a')));
  act(() => void at.kept.input(set('b', 9), doing('key:2', 'b', 'Step')));
  assert.deepEqual(told, ['input drag:1: a5 b2', 'commit drag:1 Move a: a1 b2 > a5 b2', 'ended drag:1 a', 'input key:2: a5 b9'], 'each with its own label, and the second from what the first left');
  act(() => void at.kept.input(set('a', 6), doing('drag:1', 'a')));
  assert.equal(at.kept.hand()?.gesture, 'key:2', 'the drag’s next move does not end the step');
  act(() => assert.ok(!at.kept.commit(set('a', 6), doing('drag:1', 'a'))));
  assert.equal(at.kept.hand()?.gesture, 'key:2', 'nor does its release');
  act(() => at.kept.finish('key:2'));
  assert.equal(at.kept.hand()?.gesture, 'key:2', 'but for that one');
  act(() => at.kept.finish());
  assert.deepEqual(told.slice(4), ['commit key:2 Step b: a5 b2 > a5 b9', 'ended key:2 b']);
});

test('one that changes nothing is a cancel when it had begun, and nothing at all when it had not', () => {
  const { Part, told, at } = kept();
  mount(h(Part));
  act(() => assert.ok(!at.kept.commit(set('a', 1), doing('set:1', 'a'))));
  assert.deepEqual(told, []);
  act(() => {
    at.kept.input(set('a', 5), doing('drag:2', 'a'));
    at.kept.input(set('a', 1), doing('drag:2', 'a'));
    at.kept.finish();
  });
  assert.deepEqual(told, ['input drag:2: a5 b2', 'input drag:2: a1 b2', 'cancel drag:2: a1 b2', 'ended drag:2 a']);
  act(() => {
    at.kept.input(set('a', 5), doing('drag:3', 'a'));
    at.kept.cancel('drag:2');
    assert.equal(at.kept.hand()?.gesture, 'drag:3', 'a cancel of another is not of this one');
    at.kept.cancel();
  });
  assert.deepEqual(told.slice(4), ['input drag:3: a5 b2', 'cancel drag:3: a1 b2', 'ended drag:3 a']);
});

test('two commands of one event each see what the other has left', () => {
  const { Part, commits, at, words } = kept();
  const m = mount(h(Part));
  act(() => {
    at.kept.input(set('a', 5), doing('key:1', 'a'));
    at.kept.commit((now) => now.filter((r) => r.id !== 'b'), doing('key:2', 'b'));
    at.kept.commit(set('a', 6), doing('key:3', 'a'));
    assert.equal(words(at.kept.now()), 'a6');
  });
  assert.deepEqual(commits.map((c) => `${words(c.from)} > ${words(c.value)}`), ['a1 b2 > a5 b2', 'a5 b2 > a5', 'a5 > a6']);
  assert.equal(m.host.textContent, 'a6');
});

test('what a command has left is read for its event alone, and what a cancel has taken back at once', async () => {
  const { Part, commits, at, words } = kept({ inputs: true });
  mount(h(Part));
  act(() => void at.kept.commit(set('a', 5), doing('set:1', 'a')));
  act(() => at.give(set('a', 9)));
  await Promise.resolve();
  assert.equal(words(at.kept.now()), 'a9 b2', 'the event is over: the value is the application’s');
  act(() => void at.kept.input(set('a', 3), doing('drag:2', 'a')));
  act(() => {
    // The page still draws the 3 it was told of.
    at.kept.cancel();
    at.kept.commit(set('b', 7), doing('set:3', 'b'));
  });
  assert.equal(`${words(commits[1]!.from)} > ${words(commits[1]!.value)}`, 'a9 b2 > a9 b7');
});

test('where a gesture began is what it is told against, however many moves have been applied since', () => {
  const { Part, told, at } = kept({ inputs: true });
  mount(h(Part));
  for (const n of [5, 6]) act(() => void at.kept.input(set('a', n), doing('drag:1', 'a')));
  act(() => assert.ok(at.kept.commit(set('a', 5), doing('drag:1', 'a')), 'back to its first move, it is a change still'));
  assert.equal(told[2], 'commit drag:1 Move a: a1 b2 > a5 b2');
});

test('a move whose telling ends the gesture says that it is not heard', () => {
  const { Part, told, at } = kept({ hears: (kept) => kept.cancel() });
  mount(h(Part));
  act(() => assert.ok(!at.kept.input(set('a', 5), doing('drag:1', 'a'))));
  assert.ok(at.kept.hand() === null);
  assert.deepEqual(told, ['input drag:1: a5 b2', 'cancel drag:1: a1 b2', 'ended drag:1 a']);
});

test('what others change meanwhile stays, in the commit and in what a cancel hands back', () => {
  for (const inputs of [false, true]) {
    const { Part, told, at } = kept({ inputs });
    mount(h(Part));
    act(() => void at.kept.input(set('a', 5), doing('drag:1', 'a')));
    act(() => at.give(set('b', 7)));
    act(() => void at.kept.commit(set('a', 6), doing('drag:1', 'a')));
    assert.equal(told[1], 'commit drag:1 Move a: a1 b7 > a6 b7');
    act(() => void at.kept.input(set('a', 9), doing('drag:2', 'a')));
    act(() => at.give(set('b', 8)));
    act(() => at.kept.cancel());
    assert.equal(told.find((line) => line.startsWith('cancel')), 'cancel drag:2: a6 b8', String(inputs));
    cleanup();
  }
});

test('what is taken away while it is in hand ends the gesture with a cancel, and does not come back with it', () => {
  for (const inputs of [false, true]) {
    const { Part, told, at } = kept({ inputs });
    const m = mount(h(Part));
    act(() => void at.kept.input(set('a', 5), doing('drag:1', 'a')));
    act(() => at.give((now) => now.filter((r) => r.id !== 'a')));
    assert.ok(at.kept.hand() === null);
    assert.deepEqual(told, ['input drag:1: a5 b2', 'cancel drag:1: b2', 'ended drag:1 a'], String(inputs));
    assert.equal(m.host.textContent, 'b2');
    cleanup();
  }
});

test('a refusal is told as one, and leaves nothing: the next begins from what is given', () => {
  const { Part, told, at } = kept({ answer: () => false });
  const m = mount(h(Part));
  act(() => {
    assert.ok(!at.kept.commit(set('a', 5), doing('set:1', 'a')));
    assert.equal(at.kept.now(), ROWS);
  });
  act(() => void at.kept.commit(set('a', 6), doing('set:2', 'a')));
  assert.deepEqual(told, ['commit set:1 Move a: a1 b2 > a5 b2', 'ended set:1 a', 'commit set:2 Move a: a1 b2 > a6 b2', 'ended set:2 a']);
  assert.equal(m.host.textContent, 'a1 b2');
});

test('a store that throws has not taken it: its error is its own to hear, the gesture is over, and what is drawn is what it gives', () => {
  const fails = (): void => {
    if (broken) throw new Error('the store');
  };
  let broken = true;
  for (const holds of [false, true]) {
    broken = true;
    const { Part, told, at } = kept({ answer: fails, undoes: fails });
    const m = mount(holds ? h(HoldCommits, { ms: 600_000 }, h(Part)) : h(Part));
    for (const [gesture, end, word] of [['drag:1', () => at.kept.finish(), 'commit drag:1 Move a: a1 b2 > a5 b2'], ['drag:2', () => at.kept.cancel(), 'cancel drag:2: a1 b2']] as const) {
      act(() => void at.kept.input(set('a', 5), doing(gesture, 'a')));
      act(() => {
        assert.throws(end, /the store/);
        assert.equal(at.kept.now(), ROWS);
        assert.equal(at.kept.hand(), null);
      });
      assert.deepEqual(told.slice(-2), [word, `ended ${gesture} a`]);
      assert.equal(m.host.textContent, 'a1 b2');
    }
    broken = false;
    act(() => assert.ok(at.kept.commit(set('a', 6), doing('set:3', 'a'))));
    assert.equal(told.at(-2), 'commit set:3 Move a: a1 b2 > a6 b2');
    assert.equal(told.filter((line) => line.startsWith('commit')).length, 2);
    cleanup();
  }
});

test('taken off the page in hand: one cancel; a commit a slow store has not given back is drawn, and the next begins from it', () => {
  const gone = kept();
  const m = mount(h(gone.Part));
  act(() => void gone.at.kept.input(set('a', 5), doing('drag:1', 'a')));
  m.unmount();
  assert.deepEqual(gone.told.slice(1, 2), ['cancel drag:1: a1 b2']);
  assert.equal(gone.told.filter((line) => /^(commit|cancel)/.test(line)).length, 1);

  const slow = kept({ answer: () => 'late' });
  const held = mount(h(HoldCommits, { ms: 600_000 }, h(slow.Part)));
  act(() => void slow.at.kept.commit(set('a', 5), doing('set:1', 'a')));
  assert.equal(held.host.textContent, 'a5 b2');
  act(() => void slow.at.kept.commit(set('a', 6), doing('set:2', 'a')));
  assert.equal(slow.told.at(-2), 'commit set:2 Move a: a5 b2 > a6 b2');
  act(() => void slow.at.kept.input(set('a', 7), doing('drag:3', 'a')));
  act(() => slow.at.kept.cancel());
  assert.equal(slow.told.at(-2), 'cancel drag:3: a1 b2', 'a cancel hands back what the application holds');
});
