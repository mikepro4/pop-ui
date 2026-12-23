// The badge in the place of a saved dot: what it draws of each state, when it comes and goes, what a press on it does with
// its list open and closed, who has the keyboard once it has gone, what is read out and how often, and what a load costs.
import { dom, key, pointer } from './dom.test-helper.ts';
import { cleanup, focusByKeys, hover, leave, mount, press, type Mounted } from './render.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, Profiler, StrictMode, useLayoutEffect, useState, type JSX, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ReadinessBadge } from './readiness-badge.ts';
import { ReadinessList } from './readiness-list.ts';
import { createReadiness, type Need, type Readiness } from './readiness-store.ts';
import { KINDS, need, pass, useLoadClock } from './readiness.test-helper.ts';
import { Transport } from './transport.ts';
import { useReadiness } from './use-readiness.ts';

useLoadClock();
afterEach(cleanup);

/** Time passing, a drawing for each telling. */
const go = (ms: number): void => {
  for (let i = 0; i < ms; i += 10) act(() => pass(Math.min(10, ms - i)));
};
const tell = (store: Readiness, ...needs: (Partial<Need> & { id: string })[]): void => act(() => needs.forEach((n) => store.set(n)));
const here = (n: number, more: Partial<Need> = {}): Need[] => Array.from({ length: n }, (_, i) => need(`here${i}`, { state: 'ready', ...more }));

/** A bar with a control on either side of the badge, and its list. */
function Bar(props: { store: Readiness; rest?: ReactNode; list?: boolean; opens?: boolean; last?: boolean; told?: (open: boolean) => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const { store, rest = h('span', { id: 'saved' }, 'Saved'), opens = true } = props;
  return h(
    Fragment,
    null,
    h(
      'div',
      { role: 'toolbar', 'aria-label': 'Piece' },
      h('button', { id: 'before' }, 'Name'),
      h(ReadinessBadge, {
        store,
        rest,
        open,
        ...(opens
          ? {
              onOpen: (next: boolean) => {
                props.told?.(next);
                setOpen(next);
              },
            }
          : {}),
      }),
      props.last ? null : h('button', { id: 'after' }, 'Export'),
    ),
    h('button', { id: 'far' }, 'Far'),
    open && props.list !== false ? h(ReadinessList, { store, kinds: KINDS, onClose: () => setOpen(false) }) : null,
  );
}
const badge = (m: Mounted): HTMLElement => m.find('.pu-readybadge')!;
const button = (m: Mounted): HTMLButtonElement => m.find<HTMLButtonElement>('.pu-readybadge__button')!;
const listIn = (m: Mounted): HTMLElement | null => m.find('.pu-readylist');
const has = (m: Mounted): string => dom.document.activeElement?.id || dom.document.activeElement?.className || 'nothing';
/** What has been read out since it was last asked. */
const heardNow = (): string => {
  const region = dom.document.querySelector('[data-pop-ui-announcer]');
  const words = region?.textContent ?? '';
  region?.replaceChildren();
  return words;
};

test('each state: its mark, its words and its name; what stands there at rest when there is nothing to say', () => {
  const store = createReadiness();
  tell(store, ...here(2), need('a', { soon: true, state: 'loading' }), need('b', { state: 'waiting' }));
  const m = mount(h(Bar, { store }));
  const looks = () => {
    const el = badge(m);
    const b = m.find('.pu-readybadge__button');
    return [el.dataset.state ?? null, b?.getAttribute('aria-label') ?? null, m.find('.pu-readybadge__words')?.textContent ?? null, el.querySelector('.pu-ring') ? 'ring' : el.querySelector('.pu-readybadge__dot') ? 'dot' : null, el.querySelector('#saved') ? 'saved' : null];
  };
  assert.deepEqual(looks(), [null, null, null, null, 'saved']);
  go(420);
  assert.deepEqual(looks(), ['loading', 'Loading: 2 of 4', '2 of 4', 'ring', null]);
  tell(store, { id: 'a', state: 'ready' });
  go(200);
  assert.deepEqual(looks(), ['playable', 'Ready to play: 3 of 4', 'Ready to play · 3 of 4', 'ring', null]);
  act(() => store.setOffline(true));
  go(200);
  assert.deepEqual(looks(), ['offline', 'Offline: 1 of 1', 'Offline · 1 of 1', 'ring', null]);
  act(() => store.setOffline(false));
  tell(store, { id: 'b', state: 'failed' });
  go(800);
  assert.deepEqual(looks(), ['failed', '1 could not load', '1 could not load', 'dot', null]);
  tell(store, { id: 'b', state: 'ready' });
  go(200);
  assert.deepEqual(looks(), [null, null, null, null, 'saved']);
  // With its list open there is something to close: it says that all is here.
  tell(store, { id: 'b', state: 'failed' });
  go(200);
  press(button(m));
  tell(store, { id: 'b', state: 'ready' });
  go(200);
  assert.deepEqual(looks(), ['here', 'Everything is here', 'Everything is here', null, null]);
});

test('a load that is over in 300 ms is never drawn; one shown at 400 stays for at least 600', () => {
  const store = createReadiness();
  const m = mount(h(Bar, { store }));
  const drawn: number[] = [];
  const watch = (ms: number): void => {
    for (let i = 1; i <= ms; i += 1) {
      act(() => pass(1));
      if (m.find('.pu-readybadge__button')) drawn.push(i);
    }
  };
  tell(store, need('a'));
  watch(300);
  tell(store, { id: 'a', state: 'ready' });
  watch(700);
  assert.deepEqual(drawn, []);
  tell(store, { id: 'a', state: 'loading' });
  watch(500);
  assert.ok(drawn[0]! >= 400 && drawn[0]! <= 402, String(drawn[0]));
  const seen = drawn.length;
  tell(store, { id: 'a', state: 'ready' });
  watch(900);
  assert.ok(drawn.length >= 600 && drawn.length <= 602, `${drawn.length} after ${seen}`);
});

test('drawn again by its parent just as the last has come, it says what it said: never that all are here, and then nothing', () => {
  const store = createReadiness();
  const page = (n: number): JSX.Element => h(Bar, { store, rest: h('span', { id: 'saved' }, `Saved ${n}`) });
  const m = mount(page(0));
  tell(store, ...here(2), need('a'));
  go(1100);
  const says = (): string | null => m.find('.pu-readybadge__words')?.textContent ?? null;
  assert.equal(says(), '2 of 3');
  tell(store, { id: 'a', state: 'ready' });
  const seen: (string | null)[] = [];
  for (let i = 1; i <= 20; i += 1) {
    m.render(page(i));
    seen.push(says());
    go(10);
  }
  assert.deepEqual([...new Set(seen)], ['2 of 3', null]);
  assert.equal(m.find('#saved')!.textContent, 'Saved 20');
});

test('what has come between its first drawing and the moment it listens is said too', () => {
  const store = createReadiness();
  tell(store, need('a'), need('b'));
  go(500);
  // A loader drawn with it, which says as the page is laid out that its thing is here.
  const Loads = (): null => {
    useLayoutEffect(() => store.set({ id: 'a', state: 'ready' }), []);
    return null;
  };
  const m = mount(h(Fragment, null, h(Bar, { store }), h(Loads)));
  assert.equal(m.find('.pu-readybadge__words')!.textContent, '1 of 2');
});

test('pressed, it opens its list; pressed again it closes it, by the hand and by the keyboard, and keeps the keyboard', () => {
  const store = createReadiness();
  tell(store, need('a'));
  const told: boolean[] = [];
  const m = mount(h(Bar, { store, told: (open) => void told.push(open) }));
  go(420);
  assert.equal(button(m).getAttribute('aria-expanded'), 'false');
  assert.equal(button(m).getAttribute('aria-haspopup'), 'dialog');
  press(button(m));
  assert.ok(listIn(m) !== null);
  assert.equal(button(m).getAttribute('aria-expanded'), 'true');
  assert.ok(listIn(m)!.contains(dom.document.activeElement), 'the list has the keyboard');
  // The press closes it as one outside does, before the badge hears of it: it is not opened again by the same press.
  go(300);
  press(button(m));
  assert.ok(listIn(m) === null);
  assert.equal(button(m).getAttribute('aria-expanded'), 'false');
  same(dom.document.activeElement, button(m));
  // And the next press opens it.
  go(500);
  press(button(m));
  assert.ok(listIn(m) !== null);
  // A press by the keyboard or by a reader has no pointer before it.
  act(() => button(m).click());
  assert.ok(listIn(m) === null);
  act(() => button(m).click());
  assert.ok(listIn(m) !== null);
  assert.deepEqual(told, [true, false, true, false, true]);
});

test('a press outside has closed its list, and the badge is drawn closed, before it hears the press: it does not open it again', () => {
  const store = createReadiness();
  tell(store, need('a'));
  // As a browser has it, which draws between one listener and the next.
  const At = (): JSX.Element => {
    const [open, setOpen] = useState(false);
    return h(Fragment, null, h(ReadinessBadge, { store, open, onOpen: setOpen }), h(ReadinessList, { store, kinds: KINDS, open, onClose: () => flushSync(() => setOpen(false)) }));
  };
  const m = mount(h(At));
  go(420);
  press(button(m));
  assert.ok(listIn(m) !== null);
  go(300);
  press(button(m));
  assert.ok(listIn(m) === null);
  go(300);
  press(button(m));
  assert.ok(listIn(m) !== null);
});

test('a press begun before the badge was drawn, and heard only then, opens its list', () => {
  const store = createReadiness();
  tell(store, need('a', { state: 'failed' }));
  const m = mount(h(Bar, { store }));
  press(button(m));
  assert.ok(listIn(m) !== null);
});

test('kept open by the page through a press outside, a press on it still closes it', () => {
  const store = createReadiness();
  tell(store, need('a'));
  const told: boolean[] = [];
  const m = mount(h(ReadinessBadge, { store, open: true, onOpen: (open) => void told.push(open) }));
  go(420);
  press(button(m));
  assert.deepEqual(told, [false]);
});

test('↵ and Space press it once however long they are held, and are not the application’s as well', (t) => {
  const store = createReadiness();
  tell(store, need('a'));
  const told: boolean[] = [];
  const m = mount(h(Bar, { store, list: false, told: (open) => void told.push(open) }));
  go(420);
  const outside: string[] = [];
  const hear = (event: KeyboardEvent): void => void (event.defaultPrevented || outside.push(`${event.type} of ${event.key}`));
  for (const type of ['keydown', 'keyup'] as const) {
    dom.document.addEventListener(type, hear);
    t.after(() => dom.document.removeEventListener(type, hear));
  }
  focusByKeys(button(m));
  const key = (type: 'keydown' | 'keyup', named: string, repeat = false): void => {
    const event = new dom.KeyboardEvent(type, { key: named, bubbles: true, cancelable: true, repeat });
    act(() => void button(m).dispatchEvent(event));
    // What a browser does with a key it was not kept from: ↵ presses each time it is told of, Space as it is let go.
    if (!event.defaultPrevented && type === (named === 'Enter' ? 'keydown' : 'keyup')) act(() => button(m).click());
  };
  for (const named of ['Enter', ' ']) {
    key('keydown', named);
    key('keydown', named, true);
    key('keydown', named, true);
    key('keyup', named);
  }
  assert.deepEqual([told, outside], [[true, false], []]);
});

test('the same words stand once more for a bar that writes them under the name: a press on them is a press on it', () => {
  const store = createReadiness();
  tell(store, ...here(1), need('a'));
  const m = mount(h(Bar, { store }));
  go(420);
  const under = m.find('.pu-readybadge__under')!;
  assert.deepEqual([under.textContent, under.getAttribute('aria-hidden')], ['1 of 2', 'true']);
  press(under);
  assert.ok(listIn(m) !== null);
  act(() => key(listIn(m)!, 'keydown', 'Escape'));
  assert.ok(listIn(m) === null);
  same(dom.document.activeElement, button(m), 'the ring has the keyboard, not the words');
});

test('without `onOpen` it is no button: it says how the load goes, and that is all', () => {
  const store = createReadiness();
  tell(store, ...here(1), need('a'));
  const m = mount(h(Bar, { store, opens: false }));
  go(420);
  const el = m.find('.pu-readybadge__button')!;
  assert.deepEqual([el.localName, el.getAttribute('role'), el.getAttribute('aria-label'), el.getAttribute('tabindex')], ['span', 'img', 'Loading: 1 of 2', null]);
  press(el);
  press(m.find('.pu-readybadge__under')!);
  assert.ok(listIn(m) === null);
});

test('while the keyboard is on it its name keeps the count it came to, whatever is counted meanwhile, until it says another thing', () => {
  const store = createReadiness();
  const all = Array.from({ length: 5 }, (_, i) => need(`n${i}`, { state: 'loading', soon: i < 3 }));
  tell(store, ...all);
  const m = mount(h(Bar, { store }));
  go(420);
  const said = (): (string | null)[] => [button(m).getAttribute('aria-label'), m.find('.pu-readybadge__words')!.textContent];
  tell(store, { id: 'n0', state: 'ready' });
  go(200);
  assert.deepEqual(said(), ['Loading: 1 of 5', '1 of 5'], 'nobody is on it');
  focusByKeys(button(m));
  tell(store, { id: 'n1', state: 'ready' });
  go(200);
  assert.deepEqual(said(), ['Loading: 1 of 5', '2 of 5']);
  tell(store, { id: 'n2', state: 'ready' });
  go(200);
  assert.deepEqual(said(), ['Ready to play: 3 of 5', 'Ready to play · 3 of 5']);
  // How many could not load is no count that goes on.
  for (const [id, count] of [['n3', 1], ['n4', 2]] as const) {
    tell(store, { id, state: 'failed' });
    go(200);
    assert.deepEqual(said(), [`${count} could not load`, `${count} could not load`]);
  }
  tell(store, { id: 'n3', state: 'loading' }, { id: 'n4', state: 'loading' }, need('n5'));
  go(200);
  tell(store, { id: 'n5', state: 'ready' });
  go(200);
  assert.deepEqual(said(), ['Ready to play: 3 of 6', 'Ready to play · 4 of 6']);
  act(() => m.find('#far')!.focus());
  tell(store, { id: 'n4', state: 'ready' });
  go(200);
  assert.deepEqual(said(), ['Ready to play: 5 of 6', 'Ready to play · 5 of 6'], 'the keyboard is elsewhere');
});

test('Play takes what the store knows as it is, and never says otherwise than the badge', () => {
  const store = createReadiness();
  tell(store, need('a', { soon: true, bytes: 1000, got: 500 }), need('b', { state: 'waiting', bytes: 1000 }));
  const Piece = (): JSX.Element => {
    const ready = useReadiness(store);
    return h(Fragment, null, h(Bar, { store }), h(Transport, { playing: false, onPlay: () => {}, time: 0, length: 4, fps: 24, onTime: () => {}, ready }));
  };
  const m = mount(h(Piece));
  go(420);
  const says = (): (string | null | undefined)[] => [m.find('[data-play]')!.dataset.play, badge(m).dataset.state];
  assert.deepEqual(says(), ['getting', 'loading']);
  tell(store, { id: 'a', state: 'ready' });
  go(200);
  assert.deepEqual(says(), ['ready', 'playable']);
});

test('its tooltip says what a press gives, and that the rest goes on once it can be played; none while its list is open', () => {
  const store = createReadiness();
  tell(store, need('a', { soon: true, state: 'ready' }), need('b'));
  const m = mount(h(Bar, { store }));
  go(420);
  const about = (): string => dom.document.getElementById(button(m).getAttribute('aria-describedby')!)!.textContent!;
  assert.equal(about(), 'What it needs first is here, and the rest goes on loading. Press for the list of what it needs.');
  hover(button(m));
  go(1200);
  const tip = m.find('.pu-tooltip')!;
  assert.match(tip.textContent!, /Ready to play: 1 of 2/);
  assert.match(tip.textContent!, /Press for the list/);
  press(button(m));
  leave(button(m));
  go(200);
  hover(button(m));
  go(1200);
  assert.ok(m.find('.pu-tooltip') === null);
});

test('as it goes with the keyboard on it, what came in its place has it, else the next in its bar, else the one before', () => {
  const over = (m: Mounted, store: Readiness): string => {
    go(420);
    focusByKeys(button(m));
    tell(store, { id: 'a', state: 'ready' });
    go(800);
    assert.ok(m.find('.pu-readybadge__button') === null);
    const now = has(m);
    m.unmount();
    return now;
  };
  const loading = (): Readiness => {
    const store = createReadiness();
    tell(store, need('a'));
    return store;
  };
  let store = loading();
  assert.equal(over(mount(h(Bar, { store })), store), 'after');
  store = loading();
  assert.equal(over(mount(h(Bar, { store, last: true })), store), 'before', 'and not a control outside its bar');
  store = loading();
  assert.equal(over(mount(h(Bar, { store, rest: h('button', { id: 'saved' }, 'Saved') })), store), 'saved');
  // The keyboard elsewhere stays where it is.
  store = loading();
  const m = mount(h(Bar, { store }));
  go(420);
  focusByKeys(m.find('#far')!);
  tell(store, { id: 'a', state: 'ready' });
  go(800);
  assert.equal(has(m), 'far');
});

test('its list closed after everything has come: the keyboard goes to who stands in its place', () => {
  const store = createReadiness();
  tell(store, need('a'));
  const m = mount(h(Bar, { store }));
  go(420);
  press(button(m));
  tell(store, { id: 'a', state: 'ready' });
  go(800);
  assert.equal(badge(m).dataset.state, 'here', 'it stays as long as its list does');
  act(() => key(listIn(m)!, 'keydown', 'Escape'));
  assert.ok(listIn(m) === null && m.find('.pu-readybadge__button') === null);
  assert.equal(has(m), 'after');
});

test('read out once: as it is shown, as it can be played, what could not load, and that all is here; never a count, and not by each badge', () => {
  const store = createReadiness();
  heardNow();
  const m = mount(h(Fragment, null, h(ReadinessBadge, { store }), h(ReadinessBadge, { store }), h(ReadinessBadge, { store: createReadiness() })));
  tell(store, need('a', { soon: true }), need('b'), need('c', { name: 'Chorus.wav' }), need('d'));
  assert.equal(heardNow(), '');
  go(420);
  assert.equal(heardNow(), 'Loading what this piece needs.');
  tell(store, { id: 'a', state: 'ready' });
  go(200);
  assert.equal(heardNow(), 'Ready to play.');
  tell(store, { id: 'b', state: 'ready' });
  go(200);
  assert.equal(heardNow(), '');
  tell(store, { id: 'c', state: 'failed', reason: 'The server did not answer' });
  go(200);
  assert.equal(heardNow(), 'Chorus.wav: Could not load. The server did not answer.');
  // A badge that comes later says nothing again.
  m.render(h(Fragment, null, h(ReadinessBadge, { store }), h(StrictMode, null, h(ReadinessBadge, { key: 'new', store }))));
  go(200);
  assert.equal(heardNow(), '');
  tell(store, { id: 'c', state: 'ready' }, { id: 'd', state: 'ready' });
  go(800);
  assert.equal(heardNow(), 'Everything is here.');
});

test('a thousand words of one second are six drawings at most, and the ring fills on the page between them', async () => {
  const store = createReadiness();
  let drawings = 0;
  const all = 1289;
  const m = mount(h(Profiler, { id: 'badge', onRender: () => void (drawings += 1) }, h(ReadinessBadge, { store })));
  tell(store, ...Array.from({ length: all }, (_, i) => need(`n${i}`, { bytes: 1000 })));
  go(420);
  const share = (): number => Number(badge(m).style.getPropertyValue('--pu-ready-share'));
  assert.equal(share(), 0);
  drawings = 0;
  for (let i = 0; i < 1000; i += 1) {
    tell(store, { id: `n${i}`, state: 'ready' });
    act(() => pass(1));
  }
  assert.ok(drawings >= 4 && drawings <= 6, `${drawings} drawings`);
  // No drawing between, and yet it has gone on.
  drawings = 0;
  tell(store, ...Array.from({ length: 100 }, (_, i) => ({ id: `n${1000 + i}`, state: 'ready' as const })));
  await act(async () => void (await new Promise((done) => dom.requestAnimationFrame(done))));
  assert.equal(drawings, 0);
  assert.ok(Math.abs(share() - 1100 / all) < 1e-3, String(share()));
});

test('on a server every badge is at rest, and the page takes it over with nothing said, whatever has come since', async () => {
  const store = createReadiness();
  tell(store, ...here(2), need('a', { state: 'failed' }));
  const tree = h(StrictMode, null, h(ReadinessBadge, { store, rest: h('span', { id: 'saved' }, 'Saved'), onOpen: () => {} }));
  const markup = renderToString(tree);
  assert.match(markup, /Saved/);
  assert.doesNotMatch(markup, /could not load/);
  const host = dom.document.createElement('div');
  host.innerHTML = markup;
  dom.document.body.append(host);
  const faults: string[] = [];
  const said = console.error;
  console.error = (...words: unknown[]) => void faults.push(words.map(String).join(' '));
  try {
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(host, tree, { onRecoverableError: (e) => faults.push(String(e)) });
    });
    assert.deepEqual(faults, []);
    assert.equal(host.querySelector('.pu-readybadge__button')?.getAttribute('aria-label'), '1 could not load');
    act(() => root!.unmount());
  } finally {
    console.error = said;
    host.remove();
  }
});

test('a wavering finger presses it as a hand does, and holding it down gives no menu of its own', () => {
  const store = createReadiness();
  tell(store, need('a'));
  const m = mount(h(Bar, { store }));
  go(420);
  act(() => pointer(button(m), 'pointerdown', 10, { pointerType: 'touch' }));
  go(120);
  act(() => pointer(button(m), 'pointermove', 13, { pointerType: 'touch' }));
  act(() => pointer(button(m), 'pointerup', 13, { pointerType: 'touch', buttons: 0 }));
  act(() => void button(m).dispatchEvent(new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  assert.ok(listIn(m) !== null);
});
