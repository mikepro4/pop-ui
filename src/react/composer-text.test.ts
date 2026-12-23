// The message being written: what a hand types stays, letter for letter and with its caret, whatever the application gives
// back and whenever; what has been sent is sent once and leaves alone; a message that is not taken comes back to its own
// chat; and ⌘ Z is the field's exactly while the browser has typing to take back.
import { dom } from './dom.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useState, type ReactElement } from 'react';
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
  // (Nothing is left running: a timer of this clock that is stopped under the next one's stops one of that.)
  pass(SENT_MS);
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

/** An application whose server has yet to answer: it empties its value as it sends, or says so itself. */
function server(c: () => ReturnType<typeof chat>, empties = true) {
  let ends: { ok(answer?: unknown): void; no(why: unknown): void }[] = [];
  return {
    onSend: (() => {
      if (empties) c().give('');
      return new Promise((ok, no) => void ends.push({ ok, no }));
    }) as never,
    fails: () => unheard(() => ends.shift()!.no('no line')),
    answers: () => act(async () => (empties || c().give(''), ends.shift()!.ok(true))),
    /** It has taken it, and says nothing more: its value is as it was. */
    kept: () => act(async () => ends.shift()!.ok(true)),
  };
}

/** (A message on its way outlives the field that sent it, and a test: each has a chat of its own.) */
let chats = 0;
const newChat = (): string => `chat ${(chats += 1)}`;
/** Until then what an application gives is for the chat that has come into the field (ms); after that it speaks for itself. */
const OPENED = 1100;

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

test('a message that was sent leaves the field as the next one begins, however late the application empties its value', () => {
  for (const way of WAYS) {
    const c = chat({}, way);
    c.focus();
    c.type('one');
    c.tick();
    c.key('Enter');
    assert.equal(c.text(), way === 'late' ? 'one' : '', `${way}: an application that is late has it in the field yet`);
    c.type(' two');
    // (What parted the two goes with the message.)
    const next = way === 'late' ? 'two' : ' two';
    assert.deepEqual([c.text(), caret(c)], [next, [next.length, next.length]], way);
    c.key('Enter');
    assert.deepEqual(words(c), ['one', next], way);
    c.tick();
    c.tick();
    assert.equal(c.text(), '', way);
    if (way === 'at once' || way === 'late') assert.equal(c.value(), '', way);
    tidy();
  }
});

test('what the hand puts in where a message stands is the next message, wherever it puts it; letters taken from the message are nothing', () => {
  type Chat = ReturnType<typeof chat>;
  const cases: [string, number, number, (c: Chat) => void, string][] = [
    ['a letter at its end', 8, 8, (c) => c.type('x'), 'x'],
    ['at its head', 0, 0, (c) => c.type('x'), 'x'],
    ['in its middle', 2, 2, (c) => c.type('x'), 'x'],
    ['in its place, though it begins as the message does', 0, 8, (c) => c.type('g'), 'g'],
    ['a paste in its place that begins as the message does', 0, 8, (c) => c.paste('go there now'), 'go there now'],
    ['a paste at its end', 8, 8, (c) => c.paste('and back'), 'and back'],
    ['the same words again, at its end', 8, 8, (c) => c.paste('go there'), 'go there'],
    ['the same words again, by an input method, at its end', 8, 8, (c) => (c.compose(['go there']), c.finish()), 'go there'],
    ['a paste, of a browser that does not say of what, at its end', 8, 8, (c) => c.paste('  and back', null), '  and back'],
    ['at its head', 0, 0, (c) => c.paste('and ', null), 'and '],
    ['at its head, though it begins as the message does', 0, 0, (c) => c.paste('go there and ', null), 'go there and '],
    ['in its middle', 3, 3, (c) => c.paste('and ', null), 'and '],
    ['in the place of a word of it', 3, 8, (c) => c.paste('and on', null), 'go and on'],
    ['in its place', 0, 8, (c) => c.paste('and', null), 'and'],
    ['words let go in its middle', 8, 8, (c) => c.drop('and ', 3), 'and '],
    ['the same, of a browser that does not say of what', 8, 8, (c) => c.drop('and ', 3, null), 'and '],
    ['what an extension puts at its head, and does not say', 8, 8, (c) => c.rewrite('and go there'), 'and '],
    ['a word of an input method’s at its end', 8, 8, (c) => (c.compose(['か', 'かな']), c.finish()), 'かな'],
    ['in its middle', 2, 2, (c) => (c.compose(['か', 'かな']), c.finish()), 'かな'],
    ['in the place of a word of it', 3, 8, (c) => (c.compose(['か', 'かな']), c.finish()), 'かな'],
    ['one that a browser does not say, in its middle', 2, 2, (c) => (c.compose(['か', 'かな']), c.finish('')), 'かな'],
    ['a word that takes the message’s last one with it', 8, 8, (c) => (c.compose(['n']), c.finish('theren')), 'n'],
    ['one that begins with the space between the two', 8, 8, (c) => (c.compose([' o', ' on']), c.finish()), 'on'],
    ['a word that is given up', 8, 8, (c) => (c.compose(['か', '']), c.finish(), c.type('x')), 'x'],
    ['a letter taken from its end', 8, 8, (c) => c.key('Backspace'), ''],
    ['from its middle', 2, 2, (c) => c.key('Backspace'), ''],
    ['all of it', 0, 8, (c) => c.clear(), ''],
    ['a space', 8, 8, (c) => c.type(' '), ''],
    ['a line', 8, 8, (c) => c.key('Enter', { shiftKey: true }), ''],
    ['a line in its middle', 2, 2, (c) => c.key('Enter', { shiftKey: true }), ''],
    ['a line in the place of a word of it', 3, 8, (c) => c.key('Enter', { shiftKey: true }), ''],
    ['a word the browser corrects', 8, 8, (c) => c.correct('go their'), ''],
  ];
  for (const [what, from, to, act_, next] of cases) {
    // An application that empties its value once its server has answered, and it has not.
    const name = newChat();
    const c = chat({ onSend: (() => true) as never, draftKey: name });
    c.focus();
    c.type('go there');
    c.key('Enter');
    act(() => c.field().setSelectionRange(from, to));
    act_(c);
    pass(400);
    assert.deepEqual([c.text(), c.value(), dom.sessionStorage.getItem(name) ?? ''], [next, next, next], what);
    assert.equal(c.button().getAttribute('aria-disabled'), next ? null : 'true', what);
    c.key('Enter');
    assert.deepEqual(words(c), next ? ['go there', next] : ['go there'], what);
    tidy();
  }
});

test('a message stands in the field until the next one begins: the keyboard that goes takes nothing out, nor an input method that writes nothing', () => {
  const c = chat({ onSend: (() => true) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  act(() => c.field().blur());
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
  c.focus();
  c.compose([]);
  c.finish();
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
});

test('a message undone while it stands is no part of the next one, and what was undone before it is the hand’s own', () => {
  const c = chat({ onSend: (() => true) as never });
  c.focus();
  c.paste('go there');
  c.key('Backspace');
  c.key('Enter');
  c.key('z', { metaKey: true });
  // The letter that was not sent is back, and it alone.
  assert.deepEqual([words(c), c.text(), c.value()], [['go ther'], 'e', 'e']);
  c.clear();
  c.paste('one');
  c.type(' two');
  c.key('Enter');
  c.key('z', { metaKey: true });
  assert.deepEqual([c.text(), c.value()], ['', '']);
  c.type('three');
  c.key('Enter');
  assert.deepEqual(words(c), ['go ther', 'one two', 'three']);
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

test('a message still in the field is not sent again; something new that is put on goes without its words', () => {
  const [first, second] = [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }];
  // An application that empties the field only when its server has answered, and has not.
  const c = chat({ onSend: (() => true) as never, attachments: [first] });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.key('Enter');
  assert.deepEqual([words(c), c.button().getAttribute('aria-disabled')], [['go'], 'true'], 'Send has nothing to do');
  c.set({ attachments: [first, second] });
  assert.deepEqual([c.text(), c.button().getAttribute('aria-disabled')], ['', null], 'what is seen is what is sent');
  c.key('Enter');
  // The words have gone. The things are those the application shows.
  assert.deepEqual([c.heard.sent[1], c.text(), c.value()], [{ text: '', attachments: [first, second] }, '', '']);
  c.type('!');
  c.key('Enter');
  assert.deepEqual(words(c), ['go', '', '!']);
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
  // Nor something that is put on.
  named.set({ attachments: [{ id: 'a', label: 'Bay.png' }] });
  assert.equal(named.text(), 'go');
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
  assert.deepEqual(words(c), ['go', 'on']);
  await unheard(() => asked[0]!.no('no line'));
  assert.equal(c.text(), 'go');
  await act(async () => (c.give(''), asked[1]!.ok(true)));
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
});

test('a message that fails as it stands in the field, a text like any other again, leaves that as it has been typed on', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c, false);
  c = chat({ onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ held: 'Ada is away.' });
  c.type(' on');
  await fails();
  assert.deepEqual([c.text(), c.value()], ['go on', 'go on']);
});

test('messages that fail are in the field again in the order they were written, over what was typed since, whichever fails first', async () => {
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2], [0, 2]])
    for (const away of [false, true]) {
      const ends: { ok(answer: unknown): void; no(why: unknown): void }[] = [];
      const name = newChat();
      const c = chat({ draftKey: name, onSend: (() => (c.give(''), new Promise((ok, no) => void ends.push({ ok, no })))) as never });
      c.focus();
      for (const text of ['one', 'two', 'three']) {
        c.type(text);
        c.key('Enter');
      }
      // (It begins with the letters of the first, and is not that.)
      c.type('ones more');
      if (away) c.set({ draftKey: newChat() });
      if (!order.includes(1)) await act(async () => ends[1]!.ok(true));
      for (const i of order) await unheard(() => ends[i]!.no('no line'));
      if (away) c.set({ draftKey: name });
      const all = order.includes(1) ? 'one\ntwo\nthree\nones more' : 'one\nthree\nones more';
      assert.deepEqual([c.text(), c.value()], [all, all], `${order}${away ? ', in its draft' : ''}`);
      tidy();
    }
});

test('a message that fails after one of attachments alone is in the field as it was written', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, fails, kept } = server(() => c, false);
  c = chat({ onSend, attachments: [{ id: 'a', label: 'Bay.png' }] });
  c.focus();
  c.key('Enter');
  c.set({ attachments: [] });
  c.type('go');
  c.key('Enter');
  c.give('');
  await kept();
  await fails();
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
  // One of attachments alone that fails changes no text, and none is told.
  tidy();
  c = chat({ onSend, attachments: [{ id: 'a', label: 'Bay.png' }] }, 'own');
  c.focus();
  c.key('Enter');
  pass(6000);
  const told = c.heard.changes.length;
  await fails();
  assert.deepEqual([c.text(), c.heard.changes.length], ['', told]);
});

test('an empty value that never came for one message is not waited for once the next is sent: the application’s own takes the text out', () => {
  // (It draws what came last, and "on" came before it could draw an empty one.)
  const c = chat({}, 400);
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type('on');
  pass(SENT_MS + 1000);
  c.key('Enter');
  pass(SENT_MS + 1000);
  c.type('next');
  pass(400);
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  c.give('');
  pass(400);
  assert.deepEqual([c.text(), c.value()], ['', '']);
});

test('an application with one text for all its chats empties it for a message whose field has closed: what is typed in another chat stays', async () => {
  let c: ReturnType<typeof chat>;
  for (const first of ['the older', 'the newer']) {
    const ends: ((answer: unknown) => void)[] = [];
    const onSend = (() => new Promise((ok) => void ends.push(ok))) as never;
    for (const text of ['go', 'on']) {
      c = chat({ draftKey: newChat(), onSend });
      c.focus();
      c.type(text);
      c.key('Enter');
      c.unmount();
    }
    c = chat({ draftKey: newChat(), onSend });
    c.focus();
    c.type('next');
    for (const end of first === 'the older' ? ends : ends.reverse()) {
      await act(async () => (c.give(''), end(true)));
      assert.deepEqual([c.text(), c.value()], ['next', 'next'], `${first} is answered first`);
      pass(6000);
    }
    tidy();
  }
  const { onSend, answers } = server(() => c, false);
  for (const text of ['go', 'on']) {
    c = chat({ draftKey: newChat(), onSend });
    c.focus();
    c.type(text);
    c.key('Enter');
    c.unmount();
  }
  c = chat({ draftKey: newChat(), value: 'next', onSend });
  c.focus();
  for (let i = 0; i < 2; i += 1) await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  // After that its empty value is its own word, as it is long after an answer.
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
  c.type('go');
  c.key('Enter');
  c.unmount();
  await answers();
  pass(6000);
  c = chat({ draftKey: newChat(), value: 'next', onSend });
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
  // A text of its own is no empty value: it takes the field.
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ draftKey: newChat(), value: 'next', onSend });
  c.set({ value: 'a text of its own' });
  assert.equal(c.text(), 'a text of its own');
  // One that comes with another chat is that chat's text.
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ draftKey: newChat(), value: 'a text', onSend });
  c.set({ draftKey: newChat(), value: '' });
  c.focus();
  c.type('next');
  await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('a chat that one field sent from and another shows, or that comes back into its own, is the same: its value is emptied for each message once', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  for (const by of ['another field', 'the same one']) {
    const name = newChat();
    const first = chat({ draftKey: name, onSend });
    c = first;
    c.focus();
    for (const text of ['go', 'on']) {
      c.type(text);
      c.key('Enter');
    }
    first.set({ draftKey: newChat() });
    if (by === 'another field') c = chat({ draftKey: name, onSend });
    else first.set({ draftKey: name });
    c.focus();
    c.type('next');
    pass(OPENED);
    for (let i = 0; i < 2; i += 1) {
      await answers();
      assert.deepEqual([c.text(), c.value()], ['next', 'next'], `${by}, ${i}`);
    }
    c.give('');
    assert.deepEqual([c.text(), c.value()], ['', ''], by);
    tidy();
  }
});

test('a chat whose value was emptied while no field showed it owes nothing to the next one, once its message is over', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, kept } = server(() => c, false);
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ draftKey: name, onSend });
  c.focus();
  await kept();
  c.type('next');
  pass(6000);
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
});

test('an empty value that a field made anew takes for a message is given for that one alone', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ draftKey: name, onSend }, 'at once', { strict: true });
  c.focus();
  c.type('next');
  pass(OPENED);
  await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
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

test('an empty value is taken for the message that was answered: another that is still on its way is emptied for later, in whatever chat', async () => {
  const ends: ((answer: unknown) => void)[] = [];
  // An application with one text for all its chats, that empties it as a message is answered, a moment late.
  const c = chat({ draftKey: newChat(), onSend: (() => new Promise((ok) => void ends.push(ok))) as never }, 'late');
  c.focus();
  for (const text of ['go', 'on']) {
    c.type(text);
    c.tick();
    c.key('Enter');
  }
  const answers = async (i: number): Promise<void> => {
    c.give('');
    await act(async () => ends[i]!(true));
    c.tick();
  };
  await answers(1);
  c.set({ draftKey: newChat() });
  pass(6000);
  c.type('next');
  c.tick();
  await answers(0);
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('of two messages neither of which had been answered, the older one was emptied for first: the other’s empty value may still be to come', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c);
  c = chat({ onSend }, 'late');
  c.focus();
  c.type('go');
  c.tick();
  c.key('Enter');
  c.type('on');
  c.key('Enter');
  // (The empty value of the first has come, and what was told of "on". That of the second has not.)
  c.tick(3);
  await answers();
  pass(6000);
  c.type('next');
  c.tick();
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('of two messages on their way the first empty value is for the older: the one for the other may be long in coming', async () => {
  const ends: ((answer: unknown) => void)[] = [];
  const c = chat({ onSend: (() => new Promise((ok) => void ends.push(ok))) as never });
  c.focus();
  for (const text of ['go', 'on']) {
    c.type(text);
    c.key('Enter');
  }
  c.type('next');
  // (It empties its value first, and answers a moment later.)
  for (const end of ends) {
    c.give('');
    await act(async () => end(true));
    assert.deepEqual([c.text(), c.value()], ['next', 'next']);
    pass(10_000);
  }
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
  // Where the value was never emptied for the message, nothing is waited for once that is over.
  c.key('Enter');
  c.set({ value: 'and again' });
  await act(async () => ok(true));
  pass(6000);
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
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
  pass(5000);
  c.key('Enter');
  assert.equal(c.heard.sent.length, 2);
  await act(async () => ok(true));
  c.type('last');
  pass(6000);
  c.set({ value: '' });
  assert.equal(c.text(), '', 'what is emptied long after that is the application’s own word');
});

test('a value that is emptied only when the message has long stood in the field takes that out, and not what was typed after it', () => {
  for (const [more, both, rest] of [
    [' on', 'go on', 'on'],
    ['', 'go', ''],
  ] as const) {
    const c = chat({ onSend: (() => true) as never });
    c.focus();
    c.type('go');
    c.key('Enter');
    pass(2 * SENT_MS);
    // Nothing has come of it for so long that it is a text like any other.
    c.type(more);
    assert.equal(c.text(), both);
    c.set({ value: '' });
    assert.deepEqual([c.text(), c.value()], [rest, rest]);
    // And typed at once it was the next message from its first letter on.
    c.type('go');
    c.key('Enter');
    c.type(' on');
    pass(2 * SENT_MS);
    c.set({ value: '' });
    assert.deepEqual([c.text(), c.value()], ['on', 'on']);
    tidy();
  }
  // The caret stays among the words that do.
  const among = chat({ onSend: (() => true) as never });
  among.focus();
  among.type('go');
  among.key('Enter');
  pass(2 * SENT_MS);
  among.type(' there now');
  act(() => among.field().setSelectionRange(8, 12));
  among.set({ value: '' });
  assert.deepEqual([among.text(), caret(among)], ['there now', [5, 9]]);
  tidy();
  // Taken out by hand and typed again, it is no part of what is typed.
  for (const way of ['at once', 'late'] as const) {
    const again = chat({ onSend: (() => true) as never }, way);
    again.focus();
    again.type('go');
    again.tick();
    again.key('Enter');
    pass(2 * SENT_MS);
    again.clear();
    again.type('go on');
    again.tick(1);
    assert.equal(again.text(), 'go on', way);
    again.tick();
    again.set({ value: '' });
    again.tick();
    assert.deepEqual([again.text(), again.value()], ['go on', 'go on'], way);
    tidy();
  }
  // Letters the hand has taken from its end meanwhile leave with it.
  const c = chat({ onSend: (() => true) as never });
  c.focus();
  c.type('go');
  c.key('Enter');
  pass(2 * SENT_MS);
  c.key('Backspace');
  assert.equal(c.text(), 'g');
  c.set({ value: '' });
  assert.equal(c.text(), '');
});

test('no word is sent twice, by an application that empties its value only once it has answered, nor by one that draws no oftener than every 0.4 s, or once a second', async () => {
  for (const way of ['at once', 400, 1000] as const)
    for (const empties of ['as it sends', 'as it is answered'])
      for (const before of [0, 1200]) {
        const why = `${way}, emptied ${empties}, answered ${before ? 'before' : 'after'} the second is sent`;
        const name = newChat();
        let c: ReturnType<typeof chat>;
        const { onSend, answers } = server(() => c, empties === 'as it sends');
        c = chat({ onSend, draftKey: name }, way);
        c.focus();
        c.type('go');
        pass(130);
        c.key('Enter');
        pass(130);
        c.type(' on');
        if (before) await answers();
        pass(before);
        c.key('Enter');
        pass(130);
        assert.deepEqual(words(c).map((text) => text.trim()), ['go', 'on'], why);
        c.type('and');
        if (!before) await answers();
        await answers();
        for (let i = 0; i < 8; i += 1) pass(1000);
        // (An application that empties its value over what it was told in the same moment holds nothing till the next letter.)
        assert.deepEqual([c.text(), dom.sessionStorage.getItem(name)], ['and', 'and'], why);
        c.type('!');
        pass(1000);
        assert.equal(c.value(), 'and!', why);
        tidy();
      }
});

test('an application that empties its value over what it was told a moment ago is told that again', async () => {
  // (It draws only what came last in 0.4 s: the letters typed after the message, then the empty value for that.)
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ onSend }, 400);
  c.focus();
  c.type('go');
  pass(500);
  c.key('Enter');
  c.type('and');
  await answers();
  pass(500);
  assert.equal(c.text(), 'and');
  pass(500);
  assert.equal(c.value(), 'and');
});

test('a word that takes an input method longer than a message is waited for is the next message’s all the same', async () => {
  const c = chat({ onSend: (() => Promise.resolve(true)) as never });
  c.focus();
  c.type('go');
  await act(async () => void c.key('Enter'));
  c.compose(['か', 'かな']);
  pass(6000);
  assert.equal(c.text(), 'goかな', 'the word is let be');
  c.finish();
  assert.deepEqual([c.text(), c.value()], ['かな', 'かな']);
});

test('a word that a press on Send ends is sent as the application gives it back, and once', () => {
  const sent: string[] = [];
  function Page(): ReactElement {
    const [value, setValue] = useState('');
    const onSend = (({ text }: { text: string }) => sent.push(text) > 0) as never;
    return h(Composer, { value, onChange: (text) => setValue(text.toUpperCase()), onSend });
  }
  const t = mountTree(h(Page));
  const field = (): HTMLTextAreaElement => t.q<HTMLTextAreaElement>('.pu-composer__input');
  const send = (): HTMLElement => t.q('.pu-composer__send');
  act(() => field().focus());
  handIn(field).compose(['g', 'go']);
  assert.equal(field().value, 'go', 'the word is the method’s till it is ended');
  pressOn(send(), { x: 200 });
  assert.deepEqual([sent, field().value, send().getAttribute('aria-disabled')], [['GO'], 'GO', 'true']);
});

test('the same of a word in the middle of a message that stands there yet: the application hears of it alone only as it ends', () => {
  const sent: string[] = [];
  function Page(): ReactElement {
    const [value, setValue] = useState('');
    // (It empties its value once its server has answered, and it has not.)
    return h(Composer, { value, onChange: (text) => setValue(text.toUpperCase()), onSend: (({ text }: { text: string }) => sent.push(text) > 0) as never });
  }
  const t = mountTree(h(Page));
  const field = (): HTMLTextAreaElement => t.q<HTMLTextAreaElement>('.pu-composer__input');
  const hand = handIn(field);
  act(() => field().focus());
  hand.type('one');
  hand.key('Enter');
  act(() => field().setSelectionRange(1, 1));
  hand.compose(['g', 'go']);
  pressOn(t.q('.pu-composer__send'), { x: 200 });
  assert.deepEqual([sent, field().value], [['ONE', 'GO'], 'GO']);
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
  assert.deepEqual([c.text(), c.value()], ['goか', 'か'], 'the application hears of the next message alone');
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
  assert.deepEqual([c.text(), c.value()], ['か\nな', 'か\nな'], 'a line of its own, as it has when a letter was typed after it');
  c.clear();
  c.type('go');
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
      pass(OPENED);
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
  for (const way of ['at once', 'late', 'own', 400, 1000] as const)
    for (const empties of ['as it sends', 'as it is answered', 'as it is answered, in any chat'])
      for (let seed = 1; seed <= 40; seed += 1) {
        const next = numbers(seed);
        const why = `${way}, emptied ${empties}, seed ${seed}`;
        const asked: { text: string; name: string | undefined; ok(answer: unknown): void; no(error: unknown): void }[] = [];
        const typed: string[] = [];
        const taken: string[] = [];
        const failed: string[] = [];
        const names = [newChat(), newChat()];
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
            name = names[name === names[0] ? 1 : 0];
            c.set({ draftKey: name });
          }
        }
        while (asked.length) await answer(next(2) === 0);
        for (let i = 0; i < 6; i += 1) (c.tick(), pass(1000));
        act(() => c.field().blur());
        const kept = [c.text(), ...names.map((key) => dom.sessionStorage.getItem(key) ?? '')].join(' ');
        for (const word of typed) {
          const gone = taken.filter((text) => text.includes(word)).length;
          assert.ok(gone || kept.includes(word), `${why}: “${word}” is lost: “${kept}”, taken “${taken.join('”, “')}”`);
          assert.ok(!gone || !kept.includes(word), `${why}: “${word}” was taken: “${kept}”`);
          assert.ok(gone < 2, `${why}: “${word}” was taken twice: “${taken.join('”, “')}”`);
        }
        if (way === 'at once' || way === 'late') assert.equal(c.value(), c.text(), `${why}: and the application holds what is seen`);
        tidy();
      }
});

test('whichever chat is opened, and however the application empties its value for that, no word typed is lost, nor in two of them', async () => {
  for (const way of ['at once', 'late', 'never', 'own', 400] as const)
    for (const empties of EMPTIES)
      for (let seed = 1; seed <= 32; seed += 1) {
        const next = numbers(seed);
        const why = `${way}, its value emptied ${empties}, seed ${seed}`;
        // Three that have names, and the new one, which gets one with a message now and then.
        const names: (string | undefined)[] = [undefined, newChat(), newChat(), newChat()];
        const asked: { text: string; ok(answer: unknown): void; no(error: unknown): void }[] = [];
        let typed: string[] = [];
        let count = 0;
        const taken: string[] = [];
        let name: string | undefined;
        const onSend = ({ text }: { text: string }): unknown => {
          c.give('');
          if (name === undefined && next(2)) names.push((name = newChat()));
          const answer = new Promise((ok, no) => void asked.push({ text, ok, no }));
          c.set({ draftKey: name });
          return answer;
        };
        const c = chat({ onSend: onSend as never }, way, { empties: empties === 'in an effect' });
        const answer = async (well: boolean): Promise<void> => {
          const one = asked.shift();
          if (well && one) taken.push(one.text);
          if (well) await act(async () => one?.ok(true));
          else await unheard(() => one?.no('no line'));
        };
        c.focus();
        for (let step = 0; step < 24; step += 1) {
          const what = next(11);
          if (what < 3) {
            typed.push(`w${(count += 1)}.`);
            c.type(` ${typed.at(-1)}`);
          } else if (what === 3) c.key('Enter');
          else if (what === 4) await answer(next(2) === 0);
          else if (what === 5) pass(next(700));
          else if (what === 6) c.tick(next(4));
          else if (what === 7) {
            // Cut by the hand: what of it is in no message is gone.
            const shown = c.text();
            typed = typed.filter((word) => !shown.includes(word) || [...taken, ...asked.map((one) => one.text)].some((text) => text.includes(word)));
            c.clear();
          } else {
            // (An application that is late is so with this as well.)
            const to = names[next(names.length)];
            if (to === name) continue;
            c.set({ draftKey: (name = to), ...(empties === 'with the name' ? { value: '' } : {}) });
            if (empties === 'after it') c.tick(next(3));
            pass(empties === 'after it' && next(2) ? 200 : 20);
            if (empties === 'after it') c.set({ value: '' });
          }
        }
        while (asked.length) await answer(next(2) === 0);
        for (let i = 0; i < 6; i += 1) (c.tick(), pass(1000));
        // (The new chat last: from there its words would go along to one that was never opened.)
        const found = [...names.slice(1), undefined].map((key) => {
          opens(c, key, 'never');
          return c.text();
        });
        for (const word of typed) {
          const there = [...taken, ...found].filter((text) => text.includes(word)).length;
          assert.equal(there, 1, `${why}: “${word}” is in ${there} places: the chats have “${found.join('”, “')}”, taken were “${taken.join('”, “')}”`);
        }
        tidy();
      }
});

// ------------------------------------------------------------- a chat that is left, and opened again, before the answer

test('a message that fails while another chat is open is in its own again, though the application holds a text for each', async () => {
  for (const anew of [false, true]) {
    const name = newChat();
    let c: ReturnType<typeof chat>;
    const { onSend, fails } = server(() => c);
    c = chat({ draftKey: name, onSend });
    c.focus();
    c.type('go');
    c.key('Enter');
    c.type('next');
    if (anew) c.unmount();
    else c.set({ draftKey: newChat(), value: 'for Ben' });
    await fails();
    if (anew) c = chat({ draftKey: name, value: 'next', onSend });
    else c.set({ draftKey: name, value: 'next' });
    assert.deepEqual([c.text(), c.value()], ['go\nnext', 'go\nnext'], anew ? 'in a field made anew' : 'in the same field');
    tidy();
  }
});

test('a message that fails once another field shows its chat is in that one, over what is typed there, and stays', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  const name = newChat();
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('next');
  await fails();
  assert.deepEqual([c.text(), c.value()], ['go\nnext', 'go\nnext']);
  c.type('!');
  pass(400);
  assert.equal(dom.sessionStorage.getItem(name), 'go\nnext!');
  // The field that sent it goes only when the other is there.
  const first = c;
  const at = c.text();
  first.key('Enter');
  c = chat({ draftKey: name, onSend });
  first.unmount();
  await fails();
  assert.deepEqual([c.text(), c.value()], [at, at]);
});

test('a chat opened again while its message is on its way does not send that again, nor lose what is typed after it', async () => {
  for (const anew of [false, true])
    for (const cleared of [false, true]) {
      const why = `${anew ? 'made anew' : 'the same field'}${cleared ? ', emptied by hand' : ''}`;
      const name = newChat();
      let c: ReturnType<typeof chat>;
      const { onSend, answers } = server(() => c, false);
      c = chat({ draftKey: name, onSend });
      c.focus();
      c.type('go');
      c.key('Enter');
      if (anew) {
        c.unmount();
        c = chat({ draftKey: name, value: 'go', onSend });
      } else {
        c.set({ draftKey: newChat(), value: '' });
        c.set({ draftKey: name, value: 'go' });
      }
      const had = c.heard.sent.length;
      c.focus();
      c.key('Enter');
      assert.deepEqual([c.heard.sent.length - had, c.text(), c.button().getAttribute('aria-disabled'), dom.sessionStorage.getItem(name)], [0, 'go', 'true', null], why);
      if (cleared) c.clear();
      c.type(' on');
      await answers();
      assert.deepEqual([c.text().trim(), c.value().trim()], ['on', 'on'], why);
      tidy();
    }
});

test('a message that is not in the field as its chat comes back has left it: what is typed there is no part of it', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c, false);
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type(' on');
  c.set({ draftKey: newChat() });
  c.set({ draftKey: name });
  assert.equal(c.text(), 'on');
  act(() => c.field().setSelectionRange(0, 0));
  c.type('go');
  pass(400);
  assert.equal(dom.sessionStorage.getItem(name), 'goon');
  await fails();
  assert.deepEqual([c.text(), c.value()], ['go\ngoon', 'go\ngoon']);
});

test('a chat that got its name with a message still knows it in a field made anew: emptied for it, that keeps what is typed', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ draftKey: name });
  c.unmount();
  c = chat({ draftKey: name, value: 'go', onSend });
  assert.equal(c.button().getAttribute('aria-disabled'), 'true', 'and does not send it again');
  c.unmount();
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('next');
  await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('a message that stands in a field made anew can be sent there once its time is over, which began with its answer', async () => {
  for (const early of [true, false])
    for (const strict of [false, true]) {
      const why = `answered ${early ? 'before' : 'after'}${strict ? ', under React’s strict mode' : ''}`;
      const name = newChat();
      let c: ReturnType<typeof chat>;
      const { onSend, kept } = server(() => c, false);
      c = chat({ draftKey: name, onSend }, 'at once', { strict });
      c.focus();
      c.type('go');
      c.key('Enter');
      if (early) await kept();
      if (early) pass(3000);
      c.unmount();
      c = chat({ draftKey: name, value: 'go', onSend: (() => true) as never }, 'at once', { strict });
      if (!early) await kept();
      if (!early) pass(3000);
      const off = (): string | null => c.button().getAttribute('aria-disabled');
      assert.equal(off(), 'true', why);
      pass(1900);
      assert.equal(off(), 'true', why);
      pass(200);
      assert.equal(off(), null, why);
      // The same in a field that was there already, with another chat in it.
      c.focus();
      c.key('Enter');
      const other = chat({ draftKey: newChat(), onSend: (() => true) as never }, 'at once', { strict });
      c.unmount();
      c = other;
      c.set({ draftKey: name, value: 'go' });
      assert.equal(off(), 'true', why);
      pass(10_100);
      assert.equal(off(), null, why);
      // Opened once that is over, it can be at once.
      c.unmount();
      c = chat({ draftKey: name, value: 'go', onSend }, 'at once', { strict });
      c.focus();
      c.key('Enter');
      await kept();
      c.unmount();
      pass(5100);
      c = chat({ draftKey: name, value: 'go', onSend }, 'at once', { strict });
      assert.equal(off(), null, why);
      tidy();
    }
});

test('a field made anew knows every message of its chat that is on its way: emptied for an older one, it keeps what is typed', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ draftKey: name, onSend });
  c.focus();
  for (const text of ['go', 'on']) {
    c.type(text);
    c.key('Enter');
  }
  c.unmount();
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('next');
  for (let i = 0; i < 2; i += 1) {
    await answers();
    assert.deepEqual([c.text(), c.value()], ['next', 'next'], `${i}`);
  }
});

test('a message that was not taken is in a field made anew to stay, though its application’s empty value comes only there', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  c = chat({ draftKey: name, onSend }, 'late');
  c.focus();
  c.type('go');
  c.tick();
  c.key('Enter');
  await fails();
  c.unmount();
  c = chat({ draftKey: name, value: 'go', onSend }, 'late');
  c.give('');
  c.tick();
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['go', 'go']);
});

test('a field made anew shows what was typed after a message, and not the message that its application still gives', () => {
  const name = newChat();
  const onSend = (() => true) as never;
  let c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type('on');
  c.unmount();
  c = chat({ draftKey: name, value: 'go', onSend });
  assert.deepEqual([c.text(), c.value()], ['on', 'on']);
  c.focus();
  c.type('ly this');
  c.key('Enter');
  assert.deepEqual(words(c), ['only this']);
});

test('an empty value that comes with another chat is no answer to a message: the one that is emptied for it takes nothing typed there', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ draftKey: newChat(), onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ draftKey: newChat(), value: '' });
  c.type('next');
  await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('a chat that closes in the middle of a word keeps in its draft a message that fails after that', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  const name = newChat();
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.compose(['か']);
  c.unmount();
  await fails();
  assert.equal(dom.sessionStorage.getItem(name), 'go\nか');
});

// ---------------------------------------------------------------------------------- a message that is not taken, or late

test('a message that fails while an input method is at a word goes over what the application gave at that word, and is not lost by it', async () => {
  let no: (error: unknown) => void = () => {};
  const c = chat({ onSend: (() => new Promise((_, fails) => (no = fails))) as never }, 'never');
  c.focus();
  c.type('go');
  c.key('Enter');
  assert.equal(c.text(), '');
  c.compose(['か']);
  c.set({ value: 'from outside' });
  await unheard(() => no('no line'));
  assert.equal(c.text(), 'か');
  c.finish();
  assert.equal(c.text(), 'go\nfrom outside');
});

test('an application that empties its value and then says that it did not take the message has the text again, once', () => {
  for (const way of ['at once', 'late'] as const) {
    const name = newChat();
    const c = chat({ onSend: (() => (c.give(''), false)) as never, draftKey: name }, way);
    c.focus();
    c.type('go there');
    c.tick();
    c.key('Enter');
    pass(400);
    c.tick();
    c.tick();
    assert.deepEqual([c.text(), c.value(), dom.sessionStorage.getItem(name)], ['go there', 'go there', 'go there'], way);
    // What it was told since has come back: an empty value is its own word again.
    c.type('!');
    c.tick();
    c.set({ value: '' });
    assert.equal(c.text(), '', way);
    tidy();
  }
});

test('a message that has been taken is not sent again while an application that is late still shows it', async () => {
  const name = newChat();
  const c = chat({ onSend: (() => (c.give(''), Promise.resolve(true))) as never, draftKey: name }, 'late');
  c.focus();
  c.type('go');
  c.tick();
  await act(async () => void c.key('Enter'));
  pass(4000);
  c.key('Enter');
  assert.deepEqual([c.heard.sent.length, c.button().getAttribute('aria-disabled'), dom.sessionStorage.getItem(name)], [1, 'true', null]);
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['', '']);
});

test('a message that fails is in the field again, whatever word the next one begins with, and the caret stays among its words', async () => {
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  c = chat({ onSend });
  c.focus();
  c.type('yes');
  c.key('Enter');
  c.type('yesterday end');
  act(() => c.field().setSelectionRange(10, 10));
  await fails();
  assert.equal(c.text(), 'yes\nyesterday end');
  c.type('the ');
  assert.equal(c.text(), 'yes\nyesterday the end');
  // Where the application has put it back itself, it is there once.
  for (const back of ['go and then', 'go']) {
    c.clear();
    c.type('go');
    c.key('Enter');
    c.set({ value: back });
    await fails();
    assert.equal(c.text(), back);
  }
});

test('an empty text that the application was told long after a message is an echo for five seconds of its own', async () => {
  const c = chat({ onSend: (() => (c.give(''), Promise.resolve(true))) as never }, 'late');
  c.focus();
  c.type('go');
  c.tick();
  await act(async () => void c.key('Enter'));
  pass(2000);
  c.type('x');
  c.clear();
  c.type('new');
  // The message's own comes, and what was told after it; then, three and a half seconds after it was told, the empty one.
  c.tick(2);
  pass(3500);
  c.tick(1);
  assert.equal(c.text(), 'new');
  c.tick();
  assert.deepEqual([c.text(), c.value()], ['new', 'new']);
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
    shows('', `${way}: a new chat has no name yet, and nothing at first`);
    c.set({ draftKey: 'a' });
    shows('kept', `${way}: which has it still`);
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
  // Once that is over, an empty value is the application's own word there.
  pass(SENT_MS + 1000);
  kept.give('');
  assert.deepEqual([kept.text(), kept.value()], ['', '']);
});

test('an application that holds no value hears of the text of each chat that comes into the field, though it be the same words', () => {
  dom.sessionStorage.setItem('b', 'go');
  const c = chat({ draftKey: 'a' }, 'own');
  c.focus();
  c.paste('go');
  c.set({ draftKey: 'b' });
  assert.deepEqual([c.text(), c.heard.changes], ['go', ['go', 'go']]);
});

test('a chat that gets its name with its first message is the same one: the message is gone from it, and what is typed after it stays', () => {
  for (const way of WAYS)
    for (const later of ['at once', 'before the value', 'after it'] as const) {
      const why = `${way}, the name ${later}`;
      const name = newChat();
      const c = chat(later === 'at once' ? { onSend: () => void c.set({ draftKey: name }) } : {}, way);
      c.focus();
      c.type('go');
      c.tick();
      c.key('Enter');
      if (later === 'after it') c.tick();
      c.type('and');
      if (later !== 'at once') c.set({ draftKey: name });
      for (let i = 0; i < 3; i += 1) c.tick();
      assert.equal(c.text(), 'and', why);
      if (way === 'at once' || way === 'late') assert.equal(c.value(), 'and', why);
      pass(400);
      assert.equal(dom.sessionStorage.getItem(name), 'and', `${why}: kept under its name, with no other letter typed`);
      c.key('Enter');
      for (let i = 0; i < 3; i += 1) c.tick();
      assert.deepEqual([words(c), c.text(), dom.sessionStorage.getItem(name)], [['go', 'and'], '', null], why);
      tidy();
    }
});

/** An application with one text for all its chats may empty that as it opens another: with its name, in an effect, or a
 *  little later. */
const EMPTIES = ['never', 'with the name', 'in an effect', 'after it'] as const;
type Empties = (typeof EMPTIES)[number];
const opens = (c: ReturnType<typeof chat>, name: string | undefined, empties: Empties): void => {
  c.set({ draftKey: name, ...(empties === 'with the name' ? { value: '' } : {}) });
  pass(empties === 'after it' ? 200 : 20);
  if (empties === 'after it') c.set({ value: '' });
  for (let i = 0; i < 3; i += 1) c.tick();
};
/** Under every application, and each manner of those: what the field shows, and what the application holds then. */
const inEach = (props: Parameters<typeof chat>[0], run: (c: ReturnType<typeof chat>, open: (name: string | undefined) => void, shows: (text: string, why: string) => void, empties: boolean) => void): void => {
  for (const way of WAYS)
    for (const empties of EMPTIES) {
      const c = chat(props, way, { empties: empties === 'in an effect' });
      c.focus();
      run(
        c,
        (name) => opens(c, name, empties),
        (text, why) => {
          const all = `${way}, its value emptied ${empties}: ${why}`;
          assert.equal(c.text(), text, all);
          if (way === 'at once' || way === 'late') assert.equal(c.value(), text, `${all}, and the application knows`);
        },
        empties !== 'never' && (way === 'at once' || way === 'late'),
      );
      tidy();
    }
};

test('a chat without a name is one like the others: its words are there as it is opened again, and take nothing from theirs', () => {
  inEach({ draftKey: 'a' }, (c, open, shows) => {
    dom.sessionStorage.setItem('b', 'for Ben');
    c.type('for Ada');
    open(undefined);
    shows('', 'a new chat');
    c.type('hi');
    open('a');
    shows('for Ada', 'back in the first');
    open(undefined);
    shows('hi', 'back in the new one');
    c.type(' all');
    open('b');
    shows('for Ben', 'a third');
    open('a');
    open(undefined);
    shows('hi all', 'by way of two others');
    pass(400);
    assert.deepEqual([dom.sessionStorage.getItem('a'), dom.sessionStorage.getItem('b')], ['for Ada', 'for Ben']);
  });
});

test('the words of a new chat go with it under a name that has none, and are there once; under one that has some, or whose text is given as empty, each keeps its own', () => {
  inEach({}, (c, open, shows, given) => {
    dom.sessionStorage.setItem('old', 'kept');
    const [there, here] = given ? ['typed', ''] : ['', 'typed'];
    c.type('typed');
    c.tick();
    open('b');
    shows(here, given ? 'an old one was opened' : 'it has its name');
    pass(400);
    assert.equal(dom.sessionStorage.getItem('b'), here || null, 'kept under it, with no other letter typed');
    open(undefined);
    shows(there, 'in the new one');
    c.type(' more');
    open('old');
    shows('kept', 'a chat with a draft');
    open(undefined);
    shows(`${there} more`, 'and the new one again');
    open('old');
    open('b');
    shows(here, 'the first');
  });
});

test('a message of a new chat that is not taken while another is open waits in the new one, before what was typed after it', async () => {
  for (const empties of EMPTIES) {
    dom.sessionStorage.setItem('a', 'for Ada');
    let c: ReturnType<typeof chat>;
    const { onSend, fails } = server(() => c);
    c = chat({ onSend }, 'at once', { empties: empties === 'in an effect' });
    c.focus();
    c.type('go');
    c.key('Enter');
    c.type('on');
    opens(c, 'a', empties);
    await fails();
    assert.deepEqual([c.text(), dom.sessionStorage.getItem('a')], ['for Ada', 'for Ada'], empties);
    opens(c, undefined, empties);
    assert.deepEqual([c.text(), c.value()], ['go\non', 'go\non'], empties);
    c.key('Enter');
    assert.deepEqual(words(c), ['go', 'go\non'], 'and can be sent');
    tidy();
  }
});

test('a first message that fails once its chat has a name is in the field again, or in that chat’s draft', async () => {
  for (const way of ['at once', 'own'] as Way[])
    for (const away of [false, true]) {
      let fail: (why: unknown) => void = () => {};
      const name = newChat();
      const c = chat({ onSend: (() => (void c.set({ draftKey: name }), new Promise((_, no) => (fail = no)))) as never }, way);
      c.focus();
      c.type('go');
      c.key('Enter');
      assert.equal(c.text(), '', way);
      if (away) c.set({ draftKey: newChat() });
      await unheard(() => fail('no line'));
      assert.equal(c.text(), away ? '' : 'go', way);
      c.set({ draftKey: name });
      assert.equal(c.text(), 'go', way);
      tidy();
    }
});

test('all the messages of a chat that had no name yet are its own once it has one: they fail into its draft, though another is open', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  c = chat({ onSend });
  c.focus();
  for (const text of ['go', 'on']) {
    c.type(text);
    c.key('Enter');
  }
  c.set({ draftKey: name });
  c.set({ draftKey: newChat() });
  await fails();
  await fails();
  assert.deepEqual([c.text(), dom.sessionStorage.getItem(name)], ['', 'go\non']);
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

test('a chat that closes while messages are on their way leaves no timer running, in a field made anew either', () => {
  // (Not by the runner's own mock of the two: it would put back the clock's as it was before this file's, and stop that.)
  const { setTimeout: begin, clearTimeout: end } = globalThis;
  const running = new Map<unknown, number>();
  Object.assign(globalThis, {
    setTimeout: (run: () => void, ms: number, ...more: unknown[]) => {
      const timer = begin(run, ms, ...(more as []));
      running.set(timer, ms);
      return timer;
    },
    clearTimeout: (timer: Parameters<typeof end>[0]) => {
      running.delete(timer);
      end(timer);
    },
  });
  // (Those that last some seconds: a message's.)
  const waits = (): number => [...running.values()].filter((ms) => ms > 2000).length;
  try {
    const name = newChat();
    let c: ReturnType<typeof chat>;
    const { onSend } = server(() => c, false);
    for (const send of [(() => true) as never, onSend]) {
      c = chat({ draftKey: name, onSend: send });
      c.focus();
      for (const text of ['go', 'on']) {
        c.type(text);
        c.key('Enter');
        assert.equal(waits(), send === onSend ? 0 : 1, 'one, for the last, once it has been answered');
      }
      c.unmount();
      assert.equal(waits(), 0);
      c = chat({ draftKey: name, value: 'on', onSend: send });
      assert.equal(waits(), send === onSend ? 0 : 1, 'one in the field made anew');
      c.unmount();
      assert.equal(waits(), 0);
    }
  } finally {
    Object.assign(globalThis, { setTimeout: begin, clearTimeout: end });
  }
});

test('the clock of this file goes on after that', () => {
  let ran = false;
  setTimeout(() => (ran = true), 50);
  pass(100);
  assert.ok(ran);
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

test('a name that comes to a new chat with a text typed already: its own takes the text along, that of a chat with a draft shows this', () => {
  for (const way of WAYS)
    for (const kept of ['', 'kept']) {
      const name = newChat();
      if (kept) dom.sessionStorage.setItem(name, kept);
      const c = chat({}, way);
      c.focus();
      c.type('typed');
      c.set({ draftKey: name });
      c.tick();
      assert.equal(c.text(), kept || 'typed', way);
      pass(400);
      assert.equal(dom.sessionStorage.getItem(name), kept || 'typed', way);
      c.set({ draftKey: undefined });
      c.tick();
      assert.equal(c.text(), kept && 'typed', `${way}: the new chat has what it had, or is another one`);
      tidy();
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

test('words put in where a message that was sent stands yet are the next message, and it alone', () => {
  const doc = dom.document as unknown as { execCommand?: (name: string, ui: boolean, text: string) => boolean };
  const own = doc.execCommand;
  for (const types of [true, false]) {
    const c = chat({ onSend: (() => true) as never, waiting: [{ id: 'w', text: 'more' }], onWaiting: () => {} });
    if (types) doc.execCommand = (_name, _ui, text) => (c.paste(text), true);
    else delete doc.execCommand;
    try {
      c.focus();
      c.type('go');
      c.key('Enter');
      pressOn(dom.document.querySelector('.pu-composer__line button')!, { x: 200 });
      assert.deepEqual([c.text(), c.value()], ['more', 'more'], types ? 'as a browser types them' : 'put in');
      c.key('Enter');
      assert.deepEqual(words(c), ['go', 'more']);
    } finally {
      if (own) doc.execCommand = own;
      else delete doc.execCommand;
    }
    tidy();
  }
});

// ------------------------------------------------------------------------------------------ no word is erased by a name

test('a new chat has no name yet, and a draft of its own: what is typed in one chat is there again after another, whatever the value says', () => {
  for (const way of WAYS) {
    const name = newChat();
    const c = chat({ draftKey: name }, way);
    const shows = (text: string, why: string): void => {
      c.tick();
      assert.equal(c.text(), text, `${way}: ${why}`);
      if (way === 'at once' || way === 'late') assert.equal(c.value(), text, `${way}: ${why}: and the application knows`);
    };
    // (An application with one text empties it as it opens another chat.)
    const open = (draftKey: string | undefined): void => c.set({ draftKey, value: '' });
    c.focus();
    c.type('for Ada');
    c.tick();
    open(undefined);
    shows('', 'a new chat has nothing at first');
    c.type('hi');
    c.tick();
    open(name);
    shows('for Ada', 'the old one has its own');
    pass(400);
    assert.equal(dom.sessionStorage.getItem(name), 'for Ada', way);
    open(undefined);
    shows('hi', 'and so has the new one');
    tidy();
  }
});

test('an old chat without a draft is opened from a new one: what is typed there stays there', () => {
  for (const way of ['at once', 'late'] as const) {
    const c = chat({}, way);
    c.focus();
    c.type('hi');
    c.tick();
    c.set({ draftKey: newChat(), value: '' });
    c.tick();
    assert.deepEqual([c.text(), c.value()], ['', ''], way);
    c.set({ draftKey: newChat(), value: 'a text of its own' });
    c.tick();
    assert.equal(c.text(), 'a text of its own', way);
    c.set({ draftKey: undefined, value: '' });
    c.tick();
    assert.deepEqual([c.text(), c.value()], ['hi', 'hi'], way);
    tidy();
  }
});

test('an old chat that comes from a new one with a text of the application’s own shows that, and the new one keeps its words', () => {
  for (const sent of [false, true]) {
    const c = chat({});
    c.focus();
    if (sent) {
      c.type('go');
      c.key('Enter');
    }
    c.type('hi');
    c.set({ draftKey: newChat(), value: 'a text of its own' });
    assert.deepEqual([c.text(), c.value()], ['a text of its own', 'a text of its own']);
    c.set({ draftKey: undefined, value: '' });
    assert.deepEqual([c.text(), c.value()], ['hi', 'hi'], sent ? 'after a message' : 'with nothing sent');
    tidy();
  }
});

test('a new chat that gets its name takes along what was typed since its message, though the value is emptied with the name', () => {
  const name = newChat();
  const c = chat({});
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type('next');
  assert.deepEqual([words(c), c.text(), c.value()], [['go'], 'next', 'next']);
  c.set({ draftKey: name, value: '' });
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  pass(400);
  assert.equal(dom.sessionStorage.getItem(name), 'next');
  c.set({ draftKey: undefined, value: '' });
  assert.equal(c.text(), '', 'the next new chat is another one');
  c.type('hi');
  c.set({ draftKey: newChat(), value: '' });
  assert.equal(c.text(), '', 'which has sent nothing');
});

test('a new chat that has sent something gives its words to none that was here before', () => {
  const name = newChat();
  const c = chat({ draftKey: name });
  c.focus();
  c.set({ draftKey: undefined, value: '' });
  c.type('go');
  c.key('Enter');
  c.type('next');
  c.set({ draftKey: name, value: '' });
  assert.deepEqual([words(c), c.text(), c.value()], [['go'], '', '']);
  c.set({ draftKey: undefined, value: '' });
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
});

test('an empty value that comes with another name is before what was told until then: that is an echo yet', () => {
  const name = newChat();
  const c = chat({ draftKey: name }, 'never');
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ value: 'g' });
  c.set({ draftKey: newChat(), value: '' });
  c.set({ draftKey: name });
  c.set({ value: 'go' });
  assert.deepEqual([words(c), c.text()], [['go'], ''], 'what was sent does not come back');
  c.set({ value: '' });
  assert.equal(c.text(), '');
  tidy();
  const fresh = chat({}, 'never');
  fresh.focus();
  fresh.type('go');
  fresh.key('Enter');
  fresh.set({ value: 'g' });
  fresh.set({ draftKey: newChat(), value: '' });
  fresh.set({ value: 'go' });
  assert.deepEqual([words(fresh), fresh.text()], [['go'], ''], 'nor to a new chat that has got its name');
});

test('an empty value a moment after another chat has come is about that, however often, and what is typed there since stays; later, or for a field with none before, it is the application’s own', () => {
  const name = newChat();
  const c = chat({ draftKey: newChat() });
  const is = (text: string, why: string): void => assert.deepEqual([c.text(), c.value()], [text, text], why);
  c.focus();
  c.type('for Ada');
  dom.sessionStorage.setItem(name, 'for Ben');
  c.set({ draftKey: name });
  c.type('!');
  for (let i = 0; i < 2; i += 1) {
    pass(300);
    c.set({ value: '' });
    is('for Ben!', `a moment after it has come, ${i}`);
  }
  pass(OPENED);
  c.set({ value: '' });
  is('', 'and later');
  // Typed and taken out again within that moment: nothing is owed for that.
  c.set({ draftKey: newChat() });
  c.type('x');
  pass(20);
  c.key('Backspace');
  pass(OPENED);
  c.type('y');
  c.set({ value: '' });
  is('', 'nor for what the hand has emptied');
  tidy();
  const own = chat({ value: 'a text' });
  own.set({ value: '' });
  assert.deepEqual([own.text(), own.value()], ['', '']);
});

test('where each chat has a field made anew, a draft is there though the application empties its one text, or gives its own, only after that', () => {
  for (const [given, shows] of [['', 'for Ben\nand Ada'], ['and Ada', 'for Ben\nand Ada'], ['a text of its own', 'a text of its own']] as const) {
    const name = newChat();
    dom.sessionStorage.setItem(name, 'for Ben\nand Ada');
    const c = chat({ draftKey: name, value: 'for Cem' });
    const is = (text: string, why = ''): void => assert.deepEqual([c.text(), c.value(), dom.sessionStorage.getItem(name)], [text, text, text || null], `“${given}”${why}`);
    c.focus();
    c.set({ value: given });
    pass(400);
    is(shows);
    c.type(' more');
    c.set({ value: given });
    pass(400);
    is(`${shows} more`, ', and once more over what was typed');
    pass(OPENED);
    c.set({ value: '' });
    is('', ', and its own word after that');
    tidy();
  }
});

/** What may be done to an application that keeps the text of each chat itself and gives it in an effect once that is opened, or a
 *  moment after; at once, or after it has emptied its text for that. */
const inEachThatLoads = (run: (c: ReturnType<typeof chat>, open: (name: string | undefined) => void, is: (text: string, why: string) => void, ends: { ok(answer: unknown): void; no(why: unknown): void }[]) => void | Promise<void>) => async (): Promise<void> => {
  for (const loads of [0, 200])
    for (const empties of [false, true]) {
      const ends: { ok(answer: unknown): void; no(why: unknown): void }[] = [];
      const onSend = (): unknown => new Promise((ok, no) => void ends.push({ ok, no }));
      const c = chat({ draftKey: newChat(), onSend: onSend as never }, 'at once', { loads, empties });
      const how = `given ${loads ? `${loads} ms after` : 'in an effect'}${empties ? ', emptied before that' : ''}`;
      c.focus();
      await run(
        c,
        (name) => {
          c.set({ draftKey: name });
          pass(300);
        },
        (text, why) => assert.deepEqual([c.text(), c.value()], [text, text], `${how}: ${why}`),
        ends,
      );
      tidy();
    }
};

test(
  'an application that keeps the text of each chat, and gives it a moment after that is opened: a message on its way is the message, and leaves with its answer',
  inEachThatLoads(async (c, open, is, ends) => {
    const [ada, ben] = [newChat(), newChat()];
    open(ada);
    pass(OPENED);
    c.type('go');
    c.key('Enter');
    open(ben);
    is('', 'another chat');
    open(ada);
    is('go', 'as the application has it yet');
    c.key('Enter');
    assert.deepEqual(words(c), ['go'], 'and it is not sent again');
    c.empty(ada);
    await act(async () => ends.shift()!.ok(true));
    is('', 'gone with its answer');
    // The same, with something typed as it is opened again.
    c.type('and');
    c.key('Enter');
    open(ben);
    c.set({ draftKey: ada });
    c.type('next');
    pass(300);
    is('next', 'typed before the application gave it');
    c.empty(ada);
    await act(async () => ends.shift()!.ok(true));
    is('next', 'and after the answer');
  }),
);

test(
  'an application that keeps the text of each chat, and gives it a moment after that is opened, is told what it does not know of that: a message that failed meanwhile, and what is typed since',
  inEachThatLoads(async (c, open, is, ends) => {
    const [ada, ben, cem] = [newChat(), newChat(), newChat()];
    open(ada);
    c.type('go');
    c.key('Enter');
    c.empty(ada);
    c.type('next');
    open(ben);
    await unheard(() => ends.shift()!.no('no line'));
    open(ada);
    is('go\nnext', 'a message that failed while its chat was closed');
    pass(400);
    open(ben);
    c.set({ draftKey: ada });
    c.type('!');
    pass(300);
    is('go\nnext!', 'typed at the end of a draft that is there already');
    // A draft that only the application knows.
    c.keeps[cem] = 'from elsewhere';
    c.set({ draftKey: cem });
    c.type('\nhi');
    pass(300);
    is('from elsewhere\nhi', 'typed before it came');
    pass(OPENED);
    c.empty(cem);
    is('', 'the application’s own word, after that');
  }),
);

test('an old chat is opened from a new one, and what the application has for it comes a moment after: the words of the new one are there again in that', () => {
  // (Where the new one has sent a message, an empty text says nothing: by that message it may have got the name.)
  for (const [sent, kept, there, here] of [
    [false, '', 'there', 'hi'],
    [false, 'for Ada', 'for Ada\nthere', 'hi'],
    [true, '', 'hi there', ''],
    [true, 'for Ada', 'for Ada\nthere', 'hi'],
  ] as const) {
    const why = `${sent ? 'after a message' : 'with nothing sent'}, “${kept}”`;
    const c = chat({});
    c.focus();
    if (sent) {
      c.type('go');
      c.key('Enter');
      pass(6000);
    }
    c.type('hi');
    c.set({ draftKey: newChat() });
    assert.equal(c.text(), 'hi', why);
    c.type(' there');
    pass(200);
    c.set({ value: kept });
    assert.deepEqual([c.text(), c.value()], [there, there], `${why}: the old one`);
    c.set({ value: kept });
    assert.deepEqual([c.text(), c.value()], [there, there], `${why}: given twice`);
    c.set({ draftKey: undefined, value: '' });
    assert.deepEqual([c.text(), c.value()], [here, here], `${why}: the new one`);
    tidy();
  }
});

test('an application that changes what is typed has its word on it in a chat that has just come as in any', () => {
  const makes = {
    'to capitals': (told: string) => told.toUpperCase(),
    'to one line': (told: string) => told.replaceAll('\n', ' '),
    'a sign for two': (told: string) => told.replace(':)', '☺'),
    'a word for another': (told: string) => told.replace('teh', 'the'),
  };
  for (const [what, how] of Object.entries(makes))
    for (const way of ['at once', 'late'] as const)
      for (const kept of ['', 'kept'])
        for (const from of [newChat(), undefined])
          for (const empties of EMPTIES) {
            const why = `${what}, ${way}, ${kept ? 'with' : 'without'} a draft, from ${from ? 'an old chat' : 'a new one'}, emptied ${empties}`;
            const name = newChat();
            if (kept) dom.sessionStorage.setItem(name, how(kept));
            const c = chat({ draftKey: from }, way, { makes: how, empties: empties === 'in an effect' });
            c.focus();
            opens(c, name, empties);
            for (const letter of '\nteh :) end') {
              c.type(letter);
              c.tick();
            }
            const all = how(`${kept}\nteh :) end`);
            assert.deepEqual([c.text(), c.value()], [all, all], why);
            assert.ok(c.heard.changes.length < 24, `${why}: told ${c.heard.changes.length} times`);
            tidy();
          }
});

test('what an application puts to a text a moment after its chat has come takes the field with what was typed in it', () => {
  for (const [typed, put] of [['see', 'see @file'], ['see', '@file see'], ['see', 'see, @file'], ['see\nit', '“see\nit”']] as const) {
    const c = chat({ draftKey: newChat() });
    c.focus();
    c.set({ draftKey: newChat(), value: '' });
    c.type(typed);
    c.give(put);
    assert.deepEqual([c.text(), c.value()], [put, put]);
    tidy();
  }
  // (A word that only begins like it does not have it.)
  const c = chat({ draftKey: newChat() });
  c.focus();
  c.set({ draftKey: newChat(), value: '' });
  c.type('h');
  c.give('hello');
  assert.deepEqual([c.text(), c.value()], ['hello\nh', 'hello\nh']);
});

test('a draft that is sent, or that a text of the application’s own has replaced, a moment after its chat has come is not brought back by an empty value', () => {
  for (const sent of [true, false]) {
    const name = newChat();
    dom.sessionStorage.setItem(name, 'for Ada');
    const c = chat({ draftKey: newChat() });
    const is = (text: string, why: string): void => assert.deepEqual([c.text(), c.value()], [text, text], `${sent ? 'sent' : 'replaced'}: ${why}`);
    c.focus();
    c.set({ draftKey: name });
    is('for Ada', 'its draft');
    if (sent) {
      c.key('Enter');
      is('', 'gone');
      c.give('for Ada');
      is('for Ada', 'the application’s own');
      c.give('');
    }
    c.give('a text of its own');
    is('a text of its own', 'as it gives that');
    c.give('');
    is('', 'and takes it out');
    tidy();
  }
});

test('what comes a moment after a chat has come, while an input method is at a word there, waits for the word', () => {
  for (const [given, all] of [['', 'for Ben に'], ['for Ben', 'for Ben に'], ['its own', 'its own\nに']] as const) {
    const name = newChat();
    dom.sessionStorage.setItem(name, 'for Ben ');
    const c = chat({ draftKey: newChat() });
    c.focus();
    c.set({ draftKey: name });
    c.compose(['n', 'に']);
    const at = c.text();
    c.set({ value: given });
    assert.equal(c.text(), at, 'nothing under the word');
    c.finish();
    assert.deepEqual([c.text(), c.value()], [all, all], `“${given}”`);
    tidy();
  }
  // And another chat that is opened before the word is finished has nothing of it.
  const [ada, ben] = [newChat(), newChat()];
  const c = chat({ draftKey: newChat() });
  c.focus();
  c.set({ draftKey: ada });
  c.compose(['n', 'に']);
  c.set({ value: 'for Ada' });
  c.set({ draftKey: ben, value: '' });
  c.finish('');
  assert.equal(c.text(), '');
});

test('what was typed in a new chat is in no other whose message is on its way as that is opened', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, answers } = server(() => c, false);
  c = chat({ draftKey: name, onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.set({ draftKey: undefined, value: '' });
  c.type('hi');
  c.set({ draftKey: name, value: '' });
  assert.deepEqual([c.text(), c.value()], ['', '']);
  c.type('next');
  await answers();
  assert.deepEqual([c.text(), c.value()], ['next', 'next']);
  c.set({ draftKey: undefined, value: '' });
  assert.equal(c.text(), 'hi');
});

test('a message of a new chat that fails while an old one is open is in the new one’s draft', async () => {
  const name = newChat();
  dom.sessionStorage.setItem(name, 'for Ada');
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  c = chat({ onSend });
  c.focus();
  c.type('go');
  c.key('Enter');
  c.type('next');
  c.set({ draftKey: name, value: '' });
  await fails();
  assert.deepEqual([c.text(), c.value()], ['for Ada', 'for Ada']);
  c.set({ draftKey: undefined, value: '' });
  assert.deepEqual([c.text(), c.value()], ['go\nnext', 'go\nnext']);
});

test('until a message is answered an empty value is about that, whoever gives it and how often: what is typed since stays', async () => {
  for (const empties of [true, false]) {
    let c: ReturnType<typeof chat>;
    const { onSend, answers, fails } = server(() => c, empties);
    c = chat({ onSend });
    const is = (text: string, why: string): void => assert.deepEqual([c.text(), c.value()], [text, text], `${empties ? 'emptied as it is sent' : 'once it is answered'}: ${why}`);
    c.focus();
    c.type('go');
    c.key('Enter');
    c.give('');
    is('', 'the message is gone');
    c.type('next');
    for (let i = 0; i < 2; i += 1) {
      c.give('');
      is('next', `during the wait, ${i}`);
    }
    await answers();
    is('next', 'with its answer');
    pass(6000);
    c.give('');
    is('', 'long after it, the application’s own word');
    // One that has failed is a text again, and the application may take that out.
    c.type('go');
    c.key('Enter');
    c.give('');
    await fails();
    is('go', 'not taken');
    c.give('');
    is('', 'taken out');
    tidy();
  }
});

test('what may be emptied for a message is waited for no longer than is said, where the value has been empty since it was sent', () => {
  const clears = (c: ReturnType<typeof chat>, why: string): void => {
    pass(2 * SENT_MS);
    c.type('next');
    pass(400);
    assert.deepEqual([c.text(), c.value()], ['next', 'next'], why);
    c.give('');
    pass(400);
    assert.deepEqual([c.text(), c.value()], ['', ''], why);
    tidy();
  };
  // Refused, sent again as it stands, and taken.
  const answers: unknown[] = [false, undefined];
  const again = chat({ onSend: (() => answers.shift()) as never });
  again.focus();
  again.type('go');
  again.key('Enter');
  again.key('Enter');
  assert.deepEqual([words(again), again.text()], [['go', 'go'], '']);
  clears(again, 'refused and sent again');
  // Typed and sent before the application had drawn a letter of it.
  const quick = chat({}, 400);
  quick.focus();
  quick.type('go');
  quick.key('Enter');
  clears(quick, 'sent before it was drawn');
});

test('a message that fails while its chat is closed is there again between the lines it belongs to, though the application gives those without it', async () => {
  const name = newChat();
  let c: ReturnType<typeof chat>;
  const { onSend, fails } = server(() => c);
  c = chat({ draftKey: name, onSend });
  c.focus();
  for (const text of ['go', 'on']) {
    c.type(text);
    c.key('Enter');
  }
  c.type('next');
  await fails();
  assert.equal(c.value(), 'go\nnext');
  c.unmount();
  await fails();
  c = chat({ draftKey: name, value: 'go\nnext', onSend });
  assert.deepEqual([c.text(), c.value()], ['go\non\nnext', 'go\non\nnext']);
});

test('a field whose application holds no value leaves nothing behind that another one’s is emptied for', () => {
  let c = chat({}, 'own');
  c.focus();
  c.type('go');
  c.key('Enter');
  c.unmount();
  c = chat({ value: 'next' });
  c.give('');
  assert.deepEqual([c.text(), c.value()], ['', '']);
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
