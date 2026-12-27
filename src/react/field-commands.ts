'use client';
// The four commands of text being typed (cut, copy, paste, select all), and the menu they make: the context menu's
// registry always has them (context-menu.ts), and a text field of POP UI's draws them itself where no provider is.
import { announce } from './announce.ts';
import type { Command, MenuTarget } from './context-menu.ts';
import type { FrameMessages } from './frame-messages.ts';
import { typedFieldAt } from './menu-host.ts';
import type { MenuEntry } from './menu-lines.ts';

type Typed = HTMLInputElement | HTMLTextAreaElement;
const isTyped = (el: Element): el is Typed => el.localName === 'input' || el.localName === 'textarea';

/** The text chosen in a field (or the page's selection inside an editable element). */
function chosenText(field: HTMLElement): string {
  if (isTyped(field)) {
    try {
      return field.value.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
    } catch {
      // A number field has no selection to read.
      return '';
    }
  }
  return field.ownerDocument.getSelection()?.toString() ?? '';
}

const takesText = (field: HTMLElement): boolean => !(field.closest('[inert]') || (isTyped(field) && (field.readOnly || field.disabled)));

/** Pastes the way of the keys: the field hears a `paste` with the text first, and may choose what it goes over, or take it
 *  for itself (`preventDefault`). */
function paste(field: HTMLElement, text: string): void {
  if (!takesText(field)) return;
  const { ClipboardEvent, DataTransfer } = field.ownerDocument.defaultView!;
  const value = new DataTransfer();
  value.setData('text/plain', text);
  const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, composed: true });
  // By hand: some browsers leave it out of an event a page makes.
  Object.defineProperty(event, 'clipboardData', { value });
  // (With no text, a picture was copied: what is chosen stays, as by the keys.)
  if (field.dispatchEvent(event) && text) replaceChosen(field, text);
}

/** Puts `text` in place of what is chosen in a field, and tells the page (and React) the field changed. */
function replaceChosen(field: HTMLElement, text: string): void {
  if (!takesText(field)) return;
  if (isTyped(field)) {
    try {
      field.setRangeText(text, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, 'end');
    } catch {
      // A number field: no range to set; the whole value is replaced, past the setter that React watches, so that it hears.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(field, text);
    }
  } else {
    const selection = field.ownerDocument.getSelection();
    const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !field.contains(range.commonAncestorContainer)) return;
    range.deleteContents();
    const node = field.ownerDocument.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  field.dispatchEvent(new (field.ownerDocument.defaultView!.Event)('input', { bubbles: true }));
}

function clipboardOf(element: Element): Clipboard | undefined {
  return element.ownerDocument.defaultView?.navigator?.clipboard;
}

function fieldElement(target: MenuTarget): HTMLElement | null {
  return typedFieldAt(target.element);
}

/** Always defined, usable in any menu: field.cut, field.copy, field.paste, field.select-all. */
export const FIELD_COMMANDS: Readonly<Record<string, Command>> = {
  'field.cut': {
    label: 'Cut',
    keys: '⌘ X',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && chosenText(field) && !(isTyped(field) && (field.readOnly || field.type === 'password')));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      const text = chosenText(field);
      void clipboardOf(field)?.writeText(text).then(
        () => replaceChosen(field, ''),
        () => undefined,
      );
    },
  },
  'field.copy': {
    label: 'Copy',
    keys: '⌘ C',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && chosenText(field) && !(isTyped(field) && field.type === 'password'));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (field) void clipboardOf(field)?.writeText(chosenText(field)).catch(() => undefined);
    },
  },
  'field.paste': {
    label: 'Paste',
    keys: '⌘ V',
    enabled: (t) => {
      const field = fieldElement(t);
      return Boolean(field && !(isTyped(field) && field.readOnly));
    },
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      const refused = (): void => announce(refusedWords.get(field.ownerDocument)?.() ?? 'Paste with the keys', field.ownerDocument);
      const reading = clipboardOf(field)?.readText?.();
      if (!reading) {
        refused();
        return;
      }
      reading.then((text) => paste(field, text), refused);
    },
  },
  'field.select-all': {
    label: 'Select all',
    keys: '⌘ A',
    run: (t) => {
      const field = fieldElement(t);
      if (!field) return;
      if (isTyped(field)) field.select();
      else field.ownerDocument.getSelection()?.selectAllChildren(field);
    },
  },
};

/** What Paste says when the browser keeps the clipboard, by document: given by the provider from the words in force. */
export const refusedWords = new WeakMap<Document, () => string>();

/** The field's four lines in the words in force. */
export function fieldWords(words: FrameMessages): Readonly<Record<string, string>> {
  return { 'field.cut': words.cut, 'field.copy': words.copy, 'field.paste': words.paste, 'field.select-all': words.selectAll };
}

/** Lines whose id has words of its own (the field's) take them. */
export function relabel(lines: readonly MenuEntry[], words: Readonly<Record<string, string>>): readonly MenuEntry[] {
  return lines.map((entry) => ('type' in entry || !(entry.id in words) ? entry : { ...entry, label: words[entry.id]! }));
}

/** The four lines as a menu's, for a field outside any provider: worked out for what is chosen in it now. */
export function fieldLines(field: HTMLElement, words: FrameMessages, refused: () => string): readonly MenuEntry[] {
  const doc = field.ownerDocument;
  if (!refusedWords.has(doc)) refusedWords.set(doc, refused);
  const target: MenuTarget = { element: field, menu: '', tier: 'field', name: '', count: 1, at: { x: 0, y: 0 }, how: 'pointer' };
  const line = (id: string): MenuEntry => {
    const command = FIELD_COMMANDS[id]!;
    const item = { id, label: '', keys: command.keys!, onSelect: () => command.run(target) };
    return command.enabled?.(target) === false ? { ...item, disabled: true } : item;
  };
  return relabel([line('field.cut'), line('field.copy'), line('field.paste'), { type: 'separator' }, line('field.select-all')], fieldWords(words));
}
