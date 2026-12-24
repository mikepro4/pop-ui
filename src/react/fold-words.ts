// Words as a search compares them.

/**
 * A text without its case and its accents, the same whatever the browser's language: "Écru" and "ecru" are one. It is
 * `toLowerCase`, never `toLocaleLowerCase` with no language named: in a Turkish browser that makes a capital I an ı, so
 * that "ibm" no longer finds IBM. For the same reason an ı counts as an i: Işık is found by "ışık" and by "isik". And a
 * sigma that ends a word counts as any other: what is typed ends at each letter, the word that it is asked of does not.
 */
export function foldWords(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i').replaceAll('ς', 'σ');
}
