// The site's typeface: Mona Sans, upright, its weights in one file. It is the site's alone: the package ships no font, and an
// application sets its own on `--pu-font-sans`, which is all that is done here.
//
//   type/mona-sans-<hash>.woff2       what the site is written with, asked for before a page is laid out
//   type/mona-sans-more-<hash>.woff2  the rest of the Latin alphabets, asked for only by a page that holds such a letter
//   type/OFL.txt                      its licence, which goes with it (SIL Open Font License 1.1)
//
// Until it comes the words stand in a face the reader has, drawn at Mona Sans's own width and height, so that nothing moves when
// it does. Where the site's packages are not installed there is no file of it, and the pages are set in the system's type.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const from = path.join(import.meta.dirname, 'node_modules', '@fontsource-variable', 'mona-sans');

/** What the file every page asks for may weigh. It is one for the whole site and kept a year, so no page's budget holds it. */
export const TYPE = 45_000;

/** Its letters. The two arrows it has are left to the system, which draws the other keys' signs: one hand for all of them. */
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2212,U+2215,U+FEFF,U+FFFD';
const MORE = 'U+0100-0130,U+0132-0151,U+0154-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

/** Its line, in parts of its size. */
const ASCENT = 1.09;
const DESCENT = 0.32;

/**
 * The faces that stand in for it, by weight: how much wider Mona Sans sets the site's own words than each of them.
 * @type {readonly [family: string, weights: string, wider: number, faces: readonly string[]][]}
 */
const STANDS = [
  ['Arial', '200 450', 1.0275, ['Arial', 'ArialMT', 'Liberation Sans']],
  ['Arial', '451 550', 1.0446, ['Arial', 'ArialMT', 'Liberation Sans']],
  ['Arial', '551 900', 0.9905, ['Arial Bold', 'Arial-BoldMT', 'Liberation Sans Bold']],
  ['Roboto', '200 450', 1.0351, ['Roboto', 'Roboto-Regular']],
  ['Roboto', '451 550', 1.0432, ['Roboto Medium', 'Roboto-Medium']],
  ['Roboto', '551 900', 1.0518, ['Roboto Bold', 'Roboto-Bold']],
];

const percent = (/** @type {number} */ part) => `${(part * 100).toFixed(2)}%`;

/**
 * Its files by their addresses, and what a page's head says of it; null where the site's packages are not installed.
 * @returns {{ files: [string, Buffer][], head: string, bytes: number } | null}
 */
export function readTypeface(folder = from) {
  const licence = path.join(folder, 'LICENSE');
  if (!existsSync(licence)) return null;
  const file = (/** @type {string} */ part, /** @type {string} */ name) => {
    const body = readFileSync(path.join(folder, 'files', `mona-sans-${part}-wght-normal.woff2`));
    return /** @type {[string, Buffer]} */ ([`/type/${name}-${createHash('sha256').update(body).digest('hex').slice(0, 10)}.woff2`, body]);
  };
  const latin = file('latin', 'mona-sans');
  const more = file('latin-ext', 'mona-sans-more');
  if (latin[1].length > TYPE) throw new Error(`the typeface weighs ${latin[1].length} bytes, over ${TYPE}`);
  const faces = [
    ...[[latin[0], LATIN], [more[0], MORE]].map(([address, range]) => `@font-face{font-family:"Mona Sans";font-weight:200 900;font-display:swap;src:url(${address}) format("woff2");unicode-range:${range}}`),
    ...STANDS.map(([family, weights, wider, names]) => `@font-face{font-family:"Mona Sans as ${family}";font-weight:${weights};src:${names.map((name) => `local("${name}")`).join(',')};size-adjust:${percent(wider)};ascent-override:${percent(ASCENT / wider)};descent-override:${percent(DESCENT / wider)};line-gap-override:0%}`),
  ];
  return {
    files: [latin, more, ['/type/OFL.txt', readFileSync(licence)]],
    head: `<link rel="preload" as="font" type="font/woff2" href="${latin[0]}" crossorigin=""/><style>${faces.join('')}:root{--pu-font-sans:"Mona Sans","Mona Sans as Arial","Mona Sans as Roboto",ui-sans-serif,system-ui,sans-serif}</style>`,
    bytes: latin[1].length,
  };
}
