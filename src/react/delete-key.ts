// ⌫ or ⌦ by itself: the key that takes away what a part has in hand. With ⌘, ⌃, ⌥ or ⇧ held it is another key, the
// application's (an Ungroup on ⌘ ⌫): the part does nothing with it, and lets it go on.
export function isDeleteKey(event: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  return (event.key === 'Backspace' || event.key === 'Delete') && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}
