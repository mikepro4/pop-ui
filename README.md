# POP UI

An open design system for building motion and design editors on the web.

<p>
  <a href="https://ui.poppp.design/editor">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/editor-dark.png">
      <img src="docs/pictures/editor-light.png" alt="A small motion editor. In the middle a moon stands over the sea with the words Low tide; at the left are the layers, under the picture their keys on a timeline, at the right the values of the words that are chosen.">
    </picture>
  </a>
</p>

This editor is [one file](examples/one-file-editor/editor.tsx) written with POP UI: layers, a timeline with keys and easing, values, undo, and a menu on every right click, at a desk and on a phone. [Use it](https://ui.poppp.design/editor), then take the file.

An editor for motion or design needs what no ordinary kit has: a timeline, a curve, a number that is scrubbed, a box round what is chosen, a tree of layers. POP UI is 132 parts for React that are made to work together, at a desk and on a phone. A drag is many inputs and one step of undo, what a mouse does the keyboard does too, and a right click has a menu wherever it lands. It is plain CSS, it needs nothing but React, and it is free under the MIT licence. POP, a motion design tool, is built on it.

<p>
  <a href="https://ui.poppp.design/components">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/parts-dark.png">
      <img src="docs/pictures/parts-light.png" alt="Eight of the parts: a curve editor, the scenes of a film, a colour picker, a row with a value, the layers of a picture, a pad for a spring, the stops of a gradient, and a dial.">
    </picture>
  </a>
</p>

These are eight of them. See [all 132 parts on one page, 129 of them live](https://ui.poppp.design/components), and [what is new in 0.2.0](CHANGELOG.md#020-2026-12-27).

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

[Every part](https://ui.poppp.design/components) can be taken alone in the same way: `timeline.json` in place of `one-file-editor.json`.

**By hand**, in any project with React 19, install the package. It is not on npm yet, so the line names the file of its release:

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.2.0/mikepro4-pop-ui-0.2.0.tgz
```

```tsx
'use client';
import '@mikepro4/pop-ui/styles.css';
import { useState } from 'react';
import { useHistory, ValueRow } from '@mikepro4/pop-ui/react';

export function Glow() {
  const [glow, setGlow] = useState(60);
  const history = useHistory({ keys: true }); // ⌘ Z takes back one gesture.
  return (
    <ValueRow label="Glow" value={glow} min={0} max={160} step={1} resetValue={60} unit="px"
      onInput={setGlow}
      onCommit={(c) => { setGlow(c.value); history.record(c, setGlow); }}
      onCancel={setGlow} />
  );
}
```

That is a row of an inspector, whole: a drag on its name scrubs it, and a double press there puts it back; its number is typed as a sum and stepped by the arrows; its menu opens on a right click, and under a finger it is a dial. [Start](https://ui.poppp.design/start) goes on from here to a first panel, in three steps.

## What is in it

- **Time.** A timeline with layers, groups, keys and a playhead; a curve editor, with 58 easings to begin from; springs, staggers, markers, beats, the scenes of a film.
- **Values.** A row that is scrubbed, typed as a sum and keyed, and a dial under a finger; an angle, a pair, a range, a choice; colour, with its picker and its gradients.
- **The picture.** A view that zooms about the pointer or the fingers; a box that moves, resizes and turns what is chosen; words typed where they stand; lights, rulers, a frame.
- **The editor's frame.** A shell whose panels fold by its own room, and which is a phone's editor under 640 px; layers, sections, tabs, sheets, a phone's bars.
- **Commands.** One registry behind every right click; dialogs, toasts with Undo, a palette of commands, every key written as the platform writes it.
- **People.** Who else is here, their pointers, and what they have chosen; a chat with its composer, its turns and its list.
- **Under them.** A model of time with no React in it, hooks for the hand and for undo, tokens in three tiers, two themes, three densities, and 154 icons drawn for editors.

**74 of the parts are settled.** They come from `/react`, the icons from `/icons`, the model of time from `/time`, and what is styles alone from `/styles.css`; a break in one is written in the changelog with what to change. **58 are drafts**, from `/draft`: they work and are tested, and may still change in any release.

<details>
<summary>All 132 by name, with a page for each</summary>

<!-- parts: npm run specs writes this table, from what is written of each part beside its code -->
| | Settled | Drafts, from `/draft` |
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

</details>

## The audit

The package brings a command that looks in a page for what these parts are held to: that every control has a name, that the keyboard gets everywhere, that words can be read on their ground, that a finger can hit what it should, that nothing runs off a phone. The page can be made with anything. With it running, and the package installed:

```sh
npx --no pop-ui audit http://localhost:3000
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/audit-few-dark.svg">
  <img alt="What the command says of a page with four kinds of fault: a button with no name, a page that scrolls sideways on a phone, words too pale for their ground, and a button too small for a finger; each with the place it is in, how far off it is and what mends it." src="docs/pictures/audit-few-light.svg">
</picture>

It opens the page in the Chrome on your computer, without a window, at a desk and on phones of three widths, light and dark, and goes through it as a person would. It names each fault, where it is, by how much, and what mends it. It speaks only of what it is sure of, and it sends nothing to anybody. [More of it](docs/audit.md): its rules, what a page can tell it, and how it stands in your CI.

## In an application of your own

- **Dark and light.** The parts follow your page: `data-theme`, the class `dark`, or, where it says neither, the page's own colours.
- **Beside Tailwind, or a reset.** The kit's styles stand in a cascade layer, `pop-ui`. What resets bare elements belongs in one before it.
- **Undo.** One `useHistory` for the whole editor: each part tells you once what a gesture came to, and that is one step.
- **With a coding agent.** [`llms.txt`](https://ui.poppp.design/llms.txt) has a line for every part, and every part's page is there as Markdown too: add `.md` to its address. [The rules for an agent](https://ui.poppp.design/agents) are one page to paste.

[In your application](docs/in-your-application.md) has each of these in full.

## What is not there yet

- **npm.** The package is attached to its [GitHub release](https://github.com/mikepro4/pop-ui/releases), and installs from there.
- **Runs on real phones, on Windows and with a screen reader.** Every page of the documentation is held to the audit in Chrome, and the editor of the picture opens in WebKit and Firefox too. More than that is not recorded.
- **The canvas in full.** Choosing by a marquee on the picture, guides that things hold to, and align and distribute are still to come. The [roadmap](ROADMAP.md) says what comes when, the [changelog](CHANGELOG.md) what is known to be missing.
- **Engines and content, on purpose.** POP UI is pure interface: it draws no film and holds no layouts, looks or effects.

## Working here

```sh
npm ci
npm ci --prefix site   # what the site alone is built with
npm run site           # writes the documentation to site/out
npm start              # serves it on port 4391
npm run examples       # builds the examples with the packed package, in new projects
```

What is written of each part stands beside its code (`src/react/dial.spec.ts` for the Dial): what it keeps to, its states, its keys, its API. Its page, the same page as Markdown, its line in `llms.txt` and its item in the registry are made from it. The site's typeface is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License 1.1, whose text goes out beside it (`/type/OFL.txt`); it is no part of the package, which ships no font.

- [CONTRIBUTING.md](CONTRIBUTING.md): how a change gets in, the sign-off, and the definition of done for a component.
- [AGENTS.md](AGENTS.md): the rules and contracts for coding agents, and for people.
- [ROADMAP.md](ROADMAP.md): the releases, 0.0 to 1.0. [CHANGELOG.md](CHANGELOG.md): what has changed.
- [SECURITY.md](SECURITY.md): how to report a security problem privately.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): the Contributor Covenant.

## Licence

POP UI is free to use under the [MIT licence](LICENSE). The names POP and POP UI, and POP's mark, are not covered by it: see [TRADEMARK.md](TRADEMARK.md).
