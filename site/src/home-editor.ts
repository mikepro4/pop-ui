'use client';
// The first page's instrument: a small editor at its real size, made of the package's own parts, as an application would make
// one. It is four islands of one page, each a file of its own: this one, the picture; the layers (home-layers.ts); the values of
// the one in hand (home-values.ts); and the timeline (home-timeline.ts). What they work on is one (home-store.ts), and so is
// their history, which is kept here.
import { createElement as h, Fragment, useEffect, useMemo, useRef, type ReactElement, type RefObject } from 'react';
import { CanvasView, createBoxHitTest, SelectionBox, type Point, type Transform } from '../../src/draft/index.ts';
import { RedoIcon, UndoIcon } from '../../src/icons/index.ts';
import { IconButton, useHistory, type Commit } from '../../src/react/index.ts';
import { onHills, Picture } from './home-picture.ts';
import { changed, editor, FRAME, setAt, useEditor, valueOf, type Doc, type Editor } from './home-store.ts';

/** Where a hand has the chosen layer: its height is keyed, so the moment it is moved at gets a key. */
const placed = (doc: Doc, time: number, { boxes = {} }: Transform): Doc =>
  Object.entries(boxes).reduce((was, [id, box]) => changed(was, id, (one) => ({ ...one, x: box.x, w: box.w, h: box.h, y: Math.abs(box.y - valueOf(one.y, time)) < 0.01 ? one.y : setAt(one.y, time, box.y) })), doc);

/** The bar with its undo, and the picture with the box round what is chosen. */
export function EditorPicture({ one = editor, root }: { one?: Editor; /** What the undo keys answer in: the whole editor. */ root?: RefObject<HTMLElement | null> }): ReactElement {
  const { doc, time, playing, layer: id } = useEditor(one);
  const own = useRef<HTMLDivElement>(null);
  const history = useHistory({ keys: root ?? own });
  one.record.step = history.push;
  const layer = doc.layers.find((layer) => layer.id === id);
  const hit = useMemo(() => {
    const things = doc.layers.toReversed().map((one) => ({ id: one.id, name: one.name, hidden: !!one.hidden, locked: !!one.locked, box: { x: one.x, y: valueOf(one.y, time), w: one.w, h: one.h } }));
    const all = createBoxHitTest(things);
    const hills = things.find((one) => one.id === 'hills')?.box;
    if (!hills) return all;
    const behind = createBoxHitTest(things.filter((one) => one.id !== 'hills'));
    // A press on the sky over the hills is not on them: it goes to what is seen there.
    return { ...all, at: (point: Point, deep: boolean, slack: number) => (onHills((point.x - hills.x) / hills.w, (point.y - hills.y) / hills.h) ? all : behind).at(point, deep, slack) };
  }, [doc, time]);
  // What plays rests while nobody sees it.
  useEffect(() => {
    const whole = root?.current ?? own.current;
    if (!whole || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([seen]) => void (seen && !seen.isIntersecting && one.now().playing && one.play(false)));
    watch.observe(whole);
    return () => watch.disconnect();
  }, [one, root]);
  return h(Fragment, null,
    h('div', { ref: own, className: 'home-editor__bar' },
      h('p', null, 'Morning'),
      h('div', null,
        h(IconButton, { icon: UndoIcon, label: history.undoLabel ? `Undo ${history.undoLabel}` : 'Undo', keys: '⌘ Z', disabled: !history.canUndo, onClick: () => void history.undo() }),
        h(IconButton, { icon: RedoIcon, label: history.redoLabel ? `Redo ${history.redoLabel}` : 'Redo', keys: '⇧ ⌘ Z', disabled: !history.canRedo, onClick: () => void history.redo() }))),
    h('div', { className: 'home-editor__picture' },
      // The picture as it stands before the editor runs, in the very place where the view will have it.
      h('div', { className: 'home-editor__still', 'aria-hidden': true }, h('div', null, h(Picture, { doc: one.first.doc, time: one.first.time, id: 'still' }))),
      h(CanvasView, { label: 'Picture', frame: FRAME, onSpace: () => one.play(!playing), children: [
        h(Picture, { key: 'picture', doc, time, id: 'live' }),
        playing ? null : h(SelectionBox, {
          key: 'box', hit, selected: id && layer && !layer.hidden ? [id] : [], minSize: 24,
          handles: layer?.kind === 'text' ? ['nw', 'ne', 'se', 'sw'] : undefined,
          onSelect: (ids: string[]) => one.choose(ids.at(-1) ?? null),
          onOpen: (id: string) => one.set({ naming: id }),
          onInput: (transform: Transform) => one.draw((doc) => placed(doc, time, transform)),
          onCommit: (commit: Commit<Transform>) => one.keep(commit.label, commit.gesture, (doc) => placed(doc, time, commit.value)),
          onCancel: one.putBack,
        } as Parameters<typeof SelectionBox>[0]),
      ] })));
}
