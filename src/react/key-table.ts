// One table of an application's keys: each way of pressing, what it does, where it answers and its group. It is checked as it is
// defined, so that a key used twice in one place is refused there, and not found by the person who presses it. Data only:
// useKeys binds a row by its command, KeysSheet shows the rows, and a tooltip, a menu or a KeyHint writes them.
import { foldWords } from './fold-words.ts';
import { formatKeys, hasOtherForm, SPOKEN_KEYS, type SpokenKeys } from './key-format.ts';
import { asOne, keyNamed, NAMED, strokesOf, tilesOf } from './key-names.ts';
import { isKept, namesAsked, type Platform } from './match-keys.ts';

/** One way of pressing, as the table writes it. */
export type KeyRow = {
  /** The Mac's way: "⌥ ⌘ 1". */
  keys: string;
  /** What it does, in a few words: "Fold the layers". */
  does: string;
  /** One of the table's places. */
  where: string;
  /** One of the table's groups: "Arrange". */
  group: string;
  /** The command it presses: a useKeys binding's, a menu registry's. */
  command?: string;
  /** Its spelling on Windows and Linux when it is not the one the rule gives: "Ctrl Shift [". */
  other?: string;
  note?: string;
};

/** Rows of one key in one place, on purpose: the decision, and how they are told apart. */
export type KeySettled = {
  keys: string;
  /** The places it is shared in. Left out, every place it stands in. */
  where?: readonly string[];
  decision: string;
  /** By where the keyboard is, else the last press; by what is picked, each handler saying false when it has nothing to act
   *  on; or by the place, the inner one before the one that answers anywhere. */
  by: 'focus' | 'picked' | 'place';
  /** How many rows of one place it tells apart. Default 2: a third is a clash again. */
  rows?: number;
};

export type KeyTableDefinition = {
  places: readonly string[];
  /** The place that answers anywhere. */
  everywhere: string;
  groups: readonly string[];
  rows: readonly KeyRow[];
  settled?: readonly KeySettled[];
};

export type KeyClash = {
  keys: string;
  where: string;
  rows: readonly KeyRow[];
  why:
    | 'twice in one place'
    | 'also everywhere'
    | 'one key off a Mac'
    | 'kept by the browser'
    | 'no Windows spelling'
    | 'written out of order'
    | 'one command, two rows'
    | 'place not declared'
    | 'group not declared';
};

export type KeyTable = {
  readonly rows: readonly KeyRow[];
  readonly places: readonly string[];
  readonly everywhere: string;
  readonly groups: readonly string[];
  /** The first row a command presses. */
  row(command: string): KeyRow | undefined;
  /** A place's rows, and after them the ones that answer anywhere. */
  inPlace(place: string): readonly KeyRow[];
  /** The rows whose words hold what was typed, or whose keys do, as signs or as this system writes them. */
  find(words: string, platform: Platform): readonly KeyRow[];
};

const SIGNS = '⌃⌥⇧⌘';

/** A key as a table writes it: ⌃ ⌥ ⇧ ⌘ in this order, a space after each, and then the key. */
export function respelled(keys: string): string {
  const tiles: string[] = [];
  let held: string[] = [];
  const close = (): void => void (tiles.push(...held.sort((a, b) => SIGNS.indexOf(a) - SIGNS.indexOf(b))), (held = []));
  for (const tile of tilesOf(keys.replace(/[⌃⌥⇧⌘⌫⌦↵⏎⎋⇥←→↑↓…]/g, ' $& '))) {
    if (SIGNS.includes(tile)) held.push(tile);
    else {
      close();
      tiles.push(tile);
    }
  }
  close();
  return tiles.join(' ');
}

/** A row's key off a Mac, to compare with another's; undefined when it has none there. */
const elsewhere = ({ keys, other }: KeyRow): string | undefined => namesAsked(keys, 'windows', other).join(' ') || undefined;

/** The clashes of a definition, without throwing: for the test of a table of your own, or a page about it. */
export function keyClashes(definition: KeyTableDefinition): readonly KeyClash[] {
  const { places, everywhere, groups, rows, settled = [] } = definition;
  const clashes: KeyClash[] = [];
  const tell = (why: KeyClash['why'], ...found: readonly KeyRow[]): void => void clashes.push({ keys: found[0]!.keys, where: found[0]!.where, rows: found, why });

  for (const row of rows) {
    if (row.where !== everywhere && !places.includes(row.where)) tell('place not declared', row);
    if (!groups.includes(row.group)) tell('group not declared', row);
    if (respelled(row.keys) !== row.keys) tell('written out of order', row);
    if (isKept(row.keys, 'mac') || isKept(row.keys, 'windows', row.other)) tell('kept by the browser', row);
    if (row.other === undefined && !hasOtherForm(respelled(row.keys))) tell('no Windows spelling', row);
  }

  /** How many rows of a key one place may hold: two and more only as something settled says so. */
  const allowed = (keys: string, where: string): number =>
    Math.max(1, ...settled.filter((one) => asOne(one.keys) === asOne(keys) && (!one.where || one.where.includes(where))).map((one) => one.rows ?? 2));
  const gathered = (keyOf: (row: KeyRow) => string | undefined): Map<string, KeyRow[]> => {
    const found = new Map<string, KeyRow[]>();
    for (const row of rows) {
      const key = keyOf(row);
      if (key !== undefined) found.set(`${row.where}\n${key}`, [...(found.get(`${row.where}\n${key}`) ?? []), row]);
    }
    return found;
  };
  // By its signs, and then by what it is off a Mac, where ⌃ D and ⌘ D are one press.
  for (const [keyOf, twice, also] of [[(row: KeyRow) => asOne(row.keys), 'twice in one place', 'also everywhere'], [elsewhere, 'one key off a Mac', 'one key off a Mac']] as const) {
    const byKey = gathered(keyOf);
    for (const [key, found] of byKey) {
      const [first] = found as [KeyRow];
      const spelled = (list: readonly KeyRow[]): boolean => twice === 'twice in one place' || new Set(list.map((row) => asOne(row.keys))).size > 1;
      if (found.length > allowed(first.keys, first.where) && spelled(found)) tell(twice, ...found);
      if (first.where === everywhere) continue;
      const anywhere = byKey.get(`${everywhere}\n${key.slice(key.indexOf('\n') + 1)}`) ?? [];
      if (anywhere.length && allowed(first.keys, first.where) < 2 && spelled([...found, ...anywhere])) tell(also, ...found, ...anywhere);
    }
  }
  for (const found of gathered((row) => row.command).values()) if (found.length > 1) tell('one command, two rows', ...found);
  return clashes;
}

/** A clash in words, with what to do about it. */
function said({ keys, where, rows, why }: KeyClash): string {
  const acts = rows.map((row) => `“${row.does}”${row.where === where ? '' : ` (${row.where})`}`).join(' and ');
  const at = `“${keys}” in ${where}`;
  switch (why) {
    case 'twice in one place':
      return `${at} is there twice: ${acts}. Say in settled how they are told apart, or give one another key.`;
    case 'also everywhere':
      return `${at} also answers everywhere: ${acts}. Say in settled which one wins, or give one another key.`;
    case 'one key off a Mac':
      return `${rows.map((row) => `“${row.keys}”`).join(' and ')} are one key off a Mac: ${acts}. Give one its own spelling there (other).`;
    case 'kept by the browser':
      return `${at} (${acts}) is kept by the browser, which never gives it to a page${isKept(keys, 'mac') ? '' : '; off a Mac give it its own spelling (other)'}.`;
    case 'no Windows spelling':
      return `${at} (${acts}) has no form off a Mac, where ⌃ and ⌘ are both Ctrl: give it one (other).`;
    case 'written out of order':
      return `${at} (${acts}) is written “${respelled(keys)}”.`;
    case 'one command, two rows':
      return `The command “${rows[0]!.command}” has two rows in ${where}: ${acts}.`;
    case 'place not declared':
      return `${at} (${acts}): ${where} is none of the table's places.`;
    case 'group not declared':
      return `${at} (${acts}): ${rows[0]!.group} is none of the table's groups.`;
  }
}

const decisions = new WeakMap<KeyTable, readonly KeySettled[]>();
/** Whether a table says how the rows of a key are told apart: two bindings of it are then no mistake. */
export const isSettled = (table: KeyTable, keys: string): boolean => Boolean(decisions.get(table)?.some((one) => asOne(one.keys) === asOne(keys)));

/** What a person may also call a key by. */
const SHORT: Readonly<Record<string, string>> = { '⌘': 'cmd', '⌥': 'opt alt', '⌃': 'ctrl' };
type Words = { does: string; keys: readonly string[] };
let read: { platform: Platform; names: SpokenKeys; rows: WeakMap<KeyRow, Words> } | undefined;

/** A row as a search reads it: what it does, and every name of its keys, by sign, by word and as it is said. */
function wordsOf(row: KeyRow, platform: Platform, names: SpokenKeys): Words {
  if (read?.platform !== platform || read.names !== names) read = { platform, names, rows: new WeakMap() };
  const known = read.rows.get(row);
  if (known) return known;
  const tiles = new Set([...tilesOf(row.keys), ...strokesOf(row.keys).map(({ tile }) => tile), ...formatKeys(row.keys, platform, row.other)]);
  const own = platform === 'mac' || platform === 'linux' ? names[platform] : names.windows;
  const called = [...tiles].flatMap((tile) => [tile, ...(NAMED[tile] ?? []), keyNamed(tile) ?? '', names.mac[tile] ?? '', own[tile] ?? '', SHORT[tile] ?? '']);
  const words = { does: foldWords(row.does), keys: [...new Set(foldWords(called.join(' ')).split(/\s+/).filter(Boolean))] };
  read.rows.set(row, words);
  return words;
}

/** The rows that hold what was typed: every word of it in what a row does, or every key of it among the row's keys. A single
 *  character is a whole key, a longer one the beginning of its name; "ctrl+d" and "⌘D" are two keys. */
export function findRows(rows: readonly KeyRow[], typed: string, platform: Platform, names: SpokenKeys = SPOKEN_KEYS): readonly KeyRow[] {
  const words = foldWords(typed).split(/\s+/).filter(Boolean);
  const keys = tilesOf(foldWords(typed).replace(/[⌃⌥⇧⌘⌫⌦↵⏎⎋⇥←→↑↓]/g, ' $& ').replace(/([^\s+])\+/g, '$1 '));
  if (!words.length) return rows;
  return rows.filter((row) => {
    const said = wordsOf(row, platform, names);
    return words.every((word) => said.does.includes(word)) || keys.every((key) => said.keys.some((name) => ([...key].length === 1 ? name === key : name.startsWith(key))));
  });
}

/** Why a table is refused, in words. Nothing in production: there an application stands up all the same. */
function refusal(definition: KeyTableDefinition): string | undefined {
  try {
    if (process.env.NODE_ENV !== 'production') {
      const clashes = keyClashes(definition);
      if (clashes.length) return `The table of keys does not hold together:\n${clashes.map((clash) => `- ${said(clash)}`).join('\n')}`;
    }
  } catch {}
  return undefined;
}

/** A table of keys, checked: throws one error that names every clash nobody settled. */
export function defineKeys(definition: KeyTableDefinition): KeyTable {
  const why = refusal(definition);
  if (why) throw new Error(why);
  const { places, everywhere, groups } = definition;
  const rows = [...definition.rows];
  const anywhere = rows.filter((row) => row.where === everywhere);
  const table: KeyTable = {
    rows,
    places: [...places],
    everywhere,
    groups: [...groups],
    row: (command) => rows.find((row) => row.command === command),
    inPlace: (place) => (place === everywhere ? anywhere : [...rows.filter((row) => row.where === place), ...anywhere]),
    find: (words, platform) => findRows(rows, words, platform),
  };
  decisions.set(table, definition.settled ?? []);
  return table;
}
