// Every word POP UI says, in one object a consumer can replace (MessagesProvider). This first set holds the words
// of the values and their hooks; each later family adds its own field when it lands. A family whose words only its
// own parts need keeps them in a module of its own and takes a replacement here (`ease`: the easing parts';
// `timeline`: the timeline's; `picture`: the picture's parts'; `frame`: the editor's frame).
import type { ChatMessages } from './chat-messages.ts';
import type { ChoiceMessages } from './choice-messages.ts';
import type { ColourMessages } from './colour-messages.ts';
import type { CommandMessages } from './command-messages.ts';
import type { EaseMessages } from './ease-messages.ts';
import type { FeedbackMessages } from './feedback-messages.ts';
import type { PictureMessages } from './picture-messages.ts';
import type { TimelineMessages } from './timeline-messages.ts';
import type { FrameMessages } from './frame-messages.ts';
import type { HeldMessages } from './held-messages.ts';
import type { InspectorMessages } from './inspector-messages.ts';
import type { KeyMessages } from './keys-messages.ts';
import type { LayersMessages } from './layers-messages.ts';
import type { LookingMessages } from './looking-messages.ts';
import type { ListsMessages } from './lists-messages.ts';
import type { MomentsMessages } from './moments-messages.ts';
import type { MotionMessages } from './motion-messages.ts';
import type { NumbersMessages } from './numbers-messages.ts';
import type { PicturesMessages } from './pictures-messages.ts';
import type { LooksMessages } from './looks-messages.ts';
import type { OverlaysMessages } from './overlays-messages.ts';
import type { PaletteMessages } from './palette-messages.ts';
import type { ScenesMessages } from './scenes-messages.ts';
import type { PlacesMessages } from './places-messages.ts';
import type { TransitionsMessages } from './transitions-messages.ts';
import type { CanvasMessages } from './canvas-messages.ts';
import type { PresenceMessages } from './presence-messages.ts';

export type Messages = {
  mixed: string;
  /** Said of a value that is not a finite number (the field shows a dash). */
  noValue: string;
  loading: string;
  addKeyframe: string;
  deleteKeyframe: string;
  keysElsewhere: string;
  /** Said of a value with a key at this moment. */
  keyHere: string;
  /** Said of a value that is not at its reset value. */
  changed: string;
  resetToDefault: string;
  copyValue: string;
  pasteValue: string;
  linkedTo: (name: string) => string;
  reset: (label: string) => string;
  notANumber: string;
  done: string;
  back: string;
  fine: (factor: number) => string;
  outOfRange: (min: number, max: number, set: number) => string;
  /** A part's own menu, by the part's name: "Glow menu". */
  menuOf: (label: string) => string;
  undo: (label: string) => string;
  redo: (label: string) => string;
  /** The word on a reset button. */
  resetWord: string;
  /** A close button's name (a popover's head). */
  close: string;
  /** The name of a sheet's grabber, a slider through its resting heights. */
  resizeSheet: string;
  /** A sheet's resting heights, as the grabber says them. */
  detents: Readonly<Record<'peek' | 'half' | 'full' | 'fit' | 'closed', string>>;
  /** A dial's step buttons: "Less glow by 0.01", "More glow by 0.01". */
  less: (label: string, by: string) => string;
  more: (label: string, by: string) => string;
  /** A dial's figure: what it is and what a press does. */
  dialFigure: (label: string, said: string) => string;
  /** The chip shown while a dial moves finely: "Fine × 0.1". */
  fineChip: (factor: number) => string;
  /** The number pad's line under its figure: the range and what the value was. */
  padRange: (min: string, max: string, was: string) => string;
  /** The number pad's keys that are not figures. */
  padDelete: string;
  padMinus: string;
  padPoint: string;
  /** Units' spoken names, for what a screen reader says: { s: 'seconds', px: 'pixels' }. */
  units: Readonly<Record<string, string>>;
  /** The easing parts' words to replace; theirs are in ease-messages.ts, read by those parts alone. */
  ease?: Partial<EaseMessages>;
  /** The timeline's words to replace; theirs are in timeline-messages.ts, read by its parts alone. */
  timeline?: Partial<TimelineMessages>;
  /** The picture's parts' words to replace; theirs are in picture-messages.ts, read by those parts alone. */
  picture?: Partial<PictureMessages>;
  /** The editor frame's words to replace; theirs are in frame-messages.ts, read by those parts alone. */
  frame?: Partial<FrameMessages>;
  /** The inspector's housing's words to replace; theirs are in inspector-messages.ts. */
  inspector?: Partial<InspectorMessages>;
  /** The keys' spoken names to replace, by platform, and the words of the sheet of keys; theirs are in keys-messages.ts and
   *  keys-sheet-messages.ts. */
  keys?: Partial<KeyMessages>;
  /** The layers' words to replace (Layers, LayerRow, LayersRail); theirs are in layers-messages.ts, read by those parts alone. */
  layers?: Partial<LayersMessages>;
  /** The words of choosing by looking (Tiles, Card, LibraryBrowser, RestOptions); theirs are in looking-messages.ts. */
  looking?: Partial<LookingMessages>;
  /** The words of choosing and typing (Segmented, Select, Switch, Checkbox, the text fields); theirs are in choice-messages.ts. */
  choices?: Partial<ChoiceMessages>;
  /** The words of Chips and ListItem; theirs are in lists-messages.ts. */
  lists?: Partial<ListsMessages>;
  /** The words of what stands on a timeline's moments (Markers, Beats); theirs are in moments-messages.ts. */
  moments?: Partial<MomentsMessages>;
  /** The words of the numbers in other shapes (Angle, Pair, ValueRange); theirs are in numbers-messages.ts. */
  numbers?: Partial<NumbersMessages>;
  /** The words of the values that several things hold, under a ValueRow; theirs are in held-messages.ts. */
  held?: Partial<HeldMessages>;
  /** The colour parts' words (Swatch, ColourPicker, ColourValue, Stops, Palette); theirs are in colour-messages.ts and
   *  palette-messages.ts. */
  colour?: Partial<ColourMessages & PaletteMessages>;
  /** The words of loading (ReadinessBadge, ReadinessList); theirs are in feedback-messages.ts. */
  feedback?: Partial<FeedbackMessages>;
  /** The words of PictureField, Focus and FontPicker; theirs are in pictures-messages.ts. */
  pictures?: Partial<PicturesMessages>;
  /** The words of LookEditor and ShadowList; theirs are in looks-messages.ts. */
  looks?: Partial<LooksMessages>;
  /** The words of SpringPad and StaggerPad; theirs are in motion-messages.ts. */
  motion?: Partial<MotionMessages>;
  /** The words of the surfaces that answer (Dialog, Confirm, Toast), and of the command palette; theirs are in overlays-messages.ts
   *  and command-messages.ts. */
  overlays?: Partial<OverlaysMessages & CommandMessages>;
  /** The words of a chat (what is said, what is typed, its window and its list); theirs are in chat-messages.ts. */
  chat?: Partial<ChatMessages>;
  /** The words of the Scenes view and the Minimap; theirs are in scenes-messages.ts. */
  scenes?: Partial<ScenesMessages>;
  /** The words of SideNav, TabBar and ToolRail; theirs are in places-messages.ts. */
  places?: Partial<PlacesMessages>;
  /** The words of the transitions over a film's strip; theirs are in transitions-messages.ts. */
  transitions?: Partial<TransitionsMessages>;
  /** The words of the parts that stand on a picture (CanvasView, SelectionBox, TurnHandle); theirs are in canvas-messages.ts. */
  canvas?: Partial<CanvasMessages>;
  /** The words of who is here (Presence, PresenceCursors, PresenceSelections); theirs are in presence-messages.ts. */
  presence?: Partial<PresenceMessages>;
};

export const MESSAGES: Messages = {
  mixed: 'Mixed',
  noValue: 'No value',
  loading: 'Loading',
  addKeyframe: 'Add a keyframe',
  deleteKeyframe: 'Delete the keyframe',
  keysElsewhere: 'Keyframes at other moments',
  keyHere: 'A keyframe here',
  changed: 'Changed',
  resetToDefault: 'Reset to default',
  copyValue: 'Copy the value',
  pasteValue: 'Paste the value',
  linkedTo: (name) => `Follows ${name}`,
  reset: (label) => `${label} reset`,
  notANumber: 'Not a number: nothing changed',
  done: 'Done',
  back: 'Back',
  fine: (factor) => `Fine, ${factor} times slower`,
  outOfRange: (min, max, set) => `Between ${min} and ${max}: set to ${set}`,
  menuOf: (label) => `${label} menu`,
  undo: (label) => `Undo ${label}`,
  redo: (label) => `Redo ${label}`,
  resetWord: 'Reset',
  close: 'Close',
  resizeSheet: 'Resize the sheet',
  detents: { peek: 'peek', half: 'half', full: 'full', fit: 'fitted', closed: 'closed' },
  less: (label, by) => `Less ${label.toLowerCase()} by ${by}`,
  more: (label, by) => `More ${label.toLowerCase()} by ${by}`,
  dialFigure: (label, said) => `${label}: ${said}. Press to type, press twice to reset.`,
  fineChip: (factor) => `Fine × ${factor}`,
  padRange: (min, max, was) => `${min} to ${max}, was ${was}`,
  padDelete: 'Erase the last digit',
  padMinus: 'Minus',
  padPoint: 'Point',
  units: {
    px: 'pixels',
    s: 'seconds',
    ms: 'milliseconds',
    '%': 'percent',
    '°': 'degrees',
    deg: 'degrees',
    rad: 'radians',
    turn: 'turns',
  },
};
