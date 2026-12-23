// A count as a person writes it in the page's language. Up to ten thousand every figure of it (2,839); from there on short
// (133k, 1.2M), in the language's own way of being short, and never more than there are: 12,900 is 12k. A language that has
// no short form for thousands writes them whole (133.417 in German).

const SHORT_FROM = 10_000;
const writers = new Map<string, Intl.NumberFormat>();

function writer(language: string, short: boolean): Intl.NumberFormat {
  const key = `${language}|${short}`;
  let one = writers.get(key);
  if (!one) {
    const how: Intl.NumberFormatOptions = short ? { notation: 'compact', roundingMode: 'trunc' } : { maximumFractionDigits: 0 };
    try {
      one = new Intl.NumberFormat(language, how);
    } catch {
      // A page may say it is in a language that is no language.
      one = new Intl.NumberFormat('en', how);
    }
    writers.set(key, one);
  }
  return one;
}

/** Every figure of it: what is said where the count is drawn short. */
export const wholeCount = (count: number, language: string): string => writer(language, false).format(count);

/** As it is drawn. The sign of a thousand is a small k. */
export const writeCount = (count: number, language: string): string => (count < SHORT_FROM ? wholeCount(count, language) : writer(language, true).format(count).replace(/(\d)K/, '$1k'));
