// LibraryBrowser's things of a person's own (an item's `own`): one is given another name in its place (F2, its menu, its
// name in the details), as a layer is, and deleted (⌘ ⌫, the last line of its menu), asked about first or not. The keyboard
// never leaves the browser: it goes back to the thing, or to the one in the place of one that is gone.
import { dom } from './dom.test-helper.ts';
import { all, inView, q, said, scrollTo, quiet, tile, type } from './library-page.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LibraryBrowser, type LibraryBrowserProps, type LibraryItem } from './library-browser.ts';
import type { MenuItem } from './menu-lines.ts';
import { RenameField, type Typed } from './rename-field.ts';
import type { Commit } from './types.ts';
import { useOverlay } from './use-overlay.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

afterEach(() => {
  cleanup();
  quiet();
  mock.restoreAll();
  mock.timers.reset();
});

const FILMS: LibraryItem[] = [1, 2, 3, 4, 5].map((n) => ({ id: `f${n}`, kind: 'films', name: `Film ${n}`, about: 'A film', own: true }));
const BOXES: LibraryItem[] = [1, 2].map((n) => ({ id: `b${n}`, kind: 'boxes', name: `Box ${n}` }));

type Got = { acts: string[]; names: [string, Commit<string>][]; opens: boolean[]; /** The keys that go on past the browser, to the part that draws it. */ past: string[]; close(): void; put(films: readonly LibraryItem[]): void; ask(film: LibraryItem): void };
const got = (): Got => ({ acts: [], names: [], opens: [], past: [], close: () => {}, put: () => {}, ask: () => {} });
/** How the application deletes: at once; asked first, in the foot or in a dialog of its own; or it says nothing and is slow. */
type Asks = 'foot' | 'dialog' | 'slow';
type EditorProps = { g: Got; asks?: Asks; touch?: boolean; films?: readonly LibraryItem[]; more?: Partial<LibraryBrowserProps<LibraryItem>> };

/** An editor that keeps the names and the films. */
function Editor(props: EditorProps): ReactNode {
  const { g, asks, touch } = props;
  const [open, setOpen] = useState(true);
  const [kind, setKind] = useState('films');
  const [query, setQuery] = useState('');
  const [films, setFilms] = useState(props.films ?? FILMS);
  const [asked, setAsked] = useState<LibraryItem | null>(null);
  const question = useRef<HTMLDivElement | null>(null);
  g.close = () => act(() => setOpen(false));
  g.put = (next) => act(() => setFilms(next));
  g.ask = setAsked;
  const out = (film: LibraryItem): void => setFilms((now) => now.filter((f) => f.id !== film.id));
  useOverlay(asked !== null, question, { onClose: () => setAsked(null), modal: asks === 'dialog' });
  const ask = asked
    ? h('div', { ref: question, id: 'question' }, `Delete “${asked.name}”?`,
        h('button', { id: 'yes', type: 'button', autoFocus: true, onClick: () => { out(asked); setAsked(null); } }, 'Delete'),
        h('button', { id: 'no', type: 'button', onClick: () => setAsked(null) }, 'Keep'))
    : null;
  return h(
    'div',
    { 'data-density': touch ? 'touch' : undefined, onKeyDown: (event) => void g.past.push(event.key) },
    h('button', { id: 'opener', type: 'button' }, 'Add'),
    h(LibraryBrowser<LibraryItem>, {
      open,
      onOpenChange: (next) => { g.opens.push(next); setOpen(next); },
      kinds: [{ id: 'films', label: 'Films' }, { id: 'boxes', label: 'Boxes' }],
      kind,
      onKind: setKind,
      query,
      onQuery: setQuery,
      items: kind === 'boxes' ? BOXES : films,
      renderPicture: () => h('i'),
      onAdd: (it) => void g.acts.push(`add ${it.id}`),
      onRename: (id, commit) => {
        g.names.push([id, commit]);
        g.acts.push(`${id} is ${commit.value}`);
        setFilms((now) => now.map((f) => (f.id === id ? { ...f, name: commit.value } : f)));
      },
      onDelete: (film) => {
        g.acts.push(`delete ${film.id}`);
        if (asks === 'slow') return;
        if (!asks) return out(film);
        setAsked(film);
        return false as unknown as void;
      },
      foot: asks === 'foot' ? ask : undefined,
      ...props.more,
    }),
    asks === 'dialog' && ask ? createPortal(ask, dom.document.body as unknown as Element) : null,
  );
}
const show = (g: Got, more: Omit<EditorProps, 'g'> = {}, os = 'mac') => {
  dom.document.documentElement.setAttribute('data-os', os);
  return mount(h(Editor, { g, ...more }));
};

const active = (): Element | null => dom.document.activeElement;
const naming = (): HTMLInputElement | null => q<HTMLInputElement>('.pu-librarybrowser__naming');
const well = (id: string): HTMLElement => tile(id).querySelector<HTMLElement>('.pu-librarybrowser__well')!;
const nameOf = (id: string): string | null | undefined => tile(id).querySelector('.pu-librarybrowser__word')?.textContent;
const details = (): HTMLElement | null => q('.pu-librarybrowser__details');
const title = (): HTMLButtonElement | null => q<HTMLButtonElement>('.pu-librarybrowser__title button');
const focus = (id: string): void => act(() => tile(id).focus());
const enlarge = (id: string): void => press(tile(id).querySelector<HTMLElement>('.pu-librarybrowser__name')!);
const REMOVE = { metaKey: true };
/** The lines of the open menu, a line between them as "—". */
const lines = (): HTMLElement[] => all('[role="menu"] :is(.pu-menu__line, .pu-menu__separator)');
const word = (line: Element): string => (line.getAttribute('role') === 'separator' ? '—' : line.querySelector('.pu-menu__word')!.textContent!);
const line = (name: string): HTMLElement => lines().find((l) => word(l) === name)!;
const FORMS = [['the window', {}], ['a popover', { more: { form: 'popover' } }], ['a sheet', { touch: true }]] as const;

test('its menu has Rename after the browser’s own lines, and Delete last, in red, after a line; what is not one’s own has neither, nor has one with nobody to tell', () => {
  const mine: MenuItem[] = [{ id: 'where', label: 'Where it is used' }];
  const own = ['Add', 'Add and keep open', 'Details'];
  show(got(), { films: [FILMS[0]!, { ...FILMS[1]!, own: false }], more: { menu: () => mine } });
  rightClick(tile('f1'));
  assert.deepEqual(lines().map(word), [...own, 'Rename', '—', 'Where it is used', '—', 'Delete']);
  assert.equal(line('Delete').getAttribute('data-danger'), 'true');
  assert.deepEqual([line('Rename'), line('Delete')].map((l) => l.getAttribute('aria-keyshortcuts')), ['F2', 'Meta+Backspace']);
  typeKey(active()!, 'Escape');
  rightClick(tile('f2'));
  assert.deepEqual(lines().map(word), [...own, '—', 'Where it is used']);
  cleanup();
  const g = got();
  show(g, { more: { onRename: undefined, onDelete: undefined } as unknown as Partial<LibraryBrowserProps<LibraryItem>> });
  rightClick(tile('f1'));
  assert.deepEqual(lines().map(word), own);
  typeKey(active()!, 'Escape');
  assert.equal(typeKey(tile('f1'), 'F2').defaultPrevented, false);
  assert.equal(typeKey(tile('f1'), 'Backspace', REMOVE).defaultPrevented, false);
  assert.ok(naming() === null);
});

test('F2, or its menu’s Rename: its name is a field with the whole of it chosen; ↵ keeps it, trimmed, in one commit, and the keyboard is on its tile', () => {
  for (const [form, more] of FORMS) {
    for (const way of ['F2', 'its menu']) {
      const g = got();
      show(g, more);
      focus('f2');
      if (way === 'F2') typeKey(tile('f2'), 'F2');
      else if ('touch' in more) continue;
      else {
        rightClick(tile('f2'));
        press(line('Rename'));
      }
      const input = naming()!;
      assert.ok(input !== null && tile('f2').contains(input), `${form}, ${way}`);
      same(active(), input);
      assert.ok(tile('f2').getAttribute('aria-labelledby')!.split(' ').includes(input.id), 'its tile is still named by it');
      assert.equal(tile('f2').getAttribute('data-renaming'), 'true');
      assert.deepEqual([input.value, input.selectionStart, input.selectionEnd, input.getAttribute('aria-label')], ['Film 2', 0, 6, 'Rename']);
      assert.equal(all('.pu-librarybrowser__naming').length, 1);
      type(input, '  Waves at night ');
      typeKey(input, 'Enter');
      assert.deepEqual(g.names.map(([id, c]) => [id, c.value, c.from, c.label, c.gesture.split(':')[0]]), [['f2', 'Waves at night', 'Film 2', 'Rename', 'type']], `${form}, ${way}`);
      assert.ok(naming() === null);
      assert.equal(nameOf('f2'), 'Waves at night');
      same(active(), tile('f2'));
      assert.equal(g.acts.length, 1, 'and nothing is added');
      cleanup();
    }
  }
});

test('a key typed in it is a letter of it, and none of the browser’s or the application’s; Esc puts the name back and closes nothing, and so do an empty name and the same one', () => {
  for (const [form, more] of FORMS) {
    const g = got();
    show(g, more);
    focus('f2');
    for (const [end, name] of [['Escape', 'Other'], ['Enter', '  '], ['Enter', 'Film 2']] as const) {
      typeKey(tile('f2'), 'F2');
      assert.deepEqual(g.past.splice(0), ['F2']);
      type(naming()!, name);
      for (const letter of ['2', 'b', ' ', 'ArrowRight', 'Backspace']) assert.equal(typeKey(naming()!, letter).defaultPrevented, false, `${form}: ${letter} is the field’s`);
      typeKey(naming()!, 'Backspace', REMOVE);
      typeKey(naming()!, end);
      assert.deepEqual(g.past, [], `${form}: nor is one a shortcut of the application round it`);
      assert.ok(naming() === null, `${form}: ${end} ends it`);
      same(active(), tile('f2'));
      assert.equal(nameOf('f2'), 'Film 2');
    }
    assert.deepEqual([g.acts, g.opens, details()], [[], [], null], form);
    cleanup();
  }
});

test('left by a press elsewhere it is kept, before the press does what it does; a press on its own picture only keeps it', () => {
  for (const by of ['mouse', 'touch'] as const) {
    const g = got();
    // Under a finger these are heard, so a tap on another plays it: its own press, too, is what it is.
    show(g, by === 'mouse' ? {} : { touch: true, more: { kinds: [{ id: 'films', label: 'Films', plays: true }], onPlay: (it) => void g.acts.push(`play ${it?.id}`) } });
    const does = by === 'mouse' ? 'add' : 'play';
    focus('f2');
    typeKey(tile('f2'), 'F2');
    type(naming()!, 'Waves');
    pressWhere(well('f2'), by);
    assert.deepEqual(g.acts, ['f2 is Waves'], `${by}: its own picture`);
    assert.ok(naming() === null);
    pressWhere(well('f2'), by);
    assert.deepEqual(g.acts.splice(0), ['f2 is Waves', `${does} f2`], 'and the next press on it is one');
    typeKey(tile('f2'), 'F2');
    type(naming()!, 'Hills');
    pressWhere(well('f4'), by);
    assert.deepEqual(g.acts.slice(0, 2), ['f2 is Hills', `${does} f4`], `${by}: another`);
    assert.ok(naming() === null);
    cleanup();
  }
});

test('left for another control the keyboard stays there; the browser closed while it is typed keeps it', () => {
  const g = got();
  show(g);
  focus('f2');
  typeKey(tile('f2'), 'F2');
  type(naming()!, 'Waves');
  act(() => q('.pu-librarybrowser__field')!.focus());
  assert.deepEqual(g.acts.splice(0), ['f2 is Waves']);
  same(active(), q('.pu-librarybrowser__field'));
  assert.ok(naming() === null);
  focus('f3');
  typeKey(tile('f3'), 'F2');
  type(naming()!, 'Hills');
  return act(async () => g.close()).then(() => assert.deepEqual(g.acts, ['f3 is Hills']));
});

test('a press that takes no focus keeps it and leaves the field: typed in again it is another commit; and its kind left so, the field is not there on coming back', () => {
  const g = got();
  const to = { kind: (_: string): void => {} };
  const Foot = (): ReactNode => ['films', 'boxes', 'none'].map((k) => h('button', { key: k, id: `to-${k}`, type: 'button', onMouseDown: (event: Event) => event.preventDefault(), onClick: () => (k === 'none' ? undefined : to.kind(k)) }));
  const Kinds = (): ReactNode => {
    const [kind, setKind] = useState('films');
    to.kind = setKind;
    return h(Editor, { g, more: { kind, onKind: setKind, items: kind === 'films' ? FILMS : BOXES, foot: h(Foot) } });
  };
  dom.document.documentElement.setAttribute('data-os', 'mac');
  mount(h(Kinds));
  focus('f2');
  typeKey(tile('f2'), 'F2');
  type(naming()!, 'Waves');
  pressWhere(q('#to-none'), 'mouse');
  assert.deepEqual(g.names.splice(0).map(([, c]) => c.value), ['Waves']);
  same(active(), naming());
  type(naming()!, 'Hills');
  pressWhere(q('#to-boxes'), 'mouse');
  assert.deepEqual(g.names.map(([, c]) => c.value), ['Hills']);
  assert.ok(tile('f2') === null);
  same(active(), tile('b1'));
  pressWhere(q('#to-films'), 'mouse');
  assert.ok(tile('f2') !== null && naming() === null);
});

test('what is being typed goes on, its caret where it was and none of it told, as its tile is laid in another row: a film came or went before it, the first of its row was given its own id', async () => {
  const ways: Record<string, readonly LibraryItem[]> = {
    'one came': [{ id: 'new', kind: 'films', name: 'Just in', own: true }, ...FILMS],
    'one went': FILMS.slice(1),
    'another id': [{ ...FILMS[0]!, id: 'f1-kept' }, ...FILMS.slice(1)],
  };
  dom.document.documentElement.setAttribute('data-os', 'mac');
  for (const strict of [false, true]) {
    for (const [form, more] of FORMS) {
      for (const [way, films] of Object.entries(ways)) {
        const name = `${way}, ${form}${strict ? ', in strict mode' : ''}`;
        const g = got();
        const editor = h(Editor, { g, ...more });
        mount(strict ? h(StrictMode, null, editor) : editor);
        focus('f2');
        typeKey(tile('f2'), 'F2');
        const first = naming()!;
        assert.deepEqual([first.selectionStart, first.selectionEnd], [0, 6], `${name}: all of it is chosen`);
        type(first, 'Har');
        first.setSelectionRange(1, 2);
        await act(async () => g.put(films));
        assert.equal(first.isConnected, false, `${name}: its tile is another`);
        same(active(), naming(), `${name}: the keyboard is in the field`);
        assert.deepEqual([naming()!.value, naming()!.selectionStart, naming()!.selectionEnd, g.acts], ['Har', 1, 2, []], name);
        if (way === 'one went') pressWhere(q('.pu-librarybrowser__field')!, 'mouse');
        else {
          type(naming()!, 'Harbour ');
          typeKey(naming()!, 'Enter');
        }
        await act(async () => {});
        assert.deepEqual(g.acts, [way === 'one went' ? 'f2 is Har' : 'f2 is Harbour'], `${name}: kept once`);
        cleanup();
      }
    }
  }
});

test('what is typed goes on in a field of the same thing and of no other: taken away for another thing’s, it is kept', async () => {
  const told: string[] = [];
  const goesOn: { current: Typed | null } = { current: null };
  const one = (of: string, key = of): ReactNode => h(RenameField, { key, className: 'pu-librarybrowser__naming', name: of, label: 'Rename', of, goesOn, onEnd: (name) => void told.push(`${of} is ${name}`) });
  const m = mount(one('a'));
  type(naming()!, 'typed');
  m.render(one('a', 'its new row'));
  await act(async () => {});
  assert.deepEqual([naming()!.value, told], ['typed', []]);
  m.render(one('b'));
  await act(async () => {});
  assert.deepEqual([naming()!.value, told, goesOn.current], ['b', ['a is typed'], null]);
});

test('one name’s end leaves the other’s field alone: F2 told to another tile while the first is still typed', async () => {
  const g = got();
  show(g);
  focus('f2');
  typeKey(tile('f2'), 'F2');
  type(naming()!, 'Harbour');
  typeKey(tile('f4'), 'F2');
  await act(async () => {});
  assert.deepEqual([g.acts, naming()?.value], [['f2 is Harbour'], 'Film 4']);
});

test('with nothing typed it is left as it is now, whatever name it was given meanwhile; what was typed is its name all the same', () => {
  const others = FILMS.map((film) => (film.id === 'f2' ? { ...film, name: 'Quay' } : film));
  for (const way of ['↵', 'a press elsewhere', 'another tile'] as const) {
    for (const typed of [false, true]) {
      const g = got();
      show(g);
      focus('f2');
      typeKey(tile('f2'), 'F2');
      if (typed) type(naming()!, 'Harbour');
      g.put(others);
      if (way === '↵') typeKey(naming()!, 'Enter');
      else if (way === 'another tile') focus('f4');
      else pressWhere(q('.pu-librarybrowser__field')!, 'mouse');
      assert.deepEqual([g.acts, naming() === null], [typed ? ['f2 is Harbour'] : [], true], `${way}, ${typed}`);
      assert.equal(nameOf('f2'), typed ? 'Harbour' : 'Quay');
      cleanup();
    }
  }
});

test('⇥ from it keeps it and stays in the browser: with nothing after it, it goes round to the first control', () => {
  for (const [form, more] of FORMS) {
    const g = got();
    show(g, more);
    focus('f2');
    typeKey(tile('f2'), 'F2');
    type(naming()!, 'Harbour');
    const tab = typeKey(naming()!, 'Tab');
    assert.deepEqual([tab.defaultPrevented, g.acts], [true, ['f2 is Harbour']], form);
    assert.ok(active() !== null && q('.pu-librarybrowser__body')!.closest('[role="dialog"]')!.contains(active()), `${form}: the keyboard is in it`);
    assert.deepEqual(g.opens, [], form);
    cleanup();
  }
});

test('its name is seen as it is typed: a tile under the edge, or scrolled away, is brought into view by F2 and by its menu', () => {
  const many = Array.from({ length: 90 }, (_, i): LibraryItem => ({ id: `f${i + 1}`, kind: 'films', name: `Film ${i + 1}`, own: true }));
  for (const way of ['F2', 'its menu']) {
    const g = got();
    show(g, { films: many });
    focus('f1');
    scrollTo(way === 'F2' ? 900 : 60);
    assert.equal(inView('f1'), false);
    if (way === 'F2') typeKey(tile('f1'), 'F2');
    else {
      rightClick(tile('f1'));
      press(line('Rename'));
    }
    assert.ok(naming() !== null && inView('f1'), way);
    cleanup();
  }
});

test('a press that began while its name was typed and made no click does not stand in the way of a screen reader’s', () => {
  const g = got();
  show(g);
  focus('f2');
  typeKey(tile('f2'), 'F2');
  fire(well('f2'), new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, button: 0 }));
  typeKey(naming()!, 'Escape');
  act(() => well('f2').click());
  assert.deepEqual(g.acts, ['add f2']);
});

test('a hold and a right click in the field are the field’s', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  show(got(), { touch: true });
  focus('f2');
  typeKey(tile('f2'), 'F2');
  fire(naming()!, new dom.PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, button: 0, isPrimary: true }));
  act(() => mock.timers.tick(1000));
  assert.equal(rightClick(naming()!).defaultPrevented, false);
  assert.ok(q('[role="menu"]') === null && naming() !== null);
});

test('in its details its name is a button: pressed, or F2 on the page, it is typed there, and the page is named by it', () => {
  for (const touch of [false, true]) {
    const g = got();
    show(g, { touch });
    if (touch) press(well('f2'));
    else enlarge('f2');
    assert.deepEqual([title()!.textContent, title()!.closest('[role=heading]') !== null], ['Film 2', true]);
    for (const [way, name] of [['a press', 'Waves'], ['F2', 'Hills']] as const) {
      if (way === 'a press') pressWhere(title()!, touch ? 'touch' : 'mouse');
      else typeKey(details()!, 'F2');
      same(active(), naming());
      assert.equal(all('.pu-librarybrowser__naming').length, 1, 'its tile, which is hidden, has none');
      type(naming()!, name);
      typeKey(naming()!, 'Enter');
      assert.deepEqual([g.acts.splice(0), title()!.textContent, details()!.getAttribute('aria-label')], [[`f2 is ${name}`], name, name], way);
      same(active(), details(), `${way}: the page has the keyboard again`);
    }
    // From the keyboard, on the name itself: it is there again at the end.
    act(() => title()!.focus());
    act(() => title()!.click());
    typeKey(naming()!, 'Escape');
    assert.ok(details() !== null && naming() === null);
    same(active(), title());
    act(() => details()!.focus());
    typeKey(details()!, 'F2');
    typeKey(naming()!, 'Escape');
    same(active(), details(), 'and begun on the page after that, the page has it');
    act(() => title()!.click());
    act(() => q('.pu-librarybrowser__detailsfoot button')!.focus());
    assert.ok(naming() === null);
    same(active(), q('.pu-librarybrowser__detailsfoot button'), 'left for another control, the keyboard stays there');
    typeKey(details()!, 'Escape');
    assert.ok(details() === null);
    cleanup();
  }
  show(got(), { films: [{ ...FILMS[0]!, own: false }] });
  enlarge('f1');
  assert.deepEqual([title(), q('.pu-librarybrowser__title')!.textContent], [null, 'Film 1'], 'what is not one’s own has a plain title');
  assert.equal(typeKey(details()!, 'F2').defaultPrevented, false);
});

test('⌘ ⌫ deletes the one in hand, and the keyboard is on the next, for the last on the one before; held it is one act; a letter’s key in the search is the search’s', () => {
  const g = got();
  show(g);
  assert.equal(typeKey(q('.pu-librarybrowser__field')!, 'Backspace', REMOVE).defaultPrevented, false);
  focus('f3');
  for (const more of [{}, { metaKey: true, altKey: true }, { metaKey: true, shiftKey: true }]) typeKey(tile('f3'), 'Backspace', more);
  assert.deepEqual(g.acts, []);
  typeKey(tile('f3'), 'Backspace', REMOVE);
  assert.deepEqual([g.acts, tile('f3')], [['delete f3'], null]);
  same(active(), tile('f4'));
  const held = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Backspace', metaKey: true, repeat: true });
  fire(tile('f4'), held);
  assert.deepEqual([g.acts.length, held.defaultPrevented], [1, true], 'held, it deletes no more');
  focus('f5');
  typeKey(tile('f5'), 'Backspace', REMOVE);
  same(active(), tile('f4'), 'the last: the one before');
  for (const id of ['f4', 'f2', 'f1']) {
    focus(id);
    typeKey(tile(id), 'Backspace', REMOVE);
  }
  same(active(), q('[role="grid"]'), 'the last of all: the grid keeps the keyboard');
  assert.deepEqual([g.opens, all('[data-item]').length], [[], 0]);
  cleanup();
  const w = got();
  show(w, {}, 'windows');
  focus('f1');
  typeKey(tile('f1'), 'Backspace', REMOVE);
  fire(tile('f1'), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Backspace', ctrlKey: true }));
  assert.deepEqual(w.acts, ['delete f1'], 'Ctrl Backspace elsewhere');
});

test('deleted from its details, by ⌘ ⌫ on the page alone, they close and the keyboard is on the one in its place', () => {
  for (const touch of [false, true]) {
    const g = got();
    show(g, { touch });
    if (touch) press(well('f2'));
    else enlarge('f2');
    typeKey(q('.pu-librarybrowser__detailsfoot button')!, 'Backspace', REMOVE);
    assert.deepEqual(g.acts, [], 'not from the foot');
    typeKey(details()!, 'Backspace', REMOVE);
    assert.deepEqual([g.acts, details()], [['delete f2'], null]);
    same(active(), tile('f3'));
    cleanup();
  }
});

test('in what the application draws in its details, its picture and what it puts under the words, F2 and ⌘ ⌫ are not the browser’s; on the page’s own buttons they are', () => {
  const g = got();
  const one = (id: string) => () => h('button', { id, type: 'button' }, id);
  show(g, { more: { renderDetails: one('before'), renderMore: one('look') } });
  enlarge('f2');
  for (const id of ['#before', '#look']) {
    act(() => q(id)!.focus());
    assert.deepEqual([typeKey(q(id)!, 'F2').defaultPrevented, naming() === null, typeKey(q(id)!, 'Backspace', REMOVE).defaultPrevented], [false, true, false], id);
  }
  assert.deepEqual(g.acts, []);
  act(() => title()!.focus());
  typeKey(title()!, 'F2');
  assert.ok(naming() !== null, 'on its name');
  typeKey(naming()!, 'Escape');
  const back = q('.pu-librarybrowser__detailshead button')!;
  act(() => back.focus());
  typeKey(back, 'Backspace', REMOVE);
  assert.deepEqual(g.acts, ['delete f2'], 'on Back');
});

test('from its menu, at a desk and under a finger, the keyboard goes to the one in its place, however late the application is', () => {
  const g = got();
  show(g);
  focus('f2');
  rightClick(tile('f2'));
  press(line('Delete'));
  assert.deepEqual(g.acts, ['delete f2']);
  assert.ok(q('[role="menu"]') === null);
  same(active(), tile('f3'));
  cleanup();

  mock.timers.enable({ apis: ['setTimeout'] });
  for (const slow of [false, true]) {
    const t = got();
    show(t, { touch: true, ...(slow ? { asks: 'slow' as const } : {}) });
    // A finger's hold: the tile has not had the keyboard.
    rightClick(tile('f5'));
    const last = all('.pu-sheetmenu__line').at(-1)!;
    assert.equal(last.querySelector('.pu-sheetmenu__word')!.textContent, 'Delete');
    press(last);
    act(() => mock.timers.tick(1000));
    assert.deepEqual(t.acts, ['delete f5']);
    if (slow) {
      same(active(), tile('f5'));
      t.put(FILMS.slice(0, 4));
    }
    same(active(), tile('f4'), slow ? 'gone late' : 'gone at once');
    cleanup();
  }
});

test('answered `false` it is kept, the keyboard on it, and it may be asked for again at once; with no answer not for 400 ms, but another may', () => {
  const clock = { now: 5000 };
  mock.method(performance, 'now', () => clock.now);
  const g = got();
  show(g, { more: { onDelete: (film) => { g.acts.push(film.id); return false as unknown as void; } } });
  focus('f2');
  typeKey(tile('f2'), 'Backspace', REMOVE);
  typeKey(tile('f2'), 'Backspace', REMOVE);
  assert.deepEqual(g.acts, ['f2', 'f2']);
  same(active(), tile('f2'));
  cleanup();
  const slow = got();
  show(slow, { asks: 'slow' });
  focus('f2');
  typeKey(tile('f2'), 'Backspace', REMOVE);
  clock.now += 399;
  typeKey(tile('f2'), 'Backspace', REMOVE);
  assert.deepEqual(slow.acts, ['delete f2']);
  same(active(), tile('f2'), 'it is still there, and has it');
  focus('f3');
  typeKey(tile('f3'), 'Backspace', REMOVE);
  assert.deepEqual(slow.acts.splice(0), ['delete f2', 'delete f3']);
  clock.now += 400;
  typeKey(tile('f3'), 'Backspace', REMOVE);
  assert.deepEqual(slow.acts, ['delete f3']);
  slow.put(FILMS.filter((f) => f.id !== 'f3'));
  same(active(), tile('f4'), 'gone late, all the same');
});

test('asked about first, in the foot or in a dialog, from the grid or the details, by its key or its menu: Esc and Keep leave the keyboard where it was; deleted, it is on the one in its place, and the browser stays', async () => {
  for (const asks of ['foot', 'dialog'] as const) {
    for (const from of ['the grid', 'its menu', 'its details'] as const) {
      const name = `${asks}, ${from}`;
      const g = got();
      show(g, { asks });
      const ask = (): void => {
        if (from === 'its menu') {
          rightClick(tile('f2'));
          press(line('Delete'));
        } else typeKey(from === 'the grid' ? tile('f2') : details()!, 'Backspace', REMOVE);
        same(active(), q('#yes'), `${name}: the question has the keyboard`);
        // What stands beside a question in the foot does nothing meanwhile, and by this it is not drawn.
        const end = q(`.pu-librarybrowser__${from === 'its details' ? 'detailsfoot' : 'keys'}`)!;
        if (asks === 'foot') assert.ok(end.parentElement!.classList.contains('pu-librarybrowser__foot') && end.hasAttribute('inert'), name);
      };
      // A dialog gives it back once it has left the page.
      const answer = (how: () => void): Promise<void> => act(async () => how());
      focus('f2');
      if (from === 'its details') enlarge('f2');
      for (const keep of ['Esc', 'Keep']) {
        ask();
        await answer(() => (keep === 'Keep' ? q('#no')!.click() : void q('#yes')!.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' }))));
        assert.ok(q('#question') === null, `${name}: ${keep}`);
        same(active(), from === 'its details' ? details() : tile('f2'), `${name}: ${keep}, and it has the keyboard again`);
      }
      ask();
      await answer(() => q('#yes')!.click());
      assert.deepEqual([tile('f2'), details(), q('#question'), g.opens], [null, null, null, []], name);
      same(active(), tile('f3'), `${name}: the one in its place`);
      cleanup();
    }
  }
});

test('a question opened by a button of its details that is gone by its end gives the keyboard to the page of details', async () => {
  const g = got();
  show(g, { asks: 'dialog', more: { actions: (film) => (film.facts ? [] : [{ id: 'cut', label: 'Cut it', onSelect: () => g.ask(film) }]) } });
  enlarge('f2');
  const cut = all('.pu-librarybrowser__detailsfoot button').find((b) => b.textContent === 'Cut it')!;
  act(() => cut.focus());
  press(cut);
  same(active(), q('#yes'));
  g.put(FILMS.map((f) => ({ ...f, facts: '12 s' })));
  assert.equal(cut.isConnected, false);
  await act(async () => q('#no')!.click());
  same(active(), details());
});

test('a name kept is said, as one of a layer is', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  show(got());
  focus('f1');
  typeKey(tile('f1'), 'F2');
  type(naming()!, 'Waves');
  typeKey(naming()!, 'Enter');
  act(() => mock.timers.tick(100));
  assert.equal(said(), 'Waves');
});
