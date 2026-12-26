// The question with two answers: which one has the keyboard, what is a no and what is a yes, one answer for one press,
// the wait and the failure of what was agreed to; and `useConfirm`: one answer for each question, one question at a
// time in a page whoever asks, and a no when what asked has gone.
import { dom, key } from './dom.test-helper.ts';
import { cleanup, fire, focusByKeys, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { FRAME_MS, frame, runFrames, useTestClock } from './clock.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, startTransition, StrictMode, Suspense, use, useState, type ReactNode } from 'react';
import { Confirm, useConfirm, type ConfirmOptions, type ConfirmProps } from './confirm.ts';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { Dialog } from './dialog.ts';
import { LibraryBrowser } from './library-browser.ts';
import { ListItem } from './list-item.ts';
import { MessagesProvider } from './messages-provider.ts';
import { IN_FLIGHT_MS, SECOND_MS } from './second-press.ts';
import { CLOSE_MS } from './sheet.ts';

useTestClock();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'] }));
afterEach(() => {
  cleanup();
  // The guards of a test's last press rest: a timer left over would be taken from the next test's clock.
  mock.timers.tick(10_000);
  mock.timers.reset();
});

const q = <E extends Element = HTMLElement>(selector: string) => dom.document.querySelector<E>(selector) as E;
const count = (selector: string): number => dom.document.querySelectorAll(selector).length;
const active = () => dom.document.activeElement as HTMLElement;
const pass = (ms: number) => act(async () => mock.timers.tick(ms));
const buttons = () => [...dom.document.querySelectorAll<HTMLButtonElement>('[data-pu-dialog] .pu-dialog__actions button')];
const no = () => buttons()[0]!;
const yes = () => buttons()[1]!;
const title = () => dom.document.querySelector('[data-pu-dialog][data-state="open"] .pu-dialog__title')?.textContent ?? null;
/** The question goes: a task after its answer it closes, and 160 ms later the next one's turn comes. */
const gone = async () => {
  await pass(1);
  assert.equal(title(), null, 'not before this one has gone');
  await pass(CLOSE_MS);
};

const registry = defineMenus({ commands: { paste: { label: 'Paste', run() {} } }, menus: { window: ['paste'] }, window: 'window' });

function ask(props: Partial<ConfirmProps> & { log?: unknown[] } = {}) {
  const { log = [], ...more } = props;
  return h(Confirm, { open: true, title: 'Replace the picture?', text: 'The one there now is not kept.', confirm: 'Replace', onAnswer: (y: boolean) => void log.push(y), ...more });
}

test('a question named by its title and said by its sentence, as narrow as they come, its quiet answer first and no close button', () => {
  mount(ask());
  const el = q('[data-pu-dialog]');
  assert.equal(el.getAttribute('role'), 'alertdialog');
  assert.equal(el.getAttribute('data-width'), 'narrow');
  assert.equal(q(`[id="${el.getAttribute('aria-labelledby')}"]`).textContent, 'Replace the picture?');
  assert.equal(q(`[id="${el.getAttribute('aria-describedby')}"]`).textContent, 'The one there now is not kept.');
  assert.deepEqual(buttons().map((b) => b.textContent), ['Cancel', 'Replace']);
  assert.equal(count('.pu-dialog__close'), 0);
});

test('the verb has the keyboard; where it takes something away the quiet answer has it, and the verb its danger', () => {
  const m = mount(ask());
  same(active(), yes());
  assert.equal(yes().getAttribute('data-tone'), 'chosen');
  m.unmount();
  mount(ask({ danger: true }));
  same(active(), no());
  assert.equal(yes().getAttribute('data-tone'), 'danger');
});

test('Esc, a press on the scrim and the quiet answer are a no, the verb a yes', () => {
  const log: unknown[] = [];
  mount(ask({ log }));
  typeKey(active(), 'Escape');
  press(q('.pu-dialog__scrim'));
  press(no());
  press(yes());
  assert.deepEqual(log, [false, false, false, true]);
});

test('⌘ ↵ says yes from anywhere in it (⌃ ↵ on another platform), never where it takes something away', () => {
  for (const [os, more, spoken] of [['mac', { metaKey: true }, 'Meta+Enter'], ['windows', { ctrlKey: true }, 'Control+Enter']] as const) {
    dom.document.documentElement.setAttribute('data-os', os);
    const log: unknown[] = [];
    const m = mount(ask({ log }));
    assert.equal(yes().getAttribute('aria-keyshortcuts'), spoken);
    act(() => no().focus());
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', ...more });
    fire(no(), event);
    assert.ok(event.defaultPrevented, 'the button it is pressed on is not pressed');
    act(() => key(q('[data-pu-dialog]'), 'keydown', 'Enter', { ...more, repeat: true }));
    assert.deepEqual(log, [true], 'held, one yes');
    m.unmount();
    const danger = mount(ask({ log, danger: true }));
    assert.equal(yes().getAttribute('aria-keyshortcuts'), null);
    act(() => key(no(), 'keydown', 'Enter', more));
    assert.deepEqual(log, [true]);
    danger.unmount();
  }
});

test('one press is one answer: ↵ and Space held press once, a double click is not two', () => {
  const log: unknown[] = [];
  mount(ask({ log }));
  for (const name of ['Enter', ' ']) {
    act(() => key(yes(), 'keydown', name));
    const held = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: name, repeat: true });
    fire(yes(), held);
    assert.ok(held.defaultPrevented);
    act(() => key(yes(), 'keyup', name));
  }
  const click = (detail: number) => fire(yes(), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 5, clientY: 5 }));
  click(1);
  click(2);
  assert.deepEqual(log, [true]);
  click(0);
  assert.deepEqual(log, [true, true], 'the keyboard’s press has no count');
});

test('a finger’s yes that came too early is none, and its next is one, once, though a browser counts it as the second of two', async () => {
  const log: unknown[] = [];
  const m = mount(ask({ log }));
  const tap = (detail: number) => {
    const at = { bubbles: true, cancelable: true, clientX: 5, clientY: 5, pointerId: 3, pointerType: 'touch' };
    fire(yes(), new dom.PointerEvent('pointerdown', at));
    fire(yes(), new dom.PointerEvent('click', { ...at, detail }));
    return log.length;
  };
  act(() => runFrames(200));
  assert.equal(tap(1), 0);
  act(() => runFrames(FRAME_MS + IN_FLIGHT_MS));
  assert.deepEqual([tap(2), tap(3)], [1, 1]);
  // Asked anew, once its last press has rested, it was said yes to by nobody.
  m.render(ask({ log, open: false }));
  await pass(SECOND_MS);
  m.render(ask({ log }));
  act(() => runFrames(200));
  assert.equal(tap(1), 1);
  act(() => runFrames(FRAME_MS + IN_FLIGHT_MS));
  assert.deepEqual([tap(2), log], [2, [true, true]]);
});

test('a double click is one answer where the first closes the question with the page after it, which is not there yet', async () => {
  const log: unknown[] = [];
  let come = (): void => {};
  const page = new Promise<void>((done) => (come = done));
  const After = (): ReactNode => (use(page), 'The list');
  const Page = (): ReactNode => {
    const [open, setOpen] = useState(true);
    const close = (y: boolean): void => (log.push(y), startTransition(() => setOpen(false)));
    return h(Suspense, null, ask({ open, onAnswer: close }), open ? null : h(After));
  };
  mount(h(Page));
  const click = (detail: number) => act(async () => void yes().dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail })));
  await click(1);
  assert.equal(title(), 'Replace the picture?', 'it stays until that page has come');
  await click(2);
  assert.deepEqual(log, [true]);
  await act(async () => come());
  assert.equal(title(), null);
});

test('while it runs the verb turns and no answer is taken; a failure is said over the buttons, taken down as it runs again, and said again', () => {
  const log: unknown[] = [];
  const m = mount(ask({ log, danger: true, loading: true, error: 'It could not be deleted.' }));
  assert.equal(yes().getAttribute('aria-busy'), 'true');
  assert.equal(no().getAttribute('aria-disabled') ?? String(no().disabled), 'true');
  for (const el of buttons()) press(el);
  typeKey(active(), 'Escape');
  press(q('.pu-dialog__scrim'));
  assert.deepEqual(log, []);
  assert.equal(count('[role="alert"]'), 0, 'what the last try said is old');
  m.render(ask({ log, danger: true, error: 'It could not be deleted.' }));
  const first = q('[role="alert"]');
  assert.equal(first.textContent, 'It could not be deleted.');
  for (const error of ['It could not be deleted.', undefined]) {
    m.render(ask({ log, danger: true, loading: true, error }));
    assert.equal(count('[role="alert"]'), 0);
    const room = q('.pu-dialog__error');
    assert.deepEqual([room.getAttribute('aria-hidden'), room.textContent], ['true', 'It could not be deleted.'], 'its room is kept, also where the application has let go of it: the buttons stand still');
  }
  m.render(ask({ log, danger: true, error: 'It could not be deleted.' }));
  assert.ok(q('[role="alert"]') !== first, 'news again to a reader');
  m.render(ask({ log, danger: true, loading: true }));
  m.render(ask({ log, danger: true }));
  assert.equal(count('.pu-dialog__error'), 0, 'gone as it is let go of');
  press(no());
  assert.deepEqual(log, [false]);
});

test('while it runs ⌘ ↵ is no answer either, and its menu’s one line is off', () => {
  const log: unknown[] = [];
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const line = () => (rightClick(q('.pu-dialog__title')), q('[role="menuitem"]'));
  const m = mount(h(ContextMenuProvider, { registry, children: ask({ log, loading: true }) }));
  act(() => key(active(), 'keydown', 'Enter', { metaKey: true }));
  assert.deepEqual(log, []);
  assert.equal(line().getAttribute('aria-disabled'), 'true');
  m.unmount();
  mount(h(ContextMenuProvider, { registry, children: ask({ log }) }));
  assert.equal(line().getAttribute('aria-disabled'), null);
});

test('its quiet word: its own, the words in force, and the line of its menu', () => {
  const m = mount(h(ContextMenuProvider, { registry, children: ask({ cancel: 'Keep it' }) }));
  assert.equal(no().textContent, 'Keep it');
  rightClick(q('.pu-dialog__title'));
  assert.equal(q('[role="menuitem"]').textContent, 'Keep itEsc');
  m.unmount();
  mount(h(MessagesProvider, { messages: { overlays: { cancel: 'Abbrechen' } }, children: ask() }));
  assert.equal(no().textContent, 'Abbrechen');
});

test('under a finger its answers stand one under the other in a sheet, the verb the lowest', () => {
  const log: unknown[] = [];
  mount(h('div', { 'data-density': 'touch' }, ask({ log })));
  const el = q('[data-pu-dialog]');
  assert.ok(el.classList.contains('pu-sheet'));
  assert.equal(el.getAttribute('role'), 'alertdialog');
  same(active(), yes());
  press(q('.pu-sheet__scrim'));
  assert.deepEqual(log, [false]);
});

// ------------------------------------------------------------------------------------------------------ useConfirm

type Ask = (options: ConfirmOptions) => Promise<boolean>;
const Q = (name: string): ConfirmOptions => ({ title: `${name}?`, confirm: 'Yes' });

/** A part that asks, and draws its questions unless told not to. */
function Asker(props: { into: { ask: Ask | null }; draws?: boolean; children?: ReactNode }) {
  const [askIt, question] = useConfirm();
  props.into.ask = askIt;
  return h('div', null, props.children, props.draws === false ? null : question);
}
/** Asks inside act, and writes the answer down. */
const put = (from: { ask: Ask | null }, name: string, log: unknown[]) => act(async () => void from.ask!(Q(name)).then((y) => log.push(`${name} ${y}`)));

test('it asks and waits: one answer for each question, and it is there only while it is asked', async () => {
  const a = { ask: null as Ask | null };
  const log: unknown[] = [];
  mount(h(StrictMode, null, h(Asker, { into: a })));
  await put(a, 'First', log);
  assert.equal(title(), 'First?');
  await act(async () => press(yes()));
  assert.deepEqual(log, ['First true']);
  await act(async () => press(yes()));
  await gone();
  assert.equal(count('[data-pu-dialog]'), 0);
  await put(a, 'Second', log);
  await act(async () => void typeKey(active(), 'Escape'));
  await gone();
  assert.deepEqual(log, ['First true', 'Second false']);
});

test('one question at a time in a page, whoever asks: the next comes when the one before has gone, in the order they were asked', async () => {
  const a = { ask: null as Ask | null };
  const b = { ask: null as Ask | null };
  const log: unknown[] = [];
  mount(h('div', null, h(Asker, { into: a }), h(Asker, { into: b })));
  await put(a, 'One', log);
  await put(b, 'Two', log);
  await put(a, 'Three', log);
  assert.equal(title(), 'One?');
  assert.equal(count('[data-pu-dialog]'), 1);
  await act(async () => press(yes()));
  await gone();
  assert.equal(title(), 'Two?');
  await act(async () => press(no()));
  await gone();
  assert.equal(title(), 'Three?');
  await act(async () => press(yes()));
  await gone();
  assert.deepEqual(log, ['One true', 'Two false', 'Three true']);
  assert.equal(count('[data-pu-dialog]'), 0);
});

for (const density of ['compact', 'touch'] as const)
  test(`between two questions of a line the page stays as dim as it is (${density}); after the last of them it is as it was`, async () => {
    const [scrims, name] = density === 'touch' ? ['.pu-sheet__scrim', '--pu-sheet-dim'] : ['.pu-dialog__scrim', '--pu-dialog-dim'];
    const a = { ask: null as Ask | null };
    const log: unknown[] = [];
    mount(h('div', { 'data-density': density }, h(Asker, { into: a })));
    await put(a, 'One', log);
    await put(a, 'Two', log);
    assert.equal(Number(q(scrims).style.getPropertyValue(name)), 0);
    await act(async () => press(yes()));
    await pass(1);
    assert.ok(q(scrims).hasAttribute('data-stays'));
    await pass(CLOSE_MS);
    assert.equal(title(), 'Two?');
    assert.equal(count(scrims), 1);
    assert.equal(q(scrims).style.getPropertyValue(name), '1');
    await act(async () => press(yes()));
    await pass(1);
    assert.equal(q(scrims).hasAttribute('data-stays'), false);
    await pass(CLOSE_MS);
    assert.equal(count(scrims), 0);
  });

for (const density of ['compact', 'touch'] as const)
  test(`a question asked a moment after the last answer (${density}): the page stays as dim as it is by then until its turn comes`, async () => {
    const [scrims, name] = density === 'touch' ? ['.pu-sheet__scrim', '--pu-sheet-dim'] : ['.pu-dialog__scrim', '--pu-dialog-dim'];
    for (const dim of ['1', '0.4']) {
      const [a, b] = [{ ask: null as Ask | null }, { ask: null as Ask | null }];
      const log: unknown[] = [];
      const m = mount(h('div', { 'data-density': density }, h(Asker, { into: a }), h(Asker, { into: b })));
      await put(a, 'One', log);
      await act(async () => press(yes()));
      await pass(1);
      await pass(30);
      assert.equal(q(scrims).hasAttribute('data-stays'), false);
      await put(b, 'Two', log);
      assert.ok(q(scrims).hasAttribute('data-stays'));
      q(scrims).style.opacity = dim;
      await pass(CLOSE_MS - 31);
      assert.equal(title(), null);
      await pass(1);
      assert.equal(title(), 'Two?');
      assert.equal(q(scrims).style.getPropertyValue(name), dim);
      m.unmount();
      await pass(CLOSE_MS);
    }
  });

for (const density of ['compact', 'touch'] as const)
  test(`a yes that opens another dialog (${density}): that one comes a moment before the question goes, and takes over how dim the page is; over one that stays, a question goes as ever`, async () => {
    const scrims = density === 'touch' ? '.pu-sheet__scrim' : '.pu-dialog__scrim';
    const a = { ask: null as Ask | null };
    let show!: (open: boolean) => void;
    function Next() {
      const [open, setOpen] = useState(false);
      show = setOpen;
      return h(Dialog, { open, title: 'Export', onClose() {} });
    }
    // Every scrim that comes is on its way until it is told to be there.
    const proto = dom.Element.prototype as unknown as { getAnimations?: () => { finish(): void }[] };
    const there: Element[] = [];
    proto.getAnimations = function (this: Element) {
      return there.includes(this) ? [] : [{ finish: () => void there.push(this) }];
    };
    try {
      mount(h('div', { 'data-density': density }, h(Asker, { into: a }), h(Next)));
      act(() => {
        void a.ask!({ title: 'Leave it?', confirm: 'Leave' }).then((said) => said && show(true));
      });
      const first = q(scrims);
      there.push(first);
      await act(async () => press(yes()));
      assert.equal(count(scrims), 2, 'the other is there before the question goes');
      const second = [...dom.document.querySelectorAll(scrims)].find((el) => el !== first)!;
      assert.deepEqual([there.includes(second), first.hasAttribute('data-given')], [false, false]);
      await pass(1);
      assert.deepEqual([there.includes(second), first.hasAttribute('data-given'), second.hasAttribute('data-given')], [true, true, false]);
      await pass(CLOSE_MS);
      // One that is asked over it goes by itself.
      act(() => void a.ask!({ title: 'Now?', confirm: 'Now' }));
      const third = [...dom.document.querySelectorAll(scrims)].at(-1)!;
      await act(async () => press(no()));
      await pass(1);
      assert.equal(third.hasAttribute('data-given'), false);
    } finally {
      delete proto.getAnimations;
    }
  });

test('what asked has gone: its question and those it has waiting are answered no, and the next one’s turn comes', async () => {
  const a = { ask: null as Ask | null };
  const b = { ask: null as Ask | null };
  const log: unknown[] = [];
  const both = (one: boolean) => h('div', null, one ? h(Asker, { key: 'a', into: a }) : null, h(Asker, { key: 'b', into: b }));
  const m = mount(both(true));
  await put(a, 'One', log);
  await put(b, 'Two', log);
  await put(a, 'Three', log);
  await act(async () => m.render(both(false)));
  assert.deepEqual(log, ['One false', 'Three false']);
  assert.equal(title(), 'Two?');
  await put(a, 'Late', log);
  assert.equal(log.at(-1), 'Late false', 'and asked after it has gone, at once');
  await act(async () => press(yes()));
  assert.equal(log.at(-1), 'Two true');
});

test('a question nobody draws is answered no, with a word to who wrote it, and keeps no other waiting', async () => {
  const a = { ask: null as Ask | null };
  const b = { ask: null as Ask | null };
  const log: unknown[] = [];
  const said: string[] = [];
  const { warn } = console;
  console.warn = (word: string) => void said.push(word);
  mount(h('div', null, h(Asker, { into: a, draws: false }), h(Asker, { into: b })));
  await put(a, 'Unseen', log);
  await put(b, 'Seen', log);
  await pass(1);
  console.warn = warn;
  assert.deepEqual(log, ['Unseen false']);
  assert.match(said.join(), /useConfirm: draw/);
  assert.equal(title(), 'Seen?');
});

test('its question is drawn where it stands: the words in force there are its words', async () => {
  const a = { ask: null as Ask | null };
  mount(h(MessagesProvider, { messages: { overlays: { cancel: 'Abbrechen' } }, children: h(Asker, { into: a }) }));
  await put(a, 'One', []);
  assert.equal(no().textContent, 'Abbrechen');
});

test('what asked goes on before the question goes: the row it deletes is gone when the keyboard looks for its place', async () => {
  function Rows() {
    const [rows, setRows] = useState(['a', 'b']);
    const [askIt, question] = useConfirm();
    // A step of the application's own between the answer and what it does.
    const sure = async (id: string) => await askIt({ title: `Delete ${id}?`, confirm: 'Delete', danger: true });
    const remove = async (id: string) => {
      if (await sure(id)) setRows((all) => all.filter((x) => x !== id));
    };
    return h('ul', null, rows.map((id) => h('li', { key: id }, h('button', { type: 'button', id: `delete-${id}`, onClick: () => void remove(id) }))), question);
  }
  mount(h(Rows));
  focusByKeys(q('#delete-a'));
  await act(async () => press(q('#delete-a')));
  // As a browser runs it: what the press changes is drawn as its event ends, before what waits for the answer goes on.
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  env.IS_REACT_ACT_ENVIRONMENT = false;
  yes().dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  for (let i = 0; i < 5; i += 1) await new Promise((done) => setImmediate(done));
  env.IS_REACT_ACT_ENVIRONMENT = true;
  await pass(1);
  assert.equal(count('#delete-a'), 0);
  assert.equal(active().id, 'delete-b');
});

const DISCARD = { title: 'Discard changes?', confirm: 'Discard', danger: true };
type Written = { by: 'the hook' | 'a question closed with it' | 'a question closed after it'; where: 'inside' | 'before' | 'after' };
/** A form over the page that asks before it is left, written every way that comes to mind. */
function Form({ by, where }: Written) {
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  const [askIt, drawn] = useConfirm();
  const onClose = (): void => {
    if (by === 'the hook') void askIt(DISCARD).then((sure) => sure && setOpen(false));
    else setAsked(true);
  };
  const onAnswer = (sure: boolean): void => {
    if (sure) setOpen(false);
    if (by === 'a question closed after it') setTimeout(() => setAsked(false), 0);
    else setAsked(false);
  };
  const question = by === 'the hook' ? drawn : h(Confirm, { ...DISCARD, open: asked, onAnswer });
  return h(
    'main',
    null,
    h('button', { type: 'button', id: 'opens', onClick: () => setOpen(true) }, 'New preset'),
    where === 'before' ? question : null,
    h(Dialog, { open, title: 'New preset', onClose, children: h('div', null, h('input', { id: 'name' }), where === 'inside' ? question : null) }),
    where === 'after' ? question : null,
  );
}

test('a yes that also closes what the question was asked from, however that is written: the keyboard is on what opened that', async () => {
  for (const by of ['the hook', 'a question closed with it', 'a question closed after it'] as const) {
    for (const where of ['inside', 'before', 'after'] as const) {
      const what = `${by}, drawn ${where}`;
      const m = mount(h(Form, { by, where }));
      focusByKeys(q('#opens'));
      press(q('#opens'));
      act(() => q('#name').focus());
      await act(async () => void typeKey(active(), 'Escape'));
      assert.equal([...dom.document.querySelectorAll('[data-pu-dialog]')].length, 2, what);
      await act(async () => press([...dom.document.querySelectorAll<HTMLElement>('[data-tone="danger"]')].at(-1)!));
      await pass(1);
      // (Drawn inside, it goes with what the form holds, which stays as it was while the form closes.)
      if (where !== 'inside') assert.equal(active().id, 'opens', `${what}: at once, not in the form as it goes`);
      await pass(300);
      assert.equal(active().id, 'opens', what);
      assert.deepEqual([count('[data-pu-dialog]'), count('[inert]')], [0, 0], what);
      m.unmount();
    }
  }
});

test('the same of a library’s window, which goes without a close', async () => {
  function Library() {
    const [open, setOpen] = useState(false);
    const [askIt, question] = useConfirm();
    const foot = h('button', { type: 'button', id: 'clear', onClick: () => void askIt(DISCARD).then((sure) => sure && setOpen(false)) }, 'Clear');
    return h(
      'main',
      null,
      h('button', { type: 'button', id: 'opens', onClick: () => setOpen(true) }, 'Library'),
      h(LibraryBrowser, { open, onOpenChange: setOpen, kinds: [{ id: 'all', label: 'All' }], kind: 'all', onKind() {}, items: [], renderPicture: () => null, onAdd() {}, foot }),
      question,
    );
  }
  mount(h(Library));
  focusByKeys(q('#opens'));
  press(q('#opens'));
  act(() => q('#clear').focus());
  await act(async () => press(q('#clear')));
  await act(async () => press(yes()));
  await pass(300);
  assert.equal(active().id, 'opens');
});

const REMOVE = { title: 'Remove it?', confirm: 'Remove', danger: true };
type By = 'the list' | 'the item' | 'a question closed with it' | 'a question closed after it';
/** One that asks for itself: its question is drawn in it, and goes with it. */
function Light({ id, off, out }: { id: string; off: boolean; out(ids: readonly string[]): void }) {
  const [askIt, question] = useConfirm();
  return h(ListItem, { id, label: id, disabled: off, onRemove: () => (void askIt(REMOVE).then((sure) => sure && out([id])), false) }, question);
}
/** Lights that are asked about before they go: by `useConfirm`, or by a question of the application's own that closes as
 *  the item goes, or once a store has taken it out. */
function Lights({ by, off }: { by: By; off?: string }) {
  const [order, setOrder] = useState<readonly string[]>(['Key', 'Fill', 'Rim', 'Sun']);
  const [asked, setAsked] = useState<readonly string[] | null>(null);
  const [askIt, question] = useConfirm();
  const out = (ids: readonly string[]): void => setOrder((now) => now.filter((id) => !ids.includes(id)));
  const onRemove = (ids: readonly string[]): boolean => {
    if (by === 'the list') void askIt(REMOVE).then((sure) => sure && out(ids));
    else setAsked(ids);
    return false;
  };
  const onAnswer = (sure: boolean): void => {
    if (sure) out(asked!);
    if (sure && by === 'a question closed after it') setTimeout(() => setAsked(null), 50);
    else setAsked(null);
  };
  const items = order.map((id) => (by === 'the item' ? h(Light, { key: id, id, off: id === off, out }) : h(ListItem, { key: id, id, label: id, disabled: id === off })));
  return h('main', null, h(ListItem.List, { label: 'Lights', order, ...(by === 'the item' ? {} : { onRemove }) }, items), question, h(Confirm, { ...REMOVE, open: asked !== null, onAnswer }));
}

test('an item of a list that is asked about before it goes: a yes, and the keyboard is on the item in its place and goes on from there; a no, and it is back on the item', async () => {
  const row = (name: string) => q(`.pu-listitem__row[aria-label="${name}"]`);
  const more = (name: string) => row(name).querySelector<HTMLElement>('[aria-haspopup="menu"]')!;
  const removeLine = async (): Promise<void> => {
    await act(async () => press(q('[data-pu-line="remove"]')));
  };
  const asks: Record<string, (name: string) => Promise<void>> = {
    '⌫': async (name) => {
      await act(async () => void typeKey(row(name), 'Backspace'));
    },
    'its menu': async (name) => {
      press(more(name));
      await removeLine();
    },
    'a right click': async (name) => {
      rightClick(row(name));
      await removeLine();
    },
  };
  /** What waits for the answer has run, and the question is out of the page. */
  const answered = async (): Promise<void> => {
    await pass(60);
    await pass(200);
    await frame();
    assert.equal(count('[data-pu-dialog]'), 0);
  };
  for (const by of ['the list', 'the item', 'a question closed with it', 'a question closed after it'] as const) {
    for (const [how, remove] of Object.entries(asks)) {
      for (const [name, off, stands] of [['Fill', undefined, 'Rim'], ['Sun', undefined, 'Rim'], ['Fill', 'Rim', 'Sun']] as const) {
        const what = `${name} by ${how}, ${by}${off ? `, ${off} off` : ''}`;
        const m = mount(h(Lights, { by, ...(off ? { off } : {}) }));
        act(() => row(name).focus());
        await remove(name);
        assert.equal(title(), 'Remove it?', what);
        await act(async () => press(no()));
        await answered();
        same(active(), how === 'its menu' ? more(name) : row(name), `${what}: kept`);
        await remove(name);
        assert.equal(title(), 'Remove it?', `${what}: asked again`);
        await act(async () => press(yes()));
        await answered();
        assert.equal(count('.pu-listitem'), 3, what);
        same(active(), row(stands), `${what}: gone`);
        assert.deepEqual([...dom.document.querySelectorAll('.pu-listitem__row[tabindex="0"]')].map((el) => el.getAttribute('aria-label')), [stands], `${what}: the list’s one tab stop`);
        typeKey(active(), 'ArrowUp');
        same(active(), row(stands === 'Rim' && name === 'Sun' ? 'Fill' : 'Key'), `${what}: and on from there`);
        m.unmount();
      }
    }
  }
});
