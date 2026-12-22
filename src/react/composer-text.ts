'use client';
// The message being written: its text, which nothing loses, and its sending, which happens once.
//
// Not a value with commits: the application is told of the text as often as it changes, and what the field shows is drawn
// from here at once. An application that gives its `value` back late, or not at all, moves no caret and takes no letter
// away; a value it was not told is its own, and takes the field. For this the field keeps what it has told, in order,
// until it comes back: an older text is an echo, however much has been typed since.
//
// ONCE. What has been sent is not sent again while it is still in the field (an application may empty it late, or only
// once its server has answered), until something new is typed or goes with it, sending is held, or the application says
// that it did not take the message (ask-once.ts). A message that was not taken is in the field again, before anything
// typed since. An application empties its value once for each message, at once or once it is answered: that empty value
// takes the message out of the field, and never what was typed after it, nor the text of another chat opened meanwhile.
//
// ⌘ Z. A browser does not say whether a field has typing left to undo, so it is worked out. The key is the field's own from
// the first change by the person's hand (typing, a paste, a cut) since something else last set the text (a message sent,
// a draft, a line of a list, the application), until the browser's undo has brought that text back. Where the hand itself
// came back to that text on the way, the browser remembers more than that: then the key stays the field's until it has
// brought nothing back once. From then on it is the application's.
import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import { heed } from './ask-once.ts';
import { readDraft, useDraft, writeDraft } from './composer-draft.ts';
import { registerField } from './fields.ts';
import { useBrowserLayoutEffect } from './parts.ts';
import type { Attachment } from './talk-model.ts';

/** What is sent. */
export type ComposerSend = { text: string; attachments: readonly Attachment[] };

/** A text as a field holds it: its lines parted in one way. */
const plain = (text: string): string => text.replace(/\r\n?/g, '\n');

/** How late an application's value may be (ms): so long can a text it was told come back as an echo, and a message it has
 *  answered empty its value. What comes after that is its own word. */
const LATE_MS = 5000;

/** Two texts in one field, the later under the earlier; neither twice. */
const joined = (first: string, then: string): string => (!first || then.startsWith(first) ? then : then ? `${first}\n${then}` : first);

export type TextOptions = {
  value?: string | undefined;
  defaultValue?: string | undefined;
  onChange?: ((text: string) => void) | undefined;
  onSend(message: ComposerSend): void;
  attachments?: readonly Attachment[] | undefined;
  held?: string | undefined;
  draftKey?: string | undefined;
};

export type MessageText = {
  /** What the field shows. */
  text: string;
  /** What it holds at this moment, between two drawings. */
  now(): string;
  /** There is something to send that has not been sent. (Whether sending is held is another matter.) */
  ready: boolean;
  /** Sends it, if it is. (Not to be asked while sending is held.) */
  send(): void;
  /** Puts a text in, by something else than the hand; the caret goes to its end, or after `caret` letters. */
  put(text: string, caret?: number): void;
  /** Puts words after what is typed, as if they were typed there, `between` parting the two. The field takes the keyboard. */
  add(words: string, between: string): void;
  /** `add` is at work: what the field hears now is not the hand's. */
  isAdding(): boolean;
  /** Whether ⌘ Z (`redo`: ⇧ ⌘ Z) is the field's own. Asked once a press. */
  undoes(redo: boolean): boolean;
  isComposing(): boolean;
  /** The field's own handlers. */
  bind: {
    value: string;
    onChange(event: ChangeEvent<HTMLTextAreaElement>): void;
    onCompositionStart(): void;
    onCompositionEnd(): void;
  };
  /** The keyboard has left the field. */
  left(): void;
};

/** A message that was sent, while the application may still show it. */
type Sent = {
  /** What is still to leave the field; empty once it has, or when it is not to. */
  text: string;
  ids: ReadonlySet<string>;
  /** The name of its draft; one that has come since is its own as well. */
  name: string | undefined;
  /** Not to be sent again as it stands. */
  shut: boolean;
  /** The hand has changed the text since. */
  touched: boolean;
  /** Until when an empty value is the application's answer to it. */
  until: number;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/** What the application has yet to give back: a text it was told, until when; or, for a message, that it is empty. */
type Owed = { text: string; until: number; of?: Sent };
const lasts = (one: Owed, at: number): boolean => (one.of ?? one).until > at;

export function useMessageText(options: TextOptions, field: RefObject<HTMLTextAreaElement | null>): MessageText {
  const given = options.value === undefined ? undefined : plain(options.value);
  const name = options.draftKey;
  const [text, draw] = useState(() => given ?? plain(options.defaultValue ?? ''));
  const [round, redraw] = useState(0);
  const now = useRef(text);
  const latest = useRef(options);
  latest.current = options;
  /** The oldest first: an application answers what it is told in that order, and a message whenever it likes. */
  const owed = useRef<Owed[]>([]);
  const sent = useRef<Sent | null>(null);
  const undo = useRef({ base: text, typed: false, past: false, asked: false, undone: false });
  const composing = useRef(false);
  const adding = useRef(false);
  /** What came while an input method was at a word, and waits until the word is finished: a value of the application's
   *  own, and what has become of a message. */
  const late = useRef<string | null>(null);
  const waits = useRef<(() => void)[]>([]);
  const betweenWords = (run: () => void): void => {
    if (composing.current) waits.current.push(run);
    else run();
  };
  /** Where the selection goes once the text is drawn. */
  const caret = useRef<readonly [number, number] | null>(null);
  const draft = useDraft(field, name !== undefined);

  const owe = (one: Owed): void => {
    const at = performance.now();
    owed.current = [...owed.current.filter((t) => lasts(t, at)), one];
  };
  const tell = (next: string): void => {
    owe({ text: next, until: performance.now() + LATE_MS });
    latest.current.onChange?.(next);
  };
  /** An application ends with what it was told last, or with the value it has: told again where that is not the text. */
  const agree = (): void => {
    const { value } = latest.current;
    if (value === undefined || now.current !== (owed.current.findLast((t) => !t.of)?.text ?? plain(value))) tell(now.current);
  };
  /** What a text has beside the message that is still to leave the field, whose last letters may be gone already. */
  const beside = (all: string): string => {
    const gone = sent.current?.text;
    return !gone ? all : all.startsWith(gone) ? all.slice(gone.length).trimStart() : gone.startsWith(all) ? '' : all;
  };
  /** Kept for a reload. (What has been sent is no draft any more, though it may still be in the field.) */
  const note = (all: string): void => draft.note(latest.current.draftKey, sent.current?.shut ? beside(all) : all);
  const hold = (next: string): void => {
    now.current = next;
    draw(next);
    note(next);
  };
  /** The text set by something else than the hand: what the browser could undo ends here, when it is another. */
  const set = (next: string, at: readonly [number, number]): void => {
    if (next !== now.current) undo.current = { base: next, typed: false, past: false, asked: false, undone: false };
    caret.current = at;
    hold(next);
  };
  const put = (next: string, at = next.length): void => {
    set(next, [at, at]);
    tell(next);
  };
  /** Where the selection stands with `next` in place of the text: among the same words, else at the end. */
  const among = (next: string): readonly [number, number] => {
    const before = now.current;
    const moved = (at: number | null | undefined): number => {
      if (typeof at !== 'number' || at >= before.length) return next.length;
      if (next.length === before.length || next.startsWith(before.slice(0, at))) return at;
      return next.endsWith(before.slice(at)) ? next.length - before.length + at : next.length;
    };
    return [moved(field.current?.selectionStart), moved(field.current?.selectionEnd)];
  };

  /** A value of the application's own takes the place of the text. */
  const adopt = (next: string): void => {
    if (composing.current) {
      late.current = next;
      return;
    }
    owed.current = owed.current.filter((t) => t.of);
    if (sent.current) sent.current.text = '';
    if (next !== now.current) set(next, among(next));
  };
  /** The message leaves the field; what was typed after it, while it was still there, stays. */
  const leave = (): void =>
    betweenWords(() => {
      const rest = beside(now.current);
      if (sent.current) sent.current.text = '';
      if (rest !== now.current) set(rest, among(rest));
      agree();
    });

  // What is given, and the name of the draft, as they were at the last drawing.
  const seen = useRef<{ given: string | undefined; name: string | undefined } | null>(null);
  useBrowserLayoutEffect(() => {
    const was = seen.current;
    seen.current = { given, name };
    // What a new value is: an echo, the answer to a message, or the application's own.
    let own = false;
    let answers = false;
    if (was && given !== undefined && given !== was.given) {
      // (A value of its own that waited for a word has been written over there.)
      late.current = null;
      const at = performance.now();
      const all = owed.current.filter((t) => lasts(t, at));
      const back = all.findIndex((t) => t.text === given);
      const echo = all[back];
      owed.current = all.filter((t, i) => i > back || (i < back && t.of));
      if (echo?.of) {
        // (The person has emptied the field as well: which of the two has come cannot be told, and the other is to come.)
        const other = owed.current.find((t) => !t.of && !t.text);
        if (other) other.of = echo.of;
      }
      answers = echo ? Boolean(echo.of) : given === '' && Boolean(sent.current?.text);
      own = !echo && !answers && given !== now.current;
    }
    const last = sent.current;
    if (was?.name !== undefined && name !== undefined && was.name !== name) {
      // Another name is another text: what was typed under the one before stays there.
      late.current = null;
      if (last) {
        // (What there is to send was worked out with it.)
        sent.current = null;
        redraw((n) => n + 1);
      }
      if (own && given) {
        set(given, [given.length, given.length]);
        return;
      }
      const kept = readDraft(field.current?.ownerDocument.defaultView, name);
      set(kept, [kept.length, kept.length]);
      agree();
      return;
    }
    // The same text, with the name it had, with one that has just come (a chat may get its own with its first message,
    // which is gone from the field by then), or with none any more.
    const named = was !== null && was.name !== name && name !== undefined;
    if (own) adopt(given!);
    else if (answers || (named && last?.shut && last.text)) leave();
    if (last) last.name ??= name;
    if (was && (!named || (own && given))) return;
    // Its draft. A person may have typed before the name came (while the page was still coming to life, too, where only the
    // field knows it): that stays, under the draft.
    const kept = name === undefined ? '' : readDraft(field.current?.ownerDocument.defaultView, name);
    const typed = was ? now.current : (field.current?.value ?? now.current);
    const mine = was ? typed !== '' : typed !== now.current;
    const next = mine ? (kept.startsWith(typed) ? kept : joined(kept, typed)) : given === undefined ? kept || typed : kept.startsWith(typed) ? kept : typed;
    if (next === now.current) {
      if (named && mine) note(next);
      return;
    }
    if (next === typed) {
      undo.current.typed = true;
      hold(next);
    } else {
      const from = next.length - typed.length;
      const moved = (place: number | undefined): number => (mine && next.endsWith(typed) ? from + (place ?? typed.length) : next.length);
      set(next, [moved(field.current?.selectionStart), moved(field.current?.selectionEnd)]);
    }
    tell(next);
  }, [given, name]);

  /** Another message can be sent, or this one again. */
  const open = (mine: Sent): void => {
    clearTimeout(mine.timer);
    mine.shut = false;
    // (What is still in the field is a draft again.)
    note(now.current);
    redraw((n) => n + 1);
  };
  useEffect(
    () => () => {
      clearTimeout(sent.current?.timer);
      // (Gone in the middle of a word: what waited for it is a draft's.)
      waits.current.splice(0).forEach((run) => run());
    },
    [],
  );
  // Held: what was sent last was not taken, or is no longer the matter.
  const held = Boolean(options.held);
  useBrowserLayoutEffect(() => {
    if (held && sent.current?.shut) open(sent.current);
  }, [held]);
  // An application whose value is empty as it takes the message (it was never told apart, or its answer to the typing is
  // still on its way) says nothing new by it: the text goes. (Not the text of one it did not take.)
  useBrowserLayoutEffect(() => {
    if (given === '' && sent.current?.shut && sent.current.text) leave();
  }, [round]);

  const isNew = (words: string, attachments: readonly Attachment[]): boolean => {
    const last = sent.current;
    const some = words.trim() !== '';
    if (!last?.shut) return some || attachments.length > 0;
    return (some && (last.touched || words !== last.text)) || attachments.some((a) => !last.ids.has(a.id));
  };

  const send = (): void => {
    const { onSend, attachments = [], draftKey, value } = latest.current;
    const words = now.current;
    if (!isNew(words, attachments)) return;
    const view = field.current?.ownerDocument.defaultView;
    const mine: Sent = { text: words, ids: new Set(attachments.map((a) => a.id)), name: draftKey, shut: true, touched: false, until: Number.POSITIVE_INFINITY, timer: undefined };
    clearTimeout(sent.current?.timer);
    sent.current = mine;
    owe({ text: '', until: 0, of: mine });
    /** It was not taken, and is not to leave the field any more. */
    const reopen = (): void => {
      mine.text = '';
      open(mine);
    };
    const refused = (): void => {
      owed.current = owed.current.filter((t) => t.of !== mine);
      reopen();
    };
    /** It was not taken after all: its text is in the field again, or, where that shows another by now, in its draft. */
    const back = (): void => {
      // (An application that emptied its value as it sent the message may give that after this.)
      mine.until = performance.now() + LATE_MS;
      reopen();
      betweenWords(() => {
        if (!field.current || (mine.name !== undefined && mine.name !== latest.current.draftKey)) {
          if (mine.name !== undefined) writeDraft(view, mine.name, joined(words, readDraft(view, mine.name)));
          return;
        }
        // (A later message that is still to leave the field does so now.)
        const next = joined(words, beside(now.current));
        if (sent.current) sent.current.text = '';
        if (next !== now.current) put(next);
      });
    };
    let answer: unknown;
    try {
      answer = (onSend as (message: ComposerSend) => unknown)({ text: words, attachments });
    } catch (error) {
      refused();
      throw error;
    }
    if (answer === false) {
      refused();
      return;
    }
    // Gone from the draft at once, however late the field is emptied.
    note(now.current);
    if (value === undefined) {
      mine.text = '';
      put('');
    }
    redraw((n) => n + 1);
    heed(answer, back, (ms) => {
      mine.until = performance.now() + Math.max(ms, LATE_MS);
      mine.timer = setTimeout(open, ms, mine);
    });
  };

  const typed = (next: string, how: string | undefined): void => {
    const own = undo.current;
    own.asked = false;
    if (how === 'historyUndo') {
      own.undone = true;
      own.typed = own.past || next !== own.base;
    } else {
      own.typed = true;
      if (how !== 'historyRedo') {
        own.undone = false;
        own.past ||= next === own.base;
      }
    }
    if (sent.current) {
      sent.current.touched = true;
      // Taken out by hand, it has left.
      if (!next) sent.current.text = '';
    }
    hold(next);
    tell(next);
  };

  // Once the text is drawn: the caret where it belongs, the last line in view when it is at the end. (One put in as this
  // was being drawn is drawn next.)
  useBrowserLayoutEffect(() => {
    const at = caret.current;
    const el = field.current;
    if (!at || !el || text !== now.current) return;
    caret.current = null;
    // (A browser may give the keyboard to a field whose selection is set.)
    if (el.ownerDocument.activeElement === el) el.setSelectionRange(at[0], at[1]);
    if (at[1] === el.value.length) el.scrollTop = el.scrollHeight;
  });

  // To the application's history (use-history.ts), the field is one with nothing of its own while ⌘ Z is not its own.
  useBrowserLayoutEffect(() => {
    if (field.current) registerField(field.current, () => undo.current.typed);
  }, []);

  const wordEnds = (): void => {
    composing.current = false;
    waits.current.splice(0).forEach((run) => run());
    const next = late.current;
    late.current = null;
    if (next !== null) adopt(next);
  };

  return {
    text,
    now: () => now.current,
    ready: isNew(text, options.attachments ?? []),
    send,
    put,
    add(words, between) {
      const el = field.current;
      if (!el || !words) return;
      const before = now.current;
      const more = `${!before || before.endsWith('\n') || (between === ' ' && /\s$/.test(before)) ? '' : between}${words}`;
      el.focus({ preventScroll: true });
      el.setSelectionRange(before.length, before.length);
      // As if typed, so that the browser's own undo takes it out again; where it cannot, it is put in.
      adding.current = true;
      const taken = el.ownerDocument.execCommand?.('insertText', false, more);
      adding.current = false;
      if (!taken) put(before + more);
      el.scrollTop = el.scrollHeight;
    },
    isAdding: () => adding.current,
    undoes(redo) {
      const own = undo.current;
      if (redo) return own.undone;
      // The last one brought nothing back: there is nothing more.
      if (own.asked) Object.assign(own, { typed: false, past: false });
      own.asked = own.typed;
      return own.typed;
    },
    isComposing: () => composing.current,
    bind: {
      value: text,
      onChange(event) {
        const how = event.nativeEvent as InputEvent;
        typed(event.currentTarget.value, how.inputType);
        // (A browser does not say that a word has ended when a script has emptied the field under it.)
        if (composing.current && how.isComposing === false) wordEnds();
      },
      onCompositionStart() {
        composing.current = true;
      },
      onCompositionEnd: wordEnds,
    },
    left() {
      wordEnds();
      draft.flush();
    },
  };
}
