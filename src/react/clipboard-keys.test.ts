// The browser's own copy and paste of a key just pressed: heard once, wherever it is told, and only while that press is
// the one it comes from.
import { dom, key } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { onClipboardKey } from './clipboard-keys.ts';

const doc = dom.document as unknown as Document;
const field = doc.createElement('input');
doc.body.append(field);
afterEach(() => void key(field, 'keyup', 'v'));

/** What the browser tells after the key: an event with a clipboard, on the body or on what has the focus. */
function tell(kind: 'copy' | 'paste', text = '', on: Element = doc.body): { event: Event; put: string[] } {
  const event = new dom.Event(kind, { bubbles: true, cancelable: true }) as unknown as Event;
  const put: string[] = [];
  Object.assign(event, { clipboardData: { getData: () => text, setData: (type: string, t: string) => void put.push(type, t) } });
  on.dispatchEvent(event);
  return { event, put };
}

test('a paste is given once with its text, and the browser’s own part of it is not made', () => {
  const got: string[] = [];
  onClipboardKey(doc, 'paste', (clipboard) => void got.push(clipboard.getData('text/plain')));
  // An application pastes things of its own by a listener of the page: what was taken here is not pasted there too.
  const theirs: string[] = [];
  const page = (): void => void theirs.push('heard');
  doc.body.addEventListener('paste', page);
  assert.equal(tell('paste', 'one', field).event.defaultPrevented, true);
  assert.deepEqual(theirs, []);
  assert.equal(tell('paste', 'two', field).event.defaultPrevented, false);
  assert.deepEqual([got, theirs], [['one'], ['heard']]);
  doc.body.removeEventListener('paste', page);
});

test('a copy is given the clipboard to write; a paste told while a copy is waited for is not it', () => {
  onClipboardKey(doc, 'copy', (clipboard) => clipboard.setData('text/plain', 'mine'));
  assert.equal(tell('paste', 'theirs').event.defaultPrevented, false);
  assert.deepEqual(tell('copy').put, ['text/plain', 'mine']);
});

test('nothing is heard once the key has come up, or another has gone down', () => {
  for (const end of ['keyup', 'keydown'] as const) {
    const got: string[] = [];
    onClipboardKey(doc, 'paste', () => void got.push(end));
    key(field, end, 'a');
    assert.equal(tell('paste', 'late').event.defaultPrevented, false, end);
    assert.deepEqual(got, []);
  }
});

test('an event with no clipboard is taken and gives nothing', () => {
  const got: string[] = [];
  onClipboardKey(doc, 'paste', () => void got.push('heard'));
  const event = new dom.Event('paste', { bubbles: true, cancelable: true }) as unknown as Event;
  doc.body.dispatchEvent(event);
  assert.deepEqual([event.defaultPrevented, got], [true, []]);
});
