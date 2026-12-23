// Following the end: at it, it stays in view; away from it, nothing is written. In a browser's own order of a frame
// (scroller.test-helper.ts), on the file's clock.
import { dom, key, pointer, wheel } from './dom.test-helper.ts';
import { useTestClock } from './clock.test-helper.ts';
import { attachedListeners } from './listeners.test-helper.ts';
import { placeAt } from './render.test-helper.ts';
import { scrollerPage, type Scroller, type ScrollerOptions } from './scroller.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { followEnd, type Followed, type Follower } from './follow-end.ts';

useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
const undo: (() => void)[] = [];
afterEach(() => {
  for (const fn of undo.splice(0).reverse()) fn();
  mock.timers.reset();
});

type Stage = Scroller & { scroller: HTMLElement; content: HTMLElement; talk: Follower; told: Followed[]; turn(tall: number): HTMLElement; grow(turn: HTMLElement, by: number): void };

/** A view of 500 px on turns: as tall as each says. */
function stage(turns: readonly number[] = [300, 300, 300, 300], more: Partial<ScrollerOptions> = {}): Stage {
  const browser = scrollerPage({ view: 500, heightOf: (el) => Number(el.getAttribute('data-tall')), ...more });
  const scroller = dom.document.createElement('div');
  const content = dom.document.createElement('div');
  const turn = (tall: number): HTMLElement => {
    const el = dom.document.createElement('article');
    el.setAttribute('data-tall', String(tall));
    content.append(el);
    return el;
  };
  turns.forEach(turn);
  scroller.append(content);
  dom.document.body.append(scroller);
  const page = browser.use(scroller, content);
  const told: Followed[] = [];
  const talk = followEnd({ scroller, content, near: () => 40, onChange: (now) => told.push(now) });
  undo.push(() => {
    talk.stop();
    page.stop();
    scroller.remove();
  });
  page.frame();
  page.written();
  return Object.assign(page, { scroller, content, talk, told, turn, grow: (el: HTMLElement, by: number) => el.setAttribute('data-tall', String(Number(el.getAttribute('data-tall')) + by)) });
}
/** Words that make the last turn a line taller, drawn and then laid out. */
const word = (s: Stage, by = 19): void => {
  s.grow(s.content.lastElementChild as HTMLElement, by);
  s.talk.came();
};

/** Older turns, as they are put before those that are here: after `row`, or first of all. */
const older = (s: Stage, count: number, row?: Element): void => {
  for (let i = 0; i < count; i += 1) {
    const el = dom.document.createElement('article');
    el.setAttribute('data-tall', '300');
    if (row) row.after(el);
    else s.content.prepend(el);
  }
};

test('it opens at the end, at once', () => {
  const s = stage();
  assert.equal(s.left(), 0);
  assert.equal(s.top(), 700);
  assert.deepEqual(s.talk.now(), { following: true, missed: false });
});

test('at the end, words that arrive keep it in view: never more than 40 px of it below, and all of it soon after', () => {
  const s = stage();
  s.painted.length = 0;
  for (let i = 0; i < 50; i += 1) {
    word(s);
    s.frame(3);
  }
  assert.ok(s.painted.every((p) => p.left <= 40), `the farthest: ${Math.max(...s.painted.map((p) => p.left))}`);
  // It glides: the view never goes back, and a line is not a jump.
  for (let i = 1; i < s.painted.length; i += 1) assert.ok(s.painted[i]!.top >= s.painted[i - 1]!.top);
  s.frame(20);
  assert.equal(s.left(), 0);
  // And once there, nothing more is written.
  s.written();
  s.frame(5);
  assert.deepEqual(s.written(), []);
});

test('a line of words is a glide of about a fifth of a second; with less motion it is there at once', () => {
  const s = stage();
  word(s);
  s.frame();
  const first = s.left();
  assert.ok(first > 0 && first <= 19, String(first));
  s.frame(5);
  assert.ok(s.left() > 0 && s.left() < first);
  s.frame(9);
  assert.equal(s.left(), 0);

  const still = stage([300, 300, 300], { less: true });
  word(still);
  still.frame();
  assert.equal(still.left(), 0);
  still.turn(400);
  still.talk.toEnd();
  assert.equal(still.left(), 0);
});

test('a picture that loads, a turn that folds, a window made lower, taller or wider: the end is held to its edge exactly', () => {
  const s = stage();
  const each: [string, () => void][] = [
    ['a picture above', () => s.grow(s.content.children[1] as HTMLElement, 240)],
    ['a picture in the last', () => s.grow(s.content.lastElementChild as HTMLElement, 180)],
    ['a fold', () => s.grow(s.content.lastElementChild as HTMLElement, -260)],
    ['200 px lower', () => (s.view -= 200)],
    ['taller', () => (s.view += 90)],
    ['narrower: every turn taller', () => Array.from(s.content.children).forEach((el) => s.grow(el as HTMLElement, 33))],
    ['wider', () => Array.from(s.content.children).forEach((el) => s.grow(el as HTMLElement, -21))],
  ];
  for (const [what, change] of each) {
    change();
    s.frame();
    assert.equal(s.left(), 0, what);
    s.frame(2);
    assert.equal(s.left(), 0, what);
    assert.equal(s.talk.now().following, true, what);
  }
});

test('away from the end nothing is written, whatever comes, and what came is told once', () => {
  const s = stage();
  s.scroll(-200);
  s.frame();
  assert.deepEqual(s.talk.now(), { following: false, missed: false });
  s.written();
  s.told.length = 0;
  for (let i = 0; i < 50; i += 1) {
    word(s);
    s.frame();
  }
  assert.deepEqual(s.written(), []);
  assert.equal(s.top(), 500);
  assert.deepEqual(s.told, [{ following: false, missed: true }]);
  mock.timers.tick(5000);
  s.frame(3);
  assert.deepEqual(s.written(), []);
});

test('every way up lets the end go at once, in the middle of a glide: the wheel, a key, a finger, the bar', () => {
  const ways: [string, (s: Stage) => void][] = [
    ['the wheel', (s) => void wheel(s.content, { deltaY: -4 })],
    ['ArrowUp', (s) => key(s.scroller, 'keydown', 'ArrowUp')],
    ['PageUp', (s) => key(s.scroller, 'keydown', 'PageUp')],
    ['Home', (s) => key(s.scroller, 'keydown', 'Home')],
    ['⇧ Space', (s) => key(s.scroller, 'keydown', ' ', { shiftKey: true })],
    [
      'a finger',
      (s) => {
        pointer(s.content.lastElementChild!, 'pointerdown', 10, { pointerType: 'touch' });
        pointer(s.content.lastElementChild!, 'pointercancel', 10, { pointerType: 'touch' });
      },
    ],
    ['the bar', (s) => pointer(s.scroller, 'pointerdown', 295)],
  ];
  for (const [how, begin] of ways) {
    const s = stage();
    word(s);
    s.frame();
    assert.ok(s.left() > 0, how);
    begin(s);
    // The browser moves it a little in this frame and the next ones; words arrive meanwhile.
    s.written();
    for (const by of [-3, -8, -12, -10]) {
      s.scroll(by);
      word(s);
      s.frame();
    }
    const written = s.written();
    // The bar gives no sign before it moves: the glide may have written once, at most.
    assert.ok(written.length <= (how === 'the bar' || how === 'a finger' ? 1 : 0), `${how}: ${written.join(', ')}`);
    const top = s.top();
    mock.timers.tick(1000);
    for (let i = 0; i < 10; i += 1) {
      word(s);
      s.frame();
    }
    assert.equal(s.top(), top, how);
    assert.equal(s.talk.now().following, false, how);
  }
});

test('what only looks like a way up is none: a pinch, a wheel that goes sideways, Space, a key that something in the talk has taken', () => {
  const s = stage();
  const last = s.content.lastElementChild!;
  wheel(last, { deltaY: -4, ctrlKey: true });
  wheel(last, { deltaY: -4, shiftKey: true });
  key(s.scroller, 'keydown', ' ');
  last.addEventListener('keydown', (event) => event.preventDefault());
  key(last, 'keydown', 'ArrowUp');
  assert.equal(s.talk.now().following, true);
  assert.deepEqual(s.told, []);
  word(s);
  s.frame(20);
  assert.equal(s.left(), 0);
});

test('up by less than 40 px while words arrive stays theirs; at rest it is the end still, once the hand has rested', () => {
  const s = stage();
  s.scroll(-20);
  word(s);
  s.frame();
  mock.timers.tick(200);
  const top = s.top();
  for (let i = 0; i < 6; i += 1) {
    word(s);
    s.frame();
  }
  assert.equal(s.top(), top);
  assert.deepEqual(s.talk.now(), { following: false, missed: true });

  // So it does while the end is still in reach, after the hand has rested.
  const near = stage();
  near.scroll(-8);
  for (const by of [10, 10, 10]) {
    word(near, by);
    near.frame();
    mock.timers.tick(200);
  }
  assert.deepEqual([near.left(), near.talk.now().following], [38, false]);

  // A word on a line that was there: it is new, and the end is in view.
  const seen = stage();
  seen.scroll(-20);
  seen.frame();
  seen.talk.came();
  assert.deepEqual(seen.talk.now(), { following: false, missed: false });

  const quiet = stage();
  quiet.scroll(-30);
  quiet.frame();
  assert.equal(quiet.talk.now().following, false);
  mock.timers.tick(200);
  assert.equal(quiet.talk.now().following, true);
  // Nothing came, so nothing moves; and what comes then is kept in view.
  quiet.frame(3);
  assert.equal(quiet.left(), 30);
  word(quiet);
  quiet.frame(20);
  assert.equal(quiet.left(), 0);
});

test('coming down to within 40 px follows again, and only then; nothing is written unless something came', () => {
  const s = stage();
  s.scroll(-300);
  s.frame();
  s.written();
  s.scroll(+255);
  s.frame();
  assert.equal(s.left(), 45);
  assert.equal(s.talk.now().following, false);
  s.scroll(+5);
  s.frame(3);
  assert.equal(s.talk.now().following, true);
  assert.equal(s.left(), 40);
  assert.deepEqual(s.written(), []);

  const missed = stage();
  missed.scroll(-300);
  missed.frame();
  word(missed);
  missed.frame();
  assert.equal(missed.talk.now().missed, true);
  missed.scroll(+300);
  missed.frame(20);
  assert.deepEqual(missed.talk.now(), { following: true, missed: false });
  assert.equal(missed.left(), 0);
});

test('its own scroll is never taken for the person’s: words grow the page before the event of it is heard', () => {
  const s = stage();
  for (let i = 0; i < 20; i += 1) {
    word(s);
    s.frame();
    // Drawn between two frames, so the scroll event finds the end farther off again.
    word(s, 38);
    s.frame();
  }
  assert.equal(s.talk.now().following, true);
  // Above it shorter and the last longer in the same frame.
  s.grow(s.content.children[0] as HTMLElement, -120);
  s.frame();
  word(s, 19);
  s.frame();
  assert.equal(s.talk.now().following, true);
  s.frame(20);
  assert.equal(s.left(), 0);
  // Shorter, and laid out by a script before the frame: the browser itself has held it inside its bounds, and says so
  // before anything else is heard of it.
  s.grow(s.content.lastElementChild as HTMLElement, -120);
  s.scroll(0);
  s.frame();
  assert.equal(s.talk.now().following, true);
  word(s);
  s.frame(20);
  assert.equal(s.left(), 0);
});

test('nothing moves under a press held on what is said, and what came is caught up with after it; the bar holds nothing', () => {
  const s = stage();
  const last = s.content.lastElementChild!;
  pointer(last, 'pointerdown', 10);
  s.written();
  for (let i = 0; i < 6; i += 1) {
    word(s);
    s.frame();
  }
  assert.deepEqual(s.written(), []);
  // Focus that moves with the press is not the window losing it.
  dom.document.body.dispatchEvent(new dom.FocusEvent('blur'));
  s.frame();
  assert.deepEqual(s.written(), []);
  pointer(last, 'pointerup', 10);
  // Not in the press itself: the click it makes is still to be told.
  assert.deepEqual(s.written(), []);
  s.frame();
  assert.ok(s.left() <= 40);
  s.frame(20);
  assert.equal(s.left(), 0);
  assert.equal(s.talk.now().following, true);

  // The other button is a menu's; the bar is the scroller itself.
  for (const begin of [() => pointer(last, 'pointerdown', 10, { button: 2, buttons: 2 }), () => pointer(s.scroller, 'pointerdown', 10)]) {
    begin();
    word(s);
    s.frame(20);
    assert.equal(s.left(), 0);
  }
  // A window left with the button down hears no release.
  pointer(last, 'pointerdown', 10);
  word(s);
  s.frame();
  dom.dispatchEvent(new dom.FocusEvent('blur'));
  s.frame(20);
  assert.equal(s.left(), 0);

  // A finger that the browser takes for a scroll: nothing is written into that, and if it goes nowhere the end comes after it.
  pointer(last, 'pointerdown', 10, { pointerType: 'touch' });
  word(s);
  s.frame();
  s.written();
  pointer(last, 'pointercancel', 10, { pointerType: 'touch' });
  s.frame(3);
  assert.deepEqual(s.written(), []);
  mock.timers.tick(200);
  s.frame(20);
  assert.equal(s.left(), 0);
});

test('a glide under way stops at a press and goes on after it', () => {
  const s = stage();
  s.turn(200);
  s.talk.toEnd();
  s.frame(2);
  const left = s.left();
  assert.ok(left > 1);
  const last = s.content.lastElementChild!;
  pointer(last, 'pointerdown', 10);
  s.frame(4);
  assert.equal(s.left(), left);
  pointer(last, 'pointerup', 10);
  s.frame(25);
  assert.equal(s.left(), 0);
});

test('held while something is open beside what is said: a glide stops, nothing is written however much comes, and then it is caught up with', () => {
  const s = stage();
  const last = s.content.lastElementChild!;
  s.turn(200);
  s.talk.toEnd();
  s.frame(2);
  const left = s.left();
  assert.ok(left > 1);
  s.talk.hold(last);
  s.written();
  for (let i = 0; i < 30; i += 1) {
    word(s);
    s.frame();
  }
  s.view -= 50;
  s.frame();
  // A press that comes and goes meanwhile lets go of nothing: it is not all that holds it.
  pointer(last, 'pointerdown', 10);
  word(s);
  s.frame();
  pointer(last, 'pointerup', 10);
  s.frame(3);
  assert.deepEqual(s.written(), []);
  assert.deepEqual(s.talk.now(), { following: true, missed: false }, 'and it is the end that is followed still');
  // The press that closes it is held a moment longer than it is open.
  pointer(last, 'pointerdown', 10);
  s.talk.hold(undefined);
  s.frame(3);
  assert.deepEqual(s.written(), []);
  pointer(last, 'pointerup', 10);
  assert.deepEqual(s.written(), [], 'in the next frame, when the press has been told');
  s.frame();
  assert.ok(s.left() > 0 && s.left() <= 40, String(s.left()));
  s.frame(20);
  assert.equal(s.left(), 0);
  // With nothing come meanwhile there is nothing to catch up with.
  s.talk.hold(last);
  s.frame(3);
  s.talk.hold(undefined);
  s.written();
  s.frame(5);
  assert.deepEqual(s.written(), []);
  // What closes elsewhere on the page is nothing to it: a finger that has begun to scroll is not written into.
  pointer(last, 'pointerdown', 10, { pointerType: 'touch' });
  word(s);
  s.frame();
  s.written();
  pointer(last, 'pointercancel', 10, { pointerType: 'touch' });
  s.talk.hold(undefined);
  s.frame(3);
  assert.deepEqual(s.written(), []);
});

test('held at the end, what is pressed or has a menu open beside it stays where it is, whatever comes above it, in view or out of it', () => {
  for (const anchors of [true, false]) {
    for (const by of ['a menu', 'a press'] as const) {
      // The last of all, a tall one that begins above the view, and one of a talk that just fills the view: nothing is scrolled.
      for (const [turns, at] of [[[300, 300, 300, 300], 3], [[300, 300, 1400], 2], [[200, 300], 1]] as const) {
        const s = stage(turns, { anchors });
        const held = s.content.children[at] as HTMLElement;
        const y = (): number => held.getBoundingClientRect().top;
        const stood = y();
        const pressed = Math.max(y() + 10, 300);
        if (by === 'a menu') s.talk.hold(held);
        else pointer(held, 'pointerdown', 10, { y: pressed });
        const what = `${by}, ${anchors ? 'anchored' : 'not anchored'}, ${turns.length} turns`;
        older(s, 3);
        s.frame(2);
        assert.equal(y(), stood, `older ones: ${what}`);
        // A picture out of view, and then an answer in view that still arrives above it.
        s.grow(s.content.children[0] as HTMLElement, 220);
        s.frame(2);
        for (let i = 0; i < 6; i += 1) {
          s.grow(held.previousElementSibling as HTMLElement, 20);
          s.frame();
          assert.equal(y(), stood, `the one before it grows: ${what}`);
        }
        s.grow(s.content.children[1] as HTMLElement, -40);
        s.frame(2);
        assert.equal(y(), stood);
        if (by === 'a menu') s.talk.hold(undefined);
        else pointer(held, 'pointerup', 10, { y: pressed });
        s.frame(30);
        assert.equal(s.left(), 0);
        assert.deepEqual(s.talk.now(), { following: true, missed: false });
      }
    }
  }
});

test('held, it keeps what is held also when what is below it gets too short for the place it is at', () => {
  const s = stage([300, 300, 300, 700], { anchors: false });
  const last = s.content.lastElementChild as HTMLElement;
  // Pressed 200 px down the last turn, which then loses its end: it is as far down as it can be.
  s.talk.hold(last);
  const third = s.content.children[2] as HTMLElement;
  s.grow(last, -500);
  s.frame(2);
  const stood = last.getBoundingClientRect().top;
  assert.equal(s.left(), 0);
  s.grow(third, 40);
  s.frame(2);
  assert.equal(last.getBoundingClientRect().top, stood);
});

test('held away from the end it is the pressed that stays; let go of, it is what is at the view’s top again', () => {
  const s = stage([300, 300, 300, 300, 300, 300], { anchors: false });
  s.scroll(-550);
  s.frame(2);
  const [, , first, second] = Array.from(s.content.children) as HTMLElement[];
  const y = (el: HTMLElement): number => el.getBoundingClientRect().top;
  const [top, stood] = [y(first!), y(second!)];
  pointer(second!, 'pointerdown', 10, { y: stood + 20 });
  s.grow(first!, 30);
  s.frame();
  assert.deepEqual([y(first!), y(second!)], [top - 30, stood]);
  pointer(second!, 'pointerup', 10, { y: stood + 20 });
  s.grow(first!, 30);
  s.frame();
  assert.deepEqual([y(first!), y(second!)], [top - 30, stood + 30]);
});

test('what was read, or pressed, before the end was followed again is no place to go back to: the next hand that goes up stays where it goes', () => {
  for (const what of ['asked for the end', 'asked for it at once', 'pressed', 'a menu', 'a finger that scrolled nowhere'] as const) {
    const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false });
    const last = s.content.lastElementChild!;
    if (what.startsWith('asked')) {
      s.scroll(-2000);
      s.frame(2);
      if (what === 'asked for the end') s.talk.toEnd();
      else s.talk.toEndNow();
    } else if (what === 'a menu') s.talk.hold(last);
    else pointer(last, 'pointerdown', 10, { y: 400 });
    s.frame(2);
    if (what === 'pressed') pointer(last, 'pointerup', 10, { y: 400 });
    if (what === 'a finger that scrolled nowhere') pointer(last, 'pointercancel', 10, { y: 400 });
    if (what === 'a menu') s.talk.hold(undefined);
    s.frame(40);
    for (let i = 0; i < 30; i += 1) {
      word(s);
      s.frame(12);
    }
    older(s, 2);
    s.frame(20);
    assert.equal(s.left(), 0, what);
    s.written();
    // A line is there in the very frame in which the wheel is heard: what it scrolled is told in the next.
    wheel(s.scroller, { deltaY: -40 });
    word(s);
    s.frame();
    s.scroll(-40);
    s.frame(3);
    assert.deepEqual(s.written(), [], what);
  }
});

test('who goes up while it is held stays there, and is told of what came; who goes down, or asks for the end, is at it again', () => {
  for (const by of ['a menu', 'a press'] as const) {
    for (const came of [true, false]) {
      const s = stage();
      const last = s.content.lastElementChild!;
      const hold = (on: boolean): void => {
        if (by === 'a menu') s.talk.hold(on ? last : undefined);
        else pointer(last, on ? 'pointerdown' : 'pointerup', 10);
      };
      hold(true);
      if (came) for (let i = 0; i < 10; i += 1) word(s);
      s.frame(2);
      wheel(s.scroller, { deltaY: -100 });
      s.scroll(-60);
      s.frame();
      hold(false);
      s.frame(20);
      assert.equal(s.top(), 640, by);
      assert.deepEqual(s.talk.now(), { following: false, missed: came }, by);
      s.talk.toEnd();
      s.frame(40);
      assert.equal(s.left(), 0);
      assert.deepEqual(s.talk.now(), { following: true, missed: false });
      // At the end there is nothing they have not seen.
      wheel(s.scroller, { deltaY: -100 });
      s.scroll(-60);
      s.frame(2);
      assert.deepEqual(s.talk.now(), { following: false, missed: false });
    }
  }
  const down = stage();
  down.talk.hold(down.content.lastElementChild!);
  for (let i = 0; i < 10; i += 1) word(down);
  down.frame();
  down.scroll(100);
  down.frame();
  down.talk.hold(undefined);
  down.frame(30);
  assert.equal(down.left(), 0);
  // The end that is asked for is gone to, whatever is open.
  down.talk.hold(down.content.lastElementChild!);
  word(down, 400);
  down.frame();
  down.talk.toEnd();
  down.frame(60);
  assert.equal(down.left(), 0);
});

test('what stands above the reader and changes its height: left to a browser that holds it, held here for one that does not', () => {
  const anchored = stage([300, 300, 300, 300, 300]);
  anchored.scroll(-500);
  anchored.frame();
  const third = anchored.content.children[2]!;
  const stood = third.getBoundingClientRect().top;
  anchored.written();
  anchored.grow(anchored.content.children[0] as HTMLElement, 220);
  anchored.frame(3);
  assert.equal(third.getBoundingClientRect().top, stood);
  assert.deepEqual(anchored.written(), [], 'the browser’s own, and nothing written over it');

  // At its own size, and in something drawn at a scale.
  for (const drawnAt of [1, 0.5, 2]) {
    const bare = stage([300, 300, 300, 300, 300], { anchors: false, drawnAt });
    bare.scroll(-500);
    bare.frame();
    const read = bare.content.children[2]!;
    const place = read.getBoundingClientRect().top;
    for (const by of [220, -80, 13]) {
      bare.grow(bare.content.children[0] as HTMLElement, by);
      bare.frame();
      assert.equal(read.getBoundingClientRect().top, place, `${by} px above, at ${drawnAt}`);
    }
    // What grows below it moves nothing, and neither does what is taken away below.
    bare.written();
    word(bare, 90);
    bare.frame();
    bare.content.lastElementChild!.remove();
    bare.frame(2);
    assert.equal(read.getBoundingClientRect().top, place);
    assert.deepEqual(bare.written(), []);
    // The very thing it held by is taken away: the one after it stays where it stood.
    const next = bare.content.children[2]!;
    const stoodAt = next.getBoundingClientRect().top;
    bare.content.children[1]!.remove();
    bare.frame();
    assert.equal(next.getBoundingClientRect().top, stoodAt);
  }
});

test('the page goes somewhere in the very frame in which what is above changes: that is not taken back', () => {
  for (const anchors of [true, false]) {
    const s = stage([300, 300, 300, 300, 300, 300], { anchors });
    s.scroll(-700);
    s.frame(2);
    // In the frame's own time, so that what is laid out anew is told before the scroll is.
    dom.requestAnimationFrame(() => {
      s.scroller.scrollTop = 350;
      s.grow(s.content.lastElementChild as HTMLElement, 90);
    });
    s.frame(3);
    assert.equal(s.top(), 350, anchors ? 'anchored' : 'not anchored');
    // And it is what they read from there on.
    const read = s.content.children[1]!;
    const stood = read.getBoundingClientRect().top;
    s.grow(s.content.children[0] as HTMLElement, 40);
    s.frame(3);
    assert.equal(read.getBoundingClientRect().top, stood);
  }
});

test('let go of, what is read is held from that moment; followed again, it is forgotten', () => {
  const s = stage(undefined, { anchors: false });
  s.talk.letGo();
  const read = s.content.children[2]!;
  const stood = read.getBoundingClientRect().top;
  s.grow(s.content.children[0] as HTMLElement, 60);
  s.frame(2);
  assert.equal(read.getBoundingClientRect().top, stood);

  // Up a little and at rest there, it is the end again, and goes on to be.
  const again = stage(undefined, { anchors: false });
  again.scroll(-30);
  again.frame();
  mock.timers.tick(200);
  word(again, 100);
  again.frame(20);
  assert.deepEqual([again.left(), again.talk.now().following], [0, true]);
  again.written();
  // The next hand that goes up is not put back to what was read then.
  wheel(again.scroller, { deltaY: -8 });
  word(again);
  again.frame();
  assert.deepEqual(again.written(), []);
});

test('where a browser scrolls by whole pixels the fractions do not add up: what is read stays within one, however often what is above it changes', () => {
  const s = stage([300, 300, 300, 300, 300], { anchors: false, whole: true });
  s.scroll(-500);
  s.frame();
  const read = s.content.children[2]!;
  const place = read.getBoundingClientRect().top;
  for (let i = 0; i < 20; i += 1) {
    s.grow(s.content.children[0] as HTMLElement, 18.4);
    s.frame();
    const off = Math.abs(read.getBoundingClientRect().top - place);
    assert.ok(off <= 0.5, `after ${i + 1} changes it stands ${off} px off`);
  }
  // Scrolled by the person it is another thing that is read, and that is held from there.
  s.scroll(-30);
  s.frame();
  const next = read.getBoundingClientRect().top;
  s.grow(s.content.children[0] as HTMLElement, 50);
  s.frame();
  assert.ok(Math.abs(read.getBoundingClientRect().top - next) <= 0.5);
});

test('something opened by the reader does not pull the end into view; the end at hand still is the end', () => {
  const s = stage();
  s.talk.letGo();
  s.grow(s.content.lastElementChild as HTMLElement, 600);
  s.written();
  s.frame(3);
  assert.equal(s.top(), 700);
  assert.deepEqual(s.written(), []);
  assert.deepEqual(s.talk.now(), { following: false, missed: false });

  const little = stage();
  little.talk.letGo();
  little.grow(little.content.lastElementChild as HTMLElement, 25);
  little.frame();
  assert.equal(little.left(), 25);
  assert.equal(little.talk.now().following, true);
});

test('a change can leave a thing where it stands in the window, whatever is taken from above it, and that is what stays from then on', () => {
  for (const [anchors, drawnAt] of [[true, 1], [false, 1], [true, 0.5], [false, 2]] as const) {
    const s = stage([300, 900, 60, 700], { anchors, drawnAt });
    s.scroll(-500);
    s.frame();
    const button = s.content.children[2] as HTMLElement;
    const stood = button.getBoundingClientRect().top;
    s.talk.holding(button, () => s.grow(s.content.children[1] as HTMLElement, -640));
    assert.equal(button.getBoundingClientRect().top, stood);
    s.frame(3);
    assert.equal(button.getBoundingClientRect().top, stood, `${anchors ? 'anchored' : 'not anchored'}, at ${drawnAt}`);
    // What is above it changes again.
    s.grow(s.content.children[0] as HTMLElement, 70);
    s.frame(3);
    assert.equal(button.getBoundingClientRect().top, stood);
    assert.equal(s.talk.now().following, false);
  }
});

test('a change out of view leaves all that is in view where it stands: away from the end, at it, and in the middle of a glide', () => {
  for (const anchors of [true, false]) {
    const s = stage([300, 900, 300, 300, 300], { anchors });
    const [, tall, , fourth] = Array.from(s.content.children) as HTMLElement[];
    const y = (): number => fourth!.getBoundingClientRect().top;
    // At the end, with a line that still glides into view.
    word(s);
    s.frame(2);
    const left = s.left();
    const stood = y();
    assert.ok(left > 1);
    s.talk.unseen(() => s.grow(tall!, -600));
    assert.equal(y(), stood);
    assert.equal(s.left(), left);
    s.frame(20);
    assert.equal(s.left(), 0);
    assert.equal(s.talk.now().following, true);
    // Away from it.
    s.scroll(-150);
    s.frame(2);
    const at = y();
    s.talk.unseen(() => s.grow(tall!, 600));
    s.frame(3);
    assert.equal(y(), at);
  }
});

test('a fold below the reader that brings the end near makes it the end again, and moves nothing', () => {
  const s = stage([300, 300, 300, 300]);
  s.scroll(-200);
  s.frame();
  mock.timers.tick(200);
  word(s);
  s.frame();
  assert.equal(s.talk.now().missed, true);
  s.written();
  s.grow(s.content.lastElementChild as HTMLElement, -190);
  s.frame();
  assert.equal(s.left(), 29);
  assert.deepEqual(s.written(), []);
  assert.deepEqual(s.talk.now(), { following: true, missed: false });
});

test('down to the end: at once to half a view from it, then a glide; or all at once', () => {
  const s = stage([4000, 300]);
  s.scroll(-3000);
  s.frame();
  s.talk.toEnd();
  assert.equal(s.left(), 250);
  assert.deepEqual(s.talk.now(), { following: true, missed: false });
  s.frame(30);
  assert.equal(s.left(), 0);

  s.scroll(-3000);
  s.frame();
  s.talk.toEndNow();
  assert.equal(s.left(), 0);

  // A hand that goes up stops it.
  s.scroll(-3000);
  s.frame();
  s.talk.toEnd();
  s.frame(2);
  wheel(s.scroller, { deltaY: -10 });
  const top = s.top();
  s.frame(5);
  assert.equal(s.top(), top);
});

test('a hand that rests in the middle of a scroll has not ended it, where the browser says when it has', () => {
  const s = stage(undefined, { saysEnd: true });
  s.scroll(-25);
  s.frame();
  mock.timers.tick(1000);
  assert.equal(s.talk.now().following, false);
  s.scrollEnd();
  assert.equal(s.talk.now().following, true);

  // The end of a scroll written here, heard as the hand begins, ends nothing.
  s.frame(3);
  wheel(s.scroller, { deltaY: -10 });
  s.scrollEnd();
  assert.equal(s.talk.now().following, false);
  mock.timers.tick(200);
  assert.equal(s.talk.now().following, true);
});

test('folded away it is left alone, and shown again it stands at the end if it was there', () => {
  const s = stage();
  s.view = 0;
  word(s);
  s.written();
  s.frame(2);
  assert.deepEqual(s.written(), []);
  s.view = 400;
  s.frame();
  assert.equal(s.left(), 0);
});

test('nothing listens to the window at rest, and nothing at all once it is stopped', () => {
  const heard = attachedListeners();
  const s = stage();
  assert.deepEqual(heard.byType(), {});
  pointer(s.content.lastElementChild!, 'pointerdown', 10);
  assert.deepEqual(Object.values(heard.byType()), [1, 1, 1]);
  s.talk.stop();
  assert.deepEqual(heard.byType(), {});
  assert.equal(s.watching(), 0);
  heard.stop();
  s.written();
  word(s);
  wheel(s.scroller, { deltaY: 10 });
  s.scroll(-100);
  s.frame(3);
  mock.timers.tick(1000);
  assert.deepEqual(s.written(), []);
});

test('older turns put before: what is read stays, at the very top too, where no browser anchors it', () => {
  for (const [anchors, up] of [[true, 5000], [false, 5000], [true, 640], [false, 640]] as const) {
    const s = stage([300, 300, 300, 300, 300], { anchors });
    s.scroll(-up);
    s.frame();
    const read = s.content.children[up === 5000 ? 0 : 1]!;
    const stood = read.getBoundingClientRect().top;
    older(s, 3);
    s.frame(3);
    assert.equal(read.getBoundingClientRect().top, stood, `${anchors ? 'anchored' : 'not anchored'}, ${s.top()} px down`);
    // And again, as a hand that goes on up would ask for more.
    older(s, 3);
    s.frame(3);
    assert.equal(read.getBoundingClientRect().top, stood);
  }
});

test('older turns that come between two frames of a scroll are no part of it: what is read goes by as far as the hand went', () => {
  for (const [anchors, drawnAt] of [[true, 1], [false, 1], [false, 0.5]] as const) {
    for (const down of [1500, 340, 200]) {
      const s = stage(Array.from({ length: 12 }, () => 300), { anchors, drawnAt });
      s.scroll(down + 60 - s.top());
      s.frame();
      const read = s.content.children[Math.floor(down / 300)]!;
      const began = read.getBoundingClientRect().top;
      // Some come while the hand rests, and it goes on after them.
      older(s, 2);
      s.frame(2);
      s.scroll(-60);
      s.frame(2);
      const stood = read.getBoundingClientRect().top;
      assert.equal(stood - began, 60 * drawnAt);
      // They are in the page before the next frame, by which the hand has gone on.
      older(s, 5);
      s.scroll(-60);
      s.frame(3);
      assert.equal(read.getBoundingClientRect().top - stood, 60 * drawnAt, `${anchors ? 'anchored' : 'not anchored'}, drawn at ${drawnAt}, ${down} px down`);
    }
  }
});

test('older turns that come in the very frame in which a scroll’s end is heard, or a thing is opened: what is read stays', () => {
  for (const [anchors, saysEnd] of [[true, true], [false, true], [false, false]] as const) {
    for (const what of ['the end', 'a fold', 'a fold out of view', 'let go', 'a press', 'a menu'] as const) {
      for (const down of [1500, 340, 0]) {
        const s = stage(Array.from({ length: 12 }, () => 300), { anchors, saysEnd });
        s.scroll(down - s.top());
        s.frame(2);
        const read = s.content.children[Math.floor(down / 300)]!;
        const above = read.previousElementSibling as HTMLElement | null;
        const stood = read.getBoundingClientRect().top;
        // They are in the page, and it is not laid out yet.
        older(s, 5);
        if (what === 'a fold') s.talk.holding(read, () => {});
        else if (what === 'a fold out of view') s.talk.unseen(() => above && s.grow(above, -100));
        else if (what === 'let go') s.talk.letGo();
        else if (what === 'a press') pointer(read, 'pointerdown', 10, { y: read.getBoundingClientRect().top });
        else if (what === 'a menu') s.talk.hold(read);
        else if (saysEnd) s.scrollEnd();
        else mock.timers.tick(150);
        s.frame(3);
        assert.equal(read.getBoundingClientRect().top, stood, `${what}, ${anchors ? 'anchored' : 'not anchored'}, ${down} px down`);
      }
    }
  }
});

test('what a hand scrolled in that frame is told from what came in it, whoever went along with that already: the browser, or the page itself', () => {
  for (const own of [-60, 0, 45]) {
    for (const along of ['nobody', 'the browser', 'the page'] as const) {
      const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false });
      s.scroll(1500 - s.top());
      s.frame(2);
      const read = s.content.children[5]!;
      const stood = read.getBoundingClientRect().top;
      older(s, 5);
      s.scroll(own);
      if (along === 'the browser') s.scroll(1500);
      if (along === 'the page') s.scroller.scrollTop += 1500;
      s.frame(3);
      assert.equal(read.getBoundingClientRect().top, stood - own, `${own} px, ${along}`);
    }
  }
});

test('older turns that come in the very frame in which a finger that had rested moves on are no part of its scroll', () => {
  const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false });
  s.scroll(1500 - s.top());
  s.frame(2);
  // Longer than a scroll is held to go on, in a browser that does not say when one has ended.
  mock.timers.tick(400);
  const read = s.content.children[5]!;
  const stood = read.getBoundingClientRect().top;
  older(s, 5);
  s.scroll(-12);
  s.frame(3);
  assert.equal(read.getBoundingClientRect().top, stood + 12);
});

test('older turns that the page has just read back, and goes to one of them by itself: it stays there', () => {
  for (const anchors of [true, false]) {
    for (const to of [300, 1200, 2700]) {
      const s = stage(Array.from({ length: 12 }, () => 300), { anchors });
      s.scroll(-3000);
      s.frame(2);
      mock.timers.tick(200);
      older(s, 10);
      s.scroller.scrollTop = to;
      s.frame(3);
      assert.equal(s.top(), to, anchors ? 'anchored' : 'not anchored');
      const read = s.content.children[to / 300]!;
      s.grow(s.content.children[0] as HTMLElement, 40);
      s.frame(3);
      assert.equal(read.getBoundingClientRect().top, 100, 'and that is what is read there');
    }
  }
});

test('a hand that goes up from the end is on what is read from that moment, before its scroll is heard', () => {
  for (const anchors of [true, false]) {
    const s = stage(undefined, { anchors });
    const read = s.content.children[2]!;
    const stood = read.getBoundingClientRect().top;
    wheel(s.scroller, { deltaY: -60 });
    s.scroll(-60);
    older(s, 4);
    s.frame(3);
    assert.equal(read.getBoundingClientRect().top, stood + 60, anchors ? 'anchored' : 'not anchored');
  }
});

test('all of it is too short for the place it was at, by what is taken from above in the frame of a scroll: what is read stays', () => {
  const s = stage([900, 300, 300, 300], { anchors: false });
  s.scroll(-100);
  s.frame(2);
  const read = s.content.children[2]!;
  const stood = read.getBoundingClientRect().top;
  s.grow(s.content.children[0] as HTMLElement, -700);
  // The browser brings it to the end there is now, 600 px higher, and says that it was scrolled.
  s.scroll(0);
  s.frame(3);
  assert.equal(read.getBoundingClientRect().top, stood);
});

test('code under a bar of its own that stays at the top of the view: it is the code that is read, and it stays', () => {
  const s = stage([300, 900, 300, 300], { anchors: false });
  const long = s.content.children[1]!;
  const [bar, code] = [dom.document.createElement('p'), dom.document.createElement('pre')];
  bar.style.position = 'sticky';
  long.append(bar, code);
  // The bar is where the browser keeps it while its block is in view; the code goes with the list.
  placeAt(bar, { left: 0, top: 100, width: 300, height: 20 });
  code.getClientRects = () => [{}] as unknown as DOMRectList;
  code.getBoundingClientRect = () => ({ ...long.getBoundingClientRect(), top: long.getBoundingClientRect().top + 20, bottom: long.getBoundingClientRect().bottom }) as DOMRect;
  s.scroll(600 - s.top());
  s.frame(2);
  const stood = code.getBoundingClientRect().top;
  s.grow(s.content.children[0] as HTMLElement, 130);
  s.frame(2);
  assert.equal(code.getBoundingClientRect().top, stood);
  older(s, 4);
  s.frame(2);
  assert.equal(code.getBoundingClientRect().top, stood);
});

test('a bar that sticks to the view’s top goes with every scroll: that is not taken for something put before it', () => {
  const s = stage([300, 300, 300, 300, 300], { anchors: false });
  const bar = dom.document.createElement('p');
  s.content.children[1]!.append(bar);
  placeAt(bar, { left: 0, top: 100, width: 300, height: 20 });
  s.scroll(-500);
  s.frame();
  s.written();
  for (const by of [-60, 60, -20]) {
    s.scroll(by);
    s.frame();
  }
  assert.deepEqual(s.written(), []);
});

test('a row at the very top that says older turns are on their way: replaced by them, or staying above them, it moves nothing of what follows it', () => {
  for (const anchors of [true, false]) {
    for (const stays of [false, true]) {
      for (const down of [0, 15]) {
        const s = stage([40, 300, 300, 300], { anchors });
        s.scroll(down - s.top());
        s.frame();
        const row = s.content.children[0]!;
        const read = s.content.children[1]!;
        const stood = read.getBoundingClientRect().top;
        older(s, 4, row);
        if (!stays) row.remove();
        s.frame(3);
        assert.equal(read.getBoundingClientRect().top, stood, `${anchors ? 'anchored' : 'not anchored'}, the row ${stays ? 'stays' : 'goes'}, ${down} px down`);
      }
    }
  }
  // Something that comes after a first turn too tall for that is below what is read, and is no business of the reader's.
  const s = stage([900, 300, 300]);
  s.scroll(200 - s.top());
  s.frame();
  s.written();
  older(s, 1, s.content.children[0]!);
  s.frame(3);
  assert.equal(s.top(), 200);
  assert.deepEqual(s.written(), []);
});

test('what is read is folded into something and stands nowhere: nothing is scrolled by where it is not, and the turn after it stays', () => {
  const s = stage([300, 300, 300, 300, 300], { anchors: false });
  const line = dom.document.createElement('p');
  const third = s.content.children[2] as HTMLElement;
  third.append(line);
  placeAt(line, { left: 0, top: 130, width: 300, height: 20 });
  s.scroll(-250);
  s.frame();
  const next = s.content.children[3]!;
  const stood = next.getBoundingClientRect().top;
  // In a closed fold of the consumer's: no box at all.
  line.getClientRects = () => [] as unknown as DOMRectList;
  line.getBoundingClientRect = () => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }) as DOMRect;
  s.grow(third, -120);
  s.frame(3);
  assert.equal(next.getBoundingClientRect().top, stood);
});

test('a wheel that turns down, a press on the bar, a key that scrolls down: what came above in the very first frame of it is put back, however long that step', () => {
  const ways: [string, (s: Stage, by: number) => void, ...number[]][] = [
    ['the wheel', (s, by) => void wheel(s.content, { deltaY: by })],
    // (The bar is the scroller itself. A press on it beside the thumb goes a page at once, up as well as down.)
    ['the bar', (s) => pointer(s.scroller, 'pointerdown', 295), 450, -450],
    ...['ArrowDown', 'PageDown', 'End', ' '].map((name): [string, (s: Stage) => void] => [name, (s) => key(s.scroller, 'keydown', name)]),
  ];
  for (const [how, begin, ...pages] of ways) {
    for (const [first, saysEnd] of [[12, true], [80, true], [300, false], ...pages.map((page) => [page, false] as const)] as const) {
      const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false, saysEnd });
      s.scroll(1600 - s.top());
      s.frame(2);
      if (saysEnd) s.scrollEnd();
      mock.timers.tick(400);
      const read = s.content.children[5]!;
      const stood = read.getBoundingClientRect().top;
      older(s, 5);
      begin(s, first);
      s.scroll(first);
      s.frame(2);
      assert.equal(read.getBoundingClientRect().top, stood - first, `${how}, ${first} px`);
    }
  }
});

test('the turn after the one that is read is taken away, and then that one: what stands after both stays where it is', () => {
  const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false });
  s.scroll(1600 - s.top());
  s.frame(2);
  mock.timers.tick(400);
  const [read, after, third] = [5, 6, 7].map((i) => s.content.children[i]!) as [Element, Element, Element];
  after.remove();
  s.frame(2);
  const stood = third.getBoundingClientRect().top;
  read.remove();
  s.frame(2);
  assert.equal(third.getBoundingClientRect().top, stood);
});

test('what comes in the very frame in which a press is let go, or a menu closes: what was held stays where it was', () => {
  for (const anchors of [true, false]) {
    for (const by of ['a press', 'a menu'] as const) {
      const s = stage(Array.from({ length: 12 }, () => 300), { anchors });
      s.scroll(1600 - s.top());
      s.frame(2);
      mock.timers.tick(400);
      const held = s.content.children[6]!;
      const stood = held.getBoundingClientRect().top;
      if (by === 'a press') pointer(held, 'pointerdown', 10, { y: stood + 20 });
      else s.talk.hold(held);
      s.frame(2);
      older(s, 5);
      if (by === 'a press') pointer(held, 'pointerup', 10, { y: stood + 20 });
      else s.talk.hold(undefined);
      s.frame(3);
      assert.equal(held.getBoundingClientRect().top, stood, `${by}, ${anchors ? 'anchored' : 'not anchored'}`);
    }
  }
});

test('an answer out of view folds while a menu is open: what it is open beside stays, then and when more comes', () => {
  for (const anchors of [true, false]) {
    const s = stage([300, 900, 300, 300, 300, 300], { anchors });
    const held = s.content.lastElementChild!;
    const stood = held.getBoundingClientRect().top;
    s.talk.hold(held);
    s.talk.unseen(() => s.grow(s.content.children[1] as HTMLElement, -600));
    s.frame(2);
    assert.equal(held.getBoundingClientRect().top, stood);
    older(s, 2);
    s.frame(2);
    assert.equal(held.getBoundingClientRect().top, stood);
  }
});

test('a menu open beside a long answer that begins above the view: a picture that loads up there moves none of what is in view', () => {
  const s = stage([300, 1400, 300, 300], { anchors: false });
  const long = s.content.children[1] as HTMLElement;
  let picture = 200;
  const shown = long.appendChild(dom.document.createElement('figure'));
  const words = long.appendChild(dom.document.createElement('p'));
  const part = (el: Element, from: () => number, to: () => number): void => {
    el.getBoundingClientRect = () => {
      const { top, left, right, width } = long.getBoundingClientRect();
      return { left, right, width, top: top + from(), bottom: top + to(), height: to() - from() } as DOMRect;
    };
  };
  part(shown, () => 0, () => picture);
  part(words, () => picture, () => Number(long.getAttribute('data-tall')));
  s.scroll(900 - s.top());
  s.frame(2);
  const stood = words.getBoundingClientRect().top;
  s.talk.hold(long);
  picture += 130;
  s.grow(long, 130);
  s.frame(2);
  assert.equal(words.getBoundingClientRect().top, stood);
});

test('the page itself scrolls the list in the frame in which something comes: from then on it is what is in view there that stays', () => {
  const s = stage(Array.from({ length: 12 }, () => 300), { anchors: false });
  s.scroll(600 - s.top());
  s.frame(2);
  mock.timers.tick(400);
  // Once the scrolls of that frame have been told, and before it is laid out.
  dom.requestAnimationFrame(() => {
    s.scroller.scrollTop = 1500;
    s.grow(s.content.children[0] as HTMLElement, 40);
  });
  s.frame(2);
  const read = s.content.children[5]!;
  const stood = read.getBoundingClientRect().top;
  s.grow(s.content.children[3] as HTMLElement, 50);
  s.frame(2);
  assert.equal(read.getBoundingClientRect().top, stood);
});

test('a press in the last moment of a scroll that came down to the end: a line that comes then waits until it is let go', () => {
  const s = stage();
  s.scroll(-200);
  s.frame(2);
  s.scroll(190);
  s.frame();
  assert.equal(s.talk.now().following, true);
  const last = s.content.lastElementChild!;
  pointer(last, 'pointerdown', 10);
  word(s);
  s.frame();
  s.written();
  mock.timers.tick(150);
  s.frame(3);
  assert.deepEqual(s.written(), []);
  pointer(last, 'pointerup', 10);
  s.frame(25);
  assert.equal(s.left(), 0);
});

test('what waits for rest waits for a hand that has only just begun too, whose scroll is not heard yet', () => {
  const s = stage(Array.from({ length: 12 }, () => 300));
  s.scroll(-900);
  s.frame(2);
  mock.timers.tick(400);
  let ran = 0;
  wheel(s.scroller, { deltaY: -60 });
  s.talk.atRest(() => (ran += 1));
  assert.equal(ran, 0);
  mock.timers.tick(400);
  assert.equal(ran, 1);
});

test('what came while it was held and made it no longer is nothing missed, for who goes up then', () => {
  const s = stage();
  pointer(s.content.lastElementChild!, 'pointerdown', 10);
  s.talk.came();
  s.frame();
  wheel(s.scroller, { deltaY: -200 });
  s.scroll(-200);
  s.frame(2);
  assert.deepEqual(s.talk.now(), { following: false, missed: false });
});

test('stopped with a menu open in it, it hears nothing of the page any more', () => {
  const heard = attachedListeners();
  const s = stage();
  s.talk.hold(s.content.lastElementChild!);
  assert.deepEqual(Object.values(heard.byType()), [1]);
  s.talk.stop();
  assert.deepEqual(heard.byType(), {});
  heard.stop();
});

test('a row at the very top gives way to older turns in the very frame in which a scroll’s end is heard: what follows it stays', () => {
  for (const [anchors, saysEnd] of [[true, true], [false, true], [false, false]] as const) {
    const s = stage([40, 300, 300, 300, 300], { anchors, saysEnd });
    s.scroll(-s.top());
    s.frame(2);
    const row = s.content.children[0]!;
    const read = s.content.children[1]!;
    const stood = read.getBoundingClientRect().top;
    older(s, 5, row);
    row.remove();
    if (saysEnd) s.scrollEnd();
    else mock.timers.tick(150);
    s.frame(3);
    assert.equal(read.getBoundingClientRect().top, stood, anchors ? 'anchored' : 'not anchored');
  }
});

test('who scrolls with something pressed, or a menu open, reads on where they come to: what they left no longer holds it', () => {
  for (const anchors of [true, false]) {
    for (const by of ['a press', 'a menu'] as const) {
      const s = stage(Array.from({ length: 8 }, () => 300), { anchors });
      const last = s.content.lastElementChild!;
      if (by === 'a press') pointer(last, 'pointerdown', 10, { y: 500 });
      else s.talk.hold(last);
      wheel(s.scroller, { deltaY: -400 });
      s.scroll(-400);
      s.frame(2);
      const read = s.content.children[5]!;
      const stood = read.getBoundingClientRect().top;
      s.grow(s.content.children[6] as HTMLElement, 50);
      s.frame(2);
      assert.equal(read.getBoundingClientRect().top, stood, by);
    }
  }
});

test('who asks for the end with something pressed, or a menu open, is at it, and it is followed from then on', () => {
  for (const by of ['a press', 'a menu'] as const) {
    for (const how of ['toEnd', 'toEndNow'] as const) {
      const s = stage();
      const last = s.content.lastElementChild!;
      if (by === 'a press') pointer(last, 'pointerdown', 10);
      else s.talk.hold(last);
      word(s);
      s.frame(2);
      s.talk[how]();
      for (let i = 0; i < 3; i += 1) {
        s.frame(25);
        assert.equal(s.left(), 0, `${by}, ${how}`);
        word(s);
      }
    }
  }
});

test('the browser goes along by itself with what comes above: that is no hand, so nothing waits for its end, and what a menu is open beside is held on', () => {
  const s = stage(Array.from({ length: 12 }, () => 150));
  s.scroll(600 - s.top());
  s.frame(2);
  mock.timers.tick(400);
  const [between, held] = [s.content.children[5] as HTMLElement, s.content.children[6]!];
  s.talk.hold(held);
  const stood = held.getBoundingClientRect().top;
  older(s, 3);
  s.frame(2);
  assert.equal(s.top(), 1500);
  let ran = 0;
  s.talk.atRest(() => (ran += 1));
  assert.equal(ran, 1);
  s.grow(between, 40);
  s.frame(2);
  assert.equal(held.getBoundingClientRect().top, stood);
});

test('all of it a little shorter, and the browser keeps the end in view by itself: that is no hand, and the end is followed on', () => {
  for (const by of [-1.5, -30]) {
    const s = stage();
    s.grow(s.content.children[0] as HTMLElement, by);
    // Laid out before the frame, for a script that asks for a size: its scroll is heard before the sizes are told.
    s.scroll(0);
    s.frame();
    assert.deepEqual(s.told, [], `${by} px`);
    word(s, 100);
    s.frame();
    assert.ok(s.left() <= 40);
    s.frame(20);
    assert.equal(s.left(), 0);
  }
});

test('held at the end, and what is pressed is drawn anew: where a browser scrolls by whole pixels the fractions do not add up there either', () => {
  const s = stage([300, 300, 300, 300, 300], { anchors: false, whole: true });
  const last = s.content.lastElementChild!;
  pointer(last, 'pointerdown', 10, { y: 400 });
  last.replaceWith(last.cloneNode());
  const read = s.content.children[3]!;
  const place = read.getBoundingClientRect().top;
  for (let i = 0; i < 20; i += 1) {
    s.grow(s.content.children[0] as HTMLElement, 18.4);
    s.frame();
    const off = Math.abs(read.getBoundingClientRect().top - place);
    assert.ok(off <= 0.5, `after ${i + 1} changes it stands ${off} px off`);
  }
});
