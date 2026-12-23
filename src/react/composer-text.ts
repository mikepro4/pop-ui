'use client';
// The message being written: its text, which nothing loses, and its sending, which happens once.
//
// Not a value with commits: the application is told of the text as often as it changes, and what the field shows is drawn
// from here at once. An application that gives its `value` back late, or not at all, moves no caret and takes no letter
// away; a value it was not told is its own, and takes the field. For this the field keeps what it has told, in order,
// until it comes back: an older text is an echo, however much has been typed since.
//
// ONCE. What has been sent is the field's no longer, though it may stand there for a while: an application may empty its
// value late, or only once its server has answered. As it stands it is not sent again, and it leaves as the hand writes:
// what the hand puts in is the next message. An application empties its value once for each message, at once or once it is
// answered: that empty value takes the message out of the field, and never what was typed after it, nor the text of another
// chat opened meanwhile. When nothing has come of a message for a time, what stands there is a text like any other.
//
// NOT TAKEN. A message that the application did not take (ask-once.ts) is in the field again, before anything typed since,
// and after one sent before it that is back as well: in the field that shows its chat by then, this one or another, and
// where none does, in the draft of its name.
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

/** Two texts in one field, the later under the earlier; neither twice. ("yes" is not in "yesterday".) */
const joined = (first: string, then: string): string =>
  !first || then === first || (then.startsWith(first) && /\s/.test(then[first.length]!)) ? then : then ? `${first}\n${then}` : first;

/** The draft, where it has all of what the application gives: more has been typed since, or a message that was not taken
 *  has come back before it while the application knew nothing of it. Else what is given. */
const whole = (kept: string, given: string): string => (kept.startsWith(given) || kept.endsWith(`\n${given}`) ? kept : given);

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
  /** What of that is the next message: all of it, but where a message that was sent stands there yet. */
  next: string;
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
    onCompositionEnd(event: { data: string }): void;
  };
  /** The keyboard has left the field. */
  left(): void;
};

/** A message that was sent, while something may still come of it. */
type Sent = {
  words: string;
  /** Those of the messages before it that were on their way as it was sent. */
  before: readonly string[];
  ids: ReadonlySet<string>;
  /** The name of its draft; one that has come since is its own as well. */
  name: string | undefined;
  /** Its words are in the field yet. */
  stands: boolean;
  /** On its way, or taken a moment ago: what stands of it is not to be sent again, and no part of what is typed. */
  shut: boolean;
  /** It was not taken: an empty value can only be the one it was sent with, which comes before all that was told since. */
  failed: boolean;
  /** Since it was sent the application's value has been nothing but what it was told: it is still to be emptied for it. */
  waits: boolean;
  /** Until when an empty value is the application's answer to it, whatever its value has been. */
  until: number;
  timer: ReturnType<typeof setTimeout> | undefined;
};

/** A text with the words of a message that was not taken in it again. */
function withBack({ words, before }: Sent, text: string): string {
  let at = 0;
  for (const one of before) if (one && `${text}\n`.startsWith(`${one}\n`, at)) at += one.length + 1;
  return at ? `${text.slice(0, at)}${at > text.length ? '\n' : ''}${joined(words, text.slice(at))}` : joined(words, text);
}

/** What has been put into `stood` where that is `all` now, if it ends at place `at`. */
function putAt(stood: string, all: string, at: number): string | undefined {
  const from = at - (all.length - stood.length);
  const words = all.slice(Math.max(0, from), Math.max(0, at));
  return from >= 0 && stood.slice(0, from) + words + stood.slice(from) === all ? words : undefined;
}

/** What the hand has put into the field where a message stands, by the text there is now and the caret in it: nothing where
 *  it only took letters of the message away, had them corrected, or put a line under it. (`at`: where the selection ends. What
 *  is let go in a field is left selected.) */
function putIn(stood: string, all: string, { data, inputType = '' }: { data?: string | null | undefined; inputType?: string } = {}, at = all.length): string {
  const put = inputType.startsWith('insert');
  if (put ? /Replacement|Line|Paragraph/.test(inputType) : inputType.startsWith('delete') || stood.startsWith(all) || stood.endsWith(all)) return '';
  // (A browser that says what was put in is believed first: it may have taken the place of the message, and begin as that does.)
  const words = (put && data) || (putAt(stood, all, at) ?? (data || (putAt(stood, all, all.length - stood.length) ?? all)));
  return words.trim() && words;
}

/** What lasts longer than a field shows a chat, by the name of its draft: the field that shows it now, and its messages on the
 *  way. A chat may be left and opened again, by this field or by one made anew, before the application has answered. */
type Shown = { open(mine: Sent): void; restore(mine: Sent, view: Window | null | undefined): void };
const shown = new Map<string, Shown>();
/** (A chat with no name yet is its field's.) */
const going = new Map<string | Shown, readonly Sent[]>();
/** Those that something may still come of. */
const live = (all: readonly Sent[]): readonly Sent[] => {
  const at = performance.now();
  return all.filter((one) => one.until > at);
};
/** (The last one last.) */
const underWay = (chat: string | Shown): readonly Sent[] => live(going.get(chat) ?? []);
const keep = (chat: string | Shown, all: readonly Sent[]): void => void (all.length ? going.set(chat, all) : going.delete(chat));
/** Those whose field closed before the application had emptied its value for them. An application with one text for all its
 *  chats empties that, whatever field shows it by then. */
let left: readonly Sent[] = [];

/** What the application has yet to give back: a text it was told, until when; or, for a message, that it is empty. */
type Owed = { text: string; until: number; of?: Sent };
const lasts = ({ until, of }: Owed, at: number): boolean => until > at || (of !== undefined && (of.waits || of.until > at));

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
    if (now.current !== (owed.current.findLast((t) => !t.of)?.text ?? plain(value ?? ''))) tell(now.current);
  };
  /** What a text has beside the message that stands in the field. (What parted the two goes with that.) */
  const beside = (all: string): string => (sent.current?.stands ? putIn(sent.current.words, all).trimStart() : all);
  /** What of a text is the next message. */
  const nextOf = (all: string): string => (sent.current?.shut ? beside(all) : all);
  /** Kept for a reload. (What has been sent is no draft any more, though it may stand in the field.) */
  const note = (all: string): void => draft.note(latest.current.draftKey, nextOf(all));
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
  /** The message that was sent last stands in the field no longer. */
  const gone = (): void => {
    if (sent.current) sent.current.stands = false;
  };
  const put = (next: string, at = next.length): void => {
    gone();
    set(next, [at, at]);
    tell(next);
  };
  /** The next message has begun: the one that stood in the field has left it to that. */
  const begin = (next: string): void => {
    gone();
    set(next, [next.length, next.length]);
    // (It may be the same words again, and can be sent now.)
    redraw((n) => n + 1);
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
    gone();
    if (next !== now.current) set(next, among(next));
  };
  /** The message leaves the field; what was typed after it, while it was still there, stays. */
  const leave = (): void =>
    betweenWords(() => {
      const rest = beside(now.current);
      gone();
      if (rest !== now.current) set(rest, among(rest));
      // (An application that draws only what came last has emptied its value over that.)
      if (rest) tell(rest);
      else agree();
    });

  /** The other field that shows a message's chat by now, where one does. */
  const elsewhere = ({ name: of }: Sent): Shown | undefined => {
    const other = of === undefined ? undefined : shown.get(of);
    return other === me.current ? undefined : other;
  };
  /** What stands of a message is a text like any other again: it can be sent, and is a draft. (Never in the middle of a word:
   *  one that was begun beside it is the next message's.) */
  const open = (mine: Sent): void => {
    const other = elsewhere(mine);
    if (other) {
      other.open(mine);
      return;
    }
    clearTimeout(mine.timer);
    betweenWords(() => {
      mine.shut = false;
      const chat = mine.name ?? me.current;
      keep(chat, underWay(chat));
      note(now.current);
      redraw((n) => n + 1);
    });
  };
  /** The same, once its time is over, where that is known. */
  const openLater = (mine: Sent | null): void => {
    clearTimeout(mine?.timer);
    if (mine && mine.until < Number.POSITIVE_INFINITY) mine.timer = setTimeout(open, Math.max(0, mine.until - performance.now()), mine);
  };
  /** A message that was not taken: its text is in the field again, over what was typed since; where that shows another chat
   *  by now, in the field that shows its own, else in its draft. */
  const restore = (mine: Sent, view: Window | null | undefined): void =>
    betweenWords(() => {
      const { name: of } = mine;
      if (field.current && of === latest.current.draftKey) {
        // (Where it stands yet, it stays. A later message that does leaves now.)
        const stays = mine.stands && now.current.startsWith(mine.words);
        const next = stays ? now.current : withBack(mine, beside(now.current));
        gone();
        if (next !== now.current) set(next, among(next));
        agree();
      } else if (of !== undefined) {
        const other = elsewhere(mine);
        if (other) other.restore(mine, view);
        else writeDraft(view, of, withBack(mine, readDraft(view, of)));
      }
    });
  const me = useRef<Shown>({ open, restore });
  useBrowserLayoutEffect(() => {
    if (name === undefined) return;
    shown.set(name, me.current);
    return () => {
      if (shown.get(name) === me.current) shown.delete(name);
    };
  }, [name]);
  /** A chat comes into the field, with the application's value and with its draft: what is its text? Its messages on the way
   *  come with it. */
  const comes = (value: string, kept: string): string => {
    const all = underWay(name ?? me.current);
    const mine = all.at(-1) ?? null;
    // (The words of a message are older than a draft, which is what was typed after it.)
    const stands = mine !== null && value !== '' && value === mine.words;
    if (mine) mine.stands = stands && !kept;
    openLater(mine);
    // (The value that is emptied for one may still be to come, to a field that did not send it. It may have been, too.)
    for (const one of all) {
      if (owed.current.some((t) => t.of === one)) continue;
      one.waits = false;
      owe({ text: '', until: 0, of: one });
    }
    if (mine !== sent.current) {
      sent.current = mine;
      // (What there is to send was worked out without it.)
      redraw((n) => n + 1);
    }
    return stands && kept ? kept : whole(kept, value);
  };

  // What is given, and the name of the draft, as they were at the last drawing.
  const seen = useRef<{ given: string | undefined; name: string | undefined } | null>(null);
  useBrowserLayoutEffect(() => {
    const was = seen.current;
    seen.current = { given, name };
    const other = was?.name !== undefined && name !== undefined && was.name !== name;
    // What a new value is: an echo, the answer to a message, or the application's own. (That of another chat is no answer.)
    let own = false;
    let answers = false;
    if (was && given !== undefined && given !== was.given) {
      // (A value of its own that waited for a word has been written over there.)
      late.current = null;
      const at = performance.now();
      const all = owed.current.filter((t) => lasts(t, at));
      const back = all.findIndex((t) => t.text === given && !(other && t.of));
      const echo = all[back];
      owed.current = all.filter((t, i) => i > back || (i < back && t.of && !t.of.failed));
      // (Which of the empty values has come cannot be told, where several are to: for a message, or as the person has emptied
      // the field. What may be longest in coming is what is still to come.)
      let mine = echo?.of;
      for (const t of owed.current) if (mine && !t.text && !(t.of && t.of.until >= mine.until)) [t.of, mine] = [mine, t.of];
      // (Or it is for one whose field has closed.)
      if (!echo && !given && !other) [mine] = live(left).toSorted((a, b) => a.until - b.until);
      left = left.filter((one) => one !== mine);
      answers = Boolean(echo?.of ?? mine);
      own = !echo && !answers && given !== now.current;
    }
    // The application speaks for itself, or shows another chat: its value says nothing of a message any more.
    if (own || other) for (const { of } of owed.current) if (of) of.waits = false;
    const last = sent.current;
    if (other) {
      // Another name is another text: what was typed under the one before stays there.
      late.current = null;
      const next = comes(own ? given! : '', readDraft(field.current?.ownerDocument.defaultView, name));
      set(next, [next.length, next.length]);
      // (One that holds no value has heard nothing of this chat's.)
      if (given === undefined) tell(next);
      else if (!own || next !== given) agree();
      return;
    }
    // The same text, with the name it had, with one that has just come (a chat may get its own with its first message,
    // which is gone from the field by then), or with none any more.
    const named = was !== null && was.name !== name && name !== undefined;
    if (own) adopt(given!);
    else if (answers || (named && last?.shut && last.stands)) leave();
    if (named) {
      const before = underWay(me.current);
      for (const one of before) one.name = name;
      keep(me.current, []);
      keep(name, [...underWay(name), ...before]);
    }
    if (was && (!named || (own && given))) return;
    // Its draft. A person may have typed before the name came (while the page was still coming to life, too, where only the
    // field knows it): that stays, under the draft.
    const kept = name === undefined ? '' : readDraft(field.current?.ownerDocument.defaultView, name);
    const typed = was ? now.current : (field.current?.value ?? now.current);
    const mine = was ? typed !== '' : typed !== now.current;
    const known = was ? whole(kept, typed) : comes(typed, kept);
    const next = mine ? (kept.startsWith(typed) ? kept : joined(kept, typed)) : given === undefined ? kept || typed : known;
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

  useEffect(() => {
    openLater(sent.current);
    return () => {
      // (The next field that shows its chat counts on.)
      clearTimeout(sent.current?.timer);
      left = live([...new Set([...left, ...owed.current.flatMap(({ of }) => of ?? [])])]);
      keep(me.current, []);
      // (Gone in the middle of a word: what waited for it, or comes yet, is a draft's.)
      composing.current = false;
      waits.current.splice(0).forEach((run) => run());
    };
  }, []);
  // Held: what was sent last was not taken, or is no longer the matter.
  const held = Boolean(options.held);
  useBrowserLayoutEffect(() => {
    if (held && sent.current?.shut) open(sent.current);
  }, [held]);
  // An application whose value is empty as it takes the message (it was never told apart, or its answer to the typing is
  // still on its way) says nothing new by it: the text goes.
  useBrowserLayoutEffect(() => {
    if (given === '' && sent.current?.stands) leave();
  }, [round]);

  // The next message has begun with something that was put on: the words of the last are not to be seen beside it.
  const things = options.attachments ?? [];
  useBrowserLayoutEffect(() => {
    const last = sent.current;
    if (last?.shut && last.stands && things.some((a) => !last.ids.has(a.id))) leave();
  }, [things.map((a) => a.id).join('\n')]);

  const isNew = (words: string, attachments: readonly Attachment[]): boolean => {
    const last = sent.current;
    const some = words.trim() !== '';
    if (!last?.shut) return some || attachments.length > 0;
    return (some && !(last.stands && words === last.words)) || attachments.some((a) => !last.ids.has(a.id));
  };

  const send = (): void => {
    const { onSend, attachments = [], draftKey, value } = latest.current;
    const words = now.current;
    if (!isNew(words, attachments)) return;
    const view = field.current?.ownerDocument.defaultView;
    const chat = draftKey ?? me.current;
    const all = underWay(chat);
    const mine: Sent = {
      words,
      before: all.filter((one) => !one.failed).map((one) => one.words),
      ids: new Set(attachments.map((a) => a.id)),
      name: draftKey,
      stands: true,
      shut: true,
      failed: false,
      waits: words !== '',
      until: Number.POSITIVE_INFINITY,
      timer: undefined,
    };
    const before = sent.current;
    if (before) {
      clearTimeout(before.timer);
      before.waits = false;
    }
    sent.current = mine;
    keep(chat, [...all, mine]);
    owe({ text: '', until: 0, of: mine });
    const back = (): void => {
      // (An application that emptied its value as it sent the message may give that after this.)
      Object.assign(mine, { failed: true, waits: false, until: performance.now() + LATE_MS });
      open(mine);
      restore(mine, view);
    };
    let answer: unknown;
    try {
      answer = (onSend as (message: ComposerSend) => unknown)({ text: words, attachments });
    } catch (error) {
      back();
      throw error;
    }
    if (answer === false) {
      back();
      return;
    }
    // Gone from the draft at once, however late the field is emptied.
    note(now.current);
    if (value === undefined) put('');
    redraw((n) => n + 1);
    heed(answer, back, (ms) => {
      // (Taken: an application that is late may still show it for as long as its value may be.)
      mine.until = performance.now() + Math.max(ms, LATE_MS);
      // (One that others were sent after stands nowhere any more.)
      if (sent.current === mine) openLater(mine);
    });
  };

  const typed = (all: string, how: InputEvent, at: number): void => {
    const own = undo.current;
    own.asked = false;
    if (how.inputType === 'historyUndo') {
      own.undone = true;
      own.typed = own.past || all !== own.base;
    } else {
      own.typed = true;
      if (how.inputType !== 'historyRedo') {
        own.undone = false;
        own.past ||= all === own.base;
      }
    }
    // The message that stood there leaves as the next one begins. (At a word of an input method's, once that is finished: the
    // method would lose its place.)
    const last = sent.current;
    const leaves = last?.shut && last.stands && !composing.current;
    const next = leaves ? putIn(last.words, all, how, at) : all;
    if (leaves || !all) gone();
    if (next === all) hold(all);
    else begin(next);
    tell(nextOf(next));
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

  const wordEnds = (data?: string): void => {
    composing.current = false;
    // The word is the next message's: the one it was written beside leaves.
    const last = sent.current;
    if (last?.shut && last.stands && now.current !== last.words) {
      begin(putIn(last.words, now.current, { data }, field.current?.selectionEnd).trimStart());
      agree();
    }
    // (A value of the application's own first: it takes the place of the text, and a message that failed goes over that.)
    const next = late.current;
    late.current = null;
    if (next !== null) adopt(next);
    waits.current.splice(0).forEach((run) => run());
  };

  return {
    text,
    next: nextOf(text),
    now: () => now.current,
    ready: isNew(text, things),
    send,
    put,
    add(words, between) {
      const el = field.current;
      if (!el || !words) return;
      const before = nextOf(now.current);
      const more = `${!before || before.endsWith('\n') || (between === ' ' && /\s$/.test(before)) ? '' : between}${words}`;
      el.focus({ preventScroll: true });
      el.setSelectionRange(now.current.length, now.current.length);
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
        typed(event.currentTarget.value, how, event.currentTarget.selectionEnd);
        // (A browser does not say that a word has ended when a script has emptied the field under it.)
        if (composing.current && how.isComposing === false) wordEnds();
      },
      onCompositionStart() {
        composing.current = true;
      },
      onCompositionEnd: ({ data }) => wordEnds(data),
    },
    left() {
      wordEnds();
      draft.flush();
    },
  };
}
