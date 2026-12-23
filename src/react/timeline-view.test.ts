// A view in place of the Timeline's rows, as a part that wants to stand there sees it: it says so itself (a child of
// the Timeline or wrapped in something else), the head's zoom and its keys are its own, no key acts on rows nobody
// sees, a drag of theirs ends as it comes, and the rows return as they were left.
import { dom, frame, key, pointer } from './dom.test-helper.ts';
import { cleanup, mount } from './render.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, cloneElement, createElement as h, isValidElement, useState, type JSX, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { useBrowserLayoutEffect } from './parts.ts';
import { Timeline, type TimelineProps, type TimelineRow } from './timeline.ts';
import { useTimeline, type TimelineShared, type TimelineView } from './timeline-context.ts';

afterEach(cleanup);

const ROWS: TimelineRow[] = [
  { kind: 'bar', id: 'title', name: 'Title', from: 0, to: 4 },
  { kind: 'track', id: 'size', name: 'Size', depth: 1, keys: [{ id: 'a', t: 1, v: 0, ease: 'linear' }, { id: 'b', t: 2, v: 1, ease: 'linear' }] },
];

type Log = { asked: string[]; keys: string[]; times: [number, string][]; tl: TimelineShared | null };
const log: Log = { asked: [], keys: [], times: [], tl: null };

/** The least a view does: it stands, with a zoom of its own. */
function Film({ zoom = 3 }: { zoom?: number }): JSX.Element | null {
  const tl = useTimeline()!;
  log.tl = tl;
  useBrowserLayoutEffect(() => {
    const view: TimelineView = { zoom, most: 40, zoomBy: (by) => log.asked.push(`by ${Math.round(by * 100) / 100}`), fit: () => log.asked.push('fit'), strip: h('i', { className: 'film-strip' }) };
    return tl.stand(view);
  }, [zoom, tl.stand]);
  return tl.folded ? null : h('div', { className: 'film', tabIndex: 0 });
}
const FilmView = Object.assign(Film, { timelinePlace: 'view' as const });
/** The consumer's own part round it: nothing tells the Timeline from outside that a view is in there. */
const Wrapped = (): JSX.Element => h('section', null, h(Film));

let show: (view: ReactNode) => void;
let set: (props: Partial<TimelineProps>) => void;
function open(view: ReactNode, extra: Partial<TimelineProps> = {}) {
  Object.assign(log, { asked: [], keys: [], times: [], tl: null });
  function Page(): JSX.Element {
    const [on, setOn] = useState<ReactNode>(view);
    const [more, setMore] = useState<Partial<TimelineProps>>(extra);
    const [time, setTime] = useState(0);
    show = setOn;
    set = setMore;
    const props: TimelineProps = {
      length: 4,
      fps: 24,
      time,
      rows: ROWS,
      defaultZoom: 2,
      defaultSelected: ['a'],
      onTime: (t, how) => {
        log.times.push([t, how]);
        setTime(t);
      },
      onKeysCommit: (c) => void log.keys.push(c.label),
      onKeysCancel: () => void log.keys.push('cancelled'),
      ...more,
    };
    return h(Timeline, props, h(Timeline.Ruler, { key: 'r' }), h(Timeline.Playhead, { key: 'p' }), isValidElement(on) ? cloneElement(on, { key: 'v' }) : null);
  }
  return mount(h(Page));
}
const readout = (): string => dom.document.querySelector('.pu-timeline__readout')!.textContent!;
const button = (name: string): HTMLButtonElement => dom.document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const press = (el: Element, name: string, keys: KeyboardEventInit = {}) => act(async () => key(el, 'keydown', name, keys));

test('a view stands in place of the ruler and the rows, given as a child or wrapped in a part of the consumer’s', async () => {
  for (const view of [h(FilmView), h(Wrapped)]) {
    const m = open(view);
    assert.equal(m.all('.film').length, 1);
    assert.equal(m.all('.pu-timeline__frame, .pu-timeline__ruler, [role="treegrid"]').length, 0, 'no lanes under it');
    await act(async () => show(null));
    assert.equal(m.all('.film').length, 0);
    assert.equal(m.all('[role="treegrid"]').length, 1, 'gone, the rows are there again');
    m.unmount();
  }
});

test('a view that is a child is known from the first drawing: a server draws no rows that would then go', () => {
  const page = (child: ReactNode): string => renderToString(h(Timeline, { length: 4, fps: 24, time: 0, rows: ROWS, onTime: () => {} }, h(Timeline.Ruler, { key: 'r' }), child));
  assert.doesNotMatch(page(h(FilmView, { key: 'v' })), /treegrid|pu-timeline__ruler/);
  assert.match(page(h(FilmView, { key: 'v' })), /class="film"/);
  assert.match(page(null), /treegrid/);
});

test('the zoom in the head and its keys are the view’s while it stands, and the lanes’ own zoom waits', async () => {
  const m = open(h(FilmView));
  assert.equal(readout(), '300%');
  assert.equal(m.find('.pu-timeline__snap') === null, true, 'nothing in it snaps: the switch is not there');
  await act(async () => button('Zoom out').click());
  await act(async () => button('Zoom in').click());
  await act(async () => m.find<HTMLButtonElement>('.pu-timeline__readout')!.click());
  assert.deepEqual(log.asked, ['by 0.67', 'by 1.5', 'fit']);
  log.asked = [];
  const film = m.find('.film')!;
  await press(film, '+');
  await press(film, '-');
  await press(film, '!', { shiftKey: true, code: 'Digit1' });
  assert.deepEqual(log.asked, ['by 1.5', 'by 0.67', 'fit']);
  await act(async () => show(h(FilmView, { zoom: 40 })));
  assert.equal(readout(), '4000%');
  assert.equal(button('Zoom in').disabled, true, 'as near as it goes');
  assert.equal(button('Zoom out').disabled, false);
  await act(async () => show(null));
  assert.equal(readout(), '200%');
  assert.equal(m.find('.pu-timeline__snap') === null, false);
});

test('keys that act on rows do nothing while no row is seen; the moment’s own keys still work', async () => {
  const m = open(h(FilmView));
  const film = m.find('.film')!;
  for (const [name, keys] of [['Backspace', {}], ['Delete', {}], ['k', {}], ['d', { metaKey: true }], ['h', {}], ['F9', {}], ['a', { metaKey: true }]] as const) await press(film, name, keys);
  assert.deepEqual(log.keys, [], 'the chosen key is not deleted, copied or eased unseen');
  await press(film, 'ArrowRight');
  await press(film, 'End');
  await press(film, 'Home');
  assert.deepEqual(log.times, [[1 / 24, 'step'], [4, 'jump'], [0, 'jump']]);
  await act(async () => show(null));
  await press(m.find('[role="treegrid"]')!, 'Backspace');
  assert.equal(log.keys.length, 1, 'with the rows back it is chosen still, and deleted');
});

test('a view’s own ruler opens the menu of the timeline’s; what else is in the view has none of it', async () => {
  const m = open(h(FilmView));
  const film = m.find('.film')!;
  const menus = (): Element[] => [...dom.document.querySelectorAll('[role="menu"]')];
  await act(async () => log.tl!.menuAt(film, 10, 10, 'hold'));
  assert.equal(menus().length, 0);
  film.setAttribute('data-pu-strip', '');
  await act(async () => log.tl!.menuAt(film, 310, 120, 'hold'));
  assert.equal(menus().length, 1);
  assert.match(menus()[0]!.textContent!, /Timecode/);
  assert.equal((menus()[0] as HTMLElement).style.left, '310px', 'at the place it is asked for');
});

test('a key dragged as a view takes the rows’ place: the drag is cancelled, and its release does nothing', async () => {
  const m = open(null, { defaultZoom: 1 });
  const el = m.find('[data-pu-key="a"]')!;
  await act(async () => pointer(el, 'pointerdown', 400));
  for (const x of [420, 460]) {
    await act(async () => {
      pointer(dom, 'pointermove', x);
      await frame();
    });
  }
  await act(async () => show(h(FilmView)));
  await act(async () => pointer(dom, 'pointerup', 460));
  assert.deepEqual(log.keys, ['cancelled'], 'told once, as Esc would; the release commits nothing');
  await act(async () => show(null));
  assert.equal(m.find('.pu-timeline')!.hasAttribute('data-drag'), false);
});

test('an arrow held on a key as a view takes the rows’ place: what it has moved is committed, once, as its release would', async () => {
  const m = open(null, { defaultZoom: 1 });
  const el = m.find<HTMLElement>('[data-pu-key="a"]')!;
  await act(async () => el.focus());
  await press(el, 'ArrowRight');
  await press(el, 'ArrowRight', { repeat: true });
  assert.deepEqual(log.keys, [], 'while it is held there are inputs alone');
  await act(async () => show(h(FilmView)));
  assert.equal(log.keys.length, 1);
  await act(async () => key(m.find('.film')!, 'keyup', 'ArrowRight'));
  assert.equal(log.keys.length, 1);
});

test('the rows return where they were scrolled to, or with the moment in the middle when that shows it no more', async () => {
  const m = open(null, { defaultZoom: 8 });
  const lanes = (): HTMLElement => m.find('.pu-timeline__body')!;
  const scrollTo = (x: number, y: number) =>
    act(async () => {
      Object.assign(lanes(), { scrollLeft: x, scrollTop: y });
      lanes().dispatchEvent(new dom.Event('scroll'));
    });
  await scrollTo(0, 14);
  await act(async () => show(h(FilmView)));
  await act(async () => show(null));
  assert.deepEqual([lanes().scrollLeft, lanes().scrollTop], [0, 14], 'the moment (0 s) is in view: as it was left');
  // Eight rooms of 760 px for 4 s, 12 px in at each end: the moment 3 s is far past the first room.
  await act(async () => show(h(FilmView)));
  await act(async () => log.tl!.goTo(3, 'jump'));
  await act(async () => show(null));
  const at = 12 + (3 * (760 * 8 - 24)) / 4;
  assert.ok(Math.abs(lanes().scrollLeft - (at - 380)) < 1, `${lanes().scrollLeft} for ${at - 380}`);
});

test('folded, a view draws its own strip in the head; a strip the consumer gives comes first', async () => {
  const m = open(h(FilmView), { folded: true });
  assert.equal(m.all('.film').length, 0);
  assert.equal(m.all('.pu-timeline__strip .film-strip').length, 1);
  assert.equal(m.all('.pu-foldstrip').length, 0);
  await act(async () => set({ folded: true, strip: h('b', { className: 'own' }) }));
  assert.equal(m.all('.pu-timeline__strip .own').length, 1);
  assert.equal(m.all('.film-strip').length, 0);
});

test('what a view keeps is there on its return, and one that goes late does not take the next one’s place away', async () => {
  const m = open(h(FilmView));
  log.tl!.kept.set('film', 7);
  await act(async () => show(null));
  await act(async () => show(h(FilmView)));
  assert.equal(log.tl!.kept.get('film'), 7);
  let first: () => void = () => {};
  const view = (zoom: number): TimelineView => ({ zoom, most: 40, zoomBy: () => {}, fit: () => {} });
  await act(async () => void (first = log.tl!.stand(view(5))));
  await act(async () => void log.tl!.stand(view(6)));
  await act(async () => first());
  assert.equal(readout(), '600%');
  m.unmount();
});

test('a view that has just opened a longer scene can go to a moment past the length still given', async () => {
  open(h(FilmView));
  await act(async () => log.tl!.goTo(9, 'scrub'));
  await act(async () => log.tl!.goTo(9, 'scrub', 12));
  await act(async () => log.tl!.goTo(9, 'scrub', 2.01));
  assert.deepEqual(log.times, [[4, 'scrub'], [9, 'scrub'], [2.01, 'scrub']]);
});
