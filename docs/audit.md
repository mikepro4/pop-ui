# The audit

The rules the parts of POP UI are made by can be asked of any page, whatever it is made with. With the page running, and the package installed (`--no` holds npx to what is installed: POP UI is not on npm's registry):

```sh
npx --no pop-ui audit http://localhost:3000
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="pictures/audit-dark.svg">
  <img alt="What the command says of a page with a fault of each kind: ten faults, the worst first, each with the place it is in, how far off it is and what mends it." src="pictures/audit-light.svg">
</picture>

## What it does

It opens the page in the Chrome that is on your computer, without a window, at a desk and at 360, 390 and 430 pixels wide, light and dark, and goes through it as a person would: it reads what is drawn, walks it with the Tab key, opens its menus, and makes a right click where a part says that it has a menu of its own. What it finds it says once, the worst first: what is wrong, where (a selector you can paste, and the words on it), by how much, and what mends it. It holds sizes and contrast to WCAG 2.2, and the kit's own parts to the density they stand in. Where a reset of your own takes something from the parts, it names the style and the file it is in, says what mends it, and looks at the rest with that done. It speaks only of what it is sure of, and says what it did not look at: what is in a frame, the menu of a link that leads elsewhere too, for the keyboard what lies behind a dialog that stands open, and the rest of a page where it was lost.

## Its rules

- `keyboard`: Tab goes through the whole page, and one always sees where it is
- `name`: every control has a name, a role, and its state or value
- `target`: what is pressed has room, and two that do different things do not touch
- `contrast`: words can be read: 4.5 to 1, or 3 to 1 where they are large
- `sideways`: the page is no wider than its window
- `menu`: a right click on a part with a menu of its own never opens the browser’s
- `styles`: what the page says of bare elements leaves the parts of POP UI as they are
- `option`: an option of a menu stands on one line
- `pill`: a word is in the middle of its pill
- `circle`: a circle is a true circle
- `edge`: no coloured line runs along one edge of a rounded shape

## What a page tells it

Two things a page has to tell it, for they cannot be seen from outside. What has a menu of its own on a right click says so with `data-menu-own`, and is then asked for it. What takes the nearest of several by its own code (points on a curve, keys in a lane) says how far each answers with `data-reach="44"`, across and down in pixels.

## Its options, and your CI

`pop-ui audit --help` lists the eleven rules and the options: `--only` and `--ignore` for rules and places, `--views`, `--all`, `--json` for a program, `--cookie` for a page behind a sign-in. It ends with 0 where nothing was found, 1 where something was, and 2 where it could not look, so it can stand in your CI. It adds no dependency. The audit itself sends nothing to anybody; the page asks for whatever it asks for. While it looks, the page, every frame in it and every tab it opens are kept from your clipboard, your printer, your files, your mail program and any other application, and such a tab is closed at once.

In this repository it is `npm run audit -- http://localhost:3000`.
