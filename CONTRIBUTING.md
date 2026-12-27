# Contributing to POP UI

Thank you for wanting to help. POP UI is a design system for motion and design editors: pure interface, and nothing else. This page says how a change gets in and what it must be to stay.

If you are an agent writing code here, read [AGENTS.md](AGENTS.md) first. Its rules hold for people too.

## The licence of what you give

What you contribute is given under the same licence as the rest: [MIT](LICENSE). There is no agreement to sign. Instead, every commit carries a `Signed-off-by` line, which says that you wrote the change, or otherwise have the right to give it under this licence, as set out in the [Developer Certificate of Origin](https://developercertificate.org/).

Add the line with `-s`:

```sh
git commit -s -m "A plain sentence that says what changed"
```

It reads `Signed-off-by: Your Name <your address>`, with the name and address from your git settings. CI checks every commit of a pull request for it. To sign commits already made: `git rebase --signoff main`, then push again.

The names "POP" and "POP UI" and POP's mark are not part of the licence: see [TRADEMARK.md](TRADEMARK.md).

## How a change gets in

1. **A branch.** Nobody pushes to `main`, the owner included. Make a branch for one change.
2. **The guard, before every push.** Switch the hook on once per checkout, then run the whole check:

   ```sh
   npm ci
   npm run hooks    # sets git's core.hooksPath to .githooks, so the guard reads each commit you make
   npm run check    # the guard over every file, the type check, the tests, the build
   ```

   Run the tests alone with `npm test`, or one file with `npm test -- <file>`; never with a bare `node --test`. When an assertion on a value too large to print fails (a DOM element, an event, a React element, a large object, a long string), Node prints both values in full and compares the printouts, with memory beyond its heap limit, gigabytes a second. `npm test` runs [scripts/test.mjs](scripts/test.mjs), which loads [scripts/bounded-assert.mjs](scripts/bounded-assert.mjs) into every test process: its equality functions (also on `new assert.Assert()` and `t.assert`), `throws` and `rejects` with an object to match, `fail` with two values, `ifError` and `match` then say one short line on such a value, with Node's own verdict, and `partialDeepStrictEqual` on a large value that is not a plain object or array fails with one line asking for its parts. The walk that decides "too large" counts values, depth, items, strings, symbol descriptions, keys, error messages and stacks, function and constructor names and `Symbol.toStringTag`, but it cannot foresee everything Node prints, and an `AssertionError` a test builds itself with large values is not bounded: the runner's caps catch what it misses, which is why they stay. It stops a test process that holds over 2,048 MB, or all of them together over three times that (never more than the memory there is) (`POP_UI_TEST_MEMORY_MB` and `POP_UI_TEST_TOTAL_MB` change the caps), and a sentinel stops the tests if the runner itself is killed. Compare elements with `same()` from `src/react/safe-assert.test-helper.ts`, `assert.ok(a === b)`, or one of their properties.

3. **A pull request** that fills in the template: what changed and why, the definition of done below as boxes, and what the guard printed.
4. **CI green.** Two jobs must pass. `check` runs the guard over the whole tree and over the files the pull request changes, checks every commit's sign-off, type-checks and runs the tests. `guard (base)` runs the guard and the sign-off check again, from the base branch's copy (see below).
5. **An independent reading.** Someone who did not write the change reads it before it is merged: a person, or a separate reviewing session that was not part of writing it. When the guard flagged anything along the way, the owner reads it too.

## What the guard refuses

This repository is public, and its history cannot be taken back. So the guard looks for these. CI runs it on every pull request, and a pull request whose `check` fails is not merged; the pre-commit hook runs it before each commit once you have switched the hook on. It finds what it knows how to look for, not everything: the independent reading is there for the rest.

- **A private package.** POP UI depends on nothing of POP's: no import, require or mention of a package from POP's private repository.
- **Shaders.** No GLSL, WGSL, HLSL or Metal, as a file (`.glsl`, `.vert`, `.frag`, `.wgsl`, `.hlsl`, `.metal`, `.spv`, `.shader` and the like) or as GLSL or WGSL source inside another file.
- **Pictures, films and archives** (`.png`, `.jpg`, `.webp`, `.avif`, `.gif`, `.ico`, `.psd`, `.ppm`, `.tga`, `.mp4`, `.mov`, `.webm`, `.zip` and the like, known by name or by their first bytes, and pictures written into text as `data:` addresses, plain, escaped or with HTML entities, or as base64) anywhere but `docs/pictures/`. Interface is drawn with CSS and SVG. A picture for the docs goes into `docs/pictures/`, is named in the pull request, and carries its own notice there: it is not under the MIT licence unless it says so.
- **Binary data** outside `docs/pictures/`: only valid UTF-8 text belongs in the code and the docs.
- **Secrets.** Environment files, private keys, access tokens (API keys, web tokens, bearer tokens), and addresses with a password in them.
- **Links and submodules.** Symbolic links are refused (they can point outside the repository), and so are submodules.

The guard is [scripts/guard.mjs](scripts/guard.mjs), with no dependency; its tests are beside it. CI runs the copy from the pull request's base, so a change to the guard is read by the guard it replaces. If it refuses something it should not, say so in the pull request rather than working around it.

### The check a pull request cannot edit

`check` runs from [ci.yml](.github/workflows/ci.yml), and GitHub runs a pull request's own copy of that file: a pull request could edit it and switch its own guard off. So a second job, `guard (base)` in [guard-base.yml](.github/workflows/guard-base.yml), runs on `pull_request_target`, for which GitHub takes the workflow from the base branch, not from the pull request. It never checks out, installs or runs anything from the pull request: it checks out the base branch, fetches the pull request's commits as git objects, and the base's guard reads their files from git (`--tree` over every file of the head, `--diff` over the files changed), then the base's sign-off check reads their messages. A change to ci.yml, to guard-base.yml or to the guard is therefore read by this base check as it stood before the change. Both jobs are required.

## The definition of done for a component

A component may be merged before it is done; it then lives in a draft entry point that may change in any release (see the promises below). It joins the public API when all of these hold:

1. Every state is drawn, each with exactly one look.
2. It can be used completely from the keyboard, and it opens its own menu on a right click, on Shift+F10 and on a long press.
3. Assistive technology hears its name, its role and its value, with the unit.
4. It works compact and comfortable at a desk; and under the touch density, or in a form made for phones, or with a written reason why it has none.
5. It fits at 360, 390 and 430 pixels wide, upright and turned.
6. On Windows and Linux its scrollbars and its key hints are right.
7. It keeps the craft rules: targets never touch; nothing moves under the pointer; circles are true circles; no coloured line runs along one edge of a rounded shape; a word sits in the middle of its pill; every menu option fits on one line.
8. Its API is documented, it has a written spec (`<part>.spec.ts`, beside its code), and a page of the docs shows it live.
9. Every state has a render test, and the audit finds nothing on its page (`npm run site`, then `npm run audit:docs -- /components/<part>`).
10. It is used in at least one real editor.

What of this a tool can tell, the audit tells: `npm run audit:docs` opens every page of the built site at a desk and at 360, 390 and 430 pixels wide, light and dark, and CI runs it on every pull request. It looks for eleven things: the keyboard stuck or nowhere to be seen, a control with no name, role or value, a page that scrolls sideways, words too pale for their size, targets that are too small or touch, a right click that brings the browser's menu over a part with its own, an option on two lines, a word out of the middle of its pill, a circle that is not one, a coloured line along one edge of a rounded shape, and a style of the page's own that takes something from the parts. It says nothing it is not sure of: where it is silent, the point is still yours to look at. Where it speaks and is wrong, the rule is mended, never passed over. A rule is a file in `src/audit/rules`, with a real fault of its kind in `src/audit/fixtures/faults.html`, the same page mended in `clean.html`, and what only looks like the fault in `alike.html`.

Render tests in real browsers are not built yet; until they are, say in the pull request how the states were looked at.

## Promises about the API

- **The draft entry point:** no promise. It may change in any release; pin an exact version if you use it.
- **0.x releases:** a minor version may break things. Every break is in [CHANGELOG.md](CHANGELOG.md) with what to change, and with a codemod where the change is mechanical.
- **Deprecation:** a deprecated prop keeps working for one minor version and warns once in development.
- **From 1.0:** semantic versioning. No break without a major version; a major version at most once a year; the previous major gets fixes for six months.

What is planned, release by release, is in [ROADMAP.md](ROADMAP.md).

## Issues

Use the forms: a bug, or a part you need. For a security problem, do not open an issue: see [SECURITY.md](SECURITY.md).

Everyone taking part holds to the [code of conduct](CODE_OF_CONDUCT.md).
