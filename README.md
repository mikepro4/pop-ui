# POP UI

An open design system for building motion and design editors on the web.

POP UI is the interface of a professional motion tool, given away: the timeline, keyframes, easing and curve editors, layers, panels, an inspector's value rows, selection and handles on a canvas, menus, and the contracts that hold them together. It is made for a desk and for a phone. Anyone may use it to build an editor of their own. POP, a motion design tool, is built on it.

## Status

In design. There is nothing to install yet. Day 1 is in: the repository's rules, and a guard against private packages, shaders, pictures and secrets, which CI runs on every pull request and a pre-commit hook runs for those who switch it on. The code begins next, one pull request at a time, here in the open.

## What is coming

- Tokens, type and a compact density for tools, with a touch density for phones.
- The value contract: a value that scrubs, keys and undoes as one step.
- Time: a timeline with tracks, bars and keys, a curve editor and a library of easings, with a small model of keys and easing so that they work out of the box.
- Controls on the picture: selection, handles, and a control for combined gradients.
- Structure: a layers tree, panels that fold and resize, and a right-click menu for everything.
- Icons drawn for editors.
- Demos, a written spec for every component, and materials that make the system easy for coding agents to use.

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
