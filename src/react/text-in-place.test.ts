// Words typed on a picture where they stand: where they are drawn, at what scale and turn, as the view moves; every way out of
// them, each of which keeps the words, once; what is an input, a commit and a cancel; the keys that are the text's and not
// the picture's; its own menu; and how large it says the words are.
import { dom, key } from './dom.test-helper.ts';
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { frame, useTestClock } from './clock.test-helper.ts';
import { areaOf, click, composed, down, drawnAt, FITTED, FRAME, layArea, onPage, press, turnWheel } from './canvas.test-helper.ts';
import { CanvasView } from './canvas-view.ts';
import { typeInto as typeIn } from './consumers.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { takenOver } from './server.test-helper.ts';
import { at, box, HALF } from './selection.test-helper.ts';
import { TextInPlace, type TextInPlaceProps } from './text-in-place.ts';

useTestClock();
let laid: ReturnType<typeof layArea>;
let heard: unknown[] = [];
beforeEach(() => {
  laid = layArea();
  heard = [];
});
afterEach(() => {
  cleanup();
  laid.undo();
});

const $ = <E extends HTMLElement = HTMLElement>(selector: string): E => dom.document.querySelector<E>(selector)!;
const root = (): HTMLElement => $('.pu-textinplace');
const field = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('.pu-textinplace__input');
const isOpen = (): boolean => root() !== null;
const type = (text: string): Promise<void> => typeIn(field() as unknown as HTMLInputElement, text);

/** A picture with a title, whose words are typed from the start; a button beside it. */
function Page({ start = 'Low tide', ...props }: Partial<TextInPlaceProps> & { start?: string }): ReactNode {
  const [words, setWords] = useState(start);
  const [typing, setTyping] = useState(true);
  return h(
    'div',
    { onKeyDown: (event: { key: string }) => void heard.push(`key ${event.key}`) },
    h('button', { id: 'beside' }, 'Play'),
    h(CanvasView, { frame: FRAME, defaultView: { zoom: HALF / FITTED, x: 0.5, y: 0.5 }, label: 'Picture', onSpace: () => void heard.push('space') },
      typing
        ? h(TextInPlace, {
            box: box(200, 200, 400, 100), label: 'Title', value: words,
            onInput: (text) => void heard.push(['input', text]),
            onCommit: ({ value, from, gesture, label }) => (heard.push(['commit', value, from, gesture.split(':')[0], label]), setWords(value)),
            onCancel: (back) => void heard.push(['cancel', back]),
            onClose: () => (heard.push('close'), setTyping(false)),
            ...props,
          })
        : null),
  );
}
const open = (props: Parameters<typeof Page>[0] = {}): void => void mount(h(Page, props));

test('it opens with the keyboard in it and every word chosen, where the picture has the box, and follows the view', async () => {
  open({ box: box(200, 200, 400, 100, 30), style: { fontSize: 96, textAlign: 'center' } });
  assert.equal(dom.document.activeElement, field());
  assert.deepEqual([field().selectionStart, field().selectionEnd], [0, 8]);
  assert.equal(field().getAttribute('aria-label'), 'Title');
  // The frame at half its size, its middle in the area's: 1000 by 600.
  assert.equal(root().style.transform, 'translate(120px, 130px) rotate(30deg)');
  assert.deepEqual([root().style.width, root().style.height, root().style.getPropertyValue('--pu-textinplace-scale')], ['200px', '50px', '0.5']);
  const words = $('.pu-textinplace__words');
  assert.deepEqual([words.style.fontSize, words.style.getPropertyValue('--pu-textinplace-width'), root().dataset.grows], ['96px', '400px', 'middle']);
  assert.equal(words.style.transform, 'scale(0.5)', 'drawn at the picture’s scale, in the frame’s own units');
  turnWheel({ ctrlKey: true, deltaY: -40, x: 500, y: 300 });
  await frame();
  const now = drawnAt();
  assert.ok(now.scale > 0.6);
  const [x = 0, y = 0] = root().style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);
  assert.ok(Math.abs(x - (now.x + 200 * now.scale)) < 0.01 && Math.abs(y - (now.y + 200 * now.scale)) < 0.01, `${x}, ${y}`);
  assert.ok(Math.abs(parseFloat(words.style.transform.slice(6)) - now.scale) < 1e-5);
  assert.deepEqual(heard, []);
});

test('the click of the tap that opened it leaves every word chosen; the presses after it are the person’s own', async () => {
  open();
  const clicked = (caret: number): (number | null)[] => {
    // A browser puts the caret under the finger before it says that there was a click.
    field().setSelectionRange(caret, caret);
    act(() => void field().dispatchEvent(new dom.MouseEvent('click', { bubbles: true })));
    return [field().selectionStart, field().selectionEnd];
  };
  assert.deepEqual(clicked(3), [0, 8]);
  assert.deepEqual(clicked(3), [3, 3], 'once');
  cleanup();
  open();
  await down(onPage(at(300, 250)), {}, field());
  assert.deepEqual(clicked(5), [5, 5], 'opened by a double-click or by ↵, the first press in it puts the caret');
});

test('every way out keeps the words, as one commit, and says once that typing is over', async () => {
  const ways: Record<string, () => Promise<unknown>> = {
    Esc: () => press(field(), 'Escape'),
    '⌘ ↵': () => press(field(), 'Enter', { metaKey: true }),
    'a press on the picture': () => click(onPage(at(1500, 900))),
    'the keyboard gone elsewhere': async () => act(() => $('#beside').focus()),
  };
  for (const [way, leave] of Object.entries(ways)) {
    open();
    await type('High');
    await type('High tide');
    assert.equal(isOpen(), true, way);
    await leave();
    assert.deepEqual(heard.filter((one) => typeof one !== 'string' || one === 'close'), [['input', 'High'], ['input', 'High tide'], ['commit', 'High tide', 'Low tide', 'type', 'Title'], 'close'], way);
    assert.equal(isOpen(), false, way);
    // Where a key ended it the picture has the keyboard, and its keys go on there.
    assert.equal(dom.document.activeElement, way === 'the keyboard gone elsewhere' ? $('#beside') : areaOf(), way);
    cleanup();
    heard = [];
  }
});

test('with nothing typed it closes and commits nothing; typed back to what it was, it is a cancel', async () => {
  open();
  await press(field(), 'Escape');
  assert.deepEqual(heard, ['close']);
  cleanup();
  heard = [];
  open();
  await type('Low');
  await type('Low tide');
  await press(field(), 'Escape');
  assert.deepEqual(heard, [['input', 'Low'], ['input', 'Low tide'], ['cancel', 'Low tide'], 'close']);
});

test('↵ is a new line; with `oneLine` it ends typing, and a break that is pasted is a space', async () => {
  open();
  await press(field(), 'Enter');
  assert.equal(isOpen(), true);
  await type('Low\n');
  assert.equal($('.pu-textinplace__room').textContent, 'Low\n\u200b', 'the line that is still to come has its room');
  cleanup();
  heard = [];
  open({ oneLine: true });
  assert.ok(root().hasAttribute('data-line'));
  await type('Low\r\ntide, high');
  assert.equal(field().value, 'Low tide, high');
  await press(field(), 'Enter');
  assert.deepEqual(heard.at(-2), ['commit', 'Low tide, high', 'Low tide', 'type', 'Title']);
  assert.equal(isOpen(), false);
});

test('a key an input method is at work on ends nothing', async () => {
  open({ oneLine: true });
  await type('Ta');
  for (const name of ['Enter', 'Escape']) composed(field(), name);
  assert.equal(isOpen(), true);
});

test('the keys of a text are its own, not the picture’s nor the application’s; with nothing typed ⌘ Z goes on', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  open();
  for (const name of [' ', 'Backspace', 'ArrowLeft', 'a']) await press(field(), name);
  await press(field(), 'z', { metaKey: true });
  assert.deepEqual(heard, ['key z']);
  await type('High');
  heard = [];
  await press(field(), 'z', { metaKey: true });
  await press(field(), 's', { metaKey: true });
  assert.deepEqual(heard, ['key s'], 'the browser undoes the typing first; what is no key of a text goes on');
  dom.document.documentElement.removeAttribute('data-os');
});

test('the window left keeps what is typed, and the words stay open; taken away by the application, they are put back', async () => {
  open();
  await type('High');
  await act(async () => void field().dispatchEvent(new dom.FocusEvent('focusout', { bubbles: true, relatedTarget: null })));
  assert.deepEqual(heard, [['input', 'High'], ['commit', 'High', 'Low tide', 'type', 'Title']]);
  assert.equal(isOpen(), true);
  await type('Higher');
  heard = [];
  cleanup();
  assert.deepEqual(heard, [['cancel', 'High']]);
});

test('a right click is the text’s own menu, never the browser’s, and typing goes on', async () => {
  open();
  await type('High');
  const event = new dom.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 200, clientY: 200 });
  await act(async () => void field().dispatchEvent(event));
  assert.equal(event.defaultPrevented, true);
  assert.match($('[role="menu"]').textContent ?? '', /Cut.*Copy.*Paste/);
  await act(async () => key($('[role="menu"]'), 'keydown', 'Escape'));
  assert.deepEqual(heard.filter((one) => typeof one !== 'string' || one === 'close'), [['input', 'High']]);
  assert.equal(isOpen(), true);
});

test('it says how large the words are as it opens, and again only when that changes', async (t) => {
  const proto = dom.HTMLElement.prototype;
  const before = { width: Object.getOwnPropertyDescriptor(proto, 'offsetWidth')!, height: Object.getOwnPropertyDescriptor(proto, 'offsetHeight')! };
  t.after(() => Object.defineProperties(proto, { offsetWidth: before.width, offsetHeight: before.height }));
  const lines = (el: HTMLElement): number => el.textContent!.replace('\u200b', '').split('\n').length;
  Object.defineProperty(proto, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.className === 'pu-textinplace__room' ? 300 : before.width.get!.call(this); } });
  Object.defineProperty(proto, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.className === 'pu-textinplace__room' ? 100 * lines(this) : before.height.get!.call(this); } });
  const sizes: string[] = [];
  open({ onSize: ({ width, height }) => void sizes.push(`${width} × ${height}`) });
  await type('Low tides');
  await type('Low tides\n');
  assert.deepEqual(sizes, ['300 × 100', '300 × 200']);
});

test('with no words its placeholder makes the room; outside a CanvasView it draws nothing and says why; a server draws none of it', async () => {
  open({ start: '', placeholder: 'Your title' });
  assert.deepEqual([$('.pu-textinplace__room').textContent, field().placeholder], ['Your title', 'Your title']);
  cleanup();
  const warned: string[] = [];
  const { warn } = console;
  console.warn = (...words: unknown[]) => void warned.push(words.join(' '));
  try {
    mount(h(TextInPlace, { box: box(0, 0), label: 'Title', value: '', onCommit() {}, onClose() {} }));
  } finally {
    console.warn = warn;
  }
  assert.equal(isOpen(), false);
  assert.match(warned.join('\n'), /draw it inside a CanvasView/);
  const taken = await takenOver(h(Page, {}));
  assert.deepEqual([taken.html.includes('pu-textinplace'), taken.said, isOpen()], [false, [], true]);
  taken.unmount();
});
