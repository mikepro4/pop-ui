'use client';
// A small motion editor in one file: layers on a picture, keys over time, the values of what is
// chosen, undo, a menu on every right click, light and dark, at a desk and on a phone. What is
// pressed is POP UI's. What is drawn, and what a change means, is written here. Take the file and
// make it yours.
import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import {
  BringForwardIcon, ClockIcon, CopyIcon, LayersIcon, MoonIcon, PlayIcon, RedoIcon, SendBackwardIcon, SlidersIcon, SparksIcon, SunIcon, TextIcon, TrashIcon, UndoIcon, WaveIcon,
} from '@mikepro4/pop-ui/icons';
import {
  Angle, Button, CanvasView, CanvasViewProvider, ContextMenuProvider, createBoxHitTest, defineMenus, EaseRow, EditorShell, IconButton, Layers, Panel, PanelGroup, Section, SelectionBox, Sheet, TabBar, TextInPlace, Timeline, Toaster,
  Transport, useEditorShell, useHistory, useSafeArea, useToast, ValueRow, type Box, type Commit, type LayerFlag, type LayerPlace, type MenuTarget, type TimelineRow, type Transform,
} from '@mikepro4/pop-ui/react';
import { applyMoves, createClock, toCSS, valueAt, type Key, type KeyMove, type Player } from '@mikepro4/pop-ui/time';
import '@mikepro4/pop-ui/styles.css';

// ---------------------------------------------------------------------------------------------------- the document

type Prop = 'x' | 'y' | 'scale' | 'turn' | 'opacity';
/** A value over time: a row of the timeline. Without keys it is `still`. */
type Over = { id: string; still: number; keys: readonly Key[] };
type Layer = Record<Prop, Over> & { id: string; name: string; kind: keyof typeof KINDS; w: number; h: number; from: number; to: number; hidden: boolean; locked: boolean };
/** The top layer first. */
type Doc = readonly Layer[];

const LENGTH = 4;
const FPS = 30;
const FRAME = { width: 1280, height: 720 };
const KINDS = {
  words: { name: 'Words', icon: TextIcon, hue: 2 },
  moon: { name: 'Moon', icon: MoonIcon, hue: 5 },
  glitter: { name: 'Glitter', icon: SparksIcon, hue: 3 },
  sea: { name: 'Sea', icon: WaveIcon, hue: 1 },
} as const;
const PROPS = {
  x: { name: 'X', unit: 'px', rest: 640 },
  y: { name: 'Y', unit: 'px', rest: 360 },
  scale: { name: 'Scale', unit: '%', rest: 100, min: 5, max: 400 },
  turn: { name: 'Turn', unit: '°', rest: 0 },
  opacity: { name: 'Opacity', unit: '%', rest: 100, min: 0, max: 100 },
} as const;
const EACH = Object.keys(PROPS) as Prop[];

/** One number, or keys: a moment, the value there, and how it is come to. */
type Given = number | readonly (readonly [t: number, v: number, ease?: string])[];
const over = (id: string, given: Given): Over =>
  typeof given === 'number' ? { id, still: given, keys: [] } : { id, still: given[0]?.[1] ?? 0, keys: given.map(([t, v, ease = 'linear']) => ({ id: `${id}@${t}`, t, v, ease })) };
const layer = (kind: Layer['kind'], name: string, [w, h]: readonly [number, number], from: number, at: Partial<Record<Prop, Given>>): Layer => ({
  id: kind, name, kind, w, h, from, to: LENGTH, hidden: false, locked: false,
  ...(Object.fromEntries(EACH.map((prop) => [prop, over(`${kind}:${prop}`, at[prop] ?? PROPS[prop].rest)])) as Record<Prop, Over>),
});
const ARRIVE = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** The moon rises and the words come; then all of it goes, and begins again with no jump. */
const START: Doc = [
  layer('words', 'Low tide', [500, 150], 0.5, { y: [[0.5, 210], [1.9, 160, ARRIVE]], opacity: [[0.5, 0], [1.2, 100, 'out'], [3.2, 100], [3.8, 0, 'in']] }),
  layer('glitter', 'Glitter', [420, 180], 0.7, { y: 620, scale: [[0.7, 40], [2.3, 100, 'spring(1.8, 0.25)']], opacity: [[0.7, 0], [1.8, 90, 'out'], [3.2, 90], [3.8, 0, 'in']] }),
  layer('sea', 'Sea', [1280, 220], 0, { y: 610 }),
  layer('moon', 'Moon', [210, 210], 0, { y: [[0, 640], [1.8, 412, ARRIVE], [3.1, 412], [4, 640, 'in']], scale: [[0, 72], [1.8, 100, ARRIVE]] }),
];

const valueOf = (one: Over, t: number): number => (one.keys.length ? valueAt(one, t) : one.still);
/** A value as it is shown, in the panel as on its track. */
const shown = (v: number): number => Math.round(v * 10) / 10;
const keyAt = (one: Over, t: number): Key | undefined => one.keys.find((key) => Math.abs(key.t - t) < 0.5 / FPS);
/** The last key to go leaves its value behind. */
const withKeys = (one: Over, keys: readonly Key[]): Over => ({ ...one, keys, still: keys.length ? one.still : (one.keys.at(-1)?.v ?? one.still) });
function addKey(one: Over, t: number, v: number): Over {
  let id = `${one.id}@${t}`;
  while (one.keys.some((key) => key.id === id)) id += '+';
  return withKeys(one, [...one.keys, { id, t, v, ease: 'in-out' }].sort((a, b) => a.t - b.t));
}
/** Set at a moment: the key there is changed, between keys one is added, and with none it is the value itself. */
function setAt(one: Over, t: number, v: number): Over {
  if (!one.keys.length) return { ...one, still: v };
  const here = keyAt(one, t);
  return here ? withKeys(one, one.keys.map((key) => (key === here ? { ...key, v } : key))) : addKey(one, t, v);
}
const toggleKey = (one: Over, t: number): Over => (keyAt(one, t) ? withKeys(one, one.keys.filter((key) => key !== keyAt(one, t))) : addKey(one, t, valueOf(one, t)));

type Change = (doc: Doc) => Doc;
const change = (id: string, how: (layer: Layer) => Layer): Change => (doc) => doc.map((one) => (one.id === id ? how(one) : one));
const each = (one: Layer, how: (over: Over, prop: Prop) => Over): Layer => ({ ...one, ...(Object.fromEntries(EACH.map((prop) => [prop, how(one[prop], prop)])) as Record<Prop, Over>) });

/** Where a layer stands at a moment. X and Y are its middle: it grows and turns about it. */
function boxOf(one: Layer, t: number): Required<Box> {
  const by = valueOf(one.scale, t) / 100;
  const [w, h] = [one.w * by, one.h * by];
  return { x: valueOf(one.x, t) - w / 2, y: valueOf(one.y, t) - h / 2, w, h, turn: valueOf(one.turn, t) };
}
/** The values that put each where a hand has it. What the hand has not changed gets no key. */
const placed = (t: number, { boxes = {} }: Transform): Change => (doc) =>
  doc.map((one) => {
    const box = boxes[one.id];
    if (!box) return one;
    const to: Partial<Record<Prop, number>> = { x: box.x + box.w / 2, y: box.y + box.h / 2, scale: (box.w / one.w) * 100, turn: box.turn ?? 0 };
    return each(one, (was, prop) => (Math.abs((to[prop] ?? valueOf(was, t)) - valueOf(was, t)) < 0.01 ? was : setAt(was, t, to[prop] ?? was.still)));
  });
const keysMoved = (moves: readonly KeyMove[]): Change => (doc) =>
  doc.map((one) =>
    each(one, (was) => {
      const mine = moves.filter((move) => move.row === was.id);
      return mine.length ? withKeys(was, applyMoves([was], mine)[0]?.keys ?? []) : was;
    }),
  );
/** A bar moved whole takes its keys along. */
const barMoved = (id: string, from: number, to: number, whole: boolean): Change =>
  change(id, (one) => each({ ...one, from, to }, (was) => (whole ? { ...was, keys: was.keys.map((key) => ({ ...key, t: Math.min(LENGTH, Math.max(0, key.t + from - one.from)) })) } : was)));
const flagged = (key: 'hidden' | 'locked', flags: readonly LayerFlag[]): Change => (doc) => doc.map((one) => ({ ...one, [key]: flags.find((flag) => flag.id === one.id)?.on ?? one[key] }));
const moved = (places: readonly { id: string; index: number }[]): Change => (doc) => {
  const rest = doc.filter((one) => !places.some((place) => place.id === one.id));
  for (const { id, index } of [...places].sort((a, b) => a.index - b.index)) rest.splice(index, 0, ...doc.filter((one) => one.id === id));
  return rest;
};
const doubled = (id: string, as: string): Change => (doc) =>
  doc.flatMap((one) => (one.id === id ? [{ ...each(one, (was, prop) => ({ ...was, id: `${as}:${prop}`, keys: was.keys.map((key) => ({ ...key, id: `${as}:${prop}@${key.t}` })) })), id: as, name: `${one.name} copy` }, one] : [one]));

/** The motion as CSS, to be played in any page: a custom property for each value, its keys as keyframes, and when a layer is seen. */
function cssOf(doc: Doc): string {
  const UNITS = { x: ['<length>', 'px'], y: ['<length>', 'px'], scale: ['<percentage>', '%'], turn: ['<angle>', 'deg'], opacity: ['<percentage>', '%'] } as const;
  const write = (prop: Prop, v: number): string => `--${prop}: ${+v.toFixed(2)}${UNITS[prop][1]};`;
  const share = (t: number): string => `${+((t / LENGTH) * 100).toFixed(2)}%`;
  const rule = (name: string, lines: readonly string[]): string => `@keyframes ${name} {\n${lines.map((line) => `  ${line}\n`).join('')}}\n`;
  const rules = doc.filter((one) => !one.hidden).map((one) => {
    const keyed = EACH.filter((prop) => one[prop].keys.length);
    const plays = keyed.map((prop) => `${one.id}-${prop} ${LENGTH}s infinite both`);
    const frames = keyed.map((prop) =>
      rule(`${one.id}-${prop}`, one[prop].keys.map((key, i, keys) => {
        const next = keys[i + 1];
        // The first key's value stands before it, and the last one's to the end.
        const at = new Set([...(i ? [] : ['0%']), share(key.t), ...(next ? [] : ['100%'])]);
        return `${[...at].join(', ')} { ${write(prop, key.v)}${next ? ` animation-timing-function: ${toCSS(next.ease, next.t - key.t)};` : ''} }`;
      })),
    );
    if (one.from > 0 || one.to < LENGTH) {
      plays.push(`${one.id}-seen ${LENGTH}s step-end infinite both`);
      frames.push(rule(`${one.id}-seen`, [
        ...(one.from > 0 ? ['0% { visibility: hidden; }'] : []), `${share(one.from)} { visibility: visible; }`, ...(one.to < LENGTH ? [`${share(one.to)}, 100% { visibility: hidden; }`] : []),
      ]));
    }
    const still = EACH.filter((prop) => !keyed.includes(prop)).map((prop) => write(prop, one[prop].still));
    return `.${one.id} { ${still.join(' ')}${plays.length ? ` animation: ${plays.join(', ')};` : ''} }\n${frames.join('')}`;
  });
  const known = EACH.map((prop) => `@property --${prop} { syntax: "${UNITS[prop][0]}"; inherits: false; initial-value: 0${UNITS[prop][1]}; }\n`);
  return `${known.join('')}.layer { position: absolute; translate: calc(var(--x) - 50%) calc(var(--y) - 50%); scale: var(--scale); rotate: var(--turn); opacity: var(--opacity); }\n${rules.join('')}`;
}

/** The document, and one history of it. A gesture is drawn as it goes (`draw`) and is one step when it ends (`keep`). */
function useDocument() {
  const [doc, setDoc] = useState(START);
  const history = useHistory({ keys: true });
  const now = useRef(doc);
  const before = useRef<Doc | null>(null);
  const set = (next: Doc): void => setDoc((now.current = next));
  return {
    doc,
    history,
    draw(how: Change): void {
      before.current ??= now.current;
      set(how(before.current));
    },
    keep(label: string, gesture: string, how: Change): () => boolean {
      const from = before.current ?? now.current;
      const to = how(from);
      before.current = null;
      set(to);
      return history.push({ label, gesture, undo: () => set(from), redo: () => set(to) });
    },
    putBack(): void {
      if (before.current) set(before.current);
      before.current = null;
    },
  };
}
type Editing = ReturnType<typeof useDocument>;
/** What a part's hands do to the document: every input drawn, one commit kept, Esc as it was. */
const hands = <T,>(edit: Editing, how: (value: T) => Change) => ({
  onInput: (value: T) => edit.draw(how(value)),
  onCommit: ({ value, label, gesture }: Commit<T>) => void edit.keep(label, gesture, how(value)),
  onCancel: edit.putBack,
});

// ----------------------------------------------------------------------------------------------------- the picture

const GLINTS = [300, 214, 262, 150, 196, 96, 128, 58];
/** How words are set, on the picture as while they are typed on it. */
const setWords = (by = 1): CSSProperties => ({ font: `500 ${136 * by}px/${150 * by}px "Avenir Next", "Segoe UI", Arial, sans-serif`, letterSpacing: '-0.045em', textIndent: '-0.045em', textAlign: 'center', whiteSpace: 'nowrap', color: '#fff6ea' });

/** The layers as they stand now, but for the words being typed. It hears the clock itself: while it plays, this alone is drawn again. */
function Picture({ doc, clock, typing }: { doc: Doc; clock: Player; typing: string | null }) {
  const time = useSyncExternalStore(clock.listen, clock.now, clock.now);
  return (
    <div className="picture">
      {[...doc].reverse().map((one) => {
        if (one.hidden || one.id === typing || time < one.from || time > one.to) return null;
        const at = (prop: Prop): number => valueOf(one[prop], time);
        const style = {
          ...(one.kind === 'words' && setWords()), width: one.w, height: one.h, opacity: at('opacity') / 100,
          transform: `translate(${at('x')}px, ${at('y')}px) translate(-50%, -50%) rotate(${at('turn')}deg) scale(${at('scale') / 100})`,
        };
        return (
          <div key={one.id} className={`picture__${one.kind}`} style={style}>
            {one.kind === 'words' && one.name}
            {one.kind === 'glitter' && (
              <svg viewBox="0 0 420 180" aria-hidden>
                {GLINTS.map((w, i) => {
                  const wide = w * (1 + 0.16 * Math.sin(time * 2.4 + i * 1.7));
                  return <rect key={i} x={210 - wide / 2 + 9 * Math.sin(i * 2.1 + time)} y={4 + i * 22} width={wide} height={9 - i * 0.6} rx={4.5} opacity={1 - i * 0.1} />;
                })}
              </svg>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The words of a layer, typed where they stand. What they are and the room they take are one change. */
function Typing({ one, time, edit, onClose }: { one: Layer; time: number; edit: Editing; onClose(): void }) {
  const now = useRef({ name: one.name, w: one.w });
  const say = (what: Partial<{ name: string; w: number }>): Change => {
    const said = (now.current = { ...now.current, ...what });
    return change(one.id, (was) => ({ ...was, ...said }));
  };
  const by = valueOf(one.scale, time) / 100;
  return (
    <TextInPlace
      box={boxOf(one, time)} value={one.name} oneLine label="Words" style={setWords(by)}
      onSize={({ width }) => edit.draw(say({ w: width / by }))} {...hands<string>(edit, (name) => say({ name }))}
      onClose={() => { edit.putBack(); onClose(); }}
    />
  );
}

// ------------------------------------------------------------------------------------------------- what is chosen

/** The values of the layer in hand at this moment, each with its key; and how the key in hand is come to. */
function Values({ one, time, keys, edit }: { one: Layer; time: number; keys: readonly string[]; edit: Editing }) {
  const row = (prop: Prop) => {
    const { name, rest, unit, ...limits } = PROPS[prop];
    const was = one[prop];
    return {
      label: name, unit, resetValue: rest, step: 1, ...limits, value: shown(valueOf(was, time)),
      keyed: !was.keys.length ? ('none' as const) : keyAt(was, time) ? ('here' as const) : ('some' as const),
      onKey: () => void edit.keep(keyAt(was, time) ? 'Delete a keyframe' : 'Add a keyframe', `${was.id}@${time}-${was.keys.length}`, change(one.id, (now) => ({ ...now, [prop]: toggleKey(now[prop], time) }))),
      ...hands<number>(edit, (v) => change(one.id, (now) => ({ ...now, [prop]: setAt(now[prop], time, v) }))),
    };
  };
  const { onKey, keyed, unit: _, ...turn } = row('turn');
  const track = EACH.map((prop) => one[prop]).find((was) => was.keys.some((key) => keys.includes(key.id)));
  const chosen = track?.keys.find((key) => keys.includes(key.id));
  return (
    <>
      <Section title="Place">
        <ValueRow {...row('x')} />
        <ValueRow {...row('y')} />
        <ValueRow {...row('scale')} />
        <ValueRow.Custom label="Turn" keyed={keyed} onKey={onKey}>
          <Angle {...turn} />
        </ValueRow.Custom>
      </Section>
      <Section title="Look">
        <ValueRow {...row('opacity')} />
      </Section>
      {track && chosen && track.keys[0] !== chosen && (
        <Section title="Key">
          <EaseRow
            label="Arrives" ease={chosen.ease}
            {...hands<string>(edit, (ease) => (doc) => doc.map((layer) => each(layer, (was) => (was.id === track.id ? { ...was, keys: was.keys.map((key) => (key.id === chosen.id ? { ...key, ease } : key)) } : was))))}
          />
        </Section>
      )}
    </>
  );
}

// ----------------------------------------------------------------------------------------------------- the editor

export default function OneFileEditor() {
  const all = useRef<HTMLDivElement>(null);
  /** The page's, for as long as this is none: the parts follow the page they stand in. */
  const [theme, setTheme] = useState<'light' | 'dark'>();
  /** What is written in white stands in the dark. */
  const turn = (): void => setTheme(all.current && getComputedStyle(all.current).color === 'rgb(255, 255, 255)' ? 'light' : 'dark');
  return (
    <div className="editor" ref={all} data-theme={theme}>
      <style>{STYLES}</style>
      <Toaster>
        <CanvasViewProvider>
          <Editor onTheme={turn} />
        </CanvasViewProvider>
      </Toaster>
    </div>
  );
}

function Editor({ onTheme }: { onTheme(): void }) {
  const edit = useDocument();
  const { doc, history } = edit;
  const toast = useToast();
  const [clock] = useState(() => createClock({ length: LENGTH, fps: FPS, loop: true, at: 2.7 }));
  const [time, setTime] = useState(clock.now());
  const [playing, setPlaying] = useState(false);
  /** What is chosen on the timeline: a layer's bar, or keys. The layer in hand is the one they are of. */
  const [picks, setPicks] = useState<readonly string[]>(['words:y@1.9']);
  const [open, setOpen] = useState<readonly string[]>(['words', 'moon']);
  const [naming, setNaming] = useState<string | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [sheet, setSheet] = useState<string | null>('time');
  const one = doc.find((layer) => picks.includes(layer.id) || EACH.some((prop) => layer[prop].keys.some((key) => picks.includes(key.id))));

  const seek = (t: number): void => {
    clock.seek(t);
    setTime(t);
  };
  const play = (on = !playing): void => {
    setPlaying(on);
    if (on) clock.play();
    else clock.pause();
    setTime(clock.now());
  };
  const choose = (ids: readonly string[]): void => {
    setPicks(ids.slice(-1));
    setOpen(ids.slice(-1));
  };
  /** A name that nothing has had yet: for a copy, and for an act that is a step by itself. */
  const count = useRef(0);
  const named = (what: string): string => `${what}-${(count.current += 1)}`;
  const remove = (id: string): void => {
    const name = doc.find((layer) => layer.id === id)?.name;
    toast.show({ title: `${name} deleted`, undo: edit.keep(`Delete ${name}`, named('delete'), (doc) => doc.filter((layer) => layer.id !== id)) });
  };
  const duplicate = (id: string): void => {
    const as = named(id);
    edit.keep('Duplicate', as, doubled(id, as));
    choose([as]);
  };
  const copyCss = (): void => {
    // A page that is not served over https has no clipboard at all.
    const written = navigator.clipboard?.writeText(cssOf(doc)) ?? Promise.reject();
    void written.then(() => toast.show('The motion is copied, as CSS'), () => toast.show({ title: 'The browser keeps the clipboard', tone: 'warning' }));
  };
  const indexOf = (id: string): number => doc.findIndex((layer) => layer.id === id);
  const step = (id: string, by: number): void => void edit.keep(by < 0 ? 'Bring forward' : 'Send backward', named('step'), moved([{ id, index: indexOf(id) + by }]));
  /** Why it can go no further that way, where it cannot. */
  const ended = (id: string, by: number): string | false => !doc[indexOf(id) + by] && (by < 0 ? 'It is in front' : 'It is at the back');

  // The menus are written once; what they do is what these are now.
  const acts = { one, playing, history, onTheme, play, duplicate, remove, step, ended, copyCss, layer: ({ element }: MenuTarget) => element.getAttribute('data-id') ?? one?.id ?? '' };
  const act = useRef(acts);
  act.current = acts;
  const registry = useMemo(() => {
    const of = <T,>(run: (id: string) => T) => (target: MenuTarget) => run(act.current.layer(target));
    return defineMenus({
      commands: {
        play: { label: () => (act.current.playing ? 'Pause' : 'Play'), icon: PlayIcon, keys: 'Space', run: () => act.current.play() },
        undo: { label: 'Undo', icon: UndoIcon, keys: '⌘ Z', enabled: () => act.current.history.canUndo, run: () => void act.current.history.undo() },
        redo: { label: 'Redo', icon: RedoIcon, keys: '⇧ ⌘ Z', enabled: () => act.current.history.canRedo, run: () => void act.current.history.redo() },
        css: { label: 'Copy the motion as CSS', icon: CopyIcon, run: () => act.current.copyCss() },
        theme: { label: 'Light or dark', icon: SunIcon, run: () => act.current.onTheme() },
        duplicate: { label: 'Duplicate', icon: CopyIcon, keys: '⌘ D', run: of((id) => act.current.duplicate(id)) },
        forward: { label: 'Bring forward', icon: BringForwardIcon, enabled: of((id) => act.current.ended(id, -1) || true), run: of((id) => act.current.step(id, -1)) },
        backward: { label: 'Send backward', icon: SendBackwardIcon, enabled: of((id) => act.current.ended(id, 1) || true), run: of((id) => act.current.step(id, 1)) },
        delete: { label: 'Delete', icon: TrashIcon, keys: '⌫', danger: true, run: of((id) => act.current.remove(id)) },
      },
      menus: { selection: ['duplicate', '-', 'forward', 'backward', '-', 'delete'], canvas: ['play', 'css', '-', 'undo', 'redo'], window: ['play', 'css', '-', 'undo', 'redo', '-', 'theme'] },
      extend: { layer: ['duplicate', 'forward', 'backward'] },
      nouns: { selection: 'Layer', layer: 'Layer' },
      window: 'window',
    });
  }, []);
  // The keys of the whole, heard where nothing has the keyboard too, as when it opens. A part that needs a press keeps it.
  useEffect(() => {
    const hear = (event: KeyboardEvent): void => {
      const { one, play, duplicate, remove } = act.current;
      const at = event.target as Element;
      if (event.defaultPrevented || !at.matches('body, .editor *') || at.closest('input, textarea')) return;
      const does =
        event.key === ' ' ? () => play()
        : event.key === 'd' && (event.metaKey || event.ctrlKey) ? () => one && duplicate(one.id)
        : /^(Backspace|Delete)$/.test(event.key) && at.closest('.pu-canvas') ? () => one && remove(one.id)
        : null;
      if (!does) return;
      event.preventDefault();
      does();
    };
    document.addEventListener('keydown', hear);
    return () => document.removeEventListener('keydown', hear);
  }, []);

  const things = useMemo(() => createBoxHitTest([...doc].reverse().map((layer) => ({ id: layer.id, name: layer.name, hidden: layer.hidden || time < layer.from || time > layer.to, locked: layer.locked, box: boxOf(layer, time) }))), [doc, time]);
  const rows = doc.flatMap((layer): TimelineRow[] => [
    { kind: 'bar', id: layer.id, name: layer.name, from: layer.from, to: layer.to, open: open.includes(layer.id), hue: KINDS[layer.kind].hue, hidden: layer.hidden, locked: layer.locked },
    ...(open.includes(layer.id) ? EACH.filter((prop) => layer[prop].keys.length).map((prop): TimelineRow => ({ kind: 'track', id: layer[prop].id, name: PROPS[prop].name, format: (v) => `${shown(v)}${PROPS[prop].unit}`, depth: 1, hue: KINDS[layer.kind].hue, keys: layer[prop].keys })) : []),
  ]);
  const flags = (key: 'hidden' | 'locked') => ({ value, label, gesture }: Commit<readonly LayerFlag[]>): void => void edit.keep(label, gesture, flagged(key, value));

  const tree = (
    <Layers
      nodes={doc.map(({ id, name, kind, hidden, locked }) => ({ id, name, kind, hidden, locked }))} kinds={KINDS} selected={one ? [one.id] : []} onSelect={choose}
      renaming={naming} onRenamingChange={setNaming} onRename={(id, { value, label, gesture }) => void edit.keep(label, gesture, change(id, (was) => ({ ...was, name: value })))}
      onMove={({ value, label, gesture }: Commit<readonly LayerPlace[]>) => void edit.keep(label, gesture, moved(value))} onHide={flags('hidden')} onLock={flags('locked')} onDelete={([id]) => id && remove(id)}
    />
  );
  const values = one ? <Values key={one.id} one={one} time={time} keys={picks} edit={edit} /> : <p className="editor__none">Choose a layer, on the picture or in the list.</p>;
  /** On a card of its own at the foot of the window; on the rail of that foot, in one line; and in a phone's sheet. */
  const timeline = (where: 'foot' | 'rail' | 'sheet') => (
    <Timeline
      length={LENGTH} fps={FPS} clock={clock} time={time} rows={rows} selected={picks} onSelect={(ids) => setPicks(ids)} namesWidth={232} folded={where === 'rail'} foldButton={false} flush={where !== 'foot'}
      onTime={seek} onTimeInput={clock.seek} onOpen={(id, on) => setOpen(on ? [...open, id] : open.filter((was) => was !== id))}
      onKeysInput={(moves) => edit.draw(keysMoved(moves))} onKeysCommit={({ value, label, gesture }) => void edit.keep(label, gesture, keysMoved(value))} onKeysCancel={edit.putBack}
      onBarInput={({ row, from, to, edge }) => edit.draw(barMoved(row, from, to, edge === 'move'))} onBarCancel={edit.putBack}
      onBarCommit={({ value: { row, from, to, edge }, label, gesture }) => void edit.keep(label, gesture, barMoved(row, from, to, edge === 'move'))}
    >
      <Timeline.Ruler />
      <Timeline.Playhead />
      <Timeline.Transport playing={playing} onPlay={play} />
    </Timeline>
  );
  // What stands on the rail of a panel that is folded: the layers, and what is done with the one in hand.
  const layerRail = doc.map((layer) => <IconButton key={layer.id} icon={KINDS[layer.kind].icon} label={layer.name} side="right" pressed={layer === one} onClick={() => choose([layer.id])} />);
  const valueRail = one && (
    <>
      <IconButton icon={CopyIcon} label="Duplicate" keys="⌘ D" side="left" onClick={() => duplicate(one.id)} />
      <IconButton icon={BringForwardIcon} label="Bring forward" side="left" disabled={ended(one.id, -1)} onClick={() => step(one.id, -1)} />
      <IconButton icon={SendBackwardIcon} label="Send backward" side="left" disabled={ended(one.id, 1)} onClick={() => step(one.id, 1)} />
      <IconButton icon={TrashIcon} label="Delete" side="left" onClick={() => remove(one.id)} />
    </>
  );
  const undo = (
    <Fragment key="undo">
      <IconButton icon={UndoIcon} label={history.undoLabel ? `Undo ${history.undoLabel}` : 'Undo'} keys="⌘ Z" disabled={!history.canUndo} onClick={() => void history.undo()} />
      <IconButton icon={RedoIcon} label={history.redoLabel ? `Redo ${history.redoLabel}` : 'Redo'} keys="⇧ ⌘ Z" disabled={!history.canRedo} onClick={() => void history.redo()} />
    </Fragment>
  );
  /** The bar: what the picture is called, and what acts on the whole of it. */
  const bar = (...acts: ReactNode[]) => (
    <header className="editor__bar">
      <h1>Low tide</h1>
      {acts}
    </header>
  );
  const light = <IconButton key="theme" icon={SunIcon} label="Light or dark" onClick={onTheme} />;
  const toggleSheet = (id: string): void => setSheet(sheet === id ? null : id);

  return (
    <ContextMenuProvider registry={registry}>
      <div className="editor__all">
        <EditorShell
          label="Motion editor"
          bar={bar(undo, <CanvasView.Zoom key="zoom" />, light, <Button key="copy" tone="chosen" onClick={copyCss}>Copy CSS</Button>)}
          start={<Panel id="layers" title="Layers" flush dock={{ side: 'start', min: 180, max: 320, rest: 220, rail: layerRail }}>{tree}</Panel>}
          end={<Panel id="values" title={one?.name ?? 'Values'} dock={{ side: 'end', min: 244, max: 340, rest: 252, rail: valueRail }}>{values}</Panel>}
          bottom={<PanelGroup.Dock id="time" title="Timeline" dock={{ side: 'end', min: 150, max: 420, rest: 272, rail: <div className="editor__foot">{timeline('rail')}</div> }}>{timeline('foot')}</PanelGroup.Dock>}
          phone={{
            bar: bar(light, <IconButton key="copy" icon={CopyIcon} label="Copy the motion as CSS" onClick={copyCss} />),
            strip: <Transport playing={playing} onPlay={play} time={time} length={LENGTH} fps={FPS} clock={clock} onTime={seek} start={undo} />,
            tabs: <TabBar label="Panels" value={sheet} open={sheet} onSelect={toggleSheet} items={[{ id: 'layers', label: 'Layers', icon: LayersIcon }, { id: 'values', label: 'Values', icon: SlidersIcon }, { id: 'time', label: 'Time', icon: ClockIcon }]} />,
            sheet: sheet && <PhoneSheet title={sheet === 'values' ? (one?.name ?? 'Values') : sheet === 'time' ? 'Time' : 'Layers'} onClose={() => setSheet(null)}>{sheet === 'values' ? values : sheet === 'time' ? timeline('sheet') : tree}</PhoneSheet>,
          }}
        >
          <CanvasView frame={FRAME} label="Picture" onSpace={() => play()}>
            <Picture doc={doc} clock={clock} typing={typing} />
            {one && one.id === typing && <Typing key={one.id} one={one} time={time} edit={edit} onClose={() => setTyping(null)} />}
            {!playing && !typing && (
              <SelectionBox
                hit={things} selected={one ? [one.id] : []} onSelect={choose} onOpen={(id) => doc.some((layer) => layer.id === id && layer.kind === 'words') && setTyping(id)} handles={['nw', 'ne', 'se', 'sw']} keepProportion turn minSize={12}
                {...hands<Transform>(edit, (to) => placed(time, to))}
              />
            )}
          </CanvasView>
        </EditorShell>
      </div>
    </ContextMenuProvider>
  );
}

/** A panel on a phone: a sheet that stands on the tab bar, and the picture makes room for it. */
function PhoneSheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const { picture } = useEditorShell();
  const foot = 49 + useSafeArea().bottom;
  return <Sheet title={title} bottom={foot} detents={['half', 'full']} defaultDetent="half" closable onDetent={(to) => to === 'closed' && onClose()} drive={picture}>{children}</Sheet>;
}

const STYLES = `
.editor { height: 100dvh; background: var(--pu-ground); color: var(--pu-ink-1); }
.editor__all { height: 100%; }
.editor__bar { display: flex; align-items: center; gap: 4px; width: 100%; padding-inline: 14px 6px; }
.editor__bar h1 { flex: 1; margin: 0; overflow: hidden; font: 600 13px/1 var(--pu-font-sans); text-overflow: ellipsis; white-space: nowrap; }
.editor__bar > :last-child { margin-inline-start: 8px; }
@media (pointer: coarse) { .editor__bar { padding-inline-end: 0; } }
.editor__none { margin: 8px; color: var(--pu-ink-3); }
.editor__foot { flex: 1; min-width: 0; }
.picture { position: relative; width: 1280px; height: 720px; overflow: hidden; background: linear-gradient(#0e1330, #2b2f6b 38%, #7a5794 62%, #e98f86 80%, #ffc695 86%); }
.picture > * { position: absolute; left: 0; top: 0; }
.picture__moon { border-radius: 50%; background: radial-gradient(circle at 38% 32%, #fffaf0, #ffe2bd 55%, #ffc08f); box-shadow: 0 0 60px rgb(255 214 170 / 0.55), 0 0 190px rgb(255 190 150 / 0.5); }
.picture__glitter { fill: #ffdcb4; }
.picture__sea { background: linear-gradient(#57407f, #2c2a63 34%, #11132f); box-shadow: inset 0 1.5px rgb(255 214 176 / 0.65); }
`;
