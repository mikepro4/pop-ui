// For the Composer's tests only (named *.test-helper.ts, so a published build leaves it out): a Composer in a page of an
// application's, under each way an application answers what the field tells it, and a person's hand in the field, as a
// browser tells it.
//
//   at once   the value is given back at once, and emptied at once as a message is sent
//   late      the same, but only when the test says that time has passed (`tick`): a store, a worker, a server
//   never     `value` stays "" whatever the field tells: the application listens and gives nothing back
//   own       no `value`: the field keeps its own text
//   a number  like "late", but by itself, and only what came last in so many ms: a store that draws no oftener
import { dom } from './dom.test-helper.ts';
import { act, createElement as h, StrictMode, useEffect, useState, type ReactNode } from 'react';
import type { ComposerProps, ComposerSend } from './composer.ts';
import { Composer } from './composer.ts';
import { ComposerHousingContext, type ComposerHousing } from './composer-housing.ts';
import { cleanup, mountTree } from './render.test-helper.ts';

export type Way = 'at once' | 'late' | 'never' | 'own';
export const WAYS: readonly Way[] = ['at once', 'late', 'never', 'own'];

type Keys = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean; ctrlKey?: boolean; repeat?: boolean; isComposing?: boolean; keyCode?: number };

/** What a test gives a Composer: any of its props, or nothing in the place of one. */
export type Given = { [Name in Exclude<keyof ComposerProps, 'value' | 'defaultValue'>]?: ComposerProps[Name] | undefined } & { value?: string; defaultValue?: string };

const values = Object.getOwnPropertyDescriptor(dom.HTMLTextAreaElement.prototype, 'value')!;
/** The fields whose text a script has changed since the hand was last in them. */
const scripted = new WeakSet<Element>();
Object.defineProperty(dom.HTMLTextAreaElement.prototype, 'value', {
  ...values,
  set(this: HTMLTextAreaElement, next: string) {
    if (values.get!.call(this) !== next) scripted.add(this);
    values.set!.call(this, next);
  },
});

/** The hand in a field: a key is told first, and writes unless it was taken. */
export function handIn(field: () => HTMLTextAreaElement) {
  /** What the browser could undo: the texts the hand has changed, with their carets, and those it has undone. A text set
   *  by a script ends both, as in Chrome. */
  let undo: { text: string; at: number }[] = [];
  let redo: { text: string; at: number }[] = [];
  /** The input method's word. */
  let word = '';
  const sync = (): void => {
    if (!scripted.delete(field())) return;
    undo = [];
    redo = [];
  };
  const tell = (text: string, at: number, inputType: string, data: string | null, isComposing = false, from = at): void => {
    const el = field();
    act(() => {
      values.set!.call(el, text);
      el.setSelectionRange(from, at);
      const event = new dom.Event('input', { bubbles: true });
      for (const [name, value] of Object.entries({ inputType, data, isComposing })) Object.defineProperty(event, name, { value });
      el.dispatchEvent(event);
    });
  };
  const place = (): { text: string; from: number; to: number } => {
    const el = field();
    return { text: el.value, from: el.selectionStart ?? el.value.length, to: el.selectionEnd ?? el.value.length };
  };
  /** Words put in at the caret, as `inputType` says how. */
  const put = (words: string, inputType: string, data: string | null = words, isComposing = false): void => {
    sync();
    const { text, from, to } = place();
    undo.push({ text, at: from });
    redo = [];
    tell(text.slice(0, from) + words + text.slice(to), from + words.length, inputType, data, isComposing);
  };
  const take = (): void => {
    const { text, from, to } = place();
    if (!text || (from === to && from === 0)) return;
    sync();
    undo.push({ text, at: from });
    redo = [];
    const start = from === to ? from - 1 : from;
    tell(text.slice(0, start) + text.slice(to), start, 'deleteContentBackward', null);
  };
  /** A key of the keyboard's, and what the browser does with it when nobody has taken it. */
  const key = (name: string, more: Keys = {}): KeyboardEvent => {
    const { keyCode, isComposing, ...rest } = more;
    const event = new dom.KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, key: name, ...rest });
    if (keyCode !== undefined) Object.defineProperty(event, 'keyCode', { value: keyCode });
    if (isComposing !== undefined) Object.defineProperty(event, 'isComposing', { value: isComposing });
    const at = dom.document.activeElement ?? field();
    act(() => void at.dispatchEvent(event));
    if (event.defaultPrevented || at !== field()) return event;
    const chord = rest.metaKey || rest.ctrlKey;
    if (name === 'Enter' && !chord && !isComposing && keyCode !== 229) put('\n', 'insertLineBreak', null);
    else if (name === 'Backspace' && !chord) take();
    else if (name.toLowerCase() === 'z' && chord) (rest.shiftKey ? again : back)();
    else if (name.length === 1 && !chord && !isComposing) put(name, 'insertText');
    return event;
  };
  const back = (): void => {
    sync();
    const was = undo.pop();
    if (!was) return;
    const { text, from } = place();
    redo.push({ text, at: from });
    tell(was.text, was.at, 'historyUndo', null);
  };
  const again = (): void => {
    sync();
    const next = redo.pop();
    if (!next) return;
    const { text, from } = place();
    undo.push({ text, at: from });
    tell(next.text, next.at, 'historyRedo', null);
  };
  return {
    key,
    /** Letter by letter. */
    type(words: string): void {
      for (const letter of words) key(letter === '\n' ? 'Enter' : letter, letter === '\n' ? { shiftKey: true } : {});
    },
    /** (`data` null: a browser may say that something was pasted, and not what.) */
    paste: (words: string, data: string | null = words) => put(words, 'insertFromPaste', data),
    /** Words let go in it, `at` a place: a browser leaves them selected there. (`data` as in `paste`.) */
    drop(words: string, at: number, data: string | null = words): void {
      sync();
      const { text } = place();
      undo.push({ text, at });
      redo = [];
      tell(text.slice(0, at) + words + text.slice(at), at + words.length, 'insertFromDrop', data, false, at);
    },
    /** What an extension of the browser's makes of the text: not a word of what it did, and the caret at the end. */
    rewrite: (text: string): void => tell(text, text.length, '', null),
    /** The whole text chosen and cut. */
    clear(): void {
      const { text, from } = place();
      if (!text) return;
      sync();
      undo.push({ text, at: from });
      redo = [];
      tell('', 0, 'deleteByCut', null);
    },
    /** A word the browser corrects by itself: `text` is what there is then. */
    correct: (text: string): void => tell(text, text.length, 'insertReplacementText', null),
    /** The word of an input method, as it stands so far; it takes the place of the one before it. */
    compose(words: readonly string[]): void {
      sync();
      word = words.at(-1) ?? '';
      const { text, from, to } = place();
      act(() => void field().dispatchEvent(new dom.Event('compositionstart', { bubbles: true })));
      undo.push({ text, at: from });
      for (const word of words) tell(text.slice(0, from) + word + text.slice(to), from + word.length, 'insertCompositionText', word, true);
    },
    /** Its word is finished. (Some take the word before it into theirs, and say so.) */
    finish: (said = word) =>
      act(() => {
        const event = new dom.Event('compositionend', { bubbles: true });
        Object.defineProperty(event, 'data', { value: said });
        field().dispatchEvent(event);
      }),
    /** How many steps the browser could undo now. */
    steps: (): number => {
      sync();
      return undo.length;
    },
  };
}

/** What `run` leaves unhandled, as the page would hear it: the test's runner does not. */
export async function unheard(run: () => void): Promise<unknown[]> {
  const heard: unknown[] = [];
  const kept = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', (why) => void heard.push(why));
  try {
    await act(async () => {
      run();
      for (let i = 0; i < 3; i += 1) await new Promise((done) => setImmediate(done));
    });
  } finally {
    process.removeAllListeners('unhandledRejection');
    for (const listener of kept) process.on('unhandledRejection', listener);
  }
  return heard;
}

type Press = { x?: number; y?: number; pointerType?: string };

/** One part of a press with a pointer. A press down takes no keyboard here: whether it would is its mousedown's answer. */
export function pointerOn(el: Element, part: 'down' | 'up' | 'click' | 'leave', { x = 40, y = 40, pointerType = 'mouse' }: Press = {}): boolean {
  const place = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0 };
  const events =
    part === 'down'
      ? [new dom.PointerEvent('pointerdown', { ...place, pointerId: 1, pointerType, buttons: 1 }), new dom.MouseEvent('mousedown', { ...place, buttons: 1, detail: 1 })]
      : part === 'up'
        ? [new dom.PointerEvent('pointerup', { ...place, pointerId: 1, pointerType }), new dom.MouseEvent('mouseup', { ...place, detail: 1 })]
        : part === 'click'
          ? [new dom.MouseEvent('click', { ...place, detail: 1 })]
          : [new dom.PointerEvent('pointerout', { ...place, pointerId: 1, pointerType, relatedTarget: dom.document.body })];
  let taken = false;
  act(() => {
    for (const event of events) {
      el.dispatchEvent(event);
      if (event.type === 'mousedown') taken = event.defaultPrevented;
    }
  });
  return taken;
}

/** A whole press. True when it left the keyboard where it was. */
export function pressOn(el: Element, more: Press = {}): boolean {
  const kept = pointerOn(el, 'down', more);
  pointerOn(el, 'up', more);
  pointerOn(el, 'click', more);
  return kept;
}

const listening = new Set<() => void>();
/** For afterEach: nothing of a test is left, its drafts neither. */
export function tidy(): void {
  // (An application may have to empty its value yet for a message whose field has closed. It does so now: the next test's
  // owes nothing.)
  cleanup();
  const c = chat({ value: 'x' });
  while (c.value()) c.give('');
  cleanup();
  for (const stop of listening) stop();
  listening.clear();
  dom.sessionStorage.clear();
  const region = dom.document.querySelector('[data-pop-ui-announcer]');
  if (region) region.textContent = '';
}

/** A chat's field in a page, and all that the page heard of it. (`strict`: the page is under React's strict mode, which runs
 *  the effects of a part twice only where all that is drawn with it is. `empties`: the application has one text for all its
 *  chats, and empties it in an effect as another is opened. `loads`: it keeps the text of each chat itself, and gives what
 *  it had as that was opened so many ms later; 0: in an effect. `makes`: what it makes of a text it is told.) */
export function chat(
  props: Given = {},
  way: Way | number = 'at once',
  more: {
    housing?: ComposerHousing;
    round?: (node: ReactNode) => ReactNode;
    beside?: ReactNode;
    os?: 'mac' | 'windows';
    strict?: boolean;
    empties?: boolean;
    loads?: number;
    makes?: (told: string) => string;
  } = {},
) {
  dom.document.documentElement.setAttribute('data-os', more.os ?? 'mac');
  const heard = { sent: [] as ComposerSend[], changes: [] as string[], stops: 0, keys: [] as string[] };
  const late: (() => void)[] = [];
  let last: (() => void) | undefined;
  let set: (next: Given) => void = () => {};
  let house: (next: ComposerHousing | undefined) => void = () => {};
  let give: (next: string) => void = () => {};
  let value = '';
  /** What an application that `loads` keeps, by the name of the chat; "" is the new one's. */
  const keeps: Record<string, string> = {};
  let opened = props.draftKey ?? '';
  function Page(): ReactNode {
    const [text, setText] = useState(props.value ?? '');
    const [own, setOwn] = useState<Given>(props);
    const [housing, setHousing] = useState(more.housing);
    value = text;
    const kept = keeps[own.draftKey ?? ''] ?? '';
    useEffect(() => {
      const chat = own.draftKey ?? '';
      if (opened === chat) return;
      opened = chat;
      const load = (): void => {
        if (opened === chat) setText(kept);
      };
      if (more.empties) setText('');
      if (more.loads === 0) load();
      else if (more.loads) setTimeout(load, more.loads);
    }, [own.draftKey]);
    set = (next) =>
      act(() => {
        if (next.value !== undefined) setText(next.value);
        setOwn((was) => ({ ...was, ...next }));
      });
    house = (next) => act(() => setHousing(next));
    const answer = (next: string): void => {
      keeps[own.draftKey ?? ''] = next;
      if (way === 'at once') setText(next);
      else if (way === 'late') late.push(() => setText(next));
      else if (typeof way === 'number') {
        // (The clock moves inside `act`.)
        if (!last)
          setTimeout(() => {
            last?.();
            last = undefined;
          }, way);
        last = () => setText(next);
      }
    };
    give = answer;
    const all = {
      onStop: () => void (heard.stops += 1),
      ...own,
      onChange: (next: string) => {
        heard.changes.push(next);
        answer(more.makes?.(next) ?? next);
        own.onChange?.(next);
      },
      onSend: (message: ComposerSend) => {
        heard.sent.push(message);
        const said = (own.onSend as ((m: ComposerSend) => unknown) | undefined)?.(message);
        // Taken at once: an application empties its text then, and one that answers later does so itself.
        if (said === undefined) answer('');
        return said;
      },
      value: way === 'own' ? undefined : text,
    } as ComposerProps;
    const composer = h(ComposerHousingContext, { value: housing ?? null }, h(Composer, all));
    return h('div', null, more.beside, more.round ? more.round(composer) : composer);
  }
  const listen = (event: KeyboardEvent): void => {
    if (!event.defaultPrevented) heard.keys.push(`${event.ctrlKey ? '⌃' : ''}${event.altKey ? '⌥' : ''}${event.shiftKey ? '⇧' : ''}${event.metaKey ? '⌘' : ''}${event.key}`);
  };
  dom.addEventListener('keydown', listen);
  listening.add(() => dom.removeEventListener('keydown', listen));
  const t = mountTree(more.strict ? h(StrictMode, null, h(Page)) : h(Page));
  const field = (): HTMLTextAreaElement => t.q<HTMLTextAreaElement>('.pu-composer__input');
  return {
    ...t,
    ...handIn(field),
    heard,
    field,
    button: (): HTMLButtonElement => t.q<HTMLButtonElement>('.pu-composer__send'),
    /** What the message says it is now. */
    is: (): string => t.q('.pu-composer__send').getAttribute('aria-label')!,
    text: (): string => field().value,
    /** What the application holds. */
    value: (): string => value,
    focus: (): void => act(() => field().focus()),
    set: (next: Given) => set(next),
    /** The application gives a value of its own accord, as it gives any: at once, late or never. */
    give: (next: string): void => act(() => give(next)),
    keeps,
    /** An application that keeps the text of each chat empties one of them: the one that is shown, or another. */
    empty(name: string | undefined): void {
      keeps[name ?? ''] = '';
      if (opened === (name ?? '')) act(() => give(''));
    },
    house: (next: ComposerHousing | undefined) => house(next),
    /** What the application still owed is given now: all of it, one after the other, or the first `few`. */
    tick(few = late.length): void {
      for (const fn of late.splice(0, few)) act(fn);
    },
    said: (): string => dom.document.querySelector('[data-pop-ui-announcer]')?.textContent ?? '',
  };
}
