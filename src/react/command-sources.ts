'use client';
// What a palette asks of the application: for the words typed, the rows of each of its sources. A source answers at once or later.
// An answer to words that are no longer typed is dropped; one that fails is told to the page, and can be asked again.
import { useMemo, useReducer, useRef, type ReactNode } from 'react';
import type { Part } from './command-find.ts';
import type { KindHue } from './layer-tree-model.ts';
import { useBrowserLayoutEffect, warnOnce, type IconLike } from './parts.ts';
import { tellError } from './tell-error.ts';

export type PaletteItem = {
  /** Its own among the rows of its source; and among the commands and the other sources' rows too, for `recent` names a row by it
   *  alone. */
  id: string;
  label: string;
  /** Where it lives, or what it is, quiet at the row's end: "Arrange", "Text layer". */
  where?: string;
  /** As the key table writes it: "⌥ A". Shown as the platform writes it. */
  keys?: string;
  /** Its spelling off a Mac, where it is not the one the rule gives: "Ctrl Alt C". */
  otherKeys?: string;
  icon?: IconLike;
  /** A 20 px picture in place of the icon (a tile of a library). */
  picture?: ReactNode;
  /** A kind's hue for the icon's tile. */
  hue?: KindHue;
  /** More words it is found by: what it does, its numbers. */
  words?: string;
  /** It is on (the theme in force, the page shown): a tick after its name. false says that it can be and is not. */
  checked?: boolean;
  /** true, or the reason: it is listed after the others, off, and says why. */
  disabled?: boolean | string;
  /** Called once the palette has closed, with the keyboard back where it was. */
  run(): void;
};

export type PaletteSource = {
  id: string;
  /** Its section's title and chip: "Layers". */
  title: string;
  /** How many of its rows stand with the other sections. Default 4; alone, at least 12. */
  most?: number;
  /** The rows for what is typed, '' before anything is: all that it has, or those that answer. The palette ranks them, unless
   *  they come ranked. Asked again as the words change, so an answer that comes late may be dropped. */
  find(words: string): readonly PaletteItem[] | Promise<readonly PaletteItem[]>;
  /** The rows stand in the order they come in. */
  ranked?: boolean;
};

const MOST = 4;

/** What a source gave, as far as it can be drawn: a row with no name could not be, and of two with one id only one could be meant. */
function soundOf(source: PaletteSource, given: readonly PaletteItem[]): readonly PaletteItem[] {
  if (!Array.isArray(given)) throw new TypeError(`CommandPalette: the source "${source.id}" gave no list of rows`);
  const ids = new Set<string>();
  const sound = given.filter((row: PaletteItem | null) => typeof row?.label === 'string' && ids.size < ids.add(row.id).size);
  if (sound.length === given.length) return given;
  if (process.env.NODE_ENV !== 'production') warnOnce(`CommandPalette: the source "${source.id}" has left out ${given.length - sound.length} of its ${given.length} rows: each needs a label, and an id that no other has`);
  return sound;
}

/** What a source has said, as a section is made of it. */
type Answer = Pick<Part<PaletteItem>, 'rows' | 'before' | 'failed' | 'came'> & {
  /** What it was asked. */
  words: string;
  /** It answers later than it is asked. */
  later: boolean;
  /** Which of those that answer later it was, the first time; 0 while it never did. Kept, so that they do not change places from
   *  one letter to the next. */
  turn: number;
};

type Asking = {
  /** What each has said: a new list only when one has said something else. */
  parts: readonly Part<PaletteItem>[];
  /** Asks every source for these words. */
  ask(words: string): void;
  /** Asks one that failed once more. */
  again(id: string): void;
};

export function useSources(sources: readonly PaletteSource[], view: () => Window | null | undefined): Asking {
  const [version, redraw] = useReducer((n: number) => n + 1, 0);
  const answers = useRef(new Map<string, Answer>()).current;
  const asked = useRef({ words: '', turns: 0, gone: false }).current;

  const askOne = (source: PaletteSource): void => {
    const was = answers.get(source.id);
    const turn = was?.turn ?? 0;
    const mine: Answer = { words: asked.words, rows: null, before: was?.rows ? { rows: was.rows, words: was.words } : was?.before, came: turn || Infinity, turn, later: false };
    answers.set(source.id, mine);
    const failed = (error: unknown): void => {
      Object.assign(mine, { failed: true, before: undefined });
      tellError(error, view());
    };
    /** An answer that comes later, unless it is not asked for any more. */
    const came = (told: () => void): void => {
      if (asked.gone || answers.get(source.id) !== mine) return;
      mine.came = mine.turn ||= asked.turns += 1;
      told();
      redraw();
    };
    try {
      const said = source.find(asked.words);
      if (said && 'then' in said) {
        mine.later = true;
        said
          .then((rows) => soundOf(source, rows))
          .then(
            (rows) => came(() => (mine.rows = rows)),
            (error) => came(() => failed(error)),
          );
      } else Object.assign(mine, { rows: soundOf(source, said), came: 0 });
    } catch (error) {
      failed(error);
      mine.came = 0;
    }
  };

  // A list of sources is often written anew at each drawing. One that answers at once is asked again: what it has may have changed
  // with it. One that answers later is asked once for the same words: it may have been away while others were typed.
  useBrowserLayoutEffect(() => {
    let changed = false;
    for (const source of sources) {
      const was = answers.get(source.id);
      if (was?.later && was.words === asked.words) continue;
      askOne(source);
      changed ||= was?.rows !== answers.get(source.id)!.rows;
    }
    if (changed) redraw();
  }, [sources]);
  useBrowserLayoutEffect(() => {
    asked.gone = false;
    return () => void (asked.gone = true);
  }, []);

  const parts = useMemo(
    () =>
      sources.map(({ id, title, most = MOST, ranked }): Part<PaletteItem> => {
        const { rows, before, failed, came } = answers.get(id) ?? { rows: null, came: Infinity };
        return { id, title, most, ranked, rows, before, failed, came };
      }),
    [sources, version],
  );
  return {
    parts,
    ask: (words) => {
      if (words === asked.words) return;
      asked.words = words;
      sources.forEach(askOne);
      redraw();
    },
    again: (id) => {
      sources.filter((source) => source.id === id).forEach(askOne);
      redraw();
    },
  };
}
