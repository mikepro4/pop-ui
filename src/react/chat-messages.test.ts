// The words of a chat: every one is there and reads as a word, none names a product or calls whoever answers a thing;
// the ones that count, that say a place and that join a name with a state say it rightly; and a consumer's words stand
// over them one by one, the records of states too.
import './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, type ReactNode } from 'react';
import { CHAT_MESSAGES as W, useChatMessages, type ChatMessages } from './chat-messages.ts';
import { MessagesProvider } from './messages-provider.ts';

afterEach(() => cleanup());

/** Every word there is, by its path: a word itself, or what a function says of plain things. */
function everyWord(words: ChatMessages): Map<string, string> {
  const said = new Map<string, string>();
  const given: { [name in keyof ChatMessages]?: readonly unknown[][] } = {
    size: [[380], [380, 560]],
    snapTo: [['top-start'], ['top-end'], ['bottom-start'], ['bottom-end']],
    changes: [[1], [3]],
    changesSaid: [[1], [3]],
    seconds: [[0], [38], [125]],
    steps: [[1], [4]],
    stepOf: [[2, 3, 'now']],
    spoken: [['Ada said', 'It is slower now.'], ['Ada said', 'It is slower now.', '1 change.']],
    jobSaid: [['Square cut', 'Done'], ['Tall cut', 'Failed', 'The font could not be loaded.']],
    actionNamed: [['Try again', 'Tall cut']],
    attachedCount: [[1], [2]],
    answererNamed: [['Ada', undefined, 'Connected'], ['Ada', 'careful', 'Connected']],
    answererSaid: [['Ada', 'Not connected']],
    chatsCount: [[1], [3]],
  };
  for (const [name, word] of Object.entries(words)) {
    if (typeof word === 'string') said.set(name, word);
    else if (typeof word === 'function') for (const args of given[name as keyof ChatMessages] ?? [['Ada']]) said.set(`${name}(${args.join()})`, (word as (...a: unknown[]) => string)(...args));
    else for (const [state, of] of Object.entries(word)) said.set(`${name}.${state}`, of as string);
  }
  return said;
}

test('every word is there and reads as one: no name of a product or a model, nobody called an agent, nothing undefined', () => {
  const words = everyWord(W);
  assert.ok(words.size > 90, `${words.size} words`);
  for (const [name, said] of words) {
    assert.equal(typeof said, 'string', name);
    assert.ok(said.length > 0 && said === said.trim(), name);
    assert.doesNotMatch(said, /undefined|null|NaN|\[object|\s{2}/, name);
    assert.doesNotMatch(said, /\bagents?\b|\bassistant\b|\bbots?\b|\bAI\b|\bmodels?\b|claude|codex|gpt|gemini|\bPOP\b/i, name);
  }
});

test('what counts says one and many, and a count of one is never "1 changes"', () => {
  assert.deepEqual([W.changes(1), W.changes(3)], ['1 change', '3 changes, one step']);
  assert.deepEqual([W.changesSaid(1), W.changesSaid(3)], ['1 change.', '3 changes.']);
  assert.deepEqual([W.steps(1), W.steps(4)], ['1 step', '4 steps']);
  assert.deepEqual([W.chatsCount(0), W.chatsCount(1), W.chatsCount(3)], ['0 chats', '1 chat', '3 chats']);
  assert.deepEqual([W.attachedCount(1), W.attachedCount(2)], ['1 attached', '2 attached']);
  assert.deepEqual([W.seconds(0), W.seconds(59), W.seconds(60), W.seconds(125)], ['0 s', '59 s', '1 min 0 s', '2 min 5 s']);
});

test('a place: both sizes or a width with its unit; the four corners as they are seen, right to left too', () => {
  assert.deepEqual([W.size(380, 560), W.size(340), W.size(340, 0)], ['380 × 560', '340 px', '340 × 0']);
  const corners = ['top-start', 'top-end', 'bottom-start', 'bottom-end'] as const;
  assert.deepEqual(corners.map((c) => W.snapTo(c)), ['Move to the top left', 'Move to the top right', 'Move to the bottom left', 'Move to the bottom right']);
  assert.deepEqual(corners.map((c) => W.snapTo(c, true)), ['Move to the top right', 'Move to the top left', 'Move to the bottom right', 'Move to the bottom left']);
});

test('what is said aloud joins a name, its words and its state, and leaves nothing hanging where one is missing', () => {
  assert.equal(W.spoken(W.said('Ada'), 'The title is slower now.', W.changesSaid(1)), 'Ada said: The title is slower now. 1 change.');
  assert.equal(W.spoken(W.said('Ada'), '', W.ended.stopped), 'Ada said: Stopped before it was finished.');
  assert.equal(W.spoken(W.said('Ada'), 'Done.'), 'Ada said: Done.');
  assert.equal(W.jobSaid('Tall cut', W.jobState.failed, 'The font could not be loaded.'), 'Tall cut failed: The font could not be loaded.');
  assert.equal(W.jobSaid('Square cut', W.jobState.done), 'Square cut: Done');
  assert.equal(W.answererNamed('Ada', 'careful', W.answerer.connected), 'Ada, careful: Connected');
  assert.equal(W.answererNamed('Ada', undefined, W.answerer.offline), 'Ada: Offline');
  assert.equal(W.answererSaid('Ada', W.answerer.update), 'Ada, update needed');
  assert.equal(`Eased its entrance, ${W.stepOf(2, 3, W.stepStates.now)}`, 'Eased its entrance, step 2 of 3, now');
});

test('a consumer replaces a word and keeps the rest; one state of a record too; a provider inside another adds to it', () => {
  const heard: ChatMessages[] = [];
  const Hear = (): ReactNode => (heard.push(useChatMessages()), null);
  const last = (): ChatMessages => heard[heard.length - 1]!;
  mount(h(Hear));
  assert.ok(last() === W, 'with nothing replaced, the very object: no part draws again for it');

  // A consumer without types may give a record with one state in it, as a later version may add a state to it.
  const outer = { chat: { latest: 'Neueste', jobState: { done: 'Fertig' } } as unknown as Partial<ChatMessages> };
  const inner = { chat: { send: 'Senden' } };
  const tree = (): ReactNode => h(MessagesProvider, { messages: outer, children: h(MessagesProvider, { messages: inner, children: h(Hear) }) });
  const m = mount(tree());
  assert.deepEqual([last().latest, last().send, last().stop], ['Neueste', 'Senden', 'Stop']);
  assert.deepEqual([last().jobState.done, last().jobState.failed, last().stepStates.done], ['Fertig', 'Failed', 'done']);
  assert.equal(W.jobState.done, 'Done', 'the default words are not written on');
  assert.deepEqual([...everyWord(last()).keys()].sort(), [...everyWord(W).keys()].sort());
  const before = last();
  m.render(tree());
  assert.ok(heard.length > 2 && last() === before, 'the same words given again are the same object: a turn is not drawn again for them');
});
