# POP UI

An open design system for building motion and design editors on the web.

POP UI is the interface of a professional motion tool, given away: the timeline, keyframes, easing and curve editors, layers, panels, an inspector's value rows, selection and handles on a canvas, menus, and the contracts that hold them together. It is made for a desk and for a phone. Anyone may use it to build an editor of their own. POP, a motion design tool, is built on it.

## Status

**0.1.0**, the motion core. It is not yet the launch the [roadmap](ROADMAP.md) names for 0.1: the demos, the opening of the documentation and runs on real phones are still to come. What it holds:

- **The foundations**: tokens in three tiers, a dark theme and a light one, three densities (compact, comfortable, touch) chosen by an attribute, the type roles, the kind hues, motion's durations and curves, the base, scrollbars for Windows and Linux. Plain CSS in `@layer pop-ui`.
- **The time model** (`/time`): keys on tracks, every kind of easing in one stored spelling, the value and the speed at a moment, 58 easing presets. No React, no dependency.
- **The value contract and the hooks of the motion core** (`/react`): `useValue`, for a number that is scrubbed, dragged, stepped by keys and typed as a sum (every gesture is many inputs and exactly one commit; Esc commits nothing); `usePointerDrag`, a drag measured in the element's own pixels; `useTrackpad`, pinch and two-finger pan; `useTouchView`, two fingers for the view; `useLongPress`, a finger or a pen held still as the right click; `useHistory`, one undo step a gesture with the platform's keys; `HoldCommits`, for a store that applies a commit late; and `MessagesProvider` with `MESSAGES` for their words.
- **The parts** (`/react`): `Button`, `IconButton`, `Tooltip`, `Menu` and `Popover` (a sheet under a finger); `Sheet` and `SafeArea`; `Panel` and `Section`; the `Dial`; the easing parts, `EaseGlyph`, `EaseRow`, `EaseLibrary`, `BezierPad` and `CurveEditor`; the controls on the picture, `Frame`, `Handle`, `Lights` and its renderer `PlainLights`. The lights' geometry and drawing also have an entry with no React (`/lights`), for a server, a worker or Node.
- **Drafts** (`/draft`): `Value`, `ValueRow` and `Keyframe`, the diamond; the timeline (`Timeline` and its pieces, `Transport`, `KeyPopover`, `FoldStrip`); the editor's frame (`EditorShell`, `PanelGroup`, `Tabs`, `TopBar`, and `ContextMenuProvider` with its registry of menus), whose phone form draws no docked panel, only the strips you give it. And 154 icons drawn for editors, with 30 shape glyphs (`/icons`, `/icons/paths`, `/icons/markup`, `/icons/shapes`). They work and are tested, and may change in any release.

Try it at [ui.poppp.design](https://ui.poppp.design): a small editor made of the parts, and all 128 parts on one page, 125 of them live (`/components`). To build it yourself:

```sh
npm ci
npm ci --prefix site   # what the site alone is built with
npm run site           # writes the first page and the documentation to site/out
npm start              # serves site/out on port 4391
```

What is written of each part stands beside its code (`src/react/dial.spec.ts` for the Dial): what it keeps to, its states, its keys, its API. The part's page, the same page as Markdown and its line in `llms.txt` are made from it. The pages of the foundations are made from the styles themselves, and the changelog's from `CHANGELOG.md`. The site's typeface is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License 1.1, whose text goes out beside it (`/type/OFL.txt`); it is no part of the package, which ships no font.

It is not on a registry yet. Each release's package is attached to its [GitHub release](https://github.com/mikepro4/pop-ui/releases), and installs from there:

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.1.0/mikepro4-pop-ui-0.1.0.tgz
```

The newest drafts, merged since 0.1.0 (the layers, choosing by looking, an inspector's housing and the controls of its rows, colour, gradients, pictures and type, springs and staggers, a timeline's markers, loop and tempo, the scenes of a whole film, the transitions between them, the curves of a timeline's values, where one is in an application (a side, a tab bar), dialogs and toasts, a chat with its window and its list of chats, an application's keys and its commands in one palette, the picture worked on, ways of setting words, labels painted by a look, looks made and chosen by hand, what a large piece still waits for, and the hook `useVirtualRows`), are in the prerelease of 0.2, which may still change:

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.2.0-rc.17/mikepro4-pop-ui-0.2.0-rc.17.tgz
```

```tsx
import '@mikepro4/pop-ui/styles.css';
import { useState } from 'react';
import { useHistory } from '@mikepro4/pop-ui/react';
import { ValueRow } from '@mikepro4/pop-ui/draft';

export function Editor() {
  const [glow, setGlow] = useState(0.64);
  // One history for the whole editor, handed down to its rows: one in each would take changes back out of order.
  // One undo step a gesture; ⌘ Z and ⇧ ⌘ Z (Ctrl Z, Ctrl Y elsewhere) on the document.
  const history = useHistory({ keys: true });
  return (
    <ValueRow label="Glow" look="track" value={glow} min={0} max={2} step={0.01} resetValue={0} unit="s"
      onInput={setGlow}
      onCommit={(c) => { setGlow(c.value); history.record(c, setGlow); }}
      onCancel={setGlow} />
  );
}
```

Import the styles once, at the root. What resets bare elements has to come before their cascade layer, `pop-ui`, or buttons lose their ground, corners and padding. The first stylesheet a page loads settles the order of its layers, so import your own before any that brings POP UI's, with the order as its first line. With Tailwind 4 it begins so, and nothing else imports either:

```css
@layer theme, base, pop-ui, components, utilities;
@import 'tailwindcss';
@import '@mikepro4/pop-ui/styles.css';
```

Keep what your import of Tailwind says after its name, such as `prefix(…)` or `source(…)`. Put a reset of your own in a layer named before `pop-ui`: one outside any layer wins over every layer. Tailwind 3's is outside, so there the stylesheet begins with `@layer reset, pop-ui;` and has `@layer reset { @tailwind base; }` in place of `@tailwind base;`.

The theme is dark until `data-theme="light"` stands on the root, so a light page sets it.

A part that stays in its place while what it edits changes, as an inspector's rows do when another layer is chosen, is given a `key` that names the thing, and not only the property: two layers may have the same number, and from a number alone no part can tell one from the other. Write what it tells you to the thing it was drawn with, too, and not to whatever is chosen by then.

```tsx
<ValueRow key={`${layer.id} glow`} label="Glow" value={layer.glow} step={0.01} resetValue={0} onCommit={(c) => setGlow(layer.id, c)} />
```

A number typed and not yet kept is kept by the next press on anything else, and a dial let go with speed by that or by the next key, before what was pressed hears its click. Where your page chooses, removes, closes or saves something with neither (a timer, somebody else's change, an assistant's act), hears the press before the part does, or acts on a key it hears itself (a ⌘ S of its own), it asks for that first:

```tsx
import { keepEdits } from '@mikepro4/pop-ui/react';

keepEdits(); // Each is one commit, told and drawn by the time this returns.
choose(next);
```

What is not there yet: the drafts are not at the definition of done, there are no screenshots in real browsers in the tests, and no run on a real phone or with a screen reader is recorded. [CHANGELOG.md](CHANGELOG.md) says it all, with what to change when you upgrade and the known issues.

## The audit

The rules the parts are made by can be asked of any page, whatever it is made with. With the page running, and the package installed (`--no` holds npx to what is installed: POP UI is not on npm's registry):

```sh
npx --no pop-ui audit http://localhost:3000
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/audit-dark.svg">
  <img alt="What the command says of a page with a fault of each kind: ten faults, the worst first, each with the place it is in, how far off it is and what mends it." src="docs/pictures/audit-light.svg">
</picture>

It opens the page in the Chrome that is on your computer, without a window, at a desk and at 360, 390 and 430 pixels wide, light and dark, and goes through it as a person would: it reads what is drawn, walks it with the Tab key, opens its menus, and makes a right click where a part says that it has a menu of its own. What it finds it says once, the worst first: what is wrong, where (a selector you can paste, and the words on it), by how much, and what mends it. It holds sizes and contrast to WCAG 2.2, and the kit's own parts to the density they stand in. It speaks only of what it is sure of, and says what it did not look at: what is in a frame, the menu of a link that leads elsewhere too, for the keyboard what lies behind a dialog that stands open, and the rest of a page where it was lost.

Two things a page has to tell it, for they cannot be seen from outside. What has a menu of its own on a right click says so with `data-menu-own`, and is then asked for it. What takes the nearest of several by its own code (points on a curve, keys in a lane) says how far each answers with `data-reach="44"`, across and down in pixels.

`pop-ui audit --help` lists the ten rules and the options: `--only` and `--ignore` for rules and places, `--views`, `--all`, `--json` for a program, `--cookie` for a page behind a sign-in. It ends with 0 where nothing was found, 1 where something was, and 2 where it could not look, so it can stand in your CI. It adds no dependency. The audit itself sends nothing to anybody; the page asks for whatever it asks for. While it looks, the page, every frame in it and every tab it opens are kept from your clipboard, your printer, your files, your mail program and any other application, and such a tab is closed at once.

It is in the package after `v0.2.0-rc.17`; in this repository it is `npm run audit -- http://localhost:3000`.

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

## What is coming

- The parts above at their definition of done, their pages of docs opened (what is written of each stands beside its code, `<part>.spec.ts`), and the drafts moved into the React entry as they reach it.
- Time in full (markers, a loop, a tempo, a film's scenes and their minimap, the transitions between scenes, the curves of a timeline's values, a spring pad and a stagger pad are in the prerelease above, as drafts).
- The canvas: selection by a marquee, snapping and guides, rulers.
- Structure: a chat, its window and its list of chats, an application's commands in one palette, the picture worked on, ways of setting words, labels painted by a look, looks made and chosen by hand, what a large piece still waits for, the layers, an inspector's housing and rows, colour, pictures and type, where one is in an application (a side list, a tab bar), dialogs and toasts are in the prerelease above, as drafts.
- Demos, and materials that make the system easy for coding agents to use.

## What it is not

POP UI is pure interface. It holds no rendering engines, layouts or other content.

## Working here

- [CONTRIBUTING.md](CONTRIBUTING.md): how a change gets in, the sign-off, and the definition of done for a component.
- [AGENTS.md](AGENTS.md): the rules and contracts for coding agents, and for people.
- [ROADMAP.md](ROADMAP.md): the releases, 0.0 to 1.0. [CHANGELOG.md](CHANGELOG.md): what has changed.
- [SECURITY.md](SECURITY.md): how to report a security problem privately.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): the Contributor Covenant.

## Licence

POP UI is free to use under the [MIT licence](LICENSE). The names POP and POP UI, and POP's mark, are not covered by it: see [TRADEMARK.md](TRADEMARK.md).
