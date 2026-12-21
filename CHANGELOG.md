# Changelog

Every change that matters to someone using POP UI, newest first. Until 1.0 a minor version may break things; each break is written here with what to change.

## 0.0.1 (2026-12-21)

The first release: the foundations, the time model, the value contract, the hooks of the motion core, and the first three parts as drafts. Its package is attached to the GitHub release of the tag `v0.0.1`; it is not on a registry yet. Try it on the first page at ui.poppp.design, or build that page yourself with `npm run site` (it is written to `site/out`).

### Not there yet

- Value, ValueRow and the keyframe diamond are **drafts** (`@mikepro4/pop-ui/draft`): they work and are tested, and may change in any release. They are not yet at the definition of done: under a finger a row's tap does not open a dial in a sheet (the Dial and the Sheet come in 0.1), their menu is the small one below and not the full Menu (no submenus, no sheet of lines on a phone), their tooltip is CSS alone, the field of a Value used alone opens the value's menu rather than a menu of cut, copy and paste, there is no docs page for each part, no audit, and they are not yet used in a real editor.
- The render tests read markup, roles and names over a small DOM, and the stylesheets as text. Screenshots in real browsers (Firefox's corners included) and an accessibility audit come with the audit's tools.
- Sizes are measured, not yet held: the budgets are set from this first build and checked in CI from 0.1.

### Added

- The first page, "One drag, one step" (`site/`): a value row moves a dot along an eased key, and the page counts the inputs and the commits, with undo and redo. Written on the server when the site is built and taken over in the browser; dark by default, light by a switch; at a desk and at 390 px wide. Kept out of search results until the documentation is launched.
- The package build: TypeScript writes one `.js` and one `.d.ts` per source file into `dist/` (never a bundle, so `"use client"` stays at the head of every client file) and the stylesheets are copied as they are. Entry points: `./time`, `./react`, `./draft`, `./styles.css`, `./styles/*.css` (one sheet at a time), `./styles/os` and `./styles/tokens`. React and React DOM are optional peers. `npm run check` also builds and checks `dist/`.
- A release workflow: a tag `v*` runs the check, packs the package and attaches the tarball to a GitHub release of the tag (a prerelease when the tag has a hyphen).
- `Value` (draft): a number as a field (a letter or an icon inside it scrubs it) or a track (drag anywhere along it), with every state on its root as `data-state` (rest, dragging, scrubbing, disabled, mixed, keyed, between, error, loading; hover, pressed and focus are drawn from the pointer and the keyboard), the slider or spinbutton role, the value said with its unit's name, controlled or uncontrolled (`defaultValue`), a disabled reason that stays focusable, and a menu (reset, copy and paste the number) by a right click, Shift+F10, the Menu key or a long press. During a gesture the number and the fill are written by ref; React draws at its start and its end.
- `ValueRow` and `ValueRow.Custom` (draft): one row for every value. The name scrubs, resets on a double-click, and opens the value's menu (reset, add or delete a keyframe with K, copy, paste); K keys the value under the pointer or on the focused track; a chain when it follows a variable; the key slot's column kept on every row; the name 96 px wide once the row is 320 px wide. Its description says its sentence, the key state, the link and whether it changed.
- `Keyframe`, the diamond (draft): none, some and here told by shape (an outline, a dot, filled), one `onToggle` a press, ↵ and Space that go no further, its own menu, and a render prop.
- New words in `MESSAGES`: `keyHere`, `changed`, `menuOf`.
- New tokens: `--pu-value-height` (a value alone: 24, 32 or 44 px), `--pu-row-name-weight`, `--pu-row-key-idle` (how much an empty diamond shows at rest in a row), and two switches of display, `--pu-touch-only` and `--pu-desk-only`.
- `useValue` also returns `dragging` (a track drag past its slop), takes `draw(value, written)` for a part that writes the number by ref, and `set(value, label, kind)` takes the kind of its gesture ("menu" for a menu's line).

### Changed

- `--pu-row-key`, `--pu-row-gap`, `--pu-row-inset`, `--pu-value-prefix` and `--pu-value-pad` are now set by each density scope (`scopes.css`) instead of once in `tokens.css`: under touch the key slot is 44 px, the gap 8, the inset 16. Set them on a scope, or on a part, to change them.
- A drag that starts while a held key or a typed step is still live ends that gesture first, as its own commit, and starts from the value it left: the key's release no longer writes over the drag.
- A release found by a move with no button held ends the drag at the last point it was given, not where the late move found the mouse.
- A value prop that is not a finite number sends no input during a scrub.
- A focused field whose value is changed from outside (an undo) starts its typing again from that value.
- The live region is emptied before the same words are written again, so they are heard twice.
- The guard refuses a path with a control character, and prints every path quoted and escaped.

### Also in this release (merged before the parts)

- The time model, `src/time` (draft): keys on tracks and every kind of easing in one stored spelling (the words, cubic-bezier, spring, steps, curves through points of their own, and smooth runs through keys), the value, the speed and the held value at a moment, the 58 standard easing presets in 8 groups, a curve's feel, copying an easing as CSS (linear() for springs and curves), colours mixed in OKLab, the change format of keys with its undo, and a small clock. No dependencies and no React: it runs in a page, a worker and Node. With its tests.
- The repository's rules: the MIT licence, the terms for the name and the mark, how to contribute (sign-off, the definition of done, the rule for agents), how to report a security problem, the code of conduct, and AGENTS.md.
- The guard, run by CI from the base commit and by a pre-commit hook: it refuses packages of POP's private repository, shader source (GLSL, WGSL, HLSL), pictures, films and archives outside `docs/pictures/` (by name, by their first bytes, or as `data:` addresses), binary data, environment files and secrets, symbolic links and submodules. With its tests.
- CI (the guard over every file and over a pull request's changes, the sign-off of every commit, the type check, the tests), issue forms and a pull-request template.
- The roadmap of releases 0.0 to 1.0.
- The value contract in the React entry: `useValue`, a hook for a number that is scrubbed (1 step per 2 px, ⇧ ×10, ⌥ ×0.1), dragged along a track, stepped by keys and typed as a sum (`*2`, `+10`, `50%`, `500ms`), and reset; every gesture is many inputs and exactly one commit (`Commit<T>`: value, from, gesture, label), and Esc commits nothing. With `MessagesProvider` and `MESSAGES` for its words. React 19 is an optional peer dependency.
- Inside the package, not exported yet (0.1): used by the drafts, a small menu opened at a point or at a part (arrows, Home, End, typeahead, Esc, focus given back) and a tooltip in CSS alone.
- The foundations' CSS in `src/styles/` (plain CSS in `@layer pop-ui`): tokens in three tiers with a dark theme by default and a light one under `data-theme="light"`; three density scopes under `data-density` (compact, comfortable, touch; with none set, the pointer decides); the base (box sizing, the one focus rule, superellipse corners with their fallback, true circles, type roles, kind hues, cursors during a gesture); scrollbars for Windows and Linux only; `os.ts`, the head script that marks `<html data-os>` before the first paint; `tokens.ts`, every token's name. Tests read the CSS and check every ink's contrast in both themes and all three scopes.
- In the dark theme, `--pu-key-mark` (the key's diamond) is a role of its own, no longer read from `--pu-key`: setting `--pu-key` alone recolours keyed words but not the diamond; set both.
- The hooks of the motion core in the React entry (0.1):
  - `usePointerDrag`, exported: a drag measured in the element's own pixels at any scale, with a slop, pointer capture, ⇧ ⌥ ⌃ ⌘ read on every move, Esc and a lost pointer as a cancel, and at most one move a frame outside React. New: `afterHold`, so that under touch a drag waits for a long press to lift the thing; its element keeps `touch-action: pan-y`, so a swipe before the hold scrolls the list.
  - `useTrackpad`: a pinch zooms about the fingers (a Control-wheel in Chrome and Firefox, gesture events in Safari, ⌘ with a mouse wheel), two fingers sideways pan, a sideways swipe with nowhere to go is never the browser's Back (the area and the scroller get `overscroll-behavior-x: none` while the hook holds them), and `onEnd` comes 180 ms after the last zoom.
  - `useTouchView`: two fingers are the view (a pinch zooms about their middle and pans at once, a turn is ignored), one finger stays the thing's; a double tap (two taps within 24 px, the second pressed within 300 ms of the first's release) and a long press are told; the outer 16 px of the screen are the system's.
  - `useLongPress`: a finger or a pen held still 450 ms is the right click, and a right click calls the same handler; Android's own long-press menu is joined; the click after a hold is stopped once; with `onLift`, a hold lifts the thing, a carry belongs to the drag (and is never taken as a scroll) and a still release opens the menu.
  - `useHistory`: an undo stack of commits, one step a gesture (commits of one gesture join), each named; `record(commit, apply)`; ⌘ Z and ⇧ ⌘ Z (Ctrl Z, Ctrl ⇧ Z and Ctrl Y on Windows and Linux) on the document or inside an element, left to a text field that has something of its own to undo; "Undo Glow" said in a live region.

### Known issues

- The warnings meant for development (a drag's touch-action, a long press's text selection, a touch view's touch-action) look for `process.env.NODE_ENV`, so they never show in a browser build that does not define `process` (Vite, esbuild). The same check is used across the repository and will be changed once, everywhere.
