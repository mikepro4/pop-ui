// PictureField: a file chosen, dropped or pasted reaches the application once; what is not a file of the kinds asked
// for is refused in words and changes nothing; one is read at a time; its states, its keys, its menu, and the page
// round it, which never leaves for a file let go beside the field.
import { dom, key } from './dom.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ContextMenuProvider } from './context-menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { isTaken, kindsAsked, PictureField, type PictureFieldProps, type PictureInfo } from './picture-field.ts';
import { cleanup, mountTree, press, rightClick } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { ValueRow } from './value-row.ts';

afterEach(cleanup);

const FILE = (name = 'boat.png', type = 'image/png'): File => new File(['x'], name, { type });
const HELD: PictureInfo = { name: 'boat.png', src: 'about:blank', about: 'PNG · 40 × 20 · 1 KB' };

type Data = { types: string[]; files: File[]; items: unknown[]; dropEffect: string };
const carrying = (files: File[], types = ['Files']): Data => ({ types, files, items: [], dropEffect: 'uninitialized' });
function send(target: Element | Window, type: string, data: Data, more: { relatedTarget?: Element | null } = {}): Event {
  const event = new dom.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', { value: data });
  Object.defineProperty(event, 'relatedTarget', { value: more.relatedTarget ?? null });
  act(() => void target.dispatchEvent(event));
  return event;
}

function setup(props: Partial<PictureFieldProps> = {}, round: (node: ReactNode) => ReactNode = (n) => n) {
  const got: File[] = [];
  let set: (p: Partial<PictureFieldProps>) => void = () => {};
  function Page() {
    const [own, setOwn] = useState<Partial<PictureFieldProps>>(props);
    set = (p) => act(() => setOwn((o) => ({ ...o, ...p })));
    return round(h(PictureField, { label: 'Photo', value: null, onChoose: (file) => void got.push(file), ...own }));
  }
  const t = mountTree(h(Page));
  const field = (): HTMLElement => t.q('.pu-picturefield');
  const button = (): HTMLButtonElement => t.q('.pu-picturefield__press');
  const input = (): HTMLInputElement => t.q('input[type="file"]');
  const pick = (files: File[]): void => {
    Object.defineProperty(input(), 'files', { configurable: true, value: files });
    act(() => void input().dispatchEvent(new dom.Event('change', { bubbles: true })));
  };
  return { t, got, set: (p: Partial<PictureFieldProps>) => set(p), field, button, input, pick, state: () => field().getAttribute('data-state'), said: () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent };
}

test('Choose opens the device’s chooser; a file chosen is handed on once, and the same file chosen again is heard again', () => {
  const p = setup({ accept: 'image/png' });
  let opened = 0;
  p.input().click = () => void (opened += 1);
  press(p.button());
  assert.equal(opened, 1);
  assert.equal(p.input().accept, 'image/png');
  assert.ok(p.input().hidden, 'the browser’s own input is never seen');
  const file = FILE();
  const wrote: string[] = [];
  Object.defineProperty(p.input(), 'value', { configurable: true, get: () => 'C:\\fakepath\\boat.png', set: (v: string) => void wrote.push(v) });
  p.pick([file]);
  assert.equal(p.got.length, 1);
  assert.ok(p.got[0] === file);
  assert.deepEqual(wrote, [''], 'emptied, so the same file is a change again');
  p.pick([file]);
  assert.equal(p.got.length, 2);
  p.pick([]);
  assert.equal(p.got.length, 2, 'a chooser closed with nothing chosen');
});

test('a file dropped is handed on once; while it is over, the field says so; the page does not open it', () => {
  const p = setup();
  const over = send(p.field(), 'dragover', carrying([FILE()]));
  assert.ok(over.defaultPrevented);
  assert.equal(p.field().getAttribute('data-over'), 'true');
  assert.equal(p.t.q('.pu-picturefield__drop').textContent, 'Drop it here');
  p.set({ value: HELD });
  assert.equal(p.t.q('.pu-picturefield__drop').textContent, 'Drop to replace');
  const dropped = send(p.t.q('.pu-picturefield__name'), 'drop', carrying([FILE()]));
  assert.ok(dropped.defaultPrevented);
  assert.equal(p.got.length, 1);
  assert.equal(p.field().getAttribute('data-over'), null);
});

/** Words, a link and a picture dragged out of a page, by what they carry. */
const PIECES = [['text/plain'], ['text/uri-list'], ['text/uri-list', 'text/html', 'Files']];

test('a piece of a page carried over it is not taken and shows nothing; let go on it, the browser does not open it either', () => {
  const p = setup();
  for (const types of PIECES) {
    const piece = carrying([FILE()], types);
    assert.ok(send(p.field(), 'dragover', piece).defaultPrevented, types.join());
    assert.equal(piece.dropEffect, 'none', 'and says so to whoever carries it');
    assert.equal(p.field().getAttribute('data-over'), null);
    assert.ok(send(p.field(), 'drop', carrying([FILE()], types)).defaultPrevented);
    assert.equal(p.state(), 'empty', 'nor is it refused: it was never asked for');
  }
  assert.equal(p.got.length, 0);
});

test('a file that is not a picture, or not of the kinds asked for, is refused in words and changes nothing', () => {
  const p = setup({ value: HELD });
  const dropped = send(p.field(), 'drop', carrying([FILE('notes.txt', 'text/plain')]));
  assert.ok(dropped.defaultPrevented, 'nor does the page open it');
  assert.equal(p.got.length, 0);
  assert.equal(p.state(), 'failed');
  assert.equal(p.t.q('.pu-picturefield__why').textContent, 'Not taken: it is not a picture');
  assert.equal(p.said(), 'Not taken: it is not a picture');
  assert.equal(p.t.q('.pu-picturefield__name').textContent, 'boat.png', 'the picture it held stays');
  p.set({ accept: 'image/png, image/jpeg' });
  p.pick([FILE('a.gif', 'image/gif')]);
  assert.equal(p.t.q('.pu-picturefield__why').textContent, 'Not taken: it takes PNG, JPEG');
  send(p.field(), 'drop', carrying([FILE('notes.txt', 'text/plain'), FILE(), FILE('b.png')]));
  assert.equal(p.got.length, 1, 'of several, the first that is one, once');
  assert.equal(p.state(), 'filled', 'a file taken clears the refusal');
  send(p.field(), 'drop', carrying([FILE('notes.txt', 'text/plain')]));
  p.set({ value: { name: 'other.png' } });
  assert.equal(p.state(), 'filled', 'and so does another picture');
});

test('the kinds of file: by type, by ending when the system gives none, and as words', () => {
  const cases: [string, string, string | undefined, boolean][] = [
    ['a.png', 'image/png', undefined, true],
    ['a.HEIC', '', undefined, true],
    ['a.pdf', 'application/pdf', undefined, false],
    ['a.png', 'text/plain', undefined, false],
    ['a', '', undefined, false],
    ['a.jpg', '', 'image/jpeg', true],
    ['a.svg', '', 'image/svg+xml', true],
    ['a.png', '', 'image/jpeg', false],
    ['a.PSD', 'image/vnd.adobe.photoshop', '.psd', true],
    ['a.gif', 'image/gif', 'image/png,.jpg', false],
    ['a.mp4', 'video/mp4', 'image/*, video/*', true],
    ['a.txt', 'text/plain', '*/*', true],
    ['a.txt', 'text/plain', ' ', false],
  ];
  for (const [name, type, accept, taken] of cases) assert.equal(isTaken({ name, type }, accept), taken, `${name} ${type} for ${accept}`);
  assert.equal(kindsAsked('image/png, image/svg+xml, .jpg, image/png'), 'PNG, SVG, JPG');
  assert.equal(kindsAsked('image/png, image/*'), '');
});

test('a folder dropped is not a picture, whatever its name', () => {
  const p = setup();
  const folder = FILE('album.png', '');
  const data = carrying([folder]);
  data.items = [{ kind: 'file', getAsFile: () => folder, webkitGetAsEntry: () => ({ isDirectory: true }) }];
  send(p.field(), 'drop', data);
  assert.equal(p.got.length, 0);
  assert.equal(p.state(), 'failed');
});

test('a pending promise: it reads, takes no other file by any way, and the state then follows value and error', async () => {
  const files: File[] = [];
  let settle: { ok(): void; fail(e: Error): void } = { ok: () => {}, fail: () => {} };
  const p = setup({
    onRemove: () => assert.fail('nothing is removed while it reads'),
    onChoose: (file) => {
      files.push(file);
      return new Promise<void>((ok, fail) => void (settle = { ok, fail }));
    },
  });
  act(() => p.button().focus());
  p.pick([FILE()]);
  assert.equal(p.state(), 'loading');
  assert.equal(p.field().getAttribute('aria-busy'), 'true');
  assert.equal(p.said(), 'Reading the picture');
  same(dom.document.activeElement, p.button(), 'the button is the same one, and keeps the focus');
  p.pick([FILE('b.png')]);
  const over = send(p.field(), 'dragover', carrying([FILE()]));
  assert.ok(over.defaultPrevented);
  assert.equal(p.field().getAttribute('data-over'), null);
  assert.ok(send(p.field(), 'drop', carrying([FILE()])).defaultPrevented);
  assert.equal(send(p.button(), 'paste', carrying([FILE()])).defaultPrevented, false, 'what it does not take is the page’s');
  act(() => key(p.button(), 'keydown', 'Backspace'));
  assert.equal(files.length, 1);
  p.set({ value: HELD });
  assert.equal(p.state(), 'loading', 'until the promise settles');
  await act(async () => settle.ok());
  assert.equal(p.state(), 'filled');
  assert.equal(p.said(), 'boat.png');
  p.pick([FILE()]);
  p.set({ error: 'The file could not be read.' });
  await act(async () => settle.ok());
  assert.equal(p.state(), 'failed');
  assert.equal(p.said(), 'The file could not be read.');
});

test('a promise that fails is not swallowed: it reads no more, and the failure is the application’s', async () => {
  const heard: unknown[] = [];
  const hear = (why: unknown): void => void heard.push(why);
  const before = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', hear);
  try {
    const p = setup({ onChoose: () => Promise.reject(new Error('away')) });
    p.pick([FILE()]);
    await act(async () => void (await new Promise((done) => setImmediate(done))));
    assert.equal(p.state(), 'empty');
    assert.equal(heard.length, 1);
  } finally {
    process.removeListener('unhandledRejection', hear);
    for (const listener of before) process.on('unhandledRejection', listener);
  }
});

test('a picture given for other reasons (another thing chosen, an undo) is not said', () => {
  const p = setup({ value: HELD });
  p.set({ error: 'Lost' });
  const said = p.said();
  p.set({ value: { name: 'other.png' }, error: '' });
  assert.equal(p.said(), said);
});

test('loading from outside: a still well, and with a share a ring that is whole at every share', () => {
  const p = setup({ value: HELD, loading: true });
  assert.equal(p.state(), 'loading');
  assert.ok(p.t.q('.pu-picturefield__ring') === null && p.t.q('img') === null);
  for (const share of [0, 0.4, 1]) {
    p.set({ loading: share });
    assert.ok(p.t.q('.pu-picturefield__whole'), String(share));
    const part = p.t.q('.pu-picturefield__part');
    assert.equal(part === null, share === 0);
    assert.equal(part?.getAttribute('stroke-dasharray') ?? null, share === 0.4 ? '0.4 1' : null, 'whole, with no seam, at the end');
  }
  p.pick([FILE()]);
  assert.equal(p.got.length, 0);
});

test('⌘ V with a picture on the clipboard hands it on; words on it are not the field’s', () => {
  const p = setup();
  const words = send(p.button(), 'paste', carrying([], ['text/plain']));
  assert.equal(words.defaultPrevented, false);
  assert.equal(p.state(), 'empty');
  assert.ok(send(p.button(), 'paste', carrying([FILE('image.png')], ['text/html', 'Files'])).defaultPrevented);
  assert.equal(p.got.length, 1);
});

test('⌫ removes the picture once however long it is held, and only when there is one', () => {
  let removed = 0;
  const p = setup({ value: HELD, onRemove: () => void (removed += 1) });
  act(() => key(p.button(), 'keydown', 'Backspace'));
  act(() => key(p.button(), 'keydown', 'Backspace', { repeat: true }));
  act(() => key(p.button(), 'keydown', 'Backspace', { metaKey: true }));
  assert.equal(removed, 1);
  p.set({ value: null });
  act(() => key(p.button(), 'keydown', 'Delete'));
  assert.equal(removed, 1);
});

test('off: no chooser, no drop, no paste, nothing removed; the reason is heard', () => {
  const p = setup({ value: HELD, disabled: 'Locked by Ana', onRemove: () => assert.fail('removed') });
  let opened = 0;
  p.input().click = () => void (opened += 1);
  press(p.button());
  p.pick([FILE()]);
  const drop = send(p.field(), 'drop', carrying([FILE()]));
  assert.ok(drop.defaultPrevented, 'the page does not open it either');
  send(p.button(), 'paste', carrying([FILE()]));
  act(() => key(p.button(), 'keydown', 'Backspace'));
  assert.deepEqual([opened, p.got.length], [0, 0]);
  assert.equal(p.button().getAttribute('aria-disabled'), 'true');
  const about = p.button().getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.ok(about.some((text) => text?.includes('Locked by Ana')), String(about));
});

test('its names: a group by its label, its button by what it does, described by the picture held', () => {
  const p = setup();
  assert.equal(p.field().getAttribute('role'), 'group');
  assert.equal(p.field().getAttribute('aria-label'), 'Photo');
  assert.equal(p.button().getAttribute('aria-label'), 'Photo: choose a picture');
  p.set({ value: HELD });
  assert.equal(p.button().getAttribute('aria-label'), 'Photo: replace the picture');
  const about = p.button().getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual(about.slice(0, 2), ['boat.png', 'PNG · 40 × 20 · 1 KB']);
  p.set({ value: { name: 'b', width: 1920, height: 1080 } });
  assert.equal(p.t.q('.pu-picturefield__facts').textContent, '1920 × 1080');
});

test('in a row it is named by the row, and its menu ends with the row’s lines', () => {
  const t = mountTree(h(ValueRow.Custom, { label: 'Ground', onReset: () => {}, children: h(PictureField, { label: 'Photo', value: null, onChoose: () => {} }) } as never));
  const button = t.q('.pu-picturefield__press');
  const name = button.getAttribute('aria-labelledby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent);
  assert.deepEqual(name, ['Ground', 'choose a picture']);
  rightClick(t.q('.pu-picturefield'));
  const lines = Array.from(dom.document.querySelectorAll('.pu-menu__word')).map((el) => el.textContent);
  assert.equal(lines[0], 'Choose…');
  assert.ok(lines.length > 1, 'the row’s lines follow');
  assert.equal(dom.document.querySelectorAll('.pu-menu').length, 1, 'one menu');
});

test('its menu: Replace, Remove, Try again when it failed, then the application’s lines; by a right click and ⇧ F10', () => {
  let retried = 0;
  let removed = 0;
  const p = setup({ value: HELD, onRemove: () => void (removed += 1), onRetry: () => void (retried += 1), menu: [{ id: 'crop', label: 'Crop…' }] });
  const words = (): (string | null)[] => Array.from(dom.document.querySelectorAll('.pu-menu__word')).map((el) => el.textContent);
  const event = rightClick(p.t.q('.pu-picturefield__still'));
  assert.ok(event.defaultPrevented);
  assert.deepEqual(words(), ['Replace…', 'Remove', 'Crop…']);
  act(() => key(dom.document.activeElement!, 'keydown', 'Escape'));
  p.set({ error: 'Too large' });
  act(() => p.button().focus());
  act(() => key(p.button(), 'keydown', 'F10', { shiftKey: true }));
  assert.deepEqual(words(), ['Replace…', 'Remove', 'Try again', 'Crop…']);
  const line = (word: string): Element => Array.from(dom.document.querySelectorAll('.pu-menu__line')).find((el) => el.textContent?.includes(word))!;
  press(line('Try again'));
  assert.deepEqual([retried, removed], [1, 0]);
  // ⌫ in the open menu is the menu's, never the field's.
  act(() => key(p.button(), 'keydown', 'F10', { shiftKey: true }));
  act(() => key(line('Replace…'), 'keydown', 'Backspace'));
  assert.equal(removed, 0);
});

test('Try again stands beside Replace, and gives it the focus as it goes', () => {
  const p = setup({ value: HELD, error: 'Lost', onRetry: () => p.set({ error: '', loading: true }) });
  const again = Array.from(p.t.host.querySelectorAll('button')).find((b) => b.textContent === 'Try again')!;
  act(() => again.focus());
  press(again);
  assert.equal(p.state(), 'loading');
  same(dom.document.activeElement, p.button());
});

test('with menu={false} inside a provider it names its kind, so the registry’s menu answers', () => {
  const p = setup({ menu: false }, (n) => h(ContextMenuProvider, { menus: {}, children: n } as never));
  assert.equal(p.field().getAttribute('data-menu'), 'picture');
  assert.equal(p.field().getAttribute('data-menu-name'), 'Photo');
});

/** Puts things in the page beside the field: made from markup, taken away by `gone`. */
function around(markup: string): { at(id: string): HTMLElement; gone(): void } {
  const host = dom.document.createElement('div');
  host.innerHTML = markup;
  dom.document.body.append(host);
  return { at: (id) => dom.document.getElementById(id)!, gone: () => host.remove() };
}

test('a file let go beside the field, once it has been over it, is not opened, whatever it lands on but what takes files itself', () => {
  const p = setup();
  const page = around(`
    <div id="ground"></div><p id="words">Words</p><label id="named">Loop <input id="tick" type="checkbox"></label>
    <input id="number" type="text" role="spinbutton"><input id="slide" type="range"><input id="fixed" readonly><textarea id="text"></textarea><select id="one"></select>
    <div id="still" contenteditable="false"><b id="in-still">Read</b></div>
    <input id="file" type="file"><div id="edited" contenteditable="true"><b id="in-edited">Write</b><i contenteditable="false"><u id="island">A thing in it</u></i></div><div id="plain" contenteditable></div>`);
  assert.equal(send(page.at('ground'), 'drop', carrying([FILE()])).defaultPrevented, false, 'never over the field: the page’s, as if the field were not there');
  for (const id of ['ground', 'words', 'named', 'tick', 'number', 'slide', 'fixed', 'text', 'one', 'still', 'in-still', 'island']) {
    send(p.field(), 'dragenter', carrying([FILE()]));
    const beside = carrying([FILE()]);
    assert.ok(send(page.at(id), 'dragover', beside).defaultPrevented, id);
    assert.equal(beside.dropEffect, 'none', id);
    assert.equal(p.field().getAttribute('data-over'), null, 'it is not over the field any more');
    assert.ok(send(page.at(id), 'drop', carrying([FILE()])).defaultPrevented, `${id}: let go`);
    assert.equal(send(page.at(id), 'drop', carrying([FILE()])).defaultPrevented, false, `${id}: the next is another`);
  }
  // Where the browser gives a text itself as what is under the pointer, what holds it is asked.
  send(p.field(), 'dragenter', carrying([FILE()]));
  assert.ok(send(page.at('in-still').firstChild as unknown as Element, 'dragover', carrying([FILE()])).defaultPrevented);
  assert.equal(send(page.at('in-edited').firstChild as unknown as Element, 'dragover', carrying([FILE()])).defaultPrevented, false);
  for (const id of ['file', 'edited', 'in-edited', 'plain']) {
    send(p.field(), 'dragenter', carrying([FILE()]));
    const own = carrying([FILE()]);
    assert.equal(send(page.at(id), 'dragover', own).defaultPrevented, false, `${id} may take it`);
    assert.equal(own.dropEffect, 'uninitialized', id);
    assert.equal(send(page.at(id), 'drop', carrying([FILE()])).defaultPrevented, false, id);
  }
  assert.equal(p.got.length, 0);
  page.gone();
});

test('a piece of a page carried over the field and let go beside it is the page’s own, on anything', () => {
  const p = setup();
  const page = around('<div id="ground"></div><input id="text">');
  for (const types of PIECES)
    for (const id of ['ground', 'text']) {
      send(p.field(), 'dragenter', carrying([], types));
      assert.equal(send(page.at(id), 'dragover', carrying([], types)).defaultPrevented, false, `${types.join()} on ${id}`);
      assert.equal(send(page.at(id), 'drop', carrying([], types)).defaultPrevented, false);
    }
  page.gone();
});

test('a zone of the application’s own gets what it takes, whole: beside the field, and over the page what the field did not take', () => {
  const p = setup();
  const page = around('<div id="zone"></div><div id="ground"></div>');
  const heard: string[] = [];
  /** A zone as an application writes one: it takes what is let go in it, says so, and leaves alone what is taken. */
  const takes = (where: Element | Window, name: string): (() => void) => {
    const over = (event: Event): void => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      (event as DragEvent).dataTransfer!.dropEffect = 'copy';
    };
    const drop = (event: Event): void => {
      if (!event.defaultPrevented) heard.push(name);
      event.preventDefault();
    };
    where.addEventListener('dragover', over);
    where.addEventListener('drop', drop);
    return () => {
      where.removeEventListener('dragover', over);
      where.removeEventListener('drop', drop);
    };
  };
  const go = (at: Element, types?: string[]): string => {
    send(p.field(), 'dragenter', carrying([FILE()], types));
    const data = carrying([FILE()], types);
    send(at, 'dragover', data);
    send(at, 'drop', carrying([FILE()], types));
    return data.dropEffect;
  };
  let off = takes(page.at('zone'), 'zone');
  // What the zone has said of the drop stands: with "none" put over it the browser would let nothing go there.
  assert.equal(go(page.at('zone')), 'copy');
  assert.deepEqual(heard.splice(0), ['zone']);
  off();
  off = takes(dom, 'page');
  assert.equal(go(page.at('ground')), 'copy', 'a file, beside the field');
  assert.deepEqual(heard.splice(0), ['page']);
  for (const types of PIECES) {
    assert.equal(go(p.field(), types), 'copy', `${types.join()}, on the field`);
    assert.deepEqual(heard.splice(0), ['page'], types.join());
  }
  assert.equal(p.got.length, 0);
  assert.equal(go(p.field()), 'copy', 'a file on the field is the field’s');
  assert.deepEqual([p.got.length, heard], [1, []], 'taken once: prevented, and heard by the page’s zone as taken');
  off();
  page.gone();
});

test('a zone over the whole page that begins to listen only once a drag is in it is heard before the field, and gets its file', () => {
  const p = setup();
  const page = around('<div id="ground"></div>');
  const heard: string[] = [];
  const over = (event: Event): void => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    (event as DragEvent).dataTransfer!.dropEffect = 'copy';
  };
  const drop = (event: Event): void => {
    if (!event.defaultPrevented) heard.push('page');
    event.preventDefault();
  };
  // The field listens at the window from the moment the file is over it: both of the zone's come after that.
  send(p.field(), 'dragenter', carrying([FILE()]));
  dom.addEventListener('dragover', over);
  const beside = carrying([FILE()]);
  send(page.at('ground'), 'dragover', beside);
  assert.equal(beside.dropEffect, 'copy', 'not refused by the field before the zone has heard it');
  dom.addEventListener('drop', drop);
  send(page.at('ground'), 'drop', carrying([FILE()]));
  assert.deepEqual(heard, ['page'], 'one that listens for the drop only after the last move gets it too');
  dom.removeEventListener('dragover', over);
  dom.removeEventListener('drop', drop);
  // With no zone there, what is let go beside the field is still not opened; and on it, it is the field's, once.
  send(p.field(), 'dragenter', carrying([FILE()]));
  assert.ok(send(page.at('ground'), 'dragover', carrying([FILE()])).defaultPrevented);
  assert.ok(send(page.at('ground'), 'drop', carrying([FILE()])).defaultPrevented);
  assert.equal(p.got.length, 0);
  send(p.field(), 'dragenter', carrying([FILE()]));
  send(p.field(), 'dragover', carrying([FILE()]));
  send(p.field(), 'drop', carrying([FILE()]));
  assert.equal(p.got.length, 1);
  page.gone();
});

test('what is let go outside the window or given up is forgotten when the pointer moves again, and nothing is left when the field goes', () => {
  const p = setup();
  const page = around('<div id="ground"></div>');
  const drop = (types?: string[]): boolean => send(page.at('ground'), 'drop', carrying([FILE()], types)).defaultPrevented;
  send(p.field(), 'dragenter', carrying([FILE()]));
  assert.equal(p.field().getAttribute('data-over'), 'true');
  act(() => void page.at('ground').dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true })));
  assert.equal(p.field().getAttribute('data-over'), null);
  assert.equal(drop(), false);
  // A picture of a page over the field after a file that was given up asks for nothing beside it.
  send(p.field(), 'dragenter', carrying([FILE()]));
  act(() => void page.at('ground').dispatchEvent(new dom.PointerEvent('pointermove', { bubbles: true })));
  send(p.field(), 'dragenter', carrying([], ['text/uri-list']));
  assert.equal(drop(), false, 'the file before it is forgotten');
  send(p.field(), 'dragenter', carrying([FILE()]));
  p.t.unmount();
  assert.equal(drop(), false);
  page.gone();
});

test('a key pressed in something the application’s own still draws elsewhere in the page is not the field’s', () => {
  let removed = 0;
  const p = setup({ value: HELD, onRemove: () => void (removed += 1), picture: createPortal(h('input', { id: 'elsewhere' }), dom.document.body as unknown as Element) });
  act(() => key(dom.document.getElementById('elsewhere')!, 'keydown', 'Backspace'));
  assert.equal(removed, 0);
  act(() => key(p.button(), 'keydown', 'Backspace'));
  assert.equal(removed, 1);
});

test('a still that cannot be shown gives way to the icon; the application’s own still stands in its place, asked as a still', () => {
  const p = setup({ value: HELD });
  act(() => void p.t.q('img').dispatchEvent(new dom.Event('error')));
  assert.ok(p.t.q('img') === null && p.t.q('.pu-picturefield__icon') !== null);
  p.set({ value: { ...HELD, src: 'about:blank#2' } });
  assert.ok(p.t.q('img') !== null, 'another picture is tried');
  const asked: unknown[] = [];
  p.set({ picture: (state) => (asked.push(state), h('canvas')) });
  assert.ok(p.t.q('.pu-picturefield__still > canvas') !== null);
  assert.deepEqual(asked[0], { live: false, near: true });
});

test('large: the picture’s own shape, held between 1:2 and 2:1, its buttons over it, one stop for the keyboard', () => {
  const p = setup({ layout: 'large', value: { name: 'b', width: 3000, height: 500 } });
  const shape = (): number => Number(/aspect-ratio: ([\d.]+)/.exec(p.t.q('.pu-picturefield__stage').getAttribute('style') ?? '')?.[1]);
  assert.equal(shape(), 2);
  p.set({ value: { name: 'b', width: 300, height: 1500 } });
  assert.equal(shape(), 0.5);
  p.set({ value: { name: 'b', width: 400, height: 300 } });
  assert.equal(Math.round(shape() * 100), 133);
  const stops = Array.from(p.t.host.querySelectorAll('button')).filter((b) => b.tabIndex >= 0);
  assert.equal(stops.length, 1);
  const more = p.t.q('button[aria-haspopup="menu"]');
  press(more);
  assert.equal(dom.document.querySelectorAll('.pu-menu').length, 1);
});

test('its words are the application’s when it gives them', () => {
  const t = mountTree(h(MessagesProvider, { messages: { pictures: { noPicture: 'Aucune image', choose: 'Choisir' } }, children: h(PictureField, { label: 'Photo', value: null, onChoose: () => {} }) }));
  assert.equal(t.q('.pu-picturefield__name').textContent, 'Aucune image');
  assert.equal(t.q('.pu-picturefield__press').textContent, 'Choisir');
});
