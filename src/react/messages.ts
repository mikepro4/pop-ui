// Every word POP UI says, in one object a consumer can replace (MessagesProvider). This first set holds the words
// of the values and their hooks; each later family adds its own field when it lands.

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
  /** Units' spoken names, for what a screen reader says: { s: 'seconds', px: 'pixels' }. */
  units: Readonly<Record<string, string>>;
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
