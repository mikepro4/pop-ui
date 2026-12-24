import type { Spec } from '../spec.ts';

export const SPEC: Spec = {
  name: 'ColourPicker',
  family: 'colour',
  release: '0.5',
  entry: '/draft',
  exports: [
    'ColourPicker',
    'LinkedColour',
    'ColourMessages',
    'ColourPickerProps',
    'Rgba',
    'Oklab',
    'Oklch',
    'Hsv',
    'parseColour',
    'toHex',
    'toOklab',
    'fromOklab',
    'toOklch',
    'fromOklch',
    'inGamut',
    'toGamut',
    'mostChroma',
    'toHsv',
    'fromHsv',
    'contrast',
    'ColourOffers',
    'PickFromScreen',
    'COLOUR_MESSAGES',
  ],
  purpose: 'The one colour picker, never the browser’s: the consumer’s named colours first, then the colours in use and the recent, a field of strength and light with a hue strip (the regular picker everyone knows), opacity, the code typed in any common spelling, the eyedropper, and the exact numbers in OKLCH. A popover at a desk; on a phone a sheet that has both the regular field and three Dials whose scales are drawn in the colours they lead to.',
  anatomy: [
    { part: 'Surface', measure: 'Popover’s: radius 12, the raised ground, 8 px inset, 240 px wide; 8 px between its parts', note: 'Touch: a sheet fitted to its content' },
    { part: 'Named colours', measure: 'Each group of the palette under its name (11 px weight 500, ink 3): swatches of 24 px, true circles, 8 apart, wrapping; then “In use” (the consumer’s) and “Recent” (the last 8 kept, newest first). Both are as they were when the picker opened: nothing moves under the pointer' },
    { part: 'Field', measure: '224 × 132 px, radius 7: across the strength (HSV saturation) from 0 to 1, up the light (HSV value); painted as two layers over the hue; a puck of 14 px (a true circle) with a 1.5 px white ring and a 1 px dark ring outside it so it reads on any colour' },
    { part: 'Hue strip', measure: '224 × 12 px drawn, 24 px to hit, radius 6: the whole round of hues painted; a 14 px thumb, a true circle with the same two rings' },
    { part: 'Opacity strip', measure: 'With alpha: the same strip, the colour from clear to whole over the checker' },
    { part: 'Code row', measure: 'The colour now (a 24 px swatch, the colour before beside it when changed), the code (a 24 px TextField: hex in capitals, 7 or 9 characters), the eyedropper (a 24 px IconButton, I) where there is a way to pick; a line under it is kept for what is said of the code' },
    { part: 'Numbers', measure: 'Three Values a third of the width each, 6 apart: L (0 to 100%), C (0 to 0.4, brought inside the screen’s range), H (0 to 360°) with their letters as prefixes; with alpha a fourth, A, the opacity in %, and they stand two to a line', note: 'Touch: the Dials take their place' },
    { part: 'Touch', measure: 'A sheet: the named colours as 44 px circles 8 apart; the field the sheet’s width and 180 px tall, the loupe’s middle 84 px above the finger; the hue strip (and with alpha the opacity’s) 44 px tall; three Dials, Hue, Strength and Light, each scale drawn in the colours it leads to; the code as a 52 px row' },
  ],
  api: `import type { JSX } from 'react';
// Commit: see useValue.
// Align, Anchor, Side: see Menu.
// PaletteColour: see Palette.

export function ColourPicker(props: ColourPickerProps): JSX.Element | null;

/** A colour as a value: its colour (#rrggbb, or #rrggbbaa when not opaque) and, when it follows one, the named colour's id. */
export type LinkedColour = {
  value: string;
  link?: string;
};

export type ColourMessages = {
  /** The picker's name, and what a change of a colour is called where nothing else names it. */
  colour: string;
  code: string;
  pickFromScreen: string;
  /** Said when the key that picks from the screen is pressed where nothing can. */
  cannotPick: string;
  inUse: string;
  recent: string;
  /** The heading of named colours that are in no group. */
  palette: string;
  /** The field's name, and its two values'. */
  strengthAndLight: string;
  strength: string;
  light: string;
  hue: string;
  opacity: string;
  lightness: string;
  chroma: string;
  /** The colour as it was when the picker opened. */
  before: string;
  notAColour: string;
  /** Shown and said when a colour was asked for past what a screen shows. */
  broughtIn: string;
  /** A named colour chosen, as a history names it. */
  link: (name: string) => string;
  unlink: string;
  copyColour: string;
  pasteColour: string;
  /** What a reader hears of a colour once it is changed: its code, its name if it follows one, its description. */
  said: (code: string, name: string | null, described: string) => string;
  /** A colour in plain words, from its OKLCH: lightness 0 to 1, chroma, hue in degrees. */
  describe: (lightness: number, chroma: number, hue: number) => string;
  /** A stop, as a reader hears it: "Colour 2 of 3: Lagoon, #3CB4C8, at 50%". */
  stop: (n: number, count: number, colour: string, at: string) => string;
  /** The chosen stop's row, and its colour's field: "Colour 2". */
  stopName: (n: number) => string;
  /** The field of a stop's place. */
  stopPlace: string;
  /** What a history calls each change; the first is a line of the menu too. */
  addStop: string;
  moveStop: string;
  changeStop: string;
  removeStop: string;
  /** Lines of the menu, and what a history calls them. */
  evenStops: string;
  reverseStops: string;
  fewerStops: string;
  /** Beside "Fewer colours": from how many to how many. */
  fewerFromTo: (from: number, to: number) => string;
  copyStops: string;
  pasteStops: string;
  /** The button of the menu. */
  moreStops: (label: string) => string;
  /** Said after a change of one stop: "Move colour, 2 of 3 at 46%". */
  stopSaid: (change: string, n: number, count: number, at: string) => string;
  /** Said after a change of the whole: "Reverse the order, 3 colours". */
  stopsSaid: (change: string, count: number) => string;
  /** Said once a stop is taken away; \`undo\`, what taking it back is called: "Colour 2 taken away. Undo Remove colour brings it
   *  back". Say your own where yours cannot be undone. */
  stopTaken: (n: number, undo: string) => string;
  /** Why no stop is added, and why none is taken away. */
  stopsFull: (most: number) => string;
  noRoomForStop: string;
  twoStopsLeast: string;
  /** Said of a pasted text that holds no two colours. */
  noColours: string;
  /** Under the bar of a sequence read round a loop. */
  loopCloses: string;
};

export type ColourPickerProps = ColourOffers & {
  value: LinkedColour;
  onInput?(value: LinkedColour, gesture: string): void;
  onCommit(c: Commit<LinkedColour>): void;
  onCancel?(from: LinkedColour, gesture: string): void;
  open: boolean;
  onOpenChange(open: boolean): void;
  anchor?: Anchor;
  side?: Side;
  align?: Align;
  /** Drawn in place, not in a popover: for a panel of its own. */
  inline?: boolean;
  /** Its accessible name, and what its commits are called. Default messages.colour.colour. */
  label?: string;
};

/** Red, green and blue from 0 to 255, alpha from 0 to 1. */
export type Rgba = {
  r: number;
  g: number;
  b: number;
  a: number;
};

/** Lightness from 0 to 1, then the two opposing axes (green to red, blue to yellow). */
export type Oklab = readonly [l: number, a: number, b: number];

/** Lightness 0 to 1, chroma 0 and up, hue in degrees. */
export type Oklch = readonly [l: number, c: number, h: number];

/** Hue in degrees, strength and light from 0 to 1 (HSV). */
export type Hsv = readonly [h: number, s: number, v: number];

/** Hex of 3, 4, 6 or 8 digits (the # may be left out), rgb(), hsl(), oklab() and oklch() in either spelling; anything
 *  else null. */
export function parseColour(text: string): Rgba | null;

/** #rrggbb in lower case, or #rrggbbaa when alpha is under 1. */
export function toHex(colour: Rgba): string;

export function toOklab(colour: Rgba): Oklab;

/** Each channel held to what a screen shows. (fromOklch brings the colour in by its chroma instead.) */
export function fromOklab(lab: Oklab, alpha?: number): Rgba;

/** A grey's hue is 0. */
export function toOklch(colour: Rgba): Oklch;

/** Brought inside what a screen shows first (toGamut). */
export function fromOklch(lch: Oklch, alpha?: number): Rgba;

/** Whether an sRGB screen shows it as it is. */
export function inGamut(lch: Oklch): boolean;

/** The colour of the same lightness and hue with the most chroma a screen shows, when it shows less than asked. */
export function toGamut(lch: Oklch): Oklch;

/** The most chroma a screen shows at a lightness and a hue. */
export function mostChroma(l: number, h: number): number;

/** A grey's hue is 0, and black's strength too. */
export function toHsv(colour: Rgba): Hsv;

export function fromHsv(hsv: Hsv, alpha?: number): Rgba;

/** WCAG contrast of two opaque colours, 1 to 21. */
export function contrast(a: Rgba, b: Rgba): number;

/** What a picker offers, wherever it is opened from. */
export type ColourOffers = {
  /** The consumer's named colours; default the PaletteProvider's. */
  palette?: readonly PaletteColour[] | undefined;
  /** Colours already in use near it: the consumer's. */
  used?: readonly string[] | undefined;
  /** The last colours kept, newest first; left out, those kept through every picker of the page since it was opened. */
  recent?: readonly string[] | undefined;
  /** Opacity shown and kept. Default false. */
  alpha?: boolean | undefined;
  /** Several things chosen, with different colours: a pick sets them all. */
  mixed?: boolean | undefined;
  /** Pick from the screen: default the browser's EyeDropper where there is one; the consumer's own (from its picture,
   *  given a signal aborted when the pick is given up), or false. */
  pickFromScreen?: PickFromScreen | undefined;
};

/** The consumer's way to pick (a colour as text, or null when given up), or false for none. \`signal\` is aborted when
 *  the pick is given up from here: take away what you drew for it. */
export type PickFromScreen = ((signal: AbortSignal) => Promise<string | null>) | false;

export const COLOUR_MESSAGES: ColourMessages;`,
  example: `function Fill() {
  const [open, setOpen] = useState(false);
  const [fill, setFill] = useState<LinkedColour>({ value: '#3cb4c8' });
  const field = useRef<HTMLButtonElement>(null);
  const history = useHistory({ keys: true });
  return (
    <div>
      <button ref={field} type="button" aria-label={'Fill, ' + fill.value} onClick={() => setOpen(true)}>
        <Swatch value={fill.value} label={fill.value} />
      </button>
      <ColourPicker open={open} onOpenChange={setOpen} anchor={field} value={fill} alpha
        onInput={setFill} onCancel={setFill}
        onCommit={(c) => { setFill(c.value); history.record(c, setFill); }} />
    </div>
  );
}`,
  contract: [
    'It never opens the browser’s colour picker (no input of type color anywhere).',
    'A press on a named colour commits { value, link: its id } at once (gesture "set:n", label messages.colour.link(name)); any other change (the field, the hue, opacity, the code, the numbers, the Dials, the eyedropper, a colour in use or a recent one) commits a colour without a link, called by `label`. A press on the colour it has already commits nothing.',
    'A gesture is its inputs, then one commit: a drag on the field or a strip gives onInput at most once a frame (its styles written outside React) and one onCommit on release; a number commits as a Value does, a Dial as a Dial. The code, a swatch and the eyedropper give no input, only the commit; the code’s comes on ↵ or on leaving the field. A gesture that comes back to where it began commits nothing and calls onCancel(from) if it had given an input, as Esc during a drag does.',
    'The field and the hue strip are HSV, the picker everyone knows, where every point is a colour the screen shows; the numbers and the phone’s Dials are OKLCH, where equal steps look equal. Every place is worked out from the colour; where the colour alone does not say (a grey has every hue, black every strength), the place it was reached from is kept, so that a strip or a Dial stays where it was put.',
    'Every colour is kept in sRGB. OKLCH asked past it is brought in by toGamut: the same lightness and hue, with the most chroma sRGB has there (found in 24 halvings), and the stored colour is the one shown. Where the numbers asked for it, messages.colour.broughtIn stands under the code for 2 s; oklab() and oklch() typed as the code are brought in without it. CSS’s color() (display-p3 and the rest) is not read as a colour.',
    'The phone’s Strength Dial runs from grey (0%) to the most chroma the screen shows at that lightness and hue (100%, mostChroma), so every place of the Dial is a colour that can be shown; Hue’s scale is painted with the whole round at this lightness and strength, Strength’s from grey to the full colour, Light’s from black through the colour to white, each painted with stops worked out by toGamut, through the Dial’s track.',
    'The code takes hex of 3, 4, 6 or 8 digits (the # may be left out), rgb(), hsl(), oklab() and oklch(); text that is none of these changes nothing and says messages.colour.notAColour on ↵ or on leaving the field, under it in the danger colour; Esc then puts the code back. Without `alpha` a typed opacity is dropped.',
    'I, with the keyboard in the picker or on a ColourValue, picks from the screen (the browser’s EyeDropper, or the consumer’s pickFromScreen); where neither exists the button is not drawn and I says messages.colour.cannotPick in the live region; Esc gives the pick up and commits nothing.',
    'Built on Popover: focus moves to the field of strength and light on opening and returns to what had it on closing; a press outside closes. A code or a number still being typed is kept as it closes; a drag still going on is cancelled. Under the touch scope it is a Sheet fitted to its content, which is not modal and stays open while the picture is touched: its grabber, Done, Back, Esc or another picker opened close it.',
    'Recent holds the last 8 colours committed through any picker of the page since it was opened, newest first; give `recent` and it holds yours.',
    '`inline` draws the same panel in place, with no popover, while `open` is true.',
    'Never: a colour kept that differs from the one shown; a value written as anything but #rrggbb or #rrggbbaa.',
  ],
  states: [
    { state: 'rest', shows: 'Named colours, the field and strips with the puck and thumbs at the colour, the code and numbers.' },
    { state: 'hover', shows: 'A swatch’s target one step of fill with its name after 350 ms; over the field the cursor crosshair; over a strip ew-resize.' },
    { state: 'pressed', shows: 'A swatch gives to 0.97; the puck or thumb is 16 px while held. Under a finger a swatch does not give.' },
    { state: 'focus', shows: 'An even 1.5 px accent ring: 2 px outside the field, a strip or a swatch, inside a number or the code.' },
    { state: 'dragging', shows: 'The puck under the pointer, the field’s hue and the code following at once; under a finger the loupe above it with the colour and its code.' },
    { state: 'linked', shows: 'The named colour that is the value wears its accent ring; the code row says its name after the code.' },
    { state: 'mixed', shows: 'Several colours chosen: the swatch in the code row split in two, the code empty with “Mixed” as its placeholder, the numbers and the Dials “Mixed” too; a pick sets them all.' },
    { state: 'error', shows: 'Text that is not a colour: an even 1 px danger ring round the code and the words under it.' },
    { state: 'disabled', shows: 'The picker has no disabled form: leave `open` false. The eyedropper is not drawn where it cannot work.' },
  ],
  keys: [
    { keys: '← → ↑ ↓', does: 'On the field: strength (← →) and light (↑ ↓) by 1% (⇧ 10%, ⌥ 0.1%). On a strip: by a degree of hue or 1% of opacity (⇧ ten, ⌥ a tenth). Each press one commit; a held key one commit on key up. Among the swatches: the one before or after, choosing nothing. On a number ↑ ↓, and on a Dial all four, step as on a Value.' },
    { keys: 'Home', does: 'On a strip: its start. Among the swatches: the first.' },
    { keys: 'End', does: 'On a strip: its end. Among the swatches: the last.' },
    { keys: 'I', does: 'Pick a colour from the screen, with the keyboard anywhere in the picker but in text being typed.' },
    { keys: '↵', does: 'On a swatch: choose it (a named one linked). In the code or a number: keep it.' },
    { keys: 'Space', does: 'On a swatch: choose it.' },
    { keys: 'Esc', does: 'During a drag or a pick from the screen: give it up. Otherwise close, after a field has used its own Esc.' },
    { keys: '⇥', does: 'Through the swatches (one stop, arrows between), the field, the strips, the code, the eyedropper, the numbers; past the last it closes the popover.' },
    { keys: '⌘ C', does: 'With the code chosen: copy it.' },
  ],
  pointer: [
    'Press or drag on the field: strength and light under the pointer, measured in the field’s own pixels at any scale it is drawn at.',
    'Press or drag on a strip: the hue or opacity under the pointer.',
    'Press a named colour: choose it, linked. Rest on it: its name and code.',
    'Scrub a number’s letter: as Value. Right click on the code: the field’s menu (Cut, Copy, Paste, Select all).',
    'In the popover a press outside closes it.',
  ],
  touch: [
    'A sheet: the named colours as 44 px circles 8 apart, then the regular field the sheet’s width (180 px tall) with the colour reached and its code in a loupe 84 px above the finger, or 84 px beside it within 108 px of the field’s top; the hue strip 44 px tall.',
    'Under the field, three Dials, Hue, Strength and Light, each scale drawn in the colours it leads to: the field to reach a colour, the Dials to set it exactly. The numbers are not drawn.',
    'The code as a 52 px row; the keyboard opens only when it is tapped. Nothing starts in the outer 16 px of the screen.',
  ],
  a11y: {
    role: 'dialog (Popover’s; a group when `inline`) holding a radiogroup per group of named colours, the field as a slider (aria-valuenow the strength in %, aria-valuetext the strength, the light and the code), the strips as sliders, the code a text field, the numbers spinbuttons, the Dials sliders.',
    name: '`label`, default messages.colour.colour; the field messages.colour.strengthAndLight; the strips messages.colour.hue and messages.colour.opacity.',
    says: 'In a polite live region, once when a change is committed and never per frame: messages.colour.said(code, name, description), “#3CB4C8, Lagoon, blue-green”, with messages.colour.broughtIn after it when a number asked past sRGB.',
    notes: [
      'describe gives plain words from OKLCH (dark, light, greyish, and one of twelve hue words), so a colour is understood without being seen; the consumer can replace it through MessagesProvider.',
      'The puck and thumbs carry a white ring and a dark one round it, so that one of the two stands out on any colour under them.',
      'Reduced motion: the popover and the sheet appear at once, and a pressed swatch does not give.',
    ],
  },
  tokens: [
    '--pu-ground-raised',
    '--pu-radius-asset',
    '--pu-radius-lg',
    '--pu-shadow-float',
    '--pu-panel-pad',
    '--pu-ink-1',
    '--pu-ink-3',
    '--pu-accent',
    '--pu-danger',
    '--pu-focus-ring',
    '--pu-type-sm',
    '--pu-swatch-size',
    '--pu-colourpicker-width',
    '--pu-colourpicker-field',
    '--pu-colourpicker-strip',
    '--pu-colourpicker-puck',
    '--pu-colourpicker-ring',
    '--pu-colourpicker-ring-out',
    '--pu-colourpicker-x',
    '--pu-colourpicker-y',
    '--pu-colourpicker-h',
    '--pu-colourpicker-a',
    '--pu-colourpicker-hue',
    '--pu-colourpicker-whole',
    '--pu-colourpicker-inset',
    '--pu-colourpicker-sixth',
    '--pu-colourpicker-rail',
    '--pu-colourpicker-glass',
  ],
  doDont: [
    { do: 'Give your named colours first, then what is in use: most picks are one press.', dont: 'Open the browser’s colour input from anywhere in your editor.' },
    { do: 'Keep the link only while the colour is the named one.', dont: 'Keep a link on a colour that was changed by hand: it would jump back when the palette changes.' },
    { do: 'Draw a linked value with resolveColour, so that it follows its named colour.', dont: 'Draw `value.value` alone: it is the colour as it was when it was linked.' },
  ],
  size: 63649,
};
