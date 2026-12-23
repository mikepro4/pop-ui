// SpringPad: what it draws, says and stores are the time model's own numbers; its picture dragged, its controls, its
// dials; two gestures at once; a key nearer than it settles; an easing that is not a spring.
import { dom, key, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { easeAt, kindOf } from '../time/ease.ts';
import { feltOf, springByFeel, springFacts } from '../time/felt.ts';
import { springOf } from '../time/spring.ts';
import type { Ease, Spring } from '../time/types.ts';
import { typeInto } from './consumers.test-helper.ts';
import { drag, escape, press, twice } from './numbers.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { cleanup, mountTree, rightClick } from './render.test-helper.ts';
import { MessagesProvider } from './messages-provider.ts';
import { writeSeconds } from './motion-messages.ts';
import { between, holdsWait, lessMotion, mountSpring, PLACES, readDot, readPicture, scroll, watchAnimations } from './motion.test-helper.ts';
import { SpringPad, type SpringPadProps } from './spring-pad.ts';
import { Value } from './value.ts';

useTestClock();
afterEach(() => {
  cleanup();
  dom.document.documentElement.removeAttribute('data-density');
});

const RATES = [24, 30, 60, 120] as const;
const SPRINGS: readonly Ease[] = ['spring(0.6, 0.3)', 'spring(0.5, 0)', 'spring(1.2, 0.15)', 'spring(0.8, 0.6)', 'spring(2, 0.9)', 'spring(0.05, 0.3)', 'spring(10, 0.45)'];
const SPANS: readonly (number | undefined)[] = [undefined, 0.3, 1, 4];

/** The curve is drawn by chords that stray a quarter pixel at their middle, in hundredths of one: a third in all. */
const THIRD = 1 / 3;

/** The moments of a picture that lasts `seconds`, at so many frames a second, its last one its end. */
const moments = (seconds: number, rate: number): number[] => [...Array.from({ length: Math.floor(seconds * rate) + 1 }, (_, k) => k / rate), seconds];

const near = (a: number, b: number, within = 1e-9): boolean => Math.abs(a - b) <= within;
const move = async (el: Element, x: number, y: number, more: object = {}): Promise<void> => {
  await act(async () => {
    pointer(el, 'pointermove', x, { y, ...more });
    await frame();
  });
};
const down = (el: Element, x: number, y: number, more: object = {}): Promise<void> => act(async () => pointer(el, 'pointerdown', x, { y, ...more }));
const up = (el: Element, x: number, y: number, more: object = {}): Promise<void> => act(async () => pointer(el, 'pointerup', x, { y, ...more }));

// ------------------------------------------------------------------------------------ one spelling of a spring

test('the curve drawn, the settling time said, the dot that runs and the value the model gives are the same numbers, at every frame', () => {
  const plays = watchAnimations();
  try {
    for (const ease of SPRINGS)
      for (const span of SPANS)
        for (const width of [216, 320, 640]) {
          plays.played.length = 0;
          const height = Math.round((width * 150) / 320);
          const s = mountSpring('C', ease, { ...(span === undefined ? {} : { span }), width, height });
          const read = readPicture(s.root());
          const spring = springOf(ease)!;
          const squeezed = span !== undefined && span < spring.duration;
          // The clock of the picture is what it says: where it lands is the settling time it writes, or the key.
          const said = squeezed ? span : Number(/Settles ([\d.]+) s/.exec(s.facts()[1]!)![1]);
          assert.equal(read.lands, squeezed ? 'the key' : 'settles');
          const perSecond = (read.settles - read.left) / said;
          const seconds = (read.right - read.left) / perSecond;
          if (span !== undefined) assert.ok(near(seconds, span, 1e-3), `${ease} over ${span}: the picture ends at ${seconds} s`);
          const unit = read.zero - read.one;
          // The dot: its keyframes in the seconds of the run, across and up, from where it stands.
          const stands = readDot(s.root(), width, height);
          const { frames, options } = plays.live()[0]!;
          const whole = Number(options.duration) / 1000;
          const at = frames.map((f) => ({ t: Number(f.offset) * whole, to: [.../(-?[\d.]+)px, (-?[\d.]+)px/.exec(String(f.transform))!].slice(1).map((n, i) => Number(n) + stands[i]!) as [number, number] }));
          const [across, high] = [0, 1].map((i) => at.map((f): [number, number] => [f.t, f.to[i]!])) as [[number, number][], [number, number][]];
          for (const rate of RATES)
            for (const t of moments(span ?? seconds, rate)) {
              // As the player reads it: over the keys' gap when there is one, else over its own length.
              const model = span === undefined ? easeAt(ease, Math.min(1, t / said)) : easeAt(ease, t / span, span);
              const [x, y] = [read.left + t * perSecond, read.zero - model * unit];
              const where = `${ease} over ${span ?? 'no key'}, ${width} px, ${rate} a second, at ${t.toFixed(4)} s`;
              assert.ok(near(read.heightAt(x), y, THIRD), `${where}: drawn ${Math.abs(read.heightAt(x) - y).toFixed(3)} px from the model`);
              assert.ok(near(between(across, t), x, THIRD) && near(between(high, t), y, THIRD), `${where}: the dot is ${Math.abs(between(high, t) - y).toFixed(3)} px from the model`);
            }
          cleanup();
        }
  } finally {
    plays.stop();
  }
});

test('what the pad says of a spring is the model\u2019s, and the spelling is the one given, untouched by being shown', async () => {
  for (const ease of [...SPRINGS, 'spring(0.05, 0.9)', 'spring(0.4021, 0.313)']) {
    const s = mountSpring('C', ease);
    const { duration, bounce } = springOf(ease)!;
    const past = springFacts(bounce).past * 100;
    // Its control: to the hundredth, or to the thousandth that makes this very spring or that it is too short for less.
    const felt = Number(s.feels().getAttribute('aria-valuenow'));
    const thousandth = Math.abs(felt * 100 - Math.round(felt * 100)) > 1e-9;
    assert.ok(near(felt, feltOf({ duration, bounce }), thousandth ? 0.0005 : 0.005 + 1e-9), `${ease}: ${felt}`);
    if (thousandth) assert.ok(felt < 0.01 || springByFeel(felt, bounce).duration === duration, `${ease}: ${felt}`);
    // The line: figures of one width, whatever the spring is.
    assert.deepEqual(s.facts(), [`Feels ${felt.toFixed(felt < 0.01 ? 3 : 2)} s`, `Settles ${duration.toFixed(duration < 10 ? 2 : 1)} s`, `Past ${past.toFixed(past < 10 ? 1 : 0)}%`]);
    assert.equal(s.stored(), ease);
    assert.equal(Number(s.bounce().getAttribute('aria-valuenow')), bounce);
    assert.equal(s.graph().getAttribute('aria-label'), `Spring: feels ${thousandth ? felt : felt.toFixed(2)} seconds, bounce ${bounce}`);
    // Looked at, walked through by the keyboard and left: nothing is sent.
    for (const el of [s.feels(), s.bounce()]) await act(async () => el.focus());
    await act(async () => s.bounce().blur());
    assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0);
    cleanup();
  }
});

test('a length of time is written in one width: to the hundredth, from ten seconds to the tenth, and to the thousandth what a hundredth is too long for', () => {
  const written = { 0: '0.00', 0.004: '0.004', 0.0096: '0.010', 0.01: '0.01', 0.6: '0.60', 9.994: '9.99', 9.996: '10.0', 12.34: '12.3' };
  for (const [seconds, words] of Object.entries(written)) assert.equal(writeSeconds(Number(seconds), 'en'), words);
});

test('the feels mark stands at the felt share of where the spring lands, wherever that is', () => {
  for (const ease of SPRINGS)
    for (const span of SPANS) {
      const s = mountSpring('C', ease, span === undefined ? {} : { span });
      const read = readPicture(s.root());
      const { duration, bounce } = springOf(ease)!;
      assert.ok(near((read.feels - read.left) / (read.settles - read.left), feltOf({ duration, bounce }) / duration, 0.02 / (read.settles - read.left) + 1e-9), `${ease} over ${span}`);
      cleanup();
    }
});

// ------------------------------------------------------------------------------------------- the picture dragged

const HALF = 'spring(0.6, 0.3)';
const FELT = feltOf(springOf(HALF)!);
const FINGER = { pointerType: 'touch', pointerId: 2 };
const rulers = (s: ReturnType<typeof mountSpring>): HTMLElement[] => [...s.t.host.querySelectorAll<HTMLElement>('.pu-dial__ruler')];
const running = (s: ReturnType<typeof mountSpring>): boolean => s.t.host.querySelector('.pu-dial[data-running]') !== null;

test('the picture dragged: it follows the hand from where it is pressed, sideways longer and up bouncier, and commits once', async () => {
  const s = mountSpring('C', HALF);
  const at = (): string[] => [...s.facts().slice(0, 1), s.bounce().getAttribute('aria-valuenow')!] as string[];
  await down(s.graph(), 200, 100);
  assert.equal(s.probe.inputs.length, 0, 'a press changes nothing');
  await move(s.graph(), 204, 100);
  assert.equal(s.probe.inputs.length, 1);
  assert.ok(near(feltOf(springOf(s.probe.inputs[0]!)!), 0.38, 1e-3), `4 px longer, no more: ${s.probe.inputs[0]}`);
  assert.equal(springOf(s.probe.inputs[0]!)!.bounce, 0.3, 'straight sideways the bounce is as it was');
  await move(s.graph(), 218, 100);
  const longer = springOf(s.probe.inputs.at(-1)!)!;
  assert.ok(feltOf(longer) > 0.45 && longer.bounce === 0.3, `longer: ${s.probe.inputs.at(-1)}`);
  await move(s.graph(), 200, 60);
  const bouncier = springOf(s.probe.inputs.at(-1)!)!;
  assert.ok(bouncier.bounce > 0.7 && near(feltOf(bouncier), FELT, 1e-4), `straight up it feels as long as it did: ${s.probe.inputs.at(-1)}`);
  assert.deepEqual(at(), ['Feels 0.36 s', String(bouncier.bounce)], 'the line and the control follow, a frame at a time');
  await up(s.graph(), 200, 60);
  assert.equal(s.probe.commits.length, 1);
  assert.equal(s.probe.commits[0]!.from, HALF);
  assert.equal(s.probe.commits[0]!.value, s.probe.inputs.at(-1));
  assert.equal(s.probe.commits[0]!.label, 'Spring');
  assert.match(s.probe.commits[0]!.gesture, /^drag:/);
});

test('the picture dragged and brought back is told as a cancel, to the very spelling it began from', async () => {
  // A spelling this pad would not write itself: 0.6034 s is no hundredth of a felt length.
  const odd = 'spring(0.6034, 0.313)';
  const s = mountSpring('E', odd);
  await down(s.graph(), 200, 100);
  await move(s.graph(), 240, 70);
  assert.notEqual(s.stored(), odd);
  await move(s.graph(), 200, 100);
  assert.equal(s.stored(), odd, 'under the hand it is itself again');
  await up(s.graph(), 200, 100);
  assert.deepEqual([s.probe.commits.length, s.probe.cancels], [0, [odd]]);
});

test('⌥ makes the picture’s drag ten times finer, from where the hand is, and ⇧ holds it to every tenth mark', async () => {
  const s = mountSpring('C', HALF);
  await down(s.graph(), 200, 100);
  await move(s.graph(), 200, 92);
  assert.equal(springOf(s.probe.inputs.at(-1)!)!.bounce, 0.4, '8 px, a tenth');
  await move(s.graph(), 200, 84, { altKey: true });
  assert.equal(springOf(s.probe.inputs.at(-1)!)!.bounce, 0.41, '8 px more, ten times finer: a hundredth');
  await move(s.graph(), 200, 76, { altKey: true });
  assert.equal(springOf(s.probe.inputs.at(-1)!)!.bounce, 0.42);
  await move(s.graph(), 200, 60, { shiftKey: true });
  assert.equal(springOf(s.probe.inputs.at(-1)!)!.bounce, 0.6, 'a tenth at a time');
  await up(s.graph(), 200, 60, { shiftKey: true });
  assert.equal(s.probe.commits.length, 1);
  // Sideways the same: 60 px with ⌥ go as far as 6 without, a step longer (0.36 to 0.396 s), told to the thousandth.
  const wide = mountSpring('C', HALF);
  await down(wide.graph(), 100, 100);
  await move(wide.graph(), 160, 100, { altKey: true });
  assert.equal(wide.feels().getAttribute('aria-valuenow'), '0.396');
  await up(wide.graph(), 160, 100, { altKey: true });
});

test('the picture’s drag ends at the limits, rounded inward, and never leaves what a spring may be', async () => {
  const s = mountSpring('C', HALF);
  await down(s.graph(), 200, 100);
  for (const [x, y] of [[900, -400], [-900, 900], [900, 900], [-900, -400]] as const) {
    await move(s.graph(), x, y);
    const { duration, bounce } = springOf(s.probe.inputs.at(-1)!)!;
    const felt = feltOf({ duration, bounce });
    assert.ok(bounce >= 0 && bounce <= 0.9 && duration >= 0.05 && duration <= 10, `${s.probe.inputs.at(-1)}`);
    assert.ok(felt >= 0.1 - 1e-4 && felt <= 2 + 1e-4, `feels ${felt}`);
  }
  // At a bounce of 0.9 a spring feels a tenth of its length: two seconds of it would take longer than ten.
  await move(s.graph(), 900, -400);
  assert.ok(springOf(s.probe.inputs.at(-1)!)!.duration <= 10);
  await up(s.graph(), 900, -400);
  assert.equal(s.probe.commits.length, 1);
});

test('Esc, a second finger and the part going away each end the picture’s drag with one cancel, back to where it began', async (t) => {
  holdsWait(t);
  for (const how of ['Esc', 'a second finger', 'unmount'] as const) {
    const s = mountSpring('E', HALF);
    const more = how === 'a second finger' ? { pointerType: 'touch' } : {};
    await down(s.graph(), 200, 100, more);
    await move(s.graph(), 212, 100, more);
    await move(s.graph(), 240, 130, more);
    assert.ok(s.probe.inputs.length > 0, how);
    if (how === 'Esc') await escape();
    else if (how === 'unmount') s.t.unmount();
    else await down(s.graph(), 100, 100, { ...more, pointerId: 2 });
    if (how !== 'unmount') {
      const told = s.probe.inputs.length;
      await move(s.graph(), 260, 130, more);
      await up(s.graph(), 260, 130, more);
      assert.equal(s.probe.inputs.length, told, `${how}: what comes after is not heard`);
      assert.equal(s.stored(), HALF, how);
    }
    assert.deepEqual([s.probe.commits.length, s.probe.cancels], [0, [HALF]], how);
    cleanup();
  }
});

test('up and down a finger scrolls the page over the picture and sets nothing; begun sideways it is the spring’s, and then goes both ways', async (t) => {
  holdsWait(t);
  const s = mountSpring('C', HALF);
  /** Whether the browser is left free to scroll by the finger's move. */
  const scrolls = (): boolean => {
    const event = new dom.Event('touchmove', { bubbles: true, cancelable: true });
    s.graph().firstElementChild!.dispatchEvent(event);
    return !event.defaultPrevented;
  };
  for (const [x, y] of [[200, 88], [200, 112], [206, 91], [193, 109]] as const) {
    await down(s.graph(), 200, 100, FINGER);
    assert.ok(scrolls());
    await move(s.graph(), x, y, FINGER);
    // The page has it for as long as it lasts, wherever it goes.
    await move(s.graph(), 280, 40, FINGER);
    assert.ok(scrolls(), `to ${x}, ${y}: the page scrolls`);
    await up(s.graph(), 280, 40, FINGER);
  }
  assert.deepEqual([s.probe.inputs.length, s.probe.commits.length, s.probe.cancels.length, s.stored()], [0, 0, 0, HALF]);
  await down(s.graph(), 200, 100, FINGER);
  await move(s.graph(), 209, 92, FINGER);
  assert.equal(s.probe.inputs.length, 1, 'more across than up');
  assert.ok(!scrolls(), 'the page no longer scrolls');
  await move(s.graph(), 209, 60, FINGER);
  assert.ok(springOf(s.probe.inputs.at(-1)!)!.bounce > 0.7, 'straight up from there it is bouncier');
  await up(s.graph(), 209, 60, FINGER);
  assert.equal(s.probe.commits.length, 1);
  assert.ok(scrolls());
  // A mouse scrolls by its wheel, and a pen is as sure as a mouse: they begin in either direction.
  for (const pointerType of ['mouse', 'pen']) {
    const before: number = s.probe.commits.length;
    await down(s.graph(), 200, 100, { pointerType });
    await move(s.graph(), 200, 116, { pointerType });
    await up(s.graph(), 200, 116, { pointerType });
    assert.equal(s.probe.commits.length, before + 1, pointerType);
  }
});

// ---------------------------------------------------------------------------------------------- the two controls

test('a control dragged: every input is a spring, the other number kept, one commit; Esc and a drag back are one cancel', async () => {
  const s = mountSpring('C', HALF);
  // A bounce of 0 to 0.9 over a track of 200 px.
  await drag(s.bounce(), [[100, 10], [120, 10], [140, 10]]);
  assert.ok(s.probe.inputs.length >= 2);
  for (const input of s.probe.inputs) assert.ok(near(feltOf(springOf(input)!), FELT, 1e-4), `it feels as long: ${input}`);
  assert.deepEqual(s.probe.commits.map((c) => [c.value, c.from, c.label]), [[s.probe.inputs.at(-1), HALF, 'Spring']]);
  const bounced = s.probe.commits[0]!.value;
  await drag(s.feels(), [[100, 10], [110, 10], [130, 10]]);
  assert.equal(s.probe.commits.length, 2);
  assert.equal(springOf(s.probe.commits[1]!.value)!.bounce, springOf(bounced)!.bounce);
  assert.equal(s.probe.commits[1]!.from, bounced);
  const before = s.stored();
  await drag(s.bounce(), [[100, 10], [60, 10], [20, 10]], { release: false });
  assert.notEqual(s.stored(), before);
  await escape();
  assert.deepEqual([s.probe.commits.length, s.probe.cancels, s.stored()], [2, [before], before]);
  await up(s.bounce(), 20, 10);
  await drag(s.feels(), [[100, 10], [60, 10], [100, 10]]);
  assert.deepEqual([s.probe.commits.length, s.probe.cancels], [2, [before, before]]);
});

test('the keys of a control: a step, ⇧ ten, ⌥ a tenth, the ends; one commit a press, a held key one when it is let go', async () => {
  const s = mountSpring('C', 'spring(0.5941, 0.3)');
  const last = (): Spring => springOf(s.probe.commits.at(-1)!.value)!;
  assert.equal(s.facts()[0], 'Feels 0.36 s');
  await press(s.feels(), 'ArrowUp');
  assert.equal(s.facts()[0], 'Feels 0.37 s');
  await press(s.feels(), 'ArrowRight', 0, { shiftKey: true });
  assert.equal(s.facts()[0], 'Feels 0.47 s');
  await press(s.feels(), 'ArrowLeft', 0, { altKey: true });
  assert.deepEqual([s.feels().getAttribute('aria-valuenow'), s.facts()[0]], ['0.469', 'Feels 0.47 s'], 'the control has the thousandth');
  assert.equal(s.probe.commits.length, 3);
  await press(s.bounce(), 'ArrowUp', 5);
  assert.deepEqual([s.probe.commits.length, last().bounce], [4, 0.36]);
  assert.ok(near(feltOf(last()), 0.469, 5e-5), 'the length it was set to is kept, to the thousandth');
  await press(s.bounce(), 'Home');
  assert.equal(last().bounce, 0);
  await press(s.bounce(), 'End');
  assert.equal(last().bounce, 0.9);
  assert.equal(s.probe.commits.length, 6);
  // At a bounce of 0.9 it feels a small share of its length: End stops where the spring would last ten seconds.
  await press(s.feels(), 'End');
  assert.ok(last().duration <= 10 && last().duration > 9.98, `${last().duration}`);
});

test('a held key and Esc: one cancel, and the key’s repeats after it are not heard', async () => {
  const s = mountSpring('E', HALF);
  await press(s.bounce(), 'ArrowUp', 4, {}, false);
  assert.ok(s.probe.inputs.length >= 4);
  await act(async () => key(s.bounce(), 'keydown', 'Escape'));
  const told = s.probe.inputs.length;
  await act(async () => key(s.bounce(), 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(s.bounce(), 'keyup', 'ArrowUp'));
  assert.deepEqual([s.probe.inputs.length, s.probe.commits.length, s.probe.cancels, s.stored()], [told, 0, [HALF], HALF]);
});

test('a double click on a control’s name puts back that number alone: feels 0.36 s, or a bounce of 0.3', async () => {
  const s = mountSpring('C', 'spring(1.2, 0.6)');
  const names = s.t.host.querySelectorAll('.pu-value-row__name');
  await twice(names[0]!);
  assert.deepEqual([springOf(s.probe.commits[0]!.value)!.bounce, s.facts()[0], s.probe.commits[0]!.label], [0.6, 'Feels 0.36 s', 'Feels reset']);
  await twice(names[1]!);
  assert.deepEqual([springOf(s.probe.commits[1]!.value)!.bounce, s.facts()[0], s.probe.commits.length], [0.3, 'Feels 0.36 s', 2]);
  assert.match(s.probe.commits[1]!.gesture, /^reset:/);
});

// ----------------------------------------------------------------------------------------- two gestures at once

test('two gestures at once: the second ends the first as its own, and the first is not heard again', async () => {
  const s = mountSpring('C', HALF);
  // A key held on a control, then the picture taken: the keys’ change is committed, then the drag’s.
  await press(s.bounce(), 'ArrowUp', 2, {}, false);
  await down(s.graph(), 200, 100);
  assert.equal(s.probe.commits.length, 1, 'the press ends the held key');
  const first = s.probe.commits[0]!.value;
  await move(s.graph(), 230, 100);
  const told = s.probe.inputs.length;
  await act(async () => key(s.bounce(), 'keydown', 'ArrowUp', { repeat: true }));
  await act(async () => key(s.bounce(), 'keyup', 'ArrowUp'));
  assert.equal(s.probe.inputs.length, told, 'the key still down is not heard');
  await up(s.graph(), 230, 100);
  assert.equal(s.probe.commits.length, 2);
  assert.equal(s.probe.commits[1]!.from, first);
  assert.equal(s.probe.cancels.length, 0);
});

test('while a pointer has hold of the picture or a control, the step keys do nothing; let go, they do again', async () => {
  const s = mountSpring('C', HALF);
  await act(async () => s.feels().focus());
  await down(s.graph(), 200, 100);
  await move(s.graph(), 200, 84);
  const told = s.probe.inputs.length;
  await press(s.feels(), 'ArrowUp', 1);
  await press(s.feels(), 'End');
  assert.equal(s.probe.inputs.length, told);
  await up(s.graph(), 200, 84);
  assert.equal(s.probe.commits.length, 1);
  await press(s.feels(), 'ArrowUp');
  assert.equal(s.probe.commits.length, 2);
});

test('a value given during a gesture is not drawn under the hand, and is what the next one begins from', async () => {
  const s = mountSpring('N', HALF);
  await down(s.graph(), 200, 100);
  await move(s.graph(), 200, 84);
  await up(s.graph(), 200, 84);
  assert.equal(s.stored(), HALF, 'an application that applies nothing: the pad draws what it is given');
  await act(async () => s.probe.set('spring(1, 0.5)'));
  assert.equal(s.stored(), 'spring(1, 0.5)');
  await press(s.bounce(), 'ArrowUp');
  assert.equal(s.probe.commits.at(-1)!.from, 'spring(1, 0.5)');
});

// ------------------------------------------------------------------------------------- a key nearer than it settles

test('squeezed: the picture ends at the key, the line says when it settles, and a button (no warning) commits a spring that settles on it', async () => {
  const s = mountSpring('C', HALF, { span: 0.3 });
  assert.ok(s.root().hasAttribute('data-squeezed'));
  assert.equal(readPicture(s.root()).lands, 'the key');
  assert.equal(readPicture(s.root()).settles, readPicture(s.root()).right);
  assert.deepEqual(s.facts().slice(0, 2), ['Feels 0.36 s', 'Settles 0.60 s']);
  assert.equal(s.settle()?.textContent, 'Settle on the key');
  assert.equal(s.t.host.querySelectorAll('[role="alert"], [data-tone="warning"], .pu-field-line').length, 0);
  await act(async () => s.settle()!.focus());
  await act(async () => s.settle()!.click());
  assert.deepEqual(s.probe.commits.map((c) => [c.value, c.from, c.label]), [['spring(0.3, 0.3)', HALF, 'Spring']]);
  assert.match(s.probe.commits[0]!.gesture, /^set:/);
  assert.ok(!s.root().hasAttribute('data-squeezed'));
  assert.equal(readPicture(s.root()).lands, 'settles');
  same(s.settle(), null);
  same(dom.document.activeElement, s.feels());
});

test('the button to settle on the key, pressed while a flicked scale still runs: that ends with its own commit, and the spring keeps the bounce it reached', async (t) => {
  holdsWait(t);
  const s = mountSpring('C', HALF, { touch: true, span: 0.3 });
  const [, bounce] = rulers(s);
  await down(bounce!, 600, 10, FINGER);
  for (const x of [590, 570, 550, 530]) await move(bounce!, x, 10, FINGER);
  await up(bounce!, 530, 10, { ...FINGER, buttons: 0 });
  await act(async () => frame());
  assert.ok(running(s));
  const reached = s.probe.inputs.at(-1)!;
  assert.notEqual(springOf(reached)!.bounce, 0.3);
  await act(async () => s.settle()!.click());
  assert.deepEqual(s.probe.commits.map((c) => [c.from, c.value]), [[HALF, reached], [reached, `spring(0.3, ${springOf(reached)!.bounce})`]]);
  assert.ok(!running(s));
});

test('its line is there with the button and without, while there is a key; and nothing the line above says takes more room than is kept for it', async () => {
  assert.equal(mountSpring('C', HALF).t.host.querySelectorAll('.pu-springpad__key').length, 0);
  cleanup();
  for (const span of [0.3, 4]) {
    const s = mountSpring('C', HALF, { span });
    assert.equal(s.t.q('.pu-springpad__key').querySelectorAll('button').length, span === 0.3 ? 1 : 0);
    cleanup();
  }
  // The longest, the shortest and the bounciest, taken over the whole picture and back: figures of one width are counted.
  for (const ease of ['spring(10, 0.45)', 'spring(0.05, 0.9)', 'spring(0.4021, 0.313)', 'linear']) {
    const s = mountSpring('C', ease);
    const kept = [...s.t.host.querySelectorAll<HTMLElement>('.pu-springpad__fact')];
    const roomOf = (el: Element): string => el.getAttribute('data-room')!;
    const [facts, stored] = [kept.map(roomOf), roomOf(s.t.q('.pu-springpad__stored'))];
    await down(s.graph(), 0, 0);
    for (const [x, y] of [[3, 7], [40, -30], [90, 60], [-37, -72], [-90, 80], [11, 41], [70, -72], [0, 1]] as const) {
      await move(s.graph(), x, y, { altKey: x % 2 === 1 });
      kept.forEach((el, i) => assert.ok(el.textContent!.length <= facts[i]!.length, `“${el.textContent}” in the room of “${facts[i]}”`));
      assert.ok(s.stored()!.length <= stored.length, `“${s.stored()}” in the room of “${stored}”`);
      assert.deepEqual([kept.map(roomOf), roomOf(s.t.q('.pu-springpad__stored'))], [facts, stored], 'the room is one all the while');
    }
    await up(s.graph(), 0, 1);
    cleanup();
  }
});

test('the button to settle on the key comes and goes at the end of a gesture, never while a hand is on the spring', async () => {
  // Also where the application applies every input as it comes (E), which draws the pad again in the middle of it.
  for (const consumer of ['C', 'E'] as const) {
    const s = mountSpring(consumer, HALF, { span: 0.55 });
    assert.ok(s.settle());
    await drag(s.feels(), [[100, 10], [80, 10], [0, 10]], { release: false });
    assert.ok(!s.root().hasAttribute('data-squeezed'), 'shorter than the key now');
    assert.ok(s.settle(), 'nothing under the picture moves meanwhile');
    await up(s.feels(), 0, 10);
    same(s.settle(), null);
    await drag(s.feels(), [[0, 10], [80, 10], [150, 10]], { release: false });
    assert.ok(s.root().hasAttribute('data-squeezed'));
    same(s.settle(), null);
    await up(s.feels(), 150, 10);
    assert.ok(s.settle());
    s.t.unmount();
  }
});

test('a key of no time, or none, squeezes nothing; one a ten-thousandth of a second short of it does', () => {
  for (const span of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 0.6, 0.60001]) {
    const s = mountSpring('C', HALF, { span });
    assert.ok(!s.root().hasAttribute('data-squeezed') && !s.settle(), String(span));
    cleanup();
  }
  assert.ok(mountSpring('C', HALF, { span: 0.5999 }).settle());
});

test('a key nearer than the shortest spring: it is squeezed, and nothing offers what cannot be stored', () => {
  const s = mountSpring('C', 'spring(0.05, 0.3)', { span: 0.02 });
  assert.ok(s.root().hasAttribute('data-squeezed'));
  same(s.settle(), null);
});

// ------------------------------------------------------------------------------------- an easing that is no spring

const CSS = 'cubic-bezier(0.25, 0.1, 0.25, 1)';

test('an easing that is no spring is drawn as one that lands where it does, says so, and stays itself until it is changed', async () => {
  for (const ease of [CSS, 'linear', 'hold', 'steps(4)']) {
    const s = mountSpring('C', ease, { span: 0.8 });
    assert.equal(s.root().getAttribute('data-kind'), kindOf(ease));
    assert.deepEqual(s.facts(), ['Not a spring. A change makes it one.']);
    assert.equal(s.stored(), ease);
    assert.ok(!s.root().hasAttribute('data-squeezed'));
    // The spring of no bounce that settles on the key: read back from the drawing.
    const read = readPicture(s.root());
    for (const p of [0.1, 0.3, 0.6, 0.9]) assert.ok(near(read.heightAt(read.left + p * (read.right - read.left)), read.zero - easeAt('spring(0.8, 0)', p) * (read.zero - read.one), THIRD), `${ease} at ${p}`);
    assert.equal(s.bounce().getAttribute('aria-valuenow'), '0');
    for (const el of [s.feels(), s.bounce()]) await act(async () => el.focus());
    // A press on the picture that never moves is no change.
    await down(s.graph(), 100, 100);
    await up(s.graph(), 100, 100);
    assert.equal(s.probe.inputs.length + s.probe.commits.length, 0);
    cleanup();
  }
  // With no key to say how long it lasts, it feels as long as a reset does.
  const free = mountSpring('C', CSS);
  assert.equal(free.feels().getAttribute('aria-valuenow'), '0.36');
});

test('the first change of an easing that is no spring commits a spring and says so; Esc before it gives the easing back', async () => {
  // Drawn again at every input or only as the gesture ends: the three facts take the sentence's place at once.
  for (const kind of ['C', 'E'] as const) {
    const held = mountSpring(kind, CSS, { span: 0.8 });
    await drag(held.bounce(), [[0, 10], [20, 10], [40, 10]], { release: false });
    assert.equal(held.facts().length, 3, 'a spring under the hand');
    await escape();
    await up(held.bounce(), 40, 10);
    assert.deepEqual([held.probe.commits.length, held.probe.cancels, held.stored(), held.facts().length], [0, [CSS], CSS, 1]);
    cleanup();
  }
  const s = mountSpring('E', CSS, { span: 0.8 });
  await press(s.bounce(), 'ArrowUp', 2);
  assert.deepEqual(s.probe.commits.map((c) => [springOf(c.value)!.bounce, c.from, c.label]), [[0.03, CSS, 'Changed to a spring']]);
  assert.equal(s.root().getAttribute('data-kind'), 'spring');
  await press(s.bounce(), 'ArrowUp');
  assert.equal(s.probe.commits[1]!.label, 'Spring', 'a spring from then on');
  cleanup();
  // The reset of a number says its own name on a spring; on another easing, what it did.
  const reset = mountSpring('C', CSS);
  await twice(reset.t.host.querySelectorAll('.pu-value-row__name')[1]!);
  assert.deepEqual(reset.probe.commits.map((c) => [springOf(c.value)!.bounce, c.label]), [[0.3, 'Changed to a spring']]);
  cleanup();
  // Ended by another gesture, it says the same.
  const left = mountSpring('C', CSS);
  await press(left.bounce(), 'ArrowUp', 1, {}, false);
  await down(left.graph(), 100, 100);
  assert.deepEqual(left.probe.commits.map((c) => c.label), ['Changed to a spring']);
});

// ---------------------------------------------------------------------------------------------- off, and its menu

test('off: nothing answers, its reason is its description, and the dot stands at the end', async () => {
  const plays = watchAnimations();
  try {
    const s = mountSpring('C', HALF, { disabled: 'The layer is locked', span: 0.3 });
    const described = dom.document.getElementById(s.root().getAttribute('aria-describedby')!)!;
    assert.equal(described.textContent, 'The layer is locked');
    assert.ok(s.root().hasAttribute('data-disabled'));
    await drag(s.graph(), [[200, 100], [240, 60]]);
    await drag(s.bounce(), [[100, 10], [160, 10]]);
    await press(s.feels(), 'ArrowUp');
    await twice(s.t.host.querySelectorAll('.pu-value-row__name')[0]!);
    await act(async () => s.settle()!.click());
    rightClick(s.graph());
    let kept = '';
    Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (kept = text), readText: async () => 'spring(1, 0.5)' } });
    dom.document.documentElement.setAttribute('data-os', 'mac');
    for (const name of ['c', 'v']) await act(async () => key(s.feels(), 'keydown', name, { metaKey: true, ctrlKey: true }));
    assert.equal(kept, '', 'nor copied by its keys');
    assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0);
    assert.equal(plays.live().length, 0);
    s.set({ disabled: false });
    assert.equal(plays.live().length, 1, 'on again, it runs');
    assert.ok(!s.root().hasAttribute('aria-describedby'));
  } finally {
    plays.stop();
  }
});

const menus = (): HTMLElement[] => [...dom.document.querySelectorAll<HTMLElement>('[role="menu"]')];
const line = (words: string): HTMLElement => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(words))!;

test('a right click on the pad opens the easing’s menu, on a control the number’s, one menu at a time; ⇧ F10 the same', async () => {
  const s = mountSpring('C', HALF, { span: 0.3 });
  rightClick(s.graph());
  assert.equal(menus().length, 1);
  assert.deepEqual([...menus()[0]!.querySelectorAll('[role="menuitem"]')].map((el) => el.querySelector('.pu-menu__word')?.textContent), ['Copy easing', 'Paste easing', 'Copy as CSS', 'Linear', 'Hold']);
  await escape();
  assert.equal(menus().length, 0);
  rightClick(s.bounce());
  assert.equal(menus().length, 1);
  assert.ok(line('Copy the value'));
  await escape();
  await act(async () => s.feels().focus());
  await act(async () => key(s.feels(), 'keydown', 'F10', { shiftKey: true }));
  assert.equal(menus().length, 1);
  assert.ok(line('Copy the value'));
  await escape();
  await act(async () => s.settle()!.focus());
  await act(async () => key(s.settle()!, 'keydown', 'F10', { shiftKey: true }));
  assert.equal(menus().length, 1);
  assert.ok(line('Copy easing'));
  await act(async () => line('Hold').click());
  assert.deepEqual(s.probe.commits.map((c) => [c.value, c.from, c.label]), [['hold', HALF, 'Spring']]);
});

test('⌃⌘C and the copy button write the stored spelling, ⌃⌘V reads one: one commit, and nothing for what is no easing', async () => {
  let kept = '';
  let there = 'spring(1, 0.5)';
  Object.defineProperty(dom.navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => void (kept = text), readText: async () => there } });
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const s = mountSpring('C', 'spring(0.6034, 0.313)');
  await act(async () => key(s.feels(), 'keydown', 'c', { metaKey: true, ctrlKey: true }));
  assert.deepEqual([kept, said()], ['spring(0.6034, 0.313)', 'Copied']);
  kept = '';
  await act(async () => s.t.q<HTMLButtonElement>('.pu-springpad__copy').click());
  assert.equal(kept, 'spring(0.6034, 0.313)');
  await act(async () => key(s.bounce(), 'keydown', 'v', { metaKey: true, ctrlKey: true }));
  assert.deepEqual(s.probe.commits.map((c) => [c.value, c.from]), [['spring(1, 0.5)', 'spring(0.6034, 0.313)']]);
  there = 'no easing';
  await act(async () => key(s.bounce(), 'keydown', 'v', { metaKey: true, ctrlKey: true }));
  assert.equal(s.probe.commits.length, 1);
  there = 'spring(1, 0.5)';
  await act(async () => key(s.bounce(), 'keydown', 'v', { metaKey: true, ctrlKey: true }));
  assert.equal(s.probe.commits.length, 1, 'pasted where it is already: nothing');
  // One that is no spring is copied as it is stored, not as it is shown.
  cleanup();
  const other = mountSpring('C', CSS);
  await act(async () => other.t.q<HTMLButtonElement>('.pu-springpad__copy').click());
  assert.equal(kept, CSS);
});

const said = (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';

test('a commit is said once, whole: how long it feels, when it settles, its bounce, and that it is squeezed', async () => {
  const s = mountSpring('C', HALF, { span: 0.3 });
  await press(s.bounce(), 'ArrowUp', 1);
  const { duration } = springOf(s.probe.commits[0]!.value)!;
  assert.equal(said(), `Spring, feels 0.36 seconds, settles ${duration.toFixed(2)} seconds, bounce 0.32. Squeezed to land on the key: it settles in ${duration.toFixed(2)} s, the key is at 0.30 s`);
  await act(async () => s.settle()!.click());
  assert.match(said(), /^Spring, feels 0\.18\d? seconds, settles 0\.30 seconds, bounce 0\.32$/);
  // One that is no spring any more, by its kind and its numbers.
  rightClick(s.graph());
  await act(async () => [...dom.document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent!.startsWith('Linear'))!.click());
  assert.equal(s.probe.commits.at(-1)!.value, 'linear');
  assert.match(said(), /^Linear/);
});

test('the words are the page’s: a provider’s take the place of any of them, in the page’s own figures', async () => {
  dom.document.documentElement.setAttribute('lang', 'de');
  try {
    // Two of them, one inside the other: the inner one leaves the outer one's words where it has none.
    const inner = h(MessagesProvider, { messages: { motion: { settleOnKey: 'Auf den Key', feelsFor: (n: string) => `Gefühlt ${n} s` } }, children: h(SpringPad, { ease: HALF, span: 0.3, onCommit: () => {} }) });
    const t = mountTree(h(MessagesProvider, { messages: { motion: { spring: 'Feder', feels: 'Gefühlt', settleOnKey: 'Auf dem Key' } }, children: inner }));
    assert.equal(t.q('.pu-springpad').getAttribute('aria-label'), 'Feder');
    assert.equal(t.q('.pu-springpad__settle').textContent, 'Auf den Key');
    assert.equal(t.q('.pu-springpad__fact').textContent, 'Gefühlt 0,36 s');
    assert.equal(t.q('.pu-springpad__graph').getAttribute('aria-label'), 'Spring: feels 0,36 seconds, bounce 0,3');
    assert.equal(t.q('.pu-value-row__word').textContent, 'Gefühlt');
    assert.equal(t.q('.pu-springpad__spelling').textContent, HALF, 'the stored spelling is nobody’s language');
  } finally {
    cleanup();
    dom.document.documentElement.removeAttribute('lang');
  }
});

// --------------------------------------------------------------------------------------------------- the dot’s run

test('the dot runs in the spring’s own time and rests; it stands at the end under a hand, out of view and under less motion', async () => {
  const plays = watchAnimations();
  const less = lessMotion(false);
  try {
    const s = mountSpring('C', HALF);
    const dot = s.t.q('.pu-springpad__dot');
    const atEnd = (): boolean => readDot(s.root(), 320, 150).every((n, i) => near(n, readPicture(s.root()).points.at(-1)![i]!, 0.01));
    const [one] = plays.live();
    assert.equal(plays.live().length, 1);
    same(one!.on, dot);
    // Without a key the picture goes on 0.35 s after it settles, and the dot rests 0.6 s more: 1.55 s, over and over.
    assert.deepEqual([one!.options.duration, one!.options.iterations], [1550, Infinity]);
    assert.ok(atEnd(), 'where it stands when nothing runs');
    await down(s.graph(), 200, 100);
    assert.equal(plays.live().length, 1, 'a press alone stops nothing');
    await move(s.graph(), 200, 84);
    assert.equal(plays.live().length, 0, 'under the hand it stands at the end');
    assert.ok(atEnd());
    await move(s.graph(), 200, 76);
    assert.equal(plays.live().length, 0);
    await up(s.graph(), 200, 76);
    assert.equal(plays.live().length, 1, 'let go, it runs the new spring');
    assert.equal(plays.live()[0]!.options.duration, Math.round((springOf(s.probe.commits[0]!.value)!.duration + 0.95) * 1e4) / 10);
    scroll(false);
    assert.equal(plays.live().length, 0, 'out of view');
    scroll(true);
    assert.equal(plays.live().length, 1);
    less.change(true);
    assert.equal(plays.live().length, 0, 'less motion');
    less.change(false);
    assert.equal(plays.live().length, 1);
    const made = plays.played.length;
    s.set({ label: 'Arrives' });
    assert.equal(plays.played.length, made, 'a render that changes nothing of the spring leaves it running');
    s.t.unmount();
    assert.equal(plays.live().length, 0, 'gone with the part');
    // Where the application applies every input as it comes, the pad is drawn again under the hand: the dot stands on.
    const each = mountSpring('E', HALF);
    await down(each.graph(), 200, 100);
    for (const y of [84, 76, 68]) {
      await move(each.graph(), 200, y);
      assert.equal(plays.live().length, 0, String(y));
    }
    await up(each.graph(), 200, 68);
    assert.equal(plays.live().length, 1);
  } finally {
    scroll(true);
    less.stop();
    plays.stop();
  }
});

test('a gesture brought back or cancelled sets the dot running again', async () => {
  const plays = watchAnimations();
  try {
    const s = mountSpring('C', HALF);
    for (const how of ['Esc', 'back'] as const) {
      await down(s.graph(), 200, 100);
      await move(s.graph(), 200, 84);
      assert.equal(plays.live().length, 0, how);
      if (how === 'Esc') await escape();
      else await move(s.graph(), 200, 100);
      await up(s.graph(), 200, 100);
      assert.equal(plays.live().length, 1, how);
    }
    assert.equal(s.probe.commits.length, 0);
  } finally {
    plays.stop();
  }
});

// ------------------------------------------------------------------------------------------------- under a finger


test('a finger held on the picture opens the easing’s menu and lets the picture go; held on a number, on a dial or on a button it opens theirs, one', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const hold = async (el: Element): Promise<void> => {
      await down(el, 200, 10, FINGER);
      await act(async () => mock.timers.tick(600));
    };
    const s = mountSpring('C', HALF);
    await hold(s.graph());
    assert.equal(menus().length, 1);
    assert.ok(line('Copy easing'));
    // Sideways, the way a drag of the picture begins.
    for (const x of [212, 240, 270]) await move(s.graph(), x, 0, FINGER);
    await up(s.graph(), 270, 0, { ...FINGER, buttons: 0 });
    assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0, 'the finger that held it drags nothing');
    await escape();
    await hold(s.bounce());
    assert.equal(menus().length, 1);
    assert.ok(line('Copy the value'));
    await up(s.bounce(), 200, 10, { ...FINGER, buttons: 0 });
    await escape();
    await hold(s.t.q('.pu-springpad__copy'));
    assert.equal(menus().length, 0, 'a button is pressed, not held');
    cleanup();
    const dials = mountSpring('C', HALF, { touch: true });
    await hold(rulers(dials)[0]!);
    assert.equal(menus().length, 0, 'a scale is held to be turned');
    await up(rulers(dials)[0]!, 200, 10, { ...FINGER, buttons: 0 });
    await hold(dials.t.q('.pu-dial__name'));
    assert.equal(menus().length, 1);
    assert.ok(line('Copy easing'));
    assert.equal(dials.probe.inputs.length, 0);
  } finally {
    mock.timers.reset();
  }
});

test('wherever the pad stands, a finger held on its picture, its words or a dial’s name opens the easing’s menu, and on a scale none', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const lines = ['Copy easing', 'Paste easing', 'Copy as CSS', 'Linear', 'Hold'];
    const parts: [string, number][] = [['.pu-springpad__graph', 0], ['.pu-springpad__fact', 0], ['.pu-springpad__spelling', 0], ['.pu-dial__name', 0], ['.pu-dial__name', 1], ['.pu-dial__ruler', 0]];
    for (const [place, round] of Object.entries(PLACES))
      for (const [part, nth] of parts) {
        const s = mountSpring('C', HALF, { round });
        await down(s.t.host.querySelectorAll(part)[nth]!, 200, 10, FINGER);
        await act(async () => mock.timers.tick(600));
        const heard = menus().flatMap((menu) => [...menu.querySelectorAll('.pu-menu__word')].map((el) => el.textContent!));
        // By itself it opens its own lines; a provider adds its own after them. (In a row with none the row’s opens too.)
        const expected = part === '.pu-dial__ruler' ? [] : place.includes('provider') ? [...lines, 'Pin it'] : lines;
        assert.deepEqual(place === 'in a row' ? heard.filter((word) => lines.includes(word)) : heard, expected, `${place}, ${part} ${nth}`);
        assert.equal(s.probe.inputs.length + s.probe.commits.length + s.probe.cancels.length, 0, place);
        cleanup();
      }
  } finally {
    mock.timers.reset();
  }
});

test('under a finger the two numbers are dials: a flick runs on and commits once at rest, and the other number is kept', async () => {
  const s = mountSpring('C', HALF, { touch: true });
  assert.equal(rulers(s).length, 2);
  assert.equal(s.t.host.querySelectorAll('.pu-value-row').length, 0);
  assert.equal(s.t.q('.pu-springpad__controls').getAttribute('data-form'), 'dials');
  const [, bounce] = rulers(s);
  await down(bounce!, 600, 10, FINGER);
  for (const x of [590, 570, 550, 530]) await move(bounce!, x, 10, FINGER);
  await up(bounce!, 530, 10, { ...FINGER, buttons: 0 });
  assert.ok(running(s), 'running on');
  assert.equal(s.probe.commits.length, 0);
  for (let i = 0; i < 400 && running(s); i += 1) await act(async () => frame());
  assert.equal(s.probe.commits.length, 1, 'at rest');
  assert.equal(s.probe.commits[0]!.value, s.probe.inputs.at(-1));
  for (const input of s.probe.inputs) assert.ok(near(feltOf(springOf(input)!), FELT, 1e-4), input);
});

test('a press on the picture, or on the other dial, stops a flick still running where it is: it commits there, as its own', async (t) => {
  holdsWait(t);
  for (const on of ['the picture', 'the other dial'] as const) {
    const s = mountSpring('C', HALF, { touch: true });
    const [feels, bounce] = rulers(s);
    await down(bounce!, 600, 10, FINGER);
    for (const x of [590, 570, 550, 530]) await move(bounce!, x, 10, FINGER);
    await up(bounce!, 530, 10, { ...FINGER, buttons: 0 });
    await act(async () => frame());
    assert.ok(running(s), on);
    const reached = s.probe.inputs.at(-1)!;
    const other = { ...FINGER, pointerId: 3 };
    const target = on === 'the picture' ? s.graph() : feels!;
    await down(target, 200, 100, other);
    if (on === 'the other dial') await move(target, 180, 100, other);
    assert.ok(!running(s), `${on}: stopped`);
    assert.deepEqual([s.probe.commits.length, s.probe.commits[0]?.value], [1, reached], on);
    const told = s.probe.inputs.length;
    for (let i = 0; i < 5; i += 1) await act(async () => frame());
    assert.equal(s.probe.inputs.length, told, `${on}: the run is not heard again`);
    await move(target, 150, 60, other);
    await up(target, 150, 60, { ...other, buttons: 0 });
    for (let i = 0; i < 400 && running(s); i += 1) await act(async () => frame());
    assert.equal(s.probe.commits.length, 2, on);
    assert.equal(s.probe.commits[1]!.from, reached, on);
    cleanup();
  }
});

test('a number still being typed beside the pad is kept once, before the pad tells anything: by a drag of the picture and by a press on it, not by a thumb that scrolls over it', async (t) => {
  holdsWait(t);
  /** What was kept, and how many inputs the pad had told by then. */
  const kept: [number, number][] = [];
  const beside = (page: ReactNode): ReactNode => h('div', null, h(Value, { label: 'Width', value: 10, step: 1, resetValue: 10, onCommit: (c) => void kept.push([c.value, s.probe.inputs.length]) }), page);
  const s = mountSpring('C', HALF, { round: beside });
  const field = s.t.q<HTMLInputElement>('.pu-value__input');
  await act(async () => field.focus());
  await typeInto(field, '24');
  await down(s.graph(), 200, 60, FINGER);
  for (const y of [70, 90, 120]) await move(s.graph(), 204, y, FINGER);
  assert.deepEqual([kept, s.probe.inputs.length], [[], 0], 'the page scrolls: the letters are still in hand');
  await act(async () => pointer(s.graph(), 'pointercancel', 204, { y: 120, ...FINGER }));
  await down(s.graph(), 200, 60, FINGER);
  await move(s.graph(), 215, 62, FINGER);
  assert.deepEqual(kept, [[24, 0]]);
  assert.ok(s.probe.inputs.length > 0);
  await up(s.graph(), 215, 62, FINGER);
  assert.deepEqual([kept.length, s.probe.commits.length], [1, 1]);
  const told = s.probe.inputs.length;
  await typeInto(field, '30');
  await down(s.graph(), 200, 60);
  await up(s.graph(), 200, 60);
  assert.deepEqual([kept.slice(1), s.probe.inputs.length, s.probe.commits.length], [[[30, told]], told, 1], 'a press that goes nowhere keeps it too');
  await typeInto(field, '36');
  await down(s.graph(), 200, 60);
  await move(s.graph(), 206, 60);
  await up(s.graph(), 206, 60);
  assert.deepEqual([kept.slice(2), s.probe.commits.length], [[[36, told]], 2]);
});

test('Esc while a flick runs takes it back: one cancel, and the picture where it began', async () => {
  const s = mountSpring('E', HALF, { touch: true });
  const [, bounce] = rulers(s);
  await down(bounce!, 600, 10, FINGER);
  for (const x of [590, 570, 550, 530]) await move(bounce!, x, 10, FINGER);
  await up(bounce!, 530, 10, { ...FINGER, buttons: 0 });
  assert.ok(running(s));
  await escape();
  assert.ok(!running(s));
  assert.deepEqual([s.probe.commits.length, s.probe.cancels, s.stored()], [0, [HALF], HALF]);
});

// ------------------------------------------------------------------------------------------ drawn on a server first

test('the server’s markup is the browser’s first: free, squeezed, bounce 0 and 0.9, another easing, off; at a desk and under a finger', async () => {
  const { renderToString } = await import('react-dom/server');
  const { hydrateRoot } = await import('react-dom/client');
  const states: SpringPadProps[] = [
    { ease: HALF, onCommit: () => {} },
    { ease: HALF, span: 0.3, onCommit: () => {} },
    { ease: 'spring(0.5, 0)', span: 2, onCommit: () => {} },
    { ease: 'spring(2, 0.9)', onCommit: () => {} },
    { ease: CSS, span: 0.3, onCommit: () => {} },
    { ease: HALF, disabled: 'Locked', onCommit: () => {} },
  ];
  for (const props of states)
    for (const density of ['compact', 'touch']) {
      const tree = h('div', { 'data-density': density }, h(SpringPad, props));
      const host = dom.document.createElement('div');
      host.innerHTML = renderToString(tree);
      assert.ok(host.querySelector('.pu-springpad__curve')!.getAttribute('d')!.length > 400, 'the curve is there before any script');
      const [facts, note] = ['.pu-springpad__facts', '.pu-springpad__note'].map((part) => host.querySelector(part)!.hasAttribute('hidden'));
      assert.deepEqual([facts, note], props.ease === CSS ? [true, false] : [false, true], 'and what is said of it is the one or the other');
      dom.document.body.append(host);
      const faults: string[] = [];
      const error = console.error;
      console.error = (...words: unknown[]) => void faults.push(words.map(String).join(' '));
      let root: ReturnType<typeof hydrateRoot> | undefined;
      try {
        await act(async () => {
          root = hydrateRoot(host, tree, { onRecoverableError: (e) => faults.push(String(e)) });
        });
      } finally {
        console.error = error;
      }
      assert.deepEqual(faults, []);
      act(() => root!.unmount());
      host.remove();
    }
});
