// What a Dial goes on with once the hand is off it, a scale let go with speed or a run of minus and plus, is kept where
// it stands by the next act on anything else: once, to the thing it began on, and before anyone hears that act. Each part
// that has a Dial under a finger, in its own sheet or an application's; each way out of a sheet, and out of a popover; a
// page that takes the part away, or gives it another thing, by itself; one that gives the Dial another thing by a press, a
// click or a key; and its own minus and plus, which go on with it.
// Time is the file's own: its frames are the test clock's, and its timers are mocked and moved on with them.
import { dom, pointer } from './dom.test-helper.ts';
import { frame, useTestClock } from './clock.test-helper.ts';
import { cleanup, fire, mount, typeKey, watchListeners } from './render.test-helper.ts';
import { equalData, holds, inHold, judge, newProbe, settle, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { pressDown, pressWhere } from './press-where.test-helper.ts';
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, Fragment, StrictMode, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Angle } from './angle.ts';
import { BezierPad } from './bezier-pad.ts';
import { ColourPicker } from './colour-picker.ts';
import { Dial, STEP_RUN_MS } from './dial.ts';
import { Pair } from './pair.ts';
import { Popover } from './popover.ts';
import { Sheet, SheetSteerContext, type Detent } from './sheet.ts';
import { SpringPad } from './spring-pad.ts';
import { StaggerPad } from './stagger-pad.ts';
import { Toaster, useToast, type ToastOptions, type Toasts } from './toast.ts';
import type { Commit } from './types.ts';
import { keepEdits } from './typing.ts';
import { useHistory, type History } from './use-history.ts';
import { ValueRange } from './value-range.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
before(() => mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }));
after(() => mock.timers.reset());
beforeEach(() => {
  heard = [];
  within.held = false;
});
afterEach(cleanup);

/** Time passing on the file's clock: a frame every 16 ms, and the timers due in that time. */
async function wait(ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 16) {
    await frame();
    await act(async () => mock.timers.tick(Math.min(16, left)));
  }
}

/** Longer than a run of minus and plus waits for its commit: what was not ended would be heard by then. */
const LATER = STEP_RUN_MS + 100;

const doc = dom.document;
const $ = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;
const click = (el: Element): void => fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
const running = (): boolean => doc.querySelector('.pu-dial[data-running]') !== null;
/** The sheet on top, while it is open. */
const sheet = (): HTMLElement => [...doc.querySelectorAll<HTMLElement>('.pu-sheet:not([data-closing])')].at(-1)!;
const isOpen = (): boolean => sheet() !== undefined;

/** What the application hears, in order. */
let heard: string[] = [];
const said = (): string[] => heard.filter((one) => one !== 'input');

// ------------------------------------------------------------------------------------------------------ what goes on

const FINGER = { pointerType: 'touch', pointerId: 2 };
/** Thrown along the first ruler: it lifts with speed, and the scale runs on. */
async function flick(by: { pointerType: string; pointerId: number } = FINGER): Promise<void> {
  const ruler = $('.pu-dial__ruler');
  await act(async () => pointer(ruler, 'pointerdown', 600, by));
  for (const x of [590, 570, 550, 530]) {
    await act(async () => pointer(ruler, 'pointermove', x, by));
    await frame();
  }
  await act(async () => pointer(ruler, 'pointerup', 530, { ...by, buttons: 0 }));
  assert.ok(running(), 'it runs on');
}
const step = (sign: 1 | -1): HTMLElement => doc.querySelectorAll<HTMLElement>('.pu-dial__step')[sign < 0 ? 0 : 1]!;
const GOES_ON: Readonly<Record<string, () => Promise<void>>> = {
  'a flick': flick,
  'plus pressed twice': async () => {
    pressWhere(step(1), 'touch');
    pressWhere(step(1), 'touch');
  },
};

// -------------------------------------------------------------------------------------- each part that has a Dial

type Events = Record<string, unknown> & { value: unknown };
type Part = { start: unknown; draw(events: Events): ReactNode; open?(): void; /** Its Dials have no minus and plus. */ compact?: boolean };
const GLOW = { label: 'Glow', step: 1, min: 0, max: 100, resetValue: 0 } as const;
const SIDES = [{ label: 'Width', step: 1, resetValue: 0, min: 0, max: 100 }, { label: 'Height', step: 1, resetValue: 0, min: 0, max: 100 }];

/** A sheet of the application's. */
function InSheet(props: { children: ReactNode }): ReactNode {
  const [at, setAt] = useState<Detent | 'closed'>('fit');
  const onDetent = (next: Detent | 'closed'): void => {
    heard.push(next);
    setAt(next);
  };
  return h(Sheet, { modal: true, closable: true, detents: ['fit'], detent: at, title: 'Panel', onDetent, children: props.children });
}
/** The colour picker, opened by a button: a sheet of its own. */
function Picked(events: Record<string, unknown>): ReactNode {
  const [open, setOpen] = useState(false);
  const from = useRef<HTMLButtonElement | null>(null);
  return h(Fragment, null, h('button', { type: 'button', ref: from, id: 'colour', onClick: () => setOpen(true) }, 'Colour'), h(ColourPicker, { open, onOpenChange: setOpen, anchor: from, ...events } as never));
}
const row = (): void => click($('.pu-value-row__name'));
/** What a hand still has hold of: a gesture that has begun and has no end yet. */
const UNDER_A_HAND: Readonly<Record<string, () => Promise<void>>> = {
  'a finger on the ruler': async () => {
    const ruler = $('.pu-dial__ruler');
    await act(async () => pointer(ruler, 'pointerdown', 600, FINGER));
    for (const x of [590, 570, 550, 530]) {
      await act(async () => pointer(ruler, 'pointermove', x, FINGER));
      await frame();
    }
  },
  'an arrow held on the ruler': async () => {
    const ruler = $('.pu-dial__ruler');
    act(() => ruler.focus());
    for (let i = 0; i < 3; i += 1) typeKey(ruler, 'ArrowRight');
  },
};
/** The finger lifts, the key comes up: with the part gone, nobody's. */
async function letGo(): Promise<void> {
  await act(async () => pointer(dom as never, 'pointerup', 530, { ...FINGER, buttons: 0 }));
  fire(doc.body, new dom.KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
  await wait(LATER);
}
const PARTS = {
  ValueRow: { start: 50, draw: (e) => h(ValueRow, { ...GLOW, ...e } as never), open: row },
  'a number of a BezierPad': { start: 'cubic-bezier(0.5, 0.2, 0.5, 0.8)', draw: ({ value, ...e }) => h(BezierPad, { ease: value, ...e } as never), open: () => click($('.pu-dialfield__readout')) },
  'the gap of a StaggerPad': { start: { gap: 0.05, order: 'reading', pace: 'linear', seed: 1 }, draw: ({ value, ...e }) => h(StaggerPad, { value, count: 5, ...e } as never), open: row },
  Angle: { start: 50, draw: (e) => h(ValueRow.Custom, { label: 'Turn', children: h(Angle, { label: 'Turn', resetValue: 0, ...e } as never) }), open: row },
  'a side of a Pair': { start: [50, 60], draw: (e) => h(Pair, { label: 'Size', sides: SIDES, ...e } as never), open: () => click($('.pu-pair__row')) },
  'an end of a ValueRange': { start: [20, 60], draw: (e) => h(ValueRow.Custom, { label: 'Span', children: h(ValueRange, { ...GLOW, label: 'Span', resetValue: [0, 100], ...e } as never) }), open: row },
  ColourPicker: { start: { value: '#406080' }, draw: (e) => h(Picked, e), open: () => click($('#colour')), compact: true },
  'a Dial in a sheet': { start: 50, draw: (e) => h(InSheet, null as never, h(Dial, { ...GLOW, ...e } as never)) },
  'a SpringPad in a sheet': { start: 'spring(0.6, 0.3)', draw: ({ value, ...e }) => h(InSheet, null as never, h(SpringPad, { ease: value, ...e } as never)) },
} satisfies Record<string, Part>;
const partOf = (name: keyof typeof PARTS): Part => PARTS[name];

/** The page takes the part away by itself, once it has asked for what goes on there. */
let takeOff: () => void;
function App(props: { probe: Probe<unknown>; part: Part }): ReactNode {
  const { value, onInput, onCommit, onCancel } = useConsumer(props.probe);
  const [there, stay] = useState(true);
  takeOff = () => act(() => (keepEdits(doc), stay(false)));
  return h('div', { 'data-density': 'touch' }, there && props.part.draw({
    value,
    onInput: (v: unknown) => (heard.push('input'), onInput(v)),
    onCommit: (c: Commit<unknown>) => (heard.push('commit'), onCommit(c)),
    onCancel: (v: unknown) => (heard.push('cancel'), onCancel(v)),
  }));
}
/** The part, its Dial open, and something that goes on in it. */
async function begin(part: Part, what: string, consumer: Consumer = 'E', round: (app: ReactNode) => ReactNode = (app) => app): Promise<Probe<unknown>> {
  const probe = newProbe<unknown>(consumer, part.start);
  mount(inHold(round(h(App, { probe, part }))));
  part.open?.();
  await wait(32);
  assert.ok(isOpen(), 'its sheet is open');
  await GOES_ON[what]!();
  for (let i = 0; i < 3; i += 1) {
    await wait(16);
    await act(async () => probe.tick());
  }
  assert.ok(probe.inputs.length > 0 && !probe.commits.length && !probe.cancels.length, 'nothing is kept yet');
  return probe;
}

const done = (): void => pressWhere(sheet().querySelector('.pu-sheet__done'), 'touch');

for (const name of Object.keys(PARTS) as (keyof typeof PARTS)[])
  for (const what of Object.keys(GOES_ON)) {
    const part = partOf(name);
    if (part.compact && what !== 'a flick') continue;
    test(`${name}: ${what}, then Done: one commit, of where it stands, under every kind of consumer`, async () => {
      let reference: unknown;
      for (const [consumer, held] of [['C'], ['E'], ['N'], ['E″'], ['C', true], ['E', true], ['CL', true]] as const) {
        const on = `${consumer}${held ? ' inside <HoldCommits>' : ''}`;
        within.held = held ?? false;
        const probe = await begin(part, what, consumer);
        const stands = probe.inputs.at(-1);
        const told = probe.inputs.length;
        done();
        assert.ok(!isOpen(), `${on}: closed`);
        assert.deepEqual([probe.commits.length, probe.cancels.length, probe.inputs.length], [1, 0, told], on);
        assert.ok(equalData(probe.commits[0]!.value, stands), `${on}: where it stands`);
        await wait(LATER);
        assert.deepEqual([probe.commits.length, probe.cancels.length, probe.inputs.length], [1, 0, told], `${on}: and nothing after it`);
        await settle(probe);
        reference ??= stands;
        holds(await judge(probe, { reference }), on);
        cleanup();
      }
    });
  }

// ------------------------------------------------------------------------------------------------ the page by itself

for (const name of Object.keys(PARTS) as (keyof typeof PARTS)[])
  for (const what of Object.keys(GOES_ON)) {
    const part = partOf(name);
    if (part.compact && what !== 'a flick') continue;
    test(`${name}: ${what}, then the page asks (keepEdits) and takes it away: one commit, of where it stands, under every kind of consumer`, async () => {
      for (const [consumer, held] of [['C'], ['E'], ['N'], ['E″'], ['C', true], ['CL', true]] as const) {
        const on = `${consumer}${held ? ' inside <HoldCommits>' : ''}`;
        within.held = held ?? false;
        const probe = await begin(part, what, consumer);
        const stands = probe.inputs.at(-1);
        const told = probe.inputs.length;
        takeOff();
        assert.ok(doc.querySelector('.pu-dial') === null, `${on}: gone`);
        await wait(LATER);
        assert.deepEqual([probe.commits.length, probe.cancels.length, probe.inputs.length], [1, 0, told], on);
        assert.ok(equalData(probe.commits[0]!.value, stands), `${on}: where it stands`);
        await settle(probe);
        holds(await judge(probe), on);
        cleanup();
      }
    });
  }

/** Two layers with one and the same value, and the part for the one that is chosen, by its `key`: the page chooses. */
type Keyed = { layers: Record<string, unknown>; told: string[]; choose(asks: boolean): void };
function OneOfTwo({ part, page }: { part: Part; page: Keyed }): ReactNode {
  const [layers, setLayers] = useState<Record<string, unknown>>({ a: part.start, b: part.start });
  const [chosen, choose] = useState('a');
  page.layers = layers;
  page.choose = (asks) =>
    act(() => {
      if (asks) keepEdits(doc);
      choose('b');
    });
  const put = (value: unknown): void => setLayers((all) => ({ ...all, [chosen]: value }));
  return h('div', { 'data-density': 'touch' }, part.draw({
    key: chosen,
    value: layers[chosen],
    onInput: (value: unknown) => (page.told.push(`${chosen} input`), put(value)),
    onCommit: (c: Commit<unknown>) => (page.told.push(`${chosen} commit`), put(c.value)),
    onCancel: (from: unknown) => (page.told.push(`${chosen} cancel`), put(from)),
  }));
}
for (const name of Object.keys(PARTS) as (keyof typeof PARTS)[])
  test(`${name}, with a \`key\` of what it edits: the page chooses another thing with the same value: no number of the one ever reaches the other, and asked first it is kept`, async () => {
    const part = partOf(name);
    for (const asks of [false, true])
      for (const [what, does] of [...Object.entries(GOES_ON), ...Object.entries(UNDER_A_HAND)]) {
        if (part.compact && what === 'plus pressed twice') continue;
        const on = `${what}${asks ? ', asked first' : ''}`;
        const page: Keyed = { layers: {}, told: [], choose() {} };
        mount(h(OneOfTwo, { part, page }));
        part.open?.();
        await wait(32);
        await does();
        await wait(32);
        const { a: stands } = page.layers;
        assert.ok(!equalData(stands, part.start), `${on}: it has moved`);
        page.choose(asks);
        await letGo();
        assert.ok(page.layers.b === part.start && page.told.every((one) => one.startsWith('a')), `${on}: ${page.told.join(', ')}`);
        if (asks && what in GOES_ON) {
          assert.deepEqual(page.told.filter((one) => one !== 'a input'), ['a commit'], on);
          assert.ok(equalData(page.layers.a, stands), on);
        }
        cleanup();
      }
  });

// --------------------------------------------------------------------------------------------- each way out of a sheet

/** A stand-in for the browser's close watcher: the system's Back is its onclose. */
const backs: { onclose: (() => void) | null }[] = [];
class Watcher {
  onclose: (() => void) | null = null;
  constructor() {
    backs.push(this);
  }
  destroy(): void {
    backs.splice(backs.indexOf(this), 1);
  }
}
const window_ = dom as unknown as { CloseWatcher?: unknown };
/** A finger that pulls the sheet down by its head, and lifts. */
async function pull(): Promise<void> {
  const head = sheet().querySelector('.pu-sheet__head')!;
  const by = { pointerType: 'touch', pointerId: 7 };
  await act(async () => pointer(head, 'pointerdown', 200, { y: 300, ...by }));
  for (const y of [320, 400, 560]) {
    await act(async () => pointer(head, 'pointermove', 200, { y, ...by }));
    await frame();
  }
  await act(async () => pointer(head, 'pointerup', 200, { y: 560, buttons: 0, ...by }));
}
const OUT: Readonly<Record<string, () => void | Promise<void>>> = {
  'its Done': done,
  'the dimmed page': () => pressWhere(sheet().parentElement!.querySelector('.pu-sheet__scrim'), 'touch'),
  'a pull down': pull,
  'the system’s Back': () => act(() => backs.at(-1)!.onclose!()),
  'the keys of its grabber': () => void typeKey(sheet().querySelector('.pu-sheet__grab')!, 'ArrowDown'),
  Esc: () => void typeKey(doc.activeElement!, 'Escape'),
};
for (const name of ['ValueRow', 'a SpringPad in a sheet'] as const)
  for (const what of Object.keys(GOES_ON))
    test(`${name}: ${what}, then its sheet closed in each of its ways: one commit, before anyone hears that it closes`, async () => {
      window_.CloseWatcher = Watcher;
      try {
        for (const [way, leave] of Object.entries(OUT)) {
          // Esc takes a running scale back: the next test.
          if (way === 'Esc' && what === 'a flick') continue;
          const probe = await begin(partOf(name), what);
          const stands = probe.inputs.at(-1);
          await leave();
          await wait(LATER);
          assert.ok(!isOpen(), `${way}: closed`);
          assert.ok(equalData(probe.commits[0]?.value, stands), `${way}: where it stands`);
          assert.deepEqual(said(), name === 'ValueRow' ? ['commit'] : ['commit', 'closed'], way);
          holds(await judge(probe), way);
          cleanup();
          heard = [];
        }
      } finally {
        delete window_.CloseWatcher;
      }
    });

test('Esc takes a running scale back, and its sheet stays; the next Esc closes it', async () => {
  const probe = await begin(partOf('a Dial in a sheet'), 'a flick');
  typeKey(doc.activeElement!, 'Escape');
  assert.ok(isOpen() && !running());
  assert.deepEqual([said(), probe.value()], [['cancel'], 50]);
  typeKey(doc.activeElement!, 'Escape');
  await wait(LATER);
  assert.ok(!isOpen());
  assert.deepEqual(said(), ['cancel', 'closed']);
});

test('the Esc that takes a running scale back is nobody else’s: no key of the page’s hears it, and the browser does nothing for it', async () => {
  const { probe } = alone();
  await flick();
  await wait(48);
  const hears = (event: Event): void => void heard.push((event as KeyboardEvent).key);
  dom.addEventListener('keydown', hears, true);
  doc.addEventListener('keydown', hears);
  try {
    assert.ok(typeKey(doc.body, 'Escape').defaultPrevented);
    assert.deepEqual([heard, probe.value, running()], [[], 50, false]);
    assert.ok(!typeKey(doc.body, 'Escape').defaultPrevented);
    assert.deepEqual(heard, ['Escape', 'Escape'], 'the next is the page’s');
  } finally {
    dom.removeEventListener('keydown', hears, true);
    doc.removeEventListener('keydown', hears);
  }
});

test('the system’s Back that goes back a page inside a sheet: what goes on in the page it leaves is kept first', async () => {
  window_.CloseWatcher = Watcher;
  try {
    for (const [what, goOn] of Object.entries(GOES_ON)) {
      const steps: number[][] = [];
      const Pages = (): ReactNode => {
        const [value, setValue] = useState(50);
        const [inner, setInner] = useState(true);
        const back = (): boolean => {
          if (inner) heard.push('back');
          flushSync(() => setInner(false));
          return inner;
        };
        const dial = h(Dial, { ...GLOW, value, onInput: setValue, onCommit: (c: Commit<number>) => (heard.push('commit'), steps.push([c.from, c.value]), setValue(c.value)) });
        return h('div', { 'data-density': 'touch' }, h(SheetSteerContext.Provider, { value: { back } }, h(InSheet, null as never, inner ? dial : `Glow ${value}`)));
      };
      mount(h(Pages));
      await wait(32);
      await goOn();
      await wait(48);
      act(() => backs.at(-1)!.onclose!());
      assert.deepEqual([heard, isOpen(), $('.pu-dial') === null], [['commit', 'back'], true, true], what);
      await wait(LATER);
      assert.equal(steps.length, 1, what);
      cleanup();
      heard = [];
    }
  } finally {
    delete window_.CloseWatcher;
  }
});

test('in StrictMode: a flick, then Done: one commit', async () => {
  const probe = await begin(partOf('ValueRow'), 'a flick', 'E', (app) => h(StrictMode, null, app));
  done();
  await wait(LATER);
  assert.deepEqual(said(), ['commit']);
  holds(await judge(probe), 'StrictMode');
});

// ---------------------------------------------------------------------------------------------------- another thing

const KINDS: Readonly<Record<string, { a: unknown; b: unknown; draw(events: Events): ReactNode; compact?: boolean }>> = {
  Dial: { a: 20, b: 70, draw: (e) => h(Dial, { ...GLOW, ...e } as never) },
  SpringPad: { a: 'spring(0.6, 0.3)', b: 'spring(2, 0)', draw: ({ value, ...e }) => h(SpringPad, { ease: value, ...e } as never) },
  ColourPicker: { a: { value: '#406080' }, b: { value: '#a03020' }, draw: (e) => h(ColourPicker, { inline: true, open: true, onOpenChange() {}, ...e } as never), compact: true },
};
/** Two layers, and one part for the one that is chosen: another is chosen as a pointer goes down on it, as it is clicked,
 *  or by ↓. It is drawn at once, as in a browser, where React has drawn it before the next listener hears the event. */
function Chooses(props: { kind: (typeof KINDS)[string]; read: { layers: Record<string, unknown>; chosen: string }; told: string[] }): ReactNode {
  const { kind, read, told } = props;
  const [layers, setLayers] = useState<Record<string, unknown>>({ a: kind.a, b: kind.b });
  const [chosen, choose] = useState('a');
  read.layers = layers;
  read.chosen = chosen;
  const other = (): void => flushSync(() => choose('b'));
  const put = (value: unknown): void => setLayers((all) => ({ ...all, [chosen]: value }));
  useEffect(() => {
    const down = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowDown') other();
    };
    dom.addEventListener('keydown', down as never);
    return () => dom.removeEventListener('keydown', down as never);
  }, []);
  return h(
    'div',
    { 'data-density': 'touch' },
    h('button', { type: 'button', id: 'down', onPointerDown: other }, 'Layer b, on the canvas'),
    h('button', { type: 'button', id: 'click', onClick: other }, 'Layer b, in the list'),
    kind.draw({
      value: layers[chosen],
      onInput: put,
      onCommit: (c: Commit<unknown>) => (told.push(`${chosen}: ${JSON.stringify(c.from)} to ${JSON.stringify(c.value)}`), put(c.value)),
      onCancel: (from: unknown) => (told.push(`${chosen}: back`), put(from)),
    }),
  );
}
const CHOOSE: Readonly<Record<string, () => void>> = {
  'as a pointer goes down on it': () => pressWhere($('#down'), 'touch'),
  'as it is clicked': () => pressWhere($('#click'), 'touch'),
  'by a key': () => void typeKey(doc.body, 'ArrowDown'),
};
for (const [name, kind] of Object.entries(KINDS))
  for (const what of Object.keys(GOES_ON)) {
    if (kind.compact && what !== 'a flick') continue;
    test(`${name}: ${what}, then another thing chosen: it is kept in the one it began on, and the other is left alone`, async () => {
      for (const [way, choose] of Object.entries(CHOOSE)) {
        const read = { layers: {} as Record<string, unknown>, chosen: '' };
        const told: string[] = [];
        mount(h(Chooses, { kind, read, told }));
        await wait(32);
        await GOES_ON[what]!();
        await wait(48);
        const { a: stands } = read.layers;
        assert.ok(!equalData(stands, kind.a), `${way}: it has moved`);
        choose();
        assert.equal(read.chosen, 'b', way);
        await wait(LATER);
        assert.deepEqual(told, [`a: ${JSON.stringify(kind.a)} to ${JSON.stringify(stands)}`], way);
        assert.deepEqual(read.layers, { a: stands, b: kind.b }, way);
        cleanup();
      }
    });
  }

// ------------------------------------------------------------------------------------------------------- in a popover

/** One Dial of the application's in a popover, with its history. */
function InPopover(props: { touch?: boolean; commits: Commit<number>[] }): ReactNode {
  const [value, setValue] = useState(50);
  const commit = (c: Commit<number>): void => {
    props.commits.push(c);
    setValue(c.value);
  };
  return h(
    'main',
    props.touch ? { 'data-density': 'touch' } : {},
    h(Popover, { label: 'Glow', trigger: h('button', { type: 'button' }, 'Glow'), defaultOpen: true, children: h(Dial, { ...GLOW, value, onInput: setValue, onCommit: commit, onCancel: setValue } as never) }),
    h('button', { type: 'button', id: 'after' }, 'After'),
  );
}
const inPopover = (): boolean => $('.pu-popover .pu-dial, .pu-sheet:not([data-closing]) .pu-dial') !== null;

test('in a popover at a desk: plus, then a press outside it, Esc, or ⇥ past its last control: one commit each', async () => {
  const LEAVE: Readonly<Record<string, () => void>> = {
    'a press outside': () => pressWhere($('#after'), 'mouse'),
    Esc: () => void typeKey(step(1), 'Escape'),
    '⇥': () => {
      const last = $('.pu-popover .pu-dial__reset');
      act(() => last.focus());
      typeKey(last, 'Tab');
    },
  };
  for (const [way, leave] of Object.entries(LEAVE)) {
    const commits: Commit<number>[] = [];
    mount(h(InPopover, { commits }));
    await wait(32);
    pressWhere(step(1), 'mouse');
    pressWhere(step(1), 'mouse');
    assert.ok(inPopover() && !commits.length, way);
    leave();
    await wait(LATER);
    assert.ok(!inPopover(), `${way}: closed`);
    assert.deepEqual(commits.map((c) => [c.from, c.value]), [[50, 52]], way);
    cleanup();
  }
});

test('in a popover that is a sheet, which goes as the finger lands outside it: a flick is kept, however long that press lasts', async () => {
  const commits: Commit<number>[] = [];
  mount(h(InPopover, { touch: true, commits }));
  await wait(32);
  await flick();
  await wait(48);
  const press = pressDown($('#after'), 'touch');
  assert.ok(!inPopover(), 'gone with the press');
  await wait(LATER);
  press.lift();
  assert.deepEqual([commits.length, commits[0]!.from], [1, 50]);
  assert.ok(commits[0]!.value > 60);
});

// ------------------------------------------------------------------------------------------- what the Dial has itself

let past: History;
type Heard = { inputs: number[]; commits: Commit<number>[]; cancels: number[]; value: number };
/** A Dial alone, on a page with a history and its keys. */
function Alone({ probe }: { probe: Heard }): ReactNode {
  const [value, setValue] = useState(50);
  const history = useHistory({ keys: true });
  past = history;
  probe.value = value;
  return h(Dial, {
    ...GLOW,
    about: h('span', null, 'How bright it is. ', h('a', { href: '#more' }, 'More')),
    onKey: () => heard.push(`key at ${value}`),
    value,
    onInput: (v: number) => (probe.inputs.push(v), setValue(v)),
    onCommit: (c: Commit<number>) => {
      heard.push('commit');
      probe.commits.push(c);
      setValue(c.value);
      history.record(c, setValue);
    },
    onCancel: (v: number) => (probe.cancels.push(v), setValue(v)),
  });
}
function alone(round: (page: ReactNode) => ReactNode = (page) => page) {
  const probe: Heard = { inputs: [], commits: [], cancels: [], value: 50 };
  const m = mount(round(h('div', { 'data-density': 'touch' }, h(Alone, { probe }))));
  return { probe, m, steps: () => probe.commits.map((c) => [c.from, c.value]) };
}
/** ↵ or Space on a button, as a browser gives it: the key, and the click it makes of it. */
const pressKey = (el: HTMLElement, key: 'Enter' | ' '): void => {
  act(() => el.focus());
  typeKey(el, key);
  fire(el, new dom.MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
};

test('its minus and plus go on together, by a mouse, a finger, ↵ or Space: one commit, 500 ms after the last', async () => {
  const BY: Readonly<Record<string, (el: HTMLElement) => void>> = {
    'a mouse': (el) => pressWhere(el, 'mouse'),
    'a finger': (el) => pressWhere(el, 'touch'),
    '↵': (el) => pressKey(el, 'Enter'),
    Space: (el) => pressKey(el, ' '),
  };
  for (const [by, press] of Object.entries(BY)) {
    const { probe, steps } = alone();
    for (const sign of [1, 1, -1, 1] as const) {
      press(step(sign));
      await wait(STEP_RUN_MS - 20);
    }
    assert.deepEqual([probe.inputs, steps()], [[51, 52, 51, 52], []], by);
    await wait(40);
    assert.deepEqual([steps(), probe.cancels], [[[50, 52]], []], by);
    cleanup();
  }
});

test('anything else of its own ends it first: its ruler, Reset, a link in its sentence; and a key is made of what was kept', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    const at = async () => {
      const page = alone();
      await goOn();
      await wait(48);
      heard = [];
      return { ...page, stands: page.probe.inputs.at(-1)! };
    };
    let { probe, steps, stands } = await at();
    pressWhere($('.pu-dial__about a'), 'touch');
    assert.deepEqual([steps(), running()], [[[50, stands]], false], `${what}, a link in its sentence`);
    await wait(LATER);
    assert.equal(probe.commits.length, 1, `${what}, a link in its sentence`);
    cleanup();

    ({ probe, steps, stands } = await at());
    pressWhere($('.pu-dial__reset'), 'touch');
    assert.deepEqual(steps(), [[50, stands], [stands, 0]], `${what}, Reset`);
    cleanup();

    ({ probe, steps, stands } = await at());
    const ruler = $('.pu-dial__ruler');
    await act(async () => pointer(ruler, 'pointerdown', 600));
    assert.deepEqual(steps(), [[50, stands]], `${what}, its ruler`);
    for (const x of [590, 584]) {
      await act(async () => pointer(ruler, 'pointermove', x));
      await frame();
    }
    await act(async () => pointer(ruler, 'pointerup', 584, { buttons: 0 }));
    assert.deepEqual(steps(), [[50, stands], [stands, stands + 2]], `${what}, its ruler`);
    cleanup();

    ({ probe, steps, stands } = await at());
    pressWhere($('.pu-dial__key .pu-keyframe'), 'touch');
    assert.deepEqual(heard, ['commit', `key at ${stands}`], what);
    cleanup();
  }
});

test('a press on its name or its sentence, which do nothing, lets it go on: one commit, at its own end', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON))
    for (const part of ['.pu-dial__name', '.pu-dial__label', '.pu-dial__about']) {
      const { probe, steps } = alone();
      await goOn();
      await wait(48);
      const runs = running();
      pressWhere($(part), 'touch');
      assert.deepEqual([steps(), running()], [[], runs], `${what}, ${part}`);
      for (let left = 200; left > 0 && !probe.commits.length; left -= 1) await wait(16);
      await wait(LATER);
      assert.deepEqual([steps(), running()], [[[50, probe.inputs.at(-1)!]], false], `${what}, ${part}`);
      cleanup();
    }
});

test('two on a page: what one goes on with is kept by a press on the other’s plus, before that one hears it', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    const told: string[] = [];
    const One = ({ label }: { label: string }): ReactNode => {
      const [value, setValue] = useState(50);
      return h(Dial, { ...GLOW, label, value, onInput: (v: number) => (told.push(`${label} ${v}`), setValue(v)), onCommit: (c: Commit<number>) => (told.push(`${label} kept at ${c.value}`), setValue(c.value)), onCancel: setValue });
    };
    mount(h('div', { 'data-density': 'touch' }, h(One, { label: 'Glow' }), h(One, { label: 'Blur' })));
    await wait(32);
    await goOn();
    await wait(48);
    const stands = told.at(-1)!.split(' ')[1];
    const before = told.length;
    const press = pressDown(doc.querySelectorAll('.pu-dial__step')[3]!, 'touch');
    assert.deepEqual(told.slice(before), [`Glow kept at ${stands}`], what);
    press.lift();
    await wait(LATER);
    assert.deepEqual(told.slice(before + 1), ['Blur 51', 'Blur kept at 51'], what);
    cleanup();
  }
});

test('a scale that runs is stopped by its own minus and plus as by any press, and they step from where it stood, on a page that applies commits alone', async () => {
  const BY: Readonly<Record<string, (el: HTMLElement) => void>> = {
    'a finger': (el) => pressWhere(el, 'touch'),
    'a mouse': (el) => pressWhere(el, 'mouse'),
    '↵': (el) => pressKey(el, 'Enter'),
    Space: (el) => pressKey(el, ' '),
    'a click with no press': click,
  };
  for (const [by, press] of Object.entries(BY))
    for (const sign of [1, -1] as const) {
      const steps: number[][] = [];
      let last = 0;
      const Page = (): ReactNode => {
        const [value, setValue] = useState(50);
        return h('div', { 'data-density': 'touch' }, h(Dial, { ...GLOW, value, onInput: (v: number) => void (last = v), onCommit: (c: Commit<number>) => (steps.push([c.from, c.value]), setValue(c.value)) }));
      };
      mount(h(Page));
      await wait(32);
      await flick();
      await wait(48);
      const stands = last;
      press(step(sign));
      assert.deepEqual([steps, last], [[[50, stands]], stands + sign], by);
      await wait(LATER);
      assert.deepEqual(steps, [[50, stands], [stands, stands + sign]], by);
      cleanup();
    }
});

test('a finger that lands on plus stops a scale that runs there and then, however long it is held', async () => {
  const { probe, steps } = alone();
  await flick();
  await wait(48);
  const stands = probe.inputs.at(-1)!;
  const press = pressDown(step(1), 'touch');
  assert.deepEqual([steps(), running()], [[[50, stands]], false]);
  await wait(LATER);
  assert.equal(probe.inputs.at(-1), stands, 'nothing moves under the finger');
  press.lift();
  await wait(LATER);
  assert.deepEqual(steps(), [[50, stands], [stands, stands + 1]]);
});

test('it is drawn before what was pressed hears the press, on a page that applies commits alone', async () => {
  for (const [what, goOn] of Object.entries(GOES_ON)) {
    let last = 0;
    const Page = (): ReactNode => {
      const [value, setValue] = useState(50);
      return h('div', { 'data-density': 'touch' }, h(Dial, { ...GLOW, value, onInput: (v: number) => void (last = v), onCommit: (c: Commit<number>) => setValue(c.value) }), h('button', { type: 'button', id: 'reads', onPointerDown: () => heard.push(`reads ${value}`) }, 'Export'));
    };
    mount(h(Page));
    await wait(32);
    await goOn();
    await wait(48);
    pressWhere($('#reads'), 'touch');
    assert.deepEqual(heard, [`reads ${last}`], what);
    cleanup();
    heard = [];
  }
});

test('what the page draws as it is kept is not pressed by the finger that kept it; what was pressed is, where it still is', async () => {
  // A line of tools in which Undo comes first with the first change, and a finger on the first word of the line: a tap's
  // click goes to what stands there once it has lifted.
  const first = (): HTMLElement => $('#tools b');
  const { getBoundingClientRect } = dom.Element.prototype;
  const tapFirst = (): void => {
    const on = first();
    const by = { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 5 };
    for (const type of ['pointerdown', 'pointerup']) fire(on, new dom.PointerEvent(type, by));
    const end = new dom.Event('touchend', { bubbles: true, cancelable: true });
    fire(on, end);
    if (!end.defaultPrevented) click(first());
  };
  doc.elementFromPoint = first;
  // What has left the page has no place on it.
  dom.Element.prototype.getBoundingClientRect = function (this: Element) {
    return this.isConnected ? new dom.DOMRect(100, 100, 80, 44) : new dom.DOMRect();
  };
  try {
    for (const [what, goOn] of Object.entries(GOES_ON))
      for (const [draws, pressed, then] of [['Undo', [], 'Undo'], ['nothing', ['Delete'], 'Delete'], ['Delete anew', ['Delete'], 'Delete'], ['its word anew', ['Delete'], 'Delete']] as const) {
        const Page = (): ReactNode => {
          const [value, setValue] = useState(50);
          const [changed, change] = useState(false);
          const anew = (part: string): string => (changed && draws === part ? 'anew' : 'as it was');
          const tool = (name: string): ReactNode => h('button', { type: 'button', key: name + anew('Delete anew'), onClick: () => heard.push(name) }, h('b', { key: anew('its word anew') }, name));
          return h(
            'div',
            { 'data-density': 'touch' },
            h('div', { id: 'tools' }, changed && draws === 'Undo' ? tool('Undo') : null, tool('Delete')),
            h(Dial, { ...GLOW, value, onInput: setValue, onCommit: (c: Commit<number>) => (heard.push('commit'), setValue(c.value), change(true)) }),
          );
        };
        mount(h(Page));
        await wait(32);
        await goOn();
        await wait(48);
        tapFirst();
        assert.deepEqual(heard, ['commit', ...pressed], `${what}, ${draws} drawn`);
        tapFirst();
        assert.deepEqual(heard, ['commit', ...pressed, then], `${what}, ${draws} drawn: the next tap`);
        cleanup();
        heard = [];
      }
  } finally {
    delete (doc as Partial<Document>).elementFromPoint;
    dom.Element.prototype.getBoundingClientRect = getBoundingClientRect;
  }
});

/** Something goes on in a Dial, and a toast has stood over its page for a moment. Its guards read the day's clock too. */
async function toasted(what: string, say: (record: (label: string) => () => boolean) => ToastOptions) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 });
  let toasts!: Toasts;
  const Reads = (): ReactNode => ((toasts = useToast()), null);
  const page = alone((app) => h(Toaster, null, h(Reads), app));
  const record = (label: string) => past.record({ value: 'done', from: 'undone', gesture: label, label }, (v) => void heard.push(`${label} ${v}`));
  await act(async () => void toasts.show(say(record)));
  await wait(400);
  await GOES_ON[what]!();
  await wait(48);
  heard = [];
  return page;
}
const clearToast = (): void => {
  cleanup();
  mock.timers.tick(10_000);
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  heard = [];
};

test('a toast’s Undo pressed while something goes on: its very act is undone, and the number is kept after it, once', async () => {
  const UNDO: Readonly<Record<string, (record: (label: string) => () => boolean) => ToastOptions>> = {
    'the step’s own undo': (record) => ({ title: 'Layer deleted', undo: record('Delete') }),
    'the history’s undo': (record) => (record('Delete'), { title: 'Layer deleted', undo: () => past.undo() }),
  };
  for (const what of Object.keys(GOES_ON))
    for (const [undo, say] of Object.entries(UNDO))
      for (const by of ['touch', 'mouse'] as const) {
        const { probe, steps } = await toasted(what, say);
        const on = `${what}, ${undo}, ${by}`;
        pressWhere($('.pu-toast__act'), by);
        const stands = probe.inputs.at(-1)!;
        assert.deepEqual([said(), steps(), running()], [['Delete undone', 'commit'], [[50, stands]], false], on);
        assert.ok($('.pu-toast[data-state="open"]') === null, `${on}: it has gone`);
        await wait(LATER);
        assert.equal(probe.commits.length, 1, on);
        await act(async () => void past.undo());
        assert.deepEqual([probe.value, past.index], [50, 0], `${on}: and one undo takes the number back`);
        clearToast();
      }
});

test('a toast’s action pressed while something goes on is told once the number is kept; a press on its words or its cross lets it go on', async () => {
  for (const what of Object.keys(GOES_ON)) {
    const { probe, steps } = await toasted(what, () => ({ title: 'Layer deleted', action: { label: 'Save', run: () => void heard.push(`saved ${probe.value}`) } }));
    pressWhere($('.pu-toast__act'), 'touch');
    assert.deepEqual([said(), steps()], [['commit', `saved ${probe.value}`], [[50, probe.inputs.at(-1)!]]], what);
    clearToast();
    for (const part of ['.pu-toast__line', '.pu-toast .pu-iconbutton']) {
      const { probe: on, steps: kept } = await toasted(what, () => ({ title: 'Layer deleted' }));
      const runs = running();
      pressWhere($(part), 'touch');
      assert.deepEqual([kept(), running()], [[], runs], `${what}, ${part}`);
      for (let left = 200; left > 0 && !on.commits.length; left -= 1) await wait(16);
      assert.deepEqual(kept(), [[50, on.inputs.at(-1)!]], `${what}, ${part}`);
      clearToast();
    }
  }
});

test('a key is another act: ⌘Z takes back the steps just made, and an arrow on the ruler steps on from where the scale stood', async () => {
  doc.documentElement.setAttribute('data-os', 'mac');
  const { probe, steps } = alone();
  await GOES_ON['plus pressed twice']!();
  typeKey(step(1), 'z', { metaKey: true });
  await wait(LATER);
  assert.deepEqual([steps(), probe.value, past.index], [[[50, 52]], 50, 0]);
  await act(async () => void past.redo());
  assert.equal(probe.value, 52);
  await flick();
  await wait(48);
  const stands = probe.inputs.at(-1)!;
  const ruler = $('.pu-dial__ruler');
  act(() => ruler.focus());
  typeKey(ruler, 'ArrowRight');
  fire(ruler, new dom.KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
  await wait(LATER);
  assert.deepEqual(steps().slice(1), [[52, stands], [stands, stands + 1]]);
});

test('a pen’s flick, of which some browsers make a click on the ruler: it runs on, to one commit at rest', async () => {
  const { probe, steps } = alone();
  const ruler = $('.pu-dial__ruler');
  await flick({ pointerType: 'pen', pointerId: 4 });
  for (const type of ['mouseup', 'click']) {
    const event = new dom.MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(event, 'isTrusted', { value: true });
    fire(ruler, event);
  }
  assert.ok(running());
  const told = probe.inputs.length;
  for (let i = 0; i < 200 && running(); i += 1) await frame();
  assert.ok(probe.inputs.length > told + 3, 'on its own');
  assert.deepEqual(steps(), [[50, probe.inputs.at(-1)!]]);
});

test('two hands on one: the steps go on while the ruler is let go with speed. Each ends in its own commit, and what still goes on is kept by a press', async () => {
  const { probe, m } = alone();
  await wait(32);
  const listeners = watchListeners();
  try {
    const ruler = $('.pu-dial__ruler');
    await act(async () => pointer(ruler, 'pointerdown', 600, FINGER));
    for (const x of [590, 570, 550, 530]) {
      if (x === 550) pressWhere(step(1), 'touch');
      await act(async () => pointer(ruler, 'pointermove', x, FINGER));
      await frame();
    }
    await act(async () => pointer(ruler, 'pointerup', 530, { ...FINGER, buttons: 0 }));
    await wait(LATER);
    assert.deepEqual([probe.commits.length, running()], [1, true], 'the steps have ended, the scale runs');
    pressWhere(doc.body, 'mouse');
    assert.deepEqual([probe.commits.length, running(), listeners.live()], [2, false, 0]);
    assert.notEqual(probe.commits[0]!.gesture, probe.commits[1]!.gesture);
    await wait(LATER);
    assert.deepEqual([probe.commits.length, probe.cancels.length], [2, 0]);
    m.unmount();
  } finally {
    listeners.stop();
  }
});

test('in a shadow root: plus pressed twice is one run, and a press beside it in there ends it', async () => {
  const host = doc.body.appendChild(doc.createElement('div'));
  const root = host.attachShadow({ mode: 'open' });
  const probe: Heard = { inputs: [], commits: [], cancels: [], value: 50 };
  mount(createPortal(h('div', { 'data-density': 'touch' }, h('p', null, 'Beside'), h(Alone, { probe })), root));
  await wait(32);
  const press = (selector: string): void => {
    const on = [...root.querySelectorAll(selector)].at(-1)!;
    for (const type of ['pointerdown', 'pointerup', 'click']) {
      const event = new dom.PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerType: 'mouse', detail: 1 });
      // As a browser has it: to the window, what an event came to in there is the root's host.
      Object.defineProperty(event, 'target', { get: () => (event.currentTarget === dom ? host : on) });
      fire(on, event);
    }
  };
  press('.pu-dial__step');
  press('.pu-dial__step');
  assert.deepEqual([probe.value, probe.commits.length], [52, 0]);
  press('p');
  assert.deepEqual(probe.commits.map((c) => [c.from, c.value]), [[50, 52]]);
  host.remove();
});

test('nothing is listened to at rest: before it goes on, once it is kept, taken back or at rest, and when the Dial goes', async () => {
  const listeners = watchListeners();
  try {
    alone().m.unmount();
    const none = listeners.live();
    const { m } = alone();
    await wait(32);
    const rest = listeners.live();
    for (const [what, goOn] of Object.entries(GOES_ON)) {
      await goOn();
      assert.ok(listeners.live() > rest, `${what}: heard`);
      pressWhere(doc.body, 'mouse');
      assert.equal(listeners.live(), rest, `${what}: kept`);
      await goOn();
      await wait(3200);
      assert.ok(!running());
      assert.equal(listeners.live(), rest, `${what}: at rest`);
    }
    await flick();
    typeKey(doc.body, 'Escape');
    assert.equal(listeners.live(), rest, 'taken back');
    await flick();
    m.unmount();
    assert.equal(listeners.live(), none, 'gone');
    for (const [what, goOn] of Object.entries(GOES_ON)) {
      const again = alone();
      await wait(32);
      await goOn();
      again.m.unmount();
      assert.equal(listeners.live(), none, `${what}: gone with it`);
    }
  } finally {
    listeners.stop();
  }
});
