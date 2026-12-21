# POP UI

An open design system for building motion and design editors on the web.

POP UI is the interface of a professional motion tool, given away: the timeline, keyframes, easing and curve editors, layers, panels, an inspector's value rows, selection and handles on a canvas, menus, and the contracts that hold them together. It is made for a desk and for a phone. Anyone may use it to build an editor of their own. POP, a motion design tool, is built on it.

## Status

**0.0.1**, the first release. What it holds:

- **The foundations**: tokens in three tiers, a dark theme and a light one, three densities (compact, comfortable, touch) chosen by an attribute, the base, scrollbars for Windows and Linux. Plain CSS in `@layer pop-ui`.
- **The time model** (`/time`): keys on tracks, every kind of easing in one stored spelling, the value and the speed at a moment, 58 easing presets. No React, no dependency.
- **The value contract and the hooks of the motion core** (`/react`): `useValue`, for a number that is scrubbed, dragged, stepped by keys and typed as a sum (every gesture is many inputs and exactly one commit; Esc commits nothing); `usePointerDrag`, a drag measured in the element's own pixels; `useTrackpad`, pinch and two-finger pan; `useTouchView`, two fingers for the view; `useLongPress`, a finger or a pen held still as the right click; `useHistory`, one undo step a gesture with the platform's keys; and `MessagesProvider` with `MESSAGES` for their words.
- **The first parts, as drafts** (`/draft`): `Value`, `ValueRow` and `Keyframe`, the diamond. They work and are tested, and may change in any release.

Try it: the first page, "One drag, one step", is at [ui.poppp.design](https://ui.poppp.design). To build it yourself:

```sh
npm ci
npm run site     # writes the page to site/out
npm start        # serves site/out on port 4391
```

It is not on a registry yet. Each release's package is attached to its [GitHub release](https://github.com/mikepro4/pop-ui/releases), and installs from there:

```sh
npm install https://github.com/mikepro4/pop-ui/releases/download/v0.0.1/mikepro4-pop-ui-0.0.1.tgz
```

```tsx
import '@mikepro4/pop-ui/styles.css';
import { useState } from 'react';
import { useHistory } from '@mikepro4/pop-ui/react';
import { ValueRow } from '@mikepro4/pop-ui/draft';

export function Glow() {
  const [glow, setGlow] = useState(0.64);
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

What is not there yet: the parts are not at the definition of done (no dial in a sheet under a finger, a small menu instead of the full one, no page of docs per part, no audit), and there are no screenshots in real browsers in the tests. [CHANGELOG.md](CHANGELOG.md) says it all.

## What is coming

- The parts above at their definition of done, with a dial and a sheet for phones, and a page of docs for each.
- Time: a timeline with tracks, bars and keys, a curve editor and a library of easings, on the time model above.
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
