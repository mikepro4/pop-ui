// Where a long name is cut in its middle, for every part that does it: the layers' rows, the inspector's head, the names of the
// timeline. Its two parts are then drawn as two boxes, side by side in the name's own direction, and a letter shapes nothing in
// the other box: so the place must be one where the text could stand in two boxes to begin with.

/** Scripts whose letters join, or hang from one line: cut anywhere but at a space they change their shape. */
const JOINS = /[\p{Script=Arabic}\u0640\p{Script=Syriac}\p{Script=Nko}\p{Script=Mandaic}\p{Script=Mongolian}\p{Script=Phags_Pa}\p{Script=Adlam}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}]/u;
/** The sign that joins a consonant to the next, in scripts that otherwise stand letter by letter. */
const HOLDS = /[\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D\u0DCA\u1039\u17D2]$/;
const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Samaritan}\p{Script=Mandaic}\p{Script=Adlam}]/u;
const LETTER = /\p{L}/u;
const DIGIT = /^\p{Nd}/u;
const IN_NUMBER = /^[-+.,:/]$/;
const SPACE = /^\s+$/;
/** Letters as wide as they are tall, each in the room of two others: Chinese, Japanese, Korean, pictures. */
const WIDE = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Hang}\p{Emoji_Presentation}\uFF01-\uFF60]/u;

/** Letters as they are counted, where the browser cannot say: a pair for a flag, a syllable of Hangul, or anything with what stands
 *  on it, joined to it or tints it. */
const LETTERS = /(?:\p{RI}\p{RI}|[\u1100-\u115F]+|[^\p{M}])(?:\u200D\p{Extended_Pictographic}|[\p{M}\p{Emoji_Modifier}\u200C\u200D\u0E33\u0EB3\u1160-\u11FF\u{E0020}-\u{E007F}])*|./gsu;
let segmenter: Intl.Segmenter | undefined;
function lettersOf(text: string): string[] {
  if (typeof Intl.Segmenter !== 'function') return text.match(LETTERS) ?? [];
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), ({ segment }) => segment);
}

/** Which letters stand in a run that reads against the name: a Latin name in a Hebrew one, with the spaces inside it; the digits of
 *  a number in a Hebrew one, and in a Latin one those that follow Hebrew. The two halves of such a run would change places. */
function against(letters: readonly string[]): boolean[] {
  const strong = letters.map((letter) => (LETTER.test(letter) ? (RIGHT_TO_LEFT.test(letter) ? 'rtl' : 'ltr') : null));
  // As dir="auto" reads it: by its first letter.
  const base = strong.find((way) => way) ?? 'ltr';
  let last = base;
  const isDigit = letters.map((letter) => DIGIT.test(letter));
  const out = letters.map((letter, i): boolean | null => {
    last = strong[i] ?? last;
    if (strong[i]) return strong[i] !== base;
    if (isDigit[i] || (IN_NUMBER.test(letter) && isDigit[i - 1] && isDigit[i + 1])) return base === 'rtl' || last !== base;
    return null;
  });
  // A space or a sign goes with what is on both sides of it. (Between two numbers, or a number and a word, of a Hebrew name it is
  // the name's own.)
  for (let i = 0, from = 0; i < out.length; i += 1) {
    if (out[i] === null) continue;
    const inside = i > from && from > 0 && out[from - 1] && out[i] && (base === 'ltr' || (strong[from - 1] && strong[i]));
    for (; from < i; from += 1) out[from] = Boolean(inside);
    from = i + 1;
  }
  return out.map(Boolean);
}

/** How many letters stand whole; of a longer one, between what its end may keep to be cut at a sound place. */
const WHOLE = 16;
const LEAST = 5;
const MOST = 18;
/** How many the end keeps, and from how many to how many where a word begins near there: in a wide place; in a narrow one, or of
 *  wide letters; in a narrow one of wide letters. */
const ENDS = [[11, 8, 14], [7, LEAST, 8], [4, 2, LEAST]] as const;

/**
 * A long name cut in the middle: past 16 letters the end keeps 11, or 7 in a narrow place (`keeps`), or it begins with a word
 * near there, so a number or a year stays whole; the start gives way. Of letters as wide as they are tall (Chinese, Japanese,
 * Korean) it keeps 7, and 4. Null when the name is short enough to stand whole, or has no place near its end where it can be
 * cut: it then gives way at its end.
 */
export function middleCut(name: string, keeps: 11 | 7 = 11): { head: string; tail: string } | null {
  if (name.length <= WHOLE) return null;
  const letters = lettersOf(name);
  if (letters.length <= WHOLE) return null;
  const turned = against(letters);
  /** Whether the end may keep so many: 2, a word begins there; 1, two letters part; 0, no. */
  const place = (keep: number): number => {
    const at = letters.length - keep;
    const [before, after] = [letters[at - 1], letters[at]];
    if (!before || !after || (turned[at - 1] && turned[at])) return 0;
    if (SPACE.test(before)) return 2;
    return HOLDS.test(before) || (JOINS.test(before) && JOINS.test(after)) ? 0 : 1;
  };
  const cut = (keep: number): { head: string; tail: string } => ({ head: letters.slice(0, -keep).join(''), tail: letters.slice(-keep).join('') });
  // (A picture or two after a name of other letters are in the room there is.)
  const isWide = letters.slice(-11).filter((letter) => WIDE.test(letter)).length > 3;
  const [end, ...words] = ENDS[(keeps === 7 ? 1 : 0) + (isWide ? 1 : 0)]!;
  // A word that starts near that cut: the tail begins with it. Else there; else the nearest sound place.
  for (const [from, to, least] of [[...words, 2], [end, end, 1], [LEAST, MOST, 1]] as [number, number, number][])
    for (let by = 0; by < MOST; by += 1)
      for (const keep of [end + by, end - by]) if (keep >= from && keep <= to && place(keep) >= least) return cut(keep);
  return null;
}
