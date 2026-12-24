import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EASE_GROUPS, PRESETS, bezierOf, curveFor, easeAt, feel, feelOf, kindOf, parseEase, spell, spellSpring, springOf, stronger } from './index.ts';

function generator(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A random spelling of any kind, followable or not. */
function randomSpelling(random: () => number): string {
  const n = (lo: number, hi: number, places = 4): number => Math.round((lo + random() * (hi - lo)) * 10 ** places) / 10 ** places;
  switch (Math.floor(random() * 6)) {
    case 0:
      return ['linear', 'hold', 'in', 'out', 'in-out', 'smooth', 'nonsense', ''][Math.floor(random() * 8)]!;
    case 1:
      return `cubic-bezier(${n(-0.2, 1.2)}, ${n(-5, 5)}, ${n(-0.2, 1.2)}, ${n(-5, 5)})`;
    case 2:
      return `spring(${n(0, 12)}, ${n(0, 1.2)})`;
    case 3:
      return `steps(${Math.floor(random() * 70)})`;
    default: {
      const count = 1 + Math.floor(random() * 5);
      const xs = Array.from({ length: count - 1 }, () => random()).sort((a, b) => a - b);
      const nums: number[] = [];
      let from = 0;
      for (let i = 0; i < count; i++) {
        const to = i < count - 1 ? xs[i]! : 1;
        nums.push(n(from, to), n(-1, 2), n(from, to));
        nums.push(n(-1, 2));
        if (i < count - 1) nums.push(Math.round(to * 1e4) / 1e4, n(-1, 2));
        from = to;
      }
      return `curve(${nums.join(', ')})`;
    }
  }
}

test('ends: every preset gives exactly 0 at 0 and exactly 1 at 1, with and without a span', () => {
  for (const { ease } of PRESETS) {
    for (const span of [undefined, 0.05, 0.2, 1, 3]) {
      assert.equal(easeAt(ease, 0, span), 0, ease);
      assert.equal(easeAt(ease, 1, span), 1, ease);
      assert.equal(easeAt(ease, -1, span), 0, ease);
      assert.equal(easeAt(ease, 2, span), 1, ease);
    }
  }
});

test('ends: 10,000 random spellings give exactly 0 and 1, never throw, and parse back to what they read', () => {
  const random = generator(40);
  for (let i = 0; i < 10000; i++) {
    const ease = randomSpelling(random);
    assert.equal(easeAt(ease, 0), 0, ease);
    assert.equal(easeAt(ease, 1), 1, ease);
    assert.equal(easeAt(ease, 0, 0.3), 0, ease);
    assert.equal(easeAt(ease, 1, 0.3), 1, ease);
    const parsed = parseEase(ease);
    if (parsed === null) {
      // What cannot be followed is the straight line.
      assert.equal(easeAt(ease, 0.37), 0.37, ease);
      assert.equal(kindOf(ease), 'linear', ease);
    } else {
      // The stored spelling reads as the spelling it came from, to its four decimals.
      assert.equal(parseEase(parsed), parsed, ease);
      assert.ok(Math.abs(easeAt(parsed, 0.37) - easeAt(ease, 0.37)) < 0.01, ease);
    }
  }
});

test('the 58 presets: 8 groups in order with their counts, unique ids, every spelling followable', () => {
  assert.equal(PRESETS.length, 58);
  assert.deepEqual(
    EASE_GROUPS.map((g) => g.id),
    ['basic', 'arrive', 'leave', 'through', 'past', 'spring', 'bounce', 'steps'],
  );
  const counts = EASE_GROUPS.map((g) => PRESETS.filter((p) => p.group === g.id).length);
  assert.deepEqual(counts, [5, 10, 8, 10, 7, 9, 5, 4]);
  assert.equal(new Set(PRESETS.map((p) => p.id)).size, 58);
  for (const p of PRESETS) assert.equal(parseEase(p.ease), p.ease, p.id);
});

test('words: the CSS curves, hold jumps at the key, smooth alone is straight', () => {
  assert.deepEqual(bezierOf('in'), [0.42, 0, 1, 1]);
  assert.deepEqual(bezierOf('out'), [0, 0, 0.58, 1]);
  assert.deepEqual(bezierOf('in-out'), [0.42, 0, 0.58, 1]);
  assert.equal(easeAt('in-out', 0.5), 0.5);
  assert.equal(easeAt('hold', 0.999999), 0);
  assert.equal(easeAt('hold', 1), 1);
  assert.equal(easeAt('smooth', 0.25), 0.25);
  assert.equal(easeAt('linear', 0.25), 0.25);
  // A curve's name is not a spelling.
  assert.equal(easeAt('out-expo', 0.25), 0.25);
  assert.equal(parseEase('out-expo'), null);
});

test('cubic-bezier: limits and the one stored spelling', () => {
  assert.equal(parseEase('cubic-bezier(0.16,1,0.3,1)'), 'cubic-bezier(0.16, 1, 0.3, 1)');
  assert.equal(parseEase('cubic-bezier(0.123456, -0.00001, 1, 4)'), 'cubic-bezier(0.1235, 0, 1, 4)');
  assert.equal(parseEase('cubic-bezier(1.1, 0, 0.5, 1)'), null);
  assert.equal(parseEase('cubic-bezier(0.5, 4.1, 0.5, 1)'), null);
  // easeAt reads the stored spelling only; parseEase tidies a looser one into it.
  assert.equal(easeAt('cubic-bezier(.45, 0.05, .55, 0.95)', 0.3), 0.3);
  assert.equal(parseEase('cubic-bezier(.45, 0.05, .55, 0.95)'), 'cubic-bezier(0.45, 0.05, 0.55, 0.95)');
  assert.equal(easeAt('cubic-bezier(1.1, 0, 0.5, 1)', 0.4), 0.4);
  assert.equal(spell([0.123456, 1.5, 2, -9]), 'cubic-bezier(0.1235, 1.5, 1, -4)');
  assert.equal(kindOf('cubic-bezier(0.3, 0.1, 0.25, 1)'), 'curve');
});

test('springs: spring(0.4, 0.2) settles within 0.001 by 0.4 s and is exactly 1 there', () => {
  const ease = 'spring(0.4, 0.2)';
  assert.deepEqual(springOf(ease), { duration: 0.4, bounce: 0.2 });
  // Over a span of 1 s it settles at 0.4 s, and stays.
  for (let p = 0.4; p <= 1; p += 0.01) assert.equal(easeAt(ease, p, 1), 1);
  assert.ok(Math.abs(easeAt(ease, 0.399, 1) - 1) < 0.001);
  // It overshoots: a bounce of 0.2 goes past 1 on the way.
  let most = 0;
  for (let i = 0; i <= 400; i++) most = Math.max(most, easeAt(ease, i / 1000, 1));
  assert.ok(most > 1.001 && most < 1.2, String(most));
  // With no span it is drawn over its own duration, the same curve.
  assert.equal(easeAt(ease, 0.5), easeAt(ease, 0.2, 1));
});

test('springs: squeezed to a key closer than the duration, starting still', () => {
  const ease = 'spring(0.4, 0.2)';
  // A span of 0.2 s: it reaches 1 at the key.
  assert.equal(easeAt(ease, 1, 0.2), 1);
  assert.equal(easeAt(ease, 0.65, 0.2), easeAt(ease, 0.65, 0.4));
  // Bounce 0 never overshoots and never goes back.
  let last = 0;
  for (let i = 0; i <= 1000; i++) {
    const v = easeAt('spring(0.5, 0)', i / 1000, 1);
    assert.ok(v >= last - 1e-12 && v <= 1, `${i}: ${v}`);
    last = v;
  }
  // It leaves 0 slowly: released from rest.
  assert.ok(easeAt('spring(0.5, 0)', 0.001) < 0.001);
});

test('springs: limits and spelling', () => {
  assert.equal(springOf('spring(0.04, 0.2)'), null);
  assert.equal(springOf('spring(11, 0)'), null);
  assert.equal(springOf('spring(0.4, 0.95)'), null);
  assert.equal(springOf('spring(-1, 0)'), null);
  assert.deepEqual(springOf('spring(1,0)'), { duration: 1, bounce: 0 });
  assert.equal(easeAt('spring(20, 0)', 0.3), 0.3);
  assert.equal(spellSpring({ duration: 0.123456, bounce: 2 }), 'spring(0.1235, 0.9)');
  assert.equal(parseEase('spring(1,0)'), 'spring(1, 0)');
  assert.equal(kindOf('spring(1, 0)'), 'spring');
});

test('steps(4) at 0.24, 0.25, 0.99 and 1 gives 0, 0.25, 0.75 and 1; steps(0) and steps(61) are straight', () => {
  assert.equal(easeAt('steps(4)', 0.24), 0);
  assert.equal(easeAt('steps(4)', 0.25), 0.25);
  assert.equal(easeAt('steps(4)', 0.99), 0.75);
  assert.equal(easeAt('steps(4)', 1), 1);
  assert.equal(kindOf('steps(4)'), 'steps');
  for (const bad of ['steps(0)', 'steps(61)', 'steps(-1)', 'steps(2.5)', 'steps(4, start)']) {
    assert.equal(parseEase(bad), null, bad);
    assert.equal(easeAt(bad, 0.6), 0.6, bad);
  }
  assert.equal(parseEase('steps(60)'), 'steps(60)');
});

test('curve(…): through its points, a cut drawn upright, refused when time would run back', () => {
  const ease = 'curve(0.1, 0, 0.2, 0.5, 0.4, 0.7, 0.6, 0.9, 0.8, 1)';
  assert.equal(kindOf(ease), 'points');
  // It passes through its point (0.4, 0.7).
  assert.ok(Math.abs(easeAt(ease, 0.4) - 0.7) < 1e-9);
  // A cut at 0.5: 0.3 until then, 0.7 from then on.
  const cut = 'curve(0.3, 0, 0.42, 0.12, 0.5, 0.3, 0.5, 0.3, 0.5, 0.7, 0.5, 0.7, 0.58, 0.88, 0.7, 1)';
  assert.ok(Math.abs(easeAt(cut, 0.4999999) - 0.3) < 1e-5);
  assert.ok(Math.abs(easeAt(cut, 0.5) - 0.7) < 1e-9);
  // A point behind the one before, or a handle outside its stretch, cannot be followed.
  assert.equal(parseEase('curve(0.15, 0.05, 0.25, 0.45, 0.45, 0.55, 0.35, 0.85, 0.4, 1)'), null);
  assert.equal(parseEase('curve(0.15, 0.05, 0.55, 0.45, 0.45, 0.55, 0.65, 0.85, 0.75, 1)'), null);
  assert.equal(parseEase('curve(0.15, 0.05, 0.25, 4.5, 0.45, 0.55, 0.65, 0.85, 0.75, 1)'), null);
  assert.equal(parseEase('curve(0.1, 0, 0.2, 0.5, 0.4)'), null);
  // One stretch is a cubic-bezier, spelled as one.
  assert.equal(parseEase('curve(0.15,0.05,0.25,1)'), 'cubic-bezier(0.15, 0.05, 0.25, 1)');
});

test('curveFor compiles a spelling once', () => {
  assert.equal(curveFor('cubic-bezier(0.3, 0.1, 0.25, 1)'), curveFor('cubic-bezier(0.3, 0.1, 0.25, 1)'));
  assert.equal(curveFor('nonsense'), curveFor('linear'));
  // The map stays at most 256 spellings, and what fell out is compiled again the same.
  const first = curveFor('cubic-bezier(0.001, 0, 0, 1)')(0.3);
  for (let i = 0; i < 600; i++) curveFor(`cubic-bezier(0.5, ${i / 1000}, 0.5, 1)`);
  assert.equal(curveFor('cubic-bezier(0.001, 0, 0, 1)')(0.3), first);
});

test('feel: the corners, and feelOf finds the feel a curve was made from', () => {
  const straight = feel(0, 0);
  for (let i = 0; i <= 10; i++) assert.ok(Math.abs(easeAt(spell(straight), i / 10) - i / 10) < 1e-3);
  const near = (a: readonly number[], b: readonly number[]): boolean => a.every((n, i) => Math.abs(n - b[i]!) < 1e-12);
  assert.ok(near(feel(1, 1), [0.16, 1, 0.3, 1]));
  assert.ok(near(feel(-1, 1), [0.7, 0, 0.84, 0]));
  assert.ok(near(feel(0, 1), [0.87, 0, 0.13, 1]));
  for (const [balance, strength] of [[0.5, 0.5], [-0.3, 0.8], [1, 0.25], [-1, 1], [0, 0.6]] as const) {
    const found = feelOf(feel(balance, strength));
    assert.ok(Math.abs(found.balance - balance) <= 0.001 && Math.abs(found.strength - strength) <= 0.001, JSON.stringify({ balance, strength, found }));
  }
});

test('stronger: the next preset of its family, its ends held, and one that has none stays; a curve of its own by 0.1 of strength', () => {
  const byId = (id: string): string => PRESETS.find((p) => p.id === id)!.ease;
  const to = (id: string, by: 1 | -1): string => PRESETS.find((p) => p.ease === stronger(byId(id), by))!.id;
  const walk = (id: string, by: 1 | -1): string[] => {
    const ids = [id];
    while (to(ids.at(-1)!, by) !== ids.at(-1)) ids.push(to(ids.at(-1)!, by));
    return ids;
  };
  const families = [
    'out out-sine out-quad out-cubic out-quart out-quint out-expo out-fold',
    'in-quick in in-sine in-quad in-cubic in-quart in-quint in-expo',
    'drift in-out-sine in-out in-out-quad in-out-cubic in-out-quart in-out-quint in-out-expo snap',
    'out-soft emphasized',
    'out-touch out-pop out-back out-well-past',
    'spring-calm spring-smooth spring-gentle spring-snappy spring-settle spring-slow spring-bouncy spring-lively spring-wobbly',
    'steps-2 steps-4 steps-8 steps-12',
  ].map((ids) => ids.split(' '));
  /** How far a curve lies from the straight line, over its whole way. */
  const bend = (id: string): number => Array.from({ length: 200 }, (_, i) => Math.abs(easeAt(byId(id), i / 200) - i / 200)).reduce((sum, d) => sum + d, 0);
  for (const ids of families) {
    assert.deepEqual(walk(ids[0]!, 1), ids);
    assert.deepEqual(walk(ids.at(-1)!, -1), [...ids].reverse());
  }
  for (const ids of families.slice(0, 5)) ids.slice(1).forEach((id, i) => assert.ok(bend(id) > bend(ids[i]!), `${id} is no stronger than ${ids[i]}`));
  for (const id of PRESETS.map((p) => p.id).filter((one) => one !== 'linear' && !families.flat().includes(one))) assert.deepEqual([to(id, 1), to(id, -1)], [id, id]);
  assert.deepEqual([stronger('linear', 1), stronger('linear', -1)], [spell(feel(0, 0.1)), 'linear']);
  const own = spell(feel(0.7, 0.4));
  const up = feelOf(bezierOf(stronger(own, 1))!);
  assert.ok(Math.abs(up.strength - 0.5) < 0.01 && Math.abs(up.balance - 0.7) < 0.01, JSON.stringify(up));
  assert.equal(stronger('spring(0.45, 0.33)', 1), 'spring(0.45, 0.33)');
});

test('the compiled map stays bounded: past 4,096 spellings the oldest is compiled anew', () => {
  const first = curveFor('cubic-bezier(0.31, 0.07, 0.29, 1)');
  const recent: ReturnType<typeof curveFor>[] = [];
  for (let i = 0; i < 5000; i++) recent.push(curveFor(`cubic-bezier(0.4, ${(i / 10000).toFixed(4)}, 0.6, 1)`));
  // The first has left the map: asked again, it is a new function that reads the same.
  const again = curveFor('cubic-bezier(0.31, 0.07, 0.29, 1)');
  assert.notEqual(again, first);
  assert.equal(again(0.4), first(0.4));
  // One of the last thousand is still held.
  assert.equal(curveFor(`cubic-bezier(0.4, ${(4990 / 10000).toFixed(4)}, 0.6, 1)`), recent[4990]);
});

test('parseEase reads what people and stylesheets write, and returns the one stored spelling', () => {
  assert.equal(parseEase(' cubic-bezier( .4 , 0 , .2 , 1 ) '), 'cubic-bezier(0.4, 0, 0.2, 1)');
  assert.equal(parseEase('Cubic-Bezier(0.3,-.5,0.7,1.5)'), 'cubic-bezier(0.3, -0.5, 0.7, 1.5)');
  assert.equal(parseEase('ease'), 'cubic-bezier(0.25, 0.1, 0.25, 1)');
  assert.equal(parseEase('ease-in'), 'in');
  assert.equal(parseEase('ease-out'), 'out');
  assert.equal(parseEase('ease-in-out'), 'in-out');
  assert.equal(parseEase('step-end'), 'hold');
  assert.equal(parseEase('steps(4, end)'), 'steps(4)');
  assert.equal(parseEase('steps(4,jump-end)'), 'steps(4)');
  assert.equal(parseEase('spring( .65 , 0.1 )'), 'spring(0.65, 0.1)');
  // What CSS writes that the model has no curve for stays unfollowable.
  for (const bad of ['steps(4, start)', 'step-start', 'ease-out-back', 'cubic-bezier(.4, 0, .2)']) assert.equal(parseEase(bad), null, bad);
  // easeAt reads the stored spelling only.
  assert.equal(easeAt('ease-in', 0.35), 0.35);
  assert.notEqual(easeAt(parseEase('ease-in')!, 0.35), 0.35);
});
