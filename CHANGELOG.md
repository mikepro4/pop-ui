# Changelog

Every change that matters to someone using POP UI, newest first. Until 1.0 a minor version may break things; each break is written here with what to change.

## Unreleased

### Added

- The time model, `src/time` (draft): keys on tracks and every kind of easing in one stored spelling (the words, cubic-bezier, spring, steps, curves through points of their own, and smooth runs through keys), the value, the speed and the held value at a moment, the 58 standard easing presets in 8 groups, a curve's feel, copying an easing as CSS (linear() for springs and curves), colours mixed in OKLab, the change format of keys with its undo, and a small clock. No dependencies and no React: it runs in a page, a worker and Node. With its tests.
- The repository's rules: the MIT licence, the terms for the name and the mark, how to contribute (sign-off, the definition of done, the rule for agents), how to report a security problem, the code of conduct, and AGENTS.md.
- The guard, run by CI from the base commit and by a pre-commit hook: it refuses packages of POP's private repository, shader source (GLSL, WGSL, HLSL), pictures, films and archives outside `docs/pictures/` (by name, by their first bytes, or as `data:` addresses), binary data, environment files and secrets, symbolic links and submodules. With its tests.
- CI (the guard over every file and over a pull request's changes, the sign-off of every commit, the type check, the tests), issue forms and a pull-request template.
- The roadmap of releases 0.0 to 1.0.
- The value contract in the React entry: `useValue`, a hook for a number that is scrubbed (1 step per 2 px, ⇧ ×10, ⌥ ×0.1), dragged along a track, stepped by keys and typed as a sum (`*2`, `+10`, `50%`, `500ms`), and reset; every gesture is many inputs and exactly one commit (`Commit<T>`: value, from, gesture, label), and Esc commits nothing. With `MessagesProvider` and `MESSAGES` for its words. React 19 is an optional peer dependency.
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
