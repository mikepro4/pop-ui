// The first page of ui.poppp.design: "One drag, one step". A dot moves along a key with an easing; three rows of
// values change it, and the page counts what they send: every move of a drag is an input, and the drag's end is one
// commit, which is one step to undo. Built from POP UI's own parts and its time model, nothing else.
import { createElement as h, useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ValueRow } from '../../src/draft/index.ts';
import { diamond } from '../../src/react/keyframe.ts';
import type { Commit } from '../../src/react/index.ts';
import { PRESETS, valueAt, type Ease, type Key, type Track } from '../../src/time/index.ts';

type Doc = { keys: readonly Key[]; place: number; ease: Ease };
type Step = { label: string; before: Doc; after: Doc };

const START: Doc = {
  keys: [
    { id: 'a', t: 0, v: 10, ease: 'linear' },
    { id: 'b', t: 1, v: 90, ease: 'in-out' },
  ],
  place: 50,
  ease: 'in-out',
};

/** The easings offered: the basic words and the springs of the time model's library. */
const EASES = PRESETS.filter((p) => (p.group === 'basic' && p.id !== 'hold') || p.group === 'spring');

/** Two moments closer than this are the same moment of the page's key. */
const SAME = 0.005;

const trackOf = (doc: Doc): Track => ({ id: 'place', keys: doc.keys.map((k, i) => (i === 0 ? k : { ...k, ease: doc.ease })) });
const keyAt = (doc: Doc, time: number) => doc.keys.find((k) => Math.abs(k.t - time) < SAME);
const placeAt = (doc: Doc, time: number) => (doc.keys.length ? valueAt(trackOf(doc), time) : doc.place);
const round = (x: number, decimals = 2) => Number(x.toFixed(decimals));

let nextId = 0;

/** Place changed at a moment: the key there moves; between keys a key is added; with no keys, the value itself. */
function setPlace(doc: Doc, time: number, value: number): Doc {
  if (doc.keys.length === 0) return { ...doc, place: value };
  const here = keyAt(doc, time);
  if (here) return { ...doc, keys: doc.keys.map((k) => (k === here ? { ...k, v: value } : k)) };
  nextId += 1;
  const keys = [...doc.keys, { id: `k${nextId}`, t: round(time), v: value, ease: doc.ease }].sort((a, b) => a.t - b.t);
  return { ...doc, keys };
}

function toggleKey(doc: Doc, time: number): Doc {
  const here = keyAt(doc, time);
  if (here) {
    const keys = doc.keys.filter((k) => k !== here);
    return { ...doc, keys, place: keys.length ? doc.place : here.v };
  }
  nextId += 1;
  const keys = [...doc.keys, { id: `k${nextId}`, t: round(time), v: round(placeAt(doc, time), 1), ease: doc.ease }].sort((a, b) => a.t - b.t);
  return { ...doc, keys };
}

/** The value over time, drawn as a line through 101 moments, with the keys and the moment now. */
function Graph(props: { doc: Doc; time: number; place: number }): ReactElement {
  const { doc, time, place } = props;
  const W = 320;
  const H = 120;
  const x = (t: number) => 8 + t * (W - 16);
  const y = (v: number) => H - 8 - (v / 100) * (H - 16);
  const track = trackOf(doc);
  const points = Array.from({ length: 101 }, (_, i) => {
    const t = i / 100;
    return `${x(t).toFixed(1)},${y(doc.keys.length ? valueAt(track, t) : doc.place).toFixed(1)}`;
  }).join(' ');
  return h(
    'svg',
    { className: 'site-graph', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Place over one second: ${round(place, 1)} percent at ${round(time)} seconds` },
    h('polyline', { className: 'site-graph__line', points }),
    h('line', { className: 'site-graph__now', x1: x(time), x2: x(time), y1: 4, y2: H - 4 }),
    ...doc.keys.map((k) =>
      h('rect', { key: k.id, className: 'site-graph__key', x: x(k.t) - 3.5, y: y(k.v) - 3.5, width: 7, height: 7, transform: `rotate(45 ${x(k.t)} ${y(k.v)})` }),
    ),
    h('circle', { className: 'site-graph__dot', cx: x(time), cy: y(place), r: 4 }),
  );
}

export function App(): ReactElement {
  const [doc, setDoc] = useState<Doc>(START);
  const [time, setTime] = useState(0.5);
  const [ghost, setGhost] = useState<number | null>(null);
  const [inputs, setInputs] = useState(0);
  const [commits, setCommits] = useState(0);
  const [done, setDone] = useState<Step[]>([]);
  const [undone, setUndone] = useState<Step[]>([]);
  const [said, setSaid] = useState<string[]>([]);
  const [light, setLight] = useState(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  const place = ghost ?? placeAt(doc, time);
  const here = keyAt(doc, time);
  const keyed = doc.keys.length === 0 ? 'none' : here ? 'here' : 'some';
  const say = useCallback((line: string) => setSaid((list) => [line, ...list].slice(0, 4)), []);

  const record = useCallback((label: string, after: Doc) => {
    const before = docRef.current;
    setDoc(after);
    setDone((list) => [...list, { label, before, after }]);
    setUndone([]);
  }, []);

  const told = useCallback(
    (c: Commit<number>, words: string) => {
      setCommits((n) => n + 1);
      say(`${words} (${c.gesture})`);
    },
    [say],
  );

  const undo = useCallback(() => {
    const step = done.at(-1);
    if (!step) return;
    setDoc(step.before);
    setDone(done.slice(0, -1));
    setUndone([...undone, step]);
    say(`Undo ${step.label}`);
  }, [done, undone, say]);

  const redo = useCallback(() => {
    const step = undone.at(-1);
    if (!step) return;
    setDoc(step.after);
    setUndone(undone.slice(0, -1));
    setDone([...done, step]);
    say(`Redo ${step.label}`);
  }, [done, undone, say]);

  // ⌘ Z and ⇧ ⌘ Z (Ctrl elsewhere), unless a field took the key for its own typing.
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [undo, redo]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  }, [light]);

  const count = useCallback(() => setInputs((n) => n + 1), []);
  const easeName = useMemo(() => EASES.find((e) => e.ease === doc.ease)?.name ?? doc.ease, [doc.ease]);

  const keyPress = () => {
    record(here ? 'Delete the keyframe' : 'Add a keyframe', toggleKey(docRef.current, time));
    setCommits((n) => n + 1);
    say(`${here ? 'Deleted the keyframe' : 'Added a keyframe'} at ${round(time)} s`);
  };

  return h(
    'main',
    { className: 'site' },
    h(
      'header',
      { className: 'site-head' },
      h('p', { className: 'site-kicker' }, 'POP UI'),
      h('button', { type: 'button', className: 'site-button', onClick: () => setLight((l) => !l) }, light ? 'Dark' : 'Light'),
    ),
    h('h1', null, 'One drag, one step'),
    h(
      'p',
      { className: 'site-lead' },
      'Drag a name sideways, or a bar, and watch the dot. Every move of a drag is an input: the picture follows it, and nothing is kept. When you let go, the drag is one commit, and one step to undo. Press Esc in the middle of a drag and nothing is kept at all.',
    ),
    h(
      'section',
      { className: 'site-stage', 'aria-label': 'The dot' },
      h('div', { className: 'site-lane' }, h('span', { className: 'site-dot', 'data-pu-round': '', style: { left: `${round(place, 3)}%` } })),
      h(Graph, { doc, time, place }),
    ),
    h(
      'section',
      { className: 'site-panel', 'aria-label': 'Values' },
      h(ValueRow, {
        label: 'Time',
        about: 'The moment shown, from 0 to 1 second. Moving it is not a change to undo.',
        look: 'track',
        value: time,
        min: 0,
        max: 1,
        step: 0.01,
        resetValue: 0.5,
        unit: 's',
        onInput: (v: number) => {
          count();
          setTime(v);
        },
        onCommit: (c: Commit<number>) => {
          setTime(c.value);
          told(c, `Time ${round(c.from)} → ${round(c.value)} s`);
        },
        onCancel: (from: number) => setTime(from),
      }),
      h(ValueRow, {
        label: 'Place',
        about: 'Where the dot is at this moment. Changed at a key, the key moves; between keys, a key is added.',
        look: 'track',
        value: round(place, 2),
        min: 0,
        max: 100,
        step: 1,
        resetValue: 50,
        unit: '%',
        keyed,
        onKey: keyPress,
        onInput: (v: number) => {
          count();
          setGhost(v);
        },
        onCommit: (c: Commit<number>) => {
          setGhost(null);
          record('Place', setPlace(docRef.current, time, c.value));
          told(c, `Place ${round(c.from, 1)} → ${round(c.value, 1)} %`);
        },
        onCancel: () => setGhost(null),
      }),
      h(ValueRow.Custom, {
        label: 'Easing',
        about: 'How the dot arrives at each key.',
        changed: doc.ease !== START.ease,
        onReset: () => {
          if (docRef.current.ease === START.ease) return;
          record('Easing', { ...docRef.current, ease: START.ease });
          setCommits((n) => n + 1);
          say('Easing reset');
        },
        children: h(
          'select',
          {
            className: 'site-select',
            'aria-label': 'Easing',
            value: doc.ease,
            onChange: (event: { target: { value: string } }) => {
              const ease = event.target.value;
              record('Easing', { ...docRef.current, ease });
              setCommits((n) => n + 1);
              say(`Easing ${EASES.find((e) => e.ease === ease)?.name ?? ease}`);
            },
          },
          EASES.map((e) => h('option', { key: e.id, value: e.ease }, e.name)),
        ),
      }),
    ),
    h(
      'section',
      { className: 'site-count', 'aria-label': 'What was sent' },
      h('div', { className: 'site-figure' }, h('span', { className: 'site-figure__n' }, String(inputs)), h('span', { className: 'site-figure__w' }, 'inputs')),
      h('div', { className: 'site-figure' }, h('span', { className: 'site-figure__n' }, String(commits)), h('span', { className: 'site-figure__w' }, 'commits')),
      h('div', { className: 'site-figure' }, h('span', { className: 'site-figure__n' }, String(done.length)), h('span', { className: 'site-figure__w' }, 'steps to undo')),
    ),
    h(
      'div',
      { className: 'site-actions' },
      h('button', { type: 'button', className: 'site-button', onClick: undo, disabled: done.length === 0, 'aria-keyshortcuts': 'Meta+Z Control+Z' }, done.length ? `Undo ${done.at(-1)!.label}` : 'Undo'),
      h('button', { type: 'button', className: 'site-button', onClick: redo, disabled: undone.length === 0, 'aria-keyshortcuts': 'Meta+Shift+Z Control+Shift+Z' }, undone.length ? `Redo ${undone.at(-1)!.label}` : 'Redo'),
    ),
    h(
      'ol',
      { className: 'site-log', 'aria-label': 'The last commits' },
      said.length ? said.map((line, i) => h('li', { key: `${commits}-${done.length}-${i}` }, line)) : h('li', { className: 'site-log__none' }, `Nothing yet. The easing now: ${easeName}.`),
    ),
    h(
      'section',
      { className: 'site-notes' },
      h('h2', null, 'How to try it'),
      // The ways at a desk, and the ways under a finger: each list is shown by the density scope, as the rows are.
      h(
        'ul',
        { className: 'site-desk' },
        h('li', null, 'Drag the name Time or Place sideways: one step for every 2 px; hold ⇧ for ten steps, ⌥ for a tenth.'),
        h('li', null, 'Drag along a bar: it moves by how far you go, never jumping to where you pressed.'),
        h('li', null, 'Double-click a name to put it back. Right-click a row, or press ⇧ F10, for its menu.'),
        h('li', null, 'With the pointer over Place, press K to add or delete a keyframe here, or press the diamond.'),
        h('li', null, 'Tab to a bar and use the arrow keys; Home and End go to its ends.'),
      ),
      h(
        'ul',
        { className: 'site-touch' },
        h('li', null, 'Drag the name Time or Place sideways with a finger: one step for every 2 px.'),
        h('li', null, 'Drag along a bar: it moves by how far you go, never jumping to where you pressed.'),
        h('li', null, 'Hold a row still for its menu: put it back, add or delete a keyframe, copy, paste.'),
        h('li', null, 'Press the diamond beside Place to add or delete a keyframe here.'),
      ),
      h('h2', null, 'The diamond'),
      h(
        'p',
        { className: 'site-diamonds' },
        // The bare marks, not buttons: a legend has nothing to press.
        h('span', null, h('span', { className: 'site-mark', 'data-state': 'none', 'aria-hidden': true }, diamond('none')), 'No keys'),
        h('span', null, h('span', { className: 'site-mark', 'data-state': 'some', 'aria-hidden': true }, diamond('some')), 'Keys at other moments'),
        h('span', null, h('span', { className: 'site-mark', 'data-state': 'here', 'aria-hidden': true }, diamond('here')), 'A key at this moment'),
      ),
      h('h2', null, 'What this is'),
      h(
        'p',
        null,
        'POP UI is an open design system for motion and design editors, under the MIT licence. This page uses its first three parts, Value, ValueRow and the keyframe diamond, and its model of keys and easing. They are drafts: they work and are tested, and they may still change. ',
        h('a', { href: 'https://github.com/mikepro4/pop-ui' }, 'The code is on GitHub'),
        '.',
      ),
      h('p', { className: 'site-small' }, 'Nothing on this page is sent anywhere. It sets no cookie and keeps nothing.'),
    ),
  );
}
