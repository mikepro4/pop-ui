'use client';
// A small motion editor in one file: layers on a picture, keys over time, the values of what is
// chosen, undo, a menu on every right click, light and dark, at a desk and on a phone. What is
// pressed is POP UI's. What is drawn, and what a change means, is written here. Take the file and
// make it yours.
import { Fragment, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import {
  BringForwardIcon, ClockIcon, CopyIcon, LayersIcon, MoonIcon, PlayIcon, RedoIcon, SendBackwardIcon, SlidersIcon, SparksIcon, SunIcon, TextIcon, TrashIcon, UndoIcon, WaveIcon,
} from '@mikepro4/pop-ui/icons';
import {
  Angle, Button, CanvasView, ContextMenuProvider, createBoxHitTest, defineMenus, EaseRow, EditorShell, IconButton, Layers, Panel, PanelGroup, Section, SelectionBox, Sheet, TabBar, TextInPlace, Timeline, Toaster,
  Transport, useEditorShell, useHistory, useToast, ValueRange, ValueRow, type Box, type Commit, type LayerFlag, type LayerPlace, type MenuTarget, type TimelineRow, type Transform,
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
  glitter: { name: 'Glitter', icon: SparksIcon, hue: 7 },
  sea: { name: 'Sea', icon: WaveIcon, hue: 3 },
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
const START: Doc = [
  layer('words', 'Low tide', [500, 150], 0.9, { y: [[0.9, 220], [2.2, 170, ARRIVE]], opacity: [[0.9, 0], [1.8, 100, 'out']] }),
  layer('glitter', 'Glitter', [420, 180], 0.5, { y: 620, scale: [[0.5, 40], [2.4, 100, 'spring(1.8, 0.25)']], opacity: [[0.5, 0], [1.6, 90, 'out']] }),
  layer('sea', 'Sea', [1280, 220], 0, { y: 610 }),
  layer('moon', 'Moon', [210, 210], 0, { y: [[0, 640], [2, 412, ARRIVE]], scale: [[0, 72], [2, 100, ARRIVE]] }),
];

const valueOf = (one: Over, t: number): number => (one.keys.length ? valueAt(one, t) : one.still);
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

/** The motion as CSS, to be played in any page: a custom property for each value, and its keys as keyframes. */
function cssOf(doc: Doc): string {
  const UNITS = { x: ['<length>', 'px'], y: ['<length>', 'px'], scale: ['<percentage>', '%'], turn: ['<angle>', 'deg'], opacity: ['<percentage>', '%'] } as const;
  const write = (prop: Prop, v: number): string => `--${prop}: ${+v.toFixed(2)}${UNITS[prop][1]};`;
  const rules = doc.filter((one) => !one.hidden).map((one) => {
    const keyed = EACH.filter((prop) => one[prop].keys.length);
    const frames = keyed.map((prop) => {
      const lines = one[prop].keys.map((key, i, keys) => {
        const next = keys[i + 1];
        return `  ${i || !key.t ? '' : '0%, '}${+((key.t / LENGTH) * 100).toFixed(2)}% { ${write(prop, key.v)}${next ? ` animation-timing-function: ${toCSS(next.ease, next.t - key.t)};` : ''} }\n`;
      });
      return `@keyframes ${one.id}-${prop} {\n${lines.join('')}}\n`;
    });
    const still = EACH.filter((prop) => !keyed.includes(prop)).map((prop) => write(prop, one[prop].still));
    return `.${one.id} { ${still.join(' ')}${keyed.length ? ` animation: ${keyed.map((prop) => `${one.id}-${prop} ${LENGTH}s infinite both`).join(', ')};` : ''} }\n${frames.join('')}`;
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
const setWords = (by = 1): CSSProperties => ({ font: `500 ${136 * by}px/${150 * by}px "Avenir Next", "Segoe UI", system-ui, sans-serif`, letterSpacing: '-0.045em', textAlign: 'center', whiteSpace: 'nowrap', color: '#fff6ea' });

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
      label: name, unit, resetValue: rest, step: 1, ...limits, value: Math.round(valueOf(was, time) * 10) / 10,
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
        <ValueRow {...row('opacity')} look="track" />
        <ValueRow.Custom label="Seen">
          <ValueRange
            label="Seen" value={[one.from, one.to]} min={0} max={LENGTH} step={1 / FPS} precision={2} gap={0.1} unit="s" resetValue={[0, LENGTH]}
            {...hands<readonly [number, number]>(edit, ([from, to]) => barMoved(one.id, from, to, false))}
          />
        </ValueRow.Custom>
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
        <Editor onTheme={turn} />
      </Toaster>
    </div>
  );
}

function Editor({ onTheme }: { onTheme(): void }) {
  const edit = useDocument();
  const { doc, history } = edit;
  const toast = useToast();
  const [clock] = useState(() => createClock({ length: LENGTH, fps: FPS, loop: true, at: 2.6 }));
  const [time, setTime] = useState(clock.now());
  const [playing, setPlaying] = useState(false);
  /** What is chosen on the timeline: a layer's bar, or keys. The layer in hand is the one they are of. */
  const [picks, setPicks] = useState<readonly string[]>(['words']);
  const [open, setOpen] = useState<readonly string[]>(['words']);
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
  const remove = (id: string): void => {
    const name = doc.find((layer) => layer.id === id)?.name;
    toast.show({ title: `${name} deleted`, undo: edit.keep(`Delete ${name}`, `delete-${id}`, (doc) => doc.filter((layer) => layer.id !== id)) });
  };
  const duplicate = (id: string): void => {
    const as = `${id}-${history.steps.length + 1}`;
    edit.keep('Duplicate', `double-${as}`, doubled(id, as));
    choose([as]);
  };
  const copyCss = (): void => {
    // A page that is not served over https has no clipboard at all.
    const written = navigator.clipboard?.writeText(cssOf(doc)) ?? Promise.reject();
    void written.then(() => toast.show('The motion is copied, as CSS'), () => toast.show({ title: 'The browser keeps the clipboard', tone: 'warning' }));
  };
  const step = (id: string, by: number): void => void edit.keep(by < 0 ? 'Bring forward' : 'Send backward', `step-${id}-${history.index}`, moved([{ id, index: Math.min(doc.length - 1, Math.max(0, doc.findIndex((layer) => layer.id === id) + by)) }]));

  // The menus are written once; what they do is what these are now.
  const acts = { playing, history, onTheme, play, duplicate, remove, step, copyCss, layer: ({ element }: MenuTarget) => element.getAttribute('data-id') ?? one?.id ?? '' };
  const act = useRef(acts);
  act.current = acts;
  const registry = useMemo(() => {
    const of = (run: (id: string) => void) => (target: MenuTarget) => run(act.current.layer(target));
    return defineMenus({
      commands: {
        play: { label: () => (act.current.playing ? 'Pause' : 'Play'), icon: PlayIcon, keys: 'Space', run: () => act.current.play() },
        undo: { label: 'Undo', icon: UndoIcon, keys: '⌘ Z', enabled: () => act.current.history.canUndo, run: () => void act.current.history.undo() },
        redo: { label: 'Redo', icon: RedoIcon, keys: '⇧ ⌘ Z', enabled: () => act.current.history.canRedo, run: () => void act.current.history.redo() },
        css: { label: 'Copy the motion as CSS', icon: CopyIcon, run: () => act.current.copyCss() },
        theme: { label: 'Light or dark', icon: SunIcon, run: () => act.current.onTheme() },
        duplicate: { label: 'Duplicate', icon: CopyIcon, keys: '⌘ D', run: of((id) => act.current.duplicate(id)) },
        forward: { label: 'Bring forward', icon: BringForwardIcon, run: of((id) => act.current.step(id, -1)) },
        backward: { label: 'Send backward', icon: SendBackwardIcon, run: of((id) => act.current.step(id, 1)) },
        delete: { label: 'Delete', icon: TrashIcon, keys: '⌫', danger: true, run: of((id) => act.current.remove(id)) },
      },
      menus: { selection: ['duplicate', '-', 'forward', 'backward', '-', 'delete'], canvas: ['play', 'css', '-', 'undo', 'redo'], window: ['play', 'css', '-', 'undo', 'redo', '-', 'theme'] },
      extend: { layer: ['duplicate', 'forward', 'backward'] },
      nouns: { selection: 'Layer', layer: 'Layer' },
      window: 'window',
    });
  }, []);
  const onKeyDown = (event: KeyboardEvent): void => {
    const at = event.target as Element;
    if (event.defaultPrevented || at.closest('input, textarea')) return;
    const does =
      event.key === ' ' ? () => play()
      : event.key === 'd' && (event.metaKey || event.ctrlKey) ? () => one && duplicate(one.id)
      : /^(Backspace|Delete)$/.test(event.key) && at.closest('.pu-canvas') ? () => one && remove(one.id)
      : null;
    if (!does) return;
    event.preventDefault();
    does();
  };

  const things = useMemo(() => createBoxHitTest([...doc].reverse().map((layer) => ({ id: layer.id, name: layer.name, hidden: layer.hidden || time < layer.from || time > layer.to, locked: layer.locked, box: boxOf(layer, time) }))), [doc, time]);
  const rows = doc.flatMap((layer): TimelineRow[] => [
    { kind: 'bar', id: layer.id, name: layer.name, from: layer.from, to: layer.to, open: open.includes(layer.id), hue: KINDS[layer.kind].hue, hidden: layer.hidden, locked: layer.locked },
    ...(open.includes(layer.id) ? EACH.filter((prop) => layer[prop].keys.length).map((prop): TimelineRow => ({ kind: 'track', id: layer[prop].id, name: PROPS[prop].name, unit: PROPS[prop].unit, depth: 1, hue: KINDS[layer.kind].hue, keys: layer[prop].keys })) : []),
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
  const timeline = (folded = false) => (
    <Timeline
      length={LENGTH} fps={FPS} clock={clock} time={time} rows={rows} selected={picks} onSelect={(ids) => setPicks(ids)} namesWidth={232} folded={folded} foldButton={false} flush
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
      <IconButton icon={BringForwardIcon} label="Bring forward" side="left" onClick={() => step(one.id, -1)} />
      <IconButton icon={SendBackwardIcon} label="Send backward" side="left" onClick={() => step(one.id, 1)} />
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
      <div className="editor__all" onKeyDown={onKeyDown}>
        <EditorShell
          label="Motion editor"
          bar={bar(undo, light, <Button key="copy" tone="chosen" onClick={copyCss}>Copy CSS</Button>)}
          start={<Panel id="layers" title="Layers" flush dock={{ side: 'start', min: 180, max: 320, rest: 220, rail: layerRail }}>{tree}</Panel>}
          end={<Panel id="values" title={one?.name ?? 'Values'} dock={{ side: 'end', min: 244, max: 340, rest: 252, rail: valueRail }}>{values}</Panel>}
          bottom={<PanelGroup.Dock id="time" title="Timeline" dock={{ side: 'end', min: 150, max: 420, rest: 236, rail: <div className="editor__foot">{timeline(true)}</div> }}>{timeline()}</PanelGroup.Dock>}
          phone={{
            bar: bar(light, <IconButton key="copy" icon={CopyIcon} label="Copy the motion as CSS" onClick={copyCss} />),
            strip: <Transport playing={playing} onPlay={play} time={time} length={LENGTH} fps={FPS} clock={clock} onTime={seek} start={undo} />,
            tabs: <TabBar label="Panels" value={sheet} open={sheet} onSelect={toggleSheet} items={[{ id: 'layers', label: 'Layers', icon: LayersIcon }, { id: 'values', label: 'Values', icon: SlidersIcon }, { id: 'time', label: 'Time', icon: ClockIcon }]} />,
            sheet: sheet && <PhoneSheet key={sheet} title={sheet === 'values' ? (one?.name ?? 'Values') : sheet === 'time' ? 'Time' : 'Layers'} onClose={() => setSheet(null)}>{sheet === 'values' ? values : sheet === 'time' ? timeline() : tree}</PhoneSheet>,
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
            <CanvasView.Zoom />
          </CanvasView>
        </EditorShell>
      </div>
    </ContextMenuProvider>
  );
}

/** A panel on a phone: a sheet over the foot, and the picture makes room for it. */
function PhoneSheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const { picture } = useEditorShell();
  return <Sheet title={title} detents={['half', 'full']} defaultDetent="half" closable onDetent={(to) => to === 'closed' && onClose()} drive={picture}>{children}</Sheet>;
}

const STYLES = `
.editor { height: 100dvh; background: var(--pu-ground); color: var(--pu-ink-1); }
.editor__all { height: 100%; }
.editor__bar { display: flex; align-items: center; gap: 4px; width: 100%; padding-inline: 14px 6px; }
.editor__bar h1 { flex: 1; margin: 0; overflow: hidden; font: 600 13px/1 var(--pu-font-sans); text-overflow: ellipsis; white-space: nowrap; }
.editor__bar > :last-child { margin-inline-start: 8px; }
.editor__none { margin: 8px; color: var(--pu-ink-3); }
.editor__foot { flex: 1; min-width: 0; }
.picture { position: relative; width: 1280px; height: 720px; overflow: hidden; background: linear-gradient(#0e1330, #2b2f6b 38%, #7a5794 62%, #e98f86 80%, #ffc695 86%); }
.picture > * { position: absolute; left: 0; top: 0; }
.picture__moon { border-radius: 50%; background: radial-gradient(circle at 38% 32%, #fffaf0, #ffe2bd 55%, #ffc08f); box-shadow: 0 0 60px rgb(255 214 170 / 0.55), 0 0 190px rgb(255 190 150 / 0.5); }
.picture__glitter { fill: #ffdcb4; }
.picture__sea { background: linear-gradient(#57407f, #2c2a63 34%, #11132f); box-shadow: inset 0 1.5px rgb(255 214 176 / 0.65); }
`;
