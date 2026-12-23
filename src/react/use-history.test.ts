// The history of commits, with its keys, driven by real key events in React 19 over a small DOM.
import { dom, key } from './dom.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { newsOf } from './undo-step.ts';
import { useHistory, type History, type HistoryOptions, type Step, type UndoStep } from './use-history.ts';
import { useValue } from './use-value.ts';
import { MessagesProvider } from './messages-provider.ts';
import type { Commit } from './types.ts';

function mount(options: HistoryOptions | 'ref' = {}, wrap?: (child: ReactNode) => ReactNode) {
  const seen = { renders: 0, history: null as unknown as History };
  function Probe() {
    seen.renders += 1;
    const panel = useRef<HTMLDivElement>(null);
    seen.history = useHistory(options === 'ref' ? { keys: panel } : options);
    return createElement('div', { ref: panel, 'data-part': 'panel', tabIndex: -1 }, createElement('input', { 'data-part': 'text', type: 'text' }), createElement('button', { 'data-part': 'button', type: 'button' }));
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(wrap ? wrap(createElement(Probe)) : createElement(Probe)));
  const part = (name: string) => host.querySelector(`[data-part="${name}"]`) as HTMLElement;
  return {
    seen,
    get history() {
      return seen.history;
    },
    part,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** A step that writes into a log, so the order of undo and redo can be read. */
const stepOf = (log: string[], label: string, gesture?: string): Step => ({
  label,
  ...(gesture ? { gesture } : {}),
  undo: () => void log.push(`undo ${label}`),
  redo: () => void log.push(`redo ${label}`),
});

const commit = <T,>(value: T, from: T, gesture: string, label = 'Glow'): Commit<T> => ({ value, from, gesture, label });

function os(name: string | null): void {
  if (name === null) dom.document.documentElement.removeAttribute('data-os');
  else dom.document.documentElement.setAttribute('data-os', name);
}

function said(): string {
  return dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '';
}

test('push, undo, redo; a push after an undo drops the steps that could be redone', () => {
  const t = mount();
  const log: string[] = [];
  act(() => {
    t.history.push(stepOf(log, 'A'));
    t.history.push(stepOf(log, 'B'));
  });
  assert.deepEqual([t.history.index, t.history.canUndo, t.history.canRedo, t.history.undoLabel], [2, true, false, 'B']);
  let undone: Step | null = null;
  act(() => void (undone = t.history.undo()));
  assert.equal(undone!.label, 'B');
  assert.deepEqual([t.history.index, t.history.canRedo, t.history.redoLabel, t.history.undoLabel], [1, true, 'B', 'A']);
  act(() => void t.history.redo());
  act(() => void t.history.undo());
  act(() => t.history.push(stepOf(log, 'C')));
  assert.deepEqual(t.history.steps.map((s) => s.label), ['A', 'C']);
  assert.equal(t.history.canRedo, false);
  act(() => {
    t.history.undo();
    t.history.undo();
  });
  let none: Step | null = stepOf(log, 'x');
  act(() => void (none = t.history.undo()));
  assert.equal(none, null, 'nothing when there is none');
  assert.deepEqual(log, ['undo B', 'redo B', 'undo B', 'undo C', 'undo A']);
  act(() => t.history.clear());
  assert.equal(t.history.steps.length + t.history.index, 0);
  assert.equal(t.history.canRedo, false);
  t.unmount();
});

test('record applies from on undo and value on redo, labelled by the commit', () => {
  const t = mount();
  const applied: number[] = [];
  act(() => t.history.record(commit(0.75, 0.25, 'scrub:1'), (v) => void applied.push(v)));
  assert.equal(t.history.undoLabel, 'Glow');
  act(() => void t.history.undo());
  act(() => void t.history.redo());
  assert.deepEqual(applied, [0.25, 0.75]);
  t.unmount();
});

test('commits of the same gesture join: the first from, the last value; different gestures do not', () => {
  const t = mount();
  const applied: number[] = [];
  const apply = (v: number) => void applied.push(v);
  act(() => {
    t.history.record(commit(2, 1, 'step:5'), apply);
    t.history.record(commit(3, 2, 'step:5'), apply);
    t.history.record(commit(4, 3, 'step:5'), apply);
  });
  assert.equal(t.history.steps.length, 1);
  act(() => void t.history.undo());
  act(() => void t.history.redo());
  assert.deepEqual(applied, [1, 4]);
  act(() => t.history.record(commit(5, 4, 'step:6'), apply));
  assert.equal(t.history.steps.length, 2);
  t.unmount();
});

test('push and record give back the undo of that very step, which undoes no other', () => {
  const t = mount();
  const log: string[] = [];
  let undoA!: UndoStep;
  let undoB!: UndoStep;
  act(() => {
    undoA = t.history.push(stepOf(log, 'A'));
    undoB = t.history.push(stepOf(log, 'B'));
  });
  let did: boolean | null = null;
  act(() => void (did = undoA()));
  assert.equal(did, false, 'B stands over it');
  assert.deepEqual([log, t.history.index], [[], 2], 'and nothing changed');
  act(() => void (did = undoB()));
  assert.equal(did, true);
  assert.deepEqual([log, t.history.index, t.history.redoLabel], [['undo B'], 1, 'B'], 'a step undone as by the key: it can be redone');
  act(() => void (did = undoB()));
  assert.equal(did, false, 'once');
  act(() => void t.history.redo());
  act(() => void (did = undoB()));
  assert.equal(did, true, 'and again once it has been redone');
  act(() => void (did = undoA()));
  assert.equal(did, true);
  assert.deepEqual(log, ['undo B', 'redo B', 'undo B', 'undo A']);
  const applied: number[] = [];
  let undoC!: UndoStep;
  act(() => void (undoC = t.history.record(commit(0.75, 0.25, 'scrub:9'), (v) => void applied.push(v))));
  act(() => void (did = undoC()));
  assert.deepEqual([did, applied], [true, [0.25]], 'the same from a commit');
  t.unmount();
});

test('an undo given out follows its gesture as it goes on, and says no once its step is dropped or while a step is being put back', () => {
  const t = mount({ limit: 2 });
  const applied: number[] = [];
  const apply = (v: number) => void applied.push(v);
  let first!: UndoStep;
  let last!: UndoStep;
  act(() => {
    first = t.history.record(commit(2, 1, 'step:15'), apply);
    last = t.history.record(commit(3, 2, 'step:15'), apply);
  });
  let did: boolean | null = null;
  act(() => void (did = first()));
  assert.deepEqual([did, applied], [true, [1]], 'the whole gesture, by the undo its first commit was given');
  act(() => void (did = last()));
  assert.equal(did, false, 'which is the same undo');
  // Dropped by the limit, and by a push over an undone step.
  act(() => {
    first = t.history.push(stepOf([], 'A'));
    t.history.push(stepOf([], 'B'));
    t.history.push(stepOf([], 'C'));
  });
  act(() => {
    t.history.undo();
    t.history.undo();
  });
  act(() => void (did = first()));
  assert.equal(did, false, 'A is no longer kept');
  // From within an apply: its own, and the one that has come to the top meanwhile.
  const inner: boolean[] = [];
  const log: string[] = [];
  let undo: UndoStep = () => true;
  act(() => {
    const below = t.history.push(stepOf(log, 'below'));
    undo = t.history.push({ label: 'D', undo: () => void inner.push(undo(), below()), redo() {} });
  });
  act(() => void (did = undo()));
  assert.deepEqual([did, inner, log], [true, [false, false], []], 'nothing is undone inside an undo');
  t.unmount();
});

test('who shows a step is told when it is undone, by whatever undoes it, and when all that was done over it is; and whether anything is now', () => {
  const t = mount();
  let undo!: UndoStep;
  act(() => void (undo = t.history.record(commit(1, 0, 'scrub:16'), () => {})));
  const news = newsOf.get(undo)!;
  const heard: boolean[] = [];
  const stop = news.watch((undone) => void heard.push(undone));
  assert.equal(news.covered(), false);
  act(() => {
    t.history.record(commit(2, 1, 'scrub:17'), () => {});
    t.history.record(commit(3, 2, 'scrub:18'), () => {});
  });
  assert.equal(news.covered(), true);
  act(() => void t.history.undo());
  assert.deepEqual([heard, news.covered()], [[], true], 'one of the two is still over it');
  act(() => void t.history.undo());
  assert.deepEqual([heard, news.covered()], [[false], false]);
  act(() => void t.history.undo());
  assert.deepEqual([heard, news.covered()], [[false, true], false], 'nothing is over what is undone');
  act(() => void t.history.redo());
  assert.equal(news.covered(), false);
  act(() => void t.history.redo());
  assert.equal(news.covered(), true, 'done again over it');
  act(() => void t.history.undo());
  stop();
  act(() => void undo());
  assert.deepEqual(heard, [false, true, false], 'and no more once it has stopped listening');
  t.unmount();
});

test('limit drops the oldest', () => {
  const t = mount({ limit: 3 });
  const log: string[] = [];
  act(() => {
    for (const label of ['A', 'B', 'C', 'D', 'E']) t.history.push(stepOf(log, label));
  });
  assert.deepEqual(t.history.steps.map((s) => s.label), ['C', 'D', 'E']);
  assert.equal(t.history.index, 3);
  t.unmount();
});

test('an undo whose apply commits again records nothing, so the redo is kept', () => {
  const t = mount();
  let h: History = t.history;
  // An apply that goes through a control's own commit, which records: the loop a consumer can fall into.
  const apply = (v: number) => h.record(commit(v, -1, 'set:99'), () => {});
  act(() => t.history.record(commit(1, 0, 'scrub:2'), apply));
  h = t.history;
  act(() => void t.history.undo());
  assert.deepEqual([t.history.steps.length, t.history.canRedo], [1, true]);
  t.unmount();
});

test('the consumer renders once per push, undo or redo, and never otherwise', () => {
  const t = mount();
  const log: string[] = [];
  const before = t.seen.renders;
  act(() => t.history.push(stepOf(log, 'A')));
  assert.equal(t.seen.renders, before + 1);
  act(() => void t.history.undo());
  act(() => void t.history.redo());
  assert.equal(t.seen.renders, before + 3);
  act(() => void t.history.redo());
  assert.equal(t.seen.renders, before + 3, 'a redo with nothing to redo draws nothing');
  t.unmount();
});

test('the live region says “Undo Glow” and “Redo Glow”; MessagesProvider replaces the words', () => {
  const t = mount();
  act(() => t.history.record(commit(1, 0, 'scrub:3'), () => {}));
  act(() => void t.history.undo());
  assert.equal(said(), 'Undo Glow');
  act(() => void t.history.redo());
  assert.equal(said(), 'Redo Glow');
  t.unmount();

  const words = { undo: (label: string) => `Annuler ${label}`, redo: (label: string) => `Rétablir ${label}` };
  const fr = mount({}, (child) => createElement(MessagesProvider, { messages: words, children: child }));
  act(() => fr.history.record(commit(1, 0, 'scrub:4', 'Lueur'), () => {}));
  act(() => void fr.history.undo());
  assert.equal(said(), 'Annuler Lueur');
  fr.unmount();
});

test('with keys on a Mac: ⌘ Z undoes, ⇧ ⌘ Z redoes, Ctrl Z does nothing; a key with nothing to do goes on', () => {
  os('mac');
  try {
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => {
      t.history.push(stepOf(log, 'A'));
      t.history.push(stepOf(log, 'B'));
    });
    const button = t.part('button');
    act(() => key(button, 'keydown', 'z', { metaKey: true }));
    act(() => key(button, 'keydown', 'z', { ctrlKey: true }));
    act(() => key(button, 'keydown', 'Z', { metaKey: true, shiftKey: true }));
    act(() => key(button, 'keydown', 'z', { metaKey: true, altKey: true }));
    assert.deepEqual(log, ['undo B', 'redo B']);
    const event = new dom.KeyboardEvent('keydown', { key: 'z', shiftKey: true, metaKey: true, bubbles: true, cancelable: true });
    act(() => void button.dispatchEvent(event));
    assert.equal(event.defaultPrevented, false, 'nothing to redo: the key goes on');
    t.unmount();
  } finally {
    os(null);
  }
});

test('with keys on Windows: Ctrl Z, Ctrl ⇧ Z and Ctrl Y; ⌘ (the Windows key) does nothing; a letter by what it types', () => {
  os('windows');
  try {
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => {
      t.history.push(stepOf(log, 'A'));
      t.history.push(stepOf(log, 'B'));
    });
    const button = t.part('button');
    act(() => key(button, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, []);
    act(() => key(button, 'keydown', 'z', { ctrlKey: true }));
    act(() => key(button, 'keydown', 'y', { ctrlKey: true }));
    act(() => key(button, 'keydown', 'z', { ctrlKey: true }));
    act(() => key(button, 'keydown', 'Z', { ctrlKey: true, shiftKey: true }));
    assert.deepEqual(log, ['undo B', 'redo B', 'undo B', 'redo B']);
    // A Russian layout types “я” on the key in Z’s place: matched by its place, as no Latin letter was typed.
    const ru = new dom.KeyboardEvent('keydown', { key: 'я', code: 'KeyZ', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => void button.dispatchEvent(ru));
    assert.deepEqual(log.at(-1), 'undo B');
    t.unmount();
  } finally {
    os(null);
  }
});

test('in a text field the field keeps ⌘ Z; a POP UI field with nothing typed passes it on; with typed text it keeps it', () => {
  os('mac');
  try {
    const applied: number[] = [];
    let history: History | null = null;
    function Panel({ children }: { children?: ReactNode }) {
      const [glow, setGlow] = useState(0.5);
      history = useHistory({ keys: true });
      const v = useValue({
        label: 'Glow',
        value: glow,
        step: 0.01,
        resetValue: 0,
        onInput: setGlow,
        onCancel: setGlow,
        onCommit: (c) => {
          setGlow(c.value);
          history!.record(c, (x) => {
            applied.push(x);
            setGlow(x);
          });
        },
      });
      return createElement('div', null, createElement('input', { ...v.inputProps, 'data-part': 'glow' }), createElement('input', { type: 'text', 'data-part': 'text' }), children);
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Panel)));
    const glow = host.querySelector('[data-part="glow"]') as HTMLInputElement;
    const text = host.querySelector('[data-part="text"]') as HTMLInputElement;
    act(() => history!.record(commit(0.5, 0.2, 'drag:40'), (x) => void applied.push(x)));

    act(() => text.focus());
    act(() => key(text, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(applied, [], 'a plain text field keeps its own undo');

    act(() => glow.focus());
    act(() => key(glow, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(applied, [0.2], 'a POP UI field with nothing uncommitted passes it on');

    act(() => key(glow, 'keydown', 'ArrowUp'));
    act(() => key(glow, 'keydown', 'z', { metaKey: true, shiftKey: true }));
    assert.deepEqual(applied, [0.2], 'a stepped value not yet kept: the field’s own');
    act(() => root.unmount());
    host.remove();
  } finally {
    os(null);
  }
});

test('keys on an element answer only while focus is inside it; nothing is left listening after unmount', () => {
  os('mac');
  try {
    const t = mount('ref');
    const log: string[] = [];
    act(() => t.history.push(stepOf(log, 'A')));
    act(() => key(dom.document.body, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, []);
    act(() => key(t.part('button'), 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, ['undo A']);
    t.unmount();

    const all = mount({ keys: true });
    act(() => all.history.push(stepOf(log, 'B')));
    all.unmount();
    act(() => key(dom.document.body, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, ['undo A'], 'the document listener went with it');
  } finally {
    os(null);
  }
});

test('a key someone already took, or a key while composing text, is left alone', () => {
  os('mac');
  try {
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => t.history.push(stepOf(log, 'A')));
    const button = t.part('button');
    const claim = (event: KeyboardEvent) => event.preventDefault();
    dom.document.addEventListener('keydown', claim, true);
    act(() => key(button, 'keydown', 'z', { metaKey: true }));
    dom.document.removeEventListener('keydown', claim, true);
    const composing = new dom.KeyboardEvent('keydown', { key: 'z', metaKey: true, isComposing: true, bubbles: true, cancelable: true });
    act(() => void button.dispatchEvent(composing));
    assert.deepEqual(log, []);
    t.unmount();
  } finally {
    os(null);
  }
});

test('with no data-os the platform is read from the browser, as the head script reads it', () => {
  os(null);
  const nav = dom.navigator as unknown as Record<string, unknown>;
  const was = Object.getOwnPropertyDescriptor(nav, 'platform');
  Object.defineProperty(nav, 'platform', { configurable: true, value: 'Win32' });
  try {
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => t.history.push(stepOf(log, 'A')));
    act(() => key(t.part('button'), 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, [], '⌘ is the Windows key there');
    act(() => key(t.part('button'), 'keydown', 'z', { ctrlKey: true }));
    assert.deepEqual(log, ['undo A']);
    t.unmount();
  } finally {
    if (was) Object.defineProperty(nav, 'platform', was);
    else delete nav.platform;
  }
});

test('⌘ Y does not redo on a Mac; Android and ChromeOS take Ctrl as Windows does', () => {
  try {
    os('mac');
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => t.history.push(stepOf(log, 'A')));
    act(() => void t.history.undo());
    act(() => key(t.part('button'), 'keydown', 'y', { metaKey: true }));
    act(() => key(t.part('button'), 'keydown', 'y', { ctrlKey: true }));
    assert.deepEqual(log, ['undo A']);
    t.unmount();

    for (const name of ['android', 'chromeos']) {
      os(name);
      const u = mount({ keys: true });
      const steps: string[] = [];
      act(() => u.history.push(stepOf(steps, 'B')));
      act(() => key(u.part('button'), 'keydown', 'z', { metaKey: true }));
      assert.deepEqual(steps, [], `${name}: the system key is not ⌘`);
      act(() => key(u.part('button'), 'keydown', 'z', { ctrlKey: true }));
      assert.deepEqual(steps, ['undo B'], `${name}: Ctrl Z`);
      u.unmount();
    }
  } finally {
    os(null);
  }
});

test('contenteditable text keeps its own undo keys', () => {
  os('mac');
  try {
    const t = mount({ keys: true });
    const log: string[] = [];
    act(() => t.history.push(stepOf(log, 'A')));
    const editable = dom.document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    t.part('panel').append(editable);
    act(() => key(editable, 'keydown', 'z', { metaKey: true }));
    assert.deepEqual(log, []);
    t.unmount();
  } finally {
    os(null);
  }
});

// A focused field whose value the history changed starts its typing again from that value.
test('a focused clean field after an undo by key steps from the undone value, and its blur commits nothing more', () => {
  os('mac');
  try {
    const commits: Commit<number>[] = [];
    let history: History | null = null;
    let setOutside: (value: number) => void = () => {};
    function Field() {
      const [size, setSize] = useState(5);
      setOutside = setSize;
      history = useHistory({ keys: true });
      const v = useValue({
        label: 'Size',
        value: size,
        step: 1,
        resetValue: 0,
        onInput: setSize,
        onCancel: setSize,
        onCommit: (c) => {
          commits.push(c);
          setSize(c.value);
          history!.record(c, setSize);
        },
      });
      return createElement('input', { ...v.inputProps, 'data-part': 'size' });
    }
    const host = dom.document.createElement('div');
    dom.document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(createElement(Field)));
    const field = host.querySelector('[data-part="size"]') as HTMLInputElement;
    // A drag elsewhere took Size from 3 to 5.
    act(() => history!.record(commit(5, 3, 'drag:70', 'Size'), (v) => setOutside(v)));
    act(() => field.focus());
    act(() => key(field, 'keydown', 'z', { metaKey: true }));
    assert.equal(field.value, '3');
    act(() => key(field, 'keydown', 'ArrowUp'));
    assert.equal(field.value, '4');
    act(() => field.blur());
    assert.deepEqual(commits.map((c) => [c.from, c.value]), [[3, 4]]);
    act(() => root.unmount());
    host.remove();
  } finally {
    os(null);
  }
});
