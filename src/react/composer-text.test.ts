// The message being written: what a hand types stays, letter for letter and with its caret, whatever the application gives
// back and whenever; what has been sent is sent once and leaves alone; a message that is not taken comes back to its own
// chat; and ⌘ Z is the field's exactly while the browser has typing to take back.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, type ReactElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { runFrame, useTestClock } from './clock.test-helper.ts';
import { chat, handIn, pressOn, tidy as unmountAll, unheard, WAYS, type Way } from './composer.test-helper.ts';
import { mountTree } from './render.test-helper.ts';
import { SENT_MS } from './ask-once.ts';
import { Composer } from './composer.ts';
import { textUndoOf } from './fields.ts';
import { SECOND_MS } from './second-press.ts';
import type { Attachment } from './talk-model.ts';

const pass = (ms: number): void =>
  act(() => {
    for (let at = 0; at < ms; at += 16) runFrame();
    mock.timers.tick(ms);
  });
const tidy = (): void => {
  unmountAll();
  pass(2 * SECOND_MS);
};
useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => {
  tidy();
  mock.timers.reset();
});

/** The same numbers every time, from a seed. (The low bits of such a row only take turns: the high ones are used.) */
function numbers(seed: number): (below: number) => number {
  let at = seed;
  return (below) => {
    at = (Math.imul(at, 1103515245) + 12345) & 0x7fffffff;
    return (at >>> 12) % below;
  };
}
const words = (c: ReturnType<typeof chat>): string[] => c.heard.sent.map((m) => m.text);
const caret = (c: ReturnType<typeof chat>): [number, number] => [c.field().selectionStart, c.field().selectionEnd];

// -------------------------------------------------------------------------------------------------- what is typed stays

test('whatever the application gives back, and whenever, no letter goes and the caret does not move', () => {
  for (const way of WAYS)
    for (let seed = 1; seed <= 12; seed += 1) {
      const next = numbers(seed);
      const c = chat({}, way);
      c.focus();
      let text = '';
      let at = 0;
      for (let step = 0; step < 40; step += 1) {
        const what = next(6);
        if (what < 3) {
          const letter = 'abc \n'[next(5)]!;
          c.type(letter);
          text = text.slice(0, at) + letter + text.slice(at);
          at += 1;
        } else if (what === 3) {
          c.key('Backspace');
          if (at > 0) text = text.slice(0, at - 1) + text.slice(at--);
        } else if (what === 4) {
          at = next(text.length + 1);
          act(() => c.field().setSelectionRange(at, at));
        } else c.tick(next(3));
        assert.deepEqual([c.text(), caret(c)], [text, [at, at]], `${way}, seed ${seed}, step ${step}`);
        assert.equal(c.heard.changes.at(-1) ?? '', text, 'and each change is told as it is made');
      }
      c.tick();
      c.tick();
      assert.deepEqual([c.text(), caret(c)], [text, [at, at]]);
      if (way === 'late') assert.equal(c.value(), text);
      tidy();
    }
});

test('a value the application was not told is its own: it takes the field, and the caret stays among the same words', () => {
  const c = chat({ value: 'one two' });
  c.focus();
  const put = (from: number, to: number, value: string): [string, number, number] => {
    act(() => c.field().setSelectionRange(from, to));
    c.set({ value });
    return [c.text(), ...caret(c)];
  };
  assert.deepEqual(put(3, 3, 'one two three'), ['one two three', 3, 3]);
  assert.deepEqual(put(3, 7, 'zero one two three'), ['zero one two three', 8, 12]);
  assert.deepEqual(put(18, 18, 'zero one two three four'), ['zero one two three four', 23, 23], 'at the end it stays at the end');
  assert.deepEqual(put(8, 8, 'another text'), ['another text', 12, 12]);
  assert.deepEqual(put(2, 2, ''), ['', 0, 0]);
  assert.deepEqual(c.heard.changes, [], 'which it is not told again');
});

test('a value of an older letter is an echo, and one that comes with it is not', () => {
  const c = chat({}, 'late');
  c.focus();
  c.type('abcd');
  c.tick(2);
  assert.deepEqual([c.value(), c.text()], ['ab', 'abcd']);
  c.set({ value: 'mine' });
  assert.equal(c.text(), 'mine', 'the application has spoken for itself');
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['abcd', 'abcd'], 'and what it says after that, it says for itself as well');
  tidy();
  // What has been given back is an echo no more: the same text again is the application's own (its undo, say).
  const undone = chat();
  undone.focus();
  undone.type('ab');
  undone.set({ value: 'a' });
  assert.equal(undone.text(), 'a');
  tidy();
  // Nor is what was told so long ago that no answer to it can still be on its way.
  const long = chat({}, 'never');
  long.focus();
  long.type('ab');
  pass(4000);
  long.set({ value: 'a' });
  assert.equal(long.text(), 'ab');
  long.type('c');
  pass(6000);
  long.set({ value: 'ab' });
  assert.equal(long.text(), 'ab');
  tidy();
  // Nor what was told before the one given back: an application may answer several letters at once.
  const some = chat({}, 'never');
  some.focus();
  some.type('abc');
  some.set({ value: 'abc' });
  some.set({ value: 'ab' });
  assert.equal(some.text(), 'ab');
});

test('a value of the application’s own leaves the keyboard where it is; a long one is shown at its end', () => {
  const c = chat({ value: 'a' }, 'at once', { beside: h('button', { id: 'beside' }) });
  act(() => dom.document.querySelector<HTMLElement>('#beside')!.focus());
  // (Safari gives the keyboard to a field whose selection is set.)
  let set = 0;
  const own = c.field().setSelectionRange;
  c.field().setSelectionRange = (...at: Parameters<typeof own>) => {
    set += 1;
    own.apply(c.field(), at);
  };
  Object.defineProperty(c.field(), 'scrollHeight', { value: 300 });
  c.set({ value: 'a long text of many lines' });
  assert.deepEqual([c.text(), set, c.field().scrollTop], ['a long text of many lines', 0, 300]);
});

test('lines parted as another system parts them are the same lines, and nothing is told', () => {
  const c = chat({ value: 'a\r\nb\rc' });
  assert.deepEqual([c.text(), c.heard.changes], ['a\nb\nc', []]);
  c.focus();
  act(() => c.field().setSelectionRange(1, 1));
  c.set({ value: 'a\r\nb\r\nc' });
  assert.deepEqual([c.text(), caret(c)], ['a\nb\nc', [1, 1]]);
});

test('a value that comes while an input method is at a word waits for the word', () => {
  const c = chat({ value: '' });
  c.focus();
  c.compose(['か', 'かな']);
  c.set({ value: 'from outside' });
  assert.equal(c.text(), 'かな');
  c.finish();
  assert.equal(c.text(), 'from outside');
  // Left in the middle of a word, the field has it all the same.
  c.compose(['か']);
  c.set({ value: 'and more' });
  act(() => c.field().blur());
  assert.equal(c.text(), 'and more');
  c.focus();
  // A browser that does not say that the word has ended: the next letter does.
  c.set({ value: '' });
  c.compose(['か']);
  c.type('b');
  c.set({ value: 'again' });
  assert.equal(c.text(), 'again');
  tidy();
  // Written over by the application itself, as it gives back the word, it does not come any more.
  const over = chat({}, 'late');
  over.focus();
  over.compose(['か']);
  over.set({ value: 'from outside' });
  over.tick();
  over.finish();
  assert.deepEqual([over.text(), over.value()], ['か', 'か']);
  tidy();
  // Nor into another chat.
  const other = chat({ draftKey: 'a' }, 'never');
  other.focus();
  other.compose(['か']);
  other.set({ value: 'from outside' });
  other.set({ draftKey: 'b' });
  other.finish();
  assert.equal(other.text(), '');
});

test('an application that begins to give its value takes no letter by it, when that is one it was told a moment ago', () => {
  const draw = (value?: string): ReactElement => h(Composer, { onSend: () => {}, ...(value === undefined ? {} : { value }) });
  const t = mountTree(draw());
  const field = (): HTMLTextAreaElement => t.q<HTMLTextAreaElement>('.pu-composer__input');
  act(() => field().focus());
  handIn(field).type('abc');
  t.render(draw('ab'));
  assert.equal(field().value, 'abc');
  t.render(draw('mine'));
  assert.equal(field().value, 'mine');
});

// ----------------------------------------------------------------------------------------------------- sent, and gone

test('what is typed after a message, while the message is still in the field, stays as it leaves', () => {
  for (const way of WAYS) {
    const c = chat({}, way);
    c.focus();
    c.type('one');
    c.tick();
    c.key('Enter');
    c.type(' two');
    // Where the message is still there it was typed after it: what parted the two goes with the message.
    assert.equal(c.text(), way === 'late' ? 'one two' : ' two', way);
    const settled = way === 'late' ? 'two' : ' two';
    c.tick();
    c.tick();
    assert.equal(c.text(), settled, way);
    c.key('Enter');
    assert.deepEqual(words(c), ['one', settled], way);
    c.tick();
    c.tick();
    assert.equal(c.text(), '', way);
    tidy();
  }
});

test('however late the application answers, and however many messages it is behind, what is typed since the last one is in the field at every moment, and alone there in the end', () => {
  for (const way of WAYS)
    for (let seed = 1; seed <= 80; seed += 1) {
      const next = numbers(seed);
      const c = chat({}, way);
      const at = `${way}, seed ${seed}`;
      c.focus();
      let since = '';
      const look = (): void => assert.ok(c.text().endsWith(since), `${at}: “${since}” in “${c.text()}”`);
      const some = (): void => {
        if (!next(2)) return;
        c.tick(next(4));
        look();
      };
      for (let round = 0; round < 4; round += 1) {
        for (let i = 1 + next(3); i > 0; i -= 1) {
          const letter = 'abcdefgh'[next(8)]!;
          c.type(letter);
          since += letter;
          look();
          some();
        }
        const shown = c.text();
        c.key('Enter');
        assert.equal(words(c).at(-1), shown, `${at}: what is in the field is what is sent`);
        since = '';
        some();
        if (next(2)) for (let i = 0; i < 6; i += 1) c.tick();
      }
      for (let i = next(4); i > 0; i -= 1) {
        const letter = 'abcdefgh'[next(8)]!;
        c.type(letter);
        since += letter;
        some();
      }
      for (let i = 0; i < 6; i += 1) c.tick();
      assert.equal(c.text(), since, at);
      if (way === 'at once' || way === 'late') assert.equal(c.value(), since, `${at}: and the application holds the same`);
      tidy();
    }
});

test('a message that has left is told once, and has nothing to do with what is typed after it', () => {
  const c = chat();
  c.focus();
  c.type('go');
  c.key('Enter');
  assert.deepEqual(c.heard.changes, ['g', 'go'], 'the application has emptied it, and is not told so');
  c.type('go on');
  c.set({ value: '' });
  assert.equal(c.text(), '', 'a text the application clears is cleared whole');
});

test('letters taken from the end of a message that is still in the field leave with it', () => {
  const c = chat({}, 'late');
  c.focus();
  c.type('go now');
  c.tick();
  c.key('Enter');
  c.key('Backspace');
  assert.equal(c.text(), 'go no');
  c.tick();
  assert.equal(c.text(), '');
});

test('a message still in the field is not sent again as it stands; with something new it is, at once', () => {
  const of = (): Attachment[] => [{ id: 'a', label: 'a' }];
  // An application that empties the field only when its server has answered, and has not.
  const c = chat({ onSend: (() => true) as never, attachments: of() });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.key('Enter');
  assert.deepEqual([words(c), c.button().getAttribute('aria-disabled')], [['go'], 'true'], 'Send has nothing to do');
  c.set({ attachments: [...of(), { id: 'b', label: 'b' }] });
  c.key('Enter');
  assert.equal(c.heard.sent.length, 2, 'something new goes with it');
  c.type('!');
  c.key('Enter');
  assert.deepEqual(words(c), ['go', 'go', 'go!']);
  c.key('Backspace');
  c.type('!');
  assert.equal(c.button().getAttribute('aria-disabled'), null, 'typed anew, it is meant anew');
});

test('when nothing is said of a message for ten seconds it can be sent again; held meanwhile, at once', () => {
  const c = chat({ onSend: (() => true) as never, draftKey: 'k' });
  const kept = (): string | null => dom.sessionStorage.getItem('k');
  c.focus();
  c.type('go');
  c.key('Enter');
  pass(SENT_MS - 100);
  c.key('Enter');
  assert.deepEqual([c.heard.sent.length, kept()], [1, null], 'what has been sent is no draft');
  pass(100);
  assert.equal(c.button().getAttribute('aria-disabled'), null);
  pass(300);
  assert.equal(kept(), 'go', 'and is one again');
  c.key('Enter');
  assert.deepEqual([c.heard.sent.length, kept()], [2, null]);
  c.set({ held: 'Ada is away.' });
  pass(300);
  assert.equal(kept(), 'go');
  c.set({ held: undefined });
  c.key('Enter');
  assert.equal(c.heard.sent.length, 3, 'it was not sent, says the application');
  tidy();
  // Nor does a name that its chat gets only then take it out: that is for one that has just gone.
  const named = chat({ onSend: (() => true) as never });
  named.focus();
  named.type('go');
  named.key('Enter');
  pass(SENT_MS + 100);
  named.set({ draftKey: 'k' });
  pass(300);
  assert.deepEqual([named.text(), kept()], ['go', 'go']);
});

test('a promise is waited for: kept, the message is gone; `false`, it is back', async () => {
  for (const way of WAYS)
    for (const took of [true, false]) {
      let answer: (value: unknown) => void = () => {};
      const c = chat({ onSend: (() => new Promise((ok) => (answer = ok))) as never }, way);
      c.focus();
      c.type('go');
      c.tick();
      c.key('Enter');
      pass(SENT_MS * 2);
      c.key('Enter');
      assert.equal(c.heard.sent.length, 1, `${way}: however long it takes`);
      await act(async () => answer(took));
      if (took && way !== 'own' && way !== 'never') c.set({ value: '' });
      c.tick();
      if (took && way === 'late') c.set({ value: '' });
      assert.equal(c.text(), took ? '' : 'go', `${way}, ${took}`);
      if (!took) {
        c.key('Enter');
        assert.deepEqual(words(c), ['go', 'go'], way);
      }
      tidy();
    }
});

test('a message that fails is in the field to stay, though an application that had emptied its value says so only then', async () => {
  for (const name of [undefined, 'b']) {
    dom.sessionStorage.setItem('b', 'for Ben');
    const text = name ? 'for Ben' : 'go';
    let fail: (why: unknown) => void = () => {};
    const c = chat({ draftKey: 'a', onSend: (() => new Promise((_, no) => (fail = no))) as never }, 'late');
    c.focus();
    c.type('go');
    c.tick();
    c.key('Enter');
    if (name) c.set({ draftKey: name });
    await unheard(() => fail('no line'));
    pass(4000);
    // What it answered to the message, before all that it has been told since.
    c.set({ value: '' });
    assert.equal(c.text(), text);
    c.tick();
    assert.deepEqual([c.text(), c.value()], [text, text], 'and the application is told what is there');
    // An empty value after that is its own word, for all of the text.
    c.type(' on');
    c.tick();
    c.set({ value: '' });
    assert.equal(c.text(), '');
    c.set({ draftKey: 'a' });
    assert.equal(c.text(), name ? 'go' : '');
    tidy();
  }
  // Where it was only slow to fail, too.
  let fail: (why: unknown) => void = () => {};
  const c = chat({ onSend: (() => new Promise((_, no) => (fail = no))) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  await unheard(() => fail('no line'));
  pass(5000);
  c.set({ value: '' });
  assert.equal(c.text(), '', 'five seconds on, it is not that late');
});

test('the first of two messages fails while the second is on its way: its words are in the field again, and do not leave with the second', async () => {
  const asked: { ok(answer: unknown): void; no(why: unknown): void }[] = [];
  const c = chat({ onSend: (() => new Promise((ok, no) => void asked.push({ ok, no }))) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type(' on');
  c.key('Enter');
  assert.deepEqual(words(c), ['go', 'go on']);
  await unheard(() => asked[0]!.no('no line'));
  assert.equal(c.text(), 'go');
  await act(async () => (c.give(''), asked[1]!.ok(true)));
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
});

test('an application that is seconds behind empties its value for a message long after it has answered it', async () => {
  for (const name of [undefined, 'a']) {
    let ok: (answer: unknown) => void = () => {};
    const onSend = (): unknown => (c.give(''), new Promise((yes) => (ok = yes)));
    const c = chat({ draftKey: name, onSend: onSend as never }, 'late');
    c.focus();
    c.type('go');
    c.tick();
    c.key('Enter');
    c.type(' on');
    await act(async () => ok(true));
    pass(4000);
    c.tick();
    c.tick();
    assert.deepEqual([c.text(), c.value()], ['on', 'on']);
    tidy();
  }
  // In another chat by then, it empties nothing there.
  let ok: (answer: unknown) => void = () => {};
  dom.sessionStorage.setItem('b', 'a draft');
  const c = chat({ draftKey: 'a', onSend: (() => (c.give(''), new Promise((yes) => (ok = yes)))) as never }, 'late');
  c.focus();
  c.type('go');
  c.tick();
  c.key('Enter');
  await act(async () => ok(true));
  c.set({ draftKey: 'b' });
  pass(4000);
  c.tick(1);
  assert.deepEqual([c.text(), c.value()], ['a draft', '']);
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['a draft', 'a draft']);
});

test('a message the hand has taken out of the field has left it: the same words typed again are not the message', async () => {
  for (const way of ['at once', 'late'] as const) {
    let ok: (answer: unknown) => void = () => {};
    const c = chat({ onSend: (() => new Promise((yes) => (ok = yes))) as never }, way);
    c.focus();
    c.type('go');
    c.tick();
    c.key('Enter');
    c.clear();
    c.type('go on');
    await act(async () => (c.give(''), ok(true)));
    for (let i = 0; i < 12; i += 1) {
      c.tick(1);
      assert.equal(c.text(), 'go on', way);
    }
    assert.equal(c.value(), 'go on', way);
    tidy();
  }
});

test('a text the application puts in while a message is on its way is not the message: emptying its value for that one leaves it whole', async () => {
  let ok: (answer: unknown) => void = () => {};
  const c = chat({ onSend: (() => new Promise((yes) => (ok = yes))) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ value: 'go again' });
  assert.equal(c.text(), 'go again');
  await act(async () => (c.give(''), ok(true)));
  assert.deepEqual([c.text(), c.value()], ['go again', 'go again'], 'which has it back');
});

test('a message of attachments alone takes no text out: not that of the next one, when the application empties its value once it has answered', async () => {
  let ok: (answer: unknown) => void = () => {};
  const c = chat({ onSend: (() => new Promise((yes) => (ok = yes))) as never, attachments: [{ id: 'a', label: 'a' }] });
  c.focus();
  c.key('Enter');
  assert.deepEqual(words(c), ['']);
  c.type('next');
  await act(async () => (c.give(''), ok(true)));
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  // (One of an application whose value was empty all the time is waited for no longer than any.)
  c.clear();
  pass(1000);
  c.key('Enter');
  assert.equal(c.heard.sent.length, 2);
  await act(async () => ok(true));
  c.type('last');
  pass(6000);
  c.set({ value: '' });
  assert.equal(c.text(), '', 'what is emptied long after that is the application’s own word');
});

test('a value that is emptied only when the message has long stood in the field takes that out, and not what was typed after it', () => {
  const c = chat({ onSend: (() => true) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type(' on');
  pass(2 * SENT_MS);
  assert.equal(c.text(), 'go on');
  c.set({ value: '' });
  assert.deepEqual([c.text(), c.value()], ['on', 'on']);
});

test('what becomes of a message while an input method is at a word waits for the word', async () => {
  let ok: (answer: unknown) => void = () => {};
  let no: (error: unknown) => void = () => {};
  const onSend = (() => new Promise((...both) => ([ok, no] = both))) as never;
  // It leaves the field, of an application that empties that once it is answered.
  const c = chat({ onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.compose(['か']);
  await act(async () => (c.give(''), ok(true)));
  assert.equal(c.text(), 'goか');
  c.finish();
  assert.deepEqual([c.text(), c.value()], ['か', 'か']);
  // It fails.
  c.key('Enter');
  c.compose(['な']);
  await unheard(() => no('no line'));
  assert.equal(c.text(), 'かな');
  c.finish();
  assert.deepEqual([c.text(), c.value()], ['かな', 'かな'], 'which has it still');
  // What the application had said for itself while the word was made, it has written over by emptying its value.
  c.key('Enter');
  c.compose(['ま', '']);
  c.set({ value: 'mine' });
  await act(async () => (c.give(''), ok(true)));
  c.finish();
  assert.deepEqual([c.text(), c.value()], ['', '']);
  tidy();
  const other = chat({ onSend, draftKey: 'a' }, 'own');
  other.focus();
  other.type('go');
  other.key('Enter');
  other.compose(['か']);
  await unheard(() => no('no line'));
  assert.equal(other.text(), 'か');
  other.finish();
  assert.equal(other.text(), 'go\nか');
  // And the chat is closed at a word: it is in the draft.
  other.clear();
  other.type('go');
  other.key('Enter');
  other.compose(['か']);
  await unheard(() => no('no line'));
  other.unmount();
  assert.equal(dom.sessionStorage.getItem('a'), 'go\nか');
});

test('a message refused at once leaves nothing of itself: nothing is told, and the caret and the draft are as they were', () => {
  for (const way of WAYS) {
    const c = chat({ onSend: (() => false) as never, draftKey: 'k' }, way);
    c.focus();
    c.type('go there');
    c.tick();
    pass(400);
    act(() => c.field().setSelectionRange(2, 2));
    const told = c.heard.changes.length;
    c.key('Enter');
    assert.deepEqual([c.text(), caret(c), c.heard.changes.length, dom.sessionStorage.getItem('k')], ['go there', [2, 2], told, 'go there'], way);
    c.key('Enter');
    assert.equal(c.heard.sent.length, 2, `${way}: and it can be sent again at once`);
    // It is not leaving any more: what is typed after it is one text with it, for an application that clears it, and for
    // one that turns to a chat with nothing in it.
    c.type('!');
    c.tick();
    c.key('Enter');
    c.set({ draftKey: 'other' });
    c.tick();
    assert.deepEqual([c.text(), c.value()], ['', ''], way);
    c.set({ draftKey: 'k' });
    c.tick();
    assert.equal(c.text(), 'go! there', way);
    if (way === 'at once' || way === 'late') {
      c.key('Enter');
      c.type('!');
      c.tick();
      c.set({ value: '' });
      assert.equal(c.text(), '', way);
    }
    tidy();
  }
});

test('an application that throws keeps its error, and the message stays, to be sent again', () => {
  let asked = 0;
  const c = chat({
    onSend: () => {
      asked += 1;
      throw new Error('no line');
    },
  });
  c.focus();
  c.type('go');
  const { error } = console;
  const seen: unknown[] = [];
  const hear = (event: ErrorEvent): void => {
    seen.push(event.error);
    event.preventDefault();
  };
  dom.addEventListener('error', hear);
  console.error = () => {};
  try {
    for (let i = 0; i < 2; i += 1)
      try {
        c.key('Enter');
      } catch (thrown) {
        seen.push(thrown);
      }
  } finally {
    console.error = error;
    dom.removeEventListener('error', hear);
  }
  assert.equal(asked, 2);
  assert.ok(seen.some((e) => (e as Error | null)?.message === 'no line'), 'it is the application’s to hear of');
  assert.equal(c.text(), 'go');
});

test('whatever becomes of its messages, and whenever, no word typed is lost, and none that was taken is left in a field or a draft', async () => {
  // An application may empty its value as it sends a message, or once that is answered; and then in whatever chat it finds.
  for (const way of ['at once', 'late', 'own'] as Way[])
    for (const empties of ['as it sends', 'as it is answered', 'as it is answered, in any chat'])
      for (let seed = 1; seed <= 40; seed += 1) {
        const next = numbers(seed);
        const why = `${way}, emptied ${empties}, seed ${seed}`;
        const asked: { text: string; name: string | undefined; ok(answer: unknown): void; no(error: unknown): void }[] = [];
        const typed: string[] = [];
        const taken: string[] = [];
        const failed: string[] = [];
        let name: string | undefined;
        const onSend = ({ text }: { text: string }): unknown => {
          if (next(5) === 0) {
            failed.push(text);
            return false;
          }
          if (empties === 'as it sends') c.give('');
          return new Promise((ok, no) => void asked.push({ text, name, ok, no }));
        };
        const c = chat({ onSend: onSend as never }, way);
        const answer = async (well: boolean): Promise<void> => {
          const one = asked.shift();
          if (!one) return;
          (well ? taken : failed).push(one.text);
          if (!well) {
            await unheard(() => one.no('no line'));
            return;
          }
          if (empties === 'as it is answered, in any chat' || (empties === 'as it is answered' && (one.name ?? name) === name)) c.give('');
          await act(async () => one.ok(true));
        };
        c.focus();
        for (let step = 0; step < 18; step += 1) {
          const what = next(9);
          if (what < 4) {
            typed.push(`w${typed.length}.`);
            c.type(` ${typed.at(-1)}`);
          } else if (what === 4) c.key('Enter');
          else if (what === 5) c.tick(next(4));
          else if (what === 6) await answer(next(2) === 0);
          else if (what === 7) pass(next(700));
          else {
            name = name === 'a' ? 'b' : 'a';
            c.set({ draftKey: name });
          }
        }
        while (asked.length) await answer(next(2) === 0);
        for (let i = 0; i < 6; i += 1) c.tick();
        act(() => c.field().blur());
        const kept = [c.text(), ...['a', 'b'].map((key) => dom.sessionStorage.getItem(key) ?? '')].join(' ');
        for (const word of typed) {
          const gone = taken.some((text) => text.includes(word));
          assert.ok(gone || kept.includes(word), `${why}: “${word}” is lost: “${kept}”, taken “${taken.join('”, “')}”`);
          assert.ok(!gone || failed.some((text) => text.includes(word)) || !kept.includes(word), `${why}: “${word}” was taken: “${kept}”`);
        }
        if (way !== 'own') assert.equal(c.value(), c.text(), `${why}: and the application holds what is seen`);
        tidy();
      }
});

// ----------------------------------------------------------------------------------------------------- a text for each chat

test('another name is another text: each chat finds its own, under every application', () => {
  for (const way of WAYS) {
    const c = chat({ draftKey: 'a' }, way);
    const shows = (text: string, why = way as string): void => {
      c.tick();
      assert.equal(c.text(), text, why);
      if (way === 'at once' || way === 'late') assert.equal(c.value(), text, `${why}: and the application knows`);
    };
    c.focus();
    c.type('for Ada');
    c.set({ draftKey: 'b' });
    shows('');
    c.type('for Ben');
    c.set({ draftKey: 'a' });
    shows('for Ada');
    assert.deepEqual(caret(c), [7, 7], way);
    c.key('Enter');
    c.tick();
    c.set({ draftKey: 'b' });
    shows('for Ben');
    c.set({ draftKey: 'a' });
    shows('', `${way}: what was sent is gone from it`);
    c.type('kept');
    c.set({ draftKey: undefined });
    shows('kept', `${way}: with no name any more, the text stays`);
    tidy();
  }
  // An application that only gave the first text, and holds none, hears that another chat has nothing.
  const own = chat({ draftKey: 'a', defaultValue: 'from the start' }, 'own');
  own.set({ draftKey: 'b' });
  assert.deepEqual([own.text(), own.heard.changes], ['', ['']]);
});

test('what was sent in one chat stops nothing in another: the same words are another message there, and stay', () => {
  for (const way of WAYS) {
    dom.sessionStorage.setItem('b', 'go');
    const c = chat({ draftKey: 'a' }, way);
    c.focus();
    c.type('go');
    c.tick();
    c.key('Enter');
    c.set({ draftKey: 'b' });
    for (let i = 0; i < 3; i += 1) c.tick();
    assert.deepEqual([c.text(), c.button().getAttribute('aria-disabled'), dom.sessionStorage.getItem('b')], ['go', null, 'go'], way);
    c.key('Enter');
    assert.deepEqual(words(c), ['go', 'go'], way);
    tidy();
  }
  // Nor where the message was still in the field.
  dom.sessionStorage.setItem('b', 'go');
  const kept = chat({ draftKey: 'a', onSend: (() => true) as never });
  kept.focus();
  kept.type('go');
  kept.key('Enter');
  assert.equal(kept.button().getAttribute('aria-disabled'), 'true');
  kept.set({ draftKey: 'b' });
  assert.deepEqual([kept.text(), kept.button().getAttribute('aria-disabled')], ['go', null]);
});

test('a chat that gets its name with its first message is the same one: the message is gone from it, and what is typed after it stays', () => {
  for (const way of WAYS)
    for (const later of ['at once', 'before the value', 'after it'] as const) {
      const why = `${way}, the name ${later}`;
      const c = chat(later === 'at once' ? { onSend: () => void c.set({ draftKey: 'one' }) } : {}, way);
      c.focus();
      c.type('go');
      c.tick();
      c.key('Enter');
      if (later === 'after it') c.tick();
      c.type('and');
      if (later !== 'at once') c.set({ draftKey: 'one' });
      for (let i = 0; i < 3; i += 1) c.tick();
      assert.equal(c.text(), 'and', why);
      if (way === 'at once' || way === 'late') assert.equal(c.value(), 'and', why);
      pass(400);
      assert.equal(dom.sessionStorage.getItem('one'), 'and', `${why}: kept under its name, with no other letter typed`);
      c.key('Enter');
      for (let i = 0; i < 3; i += 1) c.tick();
      assert.deepEqual([words(c), c.text(), dom.sessionStorage.getItem('one')], [['go', 'and'], '', null], why);
      tidy();
    }
});

test('a first message that fails once its chat has a name is in the field again, or in that chat’s draft', async () => {
  for (const way of ['at once', 'own'] as Way[])
    for (const away of [false, true]) {
      let fail: (why: unknown) => void = () => {};
      const c = chat({ onSend: (() => (void c.set({ draftKey: 'one' }), new Promise((_, no) => (fail = no)))) as never }, way);
      c.focus();
      c.type('go');
      c.key('Enter');
      assert.equal(c.text(), '', way);
      if (away) c.set({ draftKey: 'two' });
      await unheard(() => fail('no line'));
      assert.equal(c.text(), away ? '' : 'go', way);
      c.set({ draftKey: 'one' });
      assert.equal(c.text(), 'go', way);
      tidy();
    }
});

test('a chat that comes with a text of the application’s own shows that one', () => {
  dom.sessionStorage.setItem('b', 'a draft');
  const c = chat({ draftKey: 'a', value: 'first' });
  c.set({ draftKey: 'b', value: 'second' });
  assert.equal(c.text(), 'second');
  tidy();
  dom.sessionStorage.setItem('b', 'a draft');
  assert.equal(chat({ draftKey: 'b', value: 'from the start' }).text(), 'from the start');
  tidy();
  dom.sessionStorage.setItem('b', 'a draft');
  const named = chat();
  named.set({ draftKey: 'b', value: 'with its name' });
  assert.equal(named.text(), 'with its name');
});

test('a message refused after the chat has changed is in its own chat again, and nowhere else', async () => {
  for (const way of ['at once', 'own'] as Way[]) {
    let fail: (why: unknown) => void = () => {};
    const c = chat({ draftKey: 'a', onSend: (() => new Promise((_, no) => (fail = no))) as never }, way);
    c.focus();
    c.type('for Ada');
    c.key('Enter');
    c.set({ draftKey: 'b' });
    c.type('for Ben');
    await unheard(() => fail('no line'));
    assert.equal(c.text(), 'for Ben', way);
    c.set({ draftKey: 'a' });
    assert.equal(c.text(), 'for Ada', way);
    tidy();
  }
});

test('a chat that closes while a message is on its way leaves no timer running', () => {
  const [begun, ended] = [mock.method(globalThis, 'setTimeout'), mock.method(globalThis, 'clearTimeout')];
  const c = chat({ onSend: (() => true) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  const waits: unknown[] = begun.mock.calls.filter((call) => call.arguments[1] === SENT_MS).map((call) => call.result);
  const stopped: unknown[] = ended.mock.calls.map((call) => call.arguments[0]);
  begun.mock.restore();
  ended.mock.restore();
  assert.deepEqual(waits.map((timer) => stopped.includes(timer)), [true]);
});

test('a message refused after the chat has closed is found when it opens again', async () => {
  let fail: (why: unknown) => void = () => {};
  const c = chat({ draftKey: 'a', onSend: (() => new Promise((_, no) => (fail = no))) as never });
  c.focus();
  c.type('for Ada');
  c.key('Enter');
  c.unmount();
  await unheard(() => fail('no line'));
  assert.equal(chat({ draftKey: 'a' }).text(), 'for Ada');
});

// --------------------------------------------------------------------------------------------------- a draft that comes back

/** The page as the server sent it, with something typed before it came alive. */
async function alive(props: { value?: string; draftKey: string }, before: string): Promise<{ text: string; at: number; told: string[]; end(): void }> {
  const told: string[] = [];
  const tree = h(StrictMode, null, h(Composer, { ...props, onChange: (text: string) => void told.push(text), onSend: () => {} } as Parameters<typeof Composer>[0]));
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  host.innerHTML = renderToString(tree);
  const field = host.querySelector('textarea')!;
  if (before) {
    const setter = Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype, 'value')!.set!;
    setter.call(field, before);
    field.focus();
    field.setSelectionRange(2, 2);
  }
  let root: Root | undefined;
  await act(async () => {
    root = hydrateRoot(host, tree);
  });
  return {
    text: field.value,
    at: field.selectionStart,
    told,
    end() {
      act(() => root?.unmount());
      host.remove();
    },
  };
}

test('a reload finds the draft, tells the application once, and keeps what was typed before it came', async () => {
  dom.sessionStorage.setItem('k', 'kept');
  const plain = await alive({ draftKey: 'k' }, '');
  assert.deepEqual([plain.text, plain.told], ['kept', ['kept']]);
  plain.end();
  dom.sessionStorage.setItem('k', 'kept');
  const typed = await alive({ draftKey: 'k' }, 'early');
  assert.deepEqual([typed.text, typed.told, typed.at], ['kept\nearly', ['kept\nearly'], 7], 'both, and the caret where it was in the words');
  typed.end();
  // The very words of the draft, which a browser puts back by itself as a page is loaded again.
  dom.sessionStorage.setItem('k', 'kept');
  const again = await alive({ draftKey: 'k' }, 'kept');
  assert.deepEqual([again.text, again.told], ['kept', ['kept']]);
  again.end();
});

test('a draft name that comes later, with a text typed already, keeps both', () => {
  dom.sessionStorage.setItem('k', 'kept');
  for (const way of WAYS) {
    const c = chat({}, way);
    c.focus();
    c.type('typed');
    c.set({ draftKey: 'k' });
    c.tick();
    assert.equal(c.text(), 'kept\ntyped', way);
    unmountAll();
    dom.sessionStorage.setItem('k', 'kept');
  }
});

// ----------------------------------------------------------------------------------------------------- words put in

test('words put in after the text are typed as far as a browser knows, and undone as typing is; where it cannot, they are put', () => {
  const c = chat({ working: true, waiting: [{ id: 'w', text: 'more' }], onWaiting: () => {} });
  const doc = dom.document as unknown as { execCommand?: (name: string, ui: boolean, text: string) => boolean };
  const asked: string[] = [];
  const own = doc.execCommand;
  doc.execCommand = (name, _ui, text) => {
    asked.push(`${name} ${text}`);
    c.paste(text);
    return true;
  };
  try {
    c.focus();
    c.type('typed');
    act(() => c.field().setSelectionRange(2, 2));
    pressOn(dom.document.querySelector('.pu-composer__line button')!, { x: 200 });
    assert.deepEqual([asked, c.text(), c.value()], [['insertText \nmore'], 'typed\nmore', 'typed\nmore']);
    c.key('z', { metaKey: true });
    assert.equal(c.text(), 'typed');
  } finally {
    if (own) doc.execCommand = own;
    else delete doc.execCommand;
  }
});

// ------------------------------------------------------------------------------------------------------------- ⌘ Z

test('⌘ Z is the field’s whenever the browser has typing to take back, and the application’s a press later at most', () => {
  for (const way of ['at once', 'own', 'late'] as Way[])
    for (let seed = 1; seed <= 40; seed += 1) {
      const next = numbers(seed);
      const c = chat({ onEditLast: () => 'last' }, way);
      c.focus();
      let quiet = 0;
      for (let step = 0; step < 60; step += 1) {
        const what = next(10);
        const at = `${way}, seed ${seed}, step ${step}`;
        if (what < 4) c.type('ab '[next(3)]!);
        else if (what === 4) c.key('Backspace');
        else if (what === 5) c.key('Enter');
        else if (what === 6 && next(3) === 0) c.set({ value: `own ${step}` });
        else if (what === 6) c.clear();
        else if (what === 7 && next(2) === 0) c.key('ArrowUp');
        else {
          const could = c.steps();
          const before = c.heard.keys.length;
          c.key('z', { metaKey: true });
          const passed = c.heard.keys.length > before;
          // Never both at once: the browser takes typing back, and the application undoes something of its own.
          assert.ok(!(could > 0 && passed), `${at}: the browser had ${could} to undo, and the application heard it`);
          quiet = could > 0 || passed ? 0 : quiet + 1;
          assert.ok(quiet < 2, `${at}: twice the key did nothing at all`);
          continue;
        }
        quiet = 0;
        c.tick(next(3));
      }
      tidy();
    }
});

test('to the application’s history a field with nothing of its own typed is not a field being typed in', () => {
  const c = chat();
  c.focus();
  assert.equal(textUndoOf(c.field()), 'clean');
  c.type('a');
  assert.equal(textUndoOf(c.field()), 'own');
  c.key('Enter');
  assert.equal(textUndoOf(c.field()), 'clean');
});
