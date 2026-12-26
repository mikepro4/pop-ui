'use client';
// What a scene's menu asks for in words or a number: its length to the frame, and its name. Each in a popover over the
// scene, and each one commit; ↵ answers it, and the popover goes. Under a finger it is a sheet: the length's holds its
// dial, and the name's raises the keyboard, for there is nothing else to do there.
import { createElement as h, useRef, useState, type JSX, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { isComposed } from './composed.ts';
import { Dial } from './dial.ts';
import { useBrowserLayoutEffect, type Anchor } from './parts.ts';
import { Popover } from './popover.ts';
import type { Scene } from './scene-places.ts';
import type { ScenesMessages } from './scenes-messages.ts';
import { readTyped, writeValue } from './sums.ts';
import { TextField } from './text-field.ts';
import type { Commit } from './types.ts';
import { ValueRow, type ValueRowProps } from './value-row.ts';

export type SceneAskProps = {
  what: 'length' | 'name';
  scene: Scene;
  /** Its place in the film, from 1. */
  number: number;
  anchor: Anchor;
  touch: boolean;
  fps: number;
  /** The shortest it may be, in seconds. */
  least: number;
  second: string;
  language: string;
  words: ScenesMessages;
  /** `from` is the length the gesture began at, whatever has been applied since. */
  onLength(seconds: number, from: number, how: 'input' | 'commit' | 'cancel', gesture: string): void;
  onName(commit: Commit<string>): void;
  onClose(): void;
};

export function SceneAsk(props: SceneAskProps): JSX.Element {
  const { what, scene, fps, words, onLength } = props;
  const label = what === 'length' ? words.sceneLength : words.renameScene;
  const input = useRef<HTMLInputElement | null>(null);
  /** What the field holds is taken whole as it opens: what is typed takes its place. */
  const taken = useRef(false);
  /** ↵ went down in the field, which takes what was typed; the popover closes as it comes up. */
  const answered = useRef(false);
  /** What was typed is an answer: any name, but no word where a number is asked for. */
  const reads = (typed: string): boolean => what === 'name' || readTyped(typed, { current: scene.seconds, unit: props.second, units: { f: 1 / fps }, min: props.least }) !== null;
  /** How long it was as this opened, which Reset goes back to. */
  const [first] = useState(scene.seconds);
  const length = {
    label: words.lengthShort,
    value: scene.seconds,
    resetValue: first,
    // A frame at a time, each kept whole (rounded, it would be short of its mark and the next step would find it again).
    step: 1 / fps,
    format: (seconds: number) => writeValue(seconds, { locale: props.language, decimals: 0, precision: 3 }),
    min: props.least,
    unit: props.second,
    units: { f: 1 / fps },
    onInput: (seconds: number, gesture: string) => onLength(seconds, scene.seconds, 'input', gesture),
    onCancel: (seconds: number, gesture: string) => onLength(seconds, seconds, 'cancel', gesture),
    onCommit: (c: Commit<number>) => onLength(c.value, c.from, 'commit', c.gesture),
  };
  return h(Popover, {
    label: `${label}, ${scene.name || props.number}`,
    title: what === 'name' ? label : scene.name || String(props.number),
    open: true,
    anchor: props.anchor,
    side: 'top',
    align: 'center',
    ...(what === 'name' ? { initialFocus: input } : {}),
    onOpenChange: (open: boolean) => !open && props.onClose(),
    children: h(
      'div',
      {
        className: 'pu-scenes__ask',
        onFocus: (event: { target: EventTarget }) => {
          const field = event.target as HTMLInputElement;
          if (taken.current || field.localName !== 'input') return;
          taken.current = true;
          field.select();
        },
        onKeyDownCapture: (event: ReactKeyboardEvent) => {
          const field = event.target as HTMLInputElement;
          answered.current = event.key === 'Enter' && !isComposed(event.nativeEvent) && field.localName === 'input' && reads(field.value);
        },
        onKeyUp: (event: ReactKeyboardEvent) => {
          if (event.key === 'Enter' && answered.current) props.onClose();
        },
      },
      what === 'length'
        ? props.touch
          ? h(Dial, length)
          : // In other words it is measured again.
            h(WordsWhole, { key: words.lengthShort, ...length, menu: false })
        : h(TextField, {
            ref: input,
            label,
            value: scene.name,
            onCommit: (c: Commit<string>) => props.onName({ ...c, label }),
          }),
    ),
  });
}

/** A value's row whose name is never cut: longer than its column (in another language), it stands over the field. */
function WordsWhole(props: ValueRowProps): JSX.Element {
  const field = useRef<HTMLDivElement | null>(null);
  const [stacked, setStacked] = useState(false);
  useBrowserLayoutEffect(() => {
    const name = field.current?.closest('.pu-value-row')?.querySelector('.pu-value-row__word');
    if (name && name.scrollWidth > name.clientWidth) setStacked(true);
  }, []);
  return h(ValueRow, { ...props, stacked, ref: field });
}
