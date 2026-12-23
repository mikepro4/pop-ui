// Which keys are one press on the keyboard a table of keys is written for, a US one: "?" is "⇧ /" there, and "⌘ +" is "⌘ =". Only
// what a developer is told asks this, and nothing in production. The matcher itself is asked, press by press, so what is told of
// here is what would be heard.
import { US_SIGNS } from './key-names.ts';
import { namesOf } from './match-keys.ts';

/** Every press of a figure or a sign, as all the names it answers to, by each of them. */
let keyboard: Map<string, (readonly string[])[]> | undefined;

function readKeyboard(): Map<string, (readonly string[])[]> {
  const found = new Map<string, (readonly string[])[]>();
  for (const [code, signs] of Object.entries(US_SIGNS))
    for (let held = 0; held < 16; held += 1) {
      const [ctrlKey, altKey, shiftKey, metaKey] = [1, 2, 4, 8].map((bit) => (held & bit) > 0) as [boolean, boolean, boolean, boolean];
      // A PC's: a Mac's hides more of what is typed, and its presses have the same names.
      const names = namesOf({ key: signs.charAt(shiftKey ? 1 : 0), code, ctrlKey, altKey, shiftKey, metaKey }, 'other');
      for (const name of names) found.set(name, [...(found.get(name) ?? []), names]);
    }
  return found;
}

/** The presses that a name of a key answers to, each by all its names. A letter's, or that of a key with a name, is one. */
export const pressesOf = (name: string): readonly (readonly string[])[] => (keyboard ??= readKeyboard()).get(name) ?? [[name]];
