// useVirtualRows: a long list drawn in part. The window and six either side over a spacer as tall as every row; the
// row's height read from a drawn row (and again when it changes); React told only when the first or last row drawn
// changes; pinned rows kept wherever the window is; scrolling to a row; the window right at any scale.
import { dom } from './dom.test-helper.ts';
import { cleanup, mount, readings } from './render.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { browserResize } from './frame.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, useRef, useState } from 'react';
import { seenRows, useVirtualRows, type VirtualRows } from './use-virtual-rows.ts';

useTestClock();
afterEach(() => {
  cleanup();
  undoLayout?.();
  undoLayout = null;
});

let undoLayout: (() => void) | null = null;

/**
 * The layout a browser would give: every `.vr-row` `row` px tall, the scroller `view` px tall at `scale` of its own
 * size, and the list `listTop` px below the scroller's top (in the scroller's own pixels). The scroller keeps its
 * scrollTop as a browser does.
 */
function layout(row: number, view = 540, scale = 1, listTop = 0): { setRow(px: number | ((index: number) => number)): void; setTop(px: number): void } {
  const proto = dom.HTMLElement.prototype as unknown as Record<string, unknown>;
  const kept = new Map<string, PropertyDescriptor | undefined>();
  const find = (name: string): PropertyDescriptor | undefined => {
    let owner: object | null = dom.HTMLElement.prototype;
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    return owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
  };
  const tops = new WeakMap<HTMLElement, number>();
  let rowPx: number | ((index: number) => number) = row;
  const own = (name: string, get: (el: HTMLElement) => number | undefined, set?: (el: HTMLElement, v: number) => boolean) => {
    const had = find(name);
    kept.set(name, Object.getOwnPropertyDescriptor(dom.HTMLElement.prototype, name));
    Object.defineProperty(dom.HTMLElement.prototype, name, {
      configurable: true,
      get(this: HTMLElement) {
        const mine = get(this);
        return mine ?? (had?.get ? had.get.call(this) : had?.value);
      },
      set(this: HTMLElement, v: number) {
        if (set?.(this, v)) return;
        had?.set?.call(this, v);
      },
    });
  };
  const is = (el: HTMLElement, name: string) => el.classList?.contains(name);
  own('offsetHeight', (el) => (is(el, 'vr-row') ? (typeof rowPx === 'number' ? rowPx : rowPx(Number(el.dataset.index))) : is(el, 'vr-scroller') ? view : undefined));
  own('clientHeight', (el) => (is(el, 'vr-scroller') ? view : undefined));
  own('clientTop', (el) => (is(el, 'vr-scroller') ? 0 : undefined));
  own('scrollTop', (el) => (is(el, 'vr-scroller') ? (tops.get(el) ?? 0) : undefined), (el, v) => {
    if (!is(el, 'vr-scroller')) return false;
    tops.set(el, Math.max(0, v));
    return true;
  });
  const rect = proto.getBoundingClientRect as () => DOMRect;
  proto.getBoundingClientRect = function (this: HTMLElement) {
    const box = (top: number, height: number) => ({ left: 0, x: 0, top, y: top, width: 240 * scale, height, right: 240 * scale, bottom: top + height, toJSON() {} }) as DOMRect;
    if (is(this, 'vr-scroller')) return box(0, view * scale);
    if (is(this, 'vr-list')) {
      const sc = this.closest('.vr-scroller') as HTMLElement;
      return box((listTop - (tops.get(sc) ?? 0)) * scale, 100 * scale);
    }
    return rect.call(this);
  };
  undoLayout = () => {
    proto.getBoundingClientRect = rect;
    for (const [name, had] of kept) {
      if (had) Object.defineProperty(dom.HTMLElement.prototype, name, had);
      else delete proto[name];
    }
  };
  return { setRow: (px) => void (rowPx = px), setTop: (px) => void (listTop = px) };
}

type ListProps = {
  count: number;
  pinned?: number[];
  threshold?: number;
  gap?: number;
  ownList?: boolean;
  above?: number | string;
  stickyFor?: (first: number) => number | null;
  api: { current: VirtualRows | null; renders: number };
};

function List(props: ListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const rows = useVirtualRows({
    count: props.count,
    scroller,
    ...(props.ownList ? { list } : {}),
    ...(props.pinned ? { pinned: props.pinned } : {}),
    ...(props.threshold !== undefined ? { threshold: props.threshold } : {}),
    ...(props.gap !== undefined ? { gap: props.gap } : {}),
    ...(props.stickyFor ? { stickyFor: props.stickyFor } : {}),
    ...(props.above !== undefined ? { above: props.above } : {}),
  });
  props.api.current = rows;
  props.api.renders += 1;
  return h(
    'div',
    { ref: scroller, className: 'vr-scroller' },
    h(
      'div',
      { ref: list, className: 'vr-list', ...rows.listProps },
      rows.indices.map((i) => {
        const { ref, ...rest } = rows.rowProps(i);
        return h('div', { key: i, className: 'vr-row', id: `r${i}`, tabIndex: -1, ref, ...rest }, `Row ${i}`);
      }),
    ),
  );
}

const api = () => ({ current: null as VirtualRows | null, renders: 0 });
const drawn = () => Array.from(dom.document.querySelectorAll<HTMLElement>('.vr-row')).map((el) => Number(el.dataset.index));
const scroller = () => dom.document.querySelector<HTMLElement>('.vr-scroller')!;

/** What is read once a drawing stands has been read. */
const stood = (): Promise<void> => act(async () => undefined);

async function scrollTo(px: number): Promise<void> {
  act(() => {
    scroller().scrollTop = px;
    scroller().dispatchEvent(new dom.Event('scroll'));
  });
  await frame();
}

test('the rows seen: the first whose foot is below the top, the last whose top is above the foot', () => {
  assert.deepEqual(seenRows(0, 540, 1000, 29, 0), [0, 18]);
  assert.deepEqual(seenRows(290, 540, 1000, 29, 0), [10, 28]);
  assert.deepEqual(seenRows(289, 540, 1000, 29, 0), [9, 28], 'a row cut at the top is seen');
  assert.deepEqual(seenRows(0, 540, 10, 29, 0), [0, 9], 'never past the last row');
  assert.deepEqual(seenRows(6, 540, 1000, 28, 6), [0, 19], 'the pad above the first row');
  assert.deepEqual(seenRows(0, 540, 0, 29, 0), [0, -1]);
});

test('at the threshold every row is drawn in the flow; one more and only the window and six either side, over a spacer', async () => {
  layout(28);
  const a = api();
  const m = mount(h(List, { count: 40, api: a }));
  assert.equal(drawn().length, 40);
  assert.ok(m.find('.vr-list')!.getAttribute('data-virtual') === null);
  assert.equal(m.find<HTMLElement>('#r3')!.style.position, '', 'in the flow: no place of its own');
  assert.equal(a.current!.virtual, false);
  m.render(h(List, { count: 41, api: a }));
  assert.equal(a.current!.virtual, true);
  assert.equal(m.find('.vr-list')!.getAttribute('data-virtual'), '');
  assert.equal(m.find<HTMLElement>('.vr-list')!.style.height, `${41 * 28}px`, 'the spacer: every row’s pitch');
  // 540 px seen at the top: rows 0 to 19, and six after.
  assert.deepEqual(drawn(), Array.from({ length: 26 }, (_, i) => i));
  assert.equal(m.find<HTMLElement>('#r7')!.style.position, 'absolute');
  assert.equal(m.find<HTMLElement>('#r7')!.style.top, `${7 * 28}px`);
});

test('a 540 px scroller with 29 px rows, scrolled to row 10, draws 31 rows: the window and six either side', async () => {
  layout(29);
  const a = api();
  mount(h(List, { count: 1000, api: a }));
  await scrollTo(290);
  assert.deepEqual(drawn(), Array.from({ length: 31 }, (_, i) => i + 4));
  // Anywhere: never more than the rows that can be seen in part (20) and twelve.
  for (const at of [0, 17, 289, 1001, 14_000, 28_460]) {
    await scrollTo(at);
    assert.ok(drawn().length <= 32, `${at}: ${drawn().length}`);
  }
});

test('the 133 layers of a scene in a 540 px panel: about 27 rows in the page, not 133', async () => {
  layout(29);
  const a = api();
  mount(h(List, { count: 133, api: a }));
  assert.equal(drawn().length, 25);
  await scrollTo(1500);
  assert.ok(drawn().length >= 25 && drawn().length <= 32, String(drawn().length));
});

test('a scroll of less than a row draws nothing new; one that moves the first row draws once', async () => {
  layout(29);
  const a = api();
  mount(h(List, { count: 1000, api: a }));
  await scrollTo(290);
  const before = a.renders;
  await scrollTo(300);
  assert.equal(a.renders, before, 'by 10 px: no render');
  await scrollTo(320);
  assert.equal(a.renders, before + 1, 'by 30 px: one render');
  // Many scroll events in one frame are one reading.
  act(() => {
    for (const px of [350, 380, 410, 440]) {
      scroller().scrollTop = px;
      scroller().dispatchEvent(new dom.Event('scroll'));
    }
  });
  assert.equal(a.renders, before + 1, 'nothing before the frame');
  await frame();
  assert.equal(a.renders, before + 2, 'one render for the frame');
});

test('the pitch is measured: 28 px rows in compact and 52 px under touch give count × pitch, with no number in the script', async () => {
  const l = layout(28);
  const a = api();
  const m = mount(h(List, { count: 100, api: a }));
  assert.equal(m.find<HTMLElement>('.vr-list')!.style.height, '2800px');
  // The scope changes the row's height (the touch scope set on the panel): measured again from the drawn row.
  l.setRow(52);
  m.render(h(List, { count: 100, api: a }));
  await stood();
  assert.equal(m.find<HTMLElement>('.vr-list')!.style.height, '5200px');
  assert.equal(m.find<HTMLElement>('#r3')!.style.top, `${3 * 52}px`);
});

test('a gap is part of the pitch', () => {
  layout(28);
  const a = api();
  const m = mount(h(List, { count: 100, gap: 1, api: a }));
  assert.equal(m.find<HTMLElement>('.vr-list')!.style.height, '2900px');
  assert.equal(m.find<HTMLElement>('#r2')!.style.top, '58px');
});

test('a pinned row stays in the page wherever the window is, and keeps the keyboard', async () => {
  layout(28);
  const a = api();
  const m = mount(h(List, { count: 1000, pinned: [0], api: a }));
  const row = m.find<HTMLElement>('#r0')!;
  act(() => row.focus());
  await scrollTo(500 * 28);
  const still = m.find<HTMLElement>('#r0');
  assert.ok(still, 'row 0 is still drawn');
  same(still, row, 'the same element');
  same(dom.document.activeElement, row, 'focus stays on it');
  assert.equal(still!.style.top, '0px', 'at its own place');
  assert.ok(drawn().includes(500));
  assert.deepEqual(drawn().slice(0, 2), [0, 494], 'in order: the pinned row, then the window');
  // Without the pin it goes.
  m.render(h(List, { count: 1000, api: a }));
  assert.ok(m.find('#r0') === null);
});

test('a row pinned twice over (the focused one, also carried) is drawn once', async () => {
  layout(28);
  const m = mount(h(List, { count: 1000, pinned: [900, 2, 900], api: api() }));
  await frame();
  assert.deepEqual(drawn().filter((i) => i === 900), [900]);
  m.unmount();
});

test('scrollToIndex: nearest does not move for a row in view and moves the least for one out of it; third and start', async () => {
  layout(28);
  const a = api();
  mount(h(List, { count: 1000, api: a }));
  await scrollTo(280);
  a.current!.scrollToIndex(15);
  assert.equal(scroller().scrollTop, 280, 'in view: no scroll');
  a.current!.scrollToIndex(200);
  assert.equal(scroller().scrollTop, 200 * 28 + 2 * 28 - 540, 'below: just enough, with a row under it');
  a.current!.scrollToIndex(100);
  assert.equal(scroller().scrollTop, 100 * 28 - 28, 'above: just enough, with a row over it');
  a.current!.scrollToIndex(300, 'third');
  assert.equal(scroller().scrollTop, 300 * 28 - 180, 'a third of the way down');
  a.current!.scrollToIndex(300, 'start');
  assert.equal(scroller().scrollTop, 300 * 28);
  a.current!.scrollToIndex(0, 'third');
  assert.equal(scroller().scrollTop, 0, 'never above the top');
});

test('inside an element drawn at half its size the window is the one at full size for the same scroll', async () => {
  layout(28, 540, 1, 40);
  const one = api();
  const m = mount(h(List, { count: 1000, ownList: true, api: one }));
  await scrollTo(3000);
  const atOne = drawn();
  m.unmount();
  undoLayout?.();
  layout(28, 540, 0.5, 40);
  const half = api();
  mount(h(List, { count: 1000, ownList: true, api: half }));
  await scrollTo(3000);
  assert.deepEqual(drawn(), atOne);
  // The list starts 40 px down: row 0 is at 40 in the scroller's content.
  half.current!.scrollToIndex(400, 'start');
  assert.equal(scroller().scrollTop, 40 + 400 * 28);
});

test('the sticky row: asked of the component for the first row seen, and held only when it changes', async () => {
  layout(28);
  const a = api();
  const asked: number[] = [];
  mount(h(List, { count: 1000, stickyFor: (first) => (asked.push(first), first >= 10 ? 9 : null), api: a }));
  assert.equal(a.current!.sticky, null);
  await scrollTo(28 * 12);
  assert.equal(a.current!.sticky, 9);
  assert.equal(asked[asked.length - 1], 12);
});

test('indexAt: the row under a point of the list, rows not drawn included, or -1', async () => {
  layout(28);
  const a = api();
  mount(h(List, { count: 1000, api: a }));
  assert.equal(a.current!.indexAt(0), 0);
  assert.equal(a.current!.indexAt(27.9), 0);
  assert.equal(a.current!.indexAt(28), 1);
  assert.equal(a.current!.indexAt(28 * 900 + 3), 900);
  assert.equal(a.current!.indexAt(-1), -1);
  assert.equal(a.current!.indexAt(28 * 1000), -1);
});

test('one of several lists in a scroller, wholly out of sight, draws the one row that is measured; within a margin of it, its margin', async () => {
  // Six rows of 28 either side are 168 px: this list begins 169 px under what is seen.
  const { setTop } = layout(28, 540, 1, 540 + 169);
  mount(h(List, { count: 1000, ownList: true, api: api() }));
  assert.deepEqual(drawn(), [0]);
  await scrollTo(1);
  assert.deepEqual(drawn(), [0, 1, 2, 3, 4, 5, 6], 'a pixel nearer, the first rows are there before they are seen');
  // And as far over it: its last row, which is measured like any.
  const rows = 1000 * 28;
  await scrollTo(540 + 169 + rows + 168);
  assert.deepEqual(drawn(), [993, 994, 995, 996, 997, 998, 999]);
  await scrollTo(540 + 169 + rows + 169);
  assert.deepEqual(drawn(), [999]);
  setTop(0);
});

test('it is read again when what stands over it is another, though nothing of its own has changed', async () => {
  const { setTop } = layout(28, 540, 1, 5000);
  const m = mount(h(List, { count: 1000, ownList: true, above: 'ten rows', api: api() }));
  assert.deepEqual(drawn(), [0]);
  // The list over it has lost its rows, and this one has come up into view.
  setTop(0);
  m.render(h(List, { count: 1000, ownList: true, above: 'ten rows', api: api() }));
  await stood();
  assert.deepEqual(drawn(), [0], 'as far as it can know, nothing has moved');
  m.render(h(List, { count: 1000, ownList: true, above: 'none', api: api() }));
  await stood();
  assert.deepEqual(drawn(), Array.from({ length: 26 }, (_, i) => i));
});

test('other rows are drawn without a word asked of the page; what there is to read is read once they stand, before anything is painted', async (t) => {
  const l = layout(28);
  const a = api();
  const m = mount(h(List, { count: 1000, api: a }));
  await scrollTo(3000);
  const reads = readings();
  t.after(reads.stop);
  m.render(h(List, { count: 60, api: a }));
  assert.deepEqual(reads.take(), [], 'in the middle of the drawing');
  // The browser holds the scroller to what there is now.
  scroller().scrollTop = 60 * 28 - 540;
  await stood();
  assert.ok(reads.take().length > 0);
  assert.deepEqual(drawn(), Array.from({ length: 26 }, (_, i) => 34 + i), 'and no frame has gone by');
  // Taller rows, by the same drawing: their places are right before they are seen, too.
  l.setRow(52);
  m.render(h(List, { count: 60, api: a }));
  await stood();
  assert.equal(m.find<HTMLElement>('.vr-list')!.style.height, `${60 * 52}px`);
  // Gone before it is read: nothing is asked of what is not there.
  m.render(h(List, { count: 70, api: a }));
  m.unmount();
  await stood();
});

test('rows of two heights, which no one height can place, cost a few drawings and never hold the page', async () => {
  const l = layout(28);
  l.setRow((index) => (index % 2 ? 28 : 44));
  const a = api();
  mount(h(List, { count: 1000, api: a }));
  const before = a.renders;
  // By 44 px the first row drawn here is an odd one, by its 28 px an even one, and so on for ever.
  await scrollTo(5000);
  assert.ok(a.renders - before > 10 && a.renders - before < 60, `${a.renders - before} drawings`);
  assert.ok(drawn().length > 20);
  // What comes after it is read as ever.
  l.setRow(28);
  await scrollTo(2800);
  assert.equal(drawn()[0], 94);
});

test('a list in a box whose height is its page’s own state: dragged, hidden and shown, no size is changed while sizes are being told', async (t) => {
  layout(28);
  const box = { set: (_: number): void => undefined };
  function Page() {
    const [height, setHeight] = useState(300);
    box.set = setHeight;
    return h('div', { className: 'vr-box', style: { height } }, h(List, { count: 1000, api: api() }));
  }
  const boxed = (el: Element): number => parseFloat(el.closest<HTMLElement>('.vr-box')!.style.height);
  const sizes = browserResize(boxed);
  const errors: string[] = [];
  const failed = (event: Event): void => void errors.push((event as ErrorEvent).message);
  dom.addEventListener('error', failed);
  t.after(() => {
    dom.removeEventListener('error', failed);
    sizes.undo();
  });
  const m = mount(h(Page));
  Object.defineProperty(scroller(), 'clientHeight', { configurable: true, get: () => boxed(scroller()) });
  await frame();
  await act(async () => sizes.tell());
  const rows = (height: number): number[] => Array.from({ length: Math.ceil(height / 28) + 6 }, (_, i) => i);
  /** A frame: the page asks for its next height, which React draws once the frame is over, and the browser tells what the
   *  last one has made of the sizes. `told`: the rows there as it has been told, which are the ones painted. */
  const next = async (height: number): Promise<number[]> => {
    let told: number[] = [];
    await act(async () => {
      box.set(height);
      sizes.tell();
      told = drawn();
    });
    return told;
  };
  for (let height = 300; height <= 720; height += 7) await next(height);
  for (let height = 720; height >= 160; height -= 7) await next(height);
  assert.deepEqual(errors, [], 'dragged out and back');
  await next(300);
  await next(300);
  assert.deepEqual(drawn(), rows(300));
  // Hidden, and shown in the very next frame: painted with its rows.
  await next(0);
  await next(540);
  assert.deepEqual(await next(540), rows(540));
  assert.deepEqual(errors, [], 'hidden and shown');
  m.unmount();
});
