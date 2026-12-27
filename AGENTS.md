# AGENTS.md

For coding agents working in this repository. Read this before writing anything. It holds for people too.

POP UI is a design system for motion and design editors: the timeline, keys and easing, values that scrub, panels, layers, selection on a canvas, menus, and the contracts that hold them together. It is pure interface. The rendering engines, the content and the data of any product built on it, POP included, are not part of it.

This repository is public, and its history cannot be taken back.

## The rule for agents

1. **Work from this checkout alone.** Write POP UI only from a session whose working folder is this repository. Never write it from a session that is also changing POP or any other product.
2. **Write anew.** Work from the specs and the intent of a part: read what it must do, then write it yourself. Never copy code, comments or tests from another repository into this one.
3. **Name nothing after a product's content.** No engine, effect, look, preset, layout, customer or data set of POP's, or of anyone's. Demos use plain words (Glow, Size, Title) and pictures POP UI draws itself.
4. **No pictures made by a product.** Nothing rendered by POP goes into the package or the code. A picture the docs truly need goes into `docs/pictures/` and is named in the pull request.
5. **Run the guard before every push** (`npm run check`), and say in the pull request that it ran and what it printed.
6. **When in doubt, leave it out.** If you cannot tell whether something is pure interface or a product's own work, it is the product's: leave it out and ask.

## The contracts

- **A gesture is many inputs and exactly one commit.** While a value is dragged, typed or scrubbed, each change is an input: draw it, nothing more. When the gesture ends, it commits once: that is what is stored, undone as one step and sent. Esc cancels: it commits nothing and puts the value back where it was.
- **Density is an attribute.** `data-density="compact | comfortable | touch"` on any element sets the sizes of everything inside it. With none set, the default follows the pointer (coarse means touch).
- **No size props.** A component never takes a `size` or density prop. Its measures come from the density scope it sits in, and every part has a measure in all three.
- **Themes are an attribute too.** `data-theme`, `dark` or `light`, on any element; the class `dark` is heard as well. A page that says neither is looked at (`src/react/page-theme.ts`): a part never asks for a theme by a prop, and never draws in one that its page is not in. A part with words has that from `useMessages`; one with none calls `usePageTheme()`.
- **Plain CSS in `@layer pop-ui`.** Native nesting and custom properties, in the layers `reset`, `tokens`, `base` and `components` inside `pop-ui`. Tokens are prefixed `--pu-`: raw values, then roles, then a component's own. No Sass, no CSS-in-JS, nothing to configure to get the look.
- **`:hover` is a pointer's.** Write it plainly: the build holds it to `(any-hover: hover)`, so that nothing stays lit where a finger has tapped (`scripts/styles/hover.mjs`). What only a pointer brings out has another way under a finger.
- **Zero runtime dependencies.** React 19 or later is an optional peer: the time model (keys and easing) works without React, in Node and in a page.
- **Every interactive component is a client component** and starts with `"use client"`. Tokens, icons and the time model work on the server. A part renders on the server to the same markup as its first render in the browser.
- **Built file by file.** TypeScript writes one `.js` and one `.d.ts` per source file, never a bundle, so `"use client"` survives at the head of each file.

## What is written of a part

Each part has a spec beside its code, `<part>.spec.ts` (its type is `src/spec.ts`), and it is the one source of what is said of the part: its page on the site, the page's Markdown twin and its line in `llms.txt` are made from it. It never goes into the package. Where the code and the spec disagree the code is right, and the spec is mended in the same pull request: `npm run test:dist` holds every name the package gives, every declaration in `api` with its comments, and every token to the built code; `npm test` compiles every example, holds the keys told to the keys heard (the exceptions, each with its reason, are in `site/src/keys-told.ts`), and refuses words no page may hold (`site/src/truth.test.ts`). Whether a sentence is true is yours to read. `npm run build && npm run specs` writes the declarations that changed into the specs; what the change means for the rest of a spec is yours to write. What an application must get right is said in the doc comment of the thing itself, so that a page says it too. Every part has a stage, `site/stages/<part>.tsx`, and is live on its page with a control for each of its props; a part that shows nothing by itself has instead one sentence in `SEEN` (`site/stages.mjs`) that says where it is seen, and the build and the tests refuse a part with neither. It hangs on the wall of parts too (`/components`): its line in `site/src/wall-tiles.ts` says how wide, and in one sentence what a hand does with it and what answers. A stage is the code a reader copies, and a prop the part gains asks there for its control when the site is built or tested. The pages beside the parts' are made the same way: the foundations from the stylesheets (a new token shows itself under the part its name begins with; one of no part stops the build until `site/src/foundations.ts` says where it stands), the changelog from `CHANGELOG.md`, the contracts from `site/src/contracts.ts`, whose rules of typing are the README's.

## The craft rules

- Targets never touch, and nothing moves under the pointer: a control stands where it stood in all its states.
- Every icon button has a name and a tooltip with its key.
- A right click opens a menu written for the thing under it, never the browser's.
- Every menu option fits on one line; a menu is as wide as its longest line.
- Icons are drawn on a 16 px grid and shown at the size they were drawn.
- A circle is a true circle. No coloured line along one edge of a rounded shape.
- Fit at 360, 390 and 430 pixels wide.

`npm run audit -- <address>` looks at a running page for what of these a tool can tell, and `npm run audit:docs` at every page of the built site. Run it on what you made before you say it is done: each line it prints says what is wrong, where, by how much and what mends it.

## Commands

Node 24.

```sh
npm ci            # install
npm run hooks     # once per checkout: the guard reads each commit you make
npm run check     # the guard over every file, the type check, the tests
npm run guard     # the guard over the staged files only
npm test          # the tests alone; npm test -- <file> for one file
npm run site      # the site, into site/out (npm ci --prefix site once before)
npm run audit -- http://localhost:3000        # the craft rules, on any page that is running
npm run audit:docs -- /components/menu        # the same on pages of the built site; with none named, on all
```

Run tests with `npm test` or `npm test -- <file>`, never a bare `node --test`. A failed assertion on a value too large to print (a DOM element, an event, a React element, a large object, a long string) makes Node print both values in full and compare the printouts, with memory beyond its heap limit: gigabytes a second. The runner, `scripts/test.mjs`, loads `scripts/bounded-assert.mjs` into every test process. There the equality functions of `node:assert` and `node:assert/strict` (`equal` to `partialDeepStrictEqual`), `throws` and `rejects` with an object to match, `fail` with two values, `ifError` and `match`, also on `new assert.Assert()` and `t.assert`, say one short line when a value is too large, with Node's own verdict; `partialDeepStrictEqual` on a large value that is not a plain object or array fails with one line instead (assert on its parts). The walk that decides "too large" counts values, depth, items, strings, symbol descriptions, keys, error messages and stacks, function and constructor names and `Symbol.toStringTag`; it cannot foresee everything Node prints, and an `AssertionError` that a test builds itself with large `actual` and `expected` is not bounded. The runner's caps catch what it misses, which is why they stay. The runner stops any test process over 2,048 MB, or all of them together over three times that (never more than the memory there is) (`POP_UI_TEST_MEMORY_MB` and `POP_UI_TEST_TOTAL_MB` change the caps), and its group even if the runner itself is killed. Still compare elements with `same()` from `src/react/safe-assert.test-helper.ts`, `assert.ok(a === b)`, or a property (an id, a tag name).

A change goes in by a branch and a pull request, never a push to `main`; every commit signed off with `git commit -s`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the definition of done.
