// ToolRail: a press picks once, with the way down to it; a tool that holds others goes down into them and Back comes up
// again, each with the keyboard and the strip where they were; the way held while the array is made anew; a tool taken
// away while one is inside it; the arrows; what is off; a finger held; the chosen one brought into view; a sideways wheel.
import { contextMenu, dom, key, pointer, wheel } from './dom.test-helper.ts';
import { cleanup, fire, mount, press, typeKey } from './render.test-helper.ts';
import { fakeResize } from './frame.test-helper.ts';
import { withoutAWord } from './server.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, type ReactNode } from 'react';
import { ContextMenuProvider, defineMenus } from './context-menu.ts';
import { MessagesProvider } from './messages-provider.ts';
import { ToolRail, type Tool, type ToolRailProps } from './tool-rail.ts';
import { HeartIcon } from '../icons/icons.ts';

let undo: (() => void)[] = [];
afterEach(() => {
  cleanup();
  for (const fn of undo.reverse()) fn();
  undo = [];
  mock.timers.reset();
});

const tool = (id: string, more: Partial<Tool> = {}): Tool => ({ id, label: id[0]!.toUpperCase() + id.slice(1), icon: HeartIcon, ...more });
/** Made anew at every call, as an application's own drawing makes it. */
const tools = (): Tool[] => [
  tool('edit', { hint: 'Change the words' }),
  tool('font'),
  tool('effects', { tools: [tool('glow', { tools: [tool('spread'), tool('soft')] }), tool('blur'), tool('noise', { tone: 'key' })] }),
  tool('size', { disabled: 'A path has no size' }),
  tool('lock', { disabled: true }),
  tool('motion', { tone: 'key' }),
];
const rail = (more: Partial<ToolRailProps> = {}): ReactNode => h(ToolRail, { label: 'Text tools', tools: tools(), onPick: () => {}, ...more });

const root = () => dom.document.querySelector<HTMLElement>('.pu-toolrail')!;
const track = () => dom.document.querySelector<HTMLElement>('.pu-toolrail__track')!;
const chip = (id: string) => dom.document.querySelector<HTMLButtonElement>(`[data-tool="${id}"]`)!;
const back = () => chip('');
/** The row, as it is walked: every tool, and Back as "<". */
const row = () => Array.from(dom.document.querySelectorAll('[data-tool]')).map((one) => one.getAttribute('data-tool') || '<');
const at = () => dom.document.activeElement?.getAttribute('data-tool');
const announced = () => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
const tip = () => dom.document.querySelector('.pu-tooltip')?.textContent ?? null;
const focus = (el: HTMLElement) => act(() => el.focus());

/** What a press of ↵ makes of a button: a click with no count. */
const byKey = (el: Element) => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));

const VIEW = 200;
/** The strip as a browser would lay it out: `VIEW` px of room, every chip 80 px and 8 apart, Back and the line outside it. */
function laidOut(width = VIEW): { width: number } {
  const room = { width };
  const proto = dom.HTMLElement.prototype;
  const kept = ['clientWidth', 'scrollWidth', 'scrollLeft'].map((name) => [name, Object.getOwnPropertyDescriptor(proto, name)] as const);
  const { getBoundingClientRect } = proto;
  const inside = (el: Element) => Array.from(el.children).filter((one) => one.matches('.pu-toolrail__chip'));
  const whole = (el: Element) => inside(el).length * 88 - 8;
  const isTrack = (el: Element) => el.classList.contains('pu-toolrail__track');
  const lefts = new WeakMap<Element, number>();
  const get = (name: string, of: (el: HTMLElement) => number) => Object.defineProperty(proto, name, { configurable: true, get(this: HTMLElement) { return isTrack(this) ? of(this) : 0; }, set() {} });
  get('clientWidth', () => room.width);
  get('scrollWidth', (el) => Math.max(room.width, whole(el)));
  Object.defineProperty(proto, 'scrollLeft', {
    configurable: true,
    get(this: HTMLElement) { return lefts.get(this) ?? 0; },
    set(this: HTMLElement, left: number) { if (isTrack(this)) lefts.set(this, Math.min(Math.max(0, left), Math.max(0, whole(this) - room.width))); },
  });
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const strip = this.closest('.pu-toolrail__track');
    const left = !strip ? 0 : this === strip ? 0 : inside(strip).indexOf(this) * 88 - strip.scrollLeft;
    const wide = !strip ? 0 : this === strip ? room.width : 80;
    return { left, right: left + wide, width: wide, top: 0, bottom: 44, height: 44, x: left, y: 0, toJSON() {} } as DOMRect;
  };
  undo.push(() => {
    for (const [name, had] of kept) if (had) Object.defineProperty(proto, name, had); else delete (proto as unknown as Record<string, unknown>)[name];
    proto.getBoundingClientRect = getBoundingClientRect;
  });
  return room;
}

test('a toolbar with its name; a tool is a button named by its word, and what it does or holds is heard after it', () => {
  mount(rail());
  assert.deepEqual([root().getAttribute('role'), root().getAttribute('aria-label')], ['toolbar', 'Text tools']);
  assert.deepEqual(row(), ['edit', 'font', 'effects', 'size', 'lock', 'motion']);
  assert.equal(chip('edit').textContent, 'Edit');
  assert.equal(chip('edit').getAttribute('aria-label'), null, 'its word is its name');
  assert.deepEqual(['edit', 'font', 'effects', 'size'].map((id) => chip(id).getAttribute('aria-description')), ['Change the words', null, '3 more tools', 'A path has no size']);
});

test('a press picks once, with the tools above it; one that holds tools goes down into them, says so, and its first has the keyboard', () => {
  const picked: string[] = [];
  mount(rail({ onPick: (one, path) => picked.push([...path.map((p) => p.id), one.id].join('/')) }));
  press(chip('font'));
  assert.deepEqual([picked, row().length], [['font'], 6]);
  press(chip('effects'));
  assert.deepEqual(picked, ['font', 'effects']);
  assert.deepEqual(row(), ['<', 'glow', 'blur', 'noise']);
  assert.equal(root().getAttribute('aria-label'), 'Effects tools');
  assert.equal(announced(), 'Effects tools');
  assert.equal(at(), 'glow');
  press(chip('glow'), { pointerType: 'touch' });
  press(chip('soft'));
  assert.deepEqual(picked.slice(2), ['effects/glow', 'effects/glow/soft']);
  assert.deepEqual([root().dataset.depth, at()], ['2', 'spread']);
});

test('a level comes from the side it is on: in from the end, back from the start; nothing slides as the rail is first drawn, or for another thing in hand', () => {
  const m = mount(rail({ resetKey: 'a' }));
  const by = () => track().dataset.by;
  assert.equal(by(), undefined);
  press(chip('effects'));
  assert.equal(by(), 'in');
  press(back());
  assert.equal(by(), 'back');
  press(chip('effects'));
  m.render(rail({ resetKey: 'b' }));
  assert.equal(by(), undefined);
});

test('Back goes up one level, to the tool one had gone into, and the strip stands where it was left', () => {
  laidOut();
  mount(rail());
  act(() => void (track().scrollLeft = 150));
  press(chip('effects'));
  assert.equal(track().scrollLeft, 0, 'a level begins at its start');
  assert.equal(back().getAttribute('aria-label'), 'Back');
  press(back());
  assert.deepEqual([row().length, at(), track().scrollLeft], [6, 'effects', 150]);
});

test('a ring is drawn round what a key has gone to, and not after a press', () => {
  const rings: unknown[] = [];
  const { focus: real } = dom.HTMLElement.prototype;
  dom.HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    rings.push([this.getAttribute('data-tool'), (options as { focusVisible?: boolean } | undefined)?.focusVisible, options?.preventScroll]);
    real.call(this, options);
  };
  undo.push(() => void (dom.HTMLElement.prototype.focus = real));
  mount(rail());
  press(chip('effects'));
  byKey(chip('glow'));
  byKey(back());
  press(back());
  assert.deepEqual(rings, [['glow', false, true], ['spread', true, true], ['glow', true, true], ['effects', false, true]]);
});

test('an array made anew at every drawing changes nothing; another thing in hand goes back to the top, and stays there', () => {
  const m = mount(rail({ resetKey: 'title' }));
  press(chip('effects'));
  press(chip('glow'));
  const spread = chip('spread');
  m.render(rail({ resetKey: 'title' }));
  same(chip('spread'), spread, 'not even drawn anew');
  assert.equal(at(), 'spread');
  // Other tools of the same thing (its first is renamed, one more has come): still where one was.
  m.render(rail({ resetKey: 'title', tools: [tool('new'), ...tools()] }));
  assert.deepEqual([root().dataset.depth, at()], ['2', 'spread']);
  m.render(rail({ resetKey: 'logo' }));
  assert.deepEqual([root().dataset.depth, row().length], ['0', 6]);
  m.render(rail({ resetKey: 'title' }));
  assert.equal(root().dataset.depth, '0', 'and coming back to it does not go down again');
});

test('with no resetKey the tools themselves say what is in hand: made anew they are the same, others go back to the top', () => {
  const m = mount(rail());
  press(chip('effects'));
  m.render(rail());
  assert.equal(root().dataset.depth, '1');
  m.render(rail({ tools: [...tools(), tool('more')] }));
  assert.equal(root().dataset.depth, '0');
});

/** From here on no ring is drawn: whatever has the keyboard has it from a press. */
const pressedOnly = () => {
  const { matches } = dom.HTMLElement.prototype;
  dom.HTMLElement.prototype.matches = function (this: HTMLElement, selector: string) {
    return selector !== ':focus-visible' && matches.call(this, selector);
  } as typeof matches;
  undo.push(() => void (dom.HTMLElement.prototype.matches = matches));
};

test('for another thing in hand the strip begins at its first tool, from the top as from a level below; the same thing with other tools leaves it where a hand has put it', () => {
  laidOut();
  pressedOnly();
  const m = mount(rail({ resetKey: 'title' }));
  act(() => void (track().scrollLeft = 150));
  m.render(rail({ resetKey: 'title', tools: [...tools(), tool('more')] }));
  assert.equal(track().scrollLeft, 150);
  m.render(rail({ resetKey: 'logo' }));
  assert.equal(track().scrollLeft, 0);
  act(() => void (track().scrollLeft = 150));
  press(chip('effects'));
  m.render(rail({ resetKey: 'photo' }));
  assert.deepEqual([root().dataset.depth, track().scrollLeft], ['0', 0], 'where the logo’s stood is not the photo’s');
  // Come up again in the photo: where the press brought the tool in whole, and not where the logo's strip was left.
  press(chip('effects'));
  press(back());
  assert.equal(track().scrollLeft, 3 * 88 - 8 - VIEW);
  act(() => void (track().scrollLeft = 150));
  m.render(rail({ tools: tools().slice(1) }));
  assert.equal(track().scrollLeft, 0, 'with no resetKey, other tools are another thing');
});

test('begun again for another thing, the strip shows the tool that is chosen there, and one that has the keyboard still', () => {
  laidOut();
  const m = mount(rail({ resetKey: 'title', chosen: 'motion' }));
  const last = 6 * 88 - 8 - VIEW;
  assert.equal(track().scrollLeft, last);
  m.render(rail({ resetKey: 'logo', chosen: 'motion' }));
  assert.equal(track().scrollLeft, last);
  m.render(rail({ resetKey: 'logo' }));
  focus(chip('motion'));
  m.render(rail({ resetKey: 'photo' }));
  assert.deepEqual([at(), track().scrollLeft], ['motion', last]);
  // A press leaves the keyboard on it too, with no ring: that is no reason to keep it in sight.
  pressedOnly();
  m.render(rail({ resetKey: 'title' }));
  assert.deepEqual([at(), track().scrollLeft], ['motion', 0]);
});

test('a tool taken away while one is inside it: up one level, with the keyboard on what stands in its place; back again, it does not lead down', () => {
  const without = (id: string): Tool[] => tools().map((one) => (one.id === 'effects' ? { ...one, tools: one.tools!.filter((t) => t.id !== id) } : one));
  const m = mount(rail({ resetKey: 'a' }));
  press(chip('effects'));
  press(chip('glow'));
  assert.equal(at(), 'spread');
  m.render(rail({ resetKey: 'a', tools: without('glow') }));
  assert.deepEqual([row(), root().getAttribute('aria-label'), at()], [['<', 'blur', 'noise'], 'Effects tools', 'blur']);
  m.render(rail({ resetKey: 'a' }));
  assert.deepEqual([root().dataset.depth, at()], ['1', 'blur']);
  // Its own level goes too, and it was the last of its row: the one before it.
  m.render(rail({ resetKey: 'a', tools: tools().slice(0, 2) }));
  assert.deepEqual([root().dataset.depth, at()], ['0', 'font']);
});

test('a tool that holds none any more is no level to stand in; one emptied is up a level too', () => {
  const m = mount(rail({ resetKey: 'a' }));
  press(chip('effects'));
  m.render(rail({ resetKey: 'a', tools: tools().map((one) => (one.id === 'effects' ? { ...one, tools: [] } : one)) }));
  assert.deepEqual([root().dataset.depth, at()], ['0', 'effects']);
  press(chip('effects'));
  assert.equal(root().dataset.depth, '0', 'and a press goes into nothing');
});

test('the keyboard is given back only where it was: never taken from a field elsewhere', () => {
  const m = mount(h('div', null, h('input', { id: 'words' }), rail({ resetKey: 'a' })));
  press(chip('effects'));
  const field = dom.document.getElementById('words')!;
  focus(field);
  m.render(h('div', null, h('input', { id: 'words' }), rail({ resetKey: 'a', tools: tools().slice(0, 2) })));
  same(dom.document.activeElement, field);
  m.render(h('div', null, h('input', { id: 'words' }), rail({ resetKey: 'b' })));
  same(dom.document.activeElement, field);
});

test('hidden under a sheet with the keyboard on it, the strip has that again as it is shown, though nothing is drawn anew', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  mount(rail());
  resize.fire(track());
  const font = chip('font');
  focus(font);
  // A browser takes the keyboard from what is hidden, which has no box as it hears so and cannot be given it either.
  Object.assign(font, { getClientRects: () => [], focus: () => {} });
  act(() => font.blur());
  resize.fire(track());
  same(dom.document.activeElement, dom.document.body);
  Reflect.deleteProperty(font, 'getClientRects');
  Reflect.deleteProperty(font, 'focus');
  resize.fire(track());
  assert.equal(at(), 'font');
});

/** Quick presses in one place, as a hand makes them; a browser may call each of them the first. */
function quick(): { on(el: Element, detail?: number): void; rest(): void } {
  mock.timers.enable({ apis: ['setTimeout'] });
  undo.push(() => mock.timers.tick(500));
  return {
    on: (el, detail = 1) => void fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: 30, clientY: 30 })),
    // No longer than a phone waits for the second tap of two: a hand goes down through the levels in one place.
    rest: () => act(() => mock.timers.tick(350)),
  };
}

test('the second press of a double press goes no further than the first, nor does any after it: what stood there has moved', () => {
  const picked: string[] = [];
  mount(rail({ onPick: (one) => void picked.push(one.id) }));
  const press = quick();
  press.on(chip('effects'));
  // Whether what has come there goes down itself or not; and Back, where that has come.
  for (const el of [chip('glow'), chip('blur'), back()]) for (const detail of [1, 2, 3]) press.on(el, detail);
  assert.deepEqual([picked, root().dataset.depth], [['effects'], '1']);
  press.rest();
  press.on(chip('glow'));
  assert.deepEqual([picked, root().dataset.depth], [['effects', 'glow'], '2'], 'a press of its own is one');
  press.rest();
  // A tool that holds none may be pressed twice: what it does is the application's.
  press.on(chip('soft'));
  press.on(chip('soft'), 2);
  assert.deepEqual(picked.slice(2), ['soft', 'soft']);
});

test('Back pressed twice goes up twice; at the top the next press is not one on the tool that has come into its place', () => {
  const picks: string[] = [];
  mount(rail({ onPick: (one) => void picks.push(one.id) }));
  press(chip('effects'));
  press(chip('glow'));
  picks.length = 0;
  const again = quick();
  again.on(back());
  again.on(back(), 2);
  assert.equal(root().dataset.depth, '0');
  again.on(chip('edit'), 3);
  assert.deepEqual(picks, []);
  again.rest();
  again.on(chip('edit'));
  assert.deepEqual(picks, ['edit'], 'a press of its own is one');
});

test('a level opened by a key is pressed at once: there is no second press to wait for', () => {
  mount(rail());
  const press = quick();
  press.on(chip('effects'), 0);
  press.on(chip('glow'));
  assert.equal(root().dataset.depth, '2');
});

test('Esc goes up a level; held down it goes no further, and is heard nowhere else; at the top it is not the rail’s', () => {
  mount(rail());
  byKey(chip('effects'));
  byKey(chip('glow'));
  const heard: string[] = [];
  const listen = (event: KeyboardEvent) => heard.push(event.key);
  dom.addEventListener('keydown', listen);
  undo.push(() => dom.removeEventListener('keydown', listen));
  const esc = (repeat = false) => act(() => key(dom.document.activeElement!, 'keydown', 'Escape', { repeat }));
  esc();
  assert.deepEqual([root().dataset.depth, at()], ['1', 'glow']);
  esc(true);
  esc(true);
  assert.deepEqual([root().dataset.depth, heard], ['1', []]);
  esc();
  assert.deepEqual([root().dataset.depth, at()], ['0', 'effects']);
  esc(true);
  assert.deepEqual(heard, [], 'still the press that went up');
  esc();
  assert.deepEqual(heard, ['Escape'], 'a press of its own at the top is the application’s');
});

test('⇥ stops once; the arrows walk the row and go round, a key held down stops at its end; Home is the first tool, End the last', () => {
  mount(rail({ chosen: 'font' }));
  const stops = () => Array.from(dom.document.querySelectorAll<HTMLElement>('[data-tool]')).filter((one) => one.tabIndex === 0).map((one) => one.dataset.tool);
  assert.deepEqual(stops(), ['font'], 'the chosen one, to begin with');
  focus(chip('font'));
  const go = (name: string, repeat = false) => {
    act(() => key(dom.document.activeElement!, 'keydown', name, { repeat }));
    return at();
  };
  assert.deepEqual([go('ArrowRight'), go('ArrowRight'), go('ArrowRight')], ['effects', 'size', 'motion'], 'one that says why it is off is reached, one that is only off is passed by');
  assert.deepEqual(stops(), ['motion']);
  assert.equal(go('ArrowRight', true), 'motion', 'held');
  assert.equal(go('ArrowRight'), 'edit', 'pressed anew');
  assert.equal(go('ArrowLeft'), 'motion');
  assert.equal(go('Home'), 'edit');
  assert.equal(go('End'), 'motion');
  byKey(chip('effects'));
  assert.equal(go('ArrowLeft'), '', 'Back is one of the row');
  assert.equal(go('Home'), 'glow', 'but no tool');
  assert.ok(!typeKey(chip('glow'), 'ArrowRight', { altKey: true }).defaultPrevented, 'a key with ⌥ is somebody else’s');
  focus(dom.document.body);
});

test('⇥ reaches it at rest, at one of the row whatever stands there: the chosen one, else its first tool, else the way back', () => {
  const stops = () => Array.from(root().querySelectorAll<HTMLElement>('[tabindex="0"]')).map((one) => one.getAttribute('data-tool') || '<');
  const m = mount(rail());
  assert.deepEqual(stops(), ['edit']);
  m.render(rail({ chosen: null, where: { label: 'Title', icon: HeartIcon } }));
  assert.deepEqual(stops(), ['edit']);
  m.render(rail({ chosen: 'motion' }));
  assert.deepEqual(stops(), ['motion']);
  m.render(rail({ chosen: 'lock' }));
  assert.deepEqual(stops(), ['edit'], 'one that is off is no stop');
  const off = tools().map((one) => (one.id === 'effects' ? { ...one, tools: one.tools!.map((its) => ({ ...its, disabled: true })) } : one));
  m.render(rail({ tools: off }));
  press(chip('effects'));
  act(() => (dom.document.activeElement as HTMLElement).blur());
  assert.deepEqual(stops(), ['<']);
});

test('right to left the arrows go the way they point', () => {
  mount(h('div', { dir: 'rtl' }, rail()));
  focus(chip('edit'));
  typeKey(chip('edit'), 'ArrowLeft');
  assert.equal(at(), 'font');
});

test('↵ held down presses once: what it would press by then is another tool', () => {
  mount(rail());
  focus(chip('effects'));
  const held = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', repeat: true });
  fire(chip('effects'), held);
  assert.ok(held.defaultPrevented);
});

test('chosen: that one says it is on and the others that they are not; not given, none says; one that holds tools is a way and never on', () => {
  const m = mount(rail());
  const says = () => ['edit', 'font', 'effects'].map((id) => chip(id).getAttribute('aria-pressed'));
  assert.deepEqual(says(), [null, null, null]);
  m.render(rail({ chosen: null }));
  assert.deepEqual(says(), ['false', 'false', null]);
  m.render(rail({ chosen: 'font' }));
  assert.deepEqual([says(), chip('font').hasAttribute('data-chosen')], [['false', 'true', null], true]);
  m.render(rail({ chosen: 'effects' }));
  assert.deepEqual([says(), chip('effects').hasAttribute('data-chosen')], [['false', 'false', null], false]);
});

test('one that is off is not picked; with a reason, a press shows it over the tool for a moment', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const picked: string[] = [];
  mount(rail({ onPick: (one) => picked.push(one.id) }));
  assert.equal(chip('lock').disabled, true);
  assert.deepEqual([chip('size').disabled, chip('size').getAttribute('aria-disabled')], [false, 'true']);
  press(chip('size'), { pointerType: 'touch' });
  assert.deepEqual([picked, tip()], [[], 'SizeA path has no size']);
  act(() => mock.timers.tick(1399));
  assert.ok(tip());
  act(() => mock.timers.tick(1));
  assert.equal(tip(), null);
});

test('a finger held on a tool shows its name and what it does, and its release presses nothing', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const picked: string[] = [];
  mount(rail({ onPick: (one) => picked.push(one.id) }));
  const held = (id: string) => {
    act(() => pointer(chip(id), 'pointerdown', 20, { pointerType: 'touch' }));
    act(() => mock.timers.tick(450));
    act(() => pointer(chip(id), 'pointerup', 20, { pointerType: 'touch' }));
    fire(chip(id), new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  };
  held('edit');
  assert.deepEqual([picked, tip()], [[], 'EditChange the words']);
  held('font');
  assert.deepEqual([picked, tip()], [[], 'Font'], 'one with no hint: its name');
  act(() => mock.timers.tick(1400));
  assert.equal(tip(), null);
});

test('a hold on a tool that the page has a menu for opens that, and shows no name; a menu of the ground round the rail is not the tool’s', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const registry = defineMenus({
    commands: { none: { label: 'Set as default', run: () => {} } },
    menus: { window: ['none'], tool: ['none'] },
    rules: [{ match: '[data-tool="font"]', menu: 'tool' }],
    window: 'window',
  });
  mount(h(ContextMenuProvider, { registry, children: rail() }));
  const hold = (id: string) => {
    act(() => pointer(chip(id), 'pointerdown', 20, { pointerType: 'touch' }));
    act(() => mock.timers.tick(450));
    act(() => pointer(chip(id), 'pointerup', 20, { pointerType: 'touch' }));
    return [tip(), dom.document.querySelector('[role="menu"]') !== null];
  };
  assert.deepEqual(hold('edit'), ['EditChange the words', false]);
  act(() => mock.timers.tick(1400));
  assert.deepEqual(hold('font'), [null, true]);
});

test('what takes something away stands last, after a line, wherever it was given', () => {
  mount(rail({ tools: [tool('delete', { tone: 'danger' }), tool('edit'), tool('font')] }));
  assert.deepEqual(row(), ['edit', 'font', 'delete']);
  assert.deepEqual(Array.from(track().children).map((one) => one.className), ['pu-toolrail__chip', 'pu-toolrail__chip', 'pu-toolrail__line', 'pu-toolrail__chip']);
});

test('where nothing stands before what takes something away, no second line does', () => {
  mount(rail({ where: { label: 'Title', icon: HeartIcon }, tools: [tool('delete', { tone: 'danger' })] }));
  assert.equal(root().querySelectorAll('.pu-toolrail__line').length, 1, 'the one after what they act on');
});

test('what the tools act on is said in the first place, at the top level only', () => {
  mount(rail({ where: { label: 'Title', icon: HeartIcon, hue: 1 } }));
  const where = () => dom.document.querySelector('.pu-toolrail__where');
  assert.deepEqual([where()?.getAttribute('role'), where()?.getAttribute('aria-label'), where()?.getAttribute('data-pu-kind-hue')], ['img', 'Title', '1']);
  press(chip('effects'));
  assert.equal(where(), null);
});

test('the chosen tool is brought into view, clear of the fade, as it changes and as its level comes; never under a finger that is on the strip', () => {
  laidOut();
  const m = mount(rail({ chosen: 'edit' }));
  assert.equal(track().scrollLeft, 0);
  m.render(rail({ chosen: 'motion' }));
  assert.equal(track().scrollLeft, 6 * 88 - 8 - VIEW, 'the last one, whole');
  m.render(rail({ chosen: 'edit' }));
  assert.equal(track().scrollLeft, 0);
  const touch = (type: string, down: boolean) => fire(chip('font'), Object.assign(new dom.Event(type, { bubbles: true }), { touches: down ? [{ target: chip('font') }] : [] }));
  touch('touchstart', true);
  m.render(rail({ chosen: 'motion' }));
  assert.equal(track().scrollLeft, 0, 'a finger has the strip');
  touch('touchend', false);
  m.render(rail({ chosen: 'edit' }));
  m.render(rail({ chosen: 'motion' }));
  assert.ok(track().scrollLeft > 0);
  // Drawn again for another reason, it stays where a hand has put it.
  act(() => void (track().scrollLeft = 10));
  m.render(rail({ chosen: 'motion' }));
  assert.equal(track().scrollLeft, 10);
});

test('a finger that went down a level has left the strip above: in the new one the chosen tool is brought into view', () => {
  laidOut();
  const deep = [tool('effects', { tools: ['a', 'b', 'c', 'd', 'e'].map((id) => tool(id)) })];
  const m = mount(rail({ tools: deep }));
  const { target } = { target: chip('effects') };
  fire(target, Object.assign(new dom.Event('touchstart', { bubbles: true }), { touches: [{ target }] }));
  // Its lift is heard by nobody: what it stood on is gone.
  press(target);
  m.render(rail({ tools: deep, chosen: 'e' }));
  assert.equal(track().scrollLeft, 5 * 88 - 8 - VIEW);
});

test('the chosen tool stays in view when the strip is given another width: turned, or shown again after a sheet', () => {
  const resize = fakeResize();
  undo.push(resize.undo);
  const room = laidOut(600);
  mount(rail({ chosen: 'motion' }));
  assert.ok(track().hasAttribute('data-fits') && track().hasAttribute('data-end'), 'all of it is in view');
  room.width = VIEW;
  resize.fire(track());
  assert.equal(track().scrollLeft, 6 * 88 - 8 - VIEW);
  assert.ok(!track().hasAttribute('data-fits'));
});

test('a swipe of a trackpad that the strip has no room for, or beside it, never reaches the browser as its Back', () => {
  laidOut();
  mount(rail({ where: { label: 'Title', icon: HeartIcon } }));
  const swipe = (deltaX: number, on: Element = chip('edit'), more = {}) => wheel(on, { deltaX, ...more }).defaultPrevented;
  assert.deepEqual([swipe(-40), swipe(40)], [true, false], 'at the start: no way back, room on');
  act(() => void (track().scrollLeft = 1000));
  assert.deepEqual([swipe(-40), swipe(40)], [false, true], 'at the end');
  assert.equal(swipe(-40, dom.document.querySelector('.pu-toolrail__where')!), true, 'beside the strip');
  assert.equal(swipe(4, chip('edit'), { deltaY: 40 }), false, 'the page’s own scroll');
  assert.equal(swipe(40, chip('edit'), { ctrlKey: true }), false, 'a pinch');
});

test('where bars are classic a wheel turned down moves the strip along, and at its end the page; on a Mac it is the page’s', () => {
  laidOut();
  mount(rail());
  const turned = (deltaY: number) => wheel(chip('edit'), { deltaY }).defaultPrevented;
  dom.document.documentElement.setAttribute('data-os', 'mac');
  assert.deepEqual([turned(100), track().scrollLeft], [false, 0]);
  dom.document.documentElement.setAttribute('data-os', 'windows');
  assert.deepEqual([turned(100), track().scrollLeft], [true, 100]);
  assert.deepEqual([turned(1000), track().hasAttribute('data-end')], [true, false]);
  fire(track(), new dom.Event('scroll'));
  assert.deepEqual([turned(100), track().hasAttribute('data-end')], [false, true]);
});

test('a right click never shows the browser’s own menu over the rail', () => {
  mount(rail());
  assert.ok(contextMenu(chip('edit')).defaultPrevented);
});

test('the words are the consumer’s own', () => {
  mount(h(MessagesProvider, { messages: { places: { toolsOf: (name: string) => `Werkzeuge: ${name}` } } } as never, rail()));
  press(chip('effects'));
  assert.equal(root().getAttribute('aria-label'), 'Werkzeuge: Effects');
});

test('what a server sends is what the browser draws, in every state', () =>
  withoutAWord({
    plain: rail(),
    'with what is in hand, one chosen': rail({ where: { label: 'Title', icon: HeartIcon, hue: 5 }, chosen: 'font' }),
    'danger, right to left': h('div', { dir: 'rtl' }, rail({ tools: [tool('delete', { tone: 'danger' }), ...tools()] })),
    empty: rail({ tools: [] }),
  }));
