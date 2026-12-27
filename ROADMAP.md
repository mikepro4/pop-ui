# Roadmap

POP UI is built in the open, release by release. Each release says what it ships and how we will know it works. There are no dates here: a release is ready when its proof holds. The newest is 0.2.0; what a release has held to, and what it still owes, is said under it.

Parts are used by POP's own editor as soon as they are merged, from a draft entry point that may change at any time. A release is the public promise that follows: those parts at the [definition of done](CONTRIBUTING.md#the-definition-of-done-for-a-component), with an API that keeps the promises in CONTRIBUTING.md. Much of 0.3 to 0.5 can be tried as drafts already: the table in the [README](README.md#what-is-in-it) says which parts.

## 0.0: The first commit

In 0.0.1: the rules of the repository and the guard; the tokens and the three densities in plain CSS; the model of keys and easing, with no React and no dependency; the value contract (`useValue`), the value and its row, the key diamond; one live page; a release that attaches a tarball.

**Proof:** the time model gives the same values as POP's own player for every easing POP stores; on the live page, a value row scrubs, keys and undoes as one step.

## 0.1: Time and light (the launch)

The motion core. Foundations, icons drawn for editors, the hooks. Buttons, values and their rows, the key diamond, a dial. The easing family: an easing's picture and its row, a library of easings that copies them as CSS, a Bézier pad, a curve editor. The timeline with tracks, bars, keys, a ruler, a playhead, transport and a key's popover. A frame with its handles. A control for combined gradients of light, with a plain renderer of its own. Panels, sections, menus, popovers and tooltips. A sheet for phones and the safe areas. Specs, llms.txt and AGENTS.md; four demos.

**Proof:** the timeline-and-curves demo runs from the released package in a fresh Next.js project and a fresh Vite project; the audit finds nothing on any docs page at a desk and at 360, 390 and 430 wide; the phone parts are measured on a real iPhone and a mid-range Android; an agent given only the public materials builds the timeline recipe and passes the audit.

**Held** since 0.2.0: the demo from the released package in both, by the editor in one file, and the audit over every page of the documentation. **Owed:** the runs on real phones, the build by an agent, and more demos.

## 0.2: The editor's frame

The editor's shell, panel groups with edges and rails, tabs. A context menu with a registry, dialogs, toasts with Undo, key hints. The view, selection, the hit-test interface, typing in place. Layers and their rows, virtualised. A phone's tab bar and tool rail. The remaining values: angle, pair, range, switch, segmented, select, fields. The audit as a command. A registry in shadcn's format.

**Proof:** a small motion editor written in one file runs from the released package; a right-click check finds nothing unanswered in the docs.

**Held** in 0.2.0: the editor is [one file](examples/one-file-editor/editor.tsx). `npm run examples -- --audit` packs the package as a release does, builds the file with it in a new Vite project and a new Next.js one, opens both, and has the package's own audit go through them. The audit opens every page of the documentation too, and makes a right click on every part that says it has a menu of its own: it finds nothing. Both run on every pull request. **Owed:** a rule of the audit that turns a wheel over every box that scrolls and names those that stop it, and the line and the handles of a `SelectionBox` on whole pixels at every zoom.

## 0.3: The canvas in full, presence, choosing by looking

Marquee selection, turning, snapping and guides, rulers, align and distribute, the outline on deep hover, frame tools, drop to add; the pointer's cursors. A top bar, the inspector's housing, side navigation and a layers rail. A command palette; a table and a sheet of keys. Chips and list items. Presence: other people's cursors and selections. Tiles, cards and a library browser. A chat family for editors that talk. Empty states, scrollbars, shape glyphs.

**Proof:** a design-tool recipe (a canvas, layers, an inspector) built from POP UI alone.

## 0.4: Time in full

Scenes and acts, a minimap, markers and a work area, beats, the curves view, a spring pad, a stagger pad, the transition lane.

**Proof:** the timeline draws a long film (dozens of scenes, more than a thousand layers) at 60 frames a second while scrubbing, at a desk and on a mid-range Android phone.

## 0.5: Colour, pictures and type

Swatches, a colour picker, gradient stops, colour values, palettes. A picture field and a focus point. A font picker and style tiles. Labels and buttons with editable looks, and shadow lists. Every word replaceable; a decision on right-to-left.

**Proof:** no browser colour picker opens anywhere in a real editor built on it; changing a named colour moves every value linked to it.

## 1.0: Stable

No new families. The API held unchanged for two minor releases; a manual pass with VoiceOver on macOS and iOS and with NVDA; complete docs; POP's own editor built entirely on POP UI.

**Proof:** a published promise of what 1.0 keeps, and an editor that imports its interface from nowhere else.
