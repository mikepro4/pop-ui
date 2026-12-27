// LibraryBrowser's line of the open kind's own controls: as many as it has room for, in their order, the others behind one
// button; they go with their kind, and the keyboard and what is typed in one are never lost by it.
import { dom } from './dom.test-helper.ts';
import { active, all, BOXES, got, KINDS, key, Page, q, quiet, RINGS, room, scrollTo, tile, type, watchedSizes, type Got, type Props } from './library-page.test-helper.ts';
import { pressWhere } from './press-where.test-helper.ts';
import { cleanup, mount, press, typeKey } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useState, type ReactNode } from 'react';
import type { LibraryControls } from './library-browser.ts';
import { Segmented } from './segmented.ts';
import { Select } from './select.ts';
import { TextField } from './text-field.ts';
import { Value } from './value.ts';

// Under a finger a library is a sheet where the window is a phone’s, as this one is. (A tablet’s: library-tablet.test.ts.)
dom.innerWidth = 390;

/** What this DOM does not lay out: how wide each control is, the button, and the room of their line. */
const WIDE: Record<string, number> = { style: 132, moves: 132, strength: 200, way: 120, often: 190 };
const line = { room: 0, button: 100, read: 0 };
for (const [name, read] of [
  ['offsetWidth', (el: HTMLElement) => (el.dataset?.control ? WIDE[el.dataset.control] : el.parentElement?.className === 'pu-librarybrowser__controls' ? (el.hidden ? 0 : line.button) : undefined)],
  ['clientWidth', (el: HTMLElement) => (el.className === 'pu-librarybrowser__controls' ? ((line.read += 1), line.room) : undefined)],
] as const) {
  let owner: object | null = dom.HTMLElement.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
  const had = Object.getOwnPropertyDescriptor(owner!, name)!;
  Object.defineProperty(dom.HTMLElement.prototype, name, {
    configurable: true,
    get(this: HTMLElement) {
      return read(this) ?? had.get!.call(this);
    },
  });
}
let sizes = watchedSizes();
const toRoom = (px: number): void => {
  line.room = px;
  sizes.changed();
};
afterEach(() => {
  cleanup();
  quiet();
  sizes.stop();
  sizes = watchedSizes();
  mock.timers.reset();
});

const NAMES = { style: 'Style', moves: 'What moves', strength: 'How strong', way: 'The way it comes', often: 'How often' } as const;
type Id = keyof typeof NAMES;
const ALL = Object.keys(NAMES) as Id[];
type Asked = Got & { asked: string[]; ids(ids: readonly Id[]): void; kind(kind: string): void };
const gotToo = (): Asked => ({ ...got(), asked: [], ids: () => {}, kind: () => {} });

/** An editor whose rings are played: their five controls, each with a value it keeps. */
function Editor(props: { g: Asked; ids?: readonly Id[]; more?: Props; touch?: boolean; at?: string }): ReactNode {
  const { g } = props;
  const [values, setValues] = useState<Record<string, string>>({});
  const [ids, setIds] = useState<readonly Id[]>(props.ids ?? ALL);
  const [kind, setKind] = useState(props.at ?? 'rings');
  g.ids = (next) => act(() => setIds(next));
  g.kind = (next) => act(() => setKind(next));
  const one = (id: Id): ReactNode => {
    const its = {
      label: NAMES[id],
      value: values[id] ?? 'one',
      onCommit: (c: { value: string | null }) => {
        g.asked.push(`${id} ${c.value}`);
        setValues((was) => ({ ...was, [id]: c.value! }));
      },
    };
    return id === 'style' || id === 'moves' ? h(Select<string>, { ...its, options: ['one', 'two'].map((v) => ({ value: v, label: v })) }) : h(Segmented<string>, { ...its, options: ['one', 'two'] });
  };
  const controls: LibraryControls | undefined = kind === 'rings' ? { label: 'How it plays', items: ids.map((id) => ({ id, label: NAMES[id], control: one(id) })) } : undefined;
  return h(Page, { got: g, touch: props.touch ?? false, startKind: 'rings', more: { kind, onKind: (k) => { g.kinds.push(k); setKind(k); }, items: kind === 'rings' ? RINGS : BOXES, controls, ...props.more } });
}
const show = (g: Asked, more: Omit<Parameters<typeof Editor>[0], 'g'> = {}) => mount(h(Editor, { g, ...more }));

const theLine = (): HTMLElement | null => q('.pu-librarybrowser__controls');
const onLine = (): (string | undefined)[] => all('.pu-librarybrowser__controls > [data-control]').map((el) => el.dataset.control);
const more = (): HTMLButtonElement | null => q<HTMLButtonElement>('.pu-librarybrowser__controls > .pu-button');
const others = (): HTMLElement | null => q('.pu-librarybrowser__others');
const byLabel = (label: string): HTMLElement[] => all(`:is([role="combobox"], [role="radiogroup"])[aria-label^="${label}"]`);
const inOne = (id: Id): HTMLElement => theLine()!.querySelector<HTMLElement>(`[data-control="${id}"] :is([role="combobox"], [tabindex="0"])`)!;

test('as many as the line has room for stand on it, in their order, to the pixel; the others are behind one button, and come back', () => {
  line.room = 806;
  show(gotToo());
  assert.deepEqual([onLine(), more()], [ALL, null]);
  assert.deepEqual([theLine()!.getAttribute('role'), theLine()!.getAttribute('aria-label')], ['group', 'How it plays']);
  for (const [px, most] of [[805, 4], [716, 4], [715, 3], [588, 3], [587, 2], [380, 2], [379, 1], [240, 1], [239, 0], [90, 0], [240, 1], [805, 4], [806, 5]] as const) {
    toRoom(px);
    assert.deepEqual([onLine(), more()?.textContent ?? null], [ALL.slice(0, most), most === 5 ? null : 'How it plays'], `${px} px`);
  }
});

test('under a finger too, where the button’s popover keeps a hidden mark beside it', () => {
  line.room = 715;
  show(gotToo(), { touch: true });
  for (const [px, most] of [[715, 3], [588, 3], [587, 2], [380, 2], [379, 1], [588, 3]] as const) {
    toRoom(px);
    assert.deepEqual([onLine(), more()?.textContent], [ALL.slice(0, most), 'How it plays'], `${px} px`);
  }
});

test('drawn where they do not fit, the button is there at once; and what a group brings is measured as it comes', () => {
  line.room = 600;
  const g = gotToo();
  show(g, { ids: ['style', 'strength'] });
  assert.deepEqual([onLine(), more()], [['style', 'strength'], null]);
  g.ids(['style', 'strength', 'way', 'often']);
  assert.deepEqual([onLine(), more() === null], [['style', 'strength', 'way'], false]);
  g.ids(['style', 'strength', 'way']);
  assert.deepEqual([onLine(), more()], [['style', 'strength', 'way'], null]);
  cleanup();
  show(gotToo());
  assert.deepEqual([onLine(), more() === null], [['style', 'moves', 'strength'], false]);
});

test('the button opens the others, each beside its name and drawn there alone; what is chosen there is told, and Esc closes them alone', () => {
  line.room = 400;
  const g = gotToo();
  show(g);
  assert.deepEqual(onLine(), ['style', 'moves']);
  press(more()!);
  const box = q('.pu-popover')!;
  assert.equal(box.getAttribute('aria-label'), 'How it plays');
  assert.deepEqual([...others()!.querySelectorAll('.pu-librarybrowser__filtername')].map((el) => [el.textContent, el.getAttribute('aria-hidden')]), [['How strong', 'true'], ['The way it comes', 'true'], ['How often', 'true']]);
  for (const id of ALL) assert.equal(byLabel(NAMES[id]).length, 1, `${NAMES[id]} is drawn once`);
  press(others()!.querySelectorAll<HTMLElement>('[role="radio"]')[1]!);
  assert.deepEqual(g.asked, ['strength two']);
  assert.ok(others() !== null, 'they stay open for the next');
  typeKey(active()!, 'Escape');
  assert.deepEqual([others(), g.opens], [null, []]);
  same(active(), more());
});

test('while something is open from the line nothing on it moves; it is looked at again as that closes', async () => {
  /** Esc, and what is heard of the page once it has been drawn. */
  const esc = (): Promise<void> => act(async () => void active()!.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })));
  line.room = 806;
  show(gotToo());
  press(inOne('style'));
  assert.equal(inOne('style').getAttribute('aria-expanded'), 'true');
  toRoom(240);
  assert.deepEqual(onLine(), ALL);
  await esc();
  assert.deepEqual(onLine(), ['style']);
  press(more()!);
  toRoom(806);
  assert.ok(others() !== null, 'the others too stay as they are while they are open');
  await esc();
  assert.deepEqual([onLine(), more()], [ALL, null]);
  same(active(), inOne('often'), 'and the keyboard is on the last of the line');
});

test('the keyboard: one that goes behind the button leaves it to the button, a button that goes to the last of the line; one in nothing of theirs is let be', () => {
  line.room = 806;
  show(gotToo());
  act(() => inOne('often').focus());
  toRoom(400);
  same(active(), more());
  toRoom(806);
  same(active(), inOne('often'));
  toRoom(400);
  act(() => tile('rings-3').focus());
  toRoom(240);
  same(active(), tile('rings-3'));
  act(() => (active() as HTMLElement).blur());
  toRoom(806);
  same(active(), dom.document.body);
});

test('they go with their kind, in every form, and the keyboard that was in one is on the first tile; they stay over the details', () => {
  for (const form of [{}, { touch: true }, { more: { form: 'popover' as const } }]) {
    line.room = 400;
    const g = gotToo();
    show(g, form);
    assert.deepEqual(onLine(), ['style', 'moves'], JSON.stringify(form));
    for (const from of ['the line', 'the others'] as const) {
      if (from === 'the line') act(() => inOne('style').focus());
      else {
        press(more()!);
        act(() => others()!.querySelector<HTMLElement>('[tabindex="0"]')!.focus());
        assert.equal(q('.pu-sheet .pu-librarybrowser__others') !== null, 'touch' in form, 'under a finger they are a sheet');
      }
      g.kind('boxes');
      assert.deepEqual([theLine(), others()], [null, null]);
      same(active(), tile('boxes-1'), `${JSON.stringify(form)}: from ${from}`);
      g.kind('rings');
      assert.deepEqual(onLine(), ['style', 'moves']);
    }
    key(tile('rings-2'), ' ');
    assert.ok(q('.pu-librarybrowser__details') !== null);
    assert.deepEqual(onLine(), ['style', 'moves']);
    cleanup();
  }
});

test('another kind with controls of its own begins with none of them open, and with as many on the line as fit there', () => {
  // The first kind's two are 398 px together, the second's 318.
  line.room = 330;
  const g = gotToo();
  const its = (id: Id, name: string): LibraryControls => ({ label: 'How it plays', items: [{ id, label: name, control: h('i') }, { id: 'often', label: 'How often', control: h('b', { tabIndex: 0 }) }] });
  const Two = (): ReactNode => {
    const [kind, setKind] = useState('rings');
    g.kind = (next) => act(() => setKind(next));
    return h(Page, { got: g, startKind: 'rings', more: { kind, items: kind === 'rings' ? RINGS : BOXES, controls: its(kind === 'rings' ? 'strength' : 'way', kind) } });
  };
  mount(h(Two));
  press(more()!);
  assert.ok(others() !== null);
  g.kind('boxes');
  assert.ok(others() === null);
  same(active(), tile('boxes-1'));
  assert.deepEqual(onLine(), ['way', 'often'], 'which fit, as wide as they are here');
});

test('a search of every kind has none of them; one inside the kind keeps them; and an empty list is no line', () => {
  line.room = 806;
  show(gotToo(), { more: { query: 'item' } });
  assert.ok(theLine() === null);
  cleanup();
  show(gotToo(), { more: { query: 'item', searchIn: 'kind' } });
  assert.deepEqual(onLine(), ALL);
  cleanup();
  show(gotToo(), { more: { query: '  ' } });
  assert.deepEqual(onLine(), ALL);
  cleanup();
  show(gotToo(), { ids: [] });
  assert.ok(theLine() === null);
});

test('beside filters of the same kind each line is drawn once, and both go with their kind', () => {
  const complained = mock.method(console, 'error', () => {});
  line.room = 806;
  const kinds = KINDS.map((k) => (k.id === 'rings' ? { ...k, filters: [{ id: 'made', label: 'Made of', options: [{ id: 'any', label: 'Anything' }, { id: 'words', label: 'Words' }] }] } : k));
  const g = gotToo();
  show(g, { more: { kinds } });
  const lines = () => [all('.pu-librarybrowser__filters').length, all('.pu-librarybrowser__controls').length];
  assert.deepEqual(lines(), [1, 1]);
  press(inOne('strength'));
  scrollTo(room.height);
  assert.deepEqual(lines(), [1, 1]);
  g.kind('boxes');
  assert.deepEqual(lines(), [0, 0]);
  g.kind('rings');
  assert.deepEqual([lines(), complained.mock.callCount()], [[1, 1], 0]);
  complained.mock.restore();
});

test('its line is not measured again as the grid scrolls', () => {
  line.room = 806;
  show(gotToo(), { at: 'boxes', more: { controls: { label: 'How it plays', items: [{ id: 'style', label: 'Style', control: h('i') }] } } });
  const before = line.read;
  assert.ok(before > 0);
  scrollTo(room.height * 4);
  scrollTo(room.height * 9);
  assert.equal(line.read, before);
});

test('a number and a text typed in one, on the line and among the others, are kept by a press on a tile, before the thing is added', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  for (const by of ['mouse', 'touch'] as const) {
    for (const where of ['the line', 'the others'] as const) {
      for (const part of ['a number', 'a text'] as const) {
        const name = `${by}, ${where}, ${part}`;
        line.room = where === 'the line' ? 806 : 90;
        const g = gotToo();
        const log: string[] = [];
        const control = part === 'a number'
          ? h(Value, { label: 'Length', value: 12, step: 1, resetValue: 0, onCommit: (c) => void log.push(`kept ${c.value}`) })
          : h(TextField, { label: 'Words', value: 'a', onCommit: (c) => void log.push(`kept ${c.value}`) });
        const plays = KINDS.map((k) => (k.id === 'rings' ? { ...k, plays: true } : k));
        show(g, {
          touch: by === 'touch',
          // Under a finger a tap opens the details, or plays what is heard.
          more: { kinds: plays, onPlay: (it) => void log.push(`played ${it?.id}`), controls: { label: 'How it plays', items: [{ id: 'strength', label: 'Length', control }] } },
        });
        if (where === 'the others') press(more()!);
        const input = q<HTMLInputElement>(where === 'the line' ? '.pu-librarybrowser__controls input' : '.pu-librarybrowser__others input')!;
        act(() => input.focus());
        type(input, '34');
        pressWhere(tile('rings-2').querySelector('.pu-librarybrowser__well'), by);
        // Over the browser, the press only closes what is open from the line.
        assert.deepEqual(log, where === 'the line' ? ['kept 34', 'played rings-2'] : ['kept 34'], name);
        act(() => mock.timers.tick(1000));
        assert.ok(others() === null, name);
        cleanup();
      }
    }
  }
});
