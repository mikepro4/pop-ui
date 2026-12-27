# POP UI

An open design system for building motion and design editors on the web.

<a href="https://ui.poppp.design/editor"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/editor-dark.png">
  <img src="docs/pictures/editor-light.png" alt="A small motion editor. In the middle a moon stands over the sea with the words Low tide; at the left are the layers, under the picture their keys on a timeline, at the right the values of the words that are chosen.">
</picture></a>

This editor is [one file](examples/one-file-editor/editor.tsx) written with POP UI: layers, a timeline with keys and easing, values, undo, and a menu on every right click, at a desk and on a phone. [Use it](https://ui.poppp.design/editor), then take the file.

POP UI is the interface of a professional motion tool, given away: the timeline, keyframes, easing and curve editors, layers, panels, an inspector's value rows, selection and handles on a canvas, menus, and the contracts that hold them together. It is made for a desk and for a phone. Anyone may use it to build an editor of their own. POP, a motion design tool, is built on it.

## Begin

With a new Next.js project:

```sh
npx create-next-app@latest my-app --yes
cd my-app
npx shadcn@latest init --yes --defaults
npx shadcn@latest add https://ui.poppp.design/r/one-file-editor.json --yes
```

Or with a new one of Vite's:

```sh
npx shadcn@latest init --template vite --name my-app --yes --defaults
cd my-app
npx shadcn@latest add https://ui.poppp.design/r/one-file-editor.json --yes
```

The editor of the picture is now a file of your own, in `components/pop-ui` (with Vite in `src/components/pop-ui`), and the package it is made with is installed. Draw it in `app/page.tsx` (with Vite in `src/App.tsx`), in place of all that is there, and `npm run dev` shows it:

```tsx
import Editor from '@/components/pop-ui/one-file-editor';

export default function Page() {
  return <Editor />;
}
```

[Every part](https://ui.poppp.design/components) can be taken alone in the same way: `timeline.json` in place of `one-file-editor.json`. Without shadcn, [Start](https://ui.poppp.design/start) goes from an empty page to a first panel in three steps.

## Status

**0.1.0**, the motion core. It is not yet the launch the [roadmap](ROADMAP.md) names for 0.1: the demos, the opening of the documentation and runs on real phones are still to come. What it holds:

- **The foundations**: tokens in three tiers, a dark theme and a light one, three densities (compact, comfortable, touch) chosen by an attribute, the type roles, the kind hues, motion's durations and curves, the base, scrollbars for Windows and Linux. Plain CSS in `@layer pop-ui`.
- **The time model** (`/time`): keys on tracks, every kind of easing in one stored spelling, the value and the speed at a moment, 58 easing presets. No React, no dependency.
- **The value contract and the hooks of the motion core** (`/react`): `useValue`, for a number that is scrubbed, dragged, stepped by keys and typed as a sum (every gesture is many inputs and exactly one commit; Esc commits nothing); `usePointerDrag`, a drag measured in the element's own pixels; `useTrackpad`, pinch and two-finger pan; `useTouchView`, two fingers for the view; `useLongPress`, a finger or a pen held still as the right click; `useHistory`, one undo step a gesture with the platform's keys; `HoldCommits`, for a store that applies a commit late; and `MessagesProvider` with `MESSAGES` for their words.
- **The parts.** A settled one comes from `/react` (the foundations from `/styles.css` and `/icons`, the time model from `/time`): a break in it is written in the changelog, with what to change. A draft comes from `/draft`: it works and is tested, and may change in any release. The names that have left the drafts are still given there for one minor version.
- **154 icons drawn for editors**, with 30 shape glyphs (`/icons`, `/icons/paths`, `/icons/markup`, `/icons/shapes`), and the lights' geometry and drawing with no React (`/lights`), for a server, a worker or Node.

<!-- parts: npm run specs writes this table, from what is written of each part beside its code -->
| | Settled, from `/react` | Drafts, from `/draft` |
|---|---|---|
| **Time** | [BezierPad](https://ui.poppp.design/components/bezier-pad), [CurveEditor](https://ui.poppp.design/components/curve-editor), [EaseGlyph](https://ui.poppp.design/components/ease-glyph), [EaseLibrary](https://ui.poppp.design/components/ease-library), [EaseRow](https://ui.poppp.design/components/ease-row), [FoldStrip](https://ui.poppp.design/components/fold-strip), [KeyPopover](https://ui.poppp.design/components/key-popover), [Playhead](https://ui.poppp.design/components/playhead), [Ruler](https://ui.poppp.design/components/ruler), [Time model](https://ui.poppp.design/components/time-model), [Timeline](https://ui.poppp.design/components/timeline), [Track, Bar, Key](https://ui.poppp.design/components/track-bar-key), [Transport](https://ui.poppp.design/components/transport) | [Beats](https://ui.poppp.design/components/beats), [CurvesView](https://ui.poppp.design/components/curves-view), [Markers and work area](https://ui.poppp.design/components/markers), [Minimap](https://ui.poppp.design/components/minimap), [Scenes and acts](https://ui.poppp.design/components/scenes-view), [SpringPad](https://ui.poppp.design/components/spring-pad), [StaggerPad](https://ui.poppp.design/components/stagger-pad), [TransitionLane](https://ui.poppp.design/components/transition-lane) |
| **Values** | [Angle](https://ui.poppp.design/components/angle), [Button](https://ui.poppp.design/components/button), [Dial](https://ui.poppp.design/components/dial), [DialField](https://ui.poppp.design/components/dial-field), [IconButton](https://ui.poppp.design/components/icon-button), [Keyframe (the diamond)](https://ui.poppp.design/components/keyframe), [Pair](https://ui.poppp.design/components/pair), [Segmented](https://ui.poppp.design/components/segmented), [Select](https://ui.poppp.design/components/select), [Switch, Checkbox](https://ui.poppp.design/components/switch), [TextField, Textarea](https://ui.poppp.design/components/text-field), [Value](https://ui.poppp.design/components/value), [ValueRange](https://ui.poppp.design/components/value-range), [ValueRow](https://ui.poppp.design/components/value-row) | [Card](https://ui.poppp.design/components/card), [Chips](https://ui.poppp.design/components/chips), [ColourPicker](https://ui.poppp.design/components/colour-picker), [ColourValue](https://ui.poppp.design/components/colour-value), [LibraryBrowser](https://ui.poppp.design/components/library-browser), [ListItem](https://ui.poppp.design/components/list-item), [Palette](https://ui.poppp.design/components/palette), [RestOptions](https://ui.poppp.design/components/rest-options), [Stops](https://ui.poppp.design/components/stops), [Swatch](https://ui.poppp.design/components/swatch), [Tiles](https://ui.poppp.design/components/tiles) |
| **Labels** |  | [Label](https://ui.poppp.design/components/label), [Look](https://ui.poppp.design/components/look), [LookEditor](https://ui.poppp.design/components/look-editor), [LookStates](https://ui.poppp.design/components/look-states), [LookTiles](https://ui.poppp.design/components/look-tiles), [Plate](https://ui.poppp.design/components/plate), [ShadowList](https://ui.poppp.design/components/shadow-list) |
| **The picture and the canvas** | [Frame](https://ui.poppp.design/components/frame), [Handles](https://ui.poppp.design/components/handle), [Hit-test interface](https://ui.poppp.design/components/hit-test), [Lights](https://ui.poppp.design/components/lights), [PlainLights](https://ui.poppp.design/components/plain-lights), [SelectionBox](https://ui.poppp.design/components/selection-box), [TextInPlace](https://ui.poppp.design/components/text-in-place), [View](https://ui.poppp.design/components/canvas-view) | [Focus](https://ui.poppp.design/components/focus), [FontPicker](https://ui.poppp.design/components/font-picker), [PictureField](https://ui.poppp.design/components/picture-field), [Presence](https://ui.poppp.design/components/presence), [PresenceCursors](https://ui.poppp.design/components/presence-cursors), [PresenceSelections](https://ui.poppp.design/components/presence-selections), [Rulers](https://ui.poppp.design/components/canvas-rulers), [StyleTiles](https://ui.poppp.design/components/style-tiles), [Turn handle](https://ui.poppp.design/components/turn-handle) |
| **The editor’s frame** | [Badge](https://ui.poppp.design/components/badge), [EditorShell](https://ui.poppp.design/components/editor-shell), [LayerRow](https://ui.poppp.design/components/layer-row), [Layers](https://ui.poppp.design/components/layers), [Panel](https://ui.poppp.design/components/panel), [PanelGroup and edges](https://ui.poppp.design/components/panel-group), [Safe areas](https://ui.poppp.design/components/safe-area), [Section](https://ui.poppp.design/components/section), [Sheet](https://ui.poppp.design/components/sheet), [Skeleton](https://ui.poppp.design/components/skeleton), [Spinner](https://ui.poppp.design/components/spinner), [TabBar](https://ui.poppp.design/components/tab-bar), [Tabs](https://ui.poppp.design/components/tabs), [ToolRail](https://ui.poppp.design/components/tool-rail) | [EmptyState](https://ui.poppp.design/components/empty-state), [Inspector](https://ui.poppp.design/components/inspector), [LayersRail](https://ui.poppp.design/components/layers-rail), [Readiness](https://ui.poppp.design/components/readiness), [Scrollbars](https://ui.poppp.design/components/scrollbars), [SideNav](https://ui.poppp.design/components/side-nav), [TopBar](https://ui.poppp.design/components/top-bar) |
| **Commands** | [ContextMenu and registry](https://ui.poppp.design/components/context-menu), [Dialog, Confirm](https://ui.poppp.design/components/dialog), [KeyHint](https://ui.poppp.design/components/key-hint), [Menu](https://ui.poppp.design/components/menu), [Popover](https://ui.poppp.design/components/popover), [Toast](https://ui.poppp.design/components/toast), [Tooltip](https://ui.poppp.design/components/tooltip) | [Command palette](https://ui.poppp.design/components/command-palette), [KeysSheet](https://ui.poppp.design/components/keys-sheet), [KeyTable](https://ui.poppp.design/components/key-table) |
| **Chat** |  | [AnswererChip](https://ui.poppp.design/components/answerer-chip), [Chat](https://ui.poppp.design/components/chat), [ChatButton](https://ui.poppp.design/components/chat-button), [ChatList](https://ui.poppp.design/components/chat-list), [ChoiceTurn](https://ui.poppp.design/components/choice-turn), [Composer](https://ui.poppp.design/components/composer), [JobRows](https://ui.poppp.design/components/job-rows), [Steps](https://ui.poppp.design/components/steps), [StepsCard](https://ui.poppp.design/components/steps-card), [Suggestions](https://ui.poppp.design/components/suggestions), [Talk](https://ui.poppp.design/components/talk) |
| **Foundations** | [Colour roles](https://ui.poppp.design/components/colour), [Cursors](https://ui.poppp.design/components/cursors), [Density scopes](https://ui.poppp.design/components/density), [Icons](https://ui.poppp.design/components/icons), [Kind hues](https://ui.poppp.design/components/kinds), [Motion timings](https://ui.poppp.design/components/motion), [Shape glyphs](https://ui.poppp.design/components/shape-glyphs), [Superellipse corners](https://ui.poppp.design/components/corners), [Tokens, three tiers](https://ui.poppp.design/components/tokens), [Type roles](https://ui.poppp.design/components/type), [useHistory](https://ui.poppp.design/components/use-history), [useLongPress](https://ui.poppp.design/components/use-long-press), [useLoupe](https://ui.poppp.design/components/use-loupe), [usePointerDrag](https://ui.poppp.design/components/use-pointer-drag), [useTouchView](https://ui.poppp.design/components/use-touch-view), [useTrackpad](https://ui.poppp.design/components/use-trackpad), [useValue](https://ui.poppp.design/components/use-value), [useVirtualRows](https://ui.poppp.design/components/use-virtual-rows) | [useKeys](https://ui.poppp.design/components/use-keys), [useLeaving](https://ui.poppp.design/components/use-leaving) |
<!-- /parts -->

Try it at [ui.poppp.design](https://ui.poppp.design): a small editor made of the parts, and all 132 parts on one page, 129 of them live (`/components`). To build it yourself:

```sh
npm ci
npm ci --prefix site   # what the site alone is built with
npm run site           # writes the first page and the documentation to site/out
npm start              # serves site/out on port 4391
```

What is written of each part stands beside its code (`src/react/dial.spec.ts` for the Dial): what it keeps to, its states, its keys, its API. The part's page, the same page as Markdown and its line in `llms.txt` are made from it. The pages of the foundations are made from the styles themselves, and the changelog's from `CHANGELOG.md`. The site's typeface is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License 1.1, whose text goes out beside it (`/type/OFL.txt`); it is no part of the package, which ships no font.

[Start](https://ui.poppp.design/start) goes from an empty page to a first panel with undo in three steps. The package is not on npm yet: each release's is attached to its [GitHub release](https://github.com/mikepro4/pop-ui/releases), and installs from there. The last full release is 0.1.0:

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.1.0/mikepro4-pop-ui-0.1.0.tgz
```

What this page shows is of the prerelease of 0.2, which may still change. In it the parts that are settled come from `/react`, where 0.1.0 has them in `/draft`, and it holds what has been merged since (the layers, choosing by looking, an inspector's housing and the controls of its rows, colour, gradients, pictures and type, springs and staggers, a timeline's markers, loop and tempo, the scenes of a whole film, the transitions between them, the curves of a timeline's values, where one is in an application (a side, a tab bar), dialogs and toasts, a chat with its window and its list of chats, an application's keys and its commands in one palette, the picture worked on, ways of setting words, labels painted by a look, looks made and chosen by hand, what a large piece still waits for, and the hook `useVirtualRows`):

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.2.0-rc.19/mikepro4-pop-ui-0.2.0-rc.19.tgz
```

```tsx
import '@mikepro4/pop-ui/styles.css';
import { useState } from 'react';
import { useHistory, ValueRow } from '@mikepro4/pop-ui/react';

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

Keep what your import of Tailwind says after its name, such as `prefix(…)` or `source(…)`. Styles of your own for bare elements, a reset or `h2 { … }`, belong in a layer named before `pop-ui`, as `reset` is: outside any layer they win over every layer. Tailwind 3's are outside, so there the stylesheet begins with `@layer reset, pop-ui;` and has `@layer reset { @tailwind base; }` in place of `@tailwind base;`.

The parts follow your page into dark and light. `data-theme="dark"` or `"light"` on any element says the theme of what is inside it, and so does the class `dark`, as Tailwind and shadcn have it. A page that says neither is looked at as the first part comes to stand in it: its `color-scheme` counts, and with none the words round the part, for a dark page is written in light. What a server sends is light until then, so a dark page from a server says so. `color-scheme: light` on the root settles it for a page that is never dark, and a dark bar over a light page says `data-theme="dark"` itself.

A project that has shadcn's `components.json` can begin with one part. This puts a small file into its components that uses the part well, with the state it needs and the styles, and installs the package behind it. The file is the one the part's page shows, and yours to change from then on:

```sh
npx shadcn@latest add https://ui.poppp.design/r/timeline.json
```

[`/r/registry.json`](https://ui.poppp.design/r/registry.json) lists them all. With `"registries": { "@popui": "https://ui.poppp.design/r/{name}.json" }` in your `components.json`, it is `npx shadcn@latest add @popui/timeline`.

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

It opens the page in the Chrome that is on your computer, without a window, at a desk and at 360, 390 and 430 pixels wide, light and dark, and goes through it as a person would: it reads what is drawn, walks it with the Tab key, opens its menus, and makes a right click where a part says that it has a menu of its own. What it finds it says once, the worst first: what is wrong, where (a selector you can paste, and the words on it), by how much, and what mends it. It holds sizes and contrast to WCAG 2.2, and the kit's own parts to the density they stand in. Where a reset of your own takes something from the parts, it names the style and the file it is in, says what mends it, and looks at the rest with that done. It speaks only of what it is sure of, and says what it did not look at: what is in a frame, the menu of a link that leads elsewhere too, for the keyboard what lies behind a dialog that stands open, and the rest of a page where it was lost.

Two things a page has to tell it, for they cannot be seen from outside. What has a menu of its own on a right click says so with `data-menu-own`, and is then asked for it. What takes the nearest of several by its own code (points on a curve, keys in a lane) says how far each answers with `data-reach="44"`, across and down in pixels.

`pop-ui audit --help` lists the eleven rules and the options: `--only` and `--ignore` for rules and places, `--views`, `--all`, `--json` for a program, `--cookie` for a page behind a sign-in. It ends with 0 where nothing was found, 1 where something was, and 2 where it could not look, so it can stand in your CI. It adds no dependency. The audit itself sends nothing to anybody; the page asks for whatever it asks for. While it looks, the page, every frame in it and every tab it opens are kept from your clipboard, your printer, your files, your mail program and any other application, and such a tab is closed at once.

It is in the package from `v0.2.0-rc.18` on; in this repository it is `npm run audit -- http://localhost:3000`.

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
