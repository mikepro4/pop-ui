// How a film's lengths and moments are written: seconds under a minute, minutes and seconds from there on, in the
// figures of a language. Pure functions, safe on a server.

const writers = new Map<string, Intl.NumberFormat>();
const written = (n: number, locale: string, least: number, most: number, digits = 1): string => {
  const key = `${locale}|${least}|${most}|${digits}`;
  let writer = writers.get(key);
  if (!writer) {
    const options = { useGrouping: false, minimumFractionDigits: least, maximumFractionDigits: most, minimumIntegerDigits: digits };
    try {
      writer = new Intl.NumberFormat(locale, options);
    } catch {
      writer = new Intl.NumberFormat('en', options);
    }
    writers.set(key, writer);
  }
  return writer.format(n);
};

/** A number of seconds rounded to so many decimals; what is no length counts as none. */
const rounded = (seconds: number, decimals: number): number => (Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 10 ** decimals) / 10 ** decimals : 0);

/** "1:30", and "1:02:05" past an hour; with decimals, "1:30.50". `t` is rounded already. */
function clockOf(t: number, locale: string, decimals: number): string {
  const hours = Math.floor(t / 3600);
  const minutes = Math.floor((t % 3600) / 60);
  const seconds = written(t % 60, locale, decimals, decimals, 2);
  return hours ? `${written(hours, locale, 0, 0)}:${written(minutes, locale, 0, 0, 2)}:${seconds}` : `${written(minutes, locale, 0, 0)}:${seconds}`;
}

/** A length as a person reads it: "9.5 s" under a minute, "2:57" from there on. `unit` is the word for seconds, "s". */
export function lengthWords(seconds: number, unit: string, locale = 'en'): string {
  const t = rounded(seconds, 2);
  return t < 60 ? `${written(t, locale, 0, 2)} ${unit}` : clockOf(Math.round(t), locale, 0);
}

/** What several last together, for a glance: to a tenth under ten seconds, to a second from there on ("9.5 s", "35 s"). */
export function aboutWords(seconds: number, unit: string, locale = 'en'): string {
  return lengthWords(rounded(seconds, seconds < 9.95 ? 1 : 0), unit, locale);
}

/** A moment to a hundredth: "12.40", past a minute "1:48.00". */
export function whenWords(seconds: number, locale = 'en'): string {
  const t = rounded(seconds, 2);
  return t < 60 ? written(t, locale, 2, 2) : clockOf(t, locale, 2);
}

/** A number of a ruler: "5s", "0.5s", past a minute "1:30". */
export function tickWords(seconds: number, unit: string, locale = 'en'): string {
  const t = rounded(seconds, 1);
  if (t < 60) return `${written(t, locale, 0, 1)}${unit}`;
  return clockOf(t, locale, Number.isInteger(t) ? 0 : 1);
}
