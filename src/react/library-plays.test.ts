// LibraryBrowser's things that are heard before they are added (a kind's `plays`): a press plays one and nothing else, a
// second stops it, one at a time; each has an Add of its own in every view and under a finger; the space bar plays, ↵ adds
// and ⇧ Space shows the details; and quiet is asked for, once, as what is heard goes out of reach. The browser makes no
// sound: the application says which one is heard, at once or late.
import { dom } from './dom.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { cleanup, fire, mount, press, rightClick, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import { LibraryBrowser, type LibraryAnswer, type LibraryBrowserProps, type LibraryItem, type LibraryKind } from './library-browser.ts';
import { TextField } from './text-field.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

afterEach(() => {
  cleanup();
  mock.timers.reset();
});

const KINDS: LibraryKind[] = [
  { id: 'hums', label: 'Hums', plays: true, groups: [{ id: 'all', label: 'All' }, { id: 'calm', label: 'Calm' }], filters: [{ id: 'long', label: 'How long', options: [{ id: 'any', label: 'Any' }, { id: 'short', label: 'Short' }] }] },
  { id: 'boxes', label: 'Boxes' },
];
const HUMS: LibraryItem[] = Array.from({ length: 8 }, (_, i) => ({ id: `h${i + 1}`, kind: 'hums', name: `Hum ${i + 1}`, about: 'A low hum', facts: '0:04' }));
const BOXES: LibraryItem[] = Array.from({ length: 4 }, (_, i) => ({ id: `b${i + 1}`, kind: 'boxes', name: `Box ${i + 1}` }));

type Got = { asked: (string | null)[]; added: [string, boolean][]; drawn: Map<string, boolean>; end(): void; starts(id: string): void };
const got = (): Got => ({ asked: [], added: [], drawn: new Map(), end: () => {}, starts: () => {} });

type More = Partial<LibraryBrowserProps<LibraryItem>>;
/** An editor that plays what it is asked to: at once, or (`slow`) never says that it does. */
function Editor(props: { g: Got; more?: More; touch?: boolean; slow?: boolean; answer?: unknown; startKind?: string; startOpen?: boolean }): ReactNode {
  const { g } = props;
  const [open, setOpen] = useState(props.startOpen ?? true);
  const [kind, setKind] = useState(props.startKind ?? 'hums');
  const [playing, setPlaying] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  g.end = () => act(() => setPlaying(null));
  g.starts = (id) => act(() => setPlaying(id));
  return h(
    'div',
    props.touch ? { 'data-density': 'touch' } : null,
    h(LibraryBrowser<LibraryItem>, {
      open,
      onOpenChange: setOpen,
      kinds: KINDS,
      kind,
      onKind: setKind,
      query,
      onQuery: setQuery,
      items: query ? [...HUMS, ...BOXES] : kind === 'hums' ? HUMS : BOXES,
      renderPicture: (it, state) => {
        g.drawn.set(state.large ? `${it.id}, large` : it.id, state.playing);
        return h('i');
      },
      playing,
      onPlay: (it) => {
        g.asked.push(it?.id ?? null);
        if (!props.slow) setPlaying(it?.id ?? null);
      },
      onAdd: (it, keepOpen) => {
        g.added.push([it.id, keepOpen]);
        if (props.answer === false) return false;
        if (!keepOpen) setOpen(false);
      },
      onBookmark: () => {},
      ...props.more,
    }),
  );
}

const q = (selector: string): HTMLElement | null => dom.document.querySelector<HTMLElement>(selector);
const all = (selector: string): HTMLElement[] => Array.from(dom.document.querySelectorAll<HTMLElement>(selector));
const tile = (id: string): HTMLElement => q(`[data-item="${id}"]`)!;
const well = (id: string): HTMLElement => tile(id).querySelector<HTMLElement>('.pu-librarybrowser__well')!;
const take = (id: string): HTMLElement | null => tile(id).querySelector<HTMLElement>('.pu-librarybrowser__take');
const details = (): HTMLElement | null => q('.pu-librarybrowser__details');
const heardNow = (): string[] => all('[data-item][data-playing]').map((t) => t.getAttribute('data-item')!);
const field = (): HTMLInputElement => q('.pu-librarybrowser__field') as HTMLInputElement;
const keyOn = (el: Element, key: string, more: Record<string, unknown> = {}): void => void act(() => {
  (el as HTMLElement).focus();
  typeKey(el, key, more);
});
const type = (words: string): void => void act(() => {
  const set = Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!;
  set.call(field(), words);
  field().dispatchEvent(new dom.Event('input', { bubbles: true }));
});

test('a press on a thing that is heard plays it and adds nothing, a second stops it, and a press on another plays that one alone: with a mouse and under a finger', () => {
  for (const touch of [false, true]) {
    const g = got();
    mount(h(Editor, { g, touch }));
    press(well('h1'));
    assert.deepEqual(g.asked, ['h1']);
    assert.deepEqual(heardNow(), ['h1'], 'the tile says that it is heard');
    assert.equal(g.drawn.get('h1'), true, 'and its picture is told');
    assert.equal(g.drawn.get('h2'), false);
    press(well('h2'));
    assert.deepEqual(g.asked, ['h1', 'h2'], 'one at a time: nothing asks for quiet between them');
    assert.deepEqual(heardNow(), ['h2']);
    assert.equal(g.drawn.get('h1'), false);
    press(well('h2'));
    assert.deepEqual(g.asked, ['h1', 'h2', null]);
    assert.deepEqual(heardNow(), []);
    assert.ok(details() === null, 'nor does a tap show its details');
    assert.deepEqual(g.added, []);
    cleanup();
  }
});

test('its sign says what a press does: Listen, and Stop while it is heard; a screen reader is told so of the tile', () => {
  const g = got();
  mount(h(Editor, { g }));
  const told = () => tile('h1').getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent).join(', ');
  const sign = () => well('h1').querySelector('.pu-librarybrowser__hear path')!.getAttribute('d');
  const listen = sign();
  assert.equal(told(), 'Listen, A low hum');
  press(well('h1'));
  assert.equal(told(), 'Stop, A low hum');
  assert.notEqual(sign(), listen);
  typeKey(tile('h1'), 'Escape');
});

test('beside its Add in a narrow tile, a popover’s and under a finger, its facts begin the second line, so its name has the whole of the first; at a desk and in a row they end the first', () => {
  const of = (part: string): string | undefined => tile('h1').querySelector(`.pu-librarybrowser__${part}`)?.textContent;
  const told = (): string => tile('h1').getAttribute('aria-describedby')!.split(' ').map((id) => dom.document.getElementById(id)?.textContent).join(', ');
  const narrow: { more?: More; touch?: boolean; about?: string }[] = [{ more: { form: 'popover' } }, { touch: true }, { touch: true, more: { form: 'popover' } }, { touch: true, more: { view: 'dense' }, about: '0:04 ' }];
  for (const { about = '0:04 A low hum', ...where } of narrow) {
    mount(h(Editor, { g: got(), ...where }));
    assert.deepEqual([of('line'), of('about')], ['Hum 1', about], JSON.stringify(where));
    if (about.length > 5) assert.equal(told(), `Listen, ${about}`);
    cleanup();
  }
  for (const where of [{}, { more: { view: 'dense' } }, { more: { view: 'list' } }, { touch: true, more: { view: 'list' } }] as const) {
    mount(h(Editor, { g: got(), ...where }));
    assert.equal(of('end')!.slice(0, 4), '0:04', JSON.stringify(where));
    assert.ok(!(of('about') ?? '').includes('0:04'));
    cleanup();
  }
  // One that is not heard keeps them at the end of its name, whatever it is under; one that says nothing in short has no line for it.
  mount(h(Editor, { g: got(), touch: true, more: { items: [{ ...HUMS[0]!, kind: 'boxes' }], kind: 'boxes' } }));
  assert.deepEqual([of('end'), of('about')], ['0:04', 'A low hum']);
  cleanup();
  mount(h(Editor, { g: got(), touch: true, more: { items: [{ id: 'h1', kind: 'hums', name: 'Hum 1' }] } }));
  assert.equal(of('about'), undefined);
});

test('its Add is its own, drawn in every view, in the popover and under a finger, and adds it without a sound; a thing that is seen has none', () => {
  const views: { more?: More; touch?: boolean }[] = [{}, { more: { view: 'dense' } }, { more: { view: 'list' } }, { more: { form: 'popover' } }, { touch: true }, { touch: true, more: { view: 'list' } }, { touch: true, more: { form: 'popover' } }];
  for (const { more, touch = false } of views) {
    const g = got();
    const where = JSON.stringify({ ...more, touch });
    mount(h(Editor, { g, touch, more: { ...more, onOpenChange: () => {} } }));
    for (const t of all('[data-item]')) assert.equal(t.querySelectorAll('.pu-librarybrowser__take').length, 1, `${where}: each has its own`);
    const add = take('h3')!;
    assert.equal(add.getAttribute('aria-label') ?? add.textContent, 'Add', where);
    press(add);
    assert.deepEqual(g.added, [['h3', false]], where);
    assert.deepEqual(g.asked, [], where);
    assert.equal(tile('h3')?.querySelectorAll('.pu-librarybrowser__acts [class*="take"]').length ?? 0, 0, where);
    cleanup();
  }
  const g = got();
  mount(h(Editor, { g, startKind: 'boxes' }));
  assert.ok(take('b1') === null && tile('b1').querySelector('.pu-librarybrowser__hear') === null);
  press(tile('b1'));
  assert.deepEqual([g.added, g.asked], [[['b1', false]], []], 'a press on it adds it, as before');
});

test('a tile with no button under the pointer has no place for one, so its facts stay: one that is heard, and any in a dense grid, where nothing is bookmarked', () => {
  const none = undefined as unknown as () => void;
  const places = (kind: string, more: More): boolean[] => {
    mount(h(Editor, { g: got(), startKind: kind, more }));
    const has = [tile('h1'), tile('b1')].filter(Boolean).map((t) => t.querySelector('.pu-librarybrowser__acts') !== null);
    cleanup();
    return has;
  };
  for (const view of ['large', 'dense', 'list'] as const) {
    assert.deepEqual(places('hums', { view }), [true], `${view}, with a bookmark`);
    assert.deepEqual(places('hums', { view, onBookmark: none }), [false], `${view}, with none`);
    assert.deepEqual(places('boxes', { view, onBookmark: none }), [view !== 'dense'], `${view}: a thing that is seen has its Add there, but in a dense grid`);
  }
});

test('by the keys: the space bar plays and stops, held once; ↵ adds and ⇧ ↵ adds and stays; ⇧ Space shows the details, and there Space plays, ↵ adds, ⇧ Space and Esc go back', () => {
  const g = got();
  mount(h(Editor, { g }));
  keyOn(tile('h2'), ' ');
  fire(tile('h2'), new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ', repeat: true }));
  assert.deepEqual(g.asked, ['h2']);
  typeKey(tile('h2'), ' ');
  assert.deepEqual(g.asked, ['h2', null]);
  assert.ok(details() === null);

  typeKey(tile('h2'), ' ', { shiftKey: true });
  assert.ok(details() !== null, '⇧ Space: its details');
  assert.deepEqual(g.asked, ['h2', null]);
  typeKey(details()!, ' ');
  assert.deepEqual(g.asked, ['h2', null, 'h2']);
  assert.equal(g.drawn.get('h2, large'), true);
  assert.ok(details() !== null, 'Space there plays it, and does not go back');
  typeKey(details()!, ' ', { shiftKey: true });
  assert.ok(details() === null);
  assert.equal(dom.document.activeElement?.getAttribute('data-item'), 'h2');
  assert.deepEqual(heardNow(), ['h2'], 'what is heard goes on through its details and back');

  typeKey(tile('h2'), 'Enter', { shiftKey: true });
  assert.deepEqual(g.added, [['h2', true]]);
  assert.deepEqual(g.asked.at(-1), null, 'added, it stops');
  typeKey(tile('h2'), ' ', { shiftKey: true });
  typeKey(details()!, 'Enter');
  assert.deepEqual(g.added, [['h2', true], ['h2', false]]);
});

test('a thing that is seen keeps its keys: Space its details and back, with ⇧ or without', () => {
  const g = got();
  mount(h(Editor, { g, startKind: 'boxes' }));
  for (const shiftKey of [false, true]) {
    keyOn(tile('b2'), ' ', { shiftKey });
    assert.ok(details() !== null);
    typeKey(details()!, ' ', { shiftKey });
    assert.ok(details() === null);
  }
  assert.deepEqual(g.asked, []);
});

test('in its details a press on the picture’s button plays it and leaves the keyboard where it is, so ↵ still adds', () => {
  for (const touch of [false, true]) {
    const g = got();
    mount(h(Editor, { g, touch }));
    press(tile('h1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
    const button = () => details()!.querySelector<HTMLElement>('button.pu-librarybrowser__hear')!;
    assert.equal(button().getAttribute('aria-label'), 'Listen');
    same(dom.document.activeElement, details());
    const down = new dom.MouseEvent('mousedown', { bubbles: true, cancelable: true });
    fire(button(), down);
    assert.ok(down.defaultPrevented, 'a browser gives a button the focus of its own accord');
    press(button());
    assert.deepEqual(g.asked, ['h1']);
    assert.equal(button().getAttribute('aria-label'), 'Stop');
    assert.ok(details()!.hasAttribute('data-playing'), 'its sign is in the accent, as on its tile');
    same(dom.document.activeElement, details());
    press(button());
    assert.deepEqual(g.asked, ['h1', null]);
    assert.ok(!details()!.hasAttribute('data-playing'));
    typeKey(details()!, 'Enter');
    assert.deepEqual(g.added, [['h1', false]]);
    cleanup();
  }
});

test('the first line of its menu is Listen, then Stop, and its Details say their key; the foot says what the space bar does to the tile in hand', () => {
  const g = got();
  mount(h(Editor, { g }));
  const lines = () => all('.pu-menu__line').map((line) => [line.querySelector('.pu-menu__word')!.textContent, line.getAttribute('aria-keyshortcuts')]);
  const foot = () => q('.pu-librarybrowser__keys')!.textContent!;
  assert.match(foot(), /Listen/);
  rightClick(tile('h1'));
  assert.deepEqual(lines().slice(0, 4), [['Listen', 'Space'], ['Add', 'Enter'], ['Add and keep open', 'Shift+Enter'], ['Details', 'Shift+Space']]);
  press(all('.pu-menu__line')[0]!);
  assert.deepEqual(g.asked, ['h1']);
  keyOn(tile('h1'), 'Shift');
  assert.match(foot(), /Stop/);
  rightClick(tile('h1'));
  assert.equal(lines()[0]![0], 'Stop');
  press(all('.pu-menu__line')[0]!);
  assert.deepEqual(g.asked, ['h1', null]);
  type('box');
  assert.match(foot(), /Details/, 'of a thing that is seen, as before');
  rightClick(tile('b1'));
  assert.deepEqual(lines()[0], ['Add', 'Enter']);
});

test('quiet is asked for, once, as another kind, group, filter or search is shown, as the browser closes or is taken away, and as a thing is added; not for a thing that was not added', () => {
  const chip = (words: string) => all('.pu-chips [role="radio"]').find((c) => c.textContent!.startsWith(words))!;
  const ways: Record<string, (m: ReturnType<typeof mount>) => void> = {
    'another kind': () => press(all('.pu-librarybrowser__kind')[1]!),
    'its key': () => typeKey(tile('h1'), '2'),
    'another group': () => press(chip('Calm')),
    'another option of a filter': () => press(chip('Short')),
    'a search': () => type('h'),
    'Close': () => press(q('[aria-label="Close"]')!),
    'taken away': (m) => m.render(null),
    'another one added': () => press(take('h2')!),
    '↵': () => keyOn(tile('h1'), 'Enter'),
    'added, and kept open': () => keyOn(tile('h1'), 'Enter', { shiftKey: true }),
  };
  for (const [way, go] of Object.entries(ways)) {
    for (const slow of [false, true]) {
      const g = got();
      const m = mount(h(Editor, { g, slow }));
      press(well('h1'));
      go(m);
      assert.deepEqual(g.asked, ['h1', null], `${way}${slow ? ', asked for and not yet said to be heard' : ''}`);
      cleanup();
      assert.deepEqual(g.asked, ['h1', null], `${way}: once`);
    }
    const g = got();
    const m = mount(h(Editor, { g }));
    go(m);
    assert.deepEqual(g.asked, [], `${way}: nothing is asked where nothing is heard`);
    press(q('[data-item]') ? well(q('[data-item]')!.getAttribute('data-item')!) : dom.document.body);
    cleanup();
  }
  const g = got();
  mount(h(Editor, { g, answer: false }));
  press(well('h1'));
  press(take('h1')!);
  assert.deepEqual([g.asked, g.added.length], [['h1'], 1], 'what was not added goes on');
  assert.deepEqual(heardNow(), ['h1']);
});

test('added late, what is heard goes on until it was added; what was asked for in the meantime goes on after it, and so does what was not added', async () => {
  const cases: readonly (readonly [string, readonly (string | null)[], unknown?])[] = [
    ['h1 add', ['h1', null]],
    ['h1 add', ['h1'], false],
    ['h1 add', ['h1'], { whyNot: 'The layer is locked' }],
    ['h1 add h2', ['h1', 'h2']],
    ['add h1', ['h1']],
    ['h1 add h1 h1', ['h1', null, 'h1']],
    ['slow h1 add', ['h1', null]],
    ['slow h1 add starts', ['h1', null]],
    ['slow h1 add h2 starts', ['h1', 'h2']],
  ];
  let at = 0;
  for (const [steps, asked, answer] of cases) {
    const g = got();
    let give = (_: unknown): void => {};
    mount(h(Editor, { g, slow: steps.startsWith('slow'), more: { onAdd: () => new Promise<LibraryAnswer>((resolve) => (give = resolve as typeof give)) } }));
    for (const step of steps.split(' ')) {
      if (step === 'add') press(take('h1')!);
      else if (step === 'starts') g.starts('h1');
      else if (step !== 'slow') press(well(step), { clientX: (at += 40) });
    }
    assert.equal(g.asked.filter((it) => it === null).length, steps.endsWith('h1 h1') ? 1 : 0, `${steps}: not before the answer`);
    await act(async () => give(answer));
    assert.deepEqual(g.asked, asked, `${steps}, then ${JSON.stringify(answer)}`);
    cleanup();
  }
});

test('one asked for while another is heard is still to come as that one falls silent, or before a word of it: quiet is asked for as it goes out of reach', () => {
  const ways: Record<string, (m: ReturnType<typeof mount>, again: (more: More) => ReactNode) => void> = {
    'another kind': () => press(all('.pu-librarybrowser__kind')[1]!),
    Close: () => press(q('[aria-label="Close"]')!),
    'taken away': (m) => m.render(null),
    'its thing is gone': (m, again) => m.render(again({ items: HUMS.filter((it) => it.id !== 'h2') })),
  };
  for (const [way, go] of Object.entries(ways)) {
    for (const silent of [true, false]) {
      const g = got();
      const again = (more: More): ReactNode => h(Editor, { g, slow: true, more });
      const m = mount(again({}));
      press(well('h1'));
      g.starts('h1');
      press(well('h2'), { clientX: 40 });
      // An audio element is paused, and says so, before the next one has loaded.
      if (silent) g.end();
      assert.deepEqual(g.asked, ['h1', 'h2'], way);
      go(m, again);
      assert.deepEqual(g.asked, ['h1', 'h2', null], `${way}${silent ? ', the first silent by then' : ''}`);
      cleanup();
    }
  }
});

test('the page of one thing has no sound of another: quiet is asked for as it opens, and not for its own', () => {
  const g = got();
  mount(h(Editor, { g }));
  press(well('h1'));
  typeKey(tile('h1'), ' ', { shiftKey: true });
  assert.deepEqual([g.asked, g.drawn.get('h1, large')], [['h1'], true]);
  typeKey(dom.document.activeElement!, 'Escape');
  press(tile('h2').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  assert.deepEqual([g.asked, g.drawn.get('h2, large')], [['h1', null], false]);
  typeKey(dom.document.activeElement!, 'Escape');
  press(tile('h3').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
  assert.deepEqual(g.asked, ['h1', null], 'with nothing heard, nothing is asked for');
});

test('a second press before the application says that it is heard stops it, a third plays it again: by a mouse and by the space bar', () => {
  for (const by of ['a mouse', 'Space']) {
    const g = got();
    mount(h(Editor, { g, slow: true }));
    const go = (id: string): void => (by === 'Space' ? keyOn(tile(id), ' ') : press(well(id)));
    for (const id of ['h1', 'h1', 'h1', 'h2', 'h2']) go(id);
    assert.deepEqual(g.asked, ['h1', null, 'h1', 'h2', null], by);
    cleanup();
  }
});

test('ended by itself, it asks for nothing; and what the application plays with another kind is for that kind', () => {
  const g = got();
  mount(h(Editor, { g }));
  press(well('h1'));
  g.end();
  assert.deepEqual(heardNow(), []);
  press(all('.pu-librarybrowser__kind')[1]!);
  assert.deepEqual(g.asked, ['h1']);
  cleanup();

  const asked: (string | null)[] = [];
  const tree = (kind: string, playing: string | null, items = kind === 'hums' ? HUMS : BOXES) => h(LibraryBrowser<LibraryItem>, { open: true, onOpenChange: () => {}, kinds: KINDS.map((k) => ({ ...k, plays: true })), kind, onKind: () => {}, items, renderPicture: () => null, onAdd: () => {}, playing, onPlay: (it) => asked.push(it?.id ?? null) });
  const m = mount(tree('hums', 'h1'));
  m.render(tree('boxes', 'b1'));
  assert.deepEqual([asked, heardNow()], [[], ['b1']]);
  m.render(tree('boxes', 'b1', BOXES.slice(1)));
  assert.deepEqual(asked, [null], 'the thing that is heard is gone: it would have no tile to be stopped by');
  m.render(tree('boxes', 'elsewhere'));
  assert.deepEqual(asked, [null], 'one that was never among them is the application’s own');
});

test('what is being typed in a field of the editor’s is kept before a press plays a thing or adds it, on its tile, on its Add and in its details, by a mouse and by a finger', () => {
  for (const by of ['mouse', 'touch'] as const)
    for (const on of ['its tile', 'its Add', 'its details'] as const) {
      const g = got();
      const acts: string[] = [];
      const Again = (): ReactNode => {
        const [name, setName] = useState('');
        return h(TextField, { label: 'Name', value: name, onCommit: (c) => { acts.push(`kept ${c.value}`); setName(c.value); } });
      };
      mount(h(Editor, { g, touch: by === 'touch', more: { tools: h(Again), onPlay: (it) => void acts.push(`plays ${it?.id}`), onAdd: (it) => void acts.push(`adds ${it.id}`) } }));
      if (on === 'its details') press(tile('h1').querySelector<HTMLElement>('.pu-librarybrowser__name')!);
      const input = q('.pu-librarybrowser__tools input') as HTMLInputElement;
      act(() => input.focus());
      act(() => {
        Object.getOwnPropertyDescriptor(dom.HTMLInputElement.prototype, 'value')!.set!.call(input, 'Night');
        input.dispatchEvent(new dom.Event('input', { bubbles: true }));
      });
      pressWhere(on === 'its tile' ? well('h1') : on === 'its Add' ? take('h1') : details()!.querySelector('button.pu-librarybrowser__hear'), by);
      assert.deepEqual(acts, ['kept Night', on === 'its Add' ? 'adds h1' : 'plays h1'], `${on}, ${by}`);
      cleanup();
    }
});

test('in a search of every kind each thing keeps its way; one that opens something or is on its way is not played; and with no one to play it a kind is as any other', () => {
  const g = got();
  mount(h(Editor, { g }));
  type('1');
  assert.deepEqual([take('h1') !== null, take('b1') !== null], [true, false]);
  press(well('h1'));
  press(tile('b1'));
  assert.deepEqual([g.asked, g.added], [['h1', null], [['b1', false]]]);
  cleanup();

  const g2 = got();
  const items = [{ ...HUMS[0]!, opens: true }, { ...HUMS[1]!, coming: 'Still on its way' }, HUMS[2]!];
  mount(h(Editor, { g: g2, more: { items } }));
  assert.deepEqual(all('[data-item]').map((t) => t.querySelector('.pu-librarybrowser__hear') !== null), [false, false, true]);
  press(tile('h2'));
  assert.deepEqual([g2.asked, g2.added], [[], []]);
  press(tile('h1'));
  assert.deepEqual([g2.asked, g2.added], [[], [['h1', false]]]);
  cleanup();

  const g3 = got();
  mount(h(Editor, { g: g3, more: { onPlay: undefined } as unknown as More }));
  assert.ok(take('h1') === null);
  press(tile('h1'));
  assert.deepEqual(g3.added, [['h1', false]]);
});

test('a group asked for as a row of starts is drawn as a dense one: a start has no room for a sign and an Add', () => {
  const g = got();
  const items = HUMS.map((x) => ({ ...x, group: 'first' }));
  const m = mount(h(Editor, { g, more: { items, groups: [{ id: 'first', label: 'First', view: 'compact' }] } }));
  assert.equal(q('.pu-librarybrowser__row[data-row="items"]')!.getAttribute('data-shape'), 'dense');
  m.render(h(Editor, { g, more: { items, form: 'popover', groups: [{ id: 'first', label: 'First', view: 'compact' }] } }));
  assert.equal(q('.pu-librarybrowser__row[data-row="items"]')!.getAttribute('data-shape'), 'small');
});
