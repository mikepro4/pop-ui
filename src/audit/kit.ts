// All that runs in a page, put together as one text. Each function stands by itself and is given what it uses, so that it can
// be written out as it is; they are called by name from here (`Page.ask`, page.ts), with plain values each way.
import { words } from './pictures.ts';
import { circles } from './rules/circle.ts';
import { runs, sums } from './rules/contrast.ts';
import { edges } from './rules/edge.ts';
import { stops } from './rules/keyboard.ts';
import { rightClicks } from './rules/menu.ts';
import { states } from './rules/name.ts';
import { options } from './rules/option.ts';
import { pills } from './rules/pill.ts';
import { sideways } from './rules/sideways.ts';
import { styles } from './rules/styles.ts';
import { targets } from './rules/target.ts';
import { tools } from './tools.ts';
import { ways } from './ways.ts';

type Of<F extends (...given: never[]) => unknown> = ReturnType<F>;
/** What can be asked of a page. */
export type Kit = {
  targets: Of<typeof targets>;
  runs: Of<typeof runs>;
  pills: Of<typeof pills>;
  options: Of<typeof options>;
  circles: Of<typeof circles>;
  edges: Of<typeof edges>;
  sideways: Of<typeof sideways>;
  states: Of<typeof states>;
  styles: Of<typeof styles>;
} & Of<typeof ways> & Prefixed<'words', Of<typeof words>> & Prefixed<'keys', Of<typeof stops>> & Prefixed<'menu', Of<typeof rightClicks>>;
type Prefixed<P extends string, T> = { [K in keyof T & string as `${P}.${K}`]: T[K] };

/** Where it is kept, in a world of its own beside the page's. */
export const KEPT = '__popUiAudit';

export const kit = (passes: Parameters<typeof tools>[0] = []): string => `(() => {
const t = (${tools})(${JSON.stringify(passes)});
const sum = (${sums})();
const named = (name, of) => Object.fromEntries(Object.entries(of).map(([key, one]) => [name + '.' + key, one]));
globalThis.${KEPT} = {
  t,
  targets: (${targets})(t),
  runs: (${runs})(t, sum),
  pills: (${pills})(t),
  options: (${options})(t),
  circles: (${circles})(t),
  edges: (${edges})(t),
  sideways: (${sideways})(t),
  states: (${states})(t),
  styles: (${styles})(t),
  ...(${ways})(t),
  ...named('words', (${words})(t)),
  ...named('keys', (${stops})(t)),
  ...named('menu', (${rightClicks})(t)),
};
})()`;
