// Every word POP UI says, in one object a consumer can replace (MessagesProvider). This first set holds the words
// of the values and their hooks; each later family adds its own field when it lands.

export type Messages = {
  mixed: string;
  loading: string;
  addKeyframe: string;
  deleteKeyframe: string;
  keysElsewhere: string;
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
  undo: (label: string) => string;
  redo: (label: string) => string;
  /** Units' spoken names, for what a screen reader says: { s: 'seconds', px: 'pixels' }. */
  units: Readonly<Record<string, string>>;
};

export const MESSAGES: Messages = {
  mixed: 'Mixed',
  loading: 'Loading',
  addKeyframe: 'Add a keyframe',
  deleteKeyframe: 'Delete the keyframe',
  keysElsewhere: 'Keyframes at other moments',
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
  undo: (label) => `Undo ${label}`,
  redo: (label) => `Redo ${label}`,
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
