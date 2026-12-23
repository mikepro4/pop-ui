// What is typed is kept by a press elsewhere, once, before what was pressed hears its click, whether or not the press
// takes the keyboard from the field (typing.ts): each typed field, under every kind of consumer, inside and outside
// <HoldCommits>, undone exactly; each thing pressed; each place a field stands in; its own parts, which keep nothing; a
// scroll, a drag, an input method's word. (This DOM moves no focus by itself: a press here is one that takes none,
// unless a test says that the browser moves it, at the mousedown, as a browser does.)
import { dom } from './dom.test-helper.ts';
import { FRAME_MS, frame, runFrames, useTestClock } from './clock.test-helper.ts';
import { cleanup, mount, rightClick, typeKey, watchListeners } from './render.test-helper.ts';
import { CONSUMERS, holds, inHold, judge, newProbe, settle, typeInto, useConsumer, within, type Consumer, type Probe } from './consumers.test-helper.ts';
import { measure } from './frame.test-helper.ts';
import { same } from './safe-assert.test-helper.ts';
import { afterEach, beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement as h, StrictMode, useEffect, useRef, useState, type ReactNode } from 'react';
import { Angle } from './angle.ts';
import { Button } from './button.ts';
import { ChoiceTurn } from './choice-turn.ts';
import { ColourPicker } from './colour-picker.ts';
import { Dial, TYPE_WAIT_MS } from './dial.ts';
import { Dialog } from './dialog.ts';
import { EaseLibrary } from './ease-library.ts';
import { EditorShell, useEditorShell } from './editor-shell.ts';
import { Focus } from './focus-point.ts';
import { FontPicker } from './font-picker.ts';
import { Frame } from './frame.ts';
import { Handle } from './handle.ts';
import { Inspector } from './inspector.ts';
import { JobRows } from './job-rows.ts';
import { Layers, type LayersProps } from './layer-tree.ts';
import { LayerRow } from './layer-row.ts';
import { LibraryBrowser } from './library-browser.ts';
import { Pair } from './pair.ts';
import { Panel } from './panel.ts';
import { PictureField } from './picture-field.ts';
import { Popover } from './popover.ts';
import { IN_FLIGHT_MS } from './second-press.ts';
import { Section } from './section.ts';
import { Select } from './select.ts';
import { Sheet } from './sheet.ts';
import { Steps } from './steps.ts';
import type { TurnOf } from './talk-model.ts';
import { Talk } from './talk.ts';
import { TextField, Textarea } from './text-field.ts';
import { Toaster, useToast, type ToastOptions, type Toasts } from './toast.ts';
import { Switch } from './toggle.ts';
import { TopBar } from './top-bar.ts';
import type { Commit } from './types.ts';
import { CLICK_WAIT, useTyping } from './typing.ts';
import { useHistory, type History } from './use-history.ts';
import { useKeys, type KeyBinding } from './use-keys.ts';
import { useOverlay } from './use-overlay.ts';
import { Value } from './value.ts';
import { ValueRow } from './value-row.ts';

useTestClock();
beforeEach((t) => {
  within.held = /inside <HoldCommits>/.test(t.name);
});
afterEach(() => {
  cleanup();
  mock.timers.reset();
  timed = false;
});

const doc = dom.document;
const $ = <E extends Element = HTMLElement>(selector: string): E => doc.querySelector<E>(selector)!;

// ------------------------------------------------------------------------------------------------- the typed fields

/** Whether the test has the timers in hand already. */
let timed = false;
const useTimers = (): void => {
  mock.timers.enable({ apis: ['setTimeout'] });
  timed = true;
};

type Events = Record<string, unknown> & { value: unknown };
type Part = {
  start: unknown;
  /** What is typed, and the value it makes. */
  typed: string;
  end: unknown;
  /** Typed on after it: what is typed then, and its value. */
  more: string;
  then: unknown;
  draw(events: Events): ReactNode;
  field(): HTMLInputElement;
  /** Before it can be typed in. */
  open?(): void;
};
/** A point of a picture, in the middle of it down. */
const at = (x: number) => ({ x, y: 0.5, crop: null });
const NUMBER = { label: 'Width', step: 1, resetValue: 0, min: 0, max: 999 } as const;
const KINDS = { text: { name: 'Text', icon: () => h('svg'), hue: 1 } } as unknown as LayersProps['kinds'];
/** The tree of one layer, whose name is the consumer's value. */
const Named = (events: Events): ReactNode =>
  h(Layers, {
    nodes: [{ id: 'a', kind: 'text', name: events.value as string }, { id: 'b', kind: 'text', name: 'Other' }],
    kinds: KINDS,
    selected: [],
    onSelect() {},
    onRename: (_id: string, c: Commit<string>) => (events.onCommit as (c: Commit<string>) => void)(c),
  });
const PARTS = {
  Value: { start: 4, typed: '55', end: 55, more: '56', then: 56, draw: (e) => h(Value, { ...NUMBER, unit: 'px', prefix: 'W', ...e } as never), field: () => $('.pu-value__input') },
  ValueRow: { start: 4, typed: '55', end: 55, more: '56', then: 56, draw: (e) => h(ValueRow, { ...NUMBER, ...e } as never), field: () => $('.pu-value__input') },
  Angle: { start: 4, typed: '55', end: 55, more: '56', then: 56, draw: (e) => h(Angle, { label: 'Turn', resetValue: 0, ...e } as never), field: () => $('.pu-value__input') },
  'one number of a Pair': { start: [4, 8], typed: '55', end: [55, 8], more: '56', then: [56, 8], draw: (e) => h(Pair, { label: 'Size', sides: [{ label: 'Width', step: 1, resetValue: 0 }, { label: 'Height', step: 1, resetValue: 0 }], ...e } as never), field: () => $('.pu-value__input') },
  'a Dial’s figure': {
    start: 4,
    typed: '55',
    end: 55,
    more: '56',
    then: 56,
    draw: (e) => h(Dial, { ...NUMBER, typing: 'keyboard', ...e } as never),
    field: () => $('.pu-dial__input'),
    open() {
      const ours = !timed;
      if (ours) mock.timers.enable({ apis: ['setTimeout'] });
      act(() => $('.pu-dial__figure').click());
      act(() => mock.timers.tick(TYPE_WAIT_MS));
      if (ours) mock.timers.reset();
    },
  },
  'a number of a Focus': { start: at(0.5), typed: '70', end: at(0.7), more: '71', then: at(0.71), draw: (e) => h(Focus, { picture: null, ratio: 1.6, ...e } as never), field: () => $('.pu-value__input') },
  TextField: { start: 'Title', typed: 'Titles', end: 'Titles', more: 'Titles 2', then: 'Titles 2', draw: (e) => h(TextField, { label: 'Name', ...e } as never), field: () => $('.pu-textfield__input') },
  'TextField in a row': { start: 'Title', typed: 'Titles', end: 'Titles', more: 'Titles 2', then: 'Titles 2', draw: (e) => h(ValueRow.Custom, { label: 'Name', children: h(TextField, { label: 'Name', ...e } as never) }), field: () => $('.pu-textfield__input') },
  Textarea: { start: 'Title', typed: 'Titles\n2', end: 'Titles\n2', more: 'Titles\n3', then: 'Titles\n3', draw: (e) => h(Textarea, { label: 'Name', ...e } as never), field: () => $('.pu-textarea__input') },
  'a layer’s name': { start: 'Title', typed: 'Titles', end: 'Titles', more: 'Titles 2', then: 'Titles 2', draw: Named, field: () => $('.pu-layerrow__field'), open: () => renameRow('a') },
  'a colour’s code': {
    start: { value: '#112233' },
    typed: '#ff0000',
    end: { value: '#ff0000' },
    more: '#00ff00',
    then: { value: '#00ff00' },
    draw: (e) => h(ColourPicker, { inline: true, open: true, onOpenChange() {}, ...e } as never),
    field: () => $('.pu-colourpicker__code input'),
  },
} satisfies Record<string, Part>;
type Kind = keyof typeof PARTS;
const KINDS_OF_FIELD = Object.keys(PARTS) as Kind[];
const partOf = (kind: Kind): Part => PARTS[kind];

const rowOf = (id: string): HTMLElement => $(`.pu-layerrow[role="treeitem"][data-id="${id}"]`);
function renameRow(id: string): void {
  act(() => rowOf(id).focus());
  typeKey(rowOf(id), 'F2');
}

/** What the application hears, in order: each input, commit and cancel of the field, and each click it was told of. */
let heard: string[] = [];
beforeEach(() => {
  heard = [];
});

/** The application: its value and its history, over the whole page, so that a click reads what stands as it comes. */
function App(props: { probe: Probe<unknown>; children(events: Events, value: unknown): ReactNode }): ReactNode {
  const { value, onInput, onCommit, onCancel } = useConsumer(props.probe, (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? [...v] : { ...v }) : v));
  const events: Events = {
    value,
    onInput: (v: unknown) => (heard.push('input'), onInput(v)),
    onCommit: (c: Commit<unknown>) => (heard.push('commit'), onCommit(c)),
    onCancel: (v: unknown) => (heard.push('cancel'), onCancel(v)),
  };
  return props.children(events, value);
}

/** A field on a page with a button that uses its value. */
async function type(kind: Kind, consumer: Consumer = 'E', page: (field: ReactNode, value: unknown) => ReactNode = (field, value) => h('div', null, field, h('button', { type: 'button', id: 'export', onClick: () => heard.push(`export ${JSON.stringify(value)}`) }, 'Export'))) {
  const part = partOf(kind);
  const probe = newProbe<unknown>(consumer, part.start);
  probe.shape = (v) => (typeof v === 'number' ? Math.min(50, v) : v);
  const m = mount(inHold(h(App, { probe, children: (events, value) => page(part.draw(events), value) })));
  part.open?.();
  act(() => part.field().focus());
  await typeInto(part.field(), part.typed);
  await act(async () => probe.tick());
  return { probe, part, m };
}

// ------------------------------------------------------------------------------------------------------- a press

type Way = {
  by?: 'mouse' | 'finger';
  /** What the browser does with the focus at its mousedown. */
  focus?: 'held' | 'moves';
  /** Whether it makes mouse events: none where a page prevents the default of the pointerdown. */
  mouse?: boolean;
  /** Whether it makes a click: a finger's tap where it finds nothing to click makes neither. */
  click?: boolean;
};
const send = (el: EventTarget, event: Event): Promise<void> => act(async () => void el.dispatchEvent(event));
const pointerAt = (el: EventTarget, type: string, by: 'mouse' | 'finger', x = 40, y = 40, more: PointerEventInit = {}): Promise<void> =>
  send(el, new dom.PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: by === 'mouse' ? 1 : 7, pointerType: by === 'mouse' ? 'mouse' : 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, ...more }));
/** A mouse event of the browser's own: trusted, as no event made here is by itself. */
const mouseAt = (el: EventTarget, type: string, detail = 1): Promise<void> => {
  const event = new dom.MouseEvent(type, { bubbles: true, cancelable: true, composed: true, detail });
  Object.defineProperty(event, 'isTrusted', { value: true });
  return send(el, event);
};
/** The click a screen reader has the browser make: of no pointer. Some browsers count it. */
const readerClicks = (el: EventTarget, detail = 0): Promise<void> => mouseAt(el, 'click', detail);
const scriptClicks = (el: HTMLElement): Promise<void> => act(async () => el.click());
/** What a browser that moves the focus does with it at a mousedown on `el`. */
const moveFocus = (el: Element): Promise<void> =>
  act(async () => {
    const to = el.closest<HTMLElement>('button, input, textarea, [tabindex]');
    if (to) to.focus();
    else (doc.activeElement as HTMLElement).blur();
  });
/** A press and its lift, with the events a browser sends for it, in their order. */
async function press(el: Element, { by = 'mouse', focus = 'held', click = true, mouse = click }: Way = {}): Promise<void> {
  const down = async (): Promise<void> => {
    if (!mouse) return;
    await mouseAt(el, 'mousedown');
    if (focus === 'moves') await moveFocus(el);
  };
  await pointerAt(el, 'pointerdown', by);
  if (by === 'mouse') await down();
  await pointerAt(el, 'pointerup', by);
  if (by === 'finger') await down();
  if (mouse) await mouseAt(el, 'mouseup');
  if (click) await mouseAt(el, 'click');
}
const WAYS: readonly (Way & { name: string })[] = [
  { name: 'a mouse’s, the page holding the focus', by: 'mouse' },
  { name: 'a finger’s, the focus left where it was', by: 'finger' },
  { name: 'a mouse’s, the browser moving the focus', by: 'mouse', focus: 'moves' },
  { name: 'a finger’s, the browser moving the focus', by: 'finger', focus: 'moves' },
  { name: 'a mouse’s, its mouse events prevented', by: 'mouse', mouse: false },
  { name: 'a finger’s, its mouse events prevented', by: 'finger', mouse: false },
];

for (const held of [false, true])
  for (const kind of KINDS_OF_FIELD)
    test(`${kind}, typed, then a button pressed: one commit before its click, whatever the application does${held ? ', inside <HoldCommits>' : ''}`, async () => {
      for (const consumer of CONSUMERS)
        for (const way of WAYS) {
          const { probe, part } = await type(kind, consumer);
          await press($('#export'), way);
          const what = `${kind}, ${consumer}, ${way.name}`;
          assert.deepEqual(heard.filter((x) => x !== 'input').map((x) => x.split(' ')[0]), ['commit', 'export'], what);
          if (consumer !== 'N') assert.equal(heard.at(-1), `export ${JSON.stringify(part.end)}`, `${what}: the click reads what was kept`);
          if (way.focus !== 'moves') same(doc.activeElement, part.field(), `${what}: the field goes on with the keyboard`);
          assert.equal(probe.cancels.length, 0, what);
          holds(await judge(probe, { reference: part.end }), what);
          cleanup();
          heard = [];
        }
    });

test('a store that applies late: one commit, applied as it comes, and undone exactly', async () => {
  for (const held of [false, true]) {
    within.held = held;
    for (const kind of KINDS_OF_FIELD)
      for (const consumer of ['L', 'CL'] as const) {
        const { probe, part } = await type(kind, consumer);
        await press($('#export'), { by: 'finger' });
        assert.deepEqual([probe.commits.length, probe.cancels.length], [1, 0], `${kind}, ${consumer}`);
        await settle(probe);
        holds(await judge(probe, { reference: part.end }), `${kind}, ${consumer}${held ? ', held' : ''}`);
        cleanup();
      }
  }
});

test('an application that refuses what was kept, or answers with its own: asked once, and the field then left asks nothing more', async () => {
  for (const kind of KINDS_OF_FIELD)
    for (const consumer of ['R=', 'R0', 'T'] as const) {
      const { probe, part } = await type(kind, consumer);
      const field = part.field();
      await press($('#export'));
      const typed = heard.filter((x) => x === 'commit').length;
      act(() => field.blur());
      assert.deepEqual([typed, probe.commits.length], [1, 1], `${kind}, ${consumer}`);
      cleanup();
      heard = [];
    }
});

test('typed on after it: another typing, begun from what was kept, and Esc takes back no more than that', async () => {
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind);
    await press($('#export'), { by: 'finger' });
    await typeInto(part.field(), part.more);
    await press($('#export'), { by: 'finger' });
    const [one, two] = probe.commits as Commit<unknown>[];
    assert.equal(probe.commits.length, 2, kind);
    assert.deepEqual([one!.from, one!.value, two!.from, two!.value], [part.start, part.end, part.end, part.then], kind);
    assert.notEqual(one!.gesture, two!.gesture);
    typeKey(part.field(), 'Escape');
    assert.equal(probe.commits.length, 2, `${kind}: Esc with nothing typed since`);
    assert.deepEqual(probe.value(), part.then, `${kind}: nothing to take back`);
    await act(async () => void probe.history().undo());
    await act(async () => void probe.history().undo());
    assert.deepEqual(probe.value(), part.start, `${kind}: two steps`);
    cleanup();
  }
  // Esc over what was typed since: that, and not what was kept.
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind);
    await press($('#export'));
    await typeInto(part.field(), part.more);
    typeKey(part.field(), 'Escape');
    assert.equal(probe.commits.length, 1, kind);
    assert.deepEqual(probe.value(), part.end, `${kind}: back to what was kept`);
    cleanup();
  }
});

for (const held of [false, true])
  test(`typed on, or stepped on, after what was kept: a new gesture from it, or from what the application still has once it answered false${held ? ', inside <HoldCommits>' : ''}`, async () => {
    for (const kind of KINDS_OF_FIELD)
      for (const consumer of [...CONSUMERS, 'R0', 'R='] as const)
        for (const more of ['typed', 'stepped'] as const) {
          const what = `${kind}, ${consumer}, ${more}`;
          const { probe, part } = await type(kind, consumer);
          const steps = typeof part.end !== 'string' && kind !== 'a colour’s code';
          if (more === 'stepped' && !steps) {
            cleanup();
            continue;
          }
          await press($('#export'), { by: 'finger' });
          // An application that gives nothing new and says nothing may only be late. Inside the hold the next typing
          // begins from what was kept (the layers do not read the hold). Outside it a text and a pair begin from what
          // they are given, and a number by itself goes on from what it kept, as after ↵. `false` is an answer.
          const silent = consumer === 'N' || consumer === 'R=';
          const follows = silent && (held ? kind === 'a layer’s name' : typeof part.end !== 'number');
          const kept = consumer === 'R0' ? part.start : part.end;
          if (more === 'typed') await typeInto(part.field(), part.more);
          else typeKey(part.field(), 'ArrowUp');
          await act(async () => probe.tick());
          await press($('#export'), { by: 'finger' });
          const [one, two] = probe.commits as Commit<unknown>[];
          assert.deepEqual([probe.commits.length, one!.from, two!.from], [2, part.start, follows ? part.start : kept], what);
          const number = (v: unknown): number => (Array.isArray(v) ? (v[0] as number) : typeof v === 'object' ? Math.round((v as { x: number }).x * 1e4) / 100 : (v as number));
          if (more === 'stepped') assert.equal(number(two!.value), number(kept) + 1, what);
          cleanup();
          heard = [];
        }
  });

test('a number the part keeps itself has moved, whatever the application answers: the next goes on from it', async () => {
  for (const kind of KINDS_OF_FIELD) {
    const part = partOf(kind);
    if (typeof part.end !== 'number' && !Array.isArray(part.end)) continue;
    const commits: Commit<unknown>[] = [];
    mount(h('div', null, part.draw({ defaultValue: part.start, onInput() {}, onCancel() {}, onCommit: (c: Commit<unknown>) => (commits.push(c), false) } as never), X()));
    part.open?.();
    act(() => part.field().focus());
    await typeInto(part.field(), part.typed);
    await press($('#x'), { by: 'finger' });
    typeKey(part.field(), 'ArrowUp');
    await press($('#x'), { by: 'finger' });
    assert.deepEqual(commits.map((c) => c.from), [part.start, part.end], kind);
    cleanup();
  }
});

// ---------------------------------------------------------------------------------------------- each thing pressed

/** An answer of a chat, with what it changed. */
const ANSWER: TurnOf<'answer'> = { kind: 'answer', id: 'a', by: 'Ada', state: 'done', text: 'It is slower now.', changes: [{ id: 'c', label: 'Slower title' }], undoable: true };
/** (A finger's first tap on an option shows it, and a mouse's press keeps it.) */
const pressed = (what?: unknown): void => void (what === null || heard.at(-1) === 'pressed' || heard.push('pressed'));

/** Of several, the one after the field (a Focus has a picture and handles of its own). */
const last = (selector: string): Element => [...doc.querySelectorAll(selector)].at(-1)!;
/** Things beside the field, each telling of its press; what is pressed on it, and what it tells. */
const THINGS: Record<string, { draw(): ReactNode; on(): Element; tells?: string }> = {
  'a button': { draw: () => h('button', { type: 'button', id: 'x', onClick: () => heard.push('pressed') }), on: () => $('#x'), tells: 'pressed' },
  'a switch': { draw: () => h(Switch, { label: 'On', defaultValue: false, onCommit: () => void heard.push('pressed') }), on: () => $('[role="switch"], .pu-switch input, input[type="checkbox"]'), tells: 'pressed' },
  'a select': { draw: () => h(Select<string>, { label: 'Fit', defaultValue: 'a', options: ['a', 'b'].map((value) => ({ value, label: value })), onCommit() {} }), on: () => $('.pu-select__field') },
  'bare ground': { draw: () => h('div', { id: 'x' }), on: () => $('#x') },
  'the page itself': { draw: () => null, on: () => doc.body },
  'another field': { draw: () => h(TextField, { label: 'Other', id: 'x', defaultValue: '', onCommit() {} }), on: () => $('#x') },
  'a layer beside it': { draw: () => h(Popover, { label: 'Beside', open: true, trigger: h('button', { type: 'button' }), children: h('button', { type: 'button', id: 'x', onClick: () => heard.push('pressed') }) }), on: () => $('#x'), tells: 'pressed' },
  'the picture': { draw: () => h(Frame, { title: 'Picture', onPicture: () => void heard.push('pressed') } as never), on: () => last('.pu-frame__picture'), tells: 'pressed' },
  'a picture’s point': { draw: () => h(Focus, { picture: null, ratio: 1.6, value: at(0.5), onInput() {}, onCommit() {} }), on: () => last('.pu-handle') },
  'a picture field': { draw: () => h(PictureField, { label: 'Fill', value: null, onChoose() {} }), on: () => $('.pu-picturefield__press') },
  'a font': { draw: () => h(FontPicker, { label: 'Font', defaultValue: null, families: [], onCommit() {} } as never), on: () => $('.pu-select__field') },
  'a change in a talk': { draw: () => h(Talk, { turns: [ANSWER], onGoTo: pressed }), on: () => $('.pu-talk__change'), tells: 'pressed' },
  '“Undo this” in a talk': { draw: () => h(Talk, { turns: [ANSWER], onUndo: pressed }), on: () => $('.pu-talk__undo button'), tells: 'pressed' },
  'an option of a choice': { draw: () => h(ChoiceTurn, { text: 'Two ways.', options: ['a', 'b'].map((id) => ({ id, name: id, why: 'So', picture: null })), kept: null, onPreview: pressed, onKeep: pressed }), on: () => $('.pu-restoptions__option'), tells: 'pressed' },
  'the line of some steps': { draw: () => h(Steps, { steps: [{ id: '1', label: 'Reads the piece', state: 'done' }], over: 'done', onOpenChange: pressed }), on: () => $('.pu-steps__fold'), tells: 'pressed' },
  'a job’s Stop': { draw: () => h(JobRows, { jobs: [{ id: 'j', title: 'Wide', state: 'making' }], onStop: pressed }), on: () => $('.pu-jobs__act'), tells: 'pressed' },
  'a handle on it': { draw: () => h(Frame, { title: 'Picture', children: h(Handle, { kind: 'point', x: 0.5, y: 0.5, label: 'Glow', onPress: () => heard.push('pressed'), onInput() {}, onCommit() {} }) } as never), on: () => last('.pu-handle'), tells: 'pressed' },
};

for (const [thing, { draw, on, tells }] of Object.entries(THINGS))
  test(`${thing} pressed: what is typed is kept once, before it hears of it, by every way of pressing`, async () => {
    for (const kind of KINDS_OF_FIELD)
      for (const way of WAYS) {
        const { probe, part } = await type(kind, 'C', (field) => h('div', null, field, draw()));
        await press(on(), way);
        const what = `${kind}, ${way.name}`;
        assert.deepEqual(heard.filter((x) => x === 'commit' || x === tells), ['commit', ...(tells ? [tells] : [])], what);
        holds(await judge(probe, { reference: part.end }), what);
        cleanup();
        heard = [];
      }
  });

// ------------------------------------------------------------------------------------------------------ each place

const X = (): ReactNode => h('button', { type: 'button', id: 'x' });
/** Where a field stands, and what is pressed there: another control, the place's own ground and its head, what is beside. */
const PLACES: Record<string, { around(field: ReactNode): ReactNode; pressed: readonly string[] }> = {
  'a panel': { around: (field) => h(Panel, { id: 'p', title: 'Light', children: h(Section, { title: 'Glow', children: h('div', null, X(), field) }) }), pressed: ['#x', '.pu-section__toggle', '.pu-panel__body', '.pu-panel__title'] },
  'a popover': { around: (field) => h('div', null, h(Popover, { label: 'P', defaultOpen: true, trigger: h('button', { type: 'button', id: 'trigger' }), children: h('div', null, X(), field) }), h('p', { id: 'beside' })), pressed: ['#x', '.pu-popover__body', '#trigger', '#beside'] },
  'a sheet': { around: (field) => h(Sheet, { modal: true, closable: true, title: 'S', defaultDetent: 'half', children: h('div', null, X(), field) }), pressed: ['#x', '.pu-sheet__body', '.pu-sheet__title', '.pu-sheet__grab', '.pu-sheet__scrim'] },
  'a sheet beside the page': { around: (field) => h('div', null, X(), h(Sheet, { title: 'S', defaultDetent: 'half', children: field })), pressed: ['#x', '.pu-sheet__body', '.pu-sheet__title'] },
  'a dialog': { around: (field) => h(Dialog, { open: true, onClose() {}, title: 'New preset', footer: X(), children: field }), pressed: ['#x', '.pu-dialog__body', '.pu-dialog__title', '.pu-dialog__close', '.pu-dialog__scrim'] },
  'an inspector': {
    around: (field) => h(Inspector, { id: 'i', tabs: [{ id: 'design', label: 'Design', icon: () => h('svg') }], tab: 'design', onTab() {}, subject: { kind: 'one', name: 'Title', icon: () => h('svg') }, children: h(Section, { title: 'Glow', children: h('div', null, X(), field) }) } as never),
    pressed: ['#x', '.pu-section__toggle', '.pu-panel__body'],
  },
  'a turn of the application’s own in a talk': {
    around: (field) => h(Talk, { turns: [ANSWER, { kind: 'custom', id: 'field', label: 'Name it', render: () => field }], onGoTo() {}, onUndo() {} }),
    pressed: ['.pu-talk__change', '.pu-talk__undo button', '.pu-talk__text', '.pu-talk__log'],
  },
  'the foot of a library': {
    around: (field) => h(LibraryBrowser, { open: true, onOpenChange() {}, kinds: [{ id: 'boxes', label: 'Boxes' }], kind: 'boxes', onKind() {}, items: [{ id: 'one', kind: 'boxes', name: 'One' }], renderPicture: () => null, onAdd() {}, foot: field }),
    pressed: ['[data-item="one"]', '.pu-librarybrowser__field', '.pu-librarybrowser__foot', '.pu-librarybrowser'],
  },
};
for (const [place, { around, pressed }] of Object.entries(PLACES))
  test(`in ${place}: a press on another control, on its ground, on its head and on what is beside it keeps what is typed, once`, async () => {
    for (const kind of KINDS_OF_FIELD)
      for (const at of pressed)
        for (const by of ['mouse', 'finger'] as const) {
          const { probe, part } = await type(kind, 'E', around);
          await press($(at), { by });
          holds(await judge(probe, { reference: part.end }), `${kind}, ${at}, ${by}`);
          assert.equal(probe.cancels.length, 0);
          cleanup();
        }
  });

/** Surfaces that a press outside takes away as it goes down, with the field in them. */
function Overlay({ children }: { children: ReactNode }): ReactNode {
  const [open, setOpen] = useState(true);
  const surface = useRef<HTMLDivElement>(null);
  useOverlay(open, surface, { onClose: (how) => (heard.push(how), setOpen(false)) });
  return open ? h('div', { ref: surface, id: 'over' }, children) : null;
}
function OpensStart(): ReactNode {
  const shell = useEditorShell();
  useEffect(() => shell.fold('p', false), [shell.form]);
  return null;
}
const CLOSING: Record<string, (field: ReactNode) => ReactNode> = {
  'an overlay of the application’s own': (field) => h('div', null, h(Overlay, null, field), X()),
  'a start panel opened over the picture': (field) =>
    h(EditorShell, {
      bar: h(OpensStart),
      start: h(Panel, { id: 'p', title: 'Layers', dock: { side: 'start', min: 200, max: 360, rest: 240 }, children: h('div', { id: 'over' }, field) }),
      end: h(Panel, { id: 'e', title: 'Inspector', dock: { side: 'end', min: 240, max: 400, rest: 264 }, children: null }),
      children: X(),
    }),
};
for (const [surface, around] of Object.entries(CLOSING))
  test(`${surface}, taken away by a press outside it: what is typed in it is kept first, once, by every way of pressing`, async () => {
    const sizes = [measure('pu-shell', 660, 900), measure('pu-shell__middle', 644, 836), measure('pu-shell__body', 644, 836)];
    try {
      for (const kind of KINDS_OF_FIELD)
        for (const way of WAYS) {
          const { probe, part } = await type(kind, 'E', around);
          await press($('#x'), way);
          assert.ok($('#over') === null, `${kind}: closed`);
          holds(await judge(probe, { reference: part.end }), `${kind}, ${way.name}`);
          assert.equal(probe.cancels.length, 0);
          cleanup();
        }
    } finally {
      for (const undo of sizes) undo();
    }
  });

// ------------------------------------------------------------------------------------------------- the order of it

test('by a mouse the text is kept as its button lifts, by a finger at the mouseup of its tap and not at its lift', async () => {
  await type('TextField');
  const el = $('#export');
  heard = [];
  await pointerAt(el, 'pointerdown', 'mouse');
  await mouseAt(el, 'mousedown');
  assert.deepEqual(heard, [], 'the browser may still move the focus');
  await pointerAt(el, 'pointerup', 'mouse');
  assert.deepEqual(heard, ['commit']);
  await mouseAt(el, 'click');
  assert.deepEqual(heard, ['commit', 'export "Titles"']);
  cleanup();

  await type('TextField');
  heard = [];
  await pointerAt($('#export'), 'pointerdown', 'finger');
  await pointerAt($('#export'), 'pointerup', 'finger');
  assert.deepEqual(heard, [], 'nothing is drawn again before the browser has found what the tap clicks');
  await mouseAt($('#export'), 'mousedown');
  assert.deepEqual(heard, []);
  await mouseAt($('#export'), 'mouseup');
  assert.deepEqual(heard, ['commit'], 'before its click, which turns a checkbox before anyone hears it');
  await mouseAt($('#export'), 'click');
  assert.deepEqual(heard, ['commit', 'export "Titles"']);
  cleanup();

  // A tap may stray a little: its click comes all the same.
  await type('TextField');
  heard = [];
  await pointerAt($('#export'), 'pointerdown', 'finger', 40, 40);
  await pointerAt($('#export'), 'pointermove', 'finger', 52, 40);
  await pointerAt($('#export'), 'pointerup', 'finger', 52, 40);
  assert.deepEqual(heard, []);
  await mouseAt($('#export'), 'mouseup');
  assert.deepEqual(heard, ['commit']);
});

test('a browser that moves the focus keeps it by itself at the mousedown, as ever: nothing comes after', async () => {
  for (const by of ['mouse', 'finger'] as const) {
    const { probe, part } = await type('TextField');
    const el = $('#export');
    heard = [];
    await pointerAt(el, 'pointerdown', by);
    if (by === 'finger') await pointerAt(el, 'pointerup', by);
    await mouseAt(el, 'mousedown');
    assert.deepEqual(heard, []);
    await moveFocus(el);
    assert.deepEqual(heard, ['commit'], by);
    if (by === 'mouse') await pointerAt(el, 'pointerup', by);
    await mouseAt(el, 'click');
    assert.deepEqual(heard, ['commit', 'export "Titles"'], by);
    holds(await judge(probe, { reference: part.end }), by);
    cleanup();
  }
});

test('a finger’s tap that makes no click: kept after CLICK_WAIT, or at the next press or key, whichever is first', async () => {
  useTimers();
  const ground = (field: ReactNode): ReactNode => h('div', null, field, h('p', { id: 'x' }));
  const { probe } = await type('TextField', 'E', ground);
  await press($('#x'), { by: 'finger', click: false });
  act(() => mock.timers.tick(CLICK_WAIT - 1));
  assert.equal(probe.commits.length, 0, 'its click may still come');
  act(() => mock.timers.tick(1));
  assert.deepEqual(probe.commits.map((c) => c.value), ['Titles']);
  cleanup();

  for (const next of ['a press', 'a key'] as const) {
    const again = await type('TextField', 'E', ground);
    const field = again.part.field();
    await press($('#x'), { by: 'finger', click: false });
    if (next === 'a press') await pointerAt(field, 'pointerdown', 'finger');
    else typeKey(field, 'Escape');
    assert.deepEqual([again.probe.commits.map((c) => c.value), again.probe.cancels.length], [['Titles'], 0], `${next}: the tap before it is over`);
    act(() => mock.timers.tick(CLICK_WAIT * 2));
    assert.equal(again.probe.commits.length, 1);
    cleanup();
  }
});

test('another pointer cancelled while a finger’s tap waits for its click: the tap is still over as a tap, and the text kept, once', async () => {
  useTimers();
  const { probe } = await type('TextField');
  await press($('#export'), { by: 'finger', click: false });
  await pointerAt($('#export'), 'pointercancel', 'finger', 40, 40, { pointerId: 8 });
  act(() => mock.timers.tick(CLICK_WAIT));
  assert.deepEqual(probe.commits.map((c) => c.value), ['Titles']);
});

test('a press whose lift was never heard, typed on after it, then the mouse moved with no button down: nothing is kept', async () => {
  const { probe, part } = await type('TextField');
  await pointerAt($('#export'), 'pointerdown', 'mouse', 40);
  await typeInto(part.field(), 'Titles too');
  await pointerAt($('#export'), 'pointermove', 'mouse', 140, 40, { buttons: 0 });
  assert.deepEqual([probe.commits.length, probe.cancels.length, part.field().value], [0, 0, 'Titles too']);
});

test('a finger that scrolls keeps nothing, and its typing goes on; pressed after it, one commit', async () => {
  useTimers();
  const { probe, part } = await type('TextField');
  await pointerAt($('#export'), 'pointerdown', 'finger', 40, 100);
  await pointerAt($('#export'), 'pointermove', 'finger', 40, 80);
  await pointerAt($('#export'), 'pointercancel', 'finger', 40, 80);
  act(() => mock.timers.tick(CLICK_WAIT * 2));
  assert.deepEqual([probe.commits.length, probe.cancels.length, part.field().value], [0, 0, 'Titles']);
  await typeInto(part.field(), 'Titles too');
  await press($('#export'), { by: 'finger' });
  assert.deepEqual(probe.commits.map((c) => [c.from, c.value]), [['Title', 'Titles too']]);
});

/** An element's own measures: what is seen of its content, and all of it. */
const measures = (el: Element, [clientWidth, clientHeight, scrollWidth, scrollHeight]: readonly number[]): void => {
  for (const [name, value] of Object.entries({ clientWidth, clientHeight, scrollWidth, scrollHeight })) Object.defineProperty(el, name, { configurable: true, value });
};
/** A mouse's press and lift at a point of an element, from its padding's own corner. */
const pressAt = async (el: Element, x: number, y: number): Promise<void> => {
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new dom.PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerdown' ? 1 : 0, clientX: x, clientY: y });
    Object.defineProperties(event, { offsetX: { value: x }, offsetY: { value: el === doc.documentElement ? y + 5000 : y } });
    await send(el, event);
  }
};

test('a press on a scrollbar keeps nothing: at the side, at the foot, at the left of what reads right to left, and the page’s own', async () => {
  const { probe } = await type('TextField', 'E', (field) => h('div', null, field, h('div', { id: 'down', style: { overflowY: 'auto' } }), h('div', { id: 'across', style: { overflowX: 'scroll' } })));
  for (const el of [$('#down'), $('#across'), doc.documentElement]) measures(el, [180, 100, 180, 900]);
  try {
    for (const el of ['#down', '#across']) for (const [x, y] of [[185, 40], [40, 105], [-8, 40]] as const) await pressAt($(el), x, y);
    await pressAt(doc.documentElement, 185, 40);
    assert.equal(probe.commits.length, 0);
    await pressAt(doc.documentElement, 40, 40);
    assert.equal(probe.commits.length, 1, 'the page’s own ground, however far it is scrolled');
  } finally {
    for (const name of ['clientWidth', 'clientHeight', 'scrollWidth', 'scrollHeight']) delete (doc.documentElement as unknown as Record<string, unknown>)[name];
  }
});

test('where nothing scrolls there is no scrollbar: the border of a button whose word is cut short, or that a badge hangs over, or of a box that has room for all of it, and an element in a line, which has no measures of its own', async () => {
  const things: Record<string, [string, readonly number[], number]> = {
    'a word cut short': ['hidden', [78, 26, 140, 26], -1],
    'a badge over the corner': ['visible', [78, 26, 86, 26], 78],
    'a box with room for all of it': ['auto', [180, 100, 180, 100], -1],
    'an element in a line': ['visible', [0, 0, 41, 18], 20],
  };
  for (const [name, [overflow, sizes, x]] of Object.entries(things)) {
    const { probe } = await type('TextField', 'E', (field) => h('div', null, field, h('button', { type: 'button', id: 'x', style: { overflowX: overflow, overflowY: overflow } })));
    measures($('#x'), sizes);
    await pressAt($('#x'), x, 10);
    assert.equal(probe.commits.length, 1, name);
    cleanup();
  }
});

test('a selection begun in the field and let go outside it, which clicks there, keeps nothing; one begun outside it does', async () => {
  const { probe, part, m } = await type('TextField');
  await pointerAt(part.field(), 'pointerdown', 'mouse', 5);
  await pointerAt($('#export'), 'pointermove', 'mouse', 90);
  await pointerAt($('#export'), 'pointerup', 'mouse', 90);
  await mouseAt(m.host, 'click');
  assert.equal(probe.commits.length, 0);
  await pointerAt($('#export'), 'pointerdown', 'mouse', 90);
  await pointerAt(part.field(), 'pointerup', 'mouse', 5);
  assert.equal(probe.commits.length, 1);
});

test('a checkbox and a radio, which the browser turns before their click is heard: the text kept in that click does not turn them back', async () => {
  const Page = (): ReactNode => {
    const [text, setText] = useState('Title');
    const [on, setOn] = useState(false);
    const [side, setSide] = useState('left');
    // What is kept is a step of the application's: the page is drawn again in the middle of the click.
    const [, step] = useState(0);
    const radio = (value: string): ReactNode => h('input', { type: 'radio', name: 'side', id: value, checked: side === value, onChange: () => (heard.push(value), setSide(value)) });
    return h('div', null, h(TextField, { label: 'Name', value: text, onInput: setText, onCommit: (c) => (heard.push('commit'), setText(c.value), step((n) => n + 1)) }), h('input', { type: 'checkbox', id: 'box', checked: on, onChange: (event: { target: HTMLInputElement }) => (heard.push(`${event.target.checked} after ${text}`), setOn(event.target.checked)) }), radio('left'), radio('right'));
  };
  const ways: Record<string, (el: HTMLElement) => Promise<void>> = {
    'a screen reader’s': (el) => readerClicks(el),
    'a mouse’s': (el) => press(el),
    'a finger’s, its mouse events prevented': (el) => press(el, { by: 'finger', mouse: false }),
    'a script’s, made of a finger’s tap': async (el) => (await press(el, { by: 'finger', click: false }), await scriptClicks(el)),
  };
  for (const [how, hit] of Object.entries(ways)) {
    mount(h(Page));
    const field = $<HTMLInputElement>('.pu-textfield__input');
    act(() => field.focus());
    await typeInto(field, 'One');
    await hit($('#box'));
    await typeInto(field, 'Two');
    await hit($('#right'));
    await typeInto(field, 'Three');
    await hit($('#box'));
    const box = (id: string): boolean => $<HTMLInputElement>(id).checked;
    assert.deepEqual([heard, box('#box'), box('#left'), box('#right')], [['commit', 'true after One', 'commit', 'right', 'commit', 'false after Three'], false, false, true], how);
    cleanup();
    heard = [];
  }
});

test('a screen reader’s click, which has no pointer and may count itself, keeps by where it lands, whatever was pressed before', async () => {
  for (const [detail, over] of [[0, true], [0, false], [1, true]] as const) {
    const { probe, part } = await type('TextField');
    // A press in the field, over with its click (and a screen reader's there too), or let go where none comes.
    await pointerAt(part.field(), 'pointerdown', 'mouse');
    await pointerAt(part.field(), 'pointerup', 'mouse');
    if (over) {
      await mouseAt(part.field(), 'click');
      await readerClicks(part.field());
    }
    assert.equal(probe.commits.length, 0);
    await readerClicks($('#export'), detail);
    assert.deepEqual([heard.slice(-2), probe.commits.length], [['commit', 'export "Titles"'], 1], `${detail}, ${over}`);
    cleanup();
  }
  // One given to the document itself lands outside of everything.
  const { probe } = await type('TextField');
  await readerClicks(doc);
  assert.equal(probe.commits.length, 1);
});

test('a script’s click is nobody’s press: nothing is kept, letter by letter, with a button down or none, and Esc puts back what was there', async () => {
  // As a switch does that tells the checkbox it stands for of its change, in an effect: here at each letter typed.
  const Page = (): ReactNode => {
    const [text, setText] = useState('Title');
    const box = useRef<HTMLInputElement>(null);
    useEffect(() => {
      if (text !== 'Title') box.current!.click();
    }, [text]);
    return h('div', null, h(TextField, { label: 'Name', value: text, onInput: setText, onCommit: () => heard.push('commit'), onCancel: setText }), h('input', { type: 'checkbox', ref: box, onClick: () => heard.push('click') }), X());
  };
  mount(h(Page));
  const field = $<HTMLInputElement>('.pu-textfield__input');
  act(() => field.focus());
  for (const letters of ['T', 'Ti', 'Tit']) await typeInto(field, letters);
  assert.deepEqual(heard, ['click', 'click', 'click']);
  await pointerAt($('#x'), 'pointerdown', 'mouse');
  await scriptClicks($('#x'));
  await send($('#x'), new dom.MouseEvent('click', { bubbles: true, detail: 1 }));
  assert.deepEqual(heard, ['click', 'click', 'click'], 'the button has not lifted yet');
  await pointerAt($('#x'), 'pointercancel', 'mouse');
  typeKey(field, 'Escape');
  assert.deepEqual([field.value, heard.includes('commit')], ['Title', false]);
});

test('a click a page makes itself of a finger’s tap, as it lifts, is that tap’s: what is typed is kept before it is heard, once; of a tap in the field, nothing is', async () => {
  const { probe, part } = await type('TextField');
  await press(part.field(), { by: 'finger', click: false });
  await scriptClicks($('#export'));
  assert.equal(probe.commits.length, 0);
  await press($('#export'), { by: 'finger', click: false });
  await scriptClicks($('#export'));
  assert.deepEqual(heard.slice(-2), ['commit', 'export "Titles"']);
  await mouseAt($('#export'), 'click');
  assert.equal(probe.commits.length, 1);
});

test('two typings of one page are both kept, but for one that ended as the other was', async () => {
  for (const ends of [false, true]) {
    const kept: string[] = [];
    const Two = (): ReactNode => {
      const one = useTyping({ keep: () => (one.end(), ends && two.end(), kept.push('one')), holds: () => false });
      const two = useTyping({ keep: () => (two.end(), kept.push('two')), holds: () => false });
      return h('button', { type: 'button', id: 'x', onFocus: (event: { currentTarget: Element }) => (one.begin(event.currentTarget), two.begin(event.currentTarget)) });
    };
    mount(h(Two));
    act(() => $('#x').focus());
    await press($('#x'));
    assert.deepEqual(kept, ends ? ['one'] : ['one', 'two']);
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------------- its own

test('a text’s own parts: a press on its icon, its unit, its clear or its own ground goes on with the typing; a control the application put there does not', async () => {
  for (const by of ['mouse', 'finger'] as const) {
    let to: string[] = [];
    const Own = (props: { end: ReactNode }): ReactNode => {
      const [value, setValue] = useState('Title');
      return h(TextField, { label: 'Name', value, clearable: true, icon: () => h('svg', { id: 'icon' }), trailing: props.end, onInput: setValue, onCommit: (c: Commit<string>) => (to.push(`${c.from} → ${c.value}`), setValue(c.value)) } as never);
    };
    const field = (): HTMLInputElement => $('.pu-textfield__input');
    const m = mount(h(Own, { end: h('b', { id: 'unit' }, 'px') }));
    act(() => field().focus());
    await typeInto(field(), 'Titles');
    for (const at of ['.pu-textfield__icon', '#unit', '.pu-textfield__well']) await press($(at), { by });
    assert.deepEqual(to, [], by);
    await press($('.pu-textfield__end button'), { by });
    assert.equal(field().value, '');
    await typeInto(field(), 'Two');
    assert.deepEqual(to, [], 'emptied, and typed on: one typing still');
    act(() => field().blur());
    assert.deepEqual(to, ['Title → Two']);
    m.unmount();

    to = [];
    mount(h(Own, { end: h('button', { type: 'button', id: 'go', onClick: () => to.push('go') }, h('i')) }));
    act(() => field().focus());
    await typeInto(field(), 'Titles');
    await press($('#go i'), { by });
    assert.deepEqual(to, ['Title → Titles', 'go'], by);
    cleanup();
  }
});

test('a number’s own: its unit goes on with the typing, the letter that scrubs it does not', async () => {
  for (const by of ['mouse', 'finger'] as const) {
    const { probe } = await type('Value');
    await press($('.pu-value__unit'), { by });
    assert.equal(probe.commits.length, 0);
    await press($('.pu-value__prefix'), { by });
    assert.deepEqual(probe.commits.map((c) => c.value), [55], by);
    cleanup();
  }
});

test('a text’s menu, with every level of it, and the sheet that holds it, are its own: a press there goes on with the typing', async () => {
  const menu = [{ id: 'size', label: 'Size', items: [{ id: 'auto', label: 'Auto', disabled: true }] }];
  for (const touch of [false, true]) {
    const probe = newProbe<unknown>('E', 'Title');
    mount(
      h('div', touch ? { 'data-density': 'touch' } : null, h(App, { probe, children: (events) => h(ValueRow.Custom, { label: 'Name', menu, children: h(TextField, { label: 'Name', ...events } as never) }) })),
    );
    const field = $<HTMLInputElement>('.pu-textfield__input');
    act(() => field.focus());
    await typeInto(field, 'Titles');
    rightClick(field);
    const surface = $('[data-pu-menu]').closest('.pu-sheet-layer') ?? $('[data-pu-menu]');
    const parts = [surface, ...Array.from(surface.querySelectorAll('.pu-sheet__grab, .pu-sheet__title, .pu-menu__separator, .pu-sheetmenu__separator, [data-pu-line="size"]'))];
    assert.ok(parts.length >= (touch ? 5 : 3));
    for (const el of parts) await press(el, { by: touch ? 'finger' : 'mouse' });
    const deep = Array.from(doc.querySelectorAll('[data-pu-menu-level="1"] [data-pu-line="auto"]'));
    assert.equal(deep.length, 1, 'its second level is open');
    await press(deep[0]!, { by: touch ? 'finger' : 'mouse' });
    assert.deepEqual([probe.commits.length, probe.cancels.length], [0, 0], touch ? 'a sheet' : 'a menu');
    cleanup();
  }
});

test('the larger field and the button that opens it are the text’s own', async () => {
  for (const touch of [false, true]) {
    const probe = newProbe<unknown>('E', 'Title');
    mount(h('div', touch ? { 'data-density': 'touch' } : null, h(App, { probe, children: (events) => h('div', null, partOf('TextField in a row').draw(events), h('button', { type: 'button', id: 'export', onClick: () => heard.push('export') })) })));
    const field = $<HTMLInputElement>('.pu-textfield__input');
    Object.defineProperties(field, { scrollWidth: { configurable: true, value: 300 }, clientWidth: { configurable: true, value: 100 } });
    act(() => field.focus());
    await typeInto(field, 'Titles');
    const by = touch ? 'finger' : 'mouse';
    await press($('.pu-textfield__end--expand button'), { by });
    const large = $<HTMLTextAreaElement>('.pu-textfield__large textarea');
    same(doc.activeElement, large);
    await typeInto(large as unknown as HTMLInputElement, 'Titles, longer');
    const surface = large.closest('.pu-popover, .pu-sheet-layer')!;
    for (const el of [large.parentElement!, surface.querySelector('.pu-popover__body, .pu-sheet__body')!]) await press(el, { by });
    assert.deepEqual([probe.commits.length, probe.cancels.length], [0, 0], by);
    if (touch) await press($('.pu-sheet__done'), { by });
    else await press($('#export'), { by });
    assert.deepEqual(probe.commits.map((c) => [c.from, c.value]), [['Title', 'Titles, longer']], by);
    assert.equal(probe.cancels.length, 0);
    cleanup();
  }
});

test('a finger held on another thing until its menu opens, which takes the keyboard: the text is kept as the hold is reached, once, and a line of that menu runs on it', async () => {
  useTimers();
  const { probe } = await type('TextField', 'E', (field, value) => h('div', null, field, h(ValueRow, { ...NUMBER, defaultValue: 1, onCommit() {}, menu: [{ id: 'use', label: 'Use', onSelect: () => heard.push(`use ${String(value)}`) }] } as never)));
  const name = $('.pu-value-row__name');
  await pointerAt(name, 'pointerdown', 'finger');
  act(() => mock.timers.tick(449));
  assert.equal(probe.commits.length, 0);
  act(() => mock.timers.tick(1));
  assert.equal(probe.commits.length, 1);
  assert.ok($('[data-pu-menu]').contains(doc.activeElement), 'the menu has the keyboard');
  await pointerAt(name, 'pointerup', 'finger');
  await press($('[data-pu-line="use"]'), { by: 'finger' });
  assert.deepEqual(heard.filter((x) => x !== 'input'), ['commit', 'use Titles']);
});

// --------------------------------------------------------------------------------------------- an input method's word

test('in the middle of an input method’s word nothing is kept: it is as the word ends, once', async () => {
  for (const kind of ['TextField', 'Textarea', 'Value', 'a layer’s name'] as const) {
    const { probe, part } = await type(kind);
    const field = part.field();
    const word = (type: string): Promise<void> => send(field, new dom.Event(type, { bubbles: true }));
    await word('compositionstart');
    await typeInto(field, part.typed);
    await press($('#export'), { by: 'finger' });
    await press($('#export'));
    assert.equal(probe.commits.length, 0, kind);
    await typeInto(field, part.more);
    await word('compositionend');
    assert.deepEqual([probe.commits.map((c) => c.value), probe.cancels.length], [[part.then], 0], kind);
    act(() => field.blur());
    assert.equal(probe.commits.length, 1, kind);
    cleanup();
  }
  // Begun with the word: the first change of the typing is already an input method's.
  for (const kind of ['TextField', 'Textarea', 'Value', 'a layer’s name'] as const) {
    const { probe, part } = await type(kind);
    await press($('#export'));
    const field = part.field();
    await send(field, new dom.Event('compositionstart', { bubbles: true }));
    const input = new dom.Event('input', { bubbles: true });
    Object.defineProperty(input, 'isComposing', { value: true });
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, part.more);
    await send(field, input);
    await press($('#export'));
    assert.equal(probe.commits.length, 1, `${kind}: not cut`);
    await send(field, new dom.Event('compositionend', { bubbles: true }));
    assert.deepEqual(probe.commits.map((c) => c.value), [part.end, part.then], kind);
    cleanup();
  }
});

// ------------------------------------------------------------------------------------------------ names in the parts

test('a layer’s name kept by a press: its field stays with the keyboard; left, or at ↵ or Esc, with nothing typed since, it closes and tells nothing more', async () => {
  for (const end of ['left', 'Enter', 'Escape'] as const) {
    const { probe, part } = await type('a layer’s name');
    const field = part.field();
    await press($('#export'), { by: 'finger' });
    same(part.field(), field);
    if (end === 'left') act(() => field.blur());
    else typeKey(field, end);
    assert.ok(doc.querySelector('.pu-layerrow__field') === null, end);
    assert.equal(probe.commits.length, 1, end);
    if (end !== 'left') same(doc.activeElement, rowOf('a'), end);
    cleanup();
  }
  // A row alone: its consumer hears that the field may stay, and what comes after it.
  const told: unknown[][] = [];
  const row = (renaming: boolean): ReactNode => h('div', null, h(LayerRow, { node: { id: 'x', kind: 'text', name: 'Title' }, kind: KINDS.text!, depth: 0, level: 1, setSize: 1, posInSet: 1, renaming, onRenameEnd: (...args: unknown[]) => void told.push(args) }), h('button', { type: 'button', id: 'x' }));
  const m = mount(row(true));
  const field = (): HTMLInputElement => $('.pu-layerrow__field');
  await typeInto(field(), ' One ');
  await press($('#x'));
  assert.deepEqual(told, [['One', true]]);
  await typeInto(field(), 'Two');
  act(() => field().blur());
  assert.deepEqual(told.slice(1), [['Two', undefined]]);
  await typeInto(field(), 'Three');
  await press($('#x'));
  m.render(row(false));
  await act(async () => undefined);
  assert.deepEqual(told.slice(2), [['Three', true]], 'closed by its consumer: nothing more');
  m.render(row(true));
  await typeInto(field(), 'Four');
  await press($('#x'), { focus: 'moves' });
  assert.deepEqual(told.slice(3), [['Four', undefined]], 'left as the press began: told of that alone');
});

test('the bar’s title: kept by a press on one of its own actions, before that hears it; then left, told once', async () => {
  for (const refused of [false, true]) {
    const to: string[] = [];
    const Bar = (): ReactNode => {
      const [title, setTitle] = useState('Untitled');
      return h(TopBar, { title, onRename: (c: Commit<string>) => (to.push(`${c.from} → ${c.value}`), refused || setTitle(c.value)), actions: [{ id: 'export', keep: true, node: h('button', { type: 'button', id: 'export', onClick: () => to.push(`export ${title}`) }) }], menu: [] } as never);
    };
    mount(h(Bar));
    await act(async () => $('.pu-topbar__title').click());
    const field = $<HTMLInputElement>('.pu-topbar__field');
    await typeInto(field, 'Launch');
    await press($('#export'));
    assert.deepEqual(to, ['Untitled → Launch', `export ${refused ? 'Untitled' : 'Launch'}`]);
    same(doc.activeElement, field);
    if (!refused) {
      await typeInto(field, 'Launch 2');
      await press($('#export'));
      assert.deepEqual(to.slice(2), ['Launch → Launch 2', 'export Launch 2']);
    }
    const before = to.length;
    act(() => field.blur());
    assert.ok(doc.querySelector('.pu-topbar__field') === null);
    assert.equal(to.length, before, 'left with the same words');
    // Asked for again, it is a rename of its own: the same words refused once may be told again.
    await act(async () => $('.pu-topbar__title').click());
    await typeInto($('.pu-topbar__field'), refused ? 'Launch' : 'Launch 3');
    typeKey($('.pu-topbar__field'), 'Enter');
    assert.deepEqual(to.slice(before), [refused ? 'Untitled → Launch' : 'Launch 2 → Launch 3']);
    cleanup();
  }
});

/** The library's own shelf, where the easing in hand is given a name. */
async function openNaming(): Promise<HTMLInputElement> {
  await act(async () => Array.from(doc.querySelectorAll<HTMLElement>('.pu-easelibrary__shelf')).at(-1)!.click());
  await act(async () => $('.pu-easelibrary__keep-as').click());
  return $('.pu-easelibrary__naming');
}

test('an easing’s name typed in the library is saved once by a press elsewhere, and the naming is over', async () => {
  const saved: string[] = [];
  mount(h('div', null, h(EaseLibrary, { value: 'cubic-bezier(0.2, 0, 0, 1)', own: [], onPick() {}, onSave: (own: { name: string }) => void saved.push(own.name) } as never), h('button', { type: 'button', id: 'x' })));
  const field = await openNaming();
  await typeInto(field, 'Soft');
  await press($('#x'));
  assert.deepEqual(saved, ['Soft']);
  assert.ok(doc.querySelector('.pu-easelibrary__naming') === null);
  act(() => (doc.activeElement as HTMLElement).blur());
  assert.deepEqual(saved, ['Soft']);
});

// ------------------------------------------------------------------------------------------- what comes over the page

/** What the application was told, but for the inputs. */
const told = (): string[] => heard.filter((x) => x !== 'input');
/** A press on a toast takes the keyboard from nothing. Its ways, each in its turn: every field and every kind of consumer
 *  meets each, without all of them together. */
const HELD = WAYS.filter((way) => way.focus !== 'moves');
const inTurn = (n: number): (typeof WAYS)[number] => HELD[n % HELD.length]!;

const useClock = (): void => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  timed = true;
};
/** The page gone, and time with it: what a press leaves behind it for a moment (no second click) is over. */
const over = (): void => {
  cleanup();
  mock.timers.tick(10_000);
  mock.timers.reset();
  timed = false;
  heard = [];
};
/** A field with letters in it, and a toast over its page that has stood there for a moment. */
async function toasted(kind: Kind, consumer: Consumer, say: (record: (label: string) => () => boolean) => ToastOptions) {
  useClock();
  doc.documentElement.setAttribute('data-os', 'mac');
  let toasts!: Toasts;
  const Reads = (): ReactNode => ((toasts = useToast()), null);
  const typed = await type(kind, consumer, (field) => h(Toaster, null, h(Reads), field));
  const record = (label: string) => typed.probe.history().record({ value: 'done', from: 'undone', gesture: label, label }, (v) => void heard.push(`${label} ${v}`));
  await act(async () => void toasts.show(say(record)));
  await act(async () => mock.timers.tick(400));
  heard = [];
  return typed;
}

for (const held of [false, true])
  test(`a toast’s Undo pressed while a text is typed: its very act is undone, and the text is kept after it, once${held ? ', inside <HoldCommits>' : ''}`, async () => {
    for (const [k, kind] of KINDS_OF_FIELD.entries())
      for (const [c, consumer] of CONSUMERS.entries()) {
        const way = inTurn(k + c);
        const { probe, part } = await toasted(kind, consumer, (record) => ({ title: 'Layer deleted', undo: record('Delete') }));
        await press($('.pu-toast__act'), way);
        const what = `${kind}, ${consumer}, ${way.name}`;
        assert.deepEqual(told(), ['Delete undone', 'commit'], what);
        same(doc.activeElement, part.field(), `${what}: the field goes on with the keyboard`);
        act(() => part.field().blur());
        holds(await judge(probe, { reference: part.end }), what);
        assert.equal(probe.cancels.length, 0, what);
        over();
      }
  });

test('an Undo that takes away what is typed in, or gives its field to another thing: the text is kept for what it was typed for', async () => {
  for (const own of [true, false])
    for (const by of ['mouse', 'finger'] as const) {
      const all: Record<string, [string, number]> = { a: ['Fill', 10], b: ['Glow', 20] };
      let toasts!: Toasts;
      let choose!: (id: string) => void;
      const Fields = (): ReactNode => {
        const [id, set] = useState('a');
        choose = set;
        toasts = useToast();
        const [name, width] = all[id]!;
        // A field of each thing's own, or one that says whatever is chosen.
        const key = own ? id : 'one';
        return h('div', null, h(TextField, { key: `n${key}`, label: 'Name', value: name, onCommit: (c) => void (all[id]![0] = c.value) }), h(Value, { ...NUMBER, key: `w${key}`, value: width, onCommit: (c: Commit<number>) => void (all[id]![1] = c.value) } as never));
      };
      for (const [at, field, text] of [[0, '.pu-textfield__input', 'Dust'], [1, '.pu-value__input', '55']] as const) {
        useClock();
        mount(h(Toaster, null, h(Fields)));
        act(() => $(field).focus());
        await typeInto($(field), text);
        await act(async () => void toasts.show({ title: 'Layer deleted', undo: () => choose('b') }));
        await act(async () => mock.timers.tick(400));
        await press($('.pu-toast__act'), { by });
        assert.equal(String(all.a![at]), text, `${field}, ${by}, ${own ? 'its own' : 'one for all'}`);
        assert.equal($<HTMLInputElement>(field).value, at ? '20' : 'Glow', 'the other’s own');
        act(() => (doc.activeElement as HTMLElement).blur());
        assert.deepEqual(all.b, ['Glow', 20], 'and nothing of it is changed');
        over();
      }
    }
});

test('one field for what is chosen, and rows of the application’s own: a name is kept for the layer it was typed for where a row chooses at the click, or lets the field go first', async () => {
  for (const [on, letsGo] of [['onClick', false], ['onPointerDown', true], ['onMouseDown', true]] as const)
    for (const keyed of [false, true])
      for (const way of WAYS.filter((one) => one.mouse !== false)) {
        const names: Record<string, string> = { a: 'Fill', b: 'Glow' };
        const Page = (): ReactNode => {
          const [id, choose] = useState('a');
          const pressed = (one: string) => (): void => {
            if (letsGo) (doc.activeElement as HTMLElement | null)?.blur();
            choose(one);
          };
          const rows = Object.keys(names).map((one) => h('div', { key: one, id: `row-${one}`, tabIndex: 0, [on]: pressed(one) }, names[one]));
          return h('div', null, rows, h(TextField, { ...(keyed ? { key: id } : {}), label: 'Name', value: names[id]!, onCommit: (c) => void (names[id] = c.value) }));
        };
        mount(h(Page));
        const field = (): HTMLInputElement => $('.pu-textfield__input');
        act(() => field().focus());
        await typeInto(field(), 'Dust');
        await press($('#row-b'), way);
        act(() => (doc.activeElement as HTMLElement).blur());
        const what = `${on}${letsGo ? ', the field let go first' : ''}${keyed ? ', a field of each layer’s own' : ''}, ${way.name}`;
        assert.deepEqual(names, { a: 'Dust', b: 'Glow' }, what);
        assert.equal(field().value, 'Glow', what);
        cleanup();
      }
});

test('an Undo that is waited for: the text is kept as it is pressed, once, whatever comes of it', async () => {
  for (const kind of KINDS_OF_FIELD)
    for (const answer of [true, false]) {
      let come!: (done: boolean) => void;
      const { probe, part } = await toasted(kind, 'E', () => ({ title: 'Layer deleted', undo: () => new Promise<boolean>((done) => void (come = done)) }));
      await press($('.pu-toast__act'));
      assert.deepEqual(told(), ['commit'], kind);
      await act(async () => come(answer));
      act(() => part.field().blur());
      assert.deepEqual(told(), ['commit'], `${kind}: and nothing more`);
      holds(await judge(probe, { reference: part.end }), kind);
      over();
    }
});

test('a toast’s action pressed while a text is typed: it is told once the text is kept', async () => {
  for (const [k, kind] of KINDS_OF_FIELD.entries()) {
    const way = inTurn(k);
    const { probe, part } = await toasted(kind, 'E', () => ({ title: 'Layer deleted', action: { label: 'Show', run: () => void heard.push('shown') } }));
    await press($('.pu-toast__act'), way);
    assert.deepEqual(told(), ['commit', 'shown'], `${kind}, ${way.name}`);
    holds(await judge(probe, { reference: part.end }), `${kind}, ${way.name}`);
    over();
  }
});

test('a press on a toast that does nothing to the page leaves the typing as it is: its words, its cross, an Undo that others stand over or that fails', async () => {
  const later = (record: (label: string) => () => boolean): ToastOptions => {
    const undo = record('Delete');
    record('Move');
    return { title: 'Layer deleted', undo };
  };
  const cases: [string, string, (record: (label: string) => () => boolean) => ToastOptions][] = [
    ['its words', '.pu-toast__line', () => ({ title: 'Layer deleted' })],
    ['its cross', '.pu-toast .pu-iconbutton', () => ({ title: 'Layer deleted' })],
    ['others stand over it', '.pu-toast__act', later],
    ['it fails', '.pu-toast__act', () => ({ title: 'Layer deleted', undo: () => false })],
  ];
  for (const [n, [name, on, say]] of cases.entries())
    for (const [k, kind] of KINDS_OF_FIELD.entries()) {
      const way = inTurn(n + k);
      const { probe, part } = await toasted(kind, 'E', say);
      await press($(on), way);
      await act(async () => mock.timers.tick(CLICK_WAIT));
      const what = `${name}, ${kind}, ${way.name}`;
      assert.deepEqual(told(), [], what);
      act(() => part.field().blur());
      assert.deepEqual([told(), probe.commits.length], [['commit'], 1], `${what}: kept as it is left`);
      over();
    }
});

test('⌘ Z in a field with letters in it is the letters’ own while a toast stands over the page; once they are kept it is the toast’s', async () => {
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await toasted(kind, 'E', () => ({ title: 'Exported', undo: () => void heard.push('undone') }));
    const undoKey = (on: Element): KeyboardEvent => typeKey(on, 'z', { metaKey: true });
    // A number's field takes its letters back by itself; a text's leaves that to the browser, which does nothing here.
    const back = undoKey(part.field()).defaultPrevented;
    assert.deepEqual(told().filter((x) => x !== 'cancel'), [], kind);
    act(() => part.field().blur());
    assert.equal(probe.commits.length, back ? 0 : 1, kind);
    assert.deepEqual(probe.value(), back ? part.start : part.end, kind);
    heard = [];
    undoKey(doc.body);
    assert.deepEqual(told(), ['undone'], kind);
    undoKey(doc.body);
    assert.deepEqual(told(), ['undone'], `${kind}: once`);
    over();
  }
});

test('a dialog that comes by itself over what is typed in takes the keyboard: the text is kept as it does, once, before any button of it is told', async () => {
  for (const [k, kind] of KINDS_OF_FIELD.entries())
    for (const [c, consumer] of CONSUMERS.entries()) {
      const by = (k + c) % 2 ? 'finger' : 'mouse';
      let come!: () => void;
      const Asks = (): ReactNode => {
        const [open, set] = useState(false);
        come = () => set(true);
        return h(Dialog, { open, onClose: () => set(false), title: 'Export', footer: h(Button, { id: 'x', onClick: () => heard.push('pressed'), children: 'Export' }) });
      };
      useClock();
      const { probe, part } = await type(kind, consumer, (field) => h('div', null, field, h(Asks)));
      act(() => come());
      const what = `${kind}, ${consumer}, ${by}`;
      assert.deepEqual(told(), ['commit'], what);
      // Sooner, a finger meant what stood there before.
      await act(async () => {
        runFrames(FRAME_MS + IN_FLIGHT_MS);
        mock.timers.tick(IN_FLIGHT_MS);
      });
      await press($('#x'), { by });
      assert.deepEqual(told(), ['commit', 'pressed'], what);
      holds(await judge(probe, { reference: part.end }), what);
      over();
    }
});

// ------------------------------------------------------------------------------------------ a key that runs a command

/** The application's commands beside the field, bound at the window: each says what the value was as it ran. */
function Commands({ value, bind, capture = false }: { value: unknown; bind: Record<string, Partial<KeyBinding>>; capture?: boolean }): ReactNode {
  useKeys(Object.entries(bind).map(([keys, more]) => ({ keys, run: () => void heard.push(`${keys} ${JSON.stringify(value)}`), ...more }) as KeyBinding), { capture });
  return null;
}
/** On a Mac, a field beside those commands. */
const beside = (bind: Record<string, Partial<KeyBinding>>, capture = false) => {
  doc.documentElement.setAttribute('data-os', 'mac');
  return (field: ReactNode, value: unknown): ReactNode => h('div', null, field, h(Commands, { value, bind, capture }));
};
/** What was heard but the inputs, since the last time of asking. */
const since = (): string[] => heard.splice(0).filter((x) => x !== 'input');

for (const held of [false, true])
  for (const kind of KINDS_OF_FIELD)
    test(`${kind}, typed, then the key of a command pressed: one commit before it runs, and it reads what was kept${held ? ', inside <HoldCommits>' : ''}`, async () => {
      for (const consumer of CONSUMERS)
        for (const capture of [false, true]) {
          const { probe, part } = await type(kind, consumer, beside({ '⌘ S': {} }, capture));
          const what = `${kind}, ${consumer}${capture ? ', heard on its way down' : ''}`;
          since();
          const event = typeKey(part.field(), 's', { metaKey: true });
          assert.deepEqual(since(), ['commit', `⌘ S ${JSON.stringify(consumer === 'N' ? part.start : part.end)}`], what);
          assert.ok(event.defaultPrevented, `${what}: nothing of the browser’s`);
          same(doc.activeElement, part.field(), `${what}: the field goes on with the keyboard`);
          assert.equal(probe.cancels.length, 0, what);
          holds(await judge(probe, { reference: part.end }), what);
          cleanup();
        }
    });

/** Bound after them, so asked first, and off as soon as the value is another; beside one that stays on. */
function Before({ value }: { value: unknown }): ReactNode {
  const now = JSON.stringify(value);
  const [first] = useState(now);
  useKeys([{ keys: '⌘ S', run: () => void heard.push('off'), enabled: now === first }, { keys: '⌘ E', run: () => {} }]);
  return null;
}
test('a command that is off once the text is kept does not run: the press goes on to the next', async () => {
  for (const kind of KINDS_OF_FIELD) {
    const all = beside({ '⌘ S': {} });
    const { part } = await type(kind, 'E', (field, value) => h('div', null, all(field, value), h(Before, { value })));
    since();
    typeKey(part.field(), 's', { metaKey: true });
    assert.deepEqual(since(), ['commit', `⌘ S ${JSON.stringify(part.end)}`], kind);
    cleanup();
  }
});

/** "Save", on only while there is something to save: by itself, or with all that is bound beside it. */
function Changed({ value, whole }: { value: unknown; whole: boolean }): ReactNode {
  const now = JSON.stringify(value);
  const [first] = useState(now);
  const enabled = now !== first;
  useKeys([{ keys: '⌘ S', run: () => void heard.push(`⌘ S ${now}`), ...(whole ? {} : { enabled }) }], whole ? { enabled } : {});
  return null;
}
test('a command that is on once the text is kept runs at the first press; one that is off still leaves the press to the browser', async () => {
  for (const kind of KINDS_OF_FIELD)
    for (const whole of [false, true])
      for (const consumer of ['E', 'R='] as const) {
        doc.documentElement.setAttribute('data-os', 'mac');
        const { part, probe } = await type(kind, consumer, (field, value) => h('div', null, field, h(Changed, { value, whole })));
        since();
        const event = typeKey(part.field(), 's', { metaKey: true });
        assert.deepEqual(since(), ['commit', ...(consumer === 'E' ? [`⌘ S ${JSON.stringify(part.end)}`] : [])], `${kind}, ${consumer}`);
        assert.deepEqual([event.defaultPrevented, probe.commits.length], [consumer === 'E', 1], `${kind}, ${consumer}`);
        cleanup();
      }
});

test('typed on after a command’s key: another typing, begun from what was kept; with nothing typed since, the key keeps nothing', async () => {
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind, 'E', beside({ '⌘ S': {} }));
    since();
    typeKey(part.field(), 's', { metaKey: true });
    typeKey(part.field(), 's', { metaKey: true });
    await typeInto(part.field(), part.more);
    typeKey(part.field(), 's', { metaKey: true });
    const [end, then] = [part.end, part.then].map((value) => `⌘ S ${JSON.stringify(value)}`);
    assert.deepEqual(since(), ['commit', end, end, 'commit', then], kind);
    const [one, two] = probe.commits as Commit<unknown>[];
    assert.deepEqual([one!.from, two!.from], [part.start, part.end], kind);
    assert.notEqual(one!.gesture, two!.gesture, kind);
    cleanup();
  }
});

test('⌘ Z, Esc and a letter are the field’s while letters stand in it, whatever is bound to them: nothing runs, and nothing is kept', async () => {
  for (const kind of KINDS_OF_FIELD)
    for (const [keys, key, more] of [['⌘ Z', 'z', { metaKey: true }], ['⇧ ⌘ Z', 'z', { metaKey: true, shiftKey: true }], ['S', 's', {}], ['Esc', 'Escape', {}]] as const) {
      const { probe, part } = await type(kind, 'E', beside({ [keys]: { inFields: keys !== 'S' } }));
      since();
      typeKey(part.field(), key, more);
      assert.deepEqual(since().filter((x) => x !== 'cancel'), [], `${kind}, ${keys}`);
      if (keys === 'Esc') assert.deepEqual(probe.value(), part.start, `${kind}: put back`);
      cleanup();
    }
  // Heard on its way down, before the text has it, Esc still keeps nothing: the field puts back what was typed.
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind, 'E', beside({ Esc: { inFields: true } }, true));
    since();
    typeKey(part.field(), 'Escape');
    assert.deepEqual(since().filter((x) => x !== 'cancel').map((x) => x.split(' ')[0]), ['Esc'], kind);
    assert.deepEqual([probe.commits.length, probe.value()], [0, part.start], kind);
    cleanup();
  }
});

test('⌘ ↵ keeps what is typed, by the field itself; from a TextField it goes on to the command that has it', async () => {
  const goesOn: readonly Kind[] = ['TextField', 'TextField in a row', 'a colour’s code'];
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind, 'E', beside({ '⌘ ↵': {} }));
    since();
    typeKey(part.field(), 'Enter', { metaKey: true });
    assert.deepEqual(since().map((x) => x.split(' ↵')[0]), ['commit', ...(goesOn.includes(kind) ? ['⌘'] : [])], kind);
    holds(await judge(probe, { reference: part.end }), kind);
    cleanup();
  }
  // Heard on its way down it is the command's in every field, and what is typed is kept once all the same.
  for (const kind of KINDS_OF_FIELD) {
    const { probe, part } = await type(kind, 'E', beside({ '⌘ ↵': {} }, true));
    since();
    typeKey(part.field(), 'Enter', { metaKey: true });
    assert.deepEqual(since(), ['commit', `⌘ ↵ ${JSON.stringify(part.end)}`], kind);
    holds(await judge(probe, { reference: part.end }), kind);
    cleanup();
  }
});

// ----------------------------------------------------------------------------------------------------- nothing left

test('the application’s undo after it: ⌘ Z in the field is the application’s, and takes back what was kept', async () => {
  let history: History | null = null;
  const Page = (): ReactNode => {
    const [value, setValue] = useState('Title');
    const own = useHistory({ keys: true });
    history = own;
    return h('div', null, h(TextField, { label: 'Name', value, onInput: setValue, onCommit: (c) => (own.record(c, setValue), setValue(c.value)) }), h('p', { id: 'x' }));
  };
  mount(h(Page));
  doc.documentElement.setAttribute('data-os', 'mac');
  const field = $<HTMLInputElement>('.pu-textfield__input');
  act(() => field.focus());
  await typeInto(field, 'Titles');
  await press($('#x'));
  assert.equal(history!.steps.length, 1);
  act(() => void field.dispatchEvent(new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'z', code: 'KeyZ', metaKey: true })));
  assert.equal(field.value, 'Title');
});

test('nothing is listened to before a letter is typed, once it is kept or put back, or once the field is gone', async () => {
  dom.document.documentElement.setAttribute('data-os', 'mac');
  const at = watchListeners();
  try {
    for (const kind of KINDS_OF_FIELD) {
      const part = partOf(kind);
      const probe = newProbe<unknown>('C', part.start);
      const m = mount(h(StrictMode, null, h(App, { probe, children: (events) => h('div', null, part.draw(events), h('p', { id: 'x' })) })));
      part.open?.();
      act(() => part.field().focus());
      const rest = at.live();
      const listens = async (text: string): Promise<void> => {
        await typeInto(part.field(), text);
        assert.ok(at.live() > rest, `${kind}: heard while typed`);
      };
      await listens(part.typed);
      await press($('#x'));
      assert.equal(at.live(), rest, `${kind}: kept by a press`);
      await listens(part.more);
      if (kind === 'Value') {
        typeKey(part.field(), 'z', { metaKey: true });
        assert.equal(at.live(), rest, 'taken back by ⌘ Z');
        await listens(part.more);
      }
      const field = part.field();
      act(() => field.blur());
      if (kind !== 'a layer’s name') assert.equal(at.live(), rest, `${kind}: left`);
      part.open?.();
      act(() => part.field().focus());
      await typeInto(part.field(), part.typed);
      typeKey(part.field(), 'Escape');
      const after = at.live();
      if (kind !== 'a layer’s name') assert.ok(after <= rest, `${kind}: put back`);
      part.open?.();
      act(() => part.field().focus());
      await typeInto(part.field(), part.more);
      m.unmount();
      await act(async () => undefined);
      assert.ok(at.live() <= after, `${kind}: gone`);
    }
    // A name that is no value of theirs, in a bar and in a library of easings: taken away in the middle of it, or ended by a
    // key (and the keyboard, which goes back to the title or the search, gone from there too: a title's tooltip listens).
    const names: Record<string, [ReactNode, () => Promise<HTMLInputElement>]> = {
      'a bar': [h(TopBar, { title: 'Untitled', onRename() {}, actions: [], menu: [] } as never), async () => (await act(async () => $('.pu-topbar__title').click()), $('.pu-topbar__field'))],
      'a library': [h(EaseLibrary, { value: 'cubic-bezier(0.2, 0, 0, 1)', own: [], onPick() {}, onSave() {} } as never), openNaming],
    };
    for (const [name, [node, open]] of Object.entries(names))
      for (const end of ['gone', 'Enter', 'Escape']) {
        const before = at.live();
        const m = mount(node);
        const field = await open();
        const rest = at.live();
        await typeInto(field, 'Soft');
        assert.ok(at.live() > rest, name);
        if (end !== 'gone') {
          typeKey(field, end);
          await act(async () => (doc.activeElement as HTMLElement).blur());
          assert.ok(at.live() <= rest, `${name}: ${end}`);
        }
        m.unmount();
        await act(async () => undefined);
        assert.ok(at.live() <= before, `${name}: gone after ${end}`);
      }
  } finally {
    at.stop();
  }
  await frame();
});
