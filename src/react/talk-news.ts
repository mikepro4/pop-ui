// What is new in a talk, told by how it stood when it was last drawn: whether anything came to its end, for whoever looks
// at it, and which turns have ended, for whoever listens to it. No drawing here, and nothing of the page.
//
// It has to remember. A turn that has left may come back (Back to here, taken back again) and is not news then; but its id
// may also be given to another turn that comes in its place, and that one is. So of a turn that has left, its id stays and
// a number worked out from its words: some sixty bytes, however long it was.
import type { Turn } from './talk-model.ts';

export type News = {
  /** `more`: words or turns have come. `said`: the person has just said something. `other`: it is another talk, or the
   *  first turns of this one have come. */
  came: 'nothing' | 'more' | 'said' | 'other';
  /** Where in the list those stand that are to be heard now: each has ended just now, or has come whole. */
  ended: readonly number[];
};

/** Whether what a turn says is still being made. */
export const goesOn = (turn: Turn): boolean => turn.kind === 'steps' || (turn.kind === 'answer' && turn.state === 'arriving');

/** A number for a text: two that differ have the same one once in a thousand million. */
function printOf(turn: Turn): number {
  const text = (turn.kind === 'custom' ? turn.label : 'text' in turn && turn.text) || '';
  let print = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) print = Math.imul(print ^ text.charCodeAt(i), 0x01000193);
  return print >>> 2;
}

/** A turn that was here at the last drawing, itself; of one that had left by then, its number, or that it was going on. */
type Known = Turn | number | 'unfinished';
const isTurn = (known: Known | undefined): known is Turn => typeof known === 'object';

/** Whether words came in it: it goes on, or did until now, and it says another thing than it did. */
const grew = (was: Turn, turn: Turn): boolean =>
  was !== turn && turn.kind === 'answer' && (was.kind === 'steps' || (was.kind === 'answer' && (goesOn(was) || goesOn(turn)) && (was.text !== turn.text || was.state !== turn.state)));

/** To be told of every drawing of a talk, the first one too: its turns, and a key for each of them. */
export function newsOf(): (turns: readonly Turn[], keys: readonly string[]) => News {
  const known = new Map<string, Known>();
  let first = true;
  /** How many turns were here at the last drawing. */
  let count = 0;
  return (turns, keys) => {
    const ended: number[] = [];
    let stayed = 0;
    let more = false;
    /** The turns after the last that was here: whether there are any, and whether one of them is the person's own. */
    let come = false;
    let said = false;
    turns.forEach((turn, i) => {
      const was = known.get(keys[i]!);
      const isNew = was === undefined || (typeof was === 'number' && was !== printOf(turn));
      if (isTurn(was)) {
        stayed += 1;
        more ||= grew(was, turn);
        come = false;
        said = false;
      } else {
        come = true;
        said ||= isNew && turn.kind === 'said';
      }
      const went = isTurn(was) ? goesOn(was) : was === 'unfinished';
      // What the person said they know. A new one is news only after turns that were here: before them it is read back, and
      // with none it is another talk's.
      if (turn.kind !== 'said' && !goesOn(turn) && (went || (isNew && stayed))) ended.push(i);
    });
    const other = turns.length > 0 && !stayed;
    if (stayed < count) {
      const here = new Set(keys);
      for (const [key, was] of known) if (isTurn(was) && !here.has(key)) known.set(key, goesOn(was) ? 'unfinished' : printOf(was));
    }
    turns.forEach((turn, i) => known.set(keys[i]!, turn));
    count = turns.length;
    if (first) {
      first = false;
      return { came: 'nothing', ended: [] };
    }
    return { came: other ? 'other' : said ? 'said' : more || come ? 'more' : 'nothing', ended };
  };
}
