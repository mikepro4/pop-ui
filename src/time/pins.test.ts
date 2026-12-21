// Numbers pinned, so that a change of damping, of the settling threshold, of the rest blended in as q², or of the
// slopes a smooth chain uses, fails here rather than moving every stored key in silence.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { easeAt, valueAt, type Track } from './index.ts';

/**
 * A spring written independently: the decay rate found by Newton's method on whichever piece of the bound is the
 * smaller at the root, and the textbook step response of a damped oscillator.
 */
function referenceSpring(bounce: number, q: number): number {
  const zeta = 1 - bounce;
  const cap = zeta >= 1 ? Infinity : 1 / Math.sqrt(1 - zeta * zeta);
  // e^(−u)(1 + u) = 0.001, then, if 1 + u is past the cap there, e^(−u)·cap = 0.001 instead.
  let u = 5;
  for (let i = 0; i < 100; i++) u -= (Math.exp(-u) * (1 + u) - 0.001) / (-u * Math.exp(-u));
  if (1 + u > cap) u = Math.log(cap / 0.001);
  const response = (x: number): number => {
    if (zeta >= 1 - 1e-9) return 1 - Math.exp(-u * x) * (1 + u * x);
    const omega = (u / zeta) * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-u * x) * (Math.cos(omega * x) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(omega * x));
  };
  return response(q) + (1 - response(1)) * q * q;
}

const Q = [0.05, 0.2, 0.5, 0.8, 0.97];
const SPRINGS: Record<string, number[]> = {
  '0': [0.0788140003151446, 0.550948374119556, 0.944727183561927, 0.995445110853794, 0.999657438301591],
  '0.2': [0.0837530051907619, 0.628492268744466, 1.011415254031, 1.00404262144294, 1.00022898527977],
  '0.5': [0.191470139486372, 1.09622480707139, 0.974168299932209, 1.00444258692071, 1.0002040062046],
  '0.9': [1.69753484715445, 0.883334957605447, 1.03080552838256, 1.00079180588543, 1.0018375201587],
};

test('springs of bounce 0, 0.2, 0.5 and 0.9 at five moments: pinned, and equal to an independent closed form', () => {
  for (const [bounce, values] of Object.entries(SPRINGS)) {
    Q.forEach((q, i) => {
      const ours = easeAt(`spring(1, ${bounce})`, q);
      assert.ok(Math.abs(ours - values[i]!) < 1e-12, `bounce ${bounce} at ${q}: ${ours}`);
      assert.ok(Math.abs(ours - referenceSpring(Number(bounce), q)) < 1e-9, `bounce ${bounce} at ${q} against the reference`);
    });
  }
});

const T = [0.1, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.4, 1.8, 2.2];

test('a smooth chain whose start tangent is capped at three times its slope (it turns back after)', () => {
  const chain: Track = {
    id: 'a',
    keys: [
      { id: 'a', t: 0, v: 0, ease: 'linear' },
      { id: 'b', t: 1, v: 10, ease: 'smooth' },
      { id: 'c', t: 1.2, v: -50, ease: 'smooth' },
    ],
  };
  const pinned = [2.71, 6.57, 8.75, 9.73, 9.99, -11.2083333333334, -50, -50, -50, -50];
  T.forEach((t, i) => assert.ok(Math.abs(valueAt(chain, t) - pinned[i]!) < 1e-9, `${t}: ${valueAt(chain, t)}`));
});

test('a smooth chain whose start tangent would point backwards (set to 0), with a turn and a free end', () => {
  const chain: Track = {
    id: 'b',
    keys: [
      { id: 'a', t: 0, v: 0, ease: 'linear' },
      { id: 'b', t: 0.2, v: 2, ease: 'smooth' },
      { id: 'c', t: 1.2, v: 102, ease: 'smooth' },
      { id: 'd', t: 1.5, v: 110, ease: 'smooth' },
      { id: 'e', t: 2.5, v: 60, ease: 'smooth' },
    ],
  };
  const pinned = [
    0.615384615384615, 5.70287756253526, 23.4586044762084, 49.1553507617077, 75.7623848034606, 96.2489749858943, 105.769265598116, 108.773521687947,
    106.065384615385, 86.8192307692308,
  ];
  T.forEach((t, i) => assert.ok(Math.abs(valueAt(chain, t) - pinned[i]!) < 1e-9, `${t}: ${valueAt(chain, t)}`));
  // The start is flat (its tangent set to 0): the first hundredth moves far less than the straight line would.
  assert.ok(valueAt(chain, 0.002) < 0.002 * 10 * 0.1);
});
