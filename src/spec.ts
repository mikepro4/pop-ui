// What is written of one part of POP UI: its page, that page's Markdown twin and its line for agents are made from this.
// One file a part, beside its code: `<part>.spec.ts`. Where a spec and the code disagree the code is right, and the
// spec is mended in the same pull request.

export type Spec = {
  /** The part's name, as its page is headed. */
  name: string;
  /** The family it is listed under. */
  family: string;
  /** The release of the roadmap whose promise covers it; until then it may stand in the draft entry. */
  release: string;
  /** Where it is imported from today: '/react', '/draft', '/time', '/icons', '/styles.css'. */
  entry: string;
  /** Every name the package exports that belongs to this part, the part itself first. Each export belongs to one spec. */
  exports: readonly string[];
  /** What it is for, in a sentence or two a newcomer understands. */
  purpose: string;
  /** What it is made of, each with its measure in the compact scope (and under a finger where that differs). */
  anatomy: readonly { part: string; measure: string; note?: string }[];
  /** Its API: the declarations of the code, with their comments. */
  api: string;
  /** The shortest honest usage, as code. Left out where the part has a stage on the site (site/stages): its code is the example. */
  example?: string;
  /** The rules of its behaviour: what is an input and what a commit, what it never does. */
  contract: readonly string[];
  /** What it does not do, though somebody who knows its like would look for it: read here, and not found out after a day. */
  lacks?: readonly string[];
  /** Every state it has and what each looks like. */
  states: readonly { state: string; shows: string }[];
  /** Every key, with the focus inside it. */
  keys: readonly { keys: string; does: string }[];
  /** Mouse and trackpad. */
  pointer: readonly string[];
  /** Under a finger: its form, its targets, its gestures. */
  touch: readonly string[];
  /** The role and pattern it follows, how it is named, what a screen reader says. */
  a11y: { role: string; name: string; says: string; notes?: readonly string[] };
  /** The custom properties it reads, by name; their values are the stylesheets'. */
  tokens: readonly string[];
  /** What to do and what never to do with it. */
  doDont: readonly { do: string; dont: string }[];
  /** What it weighs, in bytes: minified and gzipped, with everything of POP UI it needs, without React and without the styles.
   *  None for what is types or styles alone. Held to the code within three in a hundred. */
  size?: number;
};
