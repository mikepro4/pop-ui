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
- Inside the package, not exported yet (0.1): the pointer drag under the scrub and the track, measured in the element's own pixels at any scale, with pointer capture.
- The foundations' CSS in `src/styles/` (plain CSS in `@layer pop-ui`): tokens in three tiers with a dark theme by default and a light one under `data-theme="light"`; three density scopes under `data-density` (compact, comfortable, touch; with none set, the pointer decides); the base (box sizing, the one focus rule, superellipse corners with their fallback, true circles, type roles, kind hues, cursors during a gesture); scrollbars for Windows and Linux only; `os.ts`, the head script that marks `<html data-os>` before the first paint; `tokens.ts`, every token's name. Tests read the CSS and check every ink's contrast in both themes and all three scopes.
- In the dark theme, `--pu-key-mark` (the key's diamond) is a role of its own, no longer read from `--pu-key`: setting `--pu-key` alone recolours keyed words but not the diamond; set both.
