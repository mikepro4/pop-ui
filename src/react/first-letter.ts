let letters: Intl.Segmenter | undefined;

/** The first letter of a name as it is read: with its accents, an emoji whole. */
export function firstLetter(name: string): string {
  const words = name.trim();
  if (!('Segmenter' in Intl)) return Array.from(words)[0] ?? '';
  letters ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return letters.segment(words)[Symbol.iterator]().next().value?.segment ?? '';
}
