## What and why

<!-- What this changes, and why. One change per pull request. -->

## The guard ran

<!-- Paste what `npm run check` printed, and say what the guard found, if anything. -->

```
(output)
```

## The definition of done

<!-- For a component joining the public API. Tick what holds; for a point not yet checkable by a tool, say how it was checked. Leave this out for a change that adds no component. -->

- [ ] Every state is drawn, each with exactly one look
- [ ] Usable completely from the keyboard; its menu opens on a right click, Shift+F10 and a long press
- [ ] Assistive technology hears its name, role and value with the unit
- [ ] Compact and comfortable at a desk; touch density, a phone form, or a written reason for none
- [ ] Fits at 360, 390 and 430 wide, upright and turned
- [ ] Scrollbars and key hints right on Windows and Linux
- [ ] The craft rules: targets never touch, nothing moves under the pointer, true circles, no line along one edge of a rounded shape, words centred in their pills, menu options on one line
- [ ] A documented API, a written spec, a live docs page
- [ ] A render test of every state; the audit finds nothing on its page (`npm run audit:docs -- /components/<part>`)
- [ ] Used in at least one real editor

## Before merging

- [ ] Every commit is signed off (`git commit -s`)
- [ ] No picture or film outside `docs/pictures/` (any picture added there is named here)
- [ ] Nothing here is a product's content: no engine, effect, look, preset, layout or data
- [ ] Read by someone who did not write it
