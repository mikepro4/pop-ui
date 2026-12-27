# In your application

What a page that uses POP UI says and does itself: its theme, the order of its styles, its undo, and what is still being typed. [Start](https://ui.poppp.design/start) is the shorter way in, and [the contracts](https://ui.poppp.design/contracts) show the same live.

## Dark and light

The parts follow your page. `data-theme="dark"` or `"light"` on any element says the theme of what is inside it, and so does the class `dark`, as Tailwind and shadcn have it. A page that says neither is looked at as the first part comes to stand in it: its `color-scheme` counts, and with none the words round the part, for a dark page is written in light. What a server sends is light until then, so a dark page from a server says so. `color-scheme: light` on the root settles it for a page that is never dark, and a dark bar over a light page says `data-theme="dark"` itself.

## Beside Tailwind, or a reset

Import the styles once, at the root. What resets bare elements has to come before the kit's cascade layer, `pop-ui`, or buttons lose their ground, corners and padding. The first stylesheet a page loads settles the order of its layers, so import your own before any that brings POP UI's, with the order as its first line. With Tailwind 4 it begins so, and nothing else imports either:

```css
@layer theme, base, pop-ui, components, utilities;
@import 'tailwindcss';
@import '@mikepro4/pop-ui/styles.css';
```

Keep what your import of Tailwind says after its name, such as `prefix(…)` or `source(…)`. Styles of your own for bare elements, a reset or `h2 { … }`, belong in a layer named before `pop-ui`, as `reset` is: outside any layer they win over every layer. Tailwind 3's are outside, so there the stylesheet begins with `@layer reset, pop-ui;` and has `@layer reset { @tailwind base; }` in place of `@tailwind base;`.

## With shadcn's command

A project that has a `components.json` can begin with one part. This puts a small file into its components that uses the part well, with the state it needs and the styles, and installs the package behind it. The file is the one the part's page shows, and yours to change from then on:

```sh
npx shadcn@latest add https://ui.poppp.design/r/timeline.json
```

[`/r/registry.json`](https://ui.poppp.design/r/registry.json) lists them all. With `"registries": { "@popui": "https://ui.poppp.design/r/{name}.json" }` in your `components.json`, it is `npx shadcn@latest add @popui/timeline`.

## How wide a part is

A part is as wide as what holds it. Where that leaves the width to the part, as a flex row does and a column that puts things in the middle, a timeline, a curve and the scenes of a film fill the place, and a row of values is 240 px wide, as most parts are there (`--pu-own-width`). A grid, a flex row, a fieldset and a table make no box narrower than what it holds, so a box of yours round a part is no narrower than those 240 px: give it `min-width: 0`, and a table `table-layout: fixed`.

## One row for each thing

A part that stays in its place while what it edits changes, as an inspector's rows do when another layer is chosen, is given a `key` that names the thing, and not only the property: two layers may have the same number, and from a number alone no part can tell one from the other. Write what it tells you to the thing it was drawn with, too, and not to whatever is chosen by then.

```tsx
<ValueRow key={`${layer.id} glow`} label="Glow" value={layer.glow} step={0.01} resetValue={0} onCommit={(c) => setGlow(layer.id, c)} />
```

## What is typed and not yet kept

A number typed and not yet kept is kept by the next press on anything else, and a dial let go with speed by that or by the next key, before what was pressed hears its click. Where your page chooses, removes, closes or saves something with neither (a timer, somebody else's change, an assistant's act), hears the press before the part does, or acts on a key it hears itself (a ⌘ S of its own), it asks for that first:

```tsx
import { keepEdits } from '@mikepro4/pop-ui/react';

keepEdits(); // Each is one commit, told and drawn by the time this returns.
choose(next);
```

## Undo, and words still being typed

A text that is being typed is kept by the press that leaves it, on another layer as on a toast's Undo. Four rules for what you write:

- Bind a commit to the thing that is drawn, and choose another thing at the click, as the package's lists do. A row that chooses as the pointer goes down has the next thing drawn in the field before what was typed for the last one is kept: the wrong one is renamed or, with the thing's id as the field's `key`, the name is lost. A row that must choose that early lets the field go first: it blurs `document.activeElement`, and then chooses.
- A name may come for a thing that is gone: its adding was undone while the name was typed. Ignore it, or ⇧ ⌘ Z cannot bring the thing back.
- What a server has to hear, and what to say when it refuses, goes in the step's own `undo` and `redo`; the toast is given what `push` gave back. A server that only the toast's Undo tells never hears of a ⌘ Z pressed after a later change, or once the toast has left.
- Where the act changed the very value that is typed over, ⌘ Z gives the act's value back, and the older one is out of reach.

```tsx
// At the click: by then the field has kept its text, for the layer it was typed for.
const row = (one: Layer) => <li key={one.id} onClick={() => choose(one.id)}>{one.name}</li>;

<TextField label="Name" value={layer.name} onCommit={(c) => {
  if (!store.has(layer.id)) return; // Gone with an undo. `layer` is the one drawn here.
  history.record(c, (name) => store.rename(layer.id, name));
  store.rename(layer.id, c.value);
}} />

const remove = (layer: Layer) => {
  // Both tell the server, whoever runs them: the toast's Undo, ⌘ Z or ⇧ ⌘ Z.
  const gone = () => { store.remove(layer.id); server.remove(layer.id); };
  const back = () => { store.add(layer); server.restore(layer.id); };
  gone();
  toast.show({ title: 'Layer deleted', undo: history.push({ label: 'Delete', undo: back, redo: gone }) });
};
```
