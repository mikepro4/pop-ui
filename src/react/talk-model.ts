// What is said in a chat, as data: the kinds of a turn, what a person can do with one, and the little that is worked
// out from the turns with no drawing. The consumer owns the turns; nothing here changes one.
import type { ReactNode } from 'react';
import type { Job } from './job-rows.ts';
import type { RestOption } from './rest-options.ts';
import type { WorkStep } from './steps.ts';

/** An answer arrives, and then it has one of three ends. */
export type TurnState = 'arriving' | 'done' | 'failed' | 'stopped';

/** What was sent along with the person's words, drawn as a chip: `thumb`, or else `icon`, and then its label. */
export type Attachment = { id: string; label: string; icon?: ReactNode; thumb?: ReactNode };

/** A single thing that is different since an answer: what it is called, and where it is. */
export type ChangeLine = { id: string; label: string; where?: string };

/**
 * Something the person could say next. `text` is what would be sent and `why` a reason to; `preview` says that the
 * consumer can show what it would do before it is sent.
 */
export type Suggestion = { id: string; text: string; why?: string; preview?: boolean };

/**
 * One turn of a talk. Its `id` is its own for as long as it lives: by it the talk tells what has come from what was here.
 * Given another `id` it is another turn: the person who has just sent it is taken down to it once more, and an answer is
 * heard twice. So a turn that a server names later keeps the `id` it came with.
 */
export type Turn =
  | { kind: 'said'; id: string; text: string; attachments?: readonly Attachment[] }
  | {
      kind: 'answer';
      id: string;
      by: string;
      state: TurnState;
      text: string;
      changes?: readonly ChangeLine[];
      undoable?: boolean;
      undone?: boolean;
      /** For an answer that did not finish: why, and what has become of its work. */
      reason?: string;
      took?: string;
      foot?: string;
      steps?: readonly WorkStep[];
      /** What could be said after it (`nextOf`). The package has none of its own to add. */
      next?: readonly Suggestion[];
    }
  | { kind: 'question'; id: string; by: string; text: string; replies: readonly string[]; answered?: string }
  | { kind: 'steps'; id: string; steps: readonly WorkStep[]; startedAt?: number; title?: string }
  | { kind: 'choices'; id: string; by: string; text: string; options: readonly RestOption[]; kept?: string | null; note?: string; next?: readonly Suggestion[] }
  | { kind: 'jobs'; id: string; by: string; text: string; jobs: readonly Job[]; next?: readonly Suggestion[] }
  | { kind: 'custom'; id: string; label: string; render(): ReactNode; next?: readonly Suggestion[] };

/** A turn of one kind. */
export type TurnOf<K extends Turn['kind']> = Extract<Turn, { kind: K }>;

/** What is called for a press in the talk, the id of the turn first. Only other turns, handed in, change what is seen. */
export type TalkHandlers = {
  onBackTo?(turn: string): void;
  onUndo?(turn: string): void;
  onRedo?(turn: string): void;
  onRetry?(turn: string): void;
  onGoOn?(turn: string): void;
  onReply?(turn: string, reply: string): void;
  onGoTo?(turn: string, change: ChangeLine): void;
  onStop?(turn: string): void;
  onPreview?(turn: string, option: RestOption | null): void;
  onKeep?(turn: string, option: RestOption): void;
  onUnkeep?(turn: string): void;
  onRefer?(turn: string, option: RestOption): void;
  onJobStop?(turn: string, job: string): void;
  onJobAction?(turn: string, job: string): void;
  /** Told once the text is on the clipboard, never when the browser refused it. */
  onCopy?(turn: string, text: string): void;
};

/** A key for each thing of a list, by its id. The same id twice is a mistake of the data's, and is two things all the same. */
export function keysOf(things: readonly { id: string }[]): string[] {
  const seen = new Map<string, number>();
  return things.map(({ id }) => {
    const before = seen.get(id) ?? 0;
    seen.set(id, before + 1);
    return before ? `${id}\u0000${before}` : id;
  });
}

/** Words that others follow in one breath, ended as a sentence is: they may have been cut short. */
export const sentence = (words: string): string => (!words || /[\p{STerm}…]['"’”»)\]]*$/u.test(words) ? words : `${words}.`);

const NOTHING: readonly Suggestion[] = [];

/**
 * What to offer under a talk: what came with its newest turn, and only that. Once the person has spoken, while an
 * answer is on its way, and after one that failed or was stopped, it is an empty list.
 */
export function nextOf(turns: readonly Turn[]): readonly Suggestion[] {
  const last = turns?.at(-1);
  switch (last?.kind) {
    case 'answer':
      return (last.state === 'done' && last.next) || NOTHING;
    case 'choices':
    case 'jobs':
    case 'custom':
      return last.next ?? NOTHING;
    default:
      return NOTHING;
  }
}
